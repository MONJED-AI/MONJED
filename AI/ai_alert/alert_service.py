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

from collections import Counter
import os
import threading
from typing import Any, Dict


from .failsafe_composer import (
    AlertSource,
    compose_failsafe_alert,
    validate_backend_payload_for_composition,
)
from .openai_client import generate_structured
from .prompt_guard import sanitize_backend_payload_for_prompt
from .prompts import (
    ALERT_SYSTEM_INSTRUCTIONS,
    _SUPPRESS_PROMPT_TELEMETRY,
    build_alert_prompt,
)
from .schemas import get_alert_output_schema
from .validator import validate_alert


# ============================================================
# RUNTIME METRICS (THREAD-SAFE, ZERO PII)
# ============================================================

_metrics_lock = threading.Lock()
_metrics_state: Dict[str, Any] = {
    "total_requests": 0,
    "openai_success": 0,
    "failsafe_used": 0,
    "validation_failures": 0,
    "failsafe_reasons": Counter(),
}


def get_ai_alert_metrics() -> Dict[str, Any]:
    """Return thread-safe runtime metrics for MONJED AI alert composition."""
    with _metrics_lock:
        return {
            "total_requests": int(_metrics_state["total_requests"]),
            "openai_success": int(_metrics_state["openai_success"]),
            "failsafe_used": int(_metrics_state["failsafe_used"]),
            "validation_failures": int(_metrics_state["validation_failures"]),
            "failsafe_reasons": dict(_metrics_state["failsafe_reasons"]),
        }


def reset_ai_alert_metrics() -> None:
    """Reset runtime metrics (primarily for deterministic tests)."""
    with _metrics_lock:
        _metrics_state["total_requests"] = 0
        _metrics_state["openai_success"] = 0
        _metrics_state["failsafe_used"] = 0
        _metrics_state["validation_failures"] = 0
        _metrics_state["failsafe_reasons"].clear()


def _resolve_alert_source(source: AlertSource | str) -> AlertSource:
    if isinstance(source, AlertSource):
        return source
    if not isinstance(source, str):
        raise ValueError(f"Unsupported alert source: {source!r}")
    normalized = source.strip().lower()
    try:
        return AlertSource(normalized)
    except ValueError as exc:
        raise ValueError(
            f"Unsupported alert source '{source}'. "
            f"Allowed values: {[item.value for item in AlertSource]}"
        ) from exc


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


# ============================================================
# PROVENANCE-AWARE FAIL-SAFE COMPOSITION
# ============================================================

def compose_alert(
    backend_payload: Dict[str, Any],
    *,
    source: AlertSource | str = AlertSource.AUTO,
) -> Dict[str, Any]:
    """
    Compose a validated MONJED emergency alert with explicit provenance and
    fail-closed backend-payload validation.

    Returns:
        {
            "alert": dict,
            "source": "openai" | "deterministic_failsafe",
            "fallback_reason": str | None,
            "injection_report": dict,
            "validation": {"valid": True, "errors": []},
        }
    """
    resolved_source = _resolve_alert_source(source)

    # FAIL-CLOSED: Reject invalid/incomplete backend payloads before calling
    # OpenAI or the deterministic fail-safe composer.
    validate_backend_payload_for_composition(backend_payload)

    # Pre-scan untrusted fields for prompt-injection telemetry without mutating
    # caller's backend_payload.
    _sanitized_preview, injection_report = sanitize_backend_payload_for_prompt(
        backend_payload
    )

    with _metrics_lock:
        _metrics_state["total_requests"] += 1

    if resolved_source == AlertSource.DETERMINISTIC_FAILSAFE:
        alert = compose_failsafe_alert(
            backend_payload,
            reason="explicit_deterministic_source",
        )
        validation = validate_alert(backend_payload, alert)
        with _metrics_lock:
            _metrics_state["failsafe_used"] += 1
            _metrics_state["failsafe_reasons"]["explicit_deterministic_source"] += 1
        return {
            "alert": alert,
            "source": AlertSource.DETERMINISTIC_FAILSAFE.value,
            "fallback_reason": "explicit_deterministic_source",
            "injection_report": injection_report,
            "validation": validation,
        }

    if resolved_source == AlertSource.OPENAI:
        token = _SUPPRESS_PROMPT_TELEMETRY.set(True)
        try:
            alert = generate_alert(backend_payload)
        except ValueError:
            with _metrics_lock:
                _metrics_state["validation_failures"] += 1
            raise
        finally:
            _SUPPRESS_PROMPT_TELEMETRY.reset(token)
        validation = validate_alert(backend_payload, alert)
        with _metrics_lock:
            _metrics_state["openai_success"] += 1
        return {
            "alert": alert,
            "source": AlertSource.OPENAI.value,
            "fallback_reason": None,
            "injection_report": injection_report,
            "validation": validation,
        }

    # AlertSource.AUTO: try live OpenAI when configured; fail over cleanly to
    # deterministic multilingual composer on outage or double validation failure.
    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not api_key:
        fallback_reason = "openai_unconfigured"
        alert = compose_failsafe_alert(
            backend_payload,
            reason=fallback_reason,
        )
        validation = validate_alert(backend_payload, alert)
        with _metrics_lock:
            _metrics_state["failsafe_used"] += 1
            _metrics_state["failsafe_reasons"][fallback_reason] += 1
        return {
            "alert": alert,
            "source": AlertSource.DETERMINISTIC_FAILSAFE.value,
            "fallback_reason": fallback_reason,
            "injection_report": injection_report,
            "validation": validation,
        }

    token = _SUPPRESS_PROMPT_TELEMETRY.set(True)
    try:
        alert = generate_alert(backend_payload)
        validation = validate_alert(backend_payload, alert)
        with _metrics_lock:
            _metrics_state["openai_success"] += 1
        return {
            "alert": alert,
            "source": AlertSource.OPENAI.value,
            "fallback_reason": None,
            "injection_report": injection_report,
            "validation": validation,
        }
    except ValueError:
        fallback_reason = "ai_validation_rejected"
        with _metrics_lock:
            _metrics_state["validation_failures"] += 1
            _metrics_state["failsafe_used"] += 1
            _metrics_state["failsafe_reasons"][fallback_reason] += 1
    except RuntimeError:
        fallback_reason = "openai_unavailable"
        with _metrics_lock:
            _metrics_state["failsafe_used"] += 1
            _metrics_state["failsafe_reasons"][fallback_reason] += 1
    finally:
        _SUPPRESS_PROMPT_TELEMETRY.reset(token)

    alert = compose_failsafe_alert(
        backend_payload,
        reason=fallback_reason,
    )
    validation = validate_alert(backend_payload, alert)
    return {
        "alert": alert,
        "source": AlertSource.DETERMINISTIC_FAILSAFE.value,
        "fallback_reason": fallback_reason,
        "injection_report": injection_report,
        "validation": validation,
    }