"""Explicit Africa's Talking sandbox diagnostics for the operations UI."""

import os
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.services.sms.africas_talking import send_sms
from app.services.sms.config import AFRICAS_TALKING_USERNAME
from app.services.auth_service import require_roles


router = APIRouter(prefix="/sms", tags=["SMS"])
_rate_lock = Lock()
_request_times: dict[str, deque[float]] = defaultdict(deque)
_RATE_WINDOW_SECONDS = 60
_RATE_LIMIT = 10


class SmsSimulationRequest(BaseModel):
    phone: str = Field(..., min_length=8, max_length=20)
    message: str = Field(
        default="MONJED SMS sandbox simulation successful.",
        min_length=1,
        max_length=1600,
    )


def _enforce_rate_limit(user_id: str) -> None:
    now = time.monotonic()
    with _rate_lock:
        timestamps = _request_times[user_id]
        while timestamps and now - timestamps[0] >= _RATE_WINDOW_SECONDS:
            timestamps.popleft()
        if len(timestamps) >= _RATE_LIMIT:
            retry_after = max(1, int(_RATE_WINDOW_SECONDS - (now - timestamps[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="SMS simulation rate limit exceeded.",
                headers={"Retry-After": str(retry_after)},
            )
        timestamps.append(now)


@router.post("/simulate", response_model=dict)
def simulate_sms(
    payload: SmsSimulationRequest,
    current_user: dict = Depends(require_roles("admin")),
) -> dict:
    """Send one test message and expose the normalized provider result."""
    _enforce_rate_limit(str(current_user["user_id"]))

    if AFRICAS_TALKING_USERNAME.lower() != "sandbox":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="SMS simulation endpoint is available only in sandbox mode.",
        )

    result = send_sms(payload.phone.strip(), payload.message.strip())
    if not result.get("success", False):
        demo_mode = os.getenv("SMS_DEMO_MODE", "false").strip().lower() in {
            "1", "true", "yes", "on"
        }

        if demo_mode:
            return {
                "success": True,
                "provider": "MONJED_DEMO_SIMULATOR",
                "delivery_mode": "demo_simulation",
                "message_id": f"demo_sms_{uuid4().hex}",
                "phone": payload.phone.strip(),
                "message": payload.message.strip(),
                "simulated_at": datetime.now(timezone.utc).isoformat(),
                "notice": (
                    "Pitch-safe internal simulation. No carrier SMS was sent."
                ),
                "upstream_attempt": result,
            }

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "message": "Africa's Talking rejected the SMS simulation.",
                "provider_result": result,
            },
        )

    return result
