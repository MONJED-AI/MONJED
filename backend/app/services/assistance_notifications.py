"""Best-effort, auditable SMS notifications for assistance workflows."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.services.sms.africas_talking import send_sms
from database.assistance_repository import update_assistance_request
from database.users_repository import get_user
from database.volunteers_repository import get_volunteer


logger = logging.getLogger(__name__)


def _notification_summary(result: dict) -> dict:
    """Persist useful delivery state without copying provider internals."""
    return {
        "success": bool(result.get("success", False)),
        "provider": str(result.get("provider", "AFRICAS_TALKING")),
        "stage": result.get("stage"),
        "status_code": result.get("status_code"),
        "attempted_at": datetime.now(timezone.utc),
    }


def _volunteer_phone(volunteer_id: str) -> str | None:
    volunteer = get_volunteer(volunteer_id)
    if not volunteer:
        return None
    direct_phone = volunteer.get("phone") or volunteer.get("phone_number")
    if direct_phone:
        return str(direct_phone).strip()
    linked_user_id = str(volunteer.get("linked_user_id", "")).strip()
    if not linked_user_id:
        return None
    user = get_user(linked_user_id)
    if not user:
        return None
    phone = user.get("phone") or user.get("phone_number")
    return str(phone).strip() if phone else None


def notify_requester_received(phone: str, request_id: str) -> dict:
    message = f"MONJED received your emergency request {request_id}. Keep your phone available."
    result = send_sms(phone, message)
    try:
        update_assistance_request(
            request_id,
            {"requester_notification": _notification_summary(result)},
        )
    except Exception:
        logger.exception("Could not persist requester notification status")
    return result


def notify_volunteer_assignment(volunteer_id: str, request) -> dict:
    phone = _volunteer_phone(volunteer_id)
    if not phone:
        result = {
            "success": False,
            "provider": "INTERNAL",
            "stage": "recipient_lookup",
            "error": "Responder has no linked phone number.",
        }
    else:
        support_needs = list(getattr(request, "support_needs", None) or [])
        preparation = {
            "pregnant": "pregnancy-aware support",
            "menstrual_support": "menstrual supplies and water",
            "child_present": "child-safe support",
            "diabetes": "diabetes-aware support",
        }
        notes = [preparation[item] for item in support_needs if item in preparation]
        needs_text = f" Prepare: {', '.join(notes)}." if notes else ""
        people_count = int(getattr(request, "people_count", 1) or 1)
        message = (
            f"MONJED emergency {request.request_id}: {request.request_type} "
            f"in {request.location}. Priority: {request.priority}. People: {people_count}."
            f"{needs_text} Open your dashboard now."
        )
        result = send_sms(phone, message)

    try:
        update_assistance_request(
            request.request_id,
            {"responder_notification": _notification_summary(result)},
        )
    except Exception:
        logger.exception("Could not persist responder notification status")
    return result
