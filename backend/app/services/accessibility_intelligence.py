from __future__ import annotations

from typing import Any

from app.schemas.accessibility import (
    AccessibilityProfile,
)
from app.schemas.decision import FinalDecision


# ============================================================
# ACCESSIBILITY INTELLIGENCE
# ============================================================
#
# Responsibility:
#   Determine accessibility requirements that should be applied
#   to an already-approved deterministic decision.
#
# IMPORTANT:
#   This layer does NOT:
#       - calculate risk
#       - modify risk_score
#       - modify risk_level
#       - modify confidence
#       - modify decision_status
#       - modify notification_required
#       - create rescue decisions
#       - override the Decision Engine
#
# It only produces structured accessibility requirements.
#
# The existing accessibility_adapter.py remains responsible
# for applying those requirements to the final action plan.
# ============================================================


ACCESSIBILITY_NEEDS = {
    "mobility",
    "visual",
    "hearing",
    "cognitive",
}


# ============================================================
# REQUIREMENT DEFINITIONS
# ============================================================


VISUAL_REQUIREMENTS = [
    "Use screen-reader-friendly text.",
    "Do not rely on colors, icons, or maps alone.",
    "Describe important directions and actions in text.",
]


HEARING_REQUIREMENTS = [
    "Provide the warning in text form.",
    "Do not rely on sirens or audio alerts alone.",
    "Prefer SMS or visible digital notifications.",
]


COGNITIVE_REQUIREMENTS = [
    "Use short and simple sentences.",
    "Present actions step by step.",
    "Avoid technical jargon.",
    "Put the most important action first.",
]


MOBILITY_REQUIREMENTS = [
    "Include clear information about accessible movement and assistance.",
]


HUMAN_REVIEW_REQUIREMENTS = [
    "Make clear that trained human assistance is required.",
    "Do not provide autonomous rescue instructions.",
]


# ============================================================
# HELPERS
# ============================================================


def _normalize_needs(
    profile: AccessibilityProfile,
) -> list[str]:
    """
    Normalize accessibility needs while preserving
    their original order.

    Duplicate needs are removed.
    """

    return list(
        dict.fromkeys(
            str(need)
            for need in profile.accessibility_needs
        )
    )


def _validate_needs(
    needs: list[str],
) -> None:
    """
    Ensure that all accessibility needs are supported.

    The Pydantic AccessibilityProfile already validates the
    normal application path. This additional guard keeps the
    intelligence layer safe when called with compatible objects
    or test doubles.
    """

    unsupported = [
        need
        for need in needs
        if need not in ACCESSIBILITY_NEEDS
    ]

    if unsupported:
        raise ValueError(
            "Unsupported accessibility needs: "
            + ", ".join(unsupported)
        )


def _get_hazard_specific_mobility_requirement(
    decision: FinalDecision,
) -> str:
    """
    Return the mobility communication requirement.

    The actual movement adaptation remains inside
    accessibility_adapter.py.

    This function therefore does NOT create movement
    instructions or override the backend action.
    """

    if decision.hazard == "flood":
        return (
            "Include clear information about accessible movement "
            "and assistance during flood conditions."
        )

    if decision.hazard == "earthquake":
        return (
            "Include clear information about accessible movement "
            "and assistance around potentially damaged areas."
        )

    if decision.hazard == "storm":
        return (
            "Include clear information about accessible shelter "
            "and assistance during severe storm conditions."
        )

    if decision.hazard == "heat":
        return (
            "Include clear information about accessible cooling "
            "spaces, hydration, and assistance during extreme heat."
        )

    if decision.hazard == "landslide":
        return (
            "Include clear information about accessible routes "
            "away from unstable slopes and assistance needs."
        )

    if decision.hazard == "coastal":
        return (
            "Include clear information about accessible movement "
            "inland or to higher ground during coastal hazards."
        )

    return (
        "Include clear information about accessible movement "
        "and assistance."
    )


# ============================================================
# INTELLIGENCE ANALYSIS
# ============================================================


def analyze_accessibility_requirements(
    decision: FinalDecision,
    profile: AccessibilityProfile,
) -> dict[str, Any]:
    """
    Analyze accessibility requirements for a deterministic
    MONJED decision.

    Returns structured intelligence that can be consumed by
    the accessibility adapter or by higher-level pipeline logic.

    The returned information is intentionally limited to
    accessibility and communication requirements.

    Scientific and operational decision values are preserved
    as read-only context.
    """

    needs = _normalize_needs(profile)

    _validate_needs(needs)

    requirements: list[str] = []

    # --------------------------------------------------------
    # MOBILITY
    # --------------------------------------------------------

    if "mobility" in needs:
        requirements.append(
            _get_hazard_specific_mobility_requirement(
                decision
            )
        )

    # --------------------------------------------------------
    # VISUAL
    # --------------------------------------------------------

    if "visual" in needs:
        requirements.extend(
            VISUAL_REQUIREMENTS
        )

    # --------------------------------------------------------
    # HEARING
    # --------------------------------------------------------

    if "hearing" in needs:
        requirements.extend(
            HEARING_REQUIREMENTS
        )

    # --------------------------------------------------------
    # COGNITIVE
    # --------------------------------------------------------

    if "cognitive" in needs:
        requirements.extend(
            COGNITIVE_REQUIREMENTS
        )

    # --------------------------------------------------------
    # HUMAN REVIEW
    # --------------------------------------------------------

    human_review_required = (
        decision.decision_status
        == "human_review_required"
    )

    if human_review_required:
        requirements.extend(
            HUMAN_REVIEW_REQUIREMENTS
        )

    # --------------------------------------------------------
    # REMOVE DUPLICATES
    # --------------------------------------------------------

    requirements = list(
        dict.fromkeys(requirements)
    )

    # --------------------------------------------------------
    # ASSISTANCE RECOMMENDATION
    # --------------------------------------------------------
    #
    # Mobility needs require assistance consideration.
    #
    # Human-review decisions already require trained human
    # assistance.
    # --------------------------------------------------------

    assistance_request_recommended = (
        "mobility" in needs
        or human_review_required
    )

    # --------------------------------------------------------
    # RETURN
    # --------------------------------------------------------

    return {
        "hazard": decision.hazard,
        "zone_id": decision.zone_id,

        "accessibility_needs": needs,

        "communication_requirements": requirements,

        "assistance_request_recommended": (
            assistance_request_recommended
        ),

        "human_review_required": (
            human_review_required
        ),

        # ----------------------------------------------------
        # READ-ONLY DECISION CONTEXT
        #
        # These values are returned so downstream layers can
        # verify that Accessibility Intelligence did not alter
        # the deterministic decision.
        # ----------------------------------------------------

        "decision_context": {
            "risk_score": decision.risk_score,
            "risk_level": decision.risk_level,
            "confidence": decision.confidence,
            "decision_status": decision.decision_status,
            "notification_required": (
                decision.notification_required
            ),
        },

        "source": "MONJED_ACCESSIBILITY_INTELLIGENCE",
    }


# ============================================================
# SUMMARY
# ============================================================


def get_accessibility_summary(
    intelligence: dict[str, Any],
) -> dict[str, Any]:
    """
    Return a compact summary suitable for pipeline consumers.
    """

    return {
        "hazard": intelligence.get("hazard"),
        "zone_id": intelligence.get("zone_id"),
        "accessibility_needs": intelligence.get(
            "accessibility_needs",
            [],
        ),
        "communication_requirements": intelligence.get(
            "communication_requirements",
            [],
        ),
        "assistance_request_recommended": intelligence.get(
            "assistance_request_recommended",
            False,
        ),
        "human_review_required": intelligence.get(
            "human_review_required",
            False,
        ),
    }