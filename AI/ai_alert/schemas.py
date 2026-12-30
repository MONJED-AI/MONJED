"""
MONJED AI - Output Schemas

Defines the exact structured output expected from the AI.

The schema controls the SHAPE of the AI response.

The validator controls whether the response is SAFE and
consistent with backend truth.

Important:
    The AI does not own risk, decisions, verified facts,
    notification state, or backend-controlled metadata.
"""

from typing import Any, Dict

from .constants import (
    SUPPORTED_ACCESSIBILITY_NEEDS as _CANONICAL_ACCESSIBILITY_NEEDS,
    SUPPORTED_DECISION_STATUSES as _CANONICAL_DECISION_STATUSES,
    SUPPORTED_HAZARDS as _CANONICAL_HAZARDS,
    SUPPORTED_LANGUAGES as _CANONICAL_LANGUAGES,
    SUPPORTED_RISK_LEVELS as _CANONICAL_RISK_LEVELS,
)


# ============================================================
# SUPPORTED VALUES
# ============================================================

SUPPORTED_LANGUAGES = list(_CANONICAL_LANGUAGES)


SUPPORTED_HAZARDS = list(_CANONICAL_HAZARDS)


SUPPORTED_RISK_LEVELS = list(_CANONICAL_RISK_LEVELS)


SUPPORTED_DECISION_STATUSES = list(_CANONICAL_DECISION_STATUSES)


SUPPORTED_ACCESSIBILITY_NEEDS = list(_CANONICAL_ACCESSIBILITY_NEEDS)


# ============================================================
# HAZARD SCHEMA
# ============================================================

HAZARD_OUTPUT_SCHEMA: Dict[str, Any] = {
    "type": "object",

    "additionalProperties": False,

    "required": [
        "type",
        "risk_score",
        "risk_level",
        "confidence",
        "message",
        "reasons",
    ],

    "properties": {

        "type": {
            "type": "string",
            "enum": SUPPORTED_HAZARDS,
        },

        "risk_score": {
            "type": "number",
            "minimum": 0,
            "maximum": 100,
        },

        "risk_level": {
            "type": "string",
            "enum": SUPPORTED_RISK_LEVELS,
        },

        "confidence": {
            "anyOf": [
                {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1,
                },
                {
                    "type": "null",
                },
            ],
        },

        "message": {
            "type": "string",
        },

        "reasons": {
            "type": "array",

            "items": {
                "type": "string",
            },

            "maxItems": 20,
        },
    },
}


# ============================================================
# FINAL DECISION SCHEMA
# ============================================================

FINAL_DECISION_SCHEMA: Dict[str, Any] = {
    "type": "object",

    "additionalProperties": False,

    "required": [
        "decision_status",
        "current_action",
        "backup_action",
        "accessibility_instructions",
    ],

    "properties": {

        "decision_status": {
            "type": "string",
            "enum": SUPPORTED_DECISION_STATUSES,
        },

        "current_action": {
            "type": "string",
        },

        "backup_action": {
            "type": "string",
        },

        "accessibility_instructions": {
            "type": "array",

            "items": {
                "type": "string",
            },

            "maxItems": 20,
        },
    },
}


# ============================================================
# MAIN ALERT SCHEMA
# ============================================================

ALERT_OUTPUT_SCHEMA: Dict[str, Any] = {
    "type": "object",

    "additionalProperties": False,

    "required": [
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
    ],

    "properties": {

        # ----------------------------------------------------
        # Metadata
        # ----------------------------------------------------

        "title": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200,
        },

        "zone_id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200,
        },

        "country": {
            "type": "string",
            "minLength": 1,
            "maxLength": 100,
        },

        "language": {
            "type": "string",
            "enum": SUPPORTED_LANGUAGES,
        },

        # ----------------------------------------------------
        # Human-readable explanation
        # ----------------------------------------------------

        "summary": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000,
        },

        "alert_message": {
            "type": "string",
            "minLength": 1,
            "maxLength": 4000,
        },

        # ----------------------------------------------------
        # Hazards
        # ----------------------------------------------------

        "hazards": {
            "type": "array",

            "items": HAZARD_OUTPUT_SCHEMA,

            "maxItems": 10,
        },

        # ----------------------------------------------------
        # Community evidence
        # ----------------------------------------------------

        "community_evidence_summary": {
            "type": "string",
            "maxLength": 2000,
        },

        # ----------------------------------------------------
        # Decision
        # ----------------------------------------------------

        "final_decision": FINAL_DECISION_SCHEMA,

        # ----------------------------------------------------
        # Accessibility
        # ----------------------------------------------------

        "accessibility_needs": {
            "type": "array",

            "items": {
                "type": "string",
                "enum": SUPPORTED_ACCESSIBILITY_NEEDS,
            },

            "maxItems": 4,
        },
    },
}


# ============================================================
# SCHEMA ACCESSOR
# ============================================================

def get_alert_output_schema() -> Dict[str, Any]:
    """
    Return the OpenAI Structured Output schema for MONJED
    emergency alerts.

    Returns:
        JSON Schema dictionary.
    """

    return ALERT_OUTPUT_SCHEMA