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

from .constants import (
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

SUPPORTED_RISK_LEVELS = set(_CANONICAL_RISK_LEVELS)

SUPPORTED_DECISION_STATUSES = set(_CANONICAL_DECISION_STATUSES)

SUPPORTED_ACCESSIBILITY_NEEDS = set(_CANONICAL_ACCESSIBILITY_NEEDS)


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


import math


def _values_equal(
    ai_value: Any,
    backend_value: Any,
) -> bool:
    """
    Compare backend-controlled values.

    Backend-owned values require exact equality (with float tolerance).
    """
    if _is_number(ai_value) and _is_number(backend_value):
        return math.isclose(float(ai_value), float(backend_value), rel_tol=1e-6, abs_tol=1e-6)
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
    Validate a required textual field.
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

        if not isinstance(need, str):
            errors.append(
                "accessibility_needs must contain only strings."
            )
            continue

        if need not in SUPPORTED_ACCESSIBILITY_NEEDS:
            errors.append(
                f"Unsupported accessibility need: {need}"
            )


def _validate_backend_required_string(
    backend_payload: Dict[str, Any],
    field_name: str,
    errors: List[str],
) -> Any:
    """
    Validate that a backend-controlled string exists and is non-empty.

    Returns:
        The validated backend value.
    """

    value = backend_payload.get(field_name)

    if not isinstance(value, str):
        errors.append(
            f"Backend {field_name} must be a string."
        )
        return value

    if not value.strip():
        errors.append(
            f"Backend {field_name} must not be empty."
        )

    return value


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

    Backend-controlled values are required to exist and match
    exactly. Missing backend truth is treated as a validation
    failure rather than allowing the AI to infer or invent it.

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
    # 3. REQUIRED BACKEND CONTROLLED IDENTITY
    # ========================================================

    backend_language = _validate_backend_required_string(
        backend_payload,
        "language",
        errors,
    )

    backend_zone = _validate_backend_required_string(
        backend_payload,
        "zone_id",
        errors,
    )

    backend_country = _validate_backend_required_string(
        backend_payload,
        "country",
        errors,
    )

    # ========================================================
    # 4. LANGUAGE VALIDATION
    # ========================================================

    language = ai_alert.get("language")

    if language not in SUPPORTED_LANGUAGES:
        errors.append(
            f"Unsupported language: {language}"
        )

    if (
        isinstance(backend_language, str)
        and language != backend_language
    ):
        errors.append(
            "AI changed the requested language."
        )

    # ========================================================
    # 5. ZONE VALIDATION
    # ========================================================

    ai_zone = ai_alert.get("zone_id")

    if (
        isinstance(backend_zone, str)
        and ai_zone != backend_zone
    ):
        errors.append(
            "AI changed zone_id."
        )

    # ========================================================
    # 6. COUNTRY VALIDATION
    # ========================================================

    ai_country = ai_alert.get("country")

    if (
        isinstance(backend_country, str)
        and ai_country != backend_country
    ):
        errors.append(
            "AI changed country."
        )

    # ========================================================
    # 7. HAZARD VALIDATION
    # ========================================================

    ai_hazards = ai_alert.get("hazards")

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

    # Backend hazard truth must exist when AI is expected
    # to communicate a scientific hazard.
    if not backend_hazards:

        if ai_hazards:
            errors.append(
                "AI created hazards not present in backend data."
            )

    else:

        if len(ai_hazards) != len(
            backend_hazards
        ):
            errors.append(
                "AI changed the number of hazards."
            )

    # --------------------------------------------------------
    # Validate each AI hazard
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

        hazard_type = ai_hazard.get(
            "type"
        )

        if hazard_type not in SUPPORTED_HAZARDS:
            errors.append(
                f"Unsupported hazard type: {hazard_type}"
            )

        # ----------------------------------------------------
        # Backend hazard must exist for every AI hazard
        # ----------------------------------------------------

        if index >= len(
            backend_hazards
        ):
            errors.append(
                f"AI created unmatched hazard "
                f"at index {index}."
            )
            continue

        backend_hazard = (
            backend_hazards[index]
        )

        # ----------------------------------------------------
        # Hazard type
        # ----------------------------------------------------

        backend_type = (
            backend_hazard.get("type")
            or backend_hazard.get("hazard")
        )

        if backend_type not in SUPPORTED_HAZARDS:
            errors.append(
                f"Invalid backend hazard type "
                f"at index {index}."
            )

        if (
            backend_type is not None
            and hazard_type != backend_type
        ):
            errors.append(
                f"AI changed hazard type "
                f"at index {index}."
            )

        # ----------------------------------------------------
        # Risk score
        # ----------------------------------------------------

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

        if not _is_number(
            backend_score
        ):
            errors.append(
                f"Backend risk_score is missing or invalid "
                f"for hazard {index}."
            )

        ai_score = ai_hazard.get(
            "risk_score"
        )

        if not _is_number(
            ai_score
        ):
            errors.append(
                f"Missing or invalid risk_score "
                f"for hazard {index}."
            )
        elif (
            _is_number(backend_score)
            and not _values_equal(
                ai_score,
                backend_score,
            )
        ):
            errors.append(
                f"AI changed risk_score "
                f"for hazard {index}."
            )

        # ----------------------------------------------------
        # Risk level
        # ----------------------------------------------------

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

        if backend_level not in SUPPORTED_RISK_LEVELS:
            errors.append(
                f"Invalid backend risk_level "
                f"for hazard {index}."
            )

        ai_level = ai_hazard.get(
            "risk_level"
        )

        if ai_level not in SUPPORTED_RISK_LEVELS:
            errors.append(
                f"Invalid risk_level "
                f"for hazard {index}."
            )
        elif (
            backend_level in SUPPORTED_RISK_LEVELS
            and ai_level != backend_level
        ):
            errors.append(
                f"AI changed risk_level "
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

        backend_confidence = (
            backend_hazard.get(
                "confidence"
            )
        )

        if backend_confidence is not None:

            if not _is_number(
                backend_confidence
            ):
                errors.append(
                    f"Invalid backend confidence "
                    f"for hazard {index}."
                )

            elif (
                not _values_equal(
                    ai_confidence,
                    backend_confidence,
                )
            ):
                errors.append(
                    f"AI changed confidence "
                    f"for hazard {index}."
                )

        elif ai_confidence is not None:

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

                elif not reason.strip():
                    errors.append(
                        f"Empty reason "
                        f"for hazard {index}."
                    )

    # ========================================================
    # 8. FINAL DECISION VALIDATION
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

    # Backend decision is mandatory because the AI is not
    # allowed to invent operational decisions.
    if not backend_decision:

        errors.append(
            "Backend decision is missing."
        )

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
    # Backend decision required fields
    # --------------------------------------------------------

    for field in [
        "decision_status",
        "current_action",
        "backup_action",
    ]:

        if field not in backend_decision:
            errors.append(
                f"Backend decision is missing {field}."
            )

    # --------------------------------------------------------
    # Decision status
    # --------------------------------------------------------

    ai_status = ai_decision.get(
        "decision_status"
    )

    if ai_status not in SUPPORTED_DECISION_STATUSES:
        errors.append(
            f"Invalid decision_status: {ai_status}"
        )

    backend_status = (
        backend_decision.get(
            "decision_status"
        )
    )

    if backend_status not in SUPPORTED_DECISION_STATUSES:
        errors.append(
            f"Invalid backend decision_status: "
            f"{backend_status}"
        )

    elif ai_status != backend_status:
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

    if not isinstance(
        ai_current_action,
        str,
    ) or not ai_current_action.strip():
        errors.append(
            "AI current_action must be a non-empty string."
        )

    backend_current_action = (
        backend_decision.get(
            "current_action"
        )
    )

    if not isinstance(
        backend_current_action,
        str,
    ) or not backend_current_action.strip():
        errors.append(
            "Backend current_action must be a "
            "non-empty string."
        )

    elif ai_current_action != backend_current_action:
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

    if not isinstance(
        ai_backup_action,
        str,
    ) or not ai_backup_action.strip():
        errors.append(
            "AI backup_action must be a non-empty string."
        )

    backend_backup_action = (
        backend_decision.get(
            "backup_action"
        )
    )

    if not isinstance(
        backend_backup_action,
        str,
    ) or not backend_backup_action.strip():
        errors.append(
            "Backend backup_action must be a "
            "non-empty string."
        )

    elif ai_backup_action != backend_backup_action:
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

            elif not instruction.strip():
                errors.append(
                    "accessibility_instructions "
                    "must not contain empty strings."
                )

    backend_instructions = (
        backend_decision.get(
            "accessibility_instructions"
        )
    )

    if not isinstance(
        backend_instructions,
        list,
    ):
        errors.append(
            "Backend accessibility_instructions "
            "must be a list."
        )

    elif ai_instructions != backend_instructions:
        errors.append(
            "AI changed accessibility_instructions."
        )

    # ========================================================
    # 9. ACCESSIBILITY VALIDATION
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

    if not isinstance(
        backend_accessibility,
        list,
    ):
        errors.append(
            "Backend accessibility_needs "
            "must be a list."
        )

    else:

        for need in backend_accessibility:

            if (
                not isinstance(need, str)
                or need not in SUPPORTED_ACCESSIBILITY_NEEDS
            ):
                errors.append(
                    f"Invalid backend accessibility need: "
                    f"{need}"
                )

        if ai_accessibility != backend_accessibility:
            errors.append(
                "AI changed accessibility_needs."
            )

    # ========================================================
    # 10. NOTIFICATION PROTECTION
    # ========================================================

    top_has_notif = "notification_required" in backend_payload
    dec_has_notif = "notification_required" in backend_decision

    if not top_has_notif and not dec_has_notif:
        errors.append(
            "Backend notification_required is missing."
        )

    # `notification_required` is normally part of the backend
    # decision object. Some older/normalized backend payloads may
    # expose it at the top level, so support both representations
    # while failing closed if both are present and disagree.
    if top_has_notif and dec_has_notif:
        top_notification = backend_payload.get("notification_required")
        dec_notification = backend_decision.get("notification_required")
        if not isinstance(top_notification, bool) or not isinstance(dec_notification, bool):
            errors.append(
                "Backend notification_required must be a boolean."
            )
            backend_notification = None
        elif top_notification != dec_notification:
            errors.append(
                "Conflicting backend notification_required between top-level payload and decision."
            )
            backend_notification = None
        else:
            backend_notification = top_notification
    elif top_has_notif:
        backend_notification = backend_payload.get(
            "notification_required"
        )
        if not isinstance(backend_notification, bool):
            errors.append(
                "Backend notification_required "
                "must be a boolean."
            )
    elif dec_has_notif:
        backend_notification = backend_decision.get(
            "notification_required"
        )
        if not isinstance(backend_notification, bool):
            errors.append(
                "Backend notification_required "
                "must be a boolean."
            )
    else:
        backend_notification = None

    # notification_required is intentionally NOT part of
    # the AI output schema.
    #
    # The backend remains the sole owner of notification state.
    #
    # If the backend requires notification, the AI cannot
    # produce a no_adjustment decision that would implicitly
    # downgrade the operational response.

    if (
        backend_notification is True
        and ai_status == "no_adjustment"
    ):
        errors.append(
            "AI cannot downgrade a backend-required notification."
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