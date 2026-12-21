"""One-time-password challenges stored safely in MongoDB."""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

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


def _hash_code(code: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{code}".encode("utf-8")).hexdigest()


def create_otp_challenge(
    user_id: str,
    code: str,
    *,
    purpose: str = "login",
    ttl_minutes: int = 10,
) -> dict:
    user_id = str(user_id).strip()
    code = str(code).strip()
    purpose = str(purpose).strip().lower()
    if not user_id or not code or not purpose:
        raise ValueError("user_id, code, and purpose are required")
    if not 1 <= ttl_minutes <= 60:
        raise ValueError("ttl_minutes must be between 1 and 60")

    now = _utc_now()
    latest = _collection().find_one(
        {"user_id": user_id, "purpose": purpose},
        sort=[("created_at", -1)],
        projection={"created_at": 1},
    )
    if latest and isinstance(latest.get("created_at"), datetime):
        created_at = latest["created_at"]
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        elapsed = (now - created_at).total_seconds()
        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            raise OtpRateLimitError(OTP_RESEND_COOLDOWN_SECONDS - int(elapsed))

    salt = secrets.token_hex(16)
    document = {
        "challenge_id": f"otp_{secrets.token_hex(16)}",
        "user_id": user_id,
        "purpose": purpose,
        "code_hash": _hash_code(code, salt),
        "salt": salt,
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
        "expires_at": {"$gt": now},
        "$expr": {"$lt": ["$attempts", "$max_attempts"]},
    }
    challenge = _collection().find_one_and_update(
        query,
        {"$inc": {"attempts": 1}, "$set": {"last_attempt_at": now}},
        sort=[("created_at", -1)],
        return_document=ReturnDocument.AFTER,
    )
    if not challenge:
        return False

    valid = hmac.compare_digest(
        challenge["code_hash"],
        _hash_code(str(code).strip(), challenge["salt"]),
    )
    if valid:
        result = _collection().update_one(
            {"challenge_id": challenge["challenge_id"], "used": False},
            {"$set": {"used": True, "verified_at": now}},
        )
        return result.modified_count == 1
    return False


def has_active_otp_challenge(user_id: str, *, purpose: str = "login") -> bool:
    """Return True if the user has an unused, unexpired OTP challenge."""
    now = _utc_now()
    existing = _collection().find_one(
        {
            "user_id": str(user_id).strip(),
            "purpose": str(purpose).strip().lower(),
            "used": False,
            "expires_at": {"$gt": now},
            "$expr": {"$lt": ["$attempts", "$max_attempts"]},
        },
        projection={"_id": 1},
    )
    return existing is not None


def invalidate_user_otps(user_id: str, *, purpose: str | None = None) -> int:
    query: dict = {"user_id": str(user_id).strip(), "used": False}
    if purpose:
        query["purpose"] = str(purpose).strip().lower()
    result = _collection().update_many(
        query,
        {"$set": {"used": True, "invalidated_at": _utc_now()}},
    )
    return result.modified_count
