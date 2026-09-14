"""Automatic, concurrency-safe dispatch for pending assistance requests."""

from __future__ import annotations

from datetime import datetime, timezone

from app.engines.volunteer_matching import match_volunteer
from app.schemas.assistance import AssistanceRequestRecord
from app.services.assistance_store import assign_request, get_pending_requests
from app.services.volunteer_store import (
    claim_volunteer,
    get_all_volunteers,
    get_volunteer,
    release_claimed_volunteer,
)


_PRIORITY_RANK = {
    "critical": 0,
    "high": 1,
    "moderate": 2,
    "medium": 2,
    "low": 3,
}


def _created_at_value(request: AssistanceRequestRecord) -> datetime:
    created_at = request.created_at
    if isinstance(created_at, datetime):
        if created_at.tzinfo is None:
            return created_at.replace(tzinfo=timezone.utc)
        return created_at.astimezone(timezone.utc)
    return datetime.max.replace(tzinfo=timezone.utc)


def _pending_order(request: AssistanceRequestRecord) -> tuple[int, datetime, str]:
    priority = str(request.priority).strip().lower()
    return (
        _PRIORITY_RANK.get(priority, len(_PRIORITY_RANK)),
        _created_at_value(request),
        request.request_id,
    )


def dispatch_next_pending_for_volunteer(
    volunteer_id: str,
) -> AssistanceRequestRecord | None:
    """Assign the highest-priority oldest compatible request to one responder.

    The volunteer claim and request transition are conditional MongoDB updates.
    Consequently, concurrent API workers cannot successfully allocate the same
    volunteer or the same pending request twice.
    """
    volunteer_id = str(volunteer_id or "").strip()
    if not volunteer_id:
        return None

    volunteer = get_volunteer(volunteer_id)
    if volunteer is None or not volunteer.available:
        return None

    compatible = [
        request
        for request in sorted(get_pending_requests(), key=_pending_order)
        if match_volunteer(request=request, volunteers=[volunteer]) is not None
    ]
    if not compatible:
        return None

    claimed = claim_volunteer(volunteer_id)
    if claimed is None:
        return None

    try:
        for request in compatible:
            assigned = assign_request(request.request_id, volunteer_id)
            if assigned is not None:
                return assigned
    except Exception:
        release_claimed_volunteer(volunteer_id)
        raise

    # Every compatible request was claimed concurrently by another worker.
    release_claimed_volunteer(volunteer_id)
    return None


def dispatch_pending_requests() -> list[AssistanceRequestRecord]:
    """Use every currently available responder to drain the pending queue.

    Each per-volunteer dispatch re-reads current state and relies on atomic
    claims, so this remains safe if several workers invoke it concurrently.
    """
    assigned_requests: list[AssistanceRequestRecord] = []
    available_ids = sorted(
        volunteer.volunteer_id
        for volunteer in get_all_volunteers()
        if volunteer.available
    )
    for volunteer_id in available_ids:
        assigned = dispatch_next_pending_for_volunteer(volunteer_id)
        if assigned is not None:
            assigned_requests.append(assigned)
    return assigned_requests
