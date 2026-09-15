"""
MONJED AI - Alert Service

Main orchestration layer for MONJED AI emergency alerts.

Flow:

    Approved Backend Payload
            ↓
       Prompt Builder
            ↓
        GPT-5.6 Sol
            ↓
     Structured JSON Output
            ↓
          Validator
            ↓
       Validated Alert

IMPORTANT:
    The AI does NOT own risk or operational decisions.

    Backend remains the source of truth.
"""

from typing import Any, Dict


from .openai_client import generate_structured
from .prompts import (
    ALERT_SYSTEM_INSTRUCTIONS,
    build_alert_prompt,
)
from .schemas import get_alert_output_schema
from .validator import validate_alert


# ============================================================
# MAIN SERVICE
# ============================================================

def generate_alert(
    backend_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Generate and validate a MONJED emergency alert.

    Args:
        backend_payload:
            Approved data produced by MONJED backend systems.

    Returns:
        Validated AI alert as a dictionary.

    Raises:
        ValueError:
            If the backend payload is invalid or if the AI
            output fails validation.

        RuntimeError:
            If the OpenAI request fails or returns an invalid
            structured response.
    """

    # ========================================================
    # 1. BASIC INPUT VALIDATION
    # ========================================================

    if not isinstance(
        backend_payload,
        dict,
    ):
        raise ValueError(
            "backend_payload must be a dictionary."
        )

    if not backend_payload:
        raise ValueError(
            "backend_payload cannot be empty."
        )


    # ========================================================
    # 2. BUILD AI INPUT
    # ========================================================

    try:
        input_data = build_alert_prompt(
            backend_payload
        )

    except Exception as exc:
        raise ValueError(
            "Failed to build MONJED AI alert prompt."
        ) from exc


    # ========================================================
    # 3. GET STRUCTURED OUTPUT SCHEMA
    # ========================================================

    try:
        output_schema = (
            get_alert_output_schema()
        )

    except Exception as exc:
        raise RuntimeError(
            "Failed to load MONJED AI output schema."
        ) from exc


    # ========================================================
    # 4-7. CALL, TYPE-CHECK, AND VALIDATE GPT-5.6 SOL OUTPUT
    # ========================================================

    validation_errors: list[str] = []

    for attempt in range(2):
        attempt_input = input_data

        if validation_errors:
            attempt_input = (
                input_data
                + "\n\n============================================================\n"
                + "PREVIOUS OUTPUT VALIDATION FAILURE\n"
                + "============================================================\n"
                + "The previous structured output was rejected by the MONJED "
                + "backend-truth validator. Generate a corrected output. "
                + "Do not weaken or reinterpret the backend values. Copy every "
                + "backend-controlled value exactly.\n\n"
                + "Validation errors:\n"
                + "\n".join(
                    f"- {error}"
                    for error in validation_errors
                )
            )

        ai_alert = generate_structured(
            instructions=(
                ALERT_SYSTEM_INSTRUCTIONS
            ),
            input_data=attempt_input,
            output_schema=output_schema,
        )

        if not isinstance(ai_alert, dict):
            raise RuntimeError(
                "MONJED AI returned an invalid structured response."
            )

        if not ai_alert:
            raise RuntimeError(
                "MONJED AI returned an empty structured response."
            )

        try:
            validation = validate_alert(
                backend_payload=backend_payload,
                ai_alert=ai_alert,
            )
        except Exception as exc:
            raise ValueError(
                "MONJED AI output validation failed unexpectedly."
            ) from exc

        if not isinstance(validation, dict):
            raise RuntimeError(
                "MONJED AI validator returned an invalid result."
            )

        if validation.get("valid", False):
            return ai_alert

        errors = validation.get("errors", [])
        if not isinstance(errors, list):
            errors = [
                "Validator returned an invalid errors collection."
            ]

        validation_errors = [str(error) for error in errors]

    error_message = (
        "MONJED AI generated an invalid alert.\n"
        "The AI output was rejected.\n\n"
        "Validation errors:\n"
        + "\n".join(
            f"- {error}"
            for error in validation_errors
        )
    )

    raise ValueError(error_message)


    # ========================================================
    # 8. RETURN VALIDATED ALERT
    # ========================================================

    return ai_alert