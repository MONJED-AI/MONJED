"""Direct authentication and contact endpoints (OTP disabled)."""

from __future__ import annotations

import hashlib
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pymongo.errors import DuplicateKeyError

from app.schemas.auth import AuthResponse, AuthUserResponse, LoginRequest, RegisterRequest
from app.schemas.contact import ContactRequest, ContactResponse
from app.services.auth_service import generate_access_token, hash_password, verify_password
from database.contact_repository import save_contact_message
from database.users_repository import (
    create_user,
    get_user,
    get_user_by_email,
    get_user_by_phone,
    mark_user_as_verified,
    update_user,
)
from database.volunteers_repository import ensure_volunteer_profile


router = APIRouter(prefix="/auth", tags=["Authentication"])


def _safe_phone(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    value = str(phone).strip()
    if len(value) < 7:
        return None
    return f"{value[:5]}{'*' * max(len(value) - 7, 2)}{value[-2:]}"


def _build_auth_user(user: dict) -> AuthUserResponse:
    return AuthUserResponse(
        user_id=str(user.get("user_id", "")),
        display_name=user.get("display_name") or user.get("name"),
        role=user.get("role", "citizen"),
        email=user.get("email") or user.get("work_email"),
        phone=_safe_phone(user.get("phone") or user.get("phone_number")),
        zone_id=user.get("zone_id"),
        country=user.get("country"),
        preferred_language=user.get("preferred_language", "en"),
    )


def _find_user(identifier: str) -> dict | None:
    identifier = identifier.strip()
    return get_user_by_email(identifier) if "@" in identifier else get_user_by_phone(identifier)


def _ensure_volunteer_record(user_id: str, user: dict) -> None:
    skills = list(dict.fromkeys(user.get("skills", []) or []))
    if "general_support" not in skills:
        skills.append("general_support")
    zone_raw = user.get("zone_id")
    volunteer_zone = str(zone_raw).strip().upper() if zone_raw else "KE"
    stable_vol_id = f"vol_{hashlib.sha256(user_id.encode('utf-8')).hexdigest()[:24]}"
    ensure_volunteer_profile(
        {
            "volunteer_id": stable_vol_id,
            "linked_user_id": user_id,
            "name": user.get("display_name") or "MONJED Volunteer",
            "zone_id": volunteer_zone,
            "latitude": None,
            "longitude": None,
            "available": True,
            "responder_level": "volunteer",
            "vehicle_type": user.get("vehicle_type"),
            "capacity": user.get("capacity", 1),
            "skills": skills,
        }
    )


def _issue_session(user: dict) -> AuthResponse:
    user_id = str(user["user_id"])
    role = str(user.get("role", "citizen"))
    if not user.get("is_verified"):
        mark_user_as_verified(user_id)
        user = get_user(user_id) or user
    if role == "volunteer":
        _ensure_volunteer_record(user_id, user)
    return AuthResponse(
        access_token=generate_access_token(user_id=user_id, role=role),
        user=_build_auth_user(user),
    )


def _authenticate(
    data: LoginRequest,
    required_role: Optional[str] = None,
) -> AuthResponse:
    user = _find_user(data.identifier)
    if user is None or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    if required_role is not None and user.get("role") != required_role:
        raise HTTPException(status_code=403, detail="This account does not have the required role.")
    return _issue_session(user)


@router.post("/register", response_model=AuthResponse, status_code=201)
def register(data: RegisterRequest) -> AuthResponse:
    email = data.email.strip().lower()
    if data.role == "volunteer" and not data.zone_id:
        raise HTTPException(
            status_code=422,
            detail="zone_id is required when registering as a volunteer.",
        )
    if get_user_by_email(email) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    phone = data.phone.strip() if data.phone else None
    existing_phone_user = get_user_by_phone(phone) if phone else None
    if existing_phone_user is not None and not existing_phone_user.get("is_guest", False):
        raise HTTPException(status_code=409, detail="An account with this phone number already exists.")

    user_id = (
        str(existing_phone_user["user_id"])
        if existing_phone_user is not None
        else f"user_{uuid4().hex}"
    )
    user = {
        "user_id": user_id,
        "display_name": data.display_name.strip(),
        "email": email,
        "password_hash": hash_password(data.password),
        "role": data.role,
        "zone_id": data.zone_id.strip() if data.zone_id else None,
        "country": data.country.strip() if data.country else None,
        "preferred_language": data.preferred_language,
        "accessibility_needs": list(dict.fromkeys(data.accessibility_needs)),
        "skills": list(dict.fromkeys(data.skills)),
        "vehicle_type": data.vehicle_type if data.role == "volunteer" else None,
        "capacity": data.capacity if data.role == "volunteer" else 1,
        "notification_consent": data.notification_consent,
        "notifications_enabled": data.notification_consent,
        "is_verified": True,
        "is_guest": False,
    }
    if phone:
        user["phone"] = phone
    try:
        if existing_phone_user is not None:
            patch = {k: v for k, v in user.items() if k != "user_id"}
            update_user(user_id, patch)
        else:
            create_user(user)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=409,
            detail="An account with this email or phone number already exists.",
        ) from exc

    return _issue_session(user)


@router.post("/login", response_model=AuthResponse)
def login(data: LoginRequest) -> AuthResponse:
    return _authenticate(data)


@router.post("/admin", response_model=AuthResponse)
def admin_login(data: LoginRequest) -> AuthResponse:
    return _authenticate(data, required_role="admin")


@router.post("/contact", response_model=ContactResponse, status_code=201)
def contact(data: ContactRequest) -> ContactResponse:
    record = save_contact_message(
        {
            "name": data.name.strip(),
            "email": data.email.strip().lower(),
            "phone": data.phone.strip() if data.phone else None,
            "subject": data.subject.strip() if data.subject else None,
            "message": data.message.strip(),
        }
    )
    return ContactResponse(
        contact_id=record["contact_id"],
        status=record["status"],
        created_at=record["created_at"],
    )
