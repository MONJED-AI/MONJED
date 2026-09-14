from __future__ import annotations

from types import SimpleNamespace

from app.services.situation_intelligence import (
    analyze_situation,
    get_situation_summary,
)


def _risk():
    return {
        "hazard": "flood",
        "zone_id": "ZONE-1",
        "risk_score": 82,
        "risk_level": "high",
        "confidence": 0.91,
    }


def _decision():
    return {
        "hazard": "flood",
        "zone_id": "ZONE-1",
        "risk_score": 82,
        "risk_level": "high",
        "confidence": 0.91,
        "decision_status": "human_review_required",
        "notification_required": True,
        "current_action": "Request trained human assistance.",
        "backup_action": "Remain in the safest available location.",
    }


def _community():
    return {
        "zone_id": "ZONE-1",
        "total_reports": 4,
        "hazard_counts": {"flood": 4},
        "severity_counts": {"high": 2, "moderate": 2},
        "evidence_counts": {
            "rising_water": 3,
            "blocked_road": 2,
            "building_damage": 0,
            "infrastructure_damage": 1,
            "people_trapped": 1,
        },
        "assistance_counts": {
            "transportation_needed": 1,
            "help_needed": 2,
            "mobility_assistance_needed": 1,
        },
        "potential_incident": True,
        "incident_type": "flood",
    }


def _distress():
    return {
        "zone_id": "ZONE-1",
        "total_reports": 4,
        "verified_reports": 1,
        "unverified_reports": 3,
        "evidence_counts": {
            "rising_water": 3,
            "blocked_road": 2,
            "building_damage": 0,
            "infrastructure_damage": 1,
            "people_trapped": 1,
        },
        "assistance_counts": {
            "transportation_needed": 1,
            "help_needed": 2,
            "mobility_assistance_needed": 1,
        },
        "severity_counts": {"high": 2, "moderate": 2},
        "people_trapped_count": 1,
        "assistance_needed_count": 4,
        "severe_reports_count": 2,
        "distress_signals": [
            "people_trapped",
            "rising_water",
            "blocked_road",
            "severe_reports",
        ],
        "verified_status": "mixed",
        "report_ids": ["R1", "R2", "R3", "R4"],
    }


def _accessibility():
    return {
        "zone_id": "ZONE-1",
        "accessibility_needs": ["mobility", "hearing"],
        "assistance_request_recommended": True,
        "human_review_required": True,
    }


def test_situation_aggregates_all_layers():
    situation = analyze_situation(
        risk_assessment=_risk(),
        decision=_decision(),
        multi_source_intelligence={
            "datasets": [
                {"source": "USGS"},
                {"source": "NASA_POWER"},
            ],
            "correlated_evidence": [
                {"sources": ["USGS", "GDACS"]},
            ],
        },
        community_intelligence=_community(),
        distress_intelligence=_distress(),
        accessibility_intelligence=_accessibility(),
    )

    assert situation["zone_id"] == "ZONE-1"
    assert situation["hazards"] == ["flood"]
    assert situation["incident_type"] == "flood"
    assert situation["potential_incident"] is True

    assert situation["risk_context"]["risk_score"] == 82
    assert situation["risk_context"]["risk_level"] == "high"
    assert situation["risk_context"]["confidence"] == 0.91

    evidence = situation["evidence_summary"]
    assert evidence["external_source_count"] == 3
    assert set(evidence["external_sources"]) == {
        "usgs",
        "nasa_power",
        "gdacs",
    }
    assert evidence["community_report_count"] == 4
    assert evidence["verified_community_reports"] == 1
    assert evidence["unverified_community_reports"] == 3
    assert evidence["verified_status"] == "mixed"

    operational = situation["operational_context"]
    assert operational["decision_status"] == "human_review_required"
    assert operational["notification_required"] is True
    assert operational["people_trapped_count"] == 1
    assert operational["assistance_needed_count"] == 4
    assert operational["human_review_required"] is True
    assert operational["accessibility_needs"] == ["mobility", "hearing"]

    assert "people_trapped" in situation["situation_signals"]
    assert "potential_incident" in situation["situation_signals"]


def test_situation_preserves_risk_values_without_recalculation():
    risk = SimpleNamespace(
        hazard="earthquake",
        zone_id="ZONE-2",
        risk_score=97,
        risk_level="critical",
        confidence=0.73,
    )

    situation = analyze_situation(risk_assessment=risk)

    assert situation["risk_context"] == {
        "hazard": "earthquake",
        "zone_id": "ZONE-2",
        "risk_score": 97,
        "risk_level": "critical",
        "confidence": 0.73,
    }


def test_situation_does_not_invent_missing_information():
    situation = analyze_situation()

    assert situation["zone_id"] is None
    assert situation["hazards"] == []
    assert situation["incident_type"] is None
    assert situation["potential_incident"] is False
    assert situation["situation_signals"] == []
    assert situation["risk_context"] == {
        "hazard": None,
        "zone_id": None,
        "risk_score": None,
        "risk_level": None,
        "confidence": None,
    }


def test_community_and_distress_counts_are_merged():
    situation = analyze_situation(
        community_intelligence={
            "total_reports": 2,
            "evidence_counts": {
                "rising_water": 2,
                "blocked_road": 1,
            },
            "assistance_counts": {
                "help_needed": 1,
            },
            "severity_counts": {
                "high": 1,
            },
        },
        distress_intelligence={
            "total_reports": 2,
            "evidence_counts": {
                "rising_water": 1,
                "people_trapped": 1,
            },
            "assistance_counts": {
                "help_needed": 2,
                "mobility_assistance_needed": 1,
            },
            "severity_counts": {
                "critical": 1,
            },
        },
    )

    assert situation["evidence_summary"]["evidence_counts"] == {
        "rising_water": 3,
        "blocked_road": 1,
        "people_trapped": 1,
    }

    assert situation["evidence_summary"]["assistance_counts"] == {
        "help_needed": 3,
        "mobility_assistance_needed": 1,
    }

    assert situation["evidence_summary"]["severity_counts"] == {
        "high": 1,
        "critical": 1,
    }


def test_situation_summary_is_compact():
    situation = analyze_situation(
        risk_assessment=_risk(),
        decision=_decision(),
        community_intelligence=_community(),
        distress_intelligence=_distress(),
        accessibility_intelligence=_accessibility(),
    )

    summary = get_situation_summary(situation)

    assert summary["zone_id"] == "ZONE-1"
    assert summary["risk_level"] == "high"
    assert summary["risk_score"] == 82
    assert summary["confidence"] == 0.91
    assert summary["community_report_count"] == 4
    assert summary["verified_community_reports"] == 1
    assert summary["unverified_community_reports"] == 3
    assert summary["people_trapped_count"] == 1
    assert summary["assistance_needed_count"] == 4
    assert summary["human_review_required"] is True


def test_human_review_is_derived_from_decision():
    situation = analyze_situation(
        decision={
            "decision_status": "human_review_required",
            "notification_required": True,
        },
    )

    assert situation["operational_context"]["human_review_required"] is True


def test_accessibility_is_context_only():
    situation = analyze_situation(
        risk_assessment=_risk(),
        accessibility_intelligence={
            "zone_id": "ZONE-1",
            "accessibility_needs": [
                "mobility",
                "visual",
                "mobility",
            ],
            "assistance_request_recommended": True,
        },
    )

    assert situation["risk_context"]["risk_score"] == 82
    assert situation["risk_context"]["risk_level"] == "high"
    assert situation["risk_context"]["confidence"] == 0.91
    assert situation["operational_context"]["accessibility_needs"] == [
        "mobility",
        "visual",
    ]
    assert (
        situation["operational_context"]
        ["accessibility_assistance_recommended"]
        is True
    )
