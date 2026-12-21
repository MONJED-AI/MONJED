from copy import deepcopy
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import pipeline
from app.schemas.decision import FinalDecision
from app.services.auth_service import get_current_user


client = TestClient(app)


@pytest.fixture(autouse=True)
def _auth_admin_override():
    """Authenticate pipeline E2E requests as an admin user; restore after each test."""
    app.dependency_overrides[get_current_user] = lambda: {
        "user_id": "test_admin_e2e",
        "role": "admin",
        "is_verified": True,
    }
    yield
    app.dependency_overrides.pop(get_current_user, None)


def test_pipeline_endpoints_reject_unauthenticated_requests():
    app.dependency_overrides.pop(get_current_user, None)
    flood_res = client.post(
        "/pipeline/flood",
        json={
            "zone_id": "ZONE_UNAUTH",
            "country": "Egypt",
            "rainfall_1h_mm": 25.0,
            "rainfall_24h_mm": 80.0,
            "previous_rainfall_24h_mm": 20.0,
            "data_age_minutes": 10,
        },
    )
    assert flood_res.status_code == 401

    eq_res = client.post(
        "/pipeline/earthquake",
        json={
            "zone_id": "ZONE_UNAUTH",
            "country": "Egypt",
            "latitude": 30.0,
            "longitude": 31.0,
        },
    )
    assert eq_res.status_code == 401


def _fake_flood_intelligence(data):
    return {
        "source": "NASA_POWER",
        "hazard_type": "flood",
        "events": [],
        "zone_id": data.zone_id,
    }


def _fake_earthquake_intelligence(data):
    return (
        {
            "source": "USGS",
            "hazard_type": "earthquake",
            "events": [],
            "zone_id": data.zone_id,
        },
        {
            "source": "GDACS",
            "hazard_type": "earthquake",
            "events": [],
            "zone_id": data.zone_id,
        },
        [],
    )


def _fake_flood_risk_input(*args, **kwargs):
    return SimpleNamespace(
        rainfall_1h=20.0,
        rainfall_24h=80.0,
        previous_24h=40.0,
    )


def _fake_earthquake_risk_input(*args, **kwargs):
    return SimpleNamespace(
        magnitude=6.5,
        depth_km=10.0,
        distance_km=25.0,
        source_verified=True,
    )


def _fake_flood_risk(*args, **kwargs):
    return 87.0, "high", ["Heavy rainfall and rising water."], 0.94


def _fake_earthquake_risk(*args, **kwargs):
    return 91.0, "critical", ["Strong nearby earthquake evidence."], 0.96


def _fake_decision(risk):
    return FinalDecision(
        hazard=risk.hazard,
        zone_id=risk.zone_id,
        risk_score=risk.risk_score,
        risk_level=risk.risk_level,
        confidence=risk.confidence,
        evidence_used=0,
        decision_status="action_adjusted",
        notification_required=True,
        current_action="Move to a safe location.",
        backup_action="Remain in the safest available location.",
        reasons=list(risk.reasons),
        evaluated_at=datetime.now(timezone.utc),
    )


def _fake_add_ai_alert(assessment, accessibility_action=None):
    if accessibility_action is not None:
        assessment.accessible_action = accessibility_action
    return assessment


def patch_pipeline_dependencies(monkeypatch):
    """
    Patch only external/irrelevant dependencies.

    The production pipeline and the real accessibility adapter remain active.
    """

    monkeypatch.setattr(
        pipeline,
        "_collect_flood_intelligence",
        _fake_flood_intelligence,
    )
    monkeypatch.setattr(
        pipeline,
        "_collect_earthquake_intelligence",
        _fake_earthquake_intelligence,
    )

    monkeypatch.setattr(
        pipeline,
        "build_flood_risk_input",
        _fake_flood_risk_input,
    )
    monkeypatch.setattr(
        pipeline,
        "build_earthquake_risk_input",
        _fake_earthquake_risk_input,
    )

    monkeypatch.setattr(
        pipeline,
        "calculate_flood_risk",
        _fake_flood_risk,
    )
    monkeypatch.setattr(
        pipeline,
        "calculate_earthquake_risk",
        _fake_earthquake_risk,
    )

    monkeypatch.setattr(
        pipeline,
        "build_final_decision",
        _fake_decision,
    )

    monkeypatch.setattr(
        pipeline,
        "add_ai_alert",
        _fake_add_ai_alert,
    )

    monkeypatch.setattr(
        pipeline,
        "get_recent_reports",
        lambda *args, **kwargs: [],
    )


def _post_flood(needs=None, zone_id="zone_e2e"):
    params = []
    for need in needs or []:
        params.append(("accessibility_needs", need))

    return client.post(
        "/pipeline/flood",
        params=params,
        json={
            "zone_id": zone_id,
            "country": "Egypt",
            "latitude": 30.0444,
            "longitude": 31.2357,
            "rainfall_1h_mm": 0.0,
            "rainfall_24h_mm": 0.0,
        },
    )


def _post_earthquake(needs=None, zone_id="zone_e2e_earthquake"):
    params = []
    for need in needs or []:
        params.append(("accessibility_needs", need))

    return client.post(
        "/pipeline/earthquake",
        params=params,
        json={
            "zone_id": zone_id,
            "country": "Egypt",
            "latitude": 30.0444,
            "longitude": 31.2357,
            "magnitude": 0.0,
            "depth_km": 0.0,
            "distance_km": 0.0,
        },
    )


def test_real_flood_pipeline_accessibility(monkeypatch):
    """
    The actual /pipeline/flood endpoint must use the real
    accessibility layer and produce an accessible action plan.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        ["mobility", "visual"],
        "zone_e2e_flood",
    )

    assert response.status_code == 200

    body = response.json()
    accessible = body["accessible_action"]

    assert accessible is not None
    assert set(accessible["accessibility_needs"]) == {
        "mobility",
        "visual",
    }
    assert accessible["original_current_action"] == (
        "Move to a safe location."
    )
    assert "accessible safe route" in (
        accessible["adapted_current_action"].lower()
    )
    assert "screen-reader-friendly" in " ".join(
        accessible["communication_requirements"]
    ).lower()


def test_real_earthquake_pipeline_accessibility(monkeypatch):
    """
    The actual /pipeline/earthquake endpoint must preserve the
    real mobility accessibility behavior.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_earthquake(
        ["mobility"],
        "zone_e2e_earthquake",
    )

    assert response.status_code == 200

    body = response.json()
    accessible = body["accessible_action"]

    assert accessible is not None
    assert accessible["accessibility_needs"] == ["mobility"]
    assert "accessible route" in (
        accessible["adapted_current_action"].lower()
    )


def test_real_pipeline_preserves_risk(monkeypatch):
    """
    Accessibility must not modify scientific risk values.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        ["mobility", "visual", "hearing", "cognitive"],
        "zone_e2e_risk",
    )

    assert response.status_code == 200

    body = response.json()
    risk = body["risk"]

    assert risk["hazard"] == "flood"
    assert risk["zone_id"] == "zone_e2e_risk"
    assert risk["risk_score"] == 87.0
    assert risk["risk_level"] == "high"
    assert risk["confidence"] == 0.94


def test_real_pipeline_preserves_decision(monkeypatch):
    """
    Accessibility may adapt communication/actions, but must not
    replace the deterministic decision.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        ["mobility", "cognitive"],
        "zone_e2e_decision",
    )

    assert response.status_code == 200

    body = response.json()
    decision = body["decision"]
    accessible = body["accessible_action"]

    assert decision["decision_status"] == "action_adjusted"
    assert decision["notification_required"] is True
    assert decision["current_action"] == "Move to a safe location."
    assert decision["backup_action"] == (
        "Remain in the safest available location."
    )

    assert accessible["original_current_action"] == (
        decision["current_action"]
    )
    assert accessible["original_backup_action"] == (
        decision["backup_action"]
    )


def test_real_pipeline_multiple_accessibility_needs(monkeypatch):
    """
    All supported accessibility needs must survive the complete
    production endpoint.
    """
    patch_pipeline_dependencies(monkeypatch)

    needs = [
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    ]

    response = _post_flood(
        needs,
        "zone_e2e_all_needs",
    )

    assert response.status_code == 200

    body = response.json()
    accessible = body["accessible_action"]

    assert accessible is not None
    assert accessible["accessibility_needs"] == needs

    requirements = " ".join(
        accessible["communication_requirements"]
    ).lower()

    assert "screen-reader-friendly" in requirements
    assert "text form" in requirements
    assert "short and simple sentences" in requirements
    assert "accessible movement" in requirements


def test_real_pipeline_without_accessibility(monkeypatch):
    """
    Without accessibility needs, the production endpoint must not
    create an AccessibleActionPlan.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        None,
        "zone_e2e_no_accessibility",
    )

    assert response.status_code == 200

    body = response.json()

    assert body["accessible_action"] is None


def test_real_pipeline_final_assessment_contract(monkeypatch):
    """
    Verify the complete MONJED assessment contract returned by the
    production endpoint after accessibility processing.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        ["visual"],
        "zone_e2e_contract",
    )

    assert response.status_code == 200

    body = response.json()

    assert set(body.keys()) >= {
        "risk",
        "decision",
        "accessible_action",
        "assistance_request",
        "situation_intelligence",
        "ai_alert",
    }

    assert body["risk"]["hazard"] == "flood"
    assert body["risk"]["zone_id"] == "zone_e2e_contract"
    assert body["decision"]["decision_status"] == "action_adjusted"

    accessible = body["accessible_action"]
    assert accessible is not None
    assert accessible["accessibility_needs"] == ["visual"]


def test_accessibility_does_not_mutate_decision(monkeypatch):
    """
    The accessibility layer must keep the original backend decision
    intact while returning adapted actions separately.
    """
    patch_pipeline_dependencies(monkeypatch)

    response = _post_flood(
        ["mobility", "hearing"],
        "zone_e2e_immutability",
    )

    assert response.status_code == 200

    body = response.json()

    decision = body["decision"]
    accessible = body["accessible_action"]

    assert decision["current_action"] == "Move to a safe location."
    assert decision["backup_action"] == (
        "Remain in the safest available location."
    )

    assert accessible["original_current_action"] == (
        "Move to a safe location."
    )
    assert accessible["original_backup_action"] == (
        "Remain in the safest available location."
    )

    assert accessible["adapted_current_action"] != (
        accessible["original_current_action"]
    )
