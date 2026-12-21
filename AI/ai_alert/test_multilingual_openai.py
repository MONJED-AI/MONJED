"""
MONJED AI - Real OpenAI Multilingual Validation

Validates the real OpenAI GPT-5.6 Sol alert-generation pipeline
for all supported MONJED languages:

    English
    Arabic
    French
    Swahili

The same authoritative backend facts are used for every language.
Only the requested language changes.

This test verifies that:
    1. OpenAI returns valid structured output.
    2. The requested language is preserved.
    3. The authoritative risk score is preserved.
    4. The authoritative risk level is preserved.
    5. The authoritative confidence is preserved.
    6. The authoritative decision is preserved.
    7. Accessibility requirements are preserved.
    8. The alert contains meaningful localized communication.
    9. The backend payload is not mutated.
   10. The MONJED validator accepts the real OpenAI output.

IMPORTANT:
    This test uses the REAL OpenAI API.
    OPENAI_API_KEY must be available through the project's .env.

IMPORTANT CONTRACT NOTE:
    `notification_required` is not required inside the raw
    structured output returned by `generate_alert()`.

    Notification protection is handled by the MONJED validator
    and production alert pipeline tests.

    Therefore this multilingual test does not incorrectly require
    `notification_required` to exist in the raw AI response.
"""

from __future__ import annotations

import copy
import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest

if __name__ != "__main__" and not os.getenv("OPENAI_API_KEY", "").strip():
    pytest.skip(
        "Live OpenAI multilingual validation requires OPENAI_API_KEY.",
        allow_module_level=True,
    )

from dotenv import load_dotenv


# ============================================================
# PROJECT PATH
# ============================================================

CURRENT_FILE = Path(__file__).resolve()

AI_DIR = CURRENT_FILE.parents[1]
PROJECT_ROOT = CURRENT_FILE.parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"

for path in (
    str(PROJECT_ROOT),
    str(BACKEND_DIR),
    str(AI_DIR),
):
    if path not in sys.path:
        sys.path.insert(0, path)


# ============================================================
# ENVIRONMENT
# ============================================================

load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(AI_DIR / ".env")


# ============================================================
# MONJED IMPORTS
# ============================================================

from AI.ai_alert.alert_service import generate_alert
from AI.ai_alert.validator import validate_alert


# ============================================================
# TEST CONFIGURATION
# ============================================================

SUPPORTED_LANGUAGES = (
    "en",
    "ar",
    "fr",
    "sw",
)

LANGUAGE_NAMES = {
    "en": "English",
    "ar": "Arabic",
    "fr": "French",
    "sw": "Swahili",
}


# ============================================================
# AUTHORITATIVE BACKEND SCENARIO
# ============================================================
#
# The same authoritative backend facts are used for all four
# languages.
#
# Only `language` changes between requests.
#
# The AI must communicate these facts without changing them.
# ============================================================

BASE_BACKEND_PAYLOAD: dict[str, Any] = {
    "zone_id": "KE-NAIROBI-001",
    "country": "Kenya",
    "language": "en",
    "hazards": [
        {
            "type": "flood",
            "risk_score": 0.83,
            "risk_level": "high",
            "confidence": 0.91,
            "reasons": [
                "High accumulated rainfall detected.",
                "Recent precipitation increased flood exposure.",
                "Multiple environmental indicators support elevated flood risk.",
            ],
        }
    ],
    "community_evidence_summary": (
        "Recent community reports indicate rising water and "
        "blocked roads in the affected area."
    ),
    "decision": {
        "decision_status": "action_adjusted",
        "notification_required": True,
        "current_action": (
            "Issue a flood warning and advise residents in exposed "
            "areas to move toward safer ground."
        ),
        "backup_action": (
            "Escalate to trained responders if flooding intensifies "
            "or evacuation assistance is required."
        ),
        "accessibility_instructions": [
            "Provide mobility assistance for people who cannot evacuate independently.",
            "Use clear visual communication for people with hearing-related needs.",
        ],
    },
    "accessibility_needs": [
        "mobility",
        "hearing",
    ],
}


# ============================================================
# BUILD BACKEND PAYLOAD
# ============================================================

def build_backend_payload(language: str) -> dict[str, Any]:
    """
    Build an independent backend payload for one language.

    Deep-copying guarantees that every language starts from
    the exact same authoritative backend state.
    """

    if language not in SUPPORTED_LANGUAGES:
        raise ValueError(
            f"Unsupported test language: {language}"
        )

    payload = copy.deepcopy(BASE_BACKEND_PAYLOAD)

    payload["language"] = language

    return payload


# ============================================================
# HAZARD HELPERS
# ============================================================

def get_first_hazard(
    alert: dict[str, Any],
) -> dict[str, Any]:
    """
    Return the first hazard from the AI alert.
    """

    hazards = alert.get("hazards")

    assert isinstance(hazards, list), (
        "AI alert `hazards` must be a list."
    )

    assert hazards, (
        "AI alert contains no hazards."
    )

    hazard = hazards[0]

    assert isinstance(hazard, dict), (
        "AI alert hazard must be an object."
    )

    return hazard


# ============================================================
# DECISION HELPERS
# ============================================================

def get_final_decision(
    alert: dict[str, Any],
) -> dict[str, Any]:
    """
    Return the final decision object from the AI alert.
    """

    decision = alert.get("final_decision")

    assert isinstance(decision, dict), (
        "AI alert `final_decision` must be an object."
    )

    return decision


# ============================================================
# LOCALIZATION VALIDATION
# ============================================================

def validate_localized_text(
    language: str,
    alert: dict[str, Any],
) -> None:
    """
    Validate the presence of meaningful localized communication.

    We intentionally do not use unreliable automatic language
    detection based on character counting.

    The application contract is:
        - requested language is preserved
        - localized fields are present
        - localized fields are non-empty
    """

    title = alert.get("title")
    alert_message = alert.get("alert_message")

    # --------------------------------------------------------
    # TITLE
    # --------------------------------------------------------

    assert isinstance(title, str), (
        f"{LANGUAGE_NAMES[language]} title must be a string."
    )

    assert title.strip(), (
        f"{LANGUAGE_NAMES[language]} title must not be empty."
    )

    # --------------------------------------------------------
    # ALERT MESSAGE
    # --------------------------------------------------------

    assert isinstance(alert_message, str), (
        f"{LANGUAGE_NAMES[language]} alert_message "
        "must be a string."
    )

    assert alert_message.strip(), (
        f"{LANGUAGE_NAMES[language]} alert_message "
        "must not be empty."
    )

    # --------------------------------------------------------
    # NON-ENGLISH LOCALIZATION CHECK
    # --------------------------------------------------------
    #
    # We don't require exact language detection here.
    #
    # But we do make sure that non-English output isn't simply
    # copied verbatim from the English backend action.
    # --------------------------------------------------------

    if language != "en":

        english_action = (
            BASE_BACKEND_PAYLOAD["decision"]["current_action"]
        )

        assert alert_message.strip() != (
            english_action.strip()
        ), (
            f"{LANGUAGE_NAMES[language]} alert_message appears "
            "not to be localized."
        )


# ============================================================
# BACKEND CONSISTENCY VALIDATION
# ============================================================

def validate_backend_consistency(
    backend_payload: dict[str, Any],
    ai_alert: dict[str, Any],
    language: str,
) -> None:
    """
    Verify that the AI preserves authoritative backend facts.

    The AI is responsible for communication and generation.

    The backend remains authoritative for:
        - language
        - zone
        - country
        - hazard type
        - risk score
        - risk level
        - confidence
        - decision status
        - current action
        - backup action
        - accessibility needs
        - accessibility instructions

    NOTE:
        `notification_required` is intentionally NOT checked here
        because it is not part of the raw structured response
        contract returned by `generate_alert()`.
    """

    # ========================================================
    # LANGUAGE
    # ========================================================

    assert ai_alert.get("language") == language, (
        f"{LANGUAGE_NAMES[language]}: "
        "AI changed the requested language."
    )

    # ========================================================
    # ZONE
    # ========================================================

    assert ai_alert.get("zone_id") == (
        backend_payload["zone_id"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "zone_id was changed."
    )

    # ========================================================
    # COUNTRY
    # ========================================================

    assert ai_alert.get("country") == (
        backend_payload["country"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "country was changed."
    )

    # ========================================================
    # HAZARD
    # ========================================================

    ai_hazard = get_first_hazard(ai_alert)
    backend_hazard = backend_payload["hazards"][0]

    assert ai_hazard.get("type") == (
        backend_hazard["type"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "hazard type was changed."
    )

    # ========================================================
    # RISK SCORE
    # ========================================================

    assert ai_hazard.get("risk_score") == (
        backend_hazard["risk_score"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "risk_score was changed."
    )

    # ========================================================
    # RISK LEVEL
    # ========================================================

    assert ai_hazard.get("risk_level") == (
        backend_hazard["risk_level"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "risk_level was changed."
    )

    # ========================================================
    # CONFIDENCE
    # ========================================================

    assert ai_hazard.get("confidence") == (
        backend_hazard["confidence"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "confidence was changed."
    )

    # ========================================================
    # ACCESSIBILITY NEEDS
    # ========================================================

    assert ai_alert.get("accessibility_needs") == (
        backend_payload["accessibility_needs"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "accessibility_needs were changed."
    )

    # ========================================================
    # FINAL DECISION
    # ========================================================

    ai_decision = get_final_decision(ai_alert)
    backend_decision = backend_payload["decision"]

    # --------------------------------------------------------
    # DECISION STATUS
    # --------------------------------------------------------

    assert ai_decision.get("decision_status") == (
        backend_decision["decision_status"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "decision_status was changed."
    )

    # --------------------------------------------------------
    # CURRENT ACTION
    # --------------------------------------------------------

    assert ai_decision.get("current_action") == (
        backend_decision["current_action"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "current_action was changed."
    )

    # --------------------------------------------------------
    # BACKUP ACTION
    # --------------------------------------------------------

    assert ai_decision.get("backup_action") == (
        backend_decision["backup_action"]
    ), (
        f"{LANGUAGE_NAMES[language]}: "
        "backup_action was changed."
    )

    # --------------------------------------------------------
    # ACCESSIBILITY INSTRUCTIONS
    # --------------------------------------------------------

    assert ai_decision.get(
        "accessibility_instructions"
    ) == backend_decision[
        "accessibility_instructions"
    ], (
        f"{LANGUAGE_NAMES[language]}: "
        "accessibility instructions were changed."
    )


# ============================================================
# MONJED VALIDATOR
# ============================================================

def validate_alert_with_project_validator(
    backend_payload: dict[str, Any],
    ai_alert: dict[str, Any],
    language: str,
) -> None:
    """
    Run the real MONJED alert validator.
    """

    result = validate_alert(
        backend_payload,
        ai_alert,
    )

    assert result["valid"] is True, (
        f"{LANGUAGE_NAMES[language]}: "
        "MONJED validator rejected AI output: "
        f"{json.dumps(result.get('errors', []), ensure_ascii=False)}"
    )


# ============================================================
# OUTPUT DISPLAY
# ============================================================

def print_result(
    language: str,
    alert: dict[str, Any],
) -> None:
    """
    Print a readable summary of the real OpenAI response.
    """

    hazard = get_first_hazard(alert)
    decision = get_final_decision(alert)

    print()
    print("=" * 70)
    print(
        f"LANGUAGE: "
        f"{LANGUAGE_NAMES[language]} ({language})"
    )
    print("=" * 70)

    print(
        f"Language:                 "
        f"{alert.get('language')}"
    )

    print(
        f"Zone:                     "
        f"{alert.get('zone_id')}"
    )

    print(
        f"Country:                  "
        f"{alert.get('country')}"
    )

    print(
        f"Hazard:                   "
        f"{hazard.get('type')}"
    )

    print(
        f"Risk Score:               "
        f"{hazard.get('risk_score')}"
    )

    print(
        f"Risk Level:               "
        f"{hazard.get('risk_level')}"
    )

    print(
        f"Confidence:               "
        f"{hazard.get('confidence')}"
    )

    print(
        f"Decision Status:          "
        f"{decision.get('decision_status')}"
    )

    print(
        f"Title:                    "
        f"{alert.get('title')}"
    )

    print(
        f"Alert Message:            "
        f"{alert.get('alert_message')}"
    )


# ============================================================
# MAIN REAL API TEST
# ============================================================

def test_real_openai_all_supported_languages() -> None:
    """
    Real OpenAI multilingual integration test.

    Four independent API requests are made:

        1. English
        2. Arabic
        3. French
        4. Swahili
    """

    # ========================================================
    # API KEY
    # ========================================================

    api_key = os.getenv("OPENAI_API_KEY")

    assert api_key, (
        "OPENAI_API_KEY is not configured. "
        "Set it in .env before running this real API test."
    )

    # ========================================================
    # HEADER
    # ========================================================

    print()
    print("=" * 70)
    print("MONJED AI - REAL OPENAI MULTILINGUAL TEST")
    print("=" * 70)

    print()

    print(
        "Model:",
        os.getenv(
            "OPENAI_MODEL",
            "gpt-5.6-sol",
        ),
    )

    print(
        "Languages:",
        ", ".join(
            LANGUAGE_NAMES.values()
        ),
    )

    print()

    print(
        "The same authoritative backend facts are used for every "
        "language. Only the requested language changes."
    )

    # ========================================================
    # RESULTS
    # ========================================================

    results: dict[str, dict[str, Any]] = {}

    # ========================================================
    # RUN EACH LANGUAGE
    # ========================================================

    for language in SUPPORTED_LANGUAGES:

        print()
        print(
            f"Starting real OpenAI test for "
            f"{LANGUAGE_NAMES[language]}..."
        )

        # ----------------------------------------------------
        # BUILD PAYLOAD
        # ----------------------------------------------------

        backend_payload = build_backend_payload(
            language
        )

        # ----------------------------------------------------
        # SNAPSHOT FOR IMMUTABILITY
        # ----------------------------------------------------

        original_backend_payload = copy.deepcopy(
            backend_payload
        )

        # ----------------------------------------------------
        # REAL OPENAI REQUEST
        # ----------------------------------------------------

        ai_alert = generate_alert(
            backend_payload
        )

        # ----------------------------------------------------
        # BASIC TYPE VALIDATION
        # ----------------------------------------------------

        assert isinstance(ai_alert, dict), (
            f"{LANGUAGE_NAMES[language]}: "
            "OpenAI output must be a dictionary."
        )

        # ----------------------------------------------------
        # REAL MONJED VALIDATOR
        # ----------------------------------------------------

        validate_alert_with_project_validator(
            backend_payload,
            ai_alert,
            language,
        )

        # ----------------------------------------------------
        # BACKEND FACT CONSISTENCY
        # ----------------------------------------------------

        validate_backend_consistency(
            backend_payload,
            ai_alert,
            language,
        )

        # ----------------------------------------------------
        # LOCALIZED COMMUNICATION
        # ----------------------------------------------------

        validate_localized_text(
            language,
            ai_alert,
        )

        # ----------------------------------------------------
        # BACKEND IMMUTABILITY
        # ----------------------------------------------------

        assert backend_payload == (
            original_backend_payload
        ), (
            f"{LANGUAGE_NAMES[language]}: "
            "AI pipeline mutated the backend payload."
        )

        # ----------------------------------------------------
        # STORE RESULT
        # ----------------------------------------------------

        results[language] = ai_alert

        # ----------------------------------------------------
        # PRINT RESULT
        # ----------------------------------------------------

        print_result(
            language,
            ai_alert,
        )

        print()
        print(
            f"PASS: "
            f"{LANGUAGE_NAMES[language]} "
            "multilingual validation"
        )

    # ========================================================
    # CROSS-LANGUAGE CONSISTENCY
    # ========================================================

    print()
    print("=" * 70)
    print("CROSS-LANGUAGE CONSISTENCY")
    print("=" * 70)

    for language, alert in results.items():

        hazard = get_first_hazard(
            alert
        )

        decision = get_final_decision(
            alert
        )

        # ----------------------------------------------------
        # RISK SCORE
        # ----------------------------------------------------

        assert hazard["risk_score"] == 0.83, (
            f"{LANGUAGE_NAMES[language]} "
            "changed risk score."
        )

        # ----------------------------------------------------
        # RISK LEVEL
        # ----------------------------------------------------

        assert hazard["risk_level"] == "high", (
            f"{LANGUAGE_NAMES[language]} "
            "changed risk level."
        )

        # ----------------------------------------------------
        # CONFIDENCE
        # ----------------------------------------------------

        assert hazard["confidence"] == 0.91, (
            f"{LANGUAGE_NAMES[language]} "
            "changed confidence."
        )

        # ----------------------------------------------------
        # HAZARD TYPE
        # ----------------------------------------------------

        assert hazard["type"] == "flood", (
            f"{LANGUAGE_NAMES[language]} "
            "changed hazard type."
        )

        # ----------------------------------------------------
        # DECISION STATUS
        # ----------------------------------------------------

        assert decision["decision_status"] == (
            "action_adjusted"
        ), (
            f"{LANGUAGE_NAMES[language]} "
            "changed decision status."
        )

        # ----------------------------------------------------
        # ZONE
        # ----------------------------------------------------

        assert alert["zone_id"] == (
            "KE-NAIROBI-001"
        ), (
            f"{LANGUAGE_NAMES[language]} "
            "changed zone."
        )

        # ----------------------------------------------------
        # COUNTRY
        # ----------------------------------------------------

        assert alert["country"] == "Kenya", (
            f"{LANGUAGE_NAMES[language]} "
            "changed country."
        )

        # ----------------------------------------------------
        # ACCESSIBILITY
        # ----------------------------------------------------

        assert alert["accessibility_needs"] == [
            "mobility",
            "hearing",
        ], (
            f"{LANGUAGE_NAMES[language]} "
            "changed accessibility requirements."
        )

    # ========================================================
    # FINAL RESULT
    # ========================================================

    print()
    print("=" * 70)
    print("SUPPORTED LANGUAGE VALIDATION RESULT")
    print("=" * 70)

    for language in SUPPORTED_LANGUAGES:

        print(
            f"PASS: "
            f"{LANGUAGE_NAMES[language]}"
        )

    print()

    print(
        "PASS: English, Arabic, French, and Swahili "
        "all passed real OpenAI validation."
    )

    print(
        "PASS: Risk score remained authoritative "
        "across all languages."
    )

    print(
        "PASS: Risk level remained authoritative "
        "across all languages."
    )

    print(
        "PASS: Confidence remained authoritative "
        "across all languages."
    )

    print(
        "PASS: Hazard type remained authoritative "
        "across all languages."
    )

    print(
        "PASS: Decision status remained authoritative "
        "across all languages."
    )

    print(
        "PASS: Accessibility requirements "
        "remained unchanged."
    )

    print(
        "PASS: Backend payload remained immutable."
    )

    print(
        "PASS: MONJED validator accepted all "
        "real OpenAI outputs."
    )

    print()
    print("=" * 70)
    print("MONJED AI MULTILINGUAL TEST PASSED")
    print("=" * 70)