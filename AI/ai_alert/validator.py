"""
MONJED AI - Alert Validator

Validates AI-generated alerts against trusted MONJED backend data.

IMPORTANT:
    The AI is never the source of truth.

Backend-controlled values MUST remain unchanged:
    - hazard
    - zone_id
    - country
    - risk_score
    - risk_level
    - confidence
    - decision_status
    - current_action
    - backup_action
    - accessibility requirements
    - notification state
"""

from typing import Any, Dict, List


# ============================================================
# CONSTANTS
# ============================================================

SUPPORTED_LANGUAGES = {
    "en",
    "ar",
    "fr",
    "sw",
}

SUPPORTED_HAZARDS = {
    "flood",
    "earthquake",
}

SUPPORTED_RISK_LEVELS = {
    "low",
    "moderate",
    "high",
    "critical",
}

SUPPORTED_DECISION_STATUSES = {
    "no_adjustment",
    "action_adjusted",
    "human_review_required",
}

SUPPORTED_ACCESSIBILITY_NEEDS = {
    "mobility",
    "visual",
    "hearing",
    "cognitive",
}


# ============================================================
# HELPERS
# ============================================================

def _is_number(value: Any) -> bool:
    """
    Return True only for numeric values.

    bool is intentionally rejected because bool is a subclass
    of int in Python.
    """

    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
    )


def _values_equal(
    ai_value: Any,
    backend_value: Any,
) -> bool:
    """
    Compare backend-controlled values.

    Backend-owned values require exact equality.
    """

    return ai_value == backend_value


def _get_backend_hazards(
    backend_payload: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """
    Extract backend hazards from supported payload structures.

    MONJED may provide hazards either directly or inside
    a risk object.
    """

    hazards = backend_payload.get("hazards")

    if isinstance(hazards, list):
        return [
            item
            for item in hazards
            if isinstance(item, dict)
        ]

    risk = backend_payload.get("risk")

    if isinstance(risk, dict):

        hazards = risk.get("hazards")

        if isinstance(hazards, list):
            return [
                item
                for item in hazards
                if isinstance(item, dict)
            ]

    return []


def _get_backend_decision(
    backend_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Extract the backend decision from the payload.
    """

    decision = backend_payload.get(
        "final_decision"
    )

    if isinstance(decision, dict):
        return decision

    decision = backend_payload.get(
        "decision"
    )

    if isinstance(decision, dict):
        return decision

    return {}


def _validate_string_field(
    value: Any,
    field_name: str,
    errors: List[str],
) -> None:
    """
    Validate a required textual AI field.
    """

    if not isinstance(value, str):
        errors.append(
            f"{field_name} must be a string."
        )
        return

    if not value.strip():
        errors.append(
            f"{field_name} must not be empty."
        )


def _validate_accessibility_values(
    accessibility: Any,
    errors: List[str],
) -> None:
    """
    Validate accessibility needs against MONJED supported values.
    """

    if not isinstance(accessibility, list):
        errors.append(
            "accessibility_needs must be a list."
        )
        return

    for need in accessibility:

        if need not in SUPPORTED_ACCESSIBILITY_NEEDS:
            errors.append(
                f"Unsupported accessibility need: {need}"
            )


# ============================================================
# MAIN VALIDATOR
# ============================================================

def validate_alert(
    backend_payload: Dict[str, Any],
    ai_alert: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Validate an AI-generated MONJED alert against backend truth.

    The function NEVER modifies the AI output.

    Returns:

        {
            "valid": True/False,
            "errors": [...]
        }
    """

    errors: List[str] = []

    # ========================================================
    # 1. BASIC TYPE VALIDATION
    # ========================================================

    if not isinstance(
        backend_payload,
        dict,
    ):
        return {
            "valid": False,
            "errors": [
                "Backend payload must be a dictionary."
            ],
        }

    if not isinstance(
        ai_alert,
        dict,
    ):
        return {
            "valid": False,
            "errors": [
                "AI alert must be a dictionary."
            ],
        }

    # ========================================================
    # 2. REQUIRED AI FIELDS
    # ========================================================

    required_fields = [
        "title",
        "zone_id",
        "country",
        "language",
        "summary",
        "hazards",
        "community_evidence_summary",
        "final_decision",
        "accessibility_needs",
        "alert_message",
    ]

    for field in required_fields:

        if field not in ai_alert:

            errors.append(
                f"Missing required AI field: {field}"
            )

    # Validate required textual fields when present.

    for field in [
        "title",
        "zone_id",
        "country",
        "summary",
        "community_evidence_summary",
        "alert_message",
    ]:

        if field in ai_alert:

            _validate_string_field(
                ai_alert.get(field),
                field,
                errors,
            )

    # ========================================================
    # 3. LANGUAGE VALIDATION
    # ========================================================

    language = ai_alert.get(
        "language"
    )

    if language not in SUPPORTED_LANGUAGES:

        errors.append(
            f"Unsupported language: {language}"
        )

    backend_language = backend_payload.get(
        "language"
    )

    if (
        backend_language is not None
        and language != backend_language
    ):

        errors.append(
            "AI changed the requested language."
        )

    # ========================================================
    # 4. ZONE VALIDATION
    # ========================================================

    backend_zone = backend_payload.get(
        "zone_id"
    )

    ai_zone = ai_alert.get(
        "zone_id"
    )

    if (
        backend_zone is not None
        and not _values_equal(
            ai_zone,
            backend_zone,
        )
    ):

        errors.append(
            "AI changed zone_id."
        )

    # ========================================================
    # 5. COUNTRY VALIDATION
    # ========================================================

    backend_country = backend_payload.get(
        "country"
    )

    ai_country = ai_alert.get(
        "country"
    )

    if (
        backend_country is not None
        and not _values_equal(
            ai_country,
            backend_country,
        )
    ):

        errors.append(
            "AI changed country."
        )

    # ========================================================
    # 6. HAZARD VALIDATION
    # ========================================================

    ai_hazards = ai_alert.get(
        "hazards"
    )

    if not isinstance(
        ai_hazards,
        list,
    ):

        errors.append(
            "AI hazards must be a list."
        )

        ai_hazards = []

    backend_hazards = _get_backend_hazards(
        backend_payload
    )

    # --------------------------------------------------------
    # Hazard count
    # --------------------------------------------------------

    if backend_hazards:

        if len(ai_hazards) != len(
            backend_hazards
        ):

            errors.append(
                "AI changed the number of hazards."
            )

    # --------------------------------------------------------
    # Defensive rule:
    # AI cannot create scientific hazards when backend
    # contains no hazards.
    # --------------------------------------------------------

    elif ai_hazards:

        errors.append(
            "AI created hazards not present in backend data."
        )

    # --------------------------------------------------------
    # Validate each hazard
    # --------------------------------------------------------

    for index, ai_hazard in enumerate(
        ai_hazards
    ):

        if not isinstance(
            ai_hazard,
            dict,
        ):

            errors.append(
                f"Invalid AI hazard at index {index}."
            )

            continue

        # ----------------------------------------------------
        # Required hazard fields
        # ----------------------------------------------------

        required_hazard_fields = [
            "type",
            "risk_score",
            "risk_level",
            "confidence",
            "message",
            "reasons",
        ]

        for field in required_hazard_fields:

            if field not in ai_hazard:

                errors.append(
                    f"Missing hazard field "
                    f"{field} at index {index}."
                )

        # ----------------------------------------------------
        # Hazard type
        # ----------------------------------------------------

        hazard_type = ai_hazard.get(
            "type"
        )

        if hazard_type not in SUPPORTED_HAZARDS:

            errors.append(
                f"Unsupported hazard type: {hazard_type}"
            )

        # ----------------------------------------------------
        # Compare with backend hazard
        # ----------------------------------------------------

        if index < len(
            backend_hazards
        ):

            backend_hazard = (
                backend_hazards[index]
            )

            backend_type = (
                backend_hazard.get("type")
                or backend_hazard.get("hazard")
            )

            if (
                backend_type is not None
                and hazard_type != backend_type
            ):

                errors.append(
                    f"AI changed hazard type "
                    f"at index {index}."
                )

            # ------------------------------------------------
            # Risk score protection
            # ------------------------------------------------

            backend_score = (
                backend_hazard.get(
                    "risk_score"
                )
            )

            if backend_score is None:

                backend_score = (
                    backend_hazard.get(
                        "score"
                    )
                )

            ai_score = ai_hazard.get(
                "risk_score"
            )

            if backend_score is not None:

                if not _is_number(
                    ai_score
                ):

                    errors.append(
                        f"Missing or invalid risk_score "
                        f"for hazard {index}."
                    )

                elif not _values_equal(
                    ai_score,
                    backend_score,
                ):

                    errors.append(
                        f"AI changed risk_score "
                        f"for hazard {index}."
                    )

            # ------------------------------------------------
            # Risk level protection
            # ------------------------------------------------

            backend_level = (
                backend_hazard.get(
                    "risk_level"
                )
            )

            if backend_level is None:

                backend_level = (
                    backend_hazard.get(
                        "level"
                    )
                )

            ai_level = ai_hazard.get(
                "risk_level"
            )

            if backend_level is not None:

                if ai_level != backend_level:

                    errors.append(
                        f"AI changed risk_level "
                        f"for hazard {index}."
                    )

        # ----------------------------------------------------
        # Validate AI risk level independently
        # ----------------------------------------------------

        if (
            hazard_type in SUPPORTED_HAZARDS
            and ai_hazard.get(
                "risk_level"
            ) not in SUPPORTED_RISK_LEVELS
        ):

            errors.append(
                f"Invalid risk_level "
                f"for hazard {index}."
            )

        # ----------------------------------------------------
        # Confidence
        # ----------------------------------------------------

        ai_confidence = ai_hazard.get(
            "confidence"
        )

        if ai_confidence is None:

            pass

        elif not _is_number(
            ai_confidence
        ):

            errors.append(
                f"Invalid confidence "
                f"for hazard {index}."
            )

        elif not (
            0 <= ai_confidence <= 1
        ):

            errors.append(
                f"Confidence outside range "
                f"[0, 1] for hazard {index}."
            )

        if index < len(
            backend_hazards
        ):

            backend_confidence = (
                backend_hazards[index].get(
                    "confidence"
                )
            )

            if backend_confidence is not None:

                if (
                    ai_confidence
                    != backend_confidence
                ):

                    errors.append(
                        f"AI changed confidence "
                        f"for hazard {index}."
                    )

            else:

                if ai_confidence is not None:

                    errors.append(
                        f"AI changed unavailable confidence "
                        f"for hazard {index}."
                    )

        # ----------------------------------------------------
        # Hazard message
        # ----------------------------------------------------

        message = ai_hazard.get(
            "message"
        )

        if not isinstance(
            message,
            str,
        ):

            errors.append(
                f"Invalid message "
                f"for hazard {index}."
            )

        elif not message.strip():

            errors.append(
                f"Empty message "
                f"for hazard {index}."
            )

        # ----------------------------------------------------
        # Hazard reasons
        # ----------------------------------------------------

        reasons = ai_hazard.get(
            "reasons"
        )

        if not isinstance(
            reasons,
            list,
        ):

            errors.append(
                f"Invalid reasons "
                f"for hazard {index}."
            )

        else:

            for reason in reasons:

                if not isinstance(
                    reason,
                    str,
                ):

                    errors.append(
                        f"Invalid reason "
                        f"for hazard {index}."
                    )

    # ========================================================
    # 7. FINAL DECISION VALIDATION
    # ========================================================

    ai_decision = ai_alert.get(
        "final_decision"
    )

    if not isinstance(
        ai_decision,
        dict,
    ):

        errors.append(
            "final_decision must be a dictionary."
        )

        ai_decision = {}

    backend_decision = (
        _get_backend_decision(
            backend_payload
        )
    )

    # --------------------------------------------------------
    # Required decision fields
    # --------------------------------------------------------

    required_decision_fields = [
        "decision_status",
        "current_action",
        "backup_action",
        "accessibility_instructions",
    ]

    for field in required_decision_fields:

        if field not in ai_decision:

            errors.append(
                f"Missing final_decision field: {field}."
            )

    # --------------------------------------------------------
    # Decision status
    # --------------------------------------------------------

    ai_status = ai_decision.get(
        "decision_status"
    )

    if ai_status not in (
        SUPPORTED_DECISION_STATUSES
    ):

        errors.append(
            f"Invalid decision_status: {ai_status}"
        )

    backend_status = (
        backend_decision.get(
            "decision_status"
        )
    )

    if (
        backend_status is not None
        and ai_status != backend_status
    ):

        errors.append(
            "AI changed decision_status."
        )

    # --------------------------------------------------------
    # Current action
    # --------------------------------------------------------

    ai_current_action = (
        ai_decision.get(
            "current_action"
        )
    )

    backend_current_action = (
        backend_decision.get(
            "current_action"
        )
    )

    if (
        backend_current_action is not None
        and ai_current_action
        != backend_current_action
    ):

        errors.append(
            "AI changed current_action."
        )

    # --------------------------------------------------------
    # Backup action
    # --------------------------------------------------------

    ai_backup_action = (
        ai_decision.get(
            "backup_action"
        )
    )

    backend_backup_action = (
        backend_decision.get(
            "backup_action"
        )
    )

    if (
        backend_backup_action is not None
        and ai_backup_action
        != backend_backup_action
    ):

        errors.append(
            "AI changed backup_action."
        )

    # --------------------------------------------------------
    # Accessibility instructions
    # --------------------------------------------------------

    ai_instructions = (
        ai_decision.get(
            "accessibility_instructions"
        )
    )

    if not isinstance(
        ai_instructions,
        list,
    ):

        errors.append(
            "accessibility_instructions "
            "must be a list."
        )

    else:

        for instruction in ai_instructions:

            if not isinstance(
                instruction,
                str,
            ):

                errors.append(
                    "accessibility_instructions "
                    "must contain only strings."
                )

    backend_instructions = (
        backend_decision.get(
            "accessibility_instructions"
        )
    )

    if (
        isinstance(
            backend_instructions,
            list,
        )
        and ai_instructions
        != backend_instructions
    ):

        errors.append(
            "AI changed accessibility_instructions."
        )

    # ========================================================
    # 8. ACCESSIBILITY VALIDATION
    # ========================================================

    ai_accessibility = ai_alert.get(
        "accessibility_needs"
    )

    _validate_accessibility_values(
        ai_accessibility,
        errors,
    )

    backend_accessibility = (
        backend_payload.get(
            "accessibility_needs"
        )
    )

    if (
        isinstance(
            backend_accessibility,
            list,
        )
        and ai_accessibility
        != backend_accessibility
    ):

        errors.append(
            "AI changed accessibility_needs."
        )

    # ========================================================
    # 9. NOTIFICATION PROTECTION
    # ========================================================

    backend_notification = (
        backend_payload.get(
            "notification_required"
        )
    )

    # notification_required is intentionally NOT part of
    # the AI output schema.
    #
    # The backend remains the sole owner of notification state.

    if (
        backend_notification is True
        and ai_status == "no_adjustment"
    ):

        errors.append(
            "AI cannot downgrade a backend-required notification."
        )

    # ========================================================
    # 10. DEFENSIVE BACKEND DECISION CHECK
    # ========================================================

    if backend_decision:

        if (
            "decision_status"
            not in backend_decision
        ):

            errors.append(
                "Backend decision is missing decision_status."
            )

        if (
            "current_action"
            not in backend_decision
        ):

            errors.append(
                "Backend decision is missing current_action."
            )

        if (
            "backup_action"
            not in backend_decision
        ):

            errors.append(
                "Backend decision is missing backup_action."
            )

    # ========================================================
    # 11. FINAL RESULT
    # ========================================================

    return {
        "valid": len(errors) == 0,
        "errors": errors,
    }


# ============================================================
# STRICT VALIDATION HELPER
# ============================================================

def assert_valid_alert(
    backend_payload: Dict[str, Any],
    ai_alert: Dict[str, Any],
) -> None:
    """
    Validate an AI alert and raise ValueError if invalid.

    Useful for integration code where invalid AI output must
    never continue through the pipeline.
    """

    result = validate_alert(
        backend_payload,
        ai_alert,
    )

    if not result["valid"]:

        errors = result.get(
            "errors",
            [],
        )

        message = (
            "MONJED AI alert validation failed:\n"
            + "\n".join(
                f"- {error}"
                for error in errors
            )
        )

        raise ValueError(
            message
        )