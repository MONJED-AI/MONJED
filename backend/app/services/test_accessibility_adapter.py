from datetime import datetime, timezone

from app.schemas.accessibility import (
    AccessibilityProfile,
)
from app.schemas.decision import (
    FinalDecision,
)
from app.services.accessibility_adapter import (
    adapt_decision_for_accessibility,
)


def make_decision(
    *,
    hazard: str = "flood",
    risk_score: float = 35,
    risk_level: str = "moderate",
    confidence: float = 0.7,
    decision_status: str = "no_adjustment",
    notification_required: bool = False,
    current_action: str = "Move to a safe location.",
    backup_action: str = "Stay in the safest available location.",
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
        current_action=current_action,
        backup_action=backup_action,
        reasons=["Test decision."],
        evaluated_at=datetime.now(timezone.utc),
    )


def make_profile(*needs: str):
    return AccessibilityProfile(
        accessibility_needs=list(needs),
    )


def test_no_accessibility_needs_preserves_actions():
    decision = make_decision()

    profile = make_profile()

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.hazard == decision.hazard
    assert result.zone_id == decision.zone_id

    assert result.accessibility_needs == []

    assert (
        result.original_current_action
        == decision.current_action
    )

    assert (
        result.original_backup_action
        == decision.backup_action
    )

    assert (
        result.adapted_current_action
        == decision.current_action
    )

    assert (
        result.adapted_backup_action
        == decision.backup_action
    )

    assert result.communication_requirements == []

    assert result.assistance_request_recommended is False


def test_mobility_flood_adaptation():
    decision = make_decision(
        hazard="flood",
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == ["mobility"]

    assert (
        result.original_current_action
        == decision.current_action
    )

    assert (
        result.original_backup_action
        == decision.backup_action
    )

    assert (
        "accessible safe route"
        in result.adapted_current_action
    )

    assert (
        "Do not move through floodwater."
        in result.adapted_current_action
    )

    assert (
        "mobility assistance"
        in result.adapted_backup_action
    )

    assert (
        result.assistance_request_recommended
        is True
    )


def test_mobility_earthquake_adaptation():
    decision = make_decision(
        hazard="earthquake",
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == ["mobility"]

    assert (
        "accessible route"
        in result.adapted_current_action
    )

    assert (
        "not damaged"
        in result.adapted_current_action
    )

    assert (
        "trained assistance"
        in result.adapted_backup_action
    )

    assert (
        result.assistance_request_recommended
        is True
    )


def test_visual_accessibility_requirements():
    decision = make_decision()

    profile = make_profile("visual")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == ["visual"]

    assert (
        "Use screen-reader-friendly text."
        in result.communication_requirements
    )

    assert (
        "Do not rely on colors, icons, or maps alone."
        in result.communication_requirements
    )

    assert (
        "Describe important directions and actions in text."
        in result.communication_requirements
    )


def test_hearing_accessibility_requirements():
    decision = make_decision()

    profile = make_profile("hearing")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == ["hearing"]

    assert (
        "Provide the warning in text form."
        in result.communication_requirements
    )

    assert (
        "Do not rely on sirens or audio alerts alone."
        in result.communication_requirements
    )

    assert (
        "Prefer SMS or visible digital notifications."
        in result.communication_requirements
    )


def test_cognitive_accessibility_requirements():
    decision = make_decision()

    profile = make_profile("cognitive")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == ["cognitive"]

    assert (
        "Use short and simple sentences."
        in result.communication_requirements
    )

    assert (
        "Present actions step by step."
        in result.communication_requirements
    )

    assert (
        "Avoid technical jargon."
        in result.communication_requirements
    )

    assert (
        "Put the most important action first."
        in result.communication_requirements
    )


def test_multiple_accessibility_needs_are_combined():
    decision = make_decision(
        hazard="flood",
    )

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == [
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    ]

    assert result.assistance_request_recommended is True

    assert len(
        result.communication_requirements
    ) == 11


def test_duplicate_accessibility_needs_are_removed():
    decision = make_decision()

    profile = make_profile(
        "visual",
        "visual",
        "hearing",
        "hearing",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == [
        "visual",
        "hearing",
    ]


def test_human_review_has_safety_priority_for_mobility():
    decision = make_decision(
        hazard="flood",
        decision_status="human_review_required",
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.assistance_request_recommended is True

    assert (
        "mobility-accessible trained support is required."
        in result.adapted_current_action
    )

    assert (
        "Do not attempt to move through damaged, flooded, "
        "or otherwise unsafe areas without trained assistance."
        in result.adapted_backup_action
    )

    assert (
        "Do not move through floodwater."
        not in result.adapted_current_action
    )


def test_human_review_adds_safe_communication_requirements():
    decision = make_decision(
        decision_status="human_review_required",
    )

    profile = make_profile("visual")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert (
        "Make clear that trained human assistance is required."
        in result.communication_requirements
    )

    assert (
        "Do not provide autonomous rescue instructions."
        in result.communication_requirements
    )


def test_accessibility_does_not_modify_scientific_risk():
    decision = make_decision(
        risk_score=82,
        risk_level="high",
        confidence=0.91,
        decision_status="action_adjusted",
        notification_required=True,
    )

    original_risk_score = decision.risk_score
    original_risk_level = decision.risk_level
    original_confidence = decision.confidence
    original_status = decision.decision_status
    original_notification = decision.notification_required

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert decision.risk_score == original_risk_score
    assert decision.risk_level == original_risk_level
    assert decision.confidence == original_confidence
    assert decision.decision_status == original_status
    assert (
        decision.notification_required
        == original_notification
    )

    assert result.hazard == decision.hazard
    assert result.zone_id == decision.zone_id


def test_accessibility_does_not_override_decision_status():
    decision = make_decision(
        risk_score=90,
        risk_level="critical",
        confidence=0.95,
        decision_status="human_review_required",
        notification_required=True,
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert decision.decision_status == "human_review_required"
    assert decision.notification_required is True

    assert result.assistance_request_recommended is True


def test_accessibility_preserves_original_backend_actions():
    decision = make_decision(
        current_action="Evacuate using the approved route.",
        backup_action="Shelter in the designated safe area.",
    )

    profile = make_profile(
        "mobility",
        "visual",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert (
        result.original_current_action
        == "Evacuate using the approved route."
    )

    assert (
        result.original_backup_action
        == "Shelter in the designated safe area."
    )

    assert (
        result.adapted_current_action
        != result.original_current_action
    )

    assert (
        result.adapted_backup_action
        != result.original_backup_action
    )