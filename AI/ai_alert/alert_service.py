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
            If the OpenAI request fails.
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


    # ========================================================
    # 2. BUILD AI INPUT
    # ========================================================

    input_data = build_alert_prompt(
        backend_payload
    )


    # ========================================================
    # 3. GET STRUCTURED OUTPUT SCHEMA
    # ========================================================

    output_schema = (
        get_alert_output_schema()
    )


    # ========================================================
    # 4. CALL GPT-5.6 SOL
    # ========================================================

    ai_alert = generate_structured(
        instructions=(
            ALERT_SYSTEM_INSTRUCTIONS
        ),

        input_data=input_data,

        output_schema=output_schema,
    )


    # ========================================================
    # 5. VALIDATE AGAINST BACKEND TRUTH
    # ========================================================

    validation = validate_alert(
        backend_payload=backend_payload,
        ai_alert=ai_alert,
    )


    # ========================================================
    # 6. REJECT INVALID AI OUTPUT
    # ========================================================

    if not validation["valid"]:

        errors = validation.get(
            "errors",
            [],
        )

        error_message = (
            "MONJED AI generated an invalid alert.\n"
            "The AI output was rejected.\n\n"
            "Validation errors:\n"
            + "\n".join(
                f"- {error}"
                for error in errors
            )
        )

        raise ValueError(
            error_message
        )


    # ========================================================
    # 7. RETURN VALIDATED ALERT
    # ========================================================

    return ai_alert