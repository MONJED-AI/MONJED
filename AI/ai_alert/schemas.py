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


# ============================================================
# SUPPORTED VALUES
# ============================================================

SUPPORTED_LANGUAGES = [
    "en",
    "ar",
    "fr",
    "sw",
]


SUPPORTED_HAZARDS = [
    "flood",
    "earthquake",
]


SUPPORTED_RISK_LEVELS = [
    "low",
    "moderate",
    "high",
    "critical",
]


SUPPORTED_DECISION_STATUSES = [
    "no_adjustment",
    "action_adjusted",
    "human_review_required",
]


SUPPORTED_ACCESSIBILITY_NEEDS = [
    "mobility",
    "visual",
    "hearing",
    "cognitive",
]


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