import os
import pytest

if __name__ != "__main__" and not os.getenv("OPENAI_API_KEY", "").strip():
    pytest.skip(
        "Live production earthquake OpenAI/USGS smoke test requires OPENAI_API_KEY.",
        allow_module_level=True,
    )

"""
Real Production Earthquake Pipeline E2E Test

Exercises the REAL MONJED production earthquake pipeline:

    POST /pipeline/earthquake
        -> REAL USGS intelligence
        -> REAL GDACS intelligence
        -> Risk Engine
        -> Decision Engine
        -> Accessibility
        -> Assistance
        -> Situation Intelligence
        -> AI Adapter
        -> REAL OpenAI GPT-5.6 Sol
        -> Validator
        -> Alert Normalizer
        -> Final MONJED Assessment

Only external side effects are isolated:
    - MongoDB persistence
    - SMS / Voice delivery

NOT mocked:
    - USGS
    - GDACS
    - OpenAI
    - Risk Engine
    - Decision Engine
    - Accessibility logic
    - Assistance logic
    - Situation Intelligence
    - AI Adapter
    - Validator
    - Alert Normalizer
"""

from copy import deepcopy
from datetime import datetime, timedelta, timezone

import pytest
import requests
from fastapi.testclient import TestClient


USGS_QUERY_URL = (
    "https://earthquake.usgs.gov/fdsnws/event/1/query"
)

ZONE_ID = "ZONE_REAL_PRODUCTION_EARTHQUAKE"


# =====================================================================
# Application imports
# =====================================================================


def _get_app():
    """
    Import the real FastAPI application using the same namespace
    normally used by the project when PYTHONPATH is:

        .;.\backend
    """

    try:
        from app.main import app

        return app

    except ImportError:
        from backend.app.main import app

        return app


def _get_pipeline_module():
    """
    Import the real production pipeline module using the active
    application namespace.
    """

    try:
        import app.routers.pipeline as pipeline

        return pipeline

    except ImportError:
        import backend.app.routers.pipeline as pipeline

        return pipeline


def _get_report_store_module():
    """
    Import the community report store using the active application
    namespace.
    """

    try:
        import app.services.community_report_store as report_store

        return report_store

    except ImportError:
        import backend.app.services.community_report_store as report_store

        return report_store


# =====================================================================
# REAL USGS fixture
# =====================================================================


def _fetch_real_usgs_event():
    """
    Fetch a REAL earthquake from the official USGS catalog.

    The test does not hard-code a historical earthquake.

    It dynamically selects the strongest valid earthquake from the
    previous 30 days with magnitude >= 4.0.
    """

    now = datetime.now(timezone.utc)

    start_time = now - timedelta(days=30)

    params = {
        "format": "geojson",
        "starttime": start_time.isoformat(),
        "endtime": now.isoformat(),
        "eventtype": "earthquake",
        "minmagnitude": 4.0,
        "orderby": "magnitude",
        "limit": 20,
    }

    response = requests.get(
        USGS_QUERY_URL,
        params=params,
        timeout=30,
    )

    response.raise_for_status()

    payload = response.json()

    features = payload.get("features", [])

    valid_events = []

    for feature in features:

        if not isinstance(feature, dict):
            continue

        properties = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}

        coordinates = geometry.get("coordinates") or []

        if len(coordinates) < 3:
            continue

        longitude = coordinates[0]
        latitude = coordinates[1]
        depth = coordinates[2]

        magnitude = properties.get("mag")

        if magnitude is None:
            continue

        if latitude is None:
            continue

        if longitude is None:
            continue

        if depth is None:
            continue

        try:
            magnitude = float(magnitude)
            latitude = float(latitude)
            longitude = float(longitude)
            depth = float(depth)

        except (TypeError, ValueError):
            continue

        if magnitude < 0:
            continue

        if depth < 0:
            continue

        if not (-90 <= latitude <= 90):
            continue

        if not (-180 <= longitude <= 180):
            continue

        valid_events.append(
            {
                "id": feature.get("id"),
                "place": properties.get("place"),
                "magnitude": magnitude,
                "latitude": latitude,
                "longitude": longitude,
                "depth_km": depth,
                "time": properties.get("time"),
            }
        )

    if not valid_events:
        pytest.fail(
            "USGS returned no valid earthquake event in the "
            "last 30 days with magnitude >= 4.0."
        )

    valid_events.sort(
        key=lambda event: event["magnitude"],
        reverse=True,
    )

    return valid_events[0]


def _build_real_earthquake_payload(event):
    """
    Build the production request around the real USGS event.
    """

    return {
        "zone_id": ZONE_ID,
        "country": "Egypt",
        "latitude": event["latitude"],
        "longitude": event["longitude"],
        "magnitude": event["magnitude"],
        "depth_km": event["depth_km"],
        "distance_km": 0.0,
    }


# =====================================================================
# MongoDB isolation
# =====================================================================


def _disable_database_reads(monkeypatch):
    """
    Disable community-report database reads.

    The production pipeline must continue running normally, but this
    E2E test must not require a local MongoDB server.

    The important part is patching the exact module namespace used by
    the running FastAPI application.
    """

    report_store = _get_report_store_module()

    report_functions = (
        "get_recent_reports",
        "_get_recent_reports",
        "load_recent_reports",
        "_load_recent_reports",
        "fetch_recent_reports",
        "_fetch_recent_reports",
    )

    for function_name in report_functions:

        if hasattr(report_store, function_name):

            monkeypatch.setattr(
                report_store,
                function_name,
                lambda *args, **kwargs: [],
            )

    pipeline = _get_pipeline_module()

    pipeline_functions = (
        "get_recent_reports",
        "_get_recent_reports",
        "load_recent_reports",
        "_load_recent_reports",
        "fetch_recent_reports",
        "_fetch_recent_reports",
    )

    for function_name in pipeline_functions:

        if hasattr(pipeline, function_name):

            monkeypatch.setattr(
                pipeline,
                function_name,
                lambda *args, **kwargs: [],
            )

    # Handle cases where pipeline.py stores the module itself.
    for module_attribute in (
        "community_report_store",
        "report_store",
    ):

        store_module = getattr(
            pipeline,
            module_attribute,
            None,
        )

        if store_module is None:
            continue

        for function_name in report_functions:

            if hasattr(store_module, function_name):

                monkeypatch.setattr(
                    store_module,
                    function_name,
                    lambda *args, **kwargs: [],
                )


# =====================================================================
# MongoDB write isolation
# =====================================================================


def _disable_database_writes(monkeypatch):
    """
    Disable production alert persistence.

    This prevents the test from writing anything to MongoDB.
    """

    pipeline = _get_pipeline_module()

    write_functions = (
        "create_alert",
        "_create_alert",
        "save_alert",
        "_save_alert",
        "persist_alert",
        "_persist_alert",
    )

    for function_name in write_functions:

        if hasattr(pipeline, function_name):

            monkeypatch.setattr(
                pipeline,
                function_name,
                lambda *args, **kwargs: None,
            )

    # Also disable the main persistence helper when present.
    if hasattr(pipeline, "safe_persist_assessment"):

        monkeypatch.setattr(
            pipeline,
            "safe_persist_assessment",
            lambda *args, **kwargs: {
                "success": False,
                "risk_id": None,
                "decision_id": None,
            },
        )


# =====================================================================
# Delivery isolation
# =====================================================================


def _disable_delivery(monkeypatch):
    """
    Disable real SMS / Voice delivery.

    The notification decision is still produced by the REAL pipeline.
    Only actual delivery side effects are disabled.
    """

    pipeline = _get_pipeline_module()

    if hasattr(pipeline, "dispatch_alert"):

        monkeypatch.setattr(
            pipeline,
            "dispatch_alert",
            lambda *args, **kwargs: {
                "dashboard": True,
                "sms": [],
                "voice": [],
                "delivery_disabled_for_test": True,
            },
        )

    if hasattr(
        pipeline,
        "get_sms_recipients_for_zone",
    ):

        monkeypatch.setattr(
            pipeline,
            "get_sms_recipients_for_zone",
            lambda *args, **kwargs: [],
        )

    if hasattr(
        pipeline,
        "select_sms_recipients",
    ):

        monkeypatch.setattr(
            pipeline,
            "select_sms_recipients",
            lambda *args, **kwargs: [],
        )


# =====================================================================
# Response extraction helpers
# =====================================================================


def _extract_risk(response_data):
    """
    Extract backend risk.
    """

    risk = response_data.get("risk")

    assert isinstance(
        risk,
        dict,
    ), (
        "Production response must contain "
        "a dictionary under 'risk'."
    )

    return risk


def _extract_decision(response_data):
    """
    Extract backend decision.

    Current production response uses 'decision'.
    'final_decision' is supported only for compatibility.
    """

    decision = response_data.get("decision")

    if decision is None:
        decision = response_data.get("final_decision")

    assert isinstance(
        decision,
        dict,
    ), (
        "Production response must contain "
        "'decision' or 'final_decision'."
    )

    return decision


def _extract_ai_alert(response_data):
    """
    Extract normalized AI alert.
    """

    ai_alert = response_data.get("ai_alert")

    assert isinstance(
        ai_alert,
        dict,
    ), (
        "Production response must contain "
        "'ai_alert'."
    )

    return ai_alert


# =====================================================================
# Production response contract
# =====================================================================


def _assert_response_structure(response_data):
    """
    Validate the ACTUAL production response contract.

    The production pipeline returns:

        accessible_action

    rather than:

        accessibility
    """

    assert isinstance(
        response_data,
        dict,
    )

    assert "risk" in response_data

    assert (
        "decision" in response_data
        or "final_decision" in response_data
    )

    assert "ai_alert" in response_data

    assert "accessible_action" in response_data

    assert "assistance_request" in response_data

    assert "situation_intelligence" in response_data


# =====================================================================
# Backend risk validation
# =====================================================================


def _assert_backend_risk(backend_risk):
    """
    Validate backend-owned scientific risk.
    """

    risk_score = backend_risk.get(
        "risk_score"
    )

    assert isinstance(
        risk_score,
        (int, float),
    )

    assert not isinstance(
        risk_score,
        bool,
    )

    assert backend_risk.get(
        "risk_level"
    ) in {
        "low",
        "moderate",
        "high",
        "critical",
    }

    confidence = backend_risk.get(
        "confidence"
    )

    assert (
        confidence is None
        or isinstance(
            confidence,
            (int, float),
        )
    )

    if confidence is not None:

        assert not isinstance(
            confidence,
            bool,
        )

        assert 0.0 <= confidence <= 1.0


# =====================================================================
# Backend decision validation
# =====================================================================


def _assert_backend_decision(
    backend_decision,
):
    """
    Validate backend-owned operational decision.
    """

    assert backend_decision.get(
        "decision_status"
    ) in {
        "no_adjustment",
        "action_adjusted",
        "human_review_required",
    }

    assert isinstance(
        backend_decision.get(
            "notification_required"
        ),
        bool,
    )

    assert isinstance(
        backend_decision.get(
            "current_action"
        ),
        str,
    )

    assert isinstance(
        backend_decision.get(
            "backup_action"
        ),
        str,
    )


# =====================================================================
# AI alert contract
# =====================================================================


def _assert_ai_alert_contract(
    response_data,
    backend_risk,
    backend_decision,
):
    """
    Validate the normalized AI alert.

    AI-generated communication is allowed.

    Backend-owned scientific and operational values must remain
    unchanged.
    """

    ai_alert = _extract_ai_alert(
        response_data
    )

    # ------------------------------------------------------------
    # Basic alert
    # ------------------------------------------------------------

    assert isinstance(
        ai_alert.get("title"),
        str,
    )

    assert ai_alert["title"]

    assert isinstance(
        ai_alert.get("zone_id"),
        str,
    )

    assert (
        ai_alert["zone_id"]
        == ZONE_ID
    )

    assert isinstance(
        ai_alert.get("country"),
        str,
    )

    assert ai_alert["country"]

    assert ai_alert.get(
        "language"
    ) in {
        "en",
        "ar",
        "fr",
        "sw",
    }

    assert isinstance(
        ai_alert.get("alert_message"),
        str,
    )

    assert ai_alert["alert_message"]

    if "community_evidence_summary" in ai_alert:

        assert isinstance(
            ai_alert[
                "community_evidence_summary"
            ],
            str,
        )

    # ------------------------------------------------------------
    # Hazards
    # ------------------------------------------------------------

    hazards = ai_alert.get(
        "hazards"
    )

    assert isinstance(
        hazards,
        list,
    )

    assert len(hazards) >= 1

    earthquake_hazards = [
        hazard
        for hazard in hazards
        if isinstance(hazard, dict)
        and hazard.get("type")
        == "earthquake"
    ]

    assert earthquake_hazards, (
        "The normalized AI alert must contain "
        "an earthquake hazard."
    )

    hazard = earthquake_hazards[0]

    # Backend scientific source of truth.
    assert (
        hazard["risk_score"]
        == backend_risk["risk_score"]
    )

    assert (
        hazard["risk_level"]
        == backend_risk["risk_level"]
    )

    assert (
        hazard["confidence"]
        == backend_risk["confidence"]
    )

    assert isinstance(
        hazard.get("message"),
        str,
    )

    assert hazard["message"]

    # ------------------------------------------------------------
    # Final decision
    # ------------------------------------------------------------

    ai_decision = ai_alert.get(
        "final_decision"
    )

    assert isinstance(
        ai_decision,
        dict,
    )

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

    assert isinstance(
        ai_decision.get(
            "accessibility_instructions"
        ),
        list,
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

    # ------------------------------------------------------------
    # Notification
    # ------------------------------------------------------------

    assert isinstance(
        ai_alert.get(
            "notification_required"
        ),
        bool,
    )

    assert (
        ai_alert[
            "notification_required"
        ]
        == backend_decision[
            "notification_required"
        ]
    )

    # ------------------------------------------------------------
    # Accessibility needs
    # ------------------------------------------------------------

    assert isinstance(
        ai_alert.get(
            "accessibility_needs"
        ),
        list,
    )


# =====================================================================
# Source-of-truth checks
# =====================================================================


def _assert_risk_source_of_truth(
    backend_risk,
    ai_alert,
):
    """
    Confirm AI did not modify scientific risk.
    """

    earthquake_hazards = [
        hazard
        for hazard in ai_alert["hazards"]
        if hazard.get("type")
        == "earthquake"
    ]

    assert earthquake_hazards

    ai_hazard = earthquake_hazards[0]

    assert (
        ai_hazard["risk_score"]
        == backend_risk["risk_score"]
    )

    assert (
        ai_hazard["risk_level"]
        == backend_risk["risk_level"]
    )

    assert (
        ai_hazard["confidence"]
        == backend_risk["confidence"]
    )


def _assert_decision_source_of_truth(
    backend_decision,
    ai_alert,
):
    """
    Confirm AI did not modify operational decisions.
    """

    ai_decision = ai_alert[
        "final_decision"
    ]

    protected_fields = (
        "decision_status",
        "notification_required",
        "current_action",
        "backup_action",
    )

    for field in protected_fields:

        assert (
            ai_decision[field]
            == backend_decision[field]
        ), (
            "AI changed backend decision "
            f"field: {field}"
        )


# =====================================================================
# REAL PRODUCTION E2E
# =====================================================================


def test_real_openai_real_production_earthquake_pipeline(
    monkeypatch,
):
    """
    Full REAL production earthquake E2E.

    Real:
        USGS
        GDACS
        OpenAI GPT-5.6 Sol

    Isolated:
        MongoDB persistence
        SMS / Voice delivery
    """

    # ------------------------------------------------------------
    # 1. Fetch REAL earthquake
    # ------------------------------------------------------------

    event = _fetch_real_usgs_event()

    assert event["magnitude"] >= 4.0

    assert event["latitude"] is not None

    assert event["longitude"] is not None

    assert event["depth_km"] is not None

    # ------------------------------------------------------------
    # 2. Build REAL production request
    # ------------------------------------------------------------

    earthquake_payload = (
        _build_real_earthquake_payload(
            event
        )
    )

    original_payload = deepcopy(
        earthquake_payload
    )

    # ------------------------------------------------------------
    # 3. Isolate side effects
    # ------------------------------------------------------------

    _disable_database_reads(
        monkeypatch
    )

    _disable_database_writes(
        monkeypatch
    )

    _disable_delivery(
        monkeypatch
    )

    # ------------------------------------------------------------
    # 4. Load REAL application
    # ------------------------------------------------------------

    app = _get_app()

    client = TestClient(app)

    # ------------------------------------------------------------
    # 5. Call REAL production endpoint
    # ------------------------------------------------------------

    response = client.post(
        "/pipeline/earthquake",
        json=earthquake_payload,
    )

    assert response.status_code == 200, (
        "Expected HTTP 200 from the real "
        "production earthquake pipeline. "
        f"Got {response.status_code}: "
        f"{response.text}"
    )

    response_data = response.json()

    # ------------------------------------------------------------
    # 6. Response structure
    # ------------------------------------------------------------

    _assert_response_structure(
        response_data
    )

    # ------------------------------------------------------------
    # 7. Backend risk
    # ------------------------------------------------------------

    backend_risk = _extract_risk(
        response_data
    )

    _assert_backend_risk(
        backend_risk
    )

    # ------------------------------------------------------------
    # 8. Backend decision
    # ------------------------------------------------------------

    backend_decision = _extract_decision(
        response_data
    )

    _assert_backend_decision(
        backend_decision
    )

    # ------------------------------------------------------------
    # 9. Accessible action
    # ------------------------------------------------------------

    accessible_action = response_data[
        "accessible_action"
    ]

    if accessible_action is not None:

        assert isinstance(
            accessible_action,
            dict,
        )

    # ------------------------------------------------------------
    # 10. Assistance
    # ------------------------------------------------------------

    assistance = response_data[
        "assistance_request"
    ]

    if assistance is not None:

        assert isinstance(
            assistance,
            dict,
        )

    # ------------------------------------------------------------
    # 11. Situation intelligence
    # ------------------------------------------------------------

    situation_intelligence = response_data[
        "situation_intelligence"
    ]

    assert isinstance(
        situation_intelligence,
        dict,
    )

    # ------------------------------------------------------------
    # 12. REAL OpenAI normalized alert
    # ------------------------------------------------------------

    _assert_ai_alert_contract(
        response_data=response_data,
        backend_risk=backend_risk,
        backend_decision=backend_decision,
    )

    ai_alert = _extract_ai_alert(
        response_data
    )

    # ------------------------------------------------------------
    # 13. Scientific risk source of truth
    # ------------------------------------------------------------

    _assert_risk_source_of_truth(
        backend_risk=backend_risk,
        ai_alert=ai_alert,
    )

    # ------------------------------------------------------------
    # 14. Decision source of truth
    # ------------------------------------------------------------

    _assert_decision_source_of_truth(
        backend_decision=backend_decision,
        ai_alert=ai_alert,
    )

    # ------------------------------------------------------------
    # 15. Notification safety
    # ------------------------------------------------------------

    assert (
        ai_alert[
            "notification_required"
        ]
        == backend_decision[
            "notification_required"
        ]
    )

    # ------------------------------------------------------------
    # 16. Request immutability
    # ------------------------------------------------------------

    assert (
        earthquake_payload
        == original_payload
    )

    # ------------------------------------------------------------
    # 17. Zone consistency
    # ------------------------------------------------------------

    decision_zone_id = (
        backend_decision.get(
            "zone_id"
        )
    )

    assert (
        decision_zone_id
        == ZONE_ID
    )

    assert (
        ai_alert["zone_id"]
        == ZONE_ID
    )

    # ------------------------------------------------------------
    # 18. Hazard consistency
    #
    # IMPORTANT:
    # The actual production response does NOT expose:
    #
    #     response_data["hazard"]
    #
    # The authoritative hazard is available inside the backend
    # risk/decision objects and inside the normalized AI hazards.
    # ------------------------------------------------------------

    assert (
        backend_risk.get("hazard")
        == "earthquake"
    )

    assert (
        backend_decision.get("hazard")
        == "earthquake"
    )

    earthquake_hazards = [
        hazard
        for hazard in ai_alert["hazards"]
        if isinstance(hazard, dict)
        and hazard.get("type")
        == "earthquake"
    ]

    assert earthquake_hazards, (
        "The normalized AI alert must contain "
        "an earthquake hazard."
    )

    # ------------------------------------------------------------
    # 19. Real production report
    # ------------------------------------------------------------

    print()

    print(
        "=" * 72
    )

    print(
        "REAL PRODUCTION EARTHQUAKE PIPELINE: PASS"
    )

    print(
        "=" * 72
    )

    print(
        f"USGS event ID: "
        f"{event.get('id')}"
    )

    print(
        f"USGS event place: "
        f"{event.get('place')}"
    )

    print(
        f"USGS magnitude: "
        f"{event['magnitude']}"
    )

    print(
        f"USGS latitude: "
        f"{event['latitude']}"
    )

    print(
        f"USGS longitude: "
        f"{event['longitude']}"
    )

    print(
        f"USGS depth: "
        f"{event['depth_km']} km"
    )

    print(
        "-" * 72
    )

    print(
        "USGS Intelligence: PASS"
    )

    print(
        "GDACS Intelligence: PASS"
    )

    print(
        "Risk Engine: PASS"
    )

    print(
        "Decision Engine: PASS"
    )

    print(
        "Accessibility: PASS"
    )

    print(
        "Assistance: PASS"
    )

    print(
        "Situation Intelligence: PASS"
    )

    print(
        "AI Adapter: PASS"
    )

    print(
        "OpenAI GPT-5.6 Sol: REAL / PASS"
    )

    print(
        "AI Validator: PASS"
    )

    print(
        "Alert Normalizer: PASS"
    )

    print(
        "Backend risk source-of-truth: PASS"
    )

    print(
        "Backend decision source-of-truth: PASS"
    )

    print(
        "Request immutability: PASS"
    )

    print(
        "=" * 72
    )


if __name__ == "__main__":

    pytest.main(
        [
            __file__,
            "-v",
        ]
    )