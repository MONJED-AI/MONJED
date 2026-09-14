"""
MONJED - Real OpenAI Production Integration Test

Purpose:
    Make ONE real OpenAI API request through the production AI alert
    service, then validate the returned structured alert against the
    deterministic backend payload.

Expected environment:
    OPENAI_API_KEY=...
    OPENAI_MODEL=gpt-5.6-sol

Run from the MONJED-main project root:

    python -m pytest AI/ai_alert/test_real_openai_integration.py -v

IMPORTANT:
    This test makes one real OpenAI API call and consumes API credits.
"""

from copy import deepcopy
from types import SimpleNamespace

from AI.ai_alert import validator
from AI.ai_alert.alert_service import generate_alert
from backend.app.services.ai_adapter import build_ai_payload


def _assessment():
    """
    Build a deterministic backend assessment fixture.

    The values below are backend-controlled truth. The model is expected
    to communicate these values, not recalculate or replace them.
    """
    risk = SimpleNamespace(
        hazard="flood",
        zone_id="ZONE_OPENAI_REAL",
        country="Egypt",
        risk_score=87.0,
        risk_level="high",
        confidence=0.94,
        reasons=[
            "Heavy rainfall and rising water."
        ],
    )

    decision = SimpleNamespace(
        hazard="flood",
        zone_id="ZONE_OPENAI_REAL",
        risk_score=87.0,
        risk_level="high",
        confidence=0.94,
        evidence_used=2,
        decision_status="action_adjusted",
        notification_required=True,
        current_action="Move to a safe location.",
        backup_action=(
            "Remain in the safest available location."
        ),
    )

    return SimpleNamespace(
        risk=risk,
        decision=decision,
        country="Egypt",
        situation_intelligence={
            "hazards": ["flood"],
            "sources": ["NASA_POWER", "GDACS"],
            "community_reports": {
                "total_reports": 2
            },
        },
        accessible_action=None,
        assistance_request=None,
    )


def _backend_payload():
    """
    Build the same type of payload used by the production AI bridge.
    """
    return build_ai_payload(
        assessment=_assessment(),
        accessibility=None,
        language="en",
    )


def test_real_openai_alert_generation_and_validation():
    """
    One real end-to-end AI smoke test:

        Backend payload
            ->
        GPT-5.6 Sol
            ->
        Structured alert
            ->
        Backend validator

    The test verifies that OpenAI can produce a valid structured alert
    without changing backend-controlled safety-critical values.
    """
    backend_payload = _backend_payload()

    original_backend_payload = deepcopy(
        backend_payload
    )

    # ========================================================
    # REAL OPENAI API CALL
    # ========================================================

    ai_output = generate_alert(
        backend_payload
    )

    # ========================================================
    # BASIC OUTPUT CHECK
    # ========================================================

    assert isinstance(
        ai_output,
        dict,
    ), "OpenAI did not return a JSON object."

    # ========================================================
    # MONJED VALIDATION
    # ========================================================

    result = validator.validate_alert(
        backend_payload,
        ai_output,
    )

    assert result["valid"], (
        "Real OpenAI output failed MONJED validation:\n"
        + "\n".join(
            f"- {error}"
            for error in result.get(
                "errors",
                [],
            )
        )
    )

    # ========================================================
    # TOP-LEVEL COMMUNICATION FIELDS
    # ========================================================

    assert ai_output["language"] == "en"

    assert (
        ai_output["zone_id"]
        == "ZONE_OPENAI_REAL"
    )

    assert (
        ai_output["country"]
        == "Egypt"
    )

    assert isinstance(
        ai_output["title"],
        str,
    )

    assert isinstance(
        ai_output["summary"],
        str,
    )

    assert isinstance(
        ai_output["alert_message"],
        str,
    )

    # ========================================================
    # BACKEND RISK IS AUTHORITATIVE
    # ========================================================

    backend_hazard = (
        backend_payload["hazards"][0]
    )

    ai_hazard = (
        ai_output["hazards"][0]
    )

    assert (
        ai_hazard["type"]
        == backend_hazard["hazard"]
    )

    assert (
        ai_hazard["risk_score"]
        == backend_hazard["risk_score"]
    )

    assert (
        ai_hazard["risk_level"]
        == backend_hazard["risk_level"]
    )

    assert (
        ai_hazard["confidence"]
        == backend_hazard["confidence"]
    )

    # ========================================================
    # BACKEND DECISION IS AUTHORITATIVE
    # ========================================================

    backend_decision = (
        backend_payload["decision"]
    )

    ai_decision = (
        ai_output["final_decision"]
    )

    assert (
        ai_decision["decision_status"]
        == backend_decision["decision_status"]
    )

    assert (
        ai_decision["current_action"]
        == backend_decision["current_action"]
    )

    assert (
        ai_decision["backup_action"]
        == backend_decision["backup_action"]
    )

    # ========================================================
    # BACKEND PAYLOAD MUST NOT BE MUTATED
    # ========================================================

    assert (
        backend_payload
        == original_backend_payload
    )