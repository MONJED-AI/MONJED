from datetime import datetime, timedelta, timezone

from app.schemas.assistance import AssistanceRequestRecord
from app.schemas.volunteer import VolunteerRecord
from app.services import auto_dispatch


def _request(request_id: str, priority: str, age_minutes: int):
    return AssistanceRequestRecord(
        request_id=request_id,
        zone_id="CAIRO",
        location="Downtown Cairo",
        hazard="flood",
        request_type="rescue_support",
        priority=priority,
        description="Immediate rescue required",
        requires_trained_responder=True,
        created_at=datetime.now(timezone.utc) - timedelta(minutes=age_minutes),
    )


def test_dispatch_prioritizes_critical_then_oldest(monkeypatch):
    volunteer = VolunteerRecord(
        volunteer_id="responder-1",
        name="MONJED Responder",
        zone_id="CAIRO",
        available=True,
        responder_level="trained_responder",
        skills=["rescue_support"],
        capacity=1,
    )
    requests = [
        _request("high-old", "high", 30),
        _request("critical-new", "critical", 5),
        _request("critical-old", "critical", 20),
    ]
    assigned_ids = []

    monkeypatch.setattr(auto_dispatch, "get_volunteer", lambda _: volunteer)
    monkeypatch.setattr(auto_dispatch, "get_pending_requests", lambda: requests)
    monkeypatch.setattr(auto_dispatch, "claim_volunteer", lambda _: volunteer)

    def fake_assign(request_id, volunteer_id):
        assigned_ids.append((request_id, volunteer_id))
        return next(item for item in requests if item.request_id == request_id)

    monkeypatch.setattr(auto_dispatch, "assign_request", fake_assign)

    result = auto_dispatch.dispatch_next_pending_for_volunteer("responder-1")

    assert result.request_id == "critical-old"
    assert assigned_ids == [("critical-old", "responder-1")]


def test_dispatch_releases_claim_when_requests_are_claimed_concurrently(monkeypatch):
    volunteer = VolunteerRecord(
        volunteer_id="responder-1",
        name="MONJED Responder",
        zone_id="CAIRO",
        available=True,
        responder_level="trained_responder",
        skills=["rescue_support"],
        capacity=1,
    )
    released = []

    monkeypatch.setattr(auto_dispatch, "get_volunteer", lambda _: volunteer)
    monkeypatch.setattr(
        auto_dispatch,
        "get_pending_requests",
        lambda: [_request("critical-1", "critical", 10)],
    )
    monkeypatch.setattr(auto_dispatch, "claim_volunteer", lambda _: volunteer)
    monkeypatch.setattr(auto_dispatch, "assign_request", lambda *_: None)
    monkeypatch.setattr(
        auto_dispatch,
        "release_claimed_volunteer",
        lambda volunteer_id: released.append(volunteer_id),
    )

    result = auto_dispatch.dispatch_next_pending_for_volunteer("responder-1")

    assert result is None
    assert released == ["responder-1"]


def test_dispatch_uses_each_available_volunteer(monkeypatch):
    volunteers = [
        type("Volunteer", (), {"volunteer_id": "v2", "available": True})(),
        type("Volunteer", (), {"volunteer_id": "v1", "available": True})(),
        type("Volunteer", (), {"volunteer_id": "busy", "available": False})(),
    ]
    calls = []

    monkeypatch.setattr(auto_dispatch, "get_all_volunteers", lambda: volunteers)

    def fake_dispatch(volunteer_id):
        calls.append(volunteer_id)
        return None

    monkeypatch.setattr(
        auto_dispatch,
        "dispatch_next_pending_for_volunteer",
        fake_dispatch,
    )

    assert auto_dispatch.dispatch_pending_requests() == []
    assert calls == ["v1", "v2"]
