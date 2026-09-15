"""Regression tests for MONJED's safety-critical degraded modes."""

from datetime import datetime, timezone

from app.api.community_reports import router as community_router
from app.routers import pipeline
from app.schemas.decision import FinalDecision
from app.schemas.pipeline import MonjedAssessment
from app.schemas.risk import RiskAssessment


def _assessment() -> MonjedAssessment:
    risk = RiskAssessment(
        hazard="earthquake",
        zone_id="TEST-ZONE",
        risk_score=82,
        risk_level="high",
        confidence=0.9,
        reasons=["Verified USGS evidence"],
        evaluated_at=datetime.now(timezone.utc),
    )
    decision = FinalDecision(
        hazard="earthquake",
        zone_id="TEST-ZONE",
        risk_score=82,
        risk_level="high",
        confidence=0.9,
        evidence_used=0,
        decision_status="human_review_required",
        notification_required=True,
        current_action="Move to a safe open area.",
        backup_action="Follow local authority instructions.",
        reasons=["High risk"],
        evaluated_at=datetime.now(timezone.utc),
    )
    return MonjedAssessment(country="Egypt", risk=risk, decision=decision)


def test_ai_outage_preserves_backend_decision(monkeypatch):
    def unavailable(_payload):
        raise RuntimeError("provider unavailable")

    monkeypatch.setattr(pipeline, "generate_alert", unavailable)
    monkeypatch.setattr(
        pipeline,
        "safe_persist_assessment",
        lambda _value: {"success": False},
    )
    monkeypatch.setattr(pipeline, "get_sms_recipients_for_zone", lambda _zone: [])
    monkeypatch.setattr(
        pipeline,
        "dispatch_alert",
        lambda **_kwargs: {
            "dashboard": {"success": True},
            "sms": [],
            "voice": {"success": False},
            "notification_required": True,
        },
    )
    monkeypatch.setattr(pipeline, "create_alert", lambda **_kwargs: "alert-test")

    result = pipeline.add_ai_alert(_assessment())

    assert result.risk.risk_score == 82
    assert result.decision.current_action == "Move to a safe open area."
    assert result.ai_alert["notification_required"] is True
    assert result.ai_alert["alert_message"]


def test_gdacs_outage_keeps_usgs_primary_evidence(monkeypatch):
    class Aggregator:
        def collect_one(self, source, **_kwargs):
            if source == "USGS":
                return {"source": "USGS"}
            raise RuntimeError("GDACS unavailable")

        def combine_with_correlation(self, datasets):
            assert datasets == [{"source": "USGS"}]
            return {"correlated_evidence": []}

    monkeypatch.setattr(pipeline, "IntelligenceAggregator", Aggregator)
    monkeypatch.setattr(pipeline, "build_risk_evidence_from_groups", lambda _groups: [])

    request = type("Request", (), {"latitude": 1.0, "longitude": 2.0})()
    usgs, gdacs, evidence = pipeline._collect_earthquake_intelligence(request)

    assert usgs == {"source": "USGS"}
    assert gdacs is None
    assert evidence == []


def test_sensitive_community_routes_require_authentication():
    protected = {
        "/api/community-reports",
        "/api/community-reports/{report_id}/verify",
        "/api/community-reports/{report_id}/resolve",
        "/api/community-reports/recent/{zone_id}",
        "/api/community-reports/intelligence/{zone_id}",
    }
    guarded = {
        route.path
        for route in community_router.routes
        if route.dependant.dependencies
    }
    assert protected <= guarded
