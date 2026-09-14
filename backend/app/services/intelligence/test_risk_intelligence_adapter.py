"""
MONJED - Risk Intelligence Adapter Tests

Tests:

IntelligenceDataset
        |
        v
Risk Intelligence Adapter
        |
        v
Risk Engine Features

This test does NOT:
- calculate risk scores
- generate alerts
- call generative AI
- send notifications
"""

from datetime import datetime, timedelta, timezone

from AI.risk_engine.scoring import (
    calculate_earthquake_score,
    calculate_flood_score,
)

from .intelligence_schema import (
    IntelligenceDataset,
    IntelligenceEvent,
)

from .risk_intelligence_adapter import (
    extract_earthquake_features_from_intelligence,
    extract_flood_features_from_intelligence,
    build_risk_features,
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
# EARTHQUAKE DATA
# ============================================================


def build_earthquake_dataset():

    now = datetime.now(
        timezone.utc
    )

    events = [

        IntelligenceEvent(
            event_id="eq_001",
            source="USGS",
            hazard_type="earthquake",
            title="Earthquake 1",
            latitude=-0.10,
            longitude=37.90,
            magnitude=5.5,
            magnitude_type="mw",
            depth_km=10.0,
            event_time=now,
        ),

        IntelligenceEvent(
            event_id="eq_002",
            source="USGS",
            hazard_type="earthquake",
            title="Earthquake 2",
            latitude=-0.20,
            longitude=37.80,
            magnitude=4.5,
            magnitude_type="mw",
            depth_km=20.0,
            event_time=now - timedelta(days=2),
        ),

        IntelligenceEvent(
            event_id="eq_003",
            source="USGS",
            hazard_type="earthquake",
            title="Earthquake 3",
            latitude=-0.30,
            longitude=37.70,
            magnitude=3.5,
            magnitude_type="ml",
            depth_km=30.0,
            event_time=now - timedelta(days=10),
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
# FLOOD DATA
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

        events.append(
            IntelligenceEvent(
                event_id=f"rain_{index + 1}",
                source="NASA_POWER",
                hazard_type="weather",
                title="Rainfall Observation",
                latitude=-0.02,
                longitude=37.90,
                event_time=(
                    now
                    - timedelta(
                        days=len(rainfall_values) - index - 1
                    )
                ),
            )
        )

        # Store the NASA POWER measurement as an
        # additional field supported by IntelligenceEvent.
        events[-1].precipitation_mm = rainfall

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


def test_earthquake_adapter():

    dataset = build_earthquake_dataset()

    features = (
        extract_earthquake_features_from_intelligence(
            dataset
        )
    )

    assert_equal(
        features["earthquake_count"],
        3,
        "Earthquake count",
    )

    assert_equal(
        features["max_magnitude"],
        5.5,
        "Maximum magnitude",
    )

    assert_equal(
        features["average_magnitude"],
        4.5,
        "Average magnitude",
    )

    assert_equal(
        features["average_depth"],
        20.0,
        "Average depth",
    )

    # Current adapter counts timestamped events.
    assert_equal(
        features["recent_activity"],
        3,
        "Recent activity",
    )

    scoring_result = calculate_earthquake_score(
        features
    )

    assert_true(
        0 <= scoring_result["score"] <= 100,
        "Earthquake score must be between 0 and 100.",
    )

    print(
        "PASS: Earthquake Adapter"
    )


# ============================================================
# FLOOD TEST
# ============================================================


def test_flood_adapter():

    dataset = build_flood_dataset()

    features = (
        extract_flood_features_from_intelligence(
            dataset
        )
    )

    assert_equal(
        features["average_daily_rainfall"],
        30.0,
        "Average daily rainfall",
    )

    assert_equal(
        features["recent_daily_rainfall"],
        40.0,
        "Recent daily rainfall",
    )

    assert_equal(
        features["cumulative_rainfall"],
        150.0,
        "Cumulative rainfall",
    )

    assert_equal(
        features["days_analyzed"],
        5,
        "Days analyzed",
    )

    assert_true(
        features["data_available"],
        "Flood data should be available.",
    )

    scoring_result = calculate_flood_score(
        features
    )

    assert_true(
        0 <= scoring_result["score"] <= 100,
        "Flood score must be between 0 and 100.",
    )

    print(
        "PASS: Flood Adapter"
    )


# ============================================================
# GENERIC ADAPTER TEST
# ============================================================


def test_generic_adapter():

    earthquake_dataset = (
        build_earthquake_dataset()
    )

    flood_dataset = (
        build_flood_dataset()
    )

    earthquake_features = build_risk_features(
        earthquake_dataset
    )

    flood_features = build_risk_features(
        flood_dataset
    )

    assert_equal(
        earthquake_features["earthquake_count"],
        3,
        "Generic earthquake adapter",
    )

    assert_equal(
        flood_features["days_analyzed"],
        5,
        "Generic flood adapter",
    )

    print(
        "PASS: Generic Risk Adapter"
    )


# ============================================================
# RUN
# ============================================================


if __name__ == "__main__":

    print(
        """
========================================
MONJED RISK INTELLIGENCE ADAPTER TEST
========================================
"""
    )

    test_earthquake_adapter()

    test_flood_adapter()

    test_generic_adapter()

    print(
        """
========================================
PASS: Risk Intelligence Adapter is working.
========================================
"""
    )