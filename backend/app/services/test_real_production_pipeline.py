import os
import pytest

if __name__ != "__main__" and not os.getenv("OPENAI_API_KEY", "").strip():
    pytest.skip(
        "Live production flood OpenAI/NASA smoke test requires OPENAI_API_KEY.",
        allow_module_level=True,
    )

"""
MONJED - Real Production Pipeline E2E Test

Executes the real production flood pipeline with:

    Production API
        |
        v
    Flood Intelligence
        |
        v
    Risk Engine
        |
        v
    Decision Engine
        |
        v
    Accessibility
        |
        v
    Assistance
        |
        v
    Situation Intelligence
        |
        v
    AI Adapter
        |
        v
    REAL GPT-5.6 Sol
        |
        v
    Validator
        |
        v
    Alert Normalizer
        |
        v
    Final MONJED Assessment

Safety:
    - OpenAI call is REAL.
    - Production pipeline logic is REAL.
    - SMS is NOT sent.
    - Voice is NOT sent.
    - Database writes are disabled.
    - Database reads are disabled.
    - Gemini is not used.
"""


from copy import deepcopy

from fastapi.testclient import TestClient

from backend.app.main import app


# ============================================================
# TEST CONFIGURATION
# ============================================================

ZONE_ID = "ZONE_REAL_PRODUCTION"

LATITUDE = 30.0444

LONGITUDE = 31.2357


FLOOD_PAYLOAD = {
    "zone_id": ZONE_ID,
    "country": "Egypt",
    "latitude": LATITUDE,
    "longitude": LONGITUDE,
    "rainfall_1h_mm": 0.0,
    "rainfall_24h_mm": 0.0,
}


# ============================================================
# RISK CONTRACT
# ============================================================


def _assert_risk_contract(response_data):
    assert "risk" in response_data

    risk = response_data["risk"]

    assert isinstance(
        risk,
        dict,
    )

    assert risk["hazard"] == "flood"

    assert risk["zone_id"] == ZONE_ID

    assert isinstance(
        risk["risk_score"],
        (int, float),
    )

    assert not isinstance(
        risk["risk_score"],
        bool,
    )

    assert 0 <= risk["risk_score"] <= 100

    assert risk["risk_level"] in {
        "low",
        "moderate",
        "high",
        "critical",
    }

    assert isinstance(
        risk["confidence"],
        (int, float),
    )

    assert not isinstance(
        risk["confidence"],
        bool,
    )

    assert 0 <= risk["confidence"] <= 1

    assert isinstance(
        risk["reasons"],
        list,
    )

    assert risk["evaluated_at"]


# ============================================================
# DECISION CONTRACT
# ============================================================


def _assert_decision_contract(response_data):
    assert "decision" in response_data

    decision = response_data["decision"]

    assert isinstance(
        decision,
        dict,
    )

    assert decision["hazard"] == "flood"

    assert decision["zone_id"] == ZONE_ID

    assert decision["decision_status"] in {
        "no_adjustment",
        "action_adjusted",
        "human_review_required",
    }

    assert isinstance(
        decision["notification_required"],
        bool,
    )

    assert isinstance(
        decision["current_action"],
        str,
    )

    assert isinstance(
        decision["backup_action"],
        str,
    )


# ============================================================
# ACCESSIBILITY CONTRACT
# ============================================================


def _assert_accessibility_contract(response_data):
    accessible_action = response_data.get(
        "accessible_action"
    )

    if accessible_action is None:
        return

    assert isinstance(
        accessible_action,
        dict,
    )

    assert (
        accessible_action["hazard"]
        == "flood"
    )

    assert (
        accessible_action["zone_id"]
        == ZONE_ID
    )

    assert isinstance(
        accessible_action[
            "accessibility_needs"
        ],
        list,
    )

    assert isinstance(
        accessible_action[
            "original_current_action"
        ],
        str,
    )

    assert isinstance(
        accessible_action[
            "original_backup_action"
        ],
        str,
    )

    assert isinstance(
        accessible_action[
            "adapted_current_action"
        ],
        str,
    )

    assert isinstance(
        accessible_action[
            "adapted_backup_action"
        ],
        str,
    )

    assert isinstance(
        accessible_action[
            "communication_requirements"
        ],
        list,
    )


# ============================================================
# ASSISTANCE CONTRACT
# ============================================================


def _assert_assistance_contract(response_data):
    assistance = response_data.get(
        "assistance_request"
    )

    if assistance is None:
        return

    assert isinstance(
        assistance,
        dict,
    )


# ============================================================
# AI ALERT CONTRACT
# ============================================================


def _assert_ai_alert_contract(response_data):
    """
    Validate the REAL OpenAI alert returned by
    the production AI pipeline.

    Important:
        The production AI alert does NOT require
        a top-level "summary" field.

        The current contract uses:
            - title
            - alert_message
            - hazards
            - final_decision
            - accessibility_needs
            - language
            - zone_id
            - country
    """

    assert "ai_alert" in response_data

    ai_alert = response_data["ai_alert"]

    assert isinstance(
        ai_alert,
        dict,
    )

    # --------------------------------------------------------
    # Metadata
    # --------------------------------------------------------

    assert (
        ai_alert["zone_id"]
        == ZONE_ID
    )

    assert (
        ai_alert["country"]
        == "Egypt"
    )

    assert (
        ai_alert["language"]
        == "en"
    )

    # --------------------------------------------------------
    # Title
    # --------------------------------------------------------

    assert isinstance(
        ai_alert["title"],
        str,
    )

    assert ai_alert["title"]

    # --------------------------------------------------------
    # Alert Message
    # --------------------------------------------------------

    assert isinstance(
        ai_alert["alert_message"],
        str,
    )

    assert ai_alert["alert_message"]

    # --------------------------------------------------------
    # Community Evidence Summary
    # --------------------------------------------------------

    if (
        "community_evidence_summary"
        in ai_alert
    ):
        assert isinstance(
            ai_alert[
                "community_evidence_summary"
            ],
            str,
        )

    # --------------------------------------------------------
    # Hazards
    # --------------------------------------------------------

    assert isinstance(
        ai_alert["hazards"],
        list,
    )

    assert len(
        ai_alert["hazards"]
    ) >= 1

    hazard = ai_alert["hazards"][0]

    assert isinstance(
        hazard,
        dict,
    )

    assert (
        hazard["type"]
        == "flood"
    )

    assert isinstance(
        hazard["risk_score"],
        (int, float),
    )

    assert not isinstance(
        hazard["risk_score"],
        bool,
    )

    assert 0 <= hazard["risk_score"] <= 100

    assert (
        hazard["risk_level"]
        in {
            "low",
            "moderate",
            "high",
            "critical",
        }
    )

    confidence = hazard.get(
        "confidence"
    )

    assert (
        confidence is None
        or (
            isinstance(
                confidence,
                (int, float),
            )
            and not isinstance(
                confidence,
                bool,
            )
            and 0 <= confidence <= 1
        )
    )

    assert isinstance(
        hazard["message"],
        str,
    )

    assert hazard["message"]

    # --------------------------------------------------------
    # Final Decision
    # --------------------------------------------------------

    assert (
        "final_decision"
        in ai_alert
    )

    final_decision = ai_alert[
        "final_decision"
    ]

    assert isinstance(
        final_decision,
        dict,
    )

    assert (
        final_decision[
            "decision_status"
        ]
        in {
            "no_adjustment",
            "action_adjusted",
            "human_review_required",
        }
    )

    assert isinstance(
        final_decision[
            "notification_required"
        ],
        bool,
    )

    assert isinstance(
        final_decision[
            "current_action"
        ],
        str,
    )

    assert isinstance(
        final_decision[
            "backup_action"
        ],
        str,
    )

    assert isinstance(
        final_decision[
            "accessibility_instructions"
        ],
        list,
    )


# ============================================================
# DATABASE READ PROTECTION
# ============================================================


def _disable_database_reads(monkeypatch):
    """
    Prevent the production pipeline from trying to contact
    MongoDB while keeping all actual production logic intact.

    This is a test boundary only.
    """

    import backend.app.routers.pipeline as pipeline

    # --------------------------------------------------------
    # Possible direct report-store access
    # --------------------------------------------------------

    try:
        import backend.app.services.community_report_store as report_store

        if hasattr(
            report_store,
            "get_recent_reports",
        ):
            monkeypatch.setattr(
                report_store,
                "get_recent_reports",
                lambda *args, **kwargs: [],
            )

    except ImportError:
        pass

    # --------------------------------------------------------
    # Pipeline-level report retrieval
    # --------------------------------------------------------

    for function_name in (
        "get_recent_reports",
        "_get_recent_reports",
        "load_recent_reports",
        "_load_recent_reports",
    ):
        if hasattr(
            pipeline,
            function_name,
        ):
            monkeypatch.setattr(
                pipeline,
                function_name,
                lambda *args, **kwargs: [],
            )


# ============================================================
# NOTIFICATION PROTECTION
# ============================================================


def _disable_delivery(monkeypatch):
    """
    Prevent SMS / Voice side effects.

    Dashboard delivery is represented as test-only.
    """

    import backend.app.routers.pipeline as pipeline

    def fake_dispatch_alert(
        *,
        alert,
        sms_recipients=None,
    ):
        return {
            "dashboard": {
                "success": True,
                "test_mode": True,
            },
            "sms": [],
            "voice": {
                "success": False,
                "test_mode": True,
                "sent": False,
            },
            "notification_required": bool(
                alert.get(
                    "notification_required",
                    False,
                )
            ),
        }

    monkeypatch.setattr(
        pipeline,
        "dispatch_alert",
        fake_dispatch_alert,
    )


# ============================================================
# DATABASE WRITE PROTECTION
# ============================================================


def _disable_database_writes(monkeypatch):
    """
    Prevent alert persistence.

    OpenAI and all AI production logic remain real.
    """

    import backend.app.routers.pipeline as pipeline

    def fake_create_alert(
        *,
        alert_data,
        delivery_result,
    ):
        return {
            "success": True,
            "test_mode": True,
        }

    monkeypatch.setattr(
        pipeline,
        "create_alert",
        fake_create_alert,
    )


# ============================================================
# REAL PRODUCTION PIPELINE
# ============================================================


def test_real_production_flood_pipeline_with_openai(
    monkeypatch,
):
    """
    Execute:

        POST /pipeline/flood

    using the real production pipeline and real OpenAI.

    External side effects are disabled only at their boundaries.
    """

    # --------------------------------------------------------
    # Protect external side effects
    # --------------------------------------------------------

    _disable_database_reads(
        monkeypatch
    )

    _disable_database_writes(
        monkeypatch
    )

    _disable_delivery(
        monkeypatch
    )

    # --------------------------------------------------------
    # Create real FastAPI client
    # --------------------------------------------------------

    client = TestClient(app)

    original_payload = deepcopy(
        FLOOD_PAYLOAD
    )

    # --------------------------------------------------------
    # REAL PRODUCTION REQUEST
    # --------------------------------------------------------

    response = client.post(
        "/pipeline/flood",
        json=FLOOD_PAYLOAD,
    )

    # --------------------------------------------------------
    # HTTP CONTRACT
    # --------------------------------------------------------

    assert response.status_code == 200, (
        "Production flood pipeline failed:\n"
        f"status={response.status_code}\n"
        f"body={response.text}"
    )

    response_data = response.json()

    assert isinstance(
        response_data,
        dict,
    )

    # --------------------------------------------------------
    # RISK ENGINE
    # --------------------------------------------------------

    _assert_risk_contract(
        response_data
    )

    # --------------------------------------------------------
    # DECISION ENGINE
    # --------------------------------------------------------

    _assert_decision_contract(
        response_data
    )

    # --------------------------------------------------------
    # ACCESSIBILITY
    # --------------------------------------------------------

    _assert_accessibility_contract(
        response_data
    )

    # --------------------------------------------------------
    # ASSISTANCE
    # --------------------------------------------------------

    _assert_assistance_contract(
        response_data
    )

    # --------------------------------------------------------
    # REAL OPENAI OUTPUT
    # --------------------------------------------------------

    _assert_ai_alert_contract(
        response_data
    )

    # ========================================================
    # SOURCE-OF-TRUTH PROTECTION
    # ========================================================

    backend_risk = response_data[
        "risk"
    ]

    ai_alert = response_data[
        "ai_alert"
    ]

    ai_hazard = ai_alert[
        "hazards"
    ][0]

    # --------------------------------------------------------
    # Hazard
    # --------------------------------------------------------

    assert (
        ai_hazard["type"]
        == backend_risk["hazard"]
    )

    # --------------------------------------------------------
    # Risk Score
    # --------------------------------------------------------

    assert (
        ai_hazard["risk_score"]
        == backend_risk["risk_score"]
    )

    # --------------------------------------------------------
    # Risk Level
    # --------------------------------------------------------

    assert (
        ai_hazard["risk_level"]
        == backend_risk["risk_level"]
    )

    # --------------------------------------------------------
    # Confidence
    # --------------------------------------------------------

    assert (
        ai_hazard["confidence"]
        == backend_risk["confidence"]
    )

    # ========================================================
    # DECISION PROTECTION
    # ========================================================

    backend_decision = response_data[
        "decision"
    ]

    ai_decision = ai_alert[
        "final_decision"
    ]

    assert (
        ai_decision[
            "decision_status"
        ]
        == backend_decision[
            "decision_status"
        ]
    )

    assert (
        ai_decision[
            "notification_required"
        ]
        == backend_decision[
            "notification_required"
        ]
    )

    assert (
        ai_decision[
            "current_action"
        ]
        == backend_decision[
            "current_action"
        ]
    )

    assert (
        ai_decision[
            "backup_action"
        ]
        == backend_decision[
            "backup_action"
        ]
    )

    assert (
        ai_decision[
            "accessibility_instructions"
        ]
        == backend_decision.get(
            "accessibility_instructions",
            [],
        )
    )

    # ========================================================
    # ACCESSIBILITY SOURCE OF TRUTH
    # ========================================================

    if (
        "accessibility_needs"
        in ai_alert
    ):
        expected_needs = (
            response_data
            .get(
                "accessible_action"
            )
        )

        if expected_needs is not None:
            assert (
                ai_alert[
                    "accessibility_needs"
                ]
                == expected_needs[
                    "accessibility_needs"
                ]
            )

    # ========================================================
    # DELIVERY SAFETY
    # ========================================================

    delivery = response_data.get(
        "delivery"
    )

    if delivery is not None:

        assert (
            delivery.get("sms", [])
            == []
        )

        voice = delivery.get(
            "voice",
            {},
        )

        assert (
            voice.get("sent")
            is False
        )

        assert (
            voice.get("test_mode")
            is True
        )

    # ========================================================
    # REQUEST IMMUTABILITY
    # ========================================================

    assert (
        FLOOD_PAYLOAD
        == original_payload
    )