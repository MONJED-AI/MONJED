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
# HELPERS
# ============================================================


def make_decision(
    *,
    hazard: str = "flood",
    zone_id: str = "zone_pipeline_test",
    risk_score: float = 78,
    risk_level: str = "high",
    confidence: float = 0.91,
    evidence_used: int = 4,
    decision_status: str = "alert_required",
    notification_required: bool = True,
    current_action: str = "Evacuate using the approved route.",
    backup_action: str = "Shelter in the designated safe area.",
):
    return FinalDecision(
        hazard=hazard,
        zone_id=zone_id,
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        evidence_used=evidence_used,
        decision_status=decision_status,
        notification_required=notification_required,
        current_action=current_action,
        backup_action=backup_action,
        reasons=[
            "Scientific risk assessment completed.",
            "Operational decision generated.",
        ],
        evaluated_at=datetime.now(timezone.utc),
    )


def make_profile(*needs: str):
    return AccessibilityProfile(
        accessibility_needs=list(needs),
    )


# ============================================================
# 1. PRODUCTION-SHAPED FLOOD FLOW
# ============================================================


def test_production_accessibility_flood_flow():
    """
    Simulate the Accessibility portion of the production
    pipeline for a flood decision.

    Expected flow:

        FinalDecision
              ↓
        AccessibilityProfile
              ↓
        Accessibility Adapter
              ↓
        AccessibleActionPlan
    """

    decision = make_decision(
        hazard="flood",
        risk_score=78,
        risk_level="high",
        confidence=0.91,
        decision_status="alert_required",
        notification_required=True,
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
    # Output contract
    # --------------------------------------------------------

    assert result.hazard == "flood"
    assert result.zone_id == "zone_pipeline_test"

    assert result.accessibility_needs == [
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    ]

    # --------------------------------------------------------
    # Action adaptation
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
        "Use short and simple sentences."
        in requirements
    )

    assert (
        "Present actions step by step."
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
# 2. PRODUCTION-SHAPED EARTHQUAKE FLOW
# ============================================================


def test_production_accessibility_earthquake_flow():
    """
    Simulate the Accessibility portion of the production
    pipeline for an earthquake decision.
    """

    decision = make_decision(
        hazard="earthquake",
        risk_score=84,
        risk_level="high",
        confidence=0.94,
        decision_status="alert_required",
        notification_required=True,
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
# 3. PRODUCTION HUMAN-REVIEW FLOW
# ============================================================


def test_production_human_review_accessibility_flow():
    """
    Human review must remain the highest safety priority.

    Accessibility must not turn a human-review decision
    into autonomous movement or rescue guidance.
    """

    decision = make_decision(
        hazard="flood",
        risk_score=97,
        risk_level="critical",
        confidence=0.98,
        decision_status="human_review_required",
        notification_required=True,
    )

    profile = make_profile(
        "mobility",
        "visual",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    # --------------------------------------------------------
    # Human assistance
    # --------------------------------------------------------

    assert (
        result.assistance_request_recommended
        is True
    )

    assert (
        "mobility-accessible trained support is required."
        in result.adapted_current_action
    )

    assert (
        "Do not attempt to move through damaged, flooded, "
        "or otherwise unsafe areas without trained assistance."
        in result.adapted_backup_action
    )

    # --------------------------------------------------------
    # Autonomous rescue must not appear
    # --------------------------------------------------------

    assert (
        "Do not move through floodwater."
        not in result.adapted_current_action
    )

    assert (
        "Make clear that trained human assistance is required."
        in result.communication_requirements
    )

    assert (
        "Do not provide autonomous rescue instructions."
        in result.communication_requirements
    )


# ============================================================
# 4. SCIENTIFIC RISK IMMUTABILITY
# ============================================================


def test_production_accessibility_preserves_risk():
    """
    Accessibility must never modify scientific risk values.
    """

    decision = make_decision(
        hazard="flood",
        risk_score=89,
        risk_level="high",
        confidence=0.93,
        decision_status="alert_required",
        notification_required=True,
    )

    original_risk_score = decision.risk_score
    original_risk_level = decision.risk_level
    original_confidence = decision.confidence

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
    )

    adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert (
        decision.risk_score
        == original_risk_score
    )

    assert (
        decision.risk_level
        == original_risk_level
    )

    assert (
        decision.confidence
        == original_confidence
    )


# ============================================================
# 5. OPERATIONAL DECISION IMMUTABILITY
# ============================================================


def test_production_accessibility_preserves_decision():
    """
    Accessibility must not override the Decision Engine.
    """

    decision = make_decision(
        hazard="earthquake",
        risk_score=92,
        risk_level="critical",
        confidence=0.96,
        evidence_used=7,
        decision_status="human_review_required",
        notification_required=True,
    )

    original_status = decision.decision_status
    original_notification = (
        decision.notification_required
    )
    original_evidence_used = decision.evidence_used
    original_reasons = list(decision.reasons)

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert (
        decision.decision_status
        == original_status
    )

    assert (
        decision.notification_required
        == original_notification
    )

    assert (
        decision.evidence_used
        == original_evidence_used
    )

    assert decision.reasons == original_reasons

    assert result.hazard == decision.hazard
    assert result.zone_id == decision.zone_id


# ============================================================
# 6. ORIGINAL ACTIONS ARE PRESERVED
# ============================================================


def test_production_accessibility_preserves_original_actions():
    """
    Backend-approved actions must remain available as the
    original actions inside AccessibleActionPlan.
    """

    decision = make_decision(
        hazard="flood",
        current_action=(
            "Evacuate through the approved emergency route."
        ),
        backup_action=(
            "Remain in the designated safe shelter."
        ),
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
        == "Evacuate through the approved emergency route."
    )

    assert (
        result.original_backup_action
        == "Remain in the designated safe shelter."
    )

    assert (
        result.adapted_current_action
        != result.original_current_action
    )

    assert (
        result.adapted_backup_action
        != result.original_backup_action
    )


# ============================================================
# 7. NO NEEDS = NO ADAPTATION
# ============================================================


def test_production_accessibility_without_profile_needs():
    """
    If the user has no accessibility needs, the backend
    decision must pass through unchanged.
    """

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
# 8. COMMUNICATION REQUIREMENTS ARE DEDUPLICATED
# ============================================================


def test_production_accessibility_requirements_are_unique():
    """
    The final production accessibility plan must not contain
    duplicate communication requirements.
    """

    decision = make_decision(
        decision_status="human_review_required",
    )

    profile = make_profile(
        "mobility",
        "visual",
        "hearing",
        "cognitive",
        "visual",
        "hearing",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    requirements = result.communication_requirements

    assert len(requirements) == len(
        set(requirements)
    )


# ============================================================
# 9. FINAL ACCESSIBLE PLAN IDENTITY
# ============================================================


def test_production_accessibility_plan_identity():
    """
    The AccessibleActionPlan must retain the identity of the
    backend decision.
    """

    decision = make_decision(
        hazard="earthquake",
        zone_id="zone_earthquake_01",
    )

    profile = make_profile(
        "visual",
    )

    result = adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )

    assert result.hazard == "earthquake"

    assert (
        result.zone_id
        == "zone_earthquake_01"
    )

    assert (
        result.original_current_action
        == decision.current_action
    )

    assert (
        result.original_backup_action
        == decision.backup_action
    )