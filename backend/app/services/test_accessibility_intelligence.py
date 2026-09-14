from datetime import datetime, timezone

from app.schemas.accessibility import AccessibilityProfile
from app.schemas.decision import FinalDecision
from app.services.accessibility_intelligence import (
    analyze_accessibility_requirements,
    get_accessibility_summary,
)


# ============================================================
# TEST HELPERS
# ============================================================


def make_decision(
    *,
    hazard: str = "flood",
    risk_score: float = 35,
    risk_level: str = "moderate",
    confidence: float = 0.7,
    decision_status: str = "no_adjustment",
    notification_required: bool = False,
):
    return FinalDecision(
        hazard=hazard,
        zone_id="zone_test",
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        evidence_used=0,
        decision_status=decision_status,
        notification_required=notification_required,
        current_action="Move to a safe location.",
        backup_action="Stay in the safest available location.",
        reasons=["Test decision."],
        evaluated_at=datetime.now(timezone.utc),
    )


def make_profile(*needs: str):
    return AccessibilityProfile(
        accessibility_needs=list(needs),
    )


# ============================================================
# 1. NO ACCESSIBILITY NEEDS
# ============================================================


def test_no_accessibility_needs():
    decision = make_decision()
    profile = make_profile()

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert result["hazard"] == "flood"
    assert result["zone_id"] == "zone_test"

    assert result["accessibility_needs"] == []

    assert result["communication_requirements"] == []

    assert (
        result["assistance_request_recommended"]
        is False
    )

    assert (
        result["human_review_required"]
        is False
    )


# ============================================================
# 2. MOBILITY
# ============================================================


def test_mobility_flood_requirements():
    decision = make_decision(
        hazard="flood",
    )

    profile = make_profile("mobility")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert result["accessibility_needs"] == [
        "mobility"
    ]

    assert (
        "accessible movement and assistance during flood conditions."
        in result["communication_requirements"][0]
    )

    assert (
        result["assistance_request_recommended"]
        is True
    )


def test_mobility_earthquake_requirements():
    decision = make_decision(
        hazard="earthquake",
    )

    profile = make_profile("mobility")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert result["accessibility_needs"] == [
        "mobility"
    ]

    assert (
        "accessible movement and assistance around potentially damaged areas."
        in result["communication_requirements"][0]
    )

    assert (
        result["assistance_request_recommended"]
        is True
    )


# ============================================================
# 3. VISUAL
# ============================================================


def test_visual_requirements():
    decision = make_decision()

    profile = make_profile("visual")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    requirements = result[
        "communication_requirements"
    ]

    assert (
        "Use screen-reader-friendly text."
        in requirements
    )

    assert (
        "Do not rely on colors, icons, or maps alone."
        in requirements
    )

    assert (
        "Describe important directions and actions in text."
        in requirements
    )


# ============================================================
# 4. HEARING
# ============================================================


def test_hearing_requirements():
    decision = make_decision()

    profile = make_profile("hearing")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    requirements = result[
        "communication_requirements"
    ]

    assert (
        "Provide the warning in text form."
        in requirements
    )

    assert (
        "Do not rely on sirens or audio alerts alone."
        in requirements
    )

    assert (
        "Prefer SMS or visible digital notifications."
        in requirements
    )


# ============================================================
# 5. COGNITIVE
# ============================================================


def test_cognitive_requirements():
    decision = make_decision()

    profile = make_profile("cognitive")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    requirements = result[
        "communication_requirements"
    ]

    assert (
        "Use short and simple sentences."
        in requirements
    )

    assert (
        "Present actions step by step."
        in requirements
    )

    assert (
        "Avoid technical jargon."
        in requirements
    )

    assert (
        "Put the most important action first."
        in requirements
    )


# ============================================================
# 6. MULTIPLE NEEDS
# ============================================================


def test_multiple_accessibility_needs():
    decision = make_decision(
        hazard="flood",
    )

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    )

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert result["accessibility_needs"] == [
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    ]

    requirements = result[
        "communication_requirements"
    ]

    assert (
        "Use screen-reader-friendly text."
        in requirements
    )

    assert (
        "Provide the warning in text form."
        in requirements
    )

    assert (
        "Use short and simple sentences."
        in requirements
    )

    assert (
        result["assistance_request_recommended"]
        is True
    )


# ============================================================
# 7. DUPLICATES
# ============================================================


def test_duplicate_needs_are_removed():
    decision = make_decision()

    profile = make_profile(
        "visual",
        "visual",
        "hearing",
        "hearing",
    )

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert result["accessibility_needs"] == [
        "visual",
        "hearing",
    ]


# ============================================================
# 8. HUMAN REVIEW
# ============================================================


def test_human_review_requirements():
    decision = make_decision(
        decision_status="human_review_required",
    )

    profile = make_profile()

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert (
        result["human_review_required"]
        is True
    )

    assert (
        "Make clear that trained human assistance is required."
        in result["communication_requirements"]
    )

    assert (
        "Do not provide autonomous rescue instructions."
        in result["communication_requirements"]
    )

    assert (
        result["assistance_request_recommended"]
        is True
    )


# ============================================================
# 9. MOBILITY + HUMAN REVIEW
# ============================================================


def test_mobility_with_human_review():
    decision = make_decision(
        hazard="flood",
        decision_status="human_review_required",
    )

    profile = make_profile("mobility")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    requirements = result[
        "communication_requirements"
    ]

    assert (
        "accessible movement and assistance during flood conditions."
        in requirements[0]
    )

    assert (
        "Make clear that trained human assistance is required."
        in requirements
    )

    assert (
        "Do not provide autonomous rescue instructions."
        in requirements
    )

    assert (
        result["assistance_request_recommended"]
        is True
    )


# ============================================================
# 10. RISK IMMUTABILITY
# ============================================================


def test_accessibility_intelligence_does_not_modify_risk():
    decision = make_decision(
        risk_score=82,
        risk_level="high",
        confidence=0.91,
        decision_status="action_adjusted",
        notification_required=True,
    )

    original = {
        "risk_score": decision.risk_score,
        "risk_level": decision.risk_level,
        "confidence": decision.confidence,
        "decision_status": decision.decision_status,
        "notification_required": (
            decision.notification_required
        ),
    }

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    )

    analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert decision.risk_score == original["risk_score"]
    assert decision.risk_level == original["risk_level"]
    assert decision.confidence == original["confidence"]

    assert (
        decision.decision_status
        == original["decision_status"]
    )

    assert (
        decision.notification_required
        == original["notification_required"]
    )


# ============================================================
# 11. READ-ONLY DECISION CONTEXT
# ============================================================


def test_decision_context_is_preserved():
    decision = make_decision(
        risk_score=91,
        risk_level="critical",
        confidence=0.96,
        decision_status="alert_required",
        notification_required=True,
    )

    profile = make_profile("visual")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    context = result["decision_context"]

    assert context["risk_score"] == 91
    assert context["risk_level"] == "critical"
    assert context["confidence"] == 0.96
    assert context["decision_status"] == "alert_required"
    assert context["notification_required"] is True


# ============================================================
# 12. SOURCE
# ============================================================


def test_accessibility_intelligence_source():
    decision = make_decision()
    profile = make_profile("visual")

    result = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    assert (
        result["source"]
        == "MONJED_ACCESSIBILITY_INTELLIGENCE"
    )


# ============================================================
# 13. SUMMARY
# ============================================================


def test_accessibility_summary():
    decision = make_decision(
        hazard="earthquake",
        risk_score=75,
        risk_level="high",
        confidence=0.88,
        decision_status="human_review_required",
        notification_required=True,
    )

    profile = make_profile(
        "mobility",
        "visual",
    )

    intelligence = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    summary = get_accessibility_summary(
        intelligence
    )

    assert summary["hazard"] == "earthquake"
    assert summary["zone_id"] == "zone_test"

    assert summary["accessibility_needs"] == [
        "mobility",
        "visual",
    ]

    assert (
        summary["assistance_request_recommended"]
        is True
    )

    assert (
        summary["human_review_required"]
        is True
    )

    assert (
        len(summary["communication_requirements"])
        >= 5
    )