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


# ============================================================
# TEST HELPERS
# ============================================================


def make_decision(
    *,
    hazard: str = "flood",
    risk_score: float = 72,
    risk_level: str = "high",
    confidence: float = 0.88,
    decision_status: str = "action_adjusted",
    notification_required: bool = True,
    current_action: str = "Evacuate using the approved route.",
    backup_action: str = "Shelter in the designated safe area.",
):
    return FinalDecision(
        hazard=hazard,
        zone_id="zone_integration_test",
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        evidence_used=3,
        decision_status=decision_status,
        notification_required=notification_required,
        current_action=current_action,
        backup_action=backup_action,
        reasons=[
            "Scientific risk assessment completed.",
            "Operational decision approved.",
        ],
        evaluated_at=datetime.now(timezone.utc),
    )


def make_profile(*needs: str):
    return AccessibilityProfile(
        accessibility_needs=list(needs),
    )


# ============================================================
# 1. FULL FLOOD + MULTI-ACCESSIBILITY FLOW
# ============================================================


def test_full_flood_accessibility_flow():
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

    # --------------------------------------------------------
    # Accessibility needs
    # --------------------------------------------------------

    assert result.accessibility_needs == [
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    ]

    # --------------------------------------------------------
    # Mobility adaptation
    # --------------------------------------------------------

    assert (
        "Use an accessible safe route if available."
        in result.adapted_current_action
    )

    assert (
        "Do not move through floodwater."
        in result.adapted_current_action
    )

    assert (
        "request mobility assistance."
        in result.adapted_backup_action
    )

    # --------------------------------------------------------
    # Communication
    # --------------------------------------------------------

    requirements = result.communication_requirements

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

    # --------------------------------------------------------
    # Assistance
    # --------------------------------------------------------

    assert (
        result.assistance_request_recommended
        is True
    )


# ============================================================
# 2. FULL EARTHQUAKE + MOBILITY FLOW
# ============================================================


def test_full_earthquake_mobility_flow():
    decision = make_decision(
        hazard="earthquake",
        risk_score=81,
        risk_level="high",
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.hazard == "earthquake"

    assert result.accessibility_needs == [
        "mobility"
    ]

    assert (
        "Use an accessible route only if it is safe "
        "and not damaged."
        in result.adapted_current_action
    )

    assert (
        "request trained assistance."
        in result.adapted_backup_action
    )

    assert (
        result.assistance_request_recommended
        is True
    )


# ============================================================
# 3. HUMAN REVIEW END-TO-END SAFETY
# ============================================================


def test_human_review_with_mobility():
    decision = make_decision(
        hazard="flood",
        risk_score=95,
        risk_level="critical",
        confidence=0.97,
        decision_status="human_review_required",
        notification_required=True,
    )

    profile = make_profile("mobility")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    # --------------------------------------------------------
    # Human review must dominate normal movement adaptation
    # --------------------------------------------------------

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

    # --------------------------------------------------------
    # Communication safety
    # --------------------------------------------------------

    assert (
        "Make clear that trained human assistance is required."
        in result.communication_requirements
    )

    assert (
        "Do not provide autonomous rescue instructions."
        in result.communication_requirements
    )

    assert (
        result.assistance_request_recommended
        is True
    )


# ============================================================
# 4. DECISION IMMUTABILITY
# ============================================================


def test_accessibility_pipeline_preserves_decision():
    decision = make_decision(
        hazard="flood",
        risk_score=87,
        risk_level="high",
        confidence=0.93,
        decision_status="alert_required",
        notification_required=True,
    )

    original = {
        "hazard": decision.hazard,
        "zone_id": decision.zone_id,
        "risk_score": decision.risk_score,
        "risk_level": decision.risk_level,
        "confidence": decision.confidence,
        "evidence_used": decision.evidence_used,
        "decision_status": decision.decision_status,
        "notification_required": (
            decision.notification_required
        ),
        "current_action": decision.current_action,
        "backup_action": decision.backup_action,
        "reasons": list(decision.reasons),
    }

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

    # --------------------------------------------------------
    # Scientific risk must remain identical
    # --------------------------------------------------------

    assert decision.risk_score == original["risk_score"]
    assert decision.risk_level == original["risk_level"]
    assert decision.confidence == original["confidence"]

    # --------------------------------------------------------
    # Operational decision must remain identical
    # --------------------------------------------------------

    assert (
        decision.decision_status
        == original["decision_status"]
    )

    assert (
        decision.notification_required
        == original["notification_required"]
    )

    assert (
        decision.evidence_used
        == original["evidence_used"]
    )

    assert decision.reasons == original["reasons"]

    # --------------------------------------------------------
    # Identity fields remain identical
    # --------------------------------------------------------

    assert decision.hazard == original["hazard"]
    assert decision.zone_id == original["zone_id"]

    # --------------------------------------------------------
    # Original actions remain untouched
    # --------------------------------------------------------

    assert (
        result.original_current_action
        == original["current_action"]
    )

    assert (
        result.original_backup_action
        == original["backup_action"]
    )


# ============================================================
# 5. NO ACCESSIBILITY NEEDS
# ============================================================


def test_pipeline_without_accessibility_needs():
    decision = make_decision()

    profile = make_profile()

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.accessibility_needs == []

    assert (
        result.adapted_current_action
        == decision.current_action
    )

    assert (
        result.adapted_backup_action
        == decision.backup_action
    )

    assert result.communication_requirements == []

    assert (
        result.assistance_request_recommended
        is False
    )


# ============================================================
# 6. VISUAL + HEARING COMMUNICATION FLOW
# ============================================================


def test_visual_and_hearing_requirements():
    decision = make_decision()

    profile = make_profile(
        "visual",
        "hearing",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    requirements = result.communication_requirements

    assert (
        "Use screen-reader-friendly text."
        in requirements
    )

    assert (
        "Do not rely on colors, icons, or maps alone."
        in requirements
    )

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
# 7. COGNITIVE SAFETY FLOW
# ============================================================


def test_cognitive_accessibility_flow():
    decision = make_decision(
        current_action="Evacuate immediately.",
        backup_action="Move to the designated safe area.",
    )

    profile = make_profile("cognitive")

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    requirements = result.communication_requirements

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

    assert (
        result.adapted_current_action
        == decision.current_action
    )

    assert (
        result.adapted_backup_action
        == decision.backup_action
    )