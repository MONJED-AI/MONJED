"""
MONJED - Risk Engine Intelligence Integration Test

Tests:

IntelligenceDataset
        ↓
Risk Intelligence Adapter
        ↓
Risk Engine
        ↓
scoring.py
        ↓
Risk Assessment

This test does NOT:
- call external APIs
- generate alerts
- call generative AI
- send notifications
"""

from datetime import datetime, timedelta, timezone

from backend.app.services.intelligence.intelligence_schema import (
    IntelligenceDataset,
    IntelligenceEvent,
)

from AI.risk_engine.engine import (
    evaluate_earthquake_risk_from_intelligence,
    evaluate_flood_risk_from_intelligence,
)


# ============================================================
# HELPERS
# ============================================================


def assert_equal(
    actual,
    expected,
    message,
):
    if actual != expected:
        raise AssertionError(
            f"{message}: expected {expected}, got {actual}"
        )


def assert_true(
    condition,
    message,
):
    if not condition:
        raise AssertionError(
            message
        )


# ============================================================
# EARTHQUAKE DATASET
# ============================================================


def build_earthquake_dataset():

    now = datetime.now(
        timezone.utc
    )

    events = [

        IntelligenceEvent(
            event_id="eq_test_001",
            source="USGS",
            hazard_type="earthquake",
            title="Test Earthquake 1",
            latitude=-0.10,
            longitude=37.90,
            magnitude=5.8,
            magnitude_type="mw",
            depth_km=10.0,
            event_time=now,
        ),

        IntelligenceEvent(
            event_id="eq_test_002",
            source="USGS",
            hazard_type="earthquake",
            title="Test Earthquake 2",
            latitude=-0.20,
            longitude=37.80,
            magnitude=4.8,
            magnitude_type="mw",
            depth_km=20.0,
            event_time=(
                now
                - timedelta(days=2)
            ),
        ),

        IntelligenceEvent(
            event_id="eq_test_003",
            source="USGS",
            hazard_type="earthquake",
            title="Test Earthquake 3",
            latitude=-0.30,
            longitude=37.70,
            magnitude=3.8,
            magnitude_type="ml",
            depth_km=30.0,
            event_time=(
                now
                - timedelta(days=10)
            ),
        ),

    ]

    return IntelligenceDataset(
        source="USGS",
        source_type="earthquake_catalog",
        hazard_type="earthquake",
        retrieved_at=now,
        event_count=len(events),
        events=events,
    )


# ============================================================
# FLOOD DATASET
# ============================================================


def build_flood_dataset():

    now = datetime.now(
        timezone.utc
    )

    rainfall_values = [
        10.0,
        20.0,
        30.0,
        40.0,
        50.0,
    ]

    events = []

    for index, rainfall in enumerate(
        rainfall_values
    ):

        event = IntelligenceEvent(
            event_id=f"rain_test_{index + 1}",
            source="NASA_POWER",
            hazard_type="weather",
            title="Test Rainfall Observation",
            latitude=-0.02,
            longitude=37.90,
            event_time=(
                now
                - timedelta(
                    days=len(rainfall_values)
                    - index
                    - 1
                )
            ),
        )

        event.precipitation_mm = rainfall

        events.append(
            event
        )

    return IntelligenceDataset(
        source="NASA_POWER",
        source_type="weather_observation",
        hazard_type="weather",
        retrieved_at=now,
        event_count=len(events),
        events=events,
    )


# ============================================================
# EARTHQUAKE TEST
# ============================================================


def test_earthquake_risk():

    dataset = (
        build_earthquake_dataset()
    )

    result = (
        evaluate_earthquake_risk_from_intelligence(
            dataset,
            country="Kenya",
        )
    )

    assert_equal(
        result["hazard"],
        "earthquake",
        "Earthquake hazard",
    )

    assert_equal(
        result["country"],
        "Kenya",
        "Earthquake country",
    )

    assert_equal(
        result["data_source"],
        "USGS",
        "Earthquake data source",
    )

    assert_true(
        result["data_available"],
        "Earthquake data should be available.",
    )

    assert_true(
        0 <= result["risk_score"] <= 100,
        "Earthquake risk score must be between 0 and 100.",
    )

    assert_true(
        result["risk_level"]
        in {
            "low",
            "moderate",
            "high",
            "critical",
        },
        "Invalid earthquake risk level.",
    )

    assert_true(
        0 <= result["confidence"] <= 1,
        "Earthquake confidence must be between 0 and 1.",
    )

    assert_equal(
        result["features"]["earthquake_count"],
        3,
        "Earthquake feature count",
    )

    assert_equal(
        result["features"]["max_magnitude"],
        5.8,
        "Earthquake max magnitude",
    )

    print(
        "PASS: Earthquake Risk Engine"
    )


# ============================================================
# FLOOD TEST
# ============================================================


def test_flood_risk():

    dataset = (
        build_flood_dataset()
    )

    result = (
        evaluate_flood_risk_from_intelligence(
            dataset,
            country="Kenya",
        )
    )

    assert_equal(
        result["hazard"],
        "flood",
        "Flood hazard",
    )

    assert_equal(
        result["country"],
        "Kenya",
        "Flood country",
    )

    assert_equal(
        result["data_source"],
        "NASA_POWER",
        "Flood data source",
    )

    assert_true(
        result["data_available"],
        "Flood data should be available.",
    )

    assert_true(
        0 <= result["risk_score"] <= 100,
        "Flood risk score must be between 0 and 100.",
    )

    assert_true(
        result["risk_level"]
        in {
            "low",
            "moderate",
            "high",
            "critical",
        },
        "Invalid flood risk level.",
    )

    assert_true(
        0 <= result["confidence"] <= 1,
        "Flood confidence must be between 0 and 1.",
    )

    assert_equal(
        result["features"]["days_analyzed"],
        5,
        "Flood days analyzed",
    )

    assert_equal(
        result["features"]["cumulative_rainfall"],
        150.0,
        "Flood cumulative rainfall",
    )

    print(
        "PASS: Flood Risk Engine"
    )


# ============================================================
# RUN
# ============================================================


if __name__ == "__main__":

    print(
        """
========================================
MONJED RISK ENGINE INTELLIGENCE TEST
========================================
"""
    )

    test_earthquake_risk()

    test_flood_risk()

    print(
        """
========================================
PASS: Risk Engine Intelligence Integration is working.
========================================
"""
    )