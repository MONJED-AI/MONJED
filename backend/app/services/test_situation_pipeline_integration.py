from types import SimpleNamespace

from app.routers import pipeline
from app.schemas.decision import FinalDecision
from app.schemas.risk import FloodRiskInput, RiskAssessment
from app.services.ai_adapter import build_ai_payload


def _risk() -> RiskAssessment:
    return RiskAssessment(
        hazard="flood",
        zone_id="ZONE-1",
        risk_score=82.0,
        risk_level="high",
        confidence=0.91,
        evidence_used=4,
        reasons=[
            "Heavy rainfall and community flood evidence."
        ],
        current_action="Evacuate to a safe location.",
        backup_action="Move to higher ground.",
        evaluated_at="2026-01-01T12:00:00+00:00",
    )


def _decision() -> FinalDecision:
    return FinalDecision(
        hazard="flood",
        zone_id="ZONE-1",
        risk_score=82.0,
        risk_level="high",
        confidence=0.91,
        evidence_used=4,
        decision_status="human_review_required",
        notification_required=True,
        current_action="Evacuate to a safe location.",
        backup_action="Move to higher ground.",
        reasons=["People may be trapped."],
        evaluated_at="2026-01-01T12:00:00+00:00",
    )


def test_build_situation_intelligence_is_wired_to_existing_layers(
    monkeypatch,
):
    reports = ["report-1", "report-2"]
    calls = {}

    monkeypatch.setattr(
        pipeline,
        "get_recent_reports",
        lambda **kwargs: reports,
    )

    def fake_community(value):
        calls["community"] = value
        return {"total_reports": 2}

    def fake_distress(value, **kwargs):
        calls["distress"] = value
        return {}

    def fake_accessibility(**kwargs):
        calls["accessibility"] = kwargs
        return {}

    def fake_situation(**kwargs):
        calls["situation"] = kwargs
        return {"wired": True}

    monkeypatch.setattr(
        pipeline,
        "analyze_zone_reports",
        fake_community,
    )

    monkeypatch.setattr(
        pipeline,
        "analyze_distress",
        fake_distress,
    )

    monkeypatch.setattr(
        pipeline,
        "analyze_accessibility_requirements",
        fake_accessibility,
    )

    monkeypatch.setattr(
        pipeline,
        "analyze_situation",
        fake_situation,
    )

    risk = _risk()
    decision = _decision()

    result = pipeline.build_situation_intelligence(
        risk=risk,
        decision=decision,
        multi_source_intelligence={
            "datasets": ["NASA_POWER"]
        },
        accessibility_needs=["mobility"],
    )

    assert result == {"wired": True}

    assert calls["community"] == reports
    assert calls["distress"] == reports

    assert calls["accessibility"]["decision"] == decision

    situation_kwargs = calls["situation"]

    assert situation_kwargs["risk_assessment"] == risk
    assert situation_kwargs["decision"] == decision

    assert situation_kwargs[
        "multi_source_intelligence"
    ] == {
        "datasets": ["NASA_POWER"]
    }

    assert situation_kwargs[
        "community_intelligence"
    ] == {
        "total_reports": 2
    }

    assert situation_kwargs[
        "distress_intelligence"
    ] == {}

    assert situation_kwargs[
        "accessibility_intelligence"
    ] == {}


def test_situation_context_is_attached_to_flood_assessment(
    monkeypatch,
):
    captured = {}

    monkeypatch.setattr(
        pipeline,
        "_collect_flood_intelligence",
        lambda data: SimpleNamespace(
            datasets=[],
            correlated_evidence=[],
        ),
    )

    monkeypatch.setattr(
        pipeline,
        "build_flood_risk_input",
        lambda *args, **kwargs: SimpleNamespace(
            latitude=30.0,
            longitude=31.0,
        ),
    )

    monkeypatch.setattr(
        pipeline,
        "calculate_flood_risk",
        lambda flood_input: (
            82.0,
            "high",
            [
                "Heavy rainfall."
            ],
            0.91,
        ),
    )

    monkeypatch.setattr(
        pipeline,
        "build_final_decision",
        lambda risk: _decision(),
    )

    monkeypatch.setattr(
        pipeline,
        "build_accessible_action",
        lambda decision, accessibility_needs: None,
    )

    monkeypatch.setattr(
        pipeline,
        "build_assistance_request",
        lambda **kwargs: None,
    )

    monkeypatch.setattr(
        pipeline,
        "build_situation_intelligence",
        lambda **kwargs: {
            "situation_id": "SIT-001",
            "risk_level": kwargs["risk"].risk_level,
        },
    )

    def fake_add_ai_alert(
        assessment,
        accessibility_action=None,
    ):
        captured["assessment"] = assessment
        return assessment

    monkeypatch.setattr(
        pipeline,
        "add_ai_alert",
        fake_add_ai_alert,
    )

    request = FloodRiskInput(
        zone_id="ZONE-1",
        country="Egypt",
        rainfall_1h_mm=35.0,
        rainfall_24h_mm=110.0,
        previous_rainfall_24h_mm=20.0,
        data_age_minutes=15,
        latitude=30.0,
        longitude=31.0,
    )

    result = pipeline.flood_pipeline(request)

    assert result.situation_intelligence == {
        "situation_id": "SIT-001",
        "risk_level": "high",
    }

    assert (
        captured["assessment"].situation_intelligence
        == {
            "situation_id": "SIT-001",
            "risk_level": "high",
        }
    )


def test_ai_adapter_forwards_situation_intelligence_without_recalculation():
    assessment = SimpleNamespace(
        country="Egypt",
        risk=_risk(),
        decision=_decision(),
        accessible_action=None,
        assistance_request=None,
        situation_intelligence={
            "zone_id": "ZONE-1",
            "signals": [
                "rising_water"
            ],
            "risk_context": {
                "risk_score": 82.0,
                "risk_level": "high",
                "confidence": 0.91,
            },
        },
    )

    payload = build_ai_payload(
        assessment=assessment,
        accessibility=None,
        language="en",
    )

    assert payload[
        "situation_intelligence"
    ] == {
        "zone_id": "ZONE-1",
        "signals": [
            "rising_water"
        ],
        "risk_context": {
            "risk_score": 82.0,
            "risk_level": "high",
            "confidence": 0.91,
        },
    }


def test_situation_intelligence_cannot_override_risk_or_decision():
    risk = _risk()
    decision = _decision()

    result = pipeline.analyze_situation(
        risk_assessment=risk,
        decision=decision,
        multi_source_intelligence={
            "datasets": []
        },
        community_intelligence={},
        distress_intelligence={},
        accessibility_intelligence=None,
    )

    assert result[
        "risk_context"
    ]["risk_score"] == risk.risk_score

    assert result[
        "risk_context"
    ]["risk_level"] == risk.risk_level

    assert result[
        "risk_context"
    ]["confidence"] == risk.confidence

    assert result[
        "zone_id"
    ] == decision.zone_id

    assert result[
        "hazards"
    ]

    assert decision.hazard in result[
        "hazards"
    ]