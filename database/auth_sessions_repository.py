"""Opaque authentication sessions; raw bearer tokens are never persisted."""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from pymongo import ReturnDocument

from database.connection import get_database


def _collection():
    return get_database()["auth_sessions"]


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id: str, role: str, *, ttl_hours: int = 12) -> tuple[str, dict]:
    user_id = str(user_id).strip()
    role = str(role).strip().lower()
    if not user_id or not role:
        raise ValueError("user_id and role are required")
    if not 1 <= ttl_hours <= 168:
        raise ValueError("ttl_hours must be between 1 and 168")

    raw_token = secrets.token_urlsafe(48)
    now = _utc_now()
    document = {
        "session_id": f"session_{secrets.token_hex(16)}",
        "token_hash": _token_hash(raw_token),
        "user_id": user_id,
        "role": role,
        "revoked": False,
        "created_at": now,
        "expires_at": now + timedelta(hours=ttl_hours),
        "last_seen_at": now,
    }
    _collection().insert_one(document)
    public = {k: v for k, v in document.items() if k not in {"token_hash", "_id"}}
    return raw_token, public


def get_active_session(raw_token: str) -> dict | None:
    if not raw_token:
        return None
    now = _utc_now()
    session = _collection().find_one_and_update(
        {
            "token_hash": _token_hash(raw_token),
            "revoked": False,
            "expires_at": {"$gt": now},
        },
        {"$set": {"last_seen_at": now}},
        projection={"_id": 0, "token_hash": 0},
        return_document=ReturnDocument.AFTER,
    )
    return session


def revoke_session(raw_token: str) -> bool:
    if not raw_token:
        return False
    result = _collection().update_one(
        {"token_hash": _token_hash(raw_token), "revoked": False},
        {"$set": {"revoked": True, "revoked_at": _utc_now()}},
    )
    return result.modified_count == 1


def revoke_user_sessions(user_id: str) -> int:
    result = _collection().update_many(
        {"user_id": str(user_id).strip(), "revoked": False},
        {"$set": {"revoked": True, "revoked_at": _utc_now()}},
    )
    return result.modified_count
