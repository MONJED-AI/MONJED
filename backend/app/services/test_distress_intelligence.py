from datetime import datetime, timezone

from app.schemas.community_report import (
    AnalysisSource,
    CommunityReportAnalysis,
    CommunityReportRecord,
    ReportSeverity,
)
from app.services.distress_intelligence import (
    analyze_distress,
    get_distress_summary,
    has_critical_distress,
)


def make_report(
    report_id: str,
    zone_id: str = "zone_1",
    *,
    severity: ReportSeverity = ReportSeverity.low,
    people_trapped: bool = False,
    building_damage: bool = False,
    infrastructure_damage: bool = False,
    blocked_road: bool = False,
    rising_water: bool = False,
    help_needed: bool = False,
    transportation_needed: bool = False,
    mobility_assistance_needed: bool = False,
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
        extracted_evidence=[],
    )

    return CommunityReportRecord(
        report_id=report_id,
        zone_id=zone_id,
        location="Test Location",
        report_text="Test community report",
        analysis=analysis,
        analysis_source=AnalysisSource.OPENAI,
        verified=verified,
        created_at=datetime.now(timezone.utc),
    )


def test_empty_reports():
    result = analyze_distress([])

    assert result["total_reports"] == 0
    assert result["people_trapped_count"] == 0
    assert result["assistance_needed_count"] == 0
    assert result["severe_reports_count"] == 0
    assert result["distress_signals"] == []
    assert result["verified_status"] == "unverified"


def test_people_trapped_is_detected():
    reports = [
        make_report(
            "r1",
            people_trapped=True,
        )
    ]

    result = analyze_distress(reports)

    assert result["people_trapped_count"] == 1
    assert "people_trapped" in result["distress_signals"]
    assert has_critical_distress(result)


def test_multiple_distress_indicators():
    reports = [
        make_report(
            "r1",
            severity=ReportSeverity.high,
            people_trapped=True,
            blocked_road=True,
            rising_water=True,
            help_needed=True,
        ),
        make_report(
            "r2",
            severity=ReportSeverity.critical,
            building_damage=True,
            infrastructure_damage=True,
            transportation_needed=True,
        ),
    ]

    result = analyze_distress(reports)

    assert result["total_reports"] == 2

    assert result["people_trapped_count"] == 1
    assert result["assistance_needed_count"] == 2
    assert result["severe_reports_count"] == 2

    assert "people_trapped" in result["distress_signals"]
    assert "blocked_road" in result["distress_signals"]
    assert "rising_water" in result["distress_signals"]
    assert "building_damage" in result["distress_signals"]
    assert "infrastructure_damage" in result["distress_signals"]
    assert "assistance_needed" in result["distress_signals"]
    assert "severe_reports" in result["distress_signals"]


def test_zone_filter():
    reports = [
        make_report(
            "r1",
            zone_id="zone_1",
            people_trapped=True,
        ),
        make_report(
            "r2",
            zone_id="zone_2",
            blocked_road=True,
        ),
    ]

    result = analyze_distress(
        reports,
        zone_id="zone_1",
    )

    assert result["total_reports"] == 1
    assert result["people_trapped_count"] == 1
    assert result["evidence_counts"]["blocked_road"] == 0


def test_verified_status():
    reports = [
        make_report(
            "r1",
            verified=True,
        ),
        make_report(
            "r2",
            verified=False,
        ),
    ]

    result = analyze_distress(reports)

    assert result["verified_reports"] == 1
    assert result["unverified_reports"] == 1
    assert result["verified_status"] == "mixed"


def test_summary():
    reports = [
        make_report(
            "r1",
            severity=ReportSeverity.high,
            people_trapped=True,
            help_needed=True,
        )
    ]

    distress = analyze_distress(reports)
    summary = get_distress_summary(distress)

    assert summary["total_reports"] == 1
    assert summary["people_trapped"] == 1
    assert summary["assistance_needed"] == 1
    assert summary["severe_reports"] == 1
    assert summary["verified_status"] == "unverified"


def test_distress_does_not_modify_scientific_risk():
    """
    Distress Intelligence must remain independent from
    scientific risk scoring.
    """
    reports = [
        make_report(
            "r1",
            severity=ReportSeverity.critical,
            people_trapped=True,
            building_damage=True,
            blocked_road=True,
        )
    ]

    result = analyze_distress(reports)

    assert "risk_score" not in result
    assert "risk_level" not in result
    assert "confidence" not in result
    assert "notification_required" not in result
    assert "decision_status" not in result