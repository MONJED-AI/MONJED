import os
import pytest

if __name__ != "__main__" and not os.getenv("OPENAI_API_KEY", "").strip():
    pytest.skip(
        "Live OpenAI full pipeline integration test requires OPENAI_API_KEY.",
        allow_module_level=True,
    )

"""
MONJED - Real OpenAI Full AI Pipeline Integration Test

Purpose:
    Execute the real MONJED AI bridge with one real OpenAI request,
    then pass the result through the production normalizer.

Flow:

    Backend Assessment
            |
            v
    build_ai_payload()
            |
            v
    GPT-5.6 Sol
            |
            v
    MONJED Validator
            |
            v
    AI Alert
            |
            v
    Alert Normalizer
            |
            v
    Final Normalized Alert

IMPORTANT:
    - Exactly ONE real OpenAI request is made.
    - No SMS/Voice dispatch is performed.
    - No API key is stored in this file.
    - Gemini is not used.
"""


from copy import deepcopy
from types import SimpleNamespace


from AI.ai_alert import validator

from AI.ai_alert.integration import (
    run_ai_pipeline,
)

from backend.app.services.ai_adapter import (
    build_ai_payload,
)

from backend.app.services.alert_normalizer import (
    normalize_alert,
)


# ============================================================
# BACKEND ASSESSMENT FIXTURE
# ============================================================


def _assessment():
    """
    Deterministic backend assessment.

    Risk and decision values are backend-controlled source-of-truth
    values. OpenAI is only responsible for communicating them safely.
    """

    risk = SimpleNamespace(
        hazard="flood",

        zone_id="ZONE_REAL_MONJED",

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

        zone_id="ZONE_REAL_MONJED",

        risk_score=87.0,

        risk_level="high",

        confidence=0.94,

        evidence_used=2,

        decision_status="action_adjusted",

        notification_required=True,

        current_action=(
            "Move to a safe location."
        ),

        backup_action=(
            "Remain in the safest available location."
        ),
    )


    return SimpleNamespace(

        risk=risk,

        decision=decision,

        country="Egypt",

        situation_intelligence={

            "hazards": [
                "flood"
            ],

            "sources": [
                "NASA_POWER",
                "GDACS",
            ],

            "community_reports": {

                "total_reports": 2,

            },
        },

        accessible_action=None,

        assistance_request=None,
    )


# ============================================================
# REAL OPENAI FULL AI PIPELINE TEST
# ============================================================


def test_real_openai_full_monjed_ai_pipeline():
    """
    Run the real MONJED AI bridge and production normalizer.

    The test intentionally stops before SMS/Voice dispatch.
    """

    assessment = _assessment()


    # ========================================================
    # 1. BUILD BACKEND AI PAYLOAD
    # ========================================================

    backend_payload_before = build_ai_payload(

        assessment=assessment,

        accessibility=None,

        language="en",

    )


    original_backend_payload = deepcopy(

        backend_payload_before

    )


    # ========================================================
    # 2. REAL OPENAI AI PIPELINE
    # ========================================================

    pipeline_result = run_ai_pipeline(

        assessment=assessment,

        accessibility=None,

        language="en",

    )


    assert isinstance(

        pipeline_result,

        dict,

    )


    assert "payload" in pipeline_result

    assert "alert" in pipeline_result

    assert "metadata" in pipeline_result


    ai_payload = pipeline_result["payload"]

    ai_alert = pipeline_result["alert"]

    metadata = pipeline_result["metadata"]


    # ========================================================
    # 3. REAL OPENAI RESULT
    # ========================================================

    assert isinstance(

        ai_alert,

        dict,

    ), (
        "Real OpenAI pipeline did not return "
        "a JSON object."
    )


    assert metadata["status"] == "success"


    # AI pipeline must preserve the backend payload.
    assert (

        ai_payload

        == original_backend_payload

    )


    # ========================================================
    # 4. MONJED VALIDATOR
    # ========================================================

    validation = validator.validate_alert(

        ai_payload,

        ai_alert,

    )


    assert validation["valid"], (

        "Real OpenAI alert failed MONJED validation:\n"

        + "\n".join(

            f"- {error}"

            for error in validation.get(

                "errors",

                [],

            )

        )

    )


    # ========================================================
    # 5. SAFETY-CRITICAL RISK VALUES
    # ========================================================

    backend_hazard = (

        ai_payload["hazards"][0]

    )


    ai_hazard = (

        ai_alert["hazards"][0]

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
    # 6. SAFETY-CRITICAL DECISION VALUES
    # ========================================================

    backend_decision = (

        ai_payload["decision"]

    )


    ai_decision = (

        ai_alert["final_decision"]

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
    # 7. NORMALIZATION
    # ========================================================

    normalized = normalize_alert(

        ai_alert=ai_alert,

        backend_payload=ai_payload,

    )


    assert isinstance(

        normalized,

        dict,

    )


    # ========================================================
    # 8. NORMALIZED TOP-LEVEL CONTRACT
    # ========================================================

    assert (

        normalized["zone_id"]

        == "ZONE_REAL_MONJED"

    )


    assert (

        normalized["country"]

        == "Egypt"

    )


    assert (

        normalized["language"]

        == "en"

    )


    assert isinstance(

        normalized["title"],

        str,

    )


    assert isinstance(

        normalized["generated_at"],

        str,

    )


    # ========================================================
    # 9. NORMALIZED HAZARDS
    # ========================================================
    #
    # IMPORTANT:
    # Production normalizer returns scientific risk
    # inside normalized["hazards"].
    # It does NOT expose normalized["hazard"],
    # normalized["risk_score"], etc. at top level.
    # ========================================================

    assert "hazards" in normalized

    assert isinstance(

        normalized["hazards"],

        list,

    )


    assert len(

        normalized["hazards"]

    ) == 1


    normalized_hazard = (

        normalized["hazards"][0]

    )


    assert (

        normalized_hazard["type"]

        == "flood"

    )


    assert (

        normalized_hazard["risk_score"]

        == 87.0

    )


    assert (

        normalized_hazard["risk_level"]

        == "high"

    )


    assert (

        normalized_hazard["confidence"]

        == 0.94

    )


    assert isinstance(

        normalized_hazard["message"],

        str,

    )


    # ========================================================
    # 10. NORMALIZED DECISION
    # ========================================================
    #
    # Production normalizer returns the decision inside
    # normalized["final_decision"].
    # ========================================================

    assert "final_decision" in normalized


    normalized_decision = (

        normalized["final_decision"]

    )


    assert (

        normalized_decision["decision_status"]

        == "action_adjusted"

    )


    assert (

        normalized_decision["notification_required"]

        is True

    )


    assert (

        normalized_decision["current_action"]

        == "Move to a safe location."

    )


    assert (

        normalized_decision["backup_action"]

        == "Remain in the safest available location."

    )


    # ========================================================
    # 11. SITUATION INTELLIGENCE
    # ========================================================

    assert (

        normalized["situation_intelligence"]

        == ai_payload["situation_intelligence"]

    )


    # ========================================================
    # 12. SOURCE-OF-TRUTH IMMUTABILITY
    # ========================================================

    assert (

        ai_payload

        == original_backend_payload

    )