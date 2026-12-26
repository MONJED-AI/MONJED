"""Proxy-aware sliding-window rate limiter for auth and public endpoints."""

from __future__ import annotations

from collections import defaultdict, deque
import threading
import time

from fastapi import HTTPException, Request, status

_lock = threading.RLock()
_buckets: dict[str, deque[float]] = defaultdict(deque)
_blocked_total: int = 0
_MAX_KEYS = 4096


def extract_client_ip(request: Request | None) -> str:
    """Extract client IP safely behind Vercel / reverse proxies."""
    if request is None:
        return "unknown"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first[:64]
    real_ip = request.headers.get("x-real-ip")
    if real_ip and real_ip.strip():
        return real_ip.strip()[:64]
    if request.client and request.client.host:
        return str(request.client.host)[:64]
    return "unknown"


def enforce_rate_limit(
    *,
    scope: str,
    key: str,
    max_requests: int,
    window_seconds: int,
    detail: str = "Too many requests. Please wait before trying again.",
) -> None:
    """Enforce a sliding-window rate limit; raise HTTP 429 with Retry-After on breach."""
    global _blocked_total
    now = time.monotonic()
    bucket_key = f"{scope}:{key.strip().lower()}"

    with _lock:
        if len(_buckets) > _MAX_KEYS:
            stale = [
                k for k, dq in _buckets.items() if not dq or now - dq[-1] >= window_seconds
            ]
            for k in stale:
                _buckets.pop(k, None)

        dq = _buckets[bucket_key]
        while dq and now - dq[0] >= window_seconds:
            dq.popleft()

        if len(dq) >= max_requests:
            retry_after = max(1, int(window_seconds - (now - dq[0])))
            _blocked_total += 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=detail,
                headers={"Retry-After": str(retry_after)},
            )

        dq.append(now)


def rate_limiter_stats() -> dict[str, int]:
    with _lock:
        return {
            "active_buckets": len(_buckets),
            "blocked_requests": _blocked_total,
        }


def reset_rate_limiter() -> None:
    global _blocked_total
    with _lock:
        _buckets.clear()
        _blocked_total = 0
