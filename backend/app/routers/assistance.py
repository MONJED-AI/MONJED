from collections import defaultdict, deque
import logging
from threading import Lock
from time import monotonic

from fastapi import APIRouter, HTTPException, BackgroundTasks, Depends, Request, status
from typing import Optional, List

from app.schemas.assistance import (
    AssistanceRequestInput,
    AssistanceRequestRecord,
    DistressRequest,
)

from app.schemas.volunteer import (
    VolunteerAvailabilityUpdate,
    VolunteerInput,
    VolunteerRecord,
)

from app.services.assistance_store import (
    create_assistance_request,
    get_request,
    get_pending_requests,
    get_all_requests,
    assign_request,
    start_request,
    resolve_request,
)

from app.services.volunteer_store import (
    add_volunteer,
    get_all_volunteers,
    get_available_volunteers,
    get_volunteer,
    set_volunteer_availability,
    claim_volunteer,
    release_claimed_volunteer,
)

from app.engines.volunteer_matching import match_volunteer

# Repositories & Services for Automatic Guest handling
from database.users_repository import get_or_create_guest_user
from app.services.assistance_notifications import (
    notify_requester_received,
    notify_volunteer_assignment,
)
from app.services.auto_dispatch import (
    dispatch_next_pending_for_volunteer,
    dispatch_pending_requests,
)


logger = logging.getLogger(__name__)
from app.services.auth_service import get_current_user, require_roles
from database.volunteers_repository import get_volunteer_by_user


# ============================================================
# ROUTER CONFIGURATION
# ============================================================

router = APIRouter(
    prefix="/assistance",
    tags=["Assistance & Volunteers"],
)


# ============================================================
# HELPERS
# ============================================================

def _get_request_or_404(request_id: str) -> AssistanceRequestRecord:
    request = get_request(request_id)
    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Assistance request not found.",
        )
    return request


def _requires_trained_responder(request: AssistanceRequestRecord) -> bool:
    return (
        request.requires_trained_responder
        or request.request_type == "rescue_support"
    )


_GUEST_PRIORITY_BY_REQUEST_TYPE = {
    "rescue_support": "critical",
    "medical_support": "critical",
    "evacuation": "high",
    "transportation": "high",
    "mobility_assistance": "high",
    "other": "moderate",
}


def _guest_request_priority(request_type: str) -> str:
    """Assign priority on the server instead of trusting public input."""
    return _GUEST_PRIORITY_BY_REQUEST_TYPE.get(request_type, "high")


_distress_attempts: dict[str, deque[float]] = defaultdict(deque)
_distress_ip_attempts: dict[str, deque[float]] = defaultdict(deque)
_distress_lock = Lock()
_DISTRESS_WINDOW_SECONDS = 600
_DISTRESS_LIMIT = 3
_DISTRESS_IP_LIMIT = 6


def _prune_window(bucket: dict[str, deque[float]], now: float) -> None:
    if len(bucket) <= 500:
        return
    expired = [k for k, dq in bucket.items() if not dq or now - dq[-1] >= _DISTRESS_WINDOW_SECONDS]
    for k in expired:
        bucket.pop(k, None)


def _check_bucket(bucket: dict[str, deque[float]], key: str, limit: int, now: float) -> None:
    attempts = bucket[key]
    while attempts and now - attempts[0] >= _DISTRESS_WINDOW_SECONDS:
        attempts.popleft()
    if len(attempts) >= limit:
        retry_after = max(1, int(_DISTRESS_WINDOW_SECONDS - (now - attempts[0])))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many distress submissions. Please wait before trying again.",
            headers={"Retry-After": str(retry_after)},
        )


def _enforce_distress_rate_limit(client_ip: str, phone: str) -> None:
    now = monotonic()
    ip_key = client_ip.strip() or "unknown"
    pair_key = f"{ip_key}:{phone.strip()}"
    with _distress_lock:
        _prune_window(_distress_attempts, now)
        _prune_window(_distress_ip_attempts, now)
        _check_bucket(_distress_ip_attempts, ip_key, _DISTRESS_IP_LIMIT, now)
        _check_bucket(_distress_attempts, pair_key, _DISTRESS_LIMIT, now)
        _distress_ip_attempts[ip_key].append(now)
        _distress_attempts[pair_key].append(now)


def _assign_best_available(request_record: AssistanceRequestRecord):
    """Claim a qualified responder and assign once, safely under concurrency."""
    candidates = get_available_volunteers(request_record.zone_id)
    while candidates:
        candidate = match_volunteer(request=request_record, volunteers=candidates)
        if candidate is None:
            return None
        claimed = claim_volunteer(candidate.volunteer_id)
        if claimed is None:
            candidates = [v for v in candidates if v.volunteer_id != candidate.volunteer_id]
            continue
        assigned = assign_request(request_record.request_id, candidate.volunteer_id)
        if assigned is not None:
            return assigned
        release_claimed_volunteer(candidate.volunteer_id)
        return None
    return None


def _notify_assignment(
    background_tasks: BackgroundTasks,
    assigned: AssistanceRequestRecord | None,
) -> None:
    if assigned is not None and assigned.assigned_volunteer_id:
        background_tasks.add_task(
            notify_volunteer_assignment,
            assigned.assigned_volunteer_id,
            assigned,
        )


def _notify_assignments(
    background_tasks: BackgroundTasks,
    assignments: list[AssistanceRequestRecord],
) -> None:
    for assigned in assignments:
        _notify_assignment(background_tasks, assigned)


def _dispatch_released_volunteer(
    volunteer_id: str,
    background_tasks: BackgroundTasks,
) -> AssistanceRequestRecord | None:
    """Dispatch one queued request without breaking the completed operation."""
    try:
        assigned = dispatch_next_pending_for_volunteer(volunteer_id)
    except Exception:
        logger.exception(
            "Automatic reassignment failed for volunteer %s.",
            volunteer_id,
        )
        return None
    _notify_assignment(background_tasks, assigned)
    return assigned


def _is_serverless_demo_mode() -> bool:
    import os
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
    return env != "production" and demo


def _client_ip_from_request(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip() or "unknown"
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip
    return request.client.host if request.client else "unknown"


def _ensure_demo_volunteer_for_user(current_user: dict) -> dict | None:
    user_id = str(current_user.get("user_id", "")).strip()
    if not user_id:
        return None
    linked = get_volunteer_by_user(user_id)
    if linked is not None:
        return linked
    if not _is_serverless_demo_mode() or str(current_user.get("role", "")).lower() != "volunteer":
        return None
    import hashlib
    from database.volunteers_repository import ensure_volunteer_profile

    stable_vol_id = f"vol_{hashlib.sha256(user_id.encode('utf-8')).hexdigest()[:24]}"
    ensure_volunteer_profile(
        {
            "volunteer_id": stable_vol_id,
            "linked_user_id": user_id,
            "name": current_user.get("display_name") or "MONJED Volunteer",
            "zone_id": str(current_user.get("zone_id") or "KE").strip().upper(),
            "latitude": None,
            "longitude": None,
            "available": True,
            "responder_level": "volunteer",
            "vehicle_type": current_user.get("vehicle_type"),
            "capacity": current_user.get("capacity", 1),
            "skills": list(dict.fromkeys((current_user.get("skills") or []) + ["general_support"])),
        }
    )
    return get_volunteer_by_user(user_id)


def _authorize_volunteer_or_admin(current_user: dict, volunteer_id: str) -> None:
    if str(current_user.get("role", "")).lower() == "admin":
        return
    linked = _ensure_demo_volunteer_for_user(current_user)
    if not linked or linked.get("volunteer_id") != volunteer_id:
        raise HTTPException(status_code=403, detail="You may access only your volunteer profile.")


# ============================================================
# DIRECT DISTRESS & GUEST WORKFLOW
# ============================================================

@router.post("/distress", response_model=dict)
def create_distress_signal(
    payload: DistressRequest,
    request: Request,
    background_tasks: BackgroundTasks
):
    """
    Rapid distress endpoint.
    Automatically provisions/fetches a Guest account via phone number 
    and logs the emergency request.
    """
    client_ip = _client_ip_from_request(request)
    _enforce_distress_rate_limit(client_ip, payload.phone)

    # 1. Automatic Guest Account Provisioning
    user = get_or_create_guest_user(payload.phone)

    dispatch_zone = payload.zone_id.strip().upper()

    # 2. Build Assistance Request Payload
    assistance_input = AssistanceRequestInput(
        zone_id=dispatch_zone,
        location=(
            payload.location.strip()
            if payload.location
            else (
                f"GPS ({payload.latitude}, {payload.longitude})"
                if payload.latitude is not None and payload.longitude is not None
                else "Unknown Location"
            )
        ),
        latitude=payload.latitude,
        longitude=payload.longitude,
        hazard=payload.hazard,
        request_type=payload.request_type,
        priority=_guest_request_priority(payload.request_type),
        description=payload.details or "Emergency help requested through the guest flow.",
        accessibility_needs=payload.accessibility_needs,
        support_needs=payload.support_needs,
        people_count=payload.people_count,
        requester_phone=payload.phone,
    )

    # 3. Create Record
    record = create_assistance_request(assistance_input)

    # 4. Drain the priority queue using all available responders. This can
    # assign an older/higher-priority request before the newly created one.
    assignments = dispatch_pending_requests()
    _notify_assignments(background_tasks, assignments)
    current_record = get_request(record.request_id) or record
    assigned = current_record if current_record.status == "assigned" else None
    background_tasks.add_task(notify_requester_received, payload.phone, record.request_id)

    return {
        "status": "success",
        "guest_id": user.get("user_id"),
        "request_id": record.request_id,
        "matched": assigned is not None,
        "assigned_volunteer_id": assigned.assigned_volunteer_id if assigned else None,
        "message": (
            "Distress request logged and a responder was assigned."
            if assigned
            else "Distress request logged and is waiting for an available responder."
        ),
        "request": {
            "zone_id": current_record.zone_id,
            "location": current_record.location,
            "hazard": current_record.hazard,
            "request_type": current_record.request_type,
            "priority": current_record.priority,
            "people_count": current_record.people_count,
            "accessibility_needs": current_record.accessibility_needs,
            "support_needs": current_record.support_needs,
            "status": current_record.status,
        },
    }


# ============================================================
# REGISTER VOLUNTEER
# ============================================================

@router.post(
    "/volunteers",
    response_model=VolunteerRecord,
)
def register_volunteer(
    data: VolunteerInput,
    _admin: dict = Depends(require_roles("admin")),
) -> VolunteerRecord:
    return add_volunteer(data)


# ============================================================
# LIST VOLUNTEERS
# ============================================================

@router.get(
    "/volunteers",
    response_model=List[VolunteerRecord],
)
def list_volunteers(
    available: Optional[bool] = None,
    zone_id: Optional[str] = None,
    _admin: dict = Depends(require_roles("admin")),
) -> List[VolunteerRecord]:
    """
    Return volunteers/responders for the frontend/admin panel.
    Optional query filters: available, zone_id.
    """
    volunteers = get_all_volunteers()

    if zone_id is not None:
        normalized_zone = zone_id.strip()
        volunteers = [
            volunteer
            for volunteer in volunteers
            if volunteer.zone_id.strip().upper() == normalized_zone.upper()
        ]

    if available is not None:
        volunteers = [
            v for v in volunteers if v.available == available
        ]

    return volunteers


@router.get(
    "/volunteers/me",
    response_model=VolunteerRecord,
)
def current_volunteer_profile(
    current_user: dict = Depends(require_roles("volunteer")),
) -> VolunteerRecord:
    """Return the volunteer profile linked to the authenticated user."""
    linked = _ensure_demo_volunteer_for_user(current_user)
    volunteer_id = linked.get("volunteer_id") if linked else None
    volunteer = get_volunteer(volunteer_id) if volunteer_id else None
    if volunteer is None:
        raise HTTPException(status_code=404, detail="Volunteer profile not found.")
    return volunteer


# ============================================================
# UPDATE VOLUNTEER AVAILABILITY
# ============================================================

@router.patch(
    "/volunteers/{volunteer_id}",
    response_model=VolunteerRecord,
)
def update_volunteer_availability(
    volunteer_id: str,
    data: VolunteerAvailabilityUpdate,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
) -> VolunteerRecord:
    _authorize_volunteer_or_admin(current_user, volunteer_id)
    volunteer = get_volunteer(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=404,
            detail="Volunteer or responder not found.",
        )

    if data.available:
        has_active_assignment = any(
            req.assigned_volunteer_id == volunteer.volunteer_id
            and req.status in {"assigned", "in_progress"}
            for req in get_all_requests()
        )
        if has_active_assignment:
            raise HTTPException(
                status_code=409,
                detail="Responder cannot become available while an assigned request is active.",
            )

    updated = set_volunteer_availability(
        volunteer_id=volunteer.volunteer_id,
        available=data.available,
    )

    if updated is None:
        raise HTTPException(
            status_code=500,
            detail="Volunteer availability could not be updated.",
        )

    if data.available:
        _dispatch_released_volunteer(volunteer.volunteer_id, background_tasks)

    # A responder made available may immediately become busy after receiving
    # the highest-priority compatible queued request.
    return get_volunteer(volunteer.volunteer_id) or updated


# ============================================================
# VOLUNTEER INBOX
# ============================================================

@router.get(
    "/volunteers/me/requests",
    response_model=List[AssistanceRequestRecord],
)
def current_volunteer_requests(
    current_user: dict = Depends(require_roles("volunteer")),
) -> List[AssistanceRequestRecord]:
    """Return only assignments belonging to the authenticated volunteer."""
    linked = _ensure_demo_volunteer_for_user(current_user)
    volunteer_id = linked.get("volunteer_id") if linked else None
    if not volunteer_id or get_volunteer(volunteer_id) is None:
        raise HTTPException(status_code=404, detail="Volunteer profile not found.")
    return [
        req for req in get_all_requests()
        if req.assigned_volunteer_id == volunteer_id
    ]

@router.get(
    "/volunteers/{volunteer_id}/requests",
    response_model=List[AssistanceRequestRecord],
)
def volunteer_requests(
    volunteer_id: str,
    current_user: dict = Depends(get_current_user),
) -> List[AssistanceRequestRecord]:
    _authorize_volunteer_or_admin(current_user, volunteer_id)
    volunteer = get_volunteer(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=404,
            detail="Volunteer or responder not found.",
        )

    return [
        req for req in get_all_requests()
        if req.assigned_volunteer_id == volunteer.volunteer_id
    ]


# ============================================================
# CREATE REQUEST
# ============================================================

@router.post(
    "/requests",
    response_model=AssistanceRequestRecord,
)
def create_request(
    data: AssistanceRequestInput,
    background_tasks: BackgroundTasks,
    _user: dict = Depends(require_roles("user", "citizen", "volunteer", "admin")),
) -> AssistanceRequestRecord:
    record = create_assistance_request(data)
    assignments = dispatch_pending_requests()
    _notify_assignments(background_tasks, assignments)
    return get_request(record.request_id) or record


# ============================================================
# LIST ALL REQUESTS (OPS)
# ============================================================

@router.get(
    "/requests",
    response_model=List[AssistanceRequestRecord],
)
def list_requests(
    status: Optional[str] = None,
    _admin: dict = Depends(require_roles("admin")),
) -> List[AssistanceRequestRecord]:
    requests = get_all_requests()

    if status is not None:
        normalized = status.strip().lower()
        requests = [
            req for req in requests if req.status == normalized
        ]

    return requests


# ============================================================
# GET PENDING REQUESTS
# NOTE: Must be registered before /requests/{request_id}
# ============================================================

@router.get(
    "/requests/pending",
    response_model=List[AssistanceRequestRecord],
)
def pending_requests(_admin: dict = Depends(require_roles("admin"))):
    return get_pending_requests()


# ============================================================
# GET REQUEST BY ID
# ============================================================

@router.get(
    "/requests/{request_id}",
    response_model=AssistanceRequestRecord,
)
def read_request(
    request_id: str,
    _admin: dict = Depends(require_roles("admin")),
):
    return _get_request_or_404(request_id)


# ============================================================
# MATCH REQUEST WITH RESPONDER
# ============================================================

@router.post(
    "/requests/{request_id}/match",
    response_model=AssistanceRequestRecord,
)
def match_request(
    request_id: str,
    background_tasks: BackgroundTasks,
    _admin: dict = Depends(require_roles("admin")),
):
    request = _get_request_or_404(request_id)

    if request.status != "pending":
        raise HTTPException(
            status_code=409,
            detail="Only pending requests can be matched.",
        )

    assigned = _assign_best_available(request)
    if assigned is None:
        if _requires_trained_responder(request):
            raise HTTPException(
                status_code=404,
                detail="No qualified trained responder is currently available.",
            )
        raise HTTPException(
            status_code=404,
            detail="No qualified volunteer matches the required capabilities.",
        )

    background_tasks.add_task(
        notify_volunteer_assignment,
        assigned.assigned_volunteer_id,
        assigned,
    )

    return assigned


# ============================================================
# START REQUEST WORKFLOW
# ============================================================

@router.post(
    "/requests/{request_id}/start",
    response_model=AssistanceRequestRecord,
)
def start_assistance_request(
    request_id: str,
    current_user: dict = Depends(get_current_user),
):
    request = _get_request_or_404(request_id)

    if request.status != "assigned":
        raise HTTPException(
            status_code=409,
            detail="Only assigned requests can be started.",
        )

    if not request.assigned_volunteer_id:
        raise HTTPException(
            status_code=409,
            detail="No responder assigned.",
        )
    _authorize_volunteer_or_admin(current_user, request.assigned_volunteer_id)

    volunteer = get_volunteer(request.assigned_volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=409,
            detail="Assigned responder not found.",
        )

    started = start_request(request_id)
    if started is None:
        raise HTTPException(
            status_code=409,
            detail="Request could not be started.",
        )

    return started


# ============================================================
# RESOLVE REQUEST WORKFLOW
# ============================================================

@router.post(
    "/requests/{request_id}/resolve",
    response_model=AssistanceRequestRecord,
)
def resolve_assistance_request(
    request_id: str,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
):
    request = _get_request_or_404(request_id)

    if request.status != "in_progress":
        raise HTTPException(
            status_code=409,
            detail="Only active requests can be resolved.",
        )

    volunteer_id = request.assigned_volunteer_id
    if not volunteer_id:
        raise HTTPException(
            status_code=409,
            detail="No responder assigned.",
        )
    _authorize_volunteer_or_admin(current_user, volunteer_id)

    volunteer = get_volunteer(volunteer_id)
    if volunteer is None:
        raise HTTPException(
            status_code=409,
            detail="Assigned responder not found.",
        )

    resolved = resolve_request(request_id)
    if resolved is None:
        raise HTTPException(
            status_code=409,
            detail="Request could not be resolved.",
        )

    released = release_claimed_volunteer(volunteer_id)

    if released is None:
        raise HTTPException(
            status_code=500,
            detail="Responder availability could not be restored.",
        )

    _dispatch_released_volunteer(volunteer_id, background_tasks)

    return resolved
