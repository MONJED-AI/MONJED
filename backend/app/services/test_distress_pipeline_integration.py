from datetime import datetime, timezone

from app.engines.decision import evaluate_decision
from app.schemas.community_report import (
    AnalysisSource,
    CommunityReportAnalysis,
    CommunityReportRecord,
)
from app.schemas.decision import DecisionInput
from app.schemas.risk import RiskAssessment
from app.services.community_evidence_mapper import reports_to_evidence
from app.services.distress_intelligence import analyze_distress


def make_report(
    report_id: str,
    *,
    zone_id: str = "zone_test",
    people_trapped: bool = False,
    blocked_road: bool = False,
    rising_water: bool = False,
    building_damage: bool = False,
    infrastructure_damage: bool = False,
    help_needed: bool = False,
    transportation_needed: bool = False,
    mobility_assistance_needed: bool = False,
    severity: str = "moderate",
    verified: bool = False,
):
    analysis = CommunityReportAnalysis(
        hazard_type="flood",
        severity=severity,
        rising_water=rising_water,
        blocked_road=blocked_road,
        building_damage=building_damage,
        infrastructure_damage=infrastructure_damage,
        people_trapped=people_trapped,
        transportation_needed=transportation_needed,
        help_needed=help_needed,
        mobility_assistance_needed=mobility_assistance_needed,
        analysis_confidence=0.9,
        extracted_evidence=[
            "Test community report evidence."
        ],
        analysis_version="1.0",
    )

    return CommunityReportRecord(
        report_id=report_id,
        zone_id=zone_id,
        location="Test Location",
        latitude=None,
        longitude=None,
        report_text="Test community disaster report.",
        reporter_id=None,
        analysis=analysis,
        analysis_source=AnalysisSource.OPENAI,
        verified=verified,
        resolved=False,
        verified_at=None,
        resolved_at=None,
        created_at=datetime.now(timezone.utc),
    )


def make_risk(
    *,
    risk_score: float = 35,
    risk_level: str = "moderate",
    confidence: float = 0.7,
):
    return RiskAssessment(
        hazard="flood",
        zone_id="zone_test",
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        reasons=["Test risk assessment."],
        evaluated_at=datetime.now(timezone.utc),
    )


def build_decision(risk: RiskAssessment, reports):
    evidence = reports_to_evidence(reports)

    decision_input = DecisionInput(
        hazard=risk.hazard,
        zone_id=risk.zone_id,
        risk_score=risk.risk_score,
        risk_level=risk.risk_level,
        confidence=risk.confidence,
        evidence=evidence,
    )

    return evaluate_decision(decision_input)


def test_distress_intelligence_is_called():
    reports = [
        make_report(
            "r1",
            people_trapped=True,
        )
    ]

    distress = analyze_distress(
        reports,
        zone_id="zone_test",
    )

    assert distress["total_reports"] == 1
    assert distress["people_trapped_count"] == 1
    assert "people_trapped" in distress["distress_signals"]


def test_distress_does_not_change_scientific_risk():
    reports = [
        make_report(
            "r1",
            people_trapped=True,
            severity="critical",
        )
    ]

    risk = make_risk(
        risk_score=35,
        risk_level="moderate",
        confidence=0.7,
    )

    distress = analyze_distress(
        reports,
        zone_id="zone_test",
    )

    assert distress["people_trapped_count"] == 1

    # Distress intelligence must not modify
    # the scientific risk assessment.
    assert risk.risk_score == 35
    assert risk.risk_level == "moderate"
    assert risk.confidence == 0.7


def test_people_trapped_still_reaches_decision_engine():
    reports = [
        make_report(
            "r1",
            people_trapped=True,
            help_needed=True,
        )
    ]

    risk = make_risk(
        risk_score=35,
        risk_level="moderate",
        confidence=0.7,
    )

    distress = analyze_distress(
        reports,
        zone_id="zone_test",
    )

    decision = build_decision(
        risk,
        reports,
    )

    assert distress["people_trapped_count"] == 1

    assert decision["hazard"] == "flood"
    assert decision["zone_id"] == "zone_test"

    # People trapped should reach the operational
    # decision layer and require human review.
    assert decision["decision_status"] == "human_review_required"

    assert decision["notification_required"] is True


def test_recent_community_evidence_still_adjusts_actions():
    reports = [
        make_report(
            "r1",
            blocked_road=True,
            rising_water=True,
        )
    ]

    risk = make_risk(
        risk_score=35,
        risk_level="moderate",
        confidence=0.7,
    )

    distress = analyze_distress(
        reports,
        zone_id="zone_test",
    )

    decision = build_decision(
        risk,
        reports,
    )

    assert distress["total_reports"] == 1

    assert distress["evidence_counts"]["blocked_road"] == 1
    assert distress["evidence_counts"]["rising_water"] == 1

    # The mapper creates one evidence item per active
    # structural/operational evidence type.
    assert decision["evidence_used"] == 2

    assert decision["decision_status"] == "action_adjusted"
    assert decision["notification_required"] is True

    assert len(decision["reasons"]) >= 1


def test_distress_integration_does_not_create_notification_by_itself():
    reports = [
        make_report(
            "r1",
            help_needed=True,
        )
    ]

    risk = make_risk(
        risk_score=10,
        risk_level="low",
        confidence=0.7,
    )

    distress = analyze_distress(
        reports,
        zone_id="zone_test",
    )

    decision = build_decision(
        risk,
        reports,
    )

    assert distress["assistance_needed_count"] == 1

    # help_needed by itself is a distress/assistance signal.
    # It must not be converted into scientific risk or
    # a notification-triggering evidence type.
    assert risk.risk_score == 10
    assert risk.risk_level == "low"
    assert risk.confidence == 0.7

    assert decision["notification_required"] is False