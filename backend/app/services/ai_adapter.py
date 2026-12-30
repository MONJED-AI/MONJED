"""
MONJED AI - AI Adapter

Converts deterministic MONJED backend assessment
into a safe AI communication payload.

Architecture:

    Risk Engine
          ↓
    Decision Engine
          ↓
    Accessibility Layer
          ↓
    AI Adapter
          ↓
    OpenAI Alert Layer

IMPORTANT:
    - AI does NOT calculate risk.
    - AI does NOT make decisions.
    - AI does NOT modify scientific risk.
    - AI receives backend-approved actions only.
    - Backend remains the source of truth.

Production safety:
    - Backend-controlled values must exist before they are sent to AI.
    - No backend-controlled defaults are invented.
    - Unsupported values are rejected instead of silently changed.
"""


from copy import deepcopy

from AI.ai_alert.constants import (
    SUPPORTED_ACCESSIBILITY_NEEDS as _CANONICAL_ACCESSIBILITY_NEEDS,
    SUPPORTED_DECISION_STATUSES as _CANONICAL_DECISION_STATUSES,
    SUPPORTED_HAZARDS as _CANONICAL_HAZARDS,
    SUPPORTED_LANGUAGES as _CANONICAL_LANGUAGES,
    SUPPORTED_RISK_LEVELS as _CANONICAL_RISK_LEVELS,
)


# ============================================================
# CONSTANTS
# ============================================================

SUPPORTED_LANGUAGES = set(_CANONICAL_LANGUAGES)


SUPPORTED_HAZARDS = set(_CANONICAL_HAZARDS)


VALID_RISK_LEVELS = set(_CANONICAL_RISK_LEVELS)


VALID_ACCESSIBILITY_NEEDS = set(_CANONICAL_ACCESSIBILITY_NEEDS)


VALID_DECISION_STATUSES = set(_CANONICAL_DECISION_STATUSES)


# ============================================================
# VALIDATION HELPERS
# ============================================================

def _validate_language(language) -> str:
    """
    Validate the requested communication language.

    The backend owns the requested language.

    Unsupported or missing values are rejected instead of
    silently falling back to another language.
    """

    if not isinstance(language, str):
        raise TypeError(
            "language must be a string."
        )

    normalized = language.strip().lower()

    if normalized not in SUPPORTED_LANGUAGES:
        raise ValueError(
            f"Unsupported language: {language}"
        )

    return normalized


def _validate_accessibility_needs(
    accessibility_needs,
) -> list:
    """
    Validate supported accessibility needs.

    Returns:
        Deduplicated normalized accessibility needs.
    """

    if accessibility_needs is None:
        return []

    if not isinstance(
        accessibility_needs,
        list,
    ):
        raise TypeError(
            "accessibility_needs must be a list."
        )

    normalized = []

    for need in accessibility_needs:

        if not isinstance(
            need,
            str,
        ):
            raise TypeError(
                "Each accessibility need must be a string."
            )

        value = need.strip().lower()

        if value not in VALID_ACCESSIBILITY_NEEDS:
            raise ValueError(
                f"Unsupported accessibility need: {need}"
            )

        if value not in normalized:
            normalized.append(value)

    return normalized


def _validate_risk(
    risk,
) -> tuple[str, str]:
    """
    Validate backend scientific risk fields.

    This function validates backend values only.
    It does not calculate, reinterpret, or modify risk.

    Returns:
        (hazard_type, risk_level)
    """

    if risk is None:
        raise ValueError(
            "Backend risk cannot be None."
        )

    hazard_type = getattr(
        risk,
        "hazard",
        None,
    )

    if not isinstance(
        hazard_type,
        str,
    ):
        raise TypeError(
            "Backend hazard must be a string."
        )

    hazard_type = hazard_type.strip().lower()

    if hazard_type not in SUPPORTED_HAZARDS:
        raise ValueError(
            f"Unsupported backend hazard: {hazard_type}"
        )

    risk_level = getattr(
        risk,
        "risk_level",
        None,
    )

    if not isinstance(
        risk_level,
        str,
    ):
        raise TypeError(
            "Backend risk_level must be a string."
        )

    risk_level = risk_level.strip().lower()

    if risk_level not in VALID_RISK_LEVELS:
        raise ValueError(
            f"Invalid backend risk level: {risk_level}"
        )

    score = getattr(
        risk,
        "risk_score",
        None,
    )

    if (
        isinstance(score, bool)
        or not isinstance(
            score,
            (int, float),
        )
    ):
        raise TypeError(
            "Backend risk_score must be numeric."
        )

    if not 0 <= score <= 100:
        raise ValueError(
            "Backend risk_score must be between 0 and 100."
        )

    return (
        hazard_type,
        risk_level,
    )


def _get_confidence(
    risk,
):
    """
    Read and validate backend confidence.

    Confidence remains backend-owned.

    None is allowed because the backend may intentionally
    provide no confidence value.
    """

    confidence = getattr(
        risk,
        "confidence",
        None,
    )

    if confidence is None:
        return None

    if (
        isinstance(confidence, bool)
        or not isinstance(
            confidence,
            (int, float),
        )
    ):
        raise TypeError(
            "Backend confidence must be numeric."
        )

    if not 0 <= confidence <= 1:
        raise ValueError(
            "Backend confidence must be between 0 and 1."
        )

    return float(
        confidence
    )


def _require_text(
    value,
    field_name: str,
) -> str:
    """
    Require a non-empty backend-controlled textual value.

    Missing backend-controlled values must not be invented.
    """

    if not isinstance(
        value,
        str,
    ):
        raise TypeError(
            f"{field_name} must be a string."
        )

    value = value.strip()

    if not value:
        raise ValueError(
            f"{field_name} must not be empty."
        )

    return value


def _validate_decision(
    decision,
) -> dict:
    """
    Validate the deterministic backend decision.

    No defaults are created because these values are owned
    by the backend decision engine.
    """

    if decision is None:
        raise ValueError(
            "Backend decision cannot be None."
        )

    decision_status = getattr(
        decision,
        "decision_status",
        None,
    )

    decision_status = _require_text(
        decision_status,
        "decision_status",
    )

    decision_status = decision_status.lower()

    if decision_status not in VALID_DECISION_STATUSES:
        raise ValueError(
            f"Unsupported decision_status: {decision_status}"
        )

    current_action = _require_text(
        getattr(
            decision,
            "current_action",
            None,
        ),
        "current_action",
    )

    backup_action = _require_text(
        getattr(
            decision,
            "backup_action",
            None,
        ),
        "backup_action",
    )

    notification_required = getattr(
        decision,
        "notification_required",
        None,
    )

    if not isinstance(
        notification_required,
        bool,
    ):
        raise TypeError(
            "notification_required must be a boolean."
        )

    evidence_used = getattr(
        decision,
        "evidence_used",
        0,
    )

    if (
        isinstance(
            evidence_used,
            bool,
        )
        or not isinstance(
            evidence_used,
            int,
        )
    ):
        raise TypeError(
            "evidence_used must be an integer."
        )

    if evidence_used < 0:
        raise ValueError(
            "evidence_used cannot be negative."
        )

    return {
        "decision_status": decision_status,
        "notification_required": notification_required,
        "current_action": current_action,
        "backup_action": backup_action,
        "evidence_used": evidence_used,
    }


def _validate_accessibility_instructions(
    instructions,
) -> list:
    """
    Validate backend accessibility communication requirements.
    """

    if instructions is None:
        return []

    if not isinstance(
        instructions,
        list,
    ):
        raise TypeError(
            "accessibility communication requirements "
            "must be a list."
        )

    validated = []

    for instruction in instructions:

        if not isinstance(
            instruction,
            str,
        ):
            raise TypeError(
                "Accessibility instructions must contain "
                "only strings."
            )

        instruction = instruction.strip()

        if not instruction:
            raise ValueError(
                "Accessibility instructions must not contain "
                "empty strings."
            )

        validated.append(
            instruction
        )

    return deepcopy(
        validated
    )


def _validate_country(
    assessment,
    risk,
) -> str:
    """
    Read country from the backend.

    Country is backend-controlled and must never be invented
    by the AI adapter.
    """

    country = getattr(
        assessment,
        "country",
        None,
    )

    if country is None:
        country = getattr(
            risk,
            "country",
            None,
        )

    return _require_text(
        country,
        "country",
    )


def _validate_zone(
    risk,
) -> str:
    """
    Read zone_id from the backend.

    zone_id is backend-controlled and must never receive
    an artificial fallback.
    """

    zone_id = getattr(
        risk,
        "zone_id",
        None,
    )

    return _require_text(
        zone_id,
        "zone_id",
    )


# ============================================================
# BUILD AI PAYLOAD
# ============================================================

def build_ai_payload(
    assessment,
    accessibility=None,
    language="en",
) -> dict:
    """
    Convert MONJED backend assessment into a controlled
    AI communication payload.

    OpenAI receives backend-approved values only.

    Scientific risk and operational decisions remain
    completely backend-owned.
    """

    # --------------------------------------------------------
    # 1. Validate assessment structure
    # --------------------------------------------------------

    if assessment is None:
        raise ValueError(
            "assessment cannot be None."
        )

    if not hasattr(
        assessment,
        "risk",
    ):
        raise TypeError(
            "Invalid MONJED assessment object: "
            "risk is missing."
        )

    if not hasattr(
        assessment,
        "decision",
    ):
        raise TypeError(
            "Invalid MONJED assessment object: "
            "decision is missing."
        )

    risk = assessment.risk
    decision = assessment.decision

    # --------------------------------------------------------
    # 2. Validate backend scientific risk
    # --------------------------------------------------------

    (
        hazard_type,
        risk_level,
    ) = _validate_risk(
        risk
    )

    risk_confidence = _get_confidence(
        risk
    )

    # --------------------------------------------------------
    # 3. Validate communication language
    # --------------------------------------------------------

    language = _validate_language(
        language
    )

    # --------------------------------------------------------
    # 4. Validate deterministic backend decision
    # --------------------------------------------------------

    validated_decision = _validate_decision(
        decision
    )

    # --------------------------------------------------------
    # 5. Validate backend country and zone
    # --------------------------------------------------------

    country = _validate_country(
        assessment,
        risk,
    )

    zone_id = _validate_zone(
        risk
    )

    # --------------------------------------------------------
    # 6. Accessibility layer
    # --------------------------------------------------------

    accessibility_needs = []
    accessibility_instructions = []

    if accessibility is not None:

        accessibility_needs = (
            _validate_accessibility_needs(
                getattr(
                    accessibility,
                    "accessibility_needs",
                    [],
                )
            )
        )

        accessibility_instructions = (
            _validate_accessibility_instructions(
                getattr(
                    accessibility,
                    "communication_requirements",
                    [],
                )
            )
        )

    # --------------------------------------------------------
    # 7. Situation Intelligence
    # --------------------------------------------------------

    situation_intelligence = deepcopy(
        getattr(
            assessment,
            "situation_intelligence",
            None,
        )
    )

    # --------------------------------------------------------
    # 8. Final controlled AI payload
    # --------------------------------------------------------

    return {

        "source":
            "MONJED_BACKEND",

        "ai_role":
            "communication_only",

        "generated_by":
            "MONJED_DECISION_ENGINE",

        "zone_id":
            zone_id,

        "country":
            country,

        "language":
            language,

        # ====================================================
        # SCIENTIFIC RISK — BACKEND OWNED
        # ====================================================

        "hazards": [
            {
                "hazard":
                    hazard_type,

                "risk_score":
                    risk.risk_score,

                "risk_level":
                    risk_level,

                "confidence":
                    risk_confidence,

                "reasons":
                    deepcopy(
                        getattr(
                            risk,
                            "reasons",
                            [],
                        )
                    ),
            }
        ],

        # ====================================================
        # COMMUNITY OPERATIONAL EVIDENCE
        # ====================================================

        "community_evidence": {
            "matching_reports":
                validated_decision[
                    "evidence_used"
                ],
        },

        # ====================================================
        # DETERMINISTIC BACKEND DECISION
        # ====================================================

        "decision": {

            "decision_status":
                validated_decision[
                    "decision_status"
                ],

            "notification_required":
                validated_decision[
                    "notification_required"
                ],

            "current_action":
                validated_decision[
                    "current_action"
                ],

            "backup_action":
                validated_decision[
                    "backup_action"
                ],

            "accessibility_instructions":
                deepcopy(
                    accessibility_instructions
                ),
        },

        # ====================================================
        # TOP-LEVEL BACKEND NOTIFICATION STATE
        # ====================================================
        #
        # The validator treats notification_required as a
        # backend-controlled top-level field.
        #
        # Keep the value identical to decision.notification_required.
        #

        "notification_required":
            validated_decision[
                "notification_required"
            ],

        # ====================================================
        # ACCESSIBILITY
        # ====================================================

        "accessibility_needs":
            accessibility_needs,

        # ====================================================
        # SITUATION INTELLIGENCE
        # ====================================================

        "situation_intelligence":
            situation_intelligence,

        # ====================================================
        # CONFIDENCE METADATA
        # ====================================================

        "confidence": {
            "source":
                "backend",
        },
    }