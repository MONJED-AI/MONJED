from datetime import datetime, timezone

from app.engines.volunteer_matching import match_volunteer
from app.schemas.assistance import AssistanceRequestRecord
from app.schemas.volunteer import VolunteerRecord


def test_rescue_requires_trained_responder_and_chooses_nearest():
    request = AssistanceRequestRecord(
        request_id="request-1",
        zone_id="CAIRO_CENTER",
        location="Downtown Cairo",
        latitude=30.0444,
        longitude=31.2357,
        hazard="flood",
        request_type="rescue_support",
        priority="critical",
        description="Person trapped by water",
        created_at=datetime.now(timezone.utc),
    )
    common = {
        "zone_id": "CAIRO_CENTER",
        "available": True,
        "capacity": 1,
        "skills": ["rescue_support"],
    }
    far = VolunteerRecord(
        volunteer_id="far",
        name="Far Responder",
        latitude=30.20,
        longitude=31.24,
        responder_level="trained_responder",
        **common,
    )
    near = VolunteerRecord(
        volunteer_id="near",
        name="Near Responder",
        latitude=30.05,
        longitude=31.24,
        responder_level="trained_responder",
        **common,
    )
    untrained = VolunteerRecord(
        volunteer_id="untrained",
        name="Untrained Volunteer",
        latitude=30.0445,
        longitude=31.2357,
        responder_level="volunteer",
        **common,
    )

    assert match_volunteer(request, [far, near, untrained]).volunteer_id == "near"
    assert match_volunteer(request, [untrained]) is None
