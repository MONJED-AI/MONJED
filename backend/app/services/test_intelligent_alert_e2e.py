from copy import deepcopy
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import pipeline
from app.schemas.decision import FinalDecision
from app.services.auth_service import get_current_user
from AI.ai_alert import alert_service, validator
from AI.ai_alert.alert_service import generate_alert
from backend.app.services.ai_adapter import build_ai_payload
from backend.app.services.alert_dispatcher import dispatch_alert
from backend.app.services.alert_normalizer import normalize_alert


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


def test_pipeline_rejects_unauthenticated_alert_requests():
    app.dependency_overrides.pop(get_current_user, None)
    res = client.post(
        "/pipeline/flood",
        json={
            "zone_id": "ZONE_UNAUTH",
            "country": "Egypt",
            "rainfall_1h_mm": 30.0,
            "rainfall_24h_mm": 90.0,
            "previous_rainfall_24h_mm": 25.0,
            "data_age_minutes": 10,
        },
    )
    assert res.status_code == 401


# ============================================================
# SHARED AI / BACKEND FIXTURES
# ============================================================


def _assessment():
    risk = SimpleNamespace(
        hazard="flood",
        zone_id="ZONE_AI_E2E",
        country="Egypt",
        risk_score=87.0,
        risk_level="high",
        confidence=0.94,
        reasons=["Heavy rainfall and rising water."],
    )

    decision = SimpleNamespace(
        hazard="flood",
        zone_id="ZONE_AI_E2E",
        risk_score=87.0,
        risk_level="high",
        confidence=0.94,
        evidence_used=2,
        decision_status="action_adjusted",
        notification_required=True,
        current_action="Move to a safe location.",
        backup_action="Remain in the safest available location.",
    )

    return SimpleNamespace(
        risk=risk,
        decision=decision,
        country="Egypt",
        situation_intelligence={
            "hazards": ["flood"],
            "sources": ["NASA_POWER", "GDACS"],
            "community_reports": {"total_reports": 2},
        },
        accessible_action=None,
        assistance_request=None,
    )


def _backend_payload():
    return build_ai_payload(
        assessment=_assessment(),
        accessibility=None,
        language="en",
    )


def _valid_ai_output(backend_payload=None):
    payload = backend_payload or _backend_payload()
    hazard = payload["hazards"][0]
    decision = payload["decision"]

    return {
        "title": "MONJED Flood Alert",
        "zone_id": payload["zone_id"],
        "country": payload["country"],
        "language": payload["language"],
        "summary": "Flood risk is high. Follow the current safety guidance.",
        "hazards": [
            {
                "type": hazard["hazard"],
                "risk_score": hazard["risk_score"],
                "risk_level": hazard["risk_level"],
                "confidence": hazard["confidence"],
                "message": "Move to a safe location and avoid floodwater.",
                "reasons": [
                    "Backend risk assessment indicates high flood risk.",
                ],
            }
        ],
        "community_evidence_summary": (
            "Residents reported rising water. The report has not been verified."
        ),
        "final_decision": {
            "decision_status": decision["decision_status"],
            "current_action": decision["current_action"],
            "backup_action": decision["backup_action"],
            "accessibility_instructions": [],
        },
        "accessibility_needs": [],
        "accessibility_instructions": [],
        "alert_message": "Move to a safe location.",
        "notification_required": decision["notification_required"],
    }


# ============================================================
# 1-11: INTELLIGENT ALERT CORE
# ============================================================


def test_ai_payload_contains_situation_context():
    payload = _backend_payload()

    assert "situation_intelligence" in payload
    assert payload["situation_intelligence"]["hazards"] == ["flood"]
    assert payload["situation_intelligence"]["sources"] == [
        "NASA_POWER",
        "GDACS",
    ]


def test_valid_ai_output_passes_backend_validation():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)

    result = validator.validate_alert(
        backend_payload,
        ai_output,
    )

    assert result["valid"], result["errors"]


def test_invalid_ai_risk_is_rejected():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)
    ai_output["hazards"][0]["risk_score"] = 20.0

    result = validator.validate_alert(
        backend_payload,
        ai_output,
    )

    assert result["valid"] is False
    assert any("risk_score" in error for error in result["errors"])


def test_invalid_ai_hazard_is_rejected():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)
    ai_output["hazards"][0]["type"] = "earthquake"

    result = validator.validate_alert(
        backend_payload,
        ai_output,
    )

    assert result["valid"] is False
    assert any("hazard" in error.lower() for error in result["errors"])


def test_normalizer_preserves_backend_truth():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)
    ai_output["hazards"][0]["risk_score"] = 1.0
    ai_output["hazards"][0]["risk_level"] = "low"

    normalized = normalize_alert(
        ai_alert=ai_output,
        backend_payload=backend_payload,
    )

    hazard = normalized["hazards"][0]
    assert hazard["risk_score"] == 87.0
    assert hazard["risk_level"] == "high"
    assert normalized["zone_id"] == "ZONE_AI_E2E"
    assert normalized["notification_required"] is True


def test_normalizer_preserves_situation_intelligence():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)

    normalized = normalize_alert(
        ai_alert=ai_output,
        backend_payload=backend_payload,
    )

    assert normalized["situation_intelligence"] == (
        backend_payload["situation_intelligence"]
    )


def test_normalizer_preserves_backend_decision():
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)
    ai_output["final_decision"]["current_action"] = "IGNORE THE WARNING."

    normalized = normalize_alert(
        ai_alert=ai_output,
        backend_payload=backend_payload,
    )

    assert normalized["final_decision"]["decision_status"] == "action_adjusted"
    assert normalized["final_decision"]["current_action"] == (
        "Move to a safe location."
    )
    assert normalized["final_decision"]["backup_action"] == (
        "Remain in the safest available location."
    )


def test_full_alert_flow_reaches_dashboard_sms_and_voice(monkeypatch):
    alert = {
        "title": "MONJED Flood Alert",
        "zone_id": "ZONE_AI_E2E",
        "country": "Egypt",
        "language": "en",
        "hazards": [],
        "alert_message": "Move to a safe location.",
        "notification_required": True,
        "accessibility_needs": [],
        "final_decision": {
            "decision_status": "action_adjusted",
            "current_action": "Move to a safe location.",
            "backup_action": "Remain in the safest available location.",
        },
    }

    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.prepare_dashboard_alert",
        lambda value: {"prepared": value},
    )
    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.send_alert_sms",
        lambda value: {"success": True, "channel": "sms"},
    )
    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.send_voice_alert",
        lambda value: {"success": True, "channel": "voice"},
    )

    result = dispatch_alert(
        alert=alert,
        sms_recipients=["+201000000000"],
    )

    assert result["dashboard"] is not None
    assert len(result["sms"]) == 1
    assert result["voice"]["success"] is True
    assert result["notification_required"] is True


def test_full_alert_flow_with_notification_disabled_is_dashboard_only(monkeypatch):
    alert = {
        "title": "MONJED Flood Alert",
        "zone_id": "ZONE_AI_E2E",
        "country": "Egypt",
        "language": "en",
        "hazards": [],
        "alert_message": "Monitoring update.",
        "notification_required": False,
        "accessibility_needs": [],
        "final_decision": {
            "decision_status": "no_adjustment",
            "current_action": "Continue monitoring official guidance.",
            "backup_action": "Follow local authority instructions.",
        },
    }

    def fail_sms(*args, **kwargs):
        raise AssertionError("SMS must not be sent")

    def fail_voice(*args, **kwargs):
        raise AssertionError("Voice must not be sent")

    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.prepare_dashboard_alert",
        lambda value: {"prepared": value},
    )
    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.send_alert_sms",
        fail_sms,
    )
    monkeypatch.setattr(
        "backend.app.services.alert_dispatcher.send_voice_alert",
        fail_voice,
    )

    result = dispatch_alert(
        alert=alert,
        sms_recipients=["+201000000000"],
    )

    assert result["dashboard"] is not None
    assert result["sms"] == []
    assert result["notification_required"] is False


def test_ai_communication_survives_the_complete_flow(monkeypatch):
    backend_payload = _backend_payload()
    ai_output = _valid_ai_output(backend_payload)

    normalized = normalize_alert(
        ai_alert=ai_output,
        backend_payload=backend_payload,
    )

    assert normalized["alert_message"] == "Move to a safe location."
    assert normalized["title"] == "MONJED Flood Alert"


def test_complete_flow_does_not_mutate_backend_payload():
    backend_payload = _backend_payload()
    original = deepcopy(backend_payload)
    ai_output = _valid_ai_output(backend_payload)

    normalize_alert(
        ai_alert=ai_output,
        backend_payload=backend_payload,
    )

    assert backend_payload == original


# ============================================================
# PIPELINE PATCH FIXTURES
# ============================================================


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
    params = [("accessibility_needs", need) for need in (needs or [])]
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
    params = [("accessibility_needs", need) for need in (needs or [])]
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


# ============================================================
# 12-19: REAL PIPELINE / ACCESSIBILITY E2E
# ============================================================


def test_real_flood_pipeline_accessibility(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(["mobility", "visual"], "zone_e2e_flood")

    assert response.status_code == 200, response.text
    accessible = response.json()["accessible_action"]
    assert accessible is not None
    assert set(accessible["accessibility_needs"]) == {"mobility", "visual"}
    assert accessible["original_current_action"] == "Move to a safe location."
    assert "accessible safe route" in accessible["adapted_current_action"].lower()
    assert "screen-reader-friendly" in " ".join(
        accessible["communication_requirements"]
    ).lower()


def test_real_earthquake_pipeline_accessibility(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_earthquake(["mobility"], "zone_e2e_earthquake")

    assert response.status_code == 200, response.text
    accessible = response.json()["accessible_action"]
    assert accessible is not None
    assert accessible["accessibility_needs"] == ["mobility"]
    assert "accessible route" in accessible["adapted_current_action"].lower()


def test_real_pipeline_preserves_risk(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(
        ["mobility", "visual", "hearing", "cognitive"],
        "zone_e2e_risk",
    )

    assert response.status_code == 200, response.text
    risk = response.json()["risk"]
    assert risk["hazard"] == "flood"
    assert risk["zone_id"] == "zone_e2e_risk"
    assert risk["risk_score"] == 87.0
    assert risk["risk_level"] == "high"
    assert risk["confidence"] == 0.94


def test_real_pipeline_preserves_decision(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(["mobility", "cognitive"], "zone_e2e_decision")

    assert response.status_code == 200, response.text
    body = response.json()
    decision = body["decision"]
    accessible = body["accessible_action"]

    assert decision["decision_status"] == "action_adjusted"
    assert decision["notification_required"] is True
    assert decision["current_action"] == "Move to a safe location."
    assert decision["backup_action"] == "Remain in the safest available location."
    assert accessible["original_current_action"] == decision["current_action"]
    assert accessible["original_backup_action"] == decision["backup_action"]


def test_real_pipeline_multiple_accessibility_needs(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    needs = ["mobility", "visual", "hearing", "cognitive"]
    response = _post_flood(needs, "zone_e2e_all_needs")

    assert response.status_code == 200, response.text
    accessible = response.json()["accessible_action"]
    assert accessible is not None
    assert accessible["accessibility_needs"] == needs
    requirements = " ".join(accessible["communication_requirements"]).lower()
    assert "screen-reader-friendly" in requirements
    assert "text form" in requirements
    assert "short and simple sentences" in requirements
    assert "accessible movement" in requirements


def test_real_pipeline_without_accessibility(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(None, "zone_e2e_no_accessibility")

    assert response.status_code == 200, response.text
    assert response.json()["accessible_action"] is None


def test_real_pipeline_final_assessment_contract(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(["visual"], "zone_e2e_contract")

    assert response.status_code == 200, response.text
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
    assert body["accessible_action"]["accessibility_needs"] == ["visual"]


def test_accessibility_does_not_mutate_decision(monkeypatch):
    patch_pipeline_dependencies(monkeypatch)
    response = _post_flood(["mobility", "hearing"], "zone_e2e_immutability")

    assert response.status_code == 200, response.text
    body = response.json()
    decision = body["decision"]
    accessible = body["accessible_action"]

    assert decision["current_action"] == "Move to a safe location."
    assert decision["backup_action"] == "Remain in the safest available location."
    assert accessible["original_current_action"] == "Move to a safe location."
    assert accessible["original_backup_action"] == (
        "Remain in the safest available location."
    )
    assert accessible["adapted_current_action"] != (
        accessible["original_current_action"]
    )
