from datetime import datetime, timezone

from app.engines.volunteer_matching import (
    calculate_distance_km,
    is_qualified,
    match_volunteer,
    rank_volunteers,
)
from app.schemas.assistance import AssistanceRequestRecord
from app.schemas.volunteer import VolunteerRecord


# ============================================================
# FIXTURES
# ============================================================

def make_request(
    *,
    request_type="evacuation",
    zone_id="ZONE-1",
    latitude=30.0444,
    longitude=31.2357,
    requires_trained_responder=False,
    accessibility_needs=None,
):
    return AssistanceRequestRecord(
        request_id="REQ-1",
        zone_id=zone_id,
        location="Test Location",
        latitude=latitude,
        longitude=longitude,
        hazard="flood",
        request_type=request_type,
        priority="high",
        description="Test assistance request",
        requires_trained_responder=requires_trained_responder,
        accessibility_needs=accessibility_needs or [],
        created_at=datetime.now(timezone.utc),
    )


def make_volunteer(
    *,
    volunteer_id,
    name="Test Volunteer",
    zone_id="ZONE-1",
    latitude=30.0444,
    longitude=31.2357,
    available=True,
    responder_level="volunteer",
    vehicle_type=None,
    capacity=1,
    skills=None,
):
    return VolunteerRecord(
        volunteer_id=volunteer_id,
        name=name,
        zone_id=zone_id,
        latitude=latitude,
        longitude=longitude,
        available=available,
        responder_level=responder_level,
        vehicle_type=vehicle_type,
        capacity=capacity,
        skills=skills or ["general_support"],
    )


# ============================================================
# DISTANCE
# ============================================================

def test_calculate_distance_returns_zero_for_same_point():
    distance = calculate_distance_km(
        30.0444,
        31.2357,
        30.0444,
        31.2357,
    )

    assert distance == 0


def test_calculate_distance_returns_none_when_gps_missing():
    distance = calculate_distance_km(
        30.0444,
        31.2357,
        None,
        None,
    )

    assert distance is None


# ============================================================
# BASIC QUALIFICATION
# ============================================================

def test_unavailable_volunteer_is_not_qualified():
    request = make_request()

    volunteer = make_volunteer(
        volunteer_id="V-1",
        available=False,
        skills=["evacuation"],
    )

    assert is_qualified(volunteer, request) is False


def test_wrong_zone_is_not_qualified():
    request = make_request(zone_id="ZONE-1")

    volunteer = make_volunteer(
        volunteer_id="V-1",
        zone_id="ZONE-2",
        skills=["evacuation"],
    )

    assert is_qualified(volunteer, request) is False


def test_zone_matching_is_case_and_whitespace_tolerant():
    request = make_request(
        zone_id=" zone-1 ",
    )

    volunteer = make_volunteer(
        volunteer_id="V-1",
        zone_id="ZONE-1",
        skills=["evacuation"],
    )

    assert is_qualified(volunteer, request) is True


# ============================================================
# SKILL QUALIFICATION
# ============================================================

def test_direct_skill_qualifies_volunteer():
    request = make_request(
        request_type="evacuation",
    )

    volunteer = make_volunteer(
        volunteer_id="V-1",
        skills=["evacuation"],
    )

    assert is_qualified(volunteer, request) is True


def test_general_support_can_support_evacuation():
    request = make_request(
        request_type="evacuation",
    )

    volunteer = make_volunteer(
        volunteer_id="V-1",
        skills=["general_support"],
    )

    assert is_qualified(volunteer, request) is True


def test_transportation_requires_transport_vehicle():
    request = make_request(
        request_type="transportation",
    )

    volunteer_without_vehicle = make_volunteer(
        volunteer_id="V-1",
        vehicle_type=None,
        skills=["transportation"],
    )

    volunteer_with_vehicle = make_volunteer(
        volunteer_id="V-2",
        vehicle_type="van",
        skills=["transportation"],
    )

    assert (
        is_qualified(
            volunteer_without_vehicle,
            request,
        )
        is False
    )

    assert (
        is_qualified(
            volunteer_with_vehicle,
            request,
        )
        is True
    )


# ============================================================
# TRAINED RESPONDER SAFETY
# ============================================================

def test_rescue_support_requires_trained_responder():
    request = make_request(
        request_type="rescue_support",
    )

    normal_volunteer = make_volunteer(
        volunteer_id="V-1",
        responder_level="volunteer",
        skills=["rescue_support"],
    )

    trained_responder = make_volunteer(
        volunteer_id="V-2",
        responder_level="trained_responder",
        skills=["rescue_support"],
    )

    assert (
        is_qualified(
            normal_volunteer,
            request,
        )
        is False
    )

    assert (
        is_qualified(
            trained_responder,
            request,
        )
        is True
    )


def test_explicit_trained_responder_requirement_is_enforced():
    request = make_request(
        request_type="evacuation",
        requires_trained_responder=True,
    )

    normal_volunteer = make_volunteer(
        volunteer_id="V-1",
        responder_level="volunteer",
        skills=["evacuation"],
    )

    trained_responder = make_volunteer(
        volunteer_id="V-2",
        responder_level="trained_responder",
        skills=["evacuation"],
    )

    assert (
        is_qualified(
            normal_volunteer,
            request,
        )
        is False
    )

    assert (
        is_qualified(
            trained_responder,
            request,
        )
        is True
    )


# ============================================================
# MEDICAL SAFETY
# ============================================================

def test_medical_support_request_requires_medical_skill():
    request = make_request(
        request_type="medical_support",
    )

    normal_volunteer = make_volunteer(
        volunteer_id="V-1",
        skills=["general_support"],
    )

    medical_volunteer = make_volunteer(
        volunteer_id="V-2",
        skills=["medical_support"],
    )

    assert (
        is_qualified(
            normal_volunteer,
            request,
        )
        is False
    )

    assert (
        is_qualified(
            medical_volunteer,
            request,
        )
        is True
    )


# ============================================================
# MOBILITY SAFETY
# ============================================================

def test_mobility_request_requires_mobility_capable_skill():
    request = make_request(
        request_type="mobility_assistance",
    )

    normal_volunteer = make_volunteer(
        volunteer_id="V-1",
        skills=["evacuation"],
    )

    mobility_volunteer = make_volunteer(
        volunteer_id="V-2",
        skills=["mobility_assistance"],
    )

    assert (
        is_qualified(
            normal_volunteer,
            request,
        )
        is False
    )

    assert (
        is_qualified(
            mobility_volunteer,
            request,
        )
        is True
    )


# ============================================================
# RANKING
# ============================================================

def test_rank_volunteers_prefers_direct_skill_match():
    request = make_request(
        request_type="evacuation",
    )

    generic = make_volunteer(
        volunteer_id="V-GENERIC",
        latitude=30.0444,
        longitude=31.2357,
        skills=["general_support"],
    )

    direct = make_volunteer(
        volunteer_id="V-DIRECT",
        latitude=30.0444,
        longitude=31.2357,
        skills=["evacuation"],
    )

    ranked = rank_volunteers(
        request,
        [generic, direct],
    )

    assert ranked[0].volunteer_id == "V-DIRECT"


def test_rank_volunteers_prefers_closer_when_skill_quality_is_equal():
    request = make_request(
        request_type="evacuation",
    )

    far = make_volunteer(
        volunteer_id="V-FAR",
        latitude=30.1000,
        longitude=31.3000,
        skills=["evacuation"],
    )

    near = make_volunteer(
        volunteer_id="V-NEAR",
        latitude=30.0450,
        longitude=31.2360,
        skills=["evacuation"],
    )

    ranked = rank_volunteers(
        request,
        [far, near],
    )

    assert ranked[0].volunteer_id == "V-NEAR"


def test_rank_volunteers_prefers_trained_responder_when_required():
    request = make_request(
        request_type="evacuation",
        requires_trained_responder=True,
    )

    trained = make_volunteer(
        volunteer_id="V-TRAINED",
        responder_level="trained_responder",
        skills=["evacuation"],
    )

    ranked = rank_volunteers(
        request,
        [trained],
    )

    assert ranked[0].volunteer_id == "V-TRAINED"


def test_rank_volunteers_prefers_transport_capable_volunteer():
    request = make_request(
        request_type="transportation",
    )

    with_vehicle = make_volunteer(
        volunteer_id="V-VEHICLE",
        vehicle_type="van",
        skills=["transportation"],
    )

    ranked = rank_volunteers(
        request,
        [with_vehicle],
    )

    assert ranked[0].volunteer_id == "V-VEHICLE"


# ============================================================
# GPS OPTIONALITY
# ============================================================

def test_missing_volunteer_gps_is_allowed_but_ranked_after_gps_match():
    request = make_request()

    no_gps = make_volunteer(
        volunteer_id="V-NO-GPS",
        latitude=None,
        longitude=None,
        skills=["evacuation"],
    )

    gps = make_volunteer(
        volunteer_id="V-GPS",
        latitude=30.0450,
        longitude=31.2360,
        skills=["evacuation"],
    )

    ranked = rank_volunteers(
        request,
        [no_gps, gps],
    )

    assert ranked[0].volunteer_id == "V-GPS"
    assert ranked[1].volunteer_id == "V-NO-GPS"


# ============================================================
# MATCH RESULT
# ============================================================

def test_match_volunteer_returns_best_qualified_volunteer():
    request = make_request(
        request_type="evacuation",
    )

    far = make_volunteer(
        volunteer_id="V-FAR",
        latitude=30.1000,
        longitude=31.3000,
        skills=["evacuation"],
    )

    near = make_volunteer(
        volunteer_id="V-NEAR",
        latitude=30.0450,
        longitude=31.2360,
        skills=["evacuation"],
    )

    result = match_volunteer(
        request,
        [far, near],
    )

    assert result is not None
    assert result.volunteer_id == "V-NEAR"


def test_match_volunteer_returns_none_when_no_one_is_qualified():
    request = make_request(
        request_type="rescue_support",
    )

    normal_volunteer = make_volunteer(
        volunteer_id="V-1",
        responder_level="volunteer",
        skills=["rescue_support"],
    )

    result = match_volunteer(
        request,
        [normal_volunteer],
    )

    assert result is None


# ============================================================
# NO AUTO ASSIGNMENT
# ============================================================

def test_matching_does_not_modify_request_assignment():
    request = make_request()

    volunteer = make_volunteer(
        volunteer_id="V-1",
        skills=["evacuation"],
    )

    assert request.assigned_volunteer_id is None

    result = match_volunteer(
        request,
        [volunteer],
    )

    assert result is not None
    assert result.volunteer_id == "V-1"

    # Matching only proposes a responder.
    # It must not mutate the assistance request.
    assert request.assigned_volunteer_id is None