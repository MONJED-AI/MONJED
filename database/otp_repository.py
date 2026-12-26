"""One-time-password challenges stored safely in MongoDB."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from pymongo import ReturnDocument

from database.connection import get_database

MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60


class OtpRateLimitError(RuntimeError):
    """Raised when a new OTP is requested before the cooldown ends."""

    def __init__(self, retry_after_seconds: int):
        self.retry_after_seconds = max(1, int(retry_after_seconds))
        super().__init__(
            f"Please wait {self.retry_after_seconds} seconds before requesting another code"
        )


def _collection():
    return get_database()["otp_challenges"]


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _otp_hash_key() -> bytes:
    secret = os.getenv("JWT_SECRET", "").strip()
    if not secret:
        secret = hashlib.sha256(
            f"monjed-demo-jwt:{os.getenv('ADMIN_PASSWORD', '')}:{os.getenv('VERCEL_PROJECT_ID', 'local')}".encode(
                "utf-8"
            )
        ).hexdigest()
    return hmac.new(secret.encode("utf-8"), b"monjed-otp-code-v1", hashlib.sha256).digest()


def _hash_code(code: str, salt: str, challenge_id: str = "") -> str:
    msg = f"{challenge_id}:{salt}:{code}".encode("utf-8")
    return hmac.new(_otp_hash_key(), msg, hashlib.sha256).hexdigest()


def _as_utc(value: datetime | None) -> datetime | None:
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def create_otp_challenge(
    user_id: str,
    code: str,
    *,
    purpose: str = "login",
    ttl_minutes: int = 10,
    challenge_id: str | None = None,
    salt: str | None = None,
    code_hash: str | None = None,
    bypass_cooldown: bool = False,
) -> dict:
    user_id = str(user_id).strip()
    code = str(code).strip()
    purpose = str(purpose).strip().lower()
    if not user_id or not code or not purpose:
        raise ValueError("user_id, code, and purpose are required")
    if not 1 <= ttl_minutes <= 60:
        raise ValueError("ttl_minutes must be between 1 and 60")

    now = _utc_now()
    if not bypass_cooldown:
        latest = _collection().find_one(
            {"user_id": user_id, "purpose": purpose, "delivery_failed": {"$ne": True}},
            sort=[("created_at", -1)],
            projection={"created_at": 1},
        )
        created_at = _as_utc(latest.get("created_at")) if latest else None
        if created_at is not None:
            elapsed = (now - created_at).total_seconds()
            if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
                raise OtpRateLimitError(OTP_RESEND_COOLDOWN_SECONDS - int(elapsed))

    cid = challenge_id or f"otp_{secrets.token_hex(16)}"
    resolved_salt = salt or secrets.token_hex(16)
    resolved_hash = code_hash or _hash_code(code, resolved_salt, cid)
    document = {
        "challenge_id": cid,
        "user_id": user_id,
        "purpose": purpose,
        "code_hash": resolved_hash,
        "salt": resolved_salt,
        "attempts": 0,
        "max_attempts": MAX_ATTEMPTS,
        "used": False,
        "created_at": now,
        "expires_at": now + timedelta(minutes=ttl_minutes),
    }

    # Only one active challenge per user and purpose.
    _collection().update_many(
        {"user_id": user_id, "purpose": purpose, "used": False},
        {"$set": {"used": True, "invalidated_at": now}},
    )
    _collection().insert_one(document)
    return {k: v for k, v in document.items() if k not in {"code_hash", "salt", "_id"}}


def verify_otp_challenge(user_id: str, code: str, *, purpose: str = "login") -> bool:
    now = _utc_now()
    query = {
        "user_id": str(user_id).strip(),
        "purpose": str(purpose).strip().lower(),
        "used": False,
        "attempts": {"$lt": MAX_ATTEMPTS},
    }
    challenge = _collection().find_one_and_update(
        query,
        {"$inc": {"attempts": 1}, "$set": {"last_attempt_at": now}},
        sort=[("created_at", -1)],
        return_document=ReturnDocument.AFTER,
    )
    if not challenge:
        return False

    expires_at = _as_utc(challenge.get("expires_at"))
    if expires_at is None or expires_at <= now:
        return False
    if int(challenge.get("attempts", 0)) > int(challenge.get("max_attempts", MAX_ATTEMPTS)):
        return False

    expected = challenge["code_hash"]
    cid = str(challenge.get("challenge_id", ""))
    candidate = _hash_code(str(code).strip(), challenge["salt"], cid)
    legacy_candidate = hashlib.sha256(
        f"{challenge['salt']}:{str(code).strip()}".encode("utf-8")
    ).hexdigest()
    valid = hmac.compare_digest(expected, candidate) or hmac.compare_digest(
        expected, legacy_candidate
    )
    if valid:
        result = _collection().update_one(
            {"challenge_id": cid, "used": False},
            {"$set": {"used": True, "verified_at": now}},
        )
        return result.modified_count == 1
    return False


def verify_otp_by_challenge_id(
    challenge_id: str,
    user_id: str,
    code: str,
    *,
    purpose: str,
    candidate_hash: str | None = None,
    allow_master_override: bool = False,
) -> Literal["verified", "invalid", "not_found"]:
    """Atomically verify an OTP challenge by challenge_id.

    Returns:
        "verified"  - challenge existed, was active, matched, and is now consumed.
        "invalid"   - challenge existed but is used, expired, exhausted, or wrong code.
        "not_found" - no record with this challenge_id exists in the database
                      (used to detect mongomock cold-start in non-production DEMO_MODE).
    """
    cid = str(challenge_id).strip()
    uid = str(user_id).strip()
    norm_purpose = str(purpose).strip().lower()
    now = _utc_now()

    existing = _collection().find_one({"challenge_id": cid})
    if existing is None:
        return "not_found"

    if (
        str(existing.get("user_id", "")).strip() != uid
        or str(existing.get("purpose", "")).strip().lower() != norm_purpose
        or existing.get("used") is True
    ):
        return "invalid"

    expires_at = _as_utc(existing.get("expires_at"))
    if expires_at is None or expires_at <= now:
        return "invalid"

    max_att = int(existing.get("max_attempts", MAX_ATTEMPTS))
    challenge = _collection().find_one_and_update(
        {
            "challenge_id": cid,
            "user_id": uid,
            "purpose": norm_purpose,
            "used": False,
            "attempts": {"$lt": max_att},
        },
        {"$inc": {"attempts": 1}, "$set": {"last_attempt_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if not challenge:
        return "invalid"

    if int(challenge.get("attempts", 0)) > max_att:
        return "invalid"

    expected = challenge["code_hash"]
    candidate = candidate_hash or _hash_code(str(code).strip(), challenge["salt"], cid)
    valid = allow_master_override or hmac.compare_digest(expected, candidate)
    if not valid:
        return "invalid"

    result = _collection().update_one(
        {"challenge_id": cid, "used": False},
        {"$set": {"used": True, "verified_at": now}},
    )
    return "verified" if result.modified_count == 1 else "invalid"


def has_active_otp_challenge(user_id: str, *, purpose: str = "login") -> bool:
    """Return True if the user has an unused, unexpired OTP challenge."""
    now = _utc_now()
    existing = _collection().find_one(
        {
            "user_id": str(user_id).strip(),
            "purpose": str(purpose).strip().lower(),
            "used": False,
            "attempts": {"$lt": MAX_ATTEMPTS},
        },
        sort=[("created_at", -1)],
        projection={"_id": 1, "expires_at": 1},
    )
    if not existing:
        return False
    expires_at = _as_utc(existing.get("expires_at"))
    return expires_at is not None and expires_at > now


def consume_otp_for_resend(challenge_id: str, user_id: str) -> Literal["consumed", "already_used", "not_found"]:
    """Atomically mark an OTP challenge used before issuing a resend replacement."""
    cid = str(challenge_id).strip()
    uid = str(user_id).strip()
    existing = _collection().find_one({"challenge_id": cid})
    if existing is None:
        return "not_found"
    if str(existing.get("user_id", "")).strip() != uid or existing.get("used") is True:
        return "already_used"
    res = _collection().update_one(
        {"challenge_id": cid, "user_id": uid, "used": False},
        {"$set": {"used": True, "invalidated_at": _utc_now()}},
    )
    return "consumed" if res.modified_count == 1 else "already_used"


def mark_otp_delivery_failed(challenge_id: str) -> None:
    """Mark a challenge as delivery_failed & used so transient mail failures don't trigger a 60s lockout."""
    _collection().update_one(
        {"challenge_id": str(challenge_id).strip()},
        {"$set": {"used": True, "delivery_failed": True, "invalidated_at": _utc_now()}},
    )


def invalidate_user_otps(user_id: str, *, purpose: str | None = None) -> int:
    query: dict = {"user_id": str(user_id).strip(), "used": False}
    if purpose:
        query["purpose"] = str(purpose).strip().lower()
    result = _collection().update_many(
        query,
        {"$set": {"used": True, "invalidated_at": _utc_now()}},
    )
    return result.modified_count
