"""Multi-device user session tracking, new-device alerts, and instant revocation.

Stores per-JWT (`jti`) session records in MongoDB (`user_sessions`) with an
in-process synchronized mirror so session revocation and cross-device sign-in
detection remain fast and reliable across both MongoDB Atlas and serverless runs.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import threading
from typing import Any
from urllib.parse import unquote

from database.connection import get_database

_COLLECTION = "user_sessions"
_mem_lock = threading.Lock()
_revoked_jti_mem: set[str] = set()


def reset_session_store() -> None:
    """Clear in-memory revocation cache (used by tests)."""
    with _mem_lock:
        _revoked_jti_mem.clear()


def parse_device_info(user_agent: str | None) -> dict[str, str]:
    """Extract clean, human-readable browser, OS, and device type from User-Agent."""
    ua = str(user_agent or "").strip()
    low = ua.lower()

    if "ipad" in low or ("android" in low and "mobile" not in low) or "tablet" in low:
        device_type = "tablet"
    elif "iphone" in low or "android" in low or "mobile" in low:
        device_type = "mobile"
    else:
        device_type = "desktop"

    if "edg/" in low or "edga/" in low or "edgios/" in low:
        browser = "Edge"
    elif "opr/" in low or "opera" in low:
        browser = "Opera"
    elif "firefox/" in low or "fxios/" in low:
        browser = "Firefox"
    elif "chrome/" in low or "crios/" in low:
        browser = "Chrome"
    elif "safari/" in low:
        browser = "Safari"
    else:
        browser = "Web Browser"

    if "iphone" in low:
        os_name = "iPhone"
    elif "ipad" in low:
        os_name = "iPad"
    elif "android" in low:
        os_name = "Android"
    elif "windows" in low:
        os_name = "Windows"
    elif "mac os x" in low or "macintosh" in low:
        os_name = "macOS"
    elif "linux" in low:
        os_name = "Linux"
    else:
        os_name = "Unknown OS"

    return {
        "browser": browser,
        "os": os_name,
        "device_type": device_type,
        "device_label": f"{browser} on {os_name}",
    }


def mask_ip(ip_address: str | None) -> str:
    """Return a readable yet privacy-conscious network address string."""
    raw = str(ip_address or "").strip()
    if not raw or raw == "unknown":
        return "Unknown network"
    if "." in raw:
        parts = raw.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.*.*"
    if ":" in raw:
        parts = raw.split(":")
        return f"{parts[0]}:{parts[1]}::*"
    return raw[:32]


def extract_geo_location(headers: Any) -> str:
    """Read optional Vercel/edge city & country headers safely."""
    if not headers:
        return "Detected network"
    city_raw = headers.get("x-vercel-ip-city") or ""
    country_raw = headers.get("x-vercel-ip-country") or headers.get("cf-ipcountry") or ""
    city = unquote(str(city_raw)).strip()[:60]
    country = str(country_raw).strip().upper()[:8]
    if city and country:
        return f"{city}, {country}"
    if country:
        return country
    return "Detected network"


def _as_utc(value: Any) -> datetime:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                return parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _public_session_view(doc: dict[str, Any], current_session_id: str | None) -> dict[str, Any]:
    sid = str(doc.get("session_id") or "")
    return {
        "session_id": sid,
        "is_current": bool(current_session_id and sid == current_session_id),
        "device_label": doc.get("device_label") or "Web Browser",
        "browser": doc.get("browser") or "Web Browser",
        "os": doc.get("os") or "Unknown OS",
        "device_type": doc.get("device_type") or "desktop",
        "ip_masked": doc.get("ip_masked") or "Unknown network",
        "location": doc.get("location") or "Detected network",
        "created_at": _as_utc(doc.get("created_at")).isoformat(),
        "last_seen_at": _as_utc(doc.get("last_seen_at")).isoformat(),
    }


def create_user_session(
    *,
    session_id: str,
    user_id: str,
    role: str,
    user_agent: str | None,
    ip_address: str | None,
    location: str | None,
    ttl_seconds: int,
) -> tuple[dict[str, Any], int]:
    """Persist a newly issued device session and return (session_doc, other_active_count)."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=int(ttl_seconds))
    dev = parse_device_info(user_agent)

    db = get_database()
    col = db[_COLLECTION]

    # Count existing unrevoked, unexpired sessions for this user BEFORE inserting the new one
    existing_docs = list(col.find({"user_id": user_id, "revoked": False}))
    other_active_count = sum(
        1
        for d in existing_docs
        if str(d.get("session_id")) != session_id and _as_utc(d.get("expires_at")) > now
    )

    record = {
        "session_id": session_id,
        "user_id": user_id,
        "role": role,
        "device_label": dev["device_label"],
        "browser": dev["browser"],
        "os": dev["os"],
        "device_type": dev["device_type"],
        "ip_masked": mask_ip(ip_address),
        "location": (location or "Detected network")[:80],
        "created_at": now,
        "last_seen_at": now,
        "expires_at": expires_at,
        "revoked": False,
        "revoked_at": None,
        "revoked_reason": None,
        "alert_acknowledged_by": [session_id],
    }
    col.insert_one(dict(record))
    return record, other_active_count


def is_session_revoked(session_id: str | None) -> bool:
    """Return True if a JWT's `jti` has been explicitly revoked."""
    sid = str(session_id or "").strip()
    if not sid:
        return False
    with _mem_lock:
        if sid in _revoked_jti_mem:
            return True
    try:
        db = get_database()
        doc = db[_COLLECTION].find_one({"session_id": sid})
    except Exception:
        return False
    if doc and bool(doc.get("revoked")):
        with _mem_lock:
            _revoked_jti_mem.add(sid)
        return True
    return False


def list_active_sessions(
    user_id: str,
    current_session_id: str | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Return (active_sessions, unseen_new_devices) for the authenticated user."""
    now = datetime.now(timezone.utc)
    db = get_database()
    col = db[_COLLECTION]

    if current_session_id:
        col.update_one(
            {"session_id": current_session_id, "user_id": user_id, "revoked": False},
            {"$set": {"last_seen_at": now}},
        )

    docs = list(col.find({"user_id": user_id, "revoked": False}))
    active_docs = [d for d in docs if _as_utc(d.get("expires_at")) > now]
    active_docs.sort(key=lambda d: _as_utc(d.get("created_at")), reverse=True)

    current_doc = next(
        (d for d in active_docs if str(d.get("session_id")) == str(current_session_id or "")),
        None,
    )
    current_created = _as_utc(current_doc.get("created_at")) if current_doc else None

    unseen_new: list[dict[str, Any]] = []
    for d in active_docs:
        sid = str(d.get("session_id") or "")
        if current_session_id and sid == current_session_id:
            continue
        ack_list = d.get("alert_acknowledged_by") or []
        if current_session_id and current_session_id in ack_list:
            continue
        # Alert the original device when another device signed in AFTER this device
        if current_created is None or _as_utc(d.get("created_at")) > current_created:
            unseen_new.append(_public_session_view(d, current_session_id))

    views = [_public_session_view(d, current_session_id) for d in active_docs]
    return views, unseen_new


def revoke_session(
    user_id: str,
    session_id: str,
    *,
    reason: str = "revoked_by_user",
) -> bool:
    """Revoke a single session owned by `user_id`. Returns True if a session was revoked."""
    sid = str(session_id or "").strip()
    if not sid:
        return False
    db = get_database()
    now = datetime.now(timezone.utc)
    res = db[_COLLECTION].update_one(
        {"session_id": sid, "user_id": user_id, "revoked": False},
        {"$set": {"revoked": True, "revoked_at": now, "revoked_reason": reason}},
    )
    if res.modified_count > 0:
        with _mem_lock:
            _revoked_jti_mem.add(sid)
        return True
    # Also mark in-memory if caller is revoking their own current jti on cold start
    if reason == "logout":
        with _mem_lock:
            _revoked_jti_mem.add(sid)
        return True
    return False


def revoke_other_sessions(user_id: str, keep_session_id: str) -> int:
    """Revoke all active sessions for `user_id` except `keep_session_id`."""
    db = get_database()
    col = db[_COLLECTION]
    now = datetime.now(timezone.utc)
    others = list(
        col.find(
            {
                "user_id": user_id,
                "revoked": False,
                "session_id": {"$ne": keep_session_id},
            }
        )
    )
    if not others:
        return 0
    sids = [str(d.get("session_id") or "") for d in others if d.get("session_id")]
    col.update_many(
        {"user_id": user_id, "revoked": False, "session_id": {"$ne": keep_session_id}},
        {
            "$set": {
                "revoked": True,
                "revoked_at": now,
                "revoked_reason": "revoked_other_devices",
            }
        },
    )
    with _mem_lock:
        _revoked_jti_mem.update(sids)
    return len(sids)


def acknowledge_session_alert(
    user_id: str,
    target_session_id: str,
    by_session_id: str,
) -> bool:
    """Mark a new-device login alert as recognized by `by_session_id`."""
    if not target_session_id or not by_session_id:
        return False
    db = get_database()
    res = db[_COLLECTION].update_one(
        {"session_id": target_session_id, "user_id": user_id},
        {"$addToSet": {"alert_acknowledged_by": by_session_id}},
    )
    return res.matched_count > 0
