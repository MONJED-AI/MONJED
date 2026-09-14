from app.schemas.accessibility import (
    AccessibilityProfile,
    AccessibleActionPlan,
)

from app.schemas.decision import FinalDecision

from app.services.accessibility_intelligence import (
    analyze_accessibility_requirements,
)


# ============================================================
# HELPERS
# ============================================================

def _append_action(
    base_action: str,
    additional_instruction: str,
) -> str:
    """
    Safely append an accessibility instruction to an
    existing backend-approved action.
    """

    base_action = base_action.strip()
    additional_instruction = additional_instruction.strip()

    if not additional_instruction:
        return base_action

    if not base_action:
        return additional_instruction

    return (
        f"{base_action} "
        f"{additional_instruction}"
    )


# ============================================================
# ACCESSIBILITY ADAPTER
# ============================================================

def adapt_decision_for_accessibility(
    decision: FinalDecision,
    profile: AccessibilityProfile,
) -> AccessibleActionPlan:
    """
    Adapt MONJED's deterministic operational decision
    using Accessibility Intelligence.

    Pipeline:

        FinalDecision
              |
              v
        Accessibility Intelligence
              |
              v
        Safe Action Adaptation
              |
              v
        AccessibleActionPlan

    IMPORTANT:
    - This layer does NOT modify risk_score.
    - This layer does NOT modify risk_level.
    - This layer does NOT modify confidence.
    - This layer does NOT change decision_status.
    - It does NOT modify notification_required.
    - It does NOT override the Decision Engine.
    - It does NOT create independent rescue decisions.

    Accessibility Intelligence determines the requirements.

    This adapter applies those requirements to the
    already-approved backend actions.
    """

    # ========================================================
    # 1. ACCESSIBILITY INTELLIGENCE
    # ========================================================

    intelligence = analyze_accessibility_requirements(
        decision=decision,
        profile=profile,
    )

    needs = intelligence[
        "accessibility_needs"
    ]

    communication_requirements = list(
        intelligence[
            "communication_requirements"
        ]
    )

    assistance_required = bool(
        intelligence[
            "assistance_request_recommended"
        ]
    )

    human_review_required = bool(
        intelligence[
            "human_review_required"
        ]
    )

    # ========================================================
    # 2. START FROM BACKEND-APPROVED ACTIONS
    # ========================================================

    adapted_current_action = (
        decision.current_action
    )

    adapted_backup_action = (
        decision.backup_action
    )

    # ========================================================
    # 3. MOBILITY ACTION ADAPTATION
    # ========================================================

    if "mobility" in needs:

        # ----------------------------------------------------
        # HUMAN REVIEW SAFETY PRIORITY
        # ----------------------------------------------------

        if human_review_required:

            adapted_current_action = _append_action(
                decision.current_action,
                (
                    "When requesting assistance, state that "
                    "mobility-accessible trained support is required."
                ),
            )

            adapted_backup_action = _append_action(
                decision.backup_action,
                (
                    "Do not attempt to move through damaged, flooded, "
                    "or otherwise unsafe areas without trained assistance."
                ),
            )

        # ----------------------------------------------------
        # FLOOD
        # ----------------------------------------------------

        elif decision.hazard == "flood":

            adapted_current_action = _append_action(
                decision.current_action,
                (
                    "Use an accessible safe route if available. "
                    "Do not move through floodwater."
                ),
            )

            adapted_backup_action = _append_action(
                decision.backup_action,
                (
                    "If you cannot move safely, remain in the safest "
                    "accessible location available and request mobility "
                    "assistance."
                ),
            )

        # ----------------------------------------------------
        # EARTHQUAKE
        # ----------------------------------------------------

        elif decision.hazard == "earthquake":

            adapted_current_action = _append_action(
                decision.current_action,
                (
                    "Use an accessible route only if it is safe "
                    "and not damaged."
                ),
            )

            adapted_backup_action = _append_action(
                decision.backup_action,
                (
                    "If you cannot move safely, remain in the safest "
                    "accessible location available and request trained "
                    "assistance."
                ),
            )

    # ========================================================
    # 4. RETURN ACCESSIBLE ACTION PLAN
    # ========================================================

    return AccessibleActionPlan(
        hazard=decision.hazard,
        zone_id=decision.zone_id,

        accessibility_needs=needs,

        original_current_action=(
            decision.current_action
        ),

        original_backup_action=(
            decision.backup_action
        ),

        adapted_current_action=(
            adapted_current_action
        ),

        adapted_backup_action=(
            adapted_backup_action
        ),

        communication_requirements=(
            communication_requirements
        ),

        assistance_request_recommended=(
            assistance_required
        ),
    )