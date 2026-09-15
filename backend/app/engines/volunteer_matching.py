from math import (
    radians,
    sin,
    cos,
    sqrt,
    atan2,
)

from app.schemas.assistance import (
    AssistanceRequestRecord,
)

from app.schemas.volunteer import (
    VolunteerRecord,
)


# ============================================================
# REQUIRED SKILLS
# ============================================================

SKILL_MAPPING = {

    "evacuation": (
        "evacuation",
        "transportation",
        "general_support",
    ),

    "transportation": (
        "transportation",
    ),

    "mobility_assistance": (
        "mobility_assistance",
        "general_support",
    ),

    "medical_support": (
        "medical_support",
    ),

    "rescue_support": (
        "rescue_support",
    ),

    "other": (
        "general_support",
        "transportation",
        "evacuation",
        "mobility_assistance",
        "medical_support",
        "rescue_support",
    ),
}


# ============================================================
# SAFETY CONFIGURATION
# ============================================================

# Support needs that require a volunteer with medical capability.
MEDICAL_SUPPORT_NEEDS = {
    "pregnant",
    "diabetes",
}

# Support needs that explicitly require mobility assistance.
MOBILITY_SUPPORT_NEEDS = {
    "mobility",
    "mobility_assistance",
}

# Maximum practical ranking distance.
# This does NOT disqualify a volunteer by itself.
MAX_RANKING_DISTANCE_KM = 500.0


# ============================================================
# DISTANCE
# ============================================================

def calculate_distance_km(
    lat1,
    lon1,
    lat2,
    lon2,
):
    """
    Calculate great-circle distance between two GPS coordinates.

    Returns:
        float | None:
            Distance in kilometers, or None when GPS data is incomplete.
    """

    if None in (
        lat1,
        lon1,
        lat2,
        lon2,
    ):
        return None

    radius = 6371.0

    lat1 = radians(lat1)
    lon1 = radians(lon1)

    lat2 = radians(lat2)
    lon2 = radians(lon2)

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        sin(dlat / 2) ** 2
        +
        cos(lat1)
        *
        cos(lat2)
        *
        sin(dlon / 2) ** 2
    )

    # Protect against tiny floating-point errors.
    a = max(0.0, min(1.0, a))

    return radius * (
        2
        * atan2(
            sqrt(a),
            sqrt(1 - a),
        )
    )


# ============================================================
# NORMALIZATION HELPERS
# ============================================================

def _normalized_zone(value):
    if value is None:
        return ""

    return str(value).strip().upper()


def _normalized_skills(volunteer):
    return {
        str(skill).strip().lower()
        for skill in (volunteer.skills or [])
        if skill is not None
    }


def _normalized_support_needs(request):
    return {
        str(need).strip().lower()
        for need in (
            getattr(request, "support_needs", None)
            or []
        )
        if need is not None
    }


# ============================================================
# SAFETY
# ============================================================

def requires_trained_responder(
    request,
):
    """
    Determine whether the request requires a trained responder.

    Rescue support always requires a trained responder.
    """

    return (
        bool(
            getattr(
                request,
                "requires_trained_responder",
                False,
            )
        )
        or
        getattr(
            request,
            "request_type",
            None,
        )
        == "rescue_support"
    )


def has_transport(
    volunteer,
):
    """
    A transportation-capable volunteer must have a vehicle.
    """

    return bool(
        getattr(
            volunteer,
            "vehicle_type",
            None,
        )
    )


def has_required_transport_capacity(
    volunteer,
    request,
):
    """
    Return whether a transportation volunteer can carry everyone safely.

    Capacity is a hard eligibility requirement for transportation requests,
    not merely a ranking preference. Invalid or missing operational values
    fail closed so a responder is never assigned on ambiguous capacity data.
    """

    if getattr(
        request,
        "request_type",
        None,
    ) != "transportation":
        return True

    try:
        requested_capacity = int(
            getattr(
                request,
                "people_count",
                1,
            )
        )
        volunteer_capacity = int(
            getattr(
                volunteer,
                "capacity",
                0,
            )
        )
    except (
        TypeError,
        ValueError,
    ):
        return False

    if requested_capacity < 1 or volunteer_capacity < 1:
        return False

    return volunteer_capacity >= requested_capacity


def requires_medical_support(
    request,
):
    support_needs = _normalized_support_needs(
        request
    )

    return bool(
        support_needs.intersection(
            MEDICAL_SUPPORT_NEEDS
        )
    )


def requires_mobility_support(
    request,
):
    support_needs = _normalized_support_needs(
        request
    )

    return bool(
        support_needs.intersection(
            MOBILITY_SUPPORT_NEEDS
        )
        or
        getattr(
            request,
            "request_type",
            None,
        )
        == "mobility_assistance"
    )


def can_use_skill(
    volunteer,
    request,
    skill,
):
    """
    Check whether a volunteer can safely perform
    a specific required skill.
    """

    skills = _normalized_skills(
        volunteer
    )

    if skill not in skills:
        return False

    if (
        getattr(
            request,
            "request_type",
            None,
        )
        == "transportation"
        and skill == "transportation"
    ):
        return has_transport(
            volunteer
        )

    return True


# ============================================================
# QUALIFICATION
# ============================================================

def is_qualified(
    volunteer,
    request,
):
    """
    Determine whether a volunteer is eligible for the request.

    This function performs HARD safety/qualification filtering.
    Ranking is handled separately.
    """

    # --------------------------------------------------------
    # Availability
    # --------------------------------------------------------

    if not bool(
        getattr(
            volunteer,
            "available",
            False,
        )
    ):
        return False

    # --------------------------------------------------------
    # Zone safety boundary
    # --------------------------------------------------------

    if (
        _normalized_zone(
            volunteer.zone_id
        )
        !=
        _normalized_zone(
            request.zone_id
        )
    ):
        return False

    # --------------------------------------------------------
    # Trained responder requirement
    # --------------------------------------------------------

    if requires_trained_responder(
        request
    ):
        if (
            getattr(
                volunteer,
                "responder_level",
                None,
            )
            != "trained_responder"
        ):
            return False

    # --------------------------------------------------------
    # Medical support requirement
    # --------------------------------------------------------

    if requires_medical_support(
        request
    ):
        if "medical_support" not in _normalized_skills(
            volunteer
        ):
            return False

    # --------------------------------------------------------
    # Required mobility support
    # --------------------------------------------------------

    if requires_mobility_support(
        request
    ):
        skills = _normalized_skills(
            volunteer
        )

        if not skills.intersection(
            {
                "mobility_assistance",
                "general_support",
            }
        ):
            return False

    # --------------------------------------------------------
    # Transportation capacity safety boundary
    # --------------------------------------------------------

    if not has_required_transport_capacity(
        volunteer,
        request,
    ):
        return False

    # --------------------------------------------------------
    # Required skills
    # --------------------------------------------------------

    required_skills = SKILL_MAPPING.get(
        getattr(
            request,
            "request_type",
            None,
        ),
        (),
    )

    if not required_skills:
        return False

    return any(
        can_use_skill(
            volunteer,
            request,
            skill,
        )
        for skill in required_skills
    )


# ============================================================
# MATCH QUALITY
# ============================================================

def _skill_match_score(
    volunteer,
    request,
):
    """
    Higher score means a more direct skill match.

    Direct skill match > generic support fallback.
    """

    skills = _normalized_skills(
        volunteer
    )

    request_type = getattr(
        request,
        "request_type",
        None,
    )

    if request_type in skills:
        return 0

    if (
        request_type == "evacuation"
        and "evacuation" in skills
    ):
        return 0

    if (
        request_type == "mobility_assistance"
        and "mobility_assistance" in skills
    ):
        return 0

    if (
        request_type == "other"
        and "general_support" in skills
    ):
        return 0

    return 1


def _responder_priority(
    volunteer,
    request,
):
    """
    Trained responders receive priority when:
    - the request requires one, or
    - the request is a higher-risk operational support type.

    For normal requests, skill fit remains more important.
    """

    if requires_trained_responder(
        request
    ):
        return 0

    if getattr(
        request,
        "request_type",
        None,
    ) in {
        "rescue_support",
        "medical_support",
    }:
        return (
            0
            if getattr(
                volunteer,
                "responder_level",
                None,
            )
            == "trained_responder"
            else 1
        )

    return 0


def _vehicle_priority(
    volunteer,
    request,
):
    """
    Transportation requests prioritize volunteers
    who actually have transport capability.
    """

    if getattr(
        request,
        "request_type",
        None,
    ) != "transportation":
        return 0

    return (
        0
        if has_transport(
            volunteer
        )
        else 1
    )


def _capacity_priority(
    volunteer,
    request,
):
    """
    Prefer volunteers whose declared capacity can
    satisfy the requested number of people.

    Missing request capacity defaults to one.
    """

    requested_capacity = getattr(
        request,
        "people_count",
        None,
    )

    if requested_capacity is None:
        requested_capacity = getattr(
            request,
            "capacity_required",
            None,
        )

    if requested_capacity is None:
        requested_capacity = 1

    try:
        requested_capacity = int(
            requested_capacity
        )
    except (
        TypeError,
        ValueError,
    ):
        requested_capacity = 1

    try:
        volunteer_capacity = int(
            getattr(
                volunteer,
                "capacity",
                1,
            )
        )
    except (
        TypeError,
        ValueError,
    ):
        volunteer_capacity = 1

    if volunteer_capacity >= requested_capacity:
        return 0

    return 1


# ============================================================
# RANKING
# ============================================================

def _ranking_key(
    volunteer,
    request,
):
    """
    Safety-aware ranking key.

    Ordering:

    1. Direct skill fit
    2. Trained responder suitability
    3. Vehicle suitability
    4. Capacity suitability
    5. GPS proximity
    6. Missing GPS last

    Qualification remains a hard filter.
    """

    distance = calculate_distance_km(
        getattr(
            request,
            "latitude",
            None,
        ),
        getattr(
            request,
            "longitude",
            None,
        ),
        getattr(
            volunteer,
            "latitude",
            None,
        ),
        getattr(
            volunteer,
            "longitude",
            None,
        ),
    )

    # Missing GPS goes last.
    distance_for_ranking = (
        distance
        if distance is not None
        else float("inf")
    )

    return (
        _skill_match_score(
            volunteer,
            request,
        ),
        _responder_priority(
            volunteer,
            request,
        ),
        _vehicle_priority(
            volunteer,
            request,
        ),
        _capacity_priority(
            volunteer,
            request,
        ),
        distance_for_ranking,
    )


# ============================================================
# MATCH ENGINE
# ============================================================

def rank_volunteers(
    request: AssistanceRequestRecord,
    volunteers: list[VolunteerRecord],
):
    """
    Return all qualified volunteers in safety-aware ranking order.

    This function does NOT assign anyone.
    """

    qualified = [
        volunteer
        for volunteer in volunteers
        if is_qualified(
            volunteer,
            request,
        )
    ]

    qualified.sort(
        key=lambda volunteer: _ranking_key(
            volunteer,
            request,
        )
    )

    return qualified


def match_volunteer(
    request: AssistanceRequestRecord,
    volunteers: list[VolunteerRecord],
):
    """
    Return the best qualified volunteer.

    Returns:
        VolunteerRecord | None
    """

    ranked = rank_volunteers(
        request,
        volunteers,
    )

    if not ranked:
        return None

    return ranked[0]
