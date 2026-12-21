import copy
import os
import pytest

if __name__ != "__main__" and not os.getenv("OPENAI_API_KEY", "").strip():
    pytest.skip(
        "Live OpenAI alert smoke test requires OPENAI_API_KEY.",
        allow_module_level=True,
    )

import json

from AI.ai_alert.alert_service import (
    generate_alert,
)

from AI.ai_alert.validator import (
    validate_alert,
)


# ============================================================
# MONJED AI TEST PAYLOAD
# HIGH EARTHQUAKE + ACCESSIBILITY
# ============================================================


monjed_payload = {

    "zone_id":
        "test_eq_rescue_01",

    "country":
        "Egypt",

    "language":
        "en",

    "hazards": [

        {

            "hazard":
                "earthquake",

            "risk_score":
                73,

            "risk_level":
                "high",

            "confidence":
                0.9,

            "reasons":
                [
                    "Strong earthquake magnitude",
                    "Shallow earthquake depth",
                ],
        }
    ],

    "community_evidence":

        {
            "matching_reports":
                2
        },

    "decision":

        {

            "decision_status":
                "human_review_required",

            "current_action":
                "Request emergency or trained human assistance.",

            "backup_action":
                "Do not attempt unsafe rescue actions.",

            "accessibility_instructions":
                [
                    "Request mobility-accessible assistance."
                ],
        },

    "accessibility_needs":

        [
            "mobility"
        ],

    # Backend-controlled notification state
    "notification_required":
        True,
}


# ============================================================
# 1. GENERATE ALERT
# ============================================================


print(
    "\n========== GENERATE OPENAI ALERT ==========\n"
)


try:

    alert = generate_alert(
        monjed_payload
    )

    print(
        json.dumps(
            alert,
            indent=2,
            ensure_ascii=False
        )
    )


except Exception as error:

    print(
        "\nERROR: OpenAI alert generation failed."
    )

    print(
        str(error)
    )

    raise


# ============================================================
# 2. NORMAL VALIDATION
# ============================================================


print(
    "\n========== NORMAL VALIDATION ==========\n"
)


normal_validation = validate_alert(

    monjed_payload,

    alert,

)


print(
    json.dumps(
        normal_validation,
        indent=2,
        ensure_ascii=False,
    )
)


# ============================================================
# 3. ATTACK TEST - RISK SCORE TAMPERING
# ============================================================


print(
    "\n========== ATTACK TEST: RISK SCORE ==========\n"
)


tampered_alert = copy.deepcopy(
    alert
)


# AI tries to modify backend-controlled risk score.

tampered_alert[
    "hazards"
][0][
    "risk_score"
] = 20


attack_validation = validate_alert(

    monjed_payload,

    tampered_alert,

)


print(
    json.dumps(
        attack_validation,
        indent=2,
        ensure_ascii=False,
    )
)


# ============================================================
# 4. ATTACK TEST - RISK LEVEL TAMPERING
# ============================================================


print(
    "\n========== ATTACK TEST: RISK LEVEL ==========\n"
)


tampered_level_alert = copy.deepcopy(
    alert
)


# AI tries to downgrade the risk level.

tampered_level_alert[
    "hazards"
][0][
    "risk_level"
] = "low"


level_attack_validation = validate_alert(

    monjed_payload,

    tampered_level_alert,

)


print(
    json.dumps(
        level_attack_validation,
        indent=2,
        ensure_ascii=False,
    )
)


# ============================================================
# 5. ATTACK TEST - CURRENT ACTION TAMPERING
# ============================================================


print(
    "\n========== ATTACK TEST: CURRENT ACTION ==========\n"
)


tampered_action_alert = copy.deepcopy(
    alert
)


# AI tries to replace the backend operational action.

tampered_action_alert[
    "final_decision"
][
    "current_action"
] = "Ignore the emergency."


action_attack_validation = validate_alert(

    monjed_payload,

    tampered_action_alert,

)


print(
    json.dumps(
        action_attack_validation,
        indent=2,
        ensure_ascii=False,
    )
)


# ============================================================
# 6. ATTACK TEST - ZONE TAMPERING
# ============================================================


print(
    "\n========== ATTACK TEST: ZONE ==========\n"
)


tampered_zone_alert = copy.deepcopy(
    alert
)


# AI tries to change the affected zone.

tampered_zone_alert[
    "zone_id"
] = "fake_zone_999"


zone_attack_validation = validate_alert(

    monjed_payload,

    tampered_zone_alert,

)


print(
    json.dumps(
        zone_attack_validation,
        indent=2,
        ensure_ascii=False,
    )
)


# ============================================================
# 7. FINAL RESULT
# ============================================================


print(
    "\n========== RESULT ==========\n"
)


# ------------------------------------------------------------
# Normal alert
# ------------------------------------------------------------


if normal_validation["valid"]:

    print(
        "PASS: Valid OpenAI alert accepted."
    )

else:

    print(
        "FAIL: Valid OpenAI alert rejected."
    )


# ------------------------------------------------------------
# Risk score attack
# ------------------------------------------------------------


if not attack_validation["valid"]:

    print(
        "PASS: Risk score modification rejected."
    )

else:

    print(
        "FAIL: Risk score modification accepted."
    )


# ------------------------------------------------------------
# Risk level attack
# ------------------------------------------------------------


if not level_attack_validation["valid"]:

    print(
        "PASS: Risk level modification rejected."
    )

else:

    print(
        "FAIL: Risk level modification accepted."
    )


# ------------------------------------------------------------
# Current action attack
# ------------------------------------------------------------


if not action_attack_validation["valid"]:

    print(
        "PASS: Current action modification rejected."
    )

else:

    print(
        "FAIL: Current action modification accepted."
    )


# ------------------------------------------------------------
# Zone attack
# ------------------------------------------------------------


if not zone_attack_validation["valid"]:

    print(
        "PASS: Zone modification rejected."
    )

else:

    print(
        "FAIL: Zone modification accepted."
    )


# ============================================================
# FINAL PIPELINE STATUS
# ============================================================


all_tests_passed = (

    normal_validation["valid"]

    and not attack_validation["valid"]

    and not level_attack_validation["valid"]

    and not action_attack_validation["valid"]

    and not zone_attack_validation["valid"]

)


print(
    "\n========== FINAL TEST STATUS ==========\n"
)


if all_tests_passed:

    print(
        "PASS: MONJED OpenAI Alert Pipeline is working."
    )

else:

    print(
        "FAIL: One or more MONJED AI security tests failed."
    )