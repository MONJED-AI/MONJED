from __future__ import annotations

from app.engines.volunteer_matching import (
    rank_volunteers,
)

from app.schemas.assistance import (
    AssistanceRequestRecord,
)

from app.schemas.volunteer import (
    VolunteerRecord,
)

from app.services.assistance_store import (
    assign_request,
)

from app.services.volunteer_store import (
    get_available_volunteers,
    claim_volunteer,
    release_claimed_volunteer,
)


# ============================================================
# ASSIGNMENT RESULT
# ============================================================

ASSIGNMENT_ASSIGNED = "assigned"
ASSIGNMENT_NO_MATCH = "no_match"
ASSIGNMENT_CLAIM_FAILED = "claim_failed"
ASSIGNMENT_ASSIGN_FAILED = "assign_failed"


# ============================================================
# SAFETY HELPERS
# ============================================================

def _requires_trained_responder(
    request: AssistanceRequestRecord,
) -> bool:
    return bool(
        getattr(
            request,
            "requires_trained_responder",
            False,
        )
        or
        getattr(
            request,
            "request_type",
            None,
        )
        == "rescue_support"
    )


def _is_pending(
    request: AssistanceRequestRecord,
) -> bool:
    return (
        getattr(
            request,
            "status",
            None,
        )
        == "pending"
    )


def _is_valid_volunteer(
    volunteer: VolunteerRecord,
) -> bool:
    return bool(
        getattr(
            volunteer,
            "volunteer_id",
            None,
        )
        and
        getattr(
            volunteer,
            "available",
            False,
        )
    )


# ============================================================
# ASSIGNMENT CANDIDATES
# ============================================================

def get_assignment_candidates(
    request: AssistanceRequestRecord,
) -> list[VolunteerRecord]:
    """
    Get safety-qualified volunteers for an assistance request.

    Filtering and ranking are delegated to the volunteer
    matching engine. This service does not duplicate matching
    rules.
    """

    if not _is_pending(request):
        return []

    volunteers = get_available_volunteers(
        request.zone_id
    )

    if not volunteers:
        return []

    return rank_volunteers(
        request=request,
        volunteers=volunteers,
    )


# ============================================================
# ASSIGNMENT
# ============================================================

def assign_best_volunteer(
    request: AssistanceRequestRecord,
) -> AssistanceRequestRecord | None:
    """
    Safely assign the best currently available volunteer.

    Flow:

        pending request
            ↓
        available volunteers
            ↓
        matching / qualification
            ↓
        atomic volunteer claim
            ↓
        request assignment

    No assignment is performed when the request is not pending.

    If the first ranked volunteer becomes unavailable between
    matching and claiming, the service tries the next qualified
    candidate.

    If request assignment fails after a successful claim, the
    volunteer is released.
    """

    if not _is_pending(request):
        return None

    candidates = get_assignment_candidates(
        request
    )

    if not candidates:
        return None

    for candidate in candidates:

        volunteer_id = getattr(
            candidate,
            "volunteer_id",
            None,
        )

        if not volunteer_id:
            continue

        # ----------------------------------------------------
        # ATOMIC CLAIM
        # ----------------------------------------------------

        claimed = claim_volunteer(
            volunteer_id
        )

        if claimed is None:
            # Another request may have claimed this responder.
            # Continue with the next qualified candidate.
            continue

        # ----------------------------------------------------
        # FINAL ASSIGNMENT
        # ----------------------------------------------------

        assigned = assign_request(
            request.request_id,
            volunteer_id,
        )

        if assigned is not None:
            return assigned

        # ----------------------------------------------------
        # ROLLBACK CLAIM
        # ----------------------------------------------------

        release_claimed_volunteer(
            volunteer_id
        )

        return None

    return None


# ============================================================
# ASSIGNMENT DETAILS
# ============================================================

def build_assignment_result(
    request: AssistanceRequestRecord,
) -> dict:
    """
    Build a non-mutating assignment assessment.

    This function does NOT assign anyone.
    It only reports whether qualified candidates exist.
    """

    candidates = get_assignment_candidates(
        request
    )

    if not candidates:
        if _requires_trained_responder(
            request
        ):
            reason = (
                "No qualified trained responder "
                "is currently available."
            )
        else:
            reason = (
                "No qualified volunteer "
                "is currently available."
            )

        return {
            "status": ASSIGNMENT_NO_MATCH,
            "request_id": request.request_id,
            "assigned_volunteer_id": None,
            "candidate_count": 0,
            "candidate_ids": [],
            "reason": reason,
        }

    candidate_ids = [
        volunteer.volunteer_id
        for volunteer in candidates
        if getattr(
            volunteer,
            "volunteer_id",
            None,
        )
    ]

    return {
        "status": "ready",
        "request_id": request.request_id,
        "assigned_volunteer_id": None,
        "candidate_count": len(candidate_ids),
        "candidate_ids": candidate_ids,
        "reason": (
            "Qualified responders are available "
            "for assignment."
        ),
    }


# ============================================================
# EXPLICIT ASSIGNMENT
# ============================================================

def assign_specific_volunteer(
    request: AssistanceRequestRecord,
    volunteer: VolunteerRecord,
) -> AssistanceRequestRecord | None:
    """
    Safely assign a specific volunteer.

    The volunteer must first pass the same matching qualification
    rules used by the matching engine.

    This function is intended for controlled/manual assignment.
    """

    if not _is_pending(request):
        return None

    if not _is_valid_volunteer(
        volunteer
    ):
        return None

    candidates = get_assignment_candidates(
        request
    )

    candidate_ids = {
        candidate.volunteer_id
        for candidate in candidates
        if getattr(
            candidate,
            "volunteer_id",
            None,
        )
    }

    if volunteer.volunteer_id not in candidate_ids:
        return None

    claimed = claim_volunteer(
        volunteer.volunteer_id
    )

    if claimed is None:
        return None

    assigned = assign_request(
        request.request_id,
        volunteer.volunteer_id,
    )

    if assigned is not None:
        return assigned

    release_claimed_volunteer(
        volunteer.volunteer_id
    )

    return None