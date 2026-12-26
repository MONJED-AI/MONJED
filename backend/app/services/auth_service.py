"""Password hashing, JWT issuance, and FastAPI authorization helpers."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from collections.abc import Callable
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database.session_repository import is_session_revoked
from database.users_repository import get_user


PBKDF2_ITERATIONS = 310_000
JWT_ALGORITHM = "HS256"
OTP_TOKEN_TYPE = "MONJED_OTP"
OTP_TTL_SECONDS = 600
OTP_RESEND_MAX_WINDOW_SECONDS = 1800
JWT_TTL_SECONDS = int(os.getenv("JWT_TTL_SECONDS", "43200"))
_bearer = HTTPBearer(auto_error=False)
logger = logging.getLogger(__name__)


def _otp_signing_secret() -> bytes:
    """Domain-separated subkey so access JWTs and OTP tokens can never cross-validate."""
    return hmac.new(_jwt_secret(), b"monjed-otp-v1", hashlib.sha256).digest()


def compute_otp_code_hash(code: str, salt: str, challenge_id: str) -> str:
    """Compute server-keyed HMAC-SHA256 hash of a 6-digit OTP code."""
    key = hmac.new(_jwt_secret(), b"monjed-otp-code-v1", hashlib.sha256).digest()
    msg = f"{challenge_id}:{salt}:{str(code).strip()}".encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def generate_otp_token(
    *,
    challenge_id: str,
    user_id: str,
    email: str,
    role: str,
    purpose: str,
    salt: str,
    code_hash: str,
    display_name: str | None = None,
    zone_id: str | None = None,
    country: str | None = None,
    preferred_language: str = "en",
    resend_count: int = 0,
    ttl_seconds: int = OTP_TTL_SECONDS,
) -> str:
    """Create a domain-separated HMAC-SHA256 signed OTP challenge token."""
    now = int(time.time())
    header = {"alg": JWT_ALGORITHM, "typ": OTP_TOKEN_TYPE}
    payload = {
        "cid": str(challenge_id),
        "sub": str(user_id),
        "email": str(email).strip().lower(),
        "role": str(role).strip().lower(),
        "display_name": display_name,
        "zone_id": zone_id,
        "country": country,
        "preferred_language": preferred_language or "en",
        "purpose": str(purpose).strip().lower(),
        "salt": str(salt),
        "code_hash": str(code_hash),
        "rc": int(resend_count),
        "iat": now,
        "exp": now + int(ttl_seconds),
    }
    encoded_header = _b64url_encode(
        json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    encoded_payload = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signing_input = f"{encoded_header}.{encoded_payload}"
    signature = hmac.new(
        _otp_signing_secret(), signing_input.encode("ascii"), hashlib.sha256
    ).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def decode_otp_token(
    token: str,
    *,
    allow_expired_for_resend: bool = False,
) -> dict[str, Any]:
    """Verify domain-separated OTP token signature, header type, and lifetime."""
    try:
        encoded_header, encoded_payload, encoded_signature = token.split(".")
        signing_input = f"{encoded_header}.{encoded_payload}"
        expected_signature = hmac.new(
            _otp_signing_secret(), signing_input.encode("ascii"), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(
            expected_signature, _b64url_decode(encoded_signature)
        ):
            raise ValueError("invalid otp token signature")

        header = json.loads(_b64url_decode(encoded_header))
        payload = json.loads(_b64url_decode(encoded_payload))
        if header.get("alg") != JWT_ALGORITHM or header.get("typ") != OTP_TOKEN_TYPE:
            raise ValueError("unsupported otp token header")

        now = int(time.time())
        iat = payload.get("iat")
        exp = payload.get("exp")
        if not isinstance(iat, int) or iat > now + 60:
            raise ValueError("invalid iat claim")
        if not isinstance(exp, int):
            raise ValueError("invalid exp claim")
        if allow_expired_for_resend:
            if now - iat > OTP_RESEND_MAX_WINDOW_SECONDS:
                raise ValueError("resend window expired")
        elif exp <= now:
            raise ValueError("expired otp token")

        for required in ("cid", "sub", "email", "role", "purpose", "salt", "code_hash"):
            if not str(payload.get(required, "")).strip():
                raise ValueError(f"missing {required} claim")
        return payload
    except (UnicodeError, ValueError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired verification session. Please sign in again.",
        ) from exc


def _b64url_encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    decoded = base64.urlsafe_b64decode(value + padding)
    if _b64url_encode(decoded) != value:
        raise ValueError("non-canonical base64url encoding")
    return decoded


def _jwt_secret() -> bytes:
    secret = os.getenv("JWT_SECRET", "").strip()
    environment = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo_mode = os.getenv("DEMO_MODE", "false").strip().lower() in {
        "1", "true", "yes", "on"
    }
    if not secret:
        if environment == "production":
            raise RuntimeError("JWT_SECRET is required in production")
        if demo_mode:
            seed = f"monjed-demo-jwt:{os.getenv('ADMIN_PASSWORD', '')}:{os.getenv('VERCEL_PROJECT_ID', 'local')}"
            secret = hashlib.sha256(seed.encode("utf-8")).hexdigest()
        else:
            # Stable only within this Python process; development tokens are
            # intentionally invalidated after restart when no secret is configured.
            secret = _development_secret
    if environment == "production" and len(secret) < 32:
        raise RuntimeError("JWT_SECRET must contain at least 32 characters")
    return secret.encode("utf-8")


_development_secret = secrets.token_urlsafe(48)


def hash_password(password: str) -> str:
    if not isinstance(password, str) or not password:
        raise ValueError("password must be a non-empty string")
    salt = secrets.token_bytes(16)
    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return (
        f"pbkdf2_sha256${PBKDF2_ITERATIONS}$"
        f"{base64.b64encode(salt).decode('ascii')}$"
        f"{base64.b64encode(password_hash).decode('ascii')}"
    )


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, iterations_text, salt_b64, hash_b64 = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        iterations = int(iterations_text)
        if not 100_000 <= iterations <= 2_000_000:
            return False
        salt = base64.b64decode(salt_b64, validate=True)
        expected_hash = base64.b64decode(hash_b64, validate=True)
        actual_hash = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt,
            iterations,
        )
        return hmac.compare_digest(actual_hash, expected_hash)
    except (AttributeError, TypeError, ValueError):
        return False


def generate_access_token(
    user_id: str,
    role: str,
    *,
    expires_in_seconds: int | None = None,
    jti: str | None = None,
) -> str:
    """Create a signed JWT containing only minimal authorization claims."""
    user_id = str(user_id).strip()
    role = str(role).strip().lower()
    if not user_id or not role:
        raise ValueError("user_id and role are required")

    ttl = JWT_TTL_SECONDS if expires_in_seconds is None else expires_in_seconds
    if not 300 <= ttl <= 604_800:
        raise ValueError("token lifetime must be between 5 minutes and 7 days")
    now = int(time.time())
    header = {"alg": JWT_ALGORITHM, "typ": "JWT"}
    payload = {
        "sub": user_id,
        "role": role,
        "iat": now,
        "exp": now + ttl,
        "jti": (jti or secrets.token_hex(16)),
    }
    encoded_header = _b64url_encode(
        json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    encoded_payload = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signing_input = f"{encoded_header}.{encoded_payload}"
    signature = hmac.new(
        _jwt_secret(), signing_input.encode("ascii"), hashlib.sha256
    ).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def decode_access_token(token: str) -> dict[str, Any]:
    """Validate signature, claims, and expiry, then return JWT claims."""
    try:
        encoded_header, encoded_payload, encoded_signature = token.split(".")
        signing_input = f"{encoded_header}.{encoded_payload}"
        expected_signature = hmac.new(
            _jwt_secret(), signing_input.encode("ascii"), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(
            expected_signature, _b64url_decode(encoded_signature)
        ):
            raise ValueError("invalid signature")

        header = json.loads(_b64url_decode(encoded_header))
        payload = json.loads(_b64url_decode(encoded_payload))
        if header.get("alg") != JWT_ALGORITHM or header.get("typ") != "JWT":
            raise ValueError("unsupported JWT header")
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= int(time.time()):
            raise ValueError("expired token")
        if not isinstance(payload.get("iat"), int) or payload["iat"] > int(time.time()) + 60:
            raise ValueError("invalid issued-at claim")
        if not str(payload.get("sub", "")).strip() or not str(payload.get("role", "")).strip():
            raise ValueError("missing authorization claims")
        return payload
    except (UnicodeError, ValueError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    claims = decode_access_token(credentials.credentials)
    session_id = str(claims.get("jti") or "").strip()
    if session_id and is_session_revoked(session_id):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session was signed out from another device. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = get_user(str(claims["sub"]))
    if user is None:
        env = os.getenv("ENVIRONMENT", "development").strip().lower()
        demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
        if env != "production" and demo:
            return {
                "user_id": str(claims["sub"]),
                "role": str(claims["role"]).strip().lower(),
                "display_name": "MONJED User",
                "is_verified": True,
                "_session_id": session_id,
            }
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The authenticated account is unavailable or unverified.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.get("is_verified", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The authenticated account is unavailable or unverified.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    # Database role is authoritative; a stale token cannot elevate privileges.
    if str(user.get("role", "")).strip().lower() != str(claims["role"]).lower():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication claims are no longer valid.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    out = dict(user)
    out["_session_id"] = session_id
    return out


def require_roles(*allowed_roles: str) -> Callable:
    normalized = {str(role).strip().lower() for role in allowed_roles if str(role).strip()}
    if not normalized:
        raise ValueError("at least one allowed role is required")

    def dependency(current_user: dict = Depends(get_current_user)) -> dict:
        role = str(current_user.get("role", "")).strip().lower()
        if role not in normalized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return current_user

    return dependency


def validate_auth_configuration() -> None:
    """Fail startup when production authentication settings are unsafe."""
    _jwt_secret()
    if not 300 <= JWT_TTL_SECONDS <= 604_800:
        raise RuntimeError("JWT_TTL_SECONDS must be between 300 and 604800")
    environment = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo_mode = os.getenv("DEMO_MODE", "false").strip().lower() in {
        "1", "true", "yes", "on"
    }
    if environment == "production" and demo_mode:
        logger.warning(
            "DEMO_MODE is set in production; DEMO_MASTER_OTP is ignored when ENVIRONMENT=production."
        )
