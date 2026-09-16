"""Authentication, email OTP verification, and contact endpoints."""

from __future__ import annotations

import logging
import os
import secrets
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.schemas.auth import AuthResponse, AuthUserResponse, LoginRequest, RegisterRequest
from app.schemas.contact import ContactRequest, ContactResponse
from app.services.auth_service import generate_access_token, hash_password, verify_password
from app.services.email_service import email_provider_status, send_otp_email
from database.contact_repository import save_contact_message
from database.otp_repository import (
    OtpRateLimitError,
    create_otp_challenge,
    invalidate_user_otps,
    verify_otp_challenge,
)
from database.users_repository import (
    create_user,
    get_user,
    get_user_by_email,
    get_user_by_phone,
    mark_user_as_verified,
)
from database.volunteers_repository import ensure_volunteer_profile


logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["Authentication"])
OTP_PURPOSE = "authentication"


class OTPRequiredResponse(BaseModel):
    requires_otp: bool = True
    user_id: str
    email: str
    message: str = "A 6-digit verification code has been sent to your email."

    @property
    def user(self) -> dict:
        return {"user_id": self.user_id, "email": self.email}


class VerifyOTPRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=100)
    code: str = Field(..., pattern=r"^\d{6}$", description="6-digit OTP code")


def _demo_mode_enabled() -> bool:
    return os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}


def _email_configured() -> bool:
    status = email_provider_status()
    return status["status"] == "configured"


def _create_and_send_otp(
    *,
    user_id: str,
    email: str,
    response: Response,
) -> None:
    """Create an OTP challenge and deliver it immediately via Resend/Gmail."""
    code = f"{secrets.randbelow(900_000) + 100_000}"
    try:
        create_otp_challenge(
            user_id=user_id,
            code=code,
            purpose=OTP_PURPOSE,
            ttl_minutes=10,
        )
    except OtpRateLimitError as exc:
        response.headers["Retry-After"] = str(exc.retry_after_seconds)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "A verification code was requested recently. "
                f"Try again in {exc.retry_after_seconds} seconds."
            ),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc

    environment = os.getenv("ENVIRONMENT", "development").strip().lower()
    delivered = False
    delivery_error: str | None = None
    try:
        delivered, delivery_error = send_otp_email(email, code)
    except Exception:
        logger.exception("Unexpected OTP email delivery failure")
        delivered = False
        delivery_error = "Unexpected email delivery failure."

    if delivered:
        return

    # Pitch/demo: allow the verify step even when Resend rejects other inboxes.
    # Never surface provider errors (Resend domain limits, SMTP blocks) to end users.
    if _demo_mode_enabled():
        logger.warning(
            "OTP email failed (%s); DEMO_MODE accepts DEMO_MASTER_OTP",
            delivery_error or "not sent",
        )
        return

    # Local/dev without providers: code is printed by email_service — allow continue.
    if not _email_configured() and environment != "production":
        logger.warning(
            "OTP email skipped (no provider configured). Use the code printed in server logs."
        )
        return

    invalidate_user_otps(user_id, purpose=OTP_PURPOSE)
    if delivery_error:
        logger.error("OTP email delivery failed for user: %s", delivery_error)
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "We could not send a verification email right now. "
            "Please try again in a minute."
        ),
    )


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


def _authenticate_and_send_otp(
    data: LoginRequest,
    response: Response,
    required_role: Optional[str] = None,
) -> OTPRequiredResponse:
    user = _find_user(data.identifier)
    if user is None or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    if required_role is not None and user.get("role") != required_role:
        raise HTTPException(status_code=403, detail="This account does not have the required role.")

    user_id = str(user["user_id"])
    user_email = user.get("email") or user.get("work_email")
    if not user_email:
        raise HTTPException(status_code=400, detail="No registered email is available for verification.")
    _create_and_send_otp(
        user_id=user_id,
        email=user_email,
        response=response,
    )
    return OTPRequiredResponse(user_id=user_id, email=user_email)


@router.post("/register", response_model=OTPRequiredResponse, status_code=201)
def register(
    data: RegisterRequest,
    response: Response,
) -> OTPRequiredResponse:
    email = data.email.strip().lower()
    if data.role == "volunteer" and not data.zone_id:
        raise HTTPException(
            status_code=422,
            detail="zone_id is required when registering as a volunteer.",
        )
    if get_user_by_email(email) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    phone = data.phone.strip() if data.phone else None
    if phone and get_user_by_phone(phone) is not None:
        raise HTTPException(status_code=409, detail="An account with this phone number already exists.")

    user_id = f"user_{uuid4().hex}"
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
        "notification_consent": data.notification_consent,
        "notifications_enabled": data.notification_consent,
        "is_verified": False,
    }
    if phone:
        user["phone"] = phone
    create_user(user)

    _create_and_send_otp(
        user_id=user_id,
        email=email,
        response=response,
    )
    return OTPRequiredResponse(user_id=user_id, email=email)


@router.post("/login", response_model=OTPRequiredResponse)
def login(
    data: LoginRequest,
    response: Response,
) -> OTPRequiredResponse:
    return _authenticate_and_send_otp(data, response)


@router.post("/admin", response_model=OTPRequiredResponse)
def admin_login(
    data: LoginRequest,
    response: Response,
) -> OTPRequiredResponse:
    return _authenticate_and_send_otp(data, response, required_role="admin")


@router.post("/verify-otp", response_model=AuthResponse)
def verify_otp(payload: VerifyOTPRequest) -> AuthResponse:
    user_id = payload.user_id.strip()
    user = get_user(user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User account not found.")

    demo_mode = _demo_mode_enabled()
    master_otp = os.getenv("DEMO_MASTER_OTP", "").strip()
    demo_valid = (
        demo_mode
        and len(master_otp) == 6
        and secrets.compare_digest(payload.code, master_otp)
    )
    valid = demo_valid or verify_otp_challenge(
        user_id=user_id,
        code=payload.code,
        purpose=OTP_PURPOSE,
    )
    if not valid:
        raise HTTPException(status_code=401, detail="Invalid, expired, or exhausted verification code.")

    if demo_valid:
        invalidate_user_otps(user_id, purpose=OTP_PURPOSE)
    mark_user_as_verified(user_id)
    updated_user = get_user(user_id) or user
    role = str(updated_user.get("role", "citizen"))
    if role == "volunteer":
        skills = list(dict.fromkeys(updated_user.get("skills", []) or []))
        if "general_support" not in skills:
            skills.append("general_support")
        zone_raw = updated_user.get("zone_id")
        if not zone_raw:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Volunteer account is missing zone_id; contact support.",
            )
        ensure_volunteer_profile(
            {
                "volunteer_id": f"volunteer_{uuid4().hex}",
                "linked_user_id": user_id,
                "name": updated_user.get("display_name") or "MONJED Volunteer",
                "zone_id": str(zone_raw).strip().upper(),
                "latitude": None,
                "longitude": None,
                "available": True,
                "responder_level": "volunteer",
                "vehicle_type": None,
                "capacity": 1,
                "skills": skills,
            }
        )
    return AuthResponse(
        access_token=generate_access_token(user_id=user_id, role=role),
        user=_build_auth_user(updated_user),
    )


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
