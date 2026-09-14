"""
MONJED - Multi-Source Risk Integration Test

Pipeline:

USGS
NASA POWER
GDACS
   |
   v
Intelligence Aggregator
   |
   v
Evidence Correlation
   |
   v
Risk Evidence
   |
   v
Risk Engine
   |
   v
Risk Assessment

This test verifies integration only.

It does NOT:
- modify risk scores
- generate alerts
- call generative AI
- send notifications
"""


from datetime import datetime, timedelta, timezone

from backend.app.services.intelligence.intelligence_aggregator import (
    IntelligenceAggregator,
)

from backend.app.services.intelligence.risk_evidence import (
    build_risk_evidence_from_groups,
    filter_evidence_by_hazard,
)

from backend.app.services.intelligence.risk_intelligence_adapter import (
    build_risk_features,
)

from backend.app.services.intelligence.intelligence_schema import (
    IntelligenceDataset,
    IntelligenceEvent,
)

from AI.risk_engine.scoring import (
    calculate_earthquake_score,
    calculate_flood_score,
)


# ============================================================
# HELPERS
# ============================================================


def assert_true(
    condition,
    message,
):

    if not condition:

        raise AssertionError(
            message
        )


def assert_equal(
    actual,
    expected,
    message,
):

    if actual != expected:

        raise AssertionError(
            f"{message}: expected {expected}, got {actual}"
        )


# ============================================================
# TEST DATA
# ============================================================


def build_earthquake_dataset():

    now = datetime.now(
        timezone.utc
    )

    events = [

        IntelligenceEvent(
            event_id="usgs_eq_001",
            source="USGS",
            hazard_type="earthquake",
            title="Earthquake",
            latitude=-0.10,
            longitude=37.90,
            magnitude=5.8,
            magnitude_type="mw",
            depth_km=10.0,
            event_time=now,
        ),

        IntelligenceEvent(
            event_id="usgs_eq_002",
            source="USGS",
            hazard_type="earthquake",
            title="Earthquake",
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

    ]

    return IntelligenceDataset(
        source="USGS",
        source_type="earthquake_catalog",
        hazard_type="earthquake",
        retrieved_at=now,
        event_count=len(events),
        events=events,
    )


def build_gdacs_earthquake_dataset():

    now = datetime.now(
        timezone.utc
    )

    events = [

        IntelligenceEvent(
            event_id="gdacs_eq_001",
            source="GDACS",
            hazard_type="earthquake",
            title="GDACS Earthquake Event",
            latitude=-0.12,
            longitude=37.91,
            magnitude=5.7,
            magnitude_type="mw",
            depth_km=12.0,
            event_time=(
                now
                - timedelta(hours=1)
            ),
        ),

    ]

    return IntelligenceDataset(
        source="GDACS",
        source_type="disaster_event_catalog",
        hazard_type="earthquake",
        retrieved_at=now,
        event_count=len(events),
        events=events,
    )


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
            event_id=f"nasa_rain_{index + 1}",
            source="NASA_POWER",
            hazard_type="weather",
            title="Rainfall Observation",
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
# CORRELATION TEST
# ============================================================


def test_multi_source_correlation():

    aggregator = IntelligenceAggregator()

    usgs = build_earthquake_dataset()

    gdacs = (
        build_gdacs_earthquake_dataset()
    )

    correlation = (
        aggregator.correlation.correlate(
            [
                usgs,
                gdacs,
            ]
        )
    )

    assert_true(
        len(correlation) >= 1,
        "USGS and GDACS should produce a correlated group.",
    )

    evidence = (
        build_risk_evidence_from_groups(
            correlation
        )
    )

    earthquake_evidence = (
        filter_evidence_by_hazard(
            evidence,
            "earthquake",
        )
    )

    assert_true(
        len(earthquake_evidence) >= 1,
        "Earthquake evidence should exist.",
    )

    corroborated = [

        item

        for item in earthquake_evidence

        if item["corroborated"]

    ]

    assert_true(
        len(corroborated) >= 1,
        "Earthquake evidence should be corroborated by multiple sources.",
    )

    sources = corroborated[0]["sources"]

    assert_true(
        "USGS" in sources,
        "USGS must be present in corroborating sources.",
    )

    assert_true(
        "GDACS" in sources,
        "GDACS must be present in corroborating sources.",
    )

    print(
        "PASS: USGS + GDACS Corroboration"
    )


# ============================================================
# EARTHQUAKE RISK TEST
# ============================================================


def test_earthquake_risk():

    dataset = build_earthquake_dataset()

    features = build_risk_features(
        dataset
    )

    result = calculate_earthquake_score(
        features
    )

    assert_true(
        0 <= result["score"] <= 100,
        "Earthquake score must be between 0 and 100.",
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

    print(
        "PASS: Earthquake Risk Calculation"
    )


# ============================================================
# FLOOD RISK TEST
# ============================================================


def test_flood_risk():

    dataset = build_flood_dataset()

    features = build_risk_features(
        dataset
    )

    result = calculate_flood_score(
        features
    )

    assert_true(
        0 <= result["score"] <= 100,
        "Flood score must be between 0 and 100.",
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

    print(
        "PASS: Flood Risk Calculation"
    )


# ============================================================
# RISK / EVIDENCE SEPARATION TEST
# ============================================================


def test_evidence_does_not_modify_score():

    dataset = build_earthquake_dataset()

    features = build_risk_features(
        dataset
    )

    score_before = (
        calculate_earthquake_score(
            features
        )
    )

    correlated_group = {

        "correlation_id":
            "corr_test",

        "event_count":
            2,

        "sources":
            [
                "USGS",
                "GDACS",
            ],

        "hazard_types":
            [
                "earthquake",
            ],

        "event_ids":
            [
                "usgs_eq_001",
                "gdacs_eq_001",
            ],

        "events":
            [],

    }

    evidence = build_risk_evidence_from_groups(
        [
            correlated_group
        ]
    )

    score_after = (
        calculate_earthquake_score(
            features
        )
    )

    assert_equal(
        score_before["score"],
        score_after["score"],
        "Risk score must remain unchanged by evidence metadata.",
    )

    assert_true(
        evidence[0]["corroborated"],
        "Evidence should be marked as corroborated.",
    )

    print(
        "PASS: Evidence / Risk Separation"
    )


# ============================================================
# RUN
# ============================================================


if __name__ == "__main__":

    print(
        """
========================================
MONJED MULTI-SOURCE RISK TEST
========================================
"""
    )

    test_multi_source_correlation()

    test_earthquake_risk()

    test_flood_risk()

    test_evidence_does_not_modify_score()

    print(
        """
========================================
PASS: Multi-Source Risk Integration is working.
========================================
"""
    )