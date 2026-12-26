"""Serverless-safe Email OTP authentication and contact endpoints."""

from __future__ import annotations

from collections import deque
import hashlib
import hmac
import logging
import os
import secrets
import threading
import time
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from app.schemas.auth import (
    AuthResponse,
    AuthUserResponse,
    LoginRequest,
    OTPRequiredResponse,
    OtpPurpose,
    RegisterRequest,
    ResendOTPRequest,
    VerifyOTPRequest,
)
from app.schemas.contact import ContactRequest, ContactResponse
from app.services.auth_service import (
    JWT_TTL_SECONDS,
    OTP_TTL_SECONDS,
    compute_otp_code_hash,
    decode_otp_token,
    generate_access_token,
    generate_otp_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.email_service import (
    email_provider_status,
    send_new_device_alert_email,
    send_otp_email,
)
from app.services.rate_limiter import enforce_rate_limit, extract_client_ip
from database.connection import is_mongomock_active
from database.contact_repository import save_contact_message
from database.otp_repository import (
    MAX_ATTEMPTS,
    OTP_RESEND_COOLDOWN_SECONDS,
    OtpRateLimitError,
    consume_otp_for_resend,
    create_otp_challenge,
    mark_otp_delivery_failed,
    verify_otp_by_challenge_id,
)
from database.session_repository import (
    acknowledge_session_alert,
    create_user_session,
    extract_geo_location,
    list_active_sessions,
    revoke_other_sessions,
    revoke_session,
)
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
logger = logging.getLogger(__name__)

_MAX_RESENDS = 5
_otp_mem_lock = threading.RLock()
_consumed_cids_order: deque[str] = deque(maxlen=2048)
_consumed_cids_set: set[str] = set()
_inmem_attempts: dict[str, int] = {}


def _is_non_prod_demo() -> bool:
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
    return env != "production" and demo


def _matches_demo_master_otp(code: str) -> bool:
    if not _is_non_prod_demo():
        return False
    master = os.getenv("DEMO_MASTER_OTP", "").strip()
    if len(master) != 6 or not master.isdigit():
        return False
    return hmac.compare_digest(code.strip(), master)


def _record_consumed_cid(cid: str) -> None:
    with _otp_mem_lock:
        if len(_consumed_cids_order) == _consumed_cids_order.maxlen:
            evicted = _consumed_cids_order.popleft()
            _consumed_cids_set.discard(evicted)
            _inmem_attempts.pop(evicted, None)
        _consumed_cids_order.append(cid)
        _consumed_cids_set.add(cid)
        _inmem_attempts.pop(cid, None)


def _mask_email(email: str) -> str:
    value = str(email or "").strip().lower()
    if "@" not in value:
        return value
    local, domain = value.split("@", 1)
    if len(local) <= 2:
        masked_local = f"{local[:1]}*"
    else:
        masked_local = f"{local[:2]}{'*' * min(len(local) - 2, 5)}"
    return f"{masked_local}@{domain}"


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


def _issue_session(user: dict, request: Request | None = None) -> AuthResponse:
    user_id = str(user["user_id"])
    role = str(user.get("role", "citizen"))
    if not user.get("is_verified"):
        mark_user_as_verified(user_id)
        user = get_user(user_id) or user
    if role == "volunteer":
        _ensure_volunteer_record(user_id, user)

    session_id = secrets.token_hex(16)
    access_token = generate_access_token(
        user_id=user_id,
        role=role,
        jti=session_id,
    )

    try:
        ua = request.headers.get("user-agent") if request is not None else None
        ip = extract_client_ip(request) if request is not None else "unknown"
        loc = extract_geo_location(request.headers) if request is not None else "Detected network"
        session_doc, other_active = create_user_session(
            session_id=session_id,
            user_id=user_id,
            role=role,
            user_agent=ua,
            ip_address=ip,
            location=loc,
            ttl_seconds=JWT_TTL_SECONDS,
        )
        # Notify the account owner by email if they already have an active session on another device
        to_email = str(user.get("email") or user.get("work_email") or "").strip().lower()
        if other_active > 0 and to_email and "@" in to_email:
            threading.Thread(
                target=send_new_device_alert_email,
                kwargs={
                    "to_email": to_email,
                    "device_label": session_doc["device_label"],
                    "location": session_doc["location"],
                    "ip_masked": session_doc["ip_masked"],
                    "signed_in_at": session_doc["created_at"].strftime("%Y-%m-%d %H:%M UTC"),
                },
                daemon=True,
            ).start()
    except Exception as exc:
        logger.warning("Failed to persist user session record: %s", exc)

    return AuthResponse(
        access_token=access_token,
        user=_build_auth_user(user),
    )


def _issue_otp_challenge(
    user: dict,
    *,
    purpose: OtpPurpose,
    resend_count: int = 0,
    bypass_db_cooldown: bool = False,
) -> OTPRequiredResponse:
    email = str(user.get("email") or user.get("work_email") or "").strip().lower()
    if not email or "@" not in email:
        raise HTTPException(
            status_code=400,
            detail="This account does not have a valid email address for OTP verification.",
        )

    user_id = str(user["user_id"])
    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge_id = f"otp_{secrets.token_hex(16)}"
    salt = secrets.token_hex(16)
    code_hash = compute_otp_code_hash(code, salt, challenge_id)

    try:
        create_otp_challenge(
            user_id,
            code,
            purpose=purpose,
            ttl_minutes=OTP_TTL_SECONDS // 60,
            challenge_id=challenge_id,
            salt=salt,
            code_hash=code_hash,
            bypass_cooldown=bypass_db_cooldown,
        )
    except OtpRateLimitError as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc

    ok, err = send_otp_email(email, code)
    if not ok:
        try:
            mark_otp_delivery_failed(challenge_id)
        except Exception:
            logger.exception("Failed to mark OTP delivery failure")
        raise HTTPException(
            status_code=503,
            detail="Could not deliver verification email right now. Please try again shortly.",
        )

    otp_token = generate_otp_token(
        challenge_id=challenge_id,
        user_id=user_id,
        email=email,
        role=str(user.get("role", "citizen")),
        purpose=purpose,
        salt=salt,
        code_hash=code_hash,
        display_name=user.get("display_name") or user.get("name"),
        zone_id=user.get("zone_id"),
        country=user.get("country"),
        preferred_language=user.get("preferred_language", "en"),
        resend_count=resend_count,
        ttl_seconds=OTP_TTL_SECONDS,
    )

    provider_info = email_provider_status()
    return OTPRequiredResponse(
        requires_otp=True,
        user_id=user_id,
        email=_mask_email(email),
        purpose=purpose,
        otp_token=otp_token,
        expires_in_seconds=OTP_TTL_SECONDS,
        resend_after_seconds=OTP_RESEND_COOLDOWN_SECONDS,
        delivery_channel="email",
        email_provider=provider_info["provider"],
        message=(
            f"A 6-digit verification code has been sent to {_mask_email(email)}."
            if provider_info["status"] == "configured"
            else f"Verification code generated for {_mask_email(email)} (dev log / master OTP mode)."
        ),
    )


def _authenticate_with_otp(
    data: LoginRequest,
    *,
    purpose: OtpPurpose,
    required_role: Optional[str] = None,
    client_ip: str = "unknown",
) -> OTPRequiredResponse:
    enforce_rate_limit(
        scope=f"auth_{purpose}_ip",
        key=client_ip,
        max_requests=25,
        window_seconds=900,
        detail="Too many authentication attempts from this network. Please wait before trying again.",
    )
    enforce_rate_limit(
        scope=f"auth_{purpose}_id",
        key=data.identifier,
        max_requests=10,
        window_seconds=900,
        detail="Too many authentication attempts for this account. Please wait before trying again.",
    )
    user = _find_user(data.identifier)
    if user is None or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    if required_role is not None and user.get("role") != required_role:
        # Uniform 401 prevents admin account enumeration.
        raise HTTPException(status_code=401, detail="Invalid credentials.")
    return _issue_otp_challenge(user, purpose=purpose)


@router.post("/register", response_model=OTPRequiredResponse, status_code=201)
def register(data: RegisterRequest, request: Request) -> OTPRequiredResponse:
    client_ip = extract_client_ip(request)
    enforce_rate_limit(
        scope="auth_register_ip",
        key=client_ip,
        max_requests=12,
        window_seconds=3600,
        detail="Too many registration attempts from this network. Please try again later.",
    )
    email = data.email.strip().lower()
    if data.role == "volunteer" and not data.zone_id:
        raise HTTPException(
            status_code=422,
            detail="zone_id is required when registering as a volunteer.",
        )

    existing_email_user = get_user_by_email(email)
    if existing_email_user is not None and existing_email_user.get("is_verified", False):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    phone = data.phone.strip() if data.phone else None
    existing_phone_user = get_user_by_phone(phone) if phone else None
    if (
        existing_phone_user is not None
        and (
            existing_email_user is None
            or str(existing_phone_user.get("user_id")) != str(existing_email_user.get("user_id"))
        )
    ):
        raise HTTPException(status_code=409, detail="An account with this phone number already exists.")

    if existing_email_user is not None:
        user_id = str(existing_email_user["user_id"])
    else:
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
        "vehicle_type": data.vehicle_type if data.role == "volunteer" else None,
        "capacity": data.capacity if data.role == "volunteer" else 1,
        "notification_consent": data.notification_consent,
        "notifications_enabled": data.notification_consent,
        "is_verified": False,
        "is_guest": False,
    }
    if phone:
        user["phone"] = phone

    try:
        if existing_email_user is not None or existing_phone_user is not None:
            patch = {k: v for k, v in user.items() if k != "user_id"}
            update_user(user_id, patch)
        else:
            create_user(user)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=409,
            detail="An account with this email or phone number already exists.",
        ) from exc

    return _issue_otp_challenge(user, purpose="register")


@router.post("/login", response_model=OTPRequiredResponse)
def login(data: LoginRequest, request: Request) -> OTPRequiredResponse:
    return _authenticate_with_otp(
        data, purpose="login", client_ip=extract_client_ip(request)
    )


@router.post("/admin", response_model=OTPRequiredResponse)
def admin_login(data: LoginRequest, request: Request) -> OTPRequiredResponse:
    return _authenticate_with_otp(
        data,
        purpose="admin_login",
        required_role="admin",
        client_ip=extract_client_ip(request),
    )


@router.post("/verify-otp", response_model=AuthResponse)
def verify_otp(data: VerifyOTPRequest, request: Request) -> AuthResponse:
    enforce_rate_limit(
        scope="auth_verify_otp_ip",
        key=extract_client_ip(request),
        max_requests=25,
        window_seconds=600,
        detail="Too many OTP verification attempts. Please wait a few minutes.",
    )
    claims = decode_otp_token(data.otp_token)
    user_id = str(claims["sub"])
    if data.user_id is not None and str(data.user_id).strip() != user_id:
        raise HTTPException(status_code=401, detail="Verification session mismatch.")

    cid = str(claims["cid"])
    purpose = str(claims["purpose"])
    code = data.code.strip()
    master_ok = _matches_demo_master_otp(code)

    with _otp_mem_lock:
        if cid in _consumed_cids_set:
            raise HTTPException(
                status_code=401,
                detail="This verification code has already been used.",
            )

    candidate_hash = compute_otp_code_hash(code, str(claims["salt"]), cid)
    db_result = verify_otp_by_challenge_id(
        cid,
        user_id,
        code,
        purpose=purpose,
        candidate_hash=candidate_hash,
        allow_master_override=master_ok,
    )

    if db_result == "invalid":
        raise HTTPException(
            status_code=401,
            detail="Invalid, expired, or exhausted verification code.",
        )

    if db_result == "not_found":
        # Only permit stateless signed-token verification on mongomock cold starts in non-prod DEMO_MODE.
        if not (is_mongomock_active() and _is_non_prod_demo()):
            raise HTTPException(
                status_code=401,
                detail="Invalid, expired, or exhausted verification code.",
            )

        with _otp_mem_lock:
            attempts = _inmem_attempts.get(cid, 0) + 1
            _inmem_attempts[cid] = attempts
            if attempts > MAX_ATTEMPTS:
                raise HTTPException(
                    status_code=401,
                    detail="Too many failed verification attempts. Please request a new code.",
                )

        candidate_hash = compute_otp_code_hash(code, str(claims["salt"]), cid)
        if not (master_ok or hmac.compare_digest(str(claims["code_hash"]), candidate_hash)):
            raise HTTPException(
                status_code=401,
                detail="Invalid, expired, or exhausted verification code.",
            )

    _record_consumed_cid(cid)

    user = get_user(user_id)
    if user is None:
        if is_mongomock_active() and _is_non_prod_demo():
            rehydrated = {
                "user_id": user_id,
                "display_name": claims.get("display_name") or "MONJED User",
                "email": claims["email"],
                "role": claims["role"],
                "zone_id": claims.get("zone_id"),
                "country": claims.get("country"),
                "preferred_language": claims.get("preferred_language") or "en",
                "is_verified": True,
                "is_guest": False,
                "notification_consent": True,
                "notifications_enabled": True,
            }
            try:
                create_user(rehydrated)
            except DuplicateKeyError:
                pass
            user = get_user(user_id) or rehydrated
        else:
            raise HTTPException(status_code=404, detail="Account not found.")

    return _issue_session(user, request=request)


@router.post("/resend-otp", response_model=OTPRequiredResponse)
def resend_otp(data: ResendOTPRequest, request: Request) -> OTPRequiredResponse:
    enforce_rate_limit(
        scope="auth_resend_otp_ip",
        key=extract_client_ip(request),
        max_requests=15,
        window_seconds=3600,
        detail="Too many OTP resend requests from this network.",
    )
    claims = decode_otp_token(data.otp_token, allow_expired_for_resend=True)
    cid = str(claims["cid"])
    resend_count = int(claims.get("rc", 0))
    if resend_count >= _MAX_RESENDS:
        raise HTTPException(
            status_code=429,
            detail="Maximum verification resend limit reached. Please sign in again.",
        )

    with _otp_mem_lock:
        if cid in _consumed_cids_set:
            raise HTTPException(
                status_code=401,
                detail="This verification session has already been superseded. Use the latest code or sign in again.",
            )

    now = int(time.time())
    elapsed = now - int(claims["iat"])
    if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
        retry_after = max(1, OTP_RESEND_COOLDOWN_SECONDS - elapsed)
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {retry_after} seconds before requesting another code.",
            headers={"Retry-After": str(retry_after)},
        )

    user_id = str(claims["sub"])
    purpose: OtpPurpose = claims["purpose"]
    consume_state = consume_otp_for_resend(cid, user_id)
    if consume_state == "already_used":
        raise HTTPException(
            status_code=401,
            detail="This verification session has already been used or superseded.",
        )
    if consume_state == "not_found" and not (is_mongomock_active() and _is_non_prod_demo()):
        raise HTTPException(
            status_code=401,
            detail="Verification session not found. Please sign in again.",
        )

    user = get_user(user_id)
    if user is None:
        if is_mongomock_active() and _is_non_prod_demo():
            user = {
                "user_id": user_id,
                "display_name": claims.get("display_name") or "MONJED User",
                "email": claims["email"],
                "role": claims["role"],
                "zone_id": claims.get("zone_id"),
                "country": claims.get("country"),
                "preferred_language": claims.get("preferred_language") or "en",
            }
        else:
            raise HTTPException(status_code=404, detail="Account not found.")

    _record_consumed_cid(cid)
    return _issue_otp_challenge(
        user,
        purpose=purpose,
        resend_count=resend_count + 1,
        bypass_db_cooldown=True,
    )


@router.post("/contact", response_model=ContactResponse, status_code=201)
def contact(data: ContactRequest, request: Request) -> ContactResponse:
    enforce_rate_limit(
        scope="auth_contact_ip",
        key=extract_client_ip(request),
        max_requests=8,
        window_seconds=900,
        detail="Too many contact submissions. Please wait a few minutes.",
    )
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


@router.get("/sessions")
def get_active_sessions(current_user: dict = Depends(get_current_user)) -> dict:
    """List active devices signed into the authenticated account and flag any new devices."""
    user_id = str(current_user.get("user_id") or "")
    current_sid = str(current_user.get("_session_id") or "")
    sessions, unseen_new_devices = list_active_sessions(user_id, current_sid)
    return {
        "current_session_id": current_sid,
        "active_count": len(sessions),
        "sessions": sessions,
        "unseen_new_devices": unseen_new_devices,
    }


@router.post("/sessions/{session_id}/revoke")
def revoke_device_session(
    session_id: str,
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Immediately sign out a specific device owned by the authenticated account."""
    user_id = str(current_user.get("user_id") or "")
    revoked = revoke_session(user_id, session_id, reason="revoked_by_owner")
    if not revoked:
        raise HTTPException(
            status_code=404,
            detail="Active device session not found.",
        )
    return {"status": "revoked", "session_id": session_id}


@router.post("/sessions/revoke-others")
def revoke_all_other_sessions(
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Immediately sign out every other active device except the caller's current device."""
    user_id = str(current_user.get("user_id") or "")
    current_sid = str(current_user.get("_session_id") or "")
    count = revoke_other_sessions(user_id, keep_session_id=current_sid)
    return {"status": "ok", "revoked_count": count}


@router.post("/sessions/{session_id}/acknowledge")
def acknowledge_new_device(
    session_id: str,
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Mark a new-device sign-in alert as recognized by the caller's current device."""
    user_id = str(current_user.get("user_id") or "")
    current_sid = str(current_user.get("_session_id") or "")
    acknowledge_session_alert(user_id, session_id, by_session_id=current_sid)
    return {"status": "acknowledged", "session_id": session_id}


@router.post("/logout")
def logout_current_session(
    current_user: dict = Depends(get_current_user),
) -> dict:
    """Revoke the caller's current JWT session server-side so it cannot be reused."""
    user_id = str(current_user.get("user_id") or "")
    current_sid = str(current_user.get("_session_id") or "")
    if current_sid:
        revoke_session(user_id, current_sid, reason="logout")
    return {"status": "signed_out"}
