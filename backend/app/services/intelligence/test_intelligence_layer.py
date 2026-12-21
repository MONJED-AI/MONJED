from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
import pytest

_requires_live_network = pytest.mark.skipif(
    os.getenv("RUN_LIVE_NETWORK_TESTS", "").strip().lower() not in {"1", "true", "yes"},
    reason="Live external USGS/NASA POWER API test; set RUN_LIVE_NETWORK_TESTS=1 to run.",
)

from app.services.intelligence.gdacs import GDACSSource
from app.services.intelligence.intelligence_aggregator import (
    IntelligenceAggregator,
)
from app.services.intelligence.intelligence_schema import (
    IntelligenceDataset,
    IntelligenceEvent,
)
from app.services.intelligence.evidence_correlation import (
    EvidenceCorrelation,
)
from app.services.intelligence.nasa_power import (
    NASAPowerWeatherSource,
)
from app.services.intelligence.source_registry import (
    IntelligenceSourceRegistry,
)
from app.services.intelligence.usgs_earthquake import (
    USGSEarthquakeSource,
)


def test_source_registry() -> None:
    registry = IntelligenceSourceRegistry()

    sources = registry.list_sources()

    assert "USGS" in sources
    assert "NASA_POWER" in sources
    assert "GDACS" in sources

    usgs = registry.get("USGS")
    nasa = registry.get("NASA_POWER")
    gdacs = registry.get("GDACS")

    assert isinstance(usgs, USGSEarthquakeSource)
    assert isinstance(nasa, NASAPowerWeatherSource)
    assert isinstance(gdacs, GDACSSource)

    print("PASS: Source Registry")


@_requires_live_network
def test_usgs_collection() -> None:
    aggregator = IntelligenceAggregator()

    datasets = aggregator.collect(
        source_names=["USGS"],
        fetch_kwargs_by_source={
            "USGS": {
                "min_magnitude": 4.0,
                "limit": 10,
            },
        },
    )

    assert len(datasets) == 1

    dataset = datasets[0]

    assert isinstance(dataset, IntelligenceDataset)
    assert dataset.source == "USGS"
    assert dataset.source_type == "earthquake_catalog"
    assert dataset.hazard_type == "earthquake"
    assert dataset.event_count >= 0
    assert isinstance(dataset.events, list)

    print("PASS: USGS Collection")


@_requires_live_network
def test_nasa_power_collection() -> None:
    aggregator = IntelligenceAggregator()

    starttime = datetime(
        2026,
        9,
        1,
        tzinfo=timezone.utc,
    )

    endtime = datetime(
        2026,
        9,
        3,
        tzinfo=timezone.utc,
    )

    datasets = aggregator.collect(
        source_names=["NASA_POWER"],
        fetch_kwargs_by_source={
            "NASA_POWER": {
                "latitude": 1.2921,
                "longitude": 36.8219,
                "starttime": starttime,
                "endtime": endtime,
            },
        },
    )

    assert len(datasets) == 1

    dataset = datasets[0]

    assert isinstance(dataset, IntelligenceDataset)
    assert dataset.source == "NASA_POWER"
    assert dataset.source_type == "meteorological_observation"
    assert dataset.hazard_type == "weather"
    assert dataset.event_count >= 0
    assert isinstance(dataset.events, list)

    if dataset.events:
        event_data = dataset.events[0].model_dump()

        expected_fields = {
            "precipitation_mm",
            "temperature_c",
            "relative_humidity_percent",
            "wind_speed_mps",
            "wind_direction_degrees",
            "surface_pressure_kpa",
        }

        assert expected_fields.intersection(
            event_data.keys()
        )

    print("PASS: NASA POWER Collection")


def test_gdacs_collection() -> None:
    aggregator = IntelligenceAggregator()

    endtime = datetime.now(timezone.utc)
    starttime = endtime - timedelta(days=7)

    datasets = aggregator.collect(
        source_names=["GDACS"],
        fetch_kwargs_by_source={
            "GDACS": {
                "starttime": starttime,
                "endtime": endtime,
                "limit": 100,
            },
        },
    )

    assert len(datasets) == 1

    dataset = datasets[0]

    assert isinstance(dataset, IntelligenceDataset)
    assert dataset.source == "GDACS"
    assert dataset.source_type == "disaster_event_catalog"
    assert dataset.event_count >= 0
    assert isinstance(dataset.events, list)

    if dataset.events:
        for event in dataset.events:
            event_data = event.model_dump()

            assert event_data["source"] == "GDACS"
            assert event_data["hazard_type"]

    print("PASS: GDACS Collection")


@_requires_live_network
def test_combined_collection() -> None:
    aggregator = IntelligenceAggregator()

    datasets = aggregator.collect(
        source_names=["USGS"],
        fetch_kwargs_by_source={
            "USGS": {
                "min_magnitude": 4.0,
                "limit": 10,
            },
        },
    )

    assert len(datasets) == 1

    combined = aggregator.combine(datasets)

    assert combined["dataset_count"] == 1
    assert combined["total_event_count"] >= 0
    assert len(combined["sources"]) == 1
    assert combined["sources"][0]["source"] == "USGS"

    print("PASS: Combined Collection")


@_requires_live_network
def test_intelligence_risk_separation() -> None:
    aggregator = IntelligenceAggregator()

    datasets = aggregator.collect(
        source_names=[
            "USGS",
            "GDACS",
        ],
        fetch_kwargs_by_source={
            "USGS": {
                "min_magnitude": 4.0,
                "limit": 5,
            },
            "GDACS": {
                "starttime": (
                    datetime.now(timezone.utc)
                    - timedelta(days=7)
                ),
                "endtime": datetime.now(timezone.utc),
                "limit": 100,
            },
        },
    )

    combined = aggregator.combine(datasets)

    assert "risk_score" not in combined
    assert "risk_level" not in combined
    assert "confidence" not in combined

    for dataset in datasets:
        data = dataset.model_dump()

        assert "risk_score" not in data
        assert "risk_level" not in data

    print("PASS: Intelligence/Risk separation")


@_requires_live_network
def test_multi_source_collection() -> None:
    aggregator = IntelligenceAggregator()

    nasa_starttime = datetime(
        2026,
        9,
        1,
        tzinfo=timezone.utc,
    )

    nasa_endtime = datetime(
        2026,
        9,
        3,
        tzinfo=timezone.utc,
    )

    gdacs_endtime = datetime.now(timezone.utc)

    gdacs_starttime = (
        gdacs_endtime - timedelta(days=7)
    )

    datasets = aggregator.collect(
        source_names=[
            "USGS",
            "NASA_POWER",
            "GDACS",
        ],
        fetch_kwargs_by_source={
            "USGS": {
                "min_magnitude": 4.0,
                "limit": 5,
            },
            "NASA_POWER": {
                "latitude": 1.2921,
                "longitude": 36.8219,
                "starttime": nasa_starttime,
                "endtime": nasa_endtime,
            },
            "GDACS": {
                "starttime": gdacs_starttime,
                "endtime": gdacs_endtime,
                "limit": 100,
            },
        },
    )

    assert len(datasets) == 3

    sources = {
        dataset.source
        for dataset in datasets
    }

    assert "USGS" in sources
    assert "NASA_POWER" in sources
    assert "GDACS" in sources

    combined = aggregator.combine(datasets)

    assert combined["dataset_count"] == 3
    assert combined["total_event_count"] >= 0
    assert len(combined["sources"]) == 3

    combined_sources = {
        source["source"]
        for source in combined["sources"]
    }

    assert combined_sources == {
        "USGS",
        "NASA_POWER",
        "GDACS",
    }

    print("PASS: Multi-Source Collection")


@_requires_live_network
def test_collect_one() -> None:
    aggregator = IntelligenceAggregator()

    dataset = aggregator.collect_one(
        "USGS",
        min_magnitude=4.0,
        limit=5,
    )

    assert isinstance(dataset, IntelligenceDataset)
    assert dataset.source == "USGS"
    assert dataset.source_type == "earthquake_catalog"

    print("PASS: Single-Source Collection")


@_requires_live_network
def test_dataset_timestamps() -> None:
    aggregator = IntelligenceAggregator()

    dataset = aggregator.collect_one(
        "USGS",
        min_magnitude=4.0,
        limit=5,
    )

    assert dataset.retrieved_at is not None
    assert dataset.retrieved_at.tzinfo is not None
    assert dataset.retrieved_at.utcoffset() is not None

    print("PASS: Dataset Timestamp")


def build_test_event(
    *,
    event_id: str,
    source: str,
    hazard_type: str,
    latitude: float,
    longitude: float,
    event_time: datetime,
) -> IntelligenceEvent:
    return IntelligenceEvent(
        event_id=event_id,
        source=source,
        hazard_type=hazard_type,
        title="Test disaster event",
        latitude=latitude,
        longitude=longitude,
        event_time=event_time,
    )


def build_test_dataset(
    *,
    source: str,
    events: list[IntelligenceEvent],
) -> IntelligenceDataset:
    hazard_types = {
        event.hazard_type
        for event in events
    }

    if len(hazard_types) == 1:
        hazard_type = next(iter(hazard_types))
    else:
        hazard_type = "multi_hazard"

    return IntelligenceDataset(
        source=source,
        source_type="test_dataset",
        hazard_type=hazard_type,
        retrieved_at=datetime.now(timezone.utc),
        event_count=len(events),
        events=events,
    )


def test_evidence_correlation_positive() -> None:
    event_time = datetime(
        2026,
        9,
        13,
        10,
        0,
        tzinfo=timezone.utc,
    )

    usgs_event = build_test_event(
        event_id="USGS_TEST_001",
        source="USGS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time,
    )

    gdacs_event = build_test_event(
        event_id="GDACS_TEST_001",
        source="GDACS",
        hazard_type="earthquake",
        latitude=1.3000,
        longitude=36.8300,
        event_time=event_time + timedelta(
            minutes=30
        ),
    )

    usgs_dataset = build_test_dataset(
        source="USGS",
        events=[usgs_event],
    )

    gdacs_dataset = build_test_dataset(
        source="GDACS",
        events=[gdacs_event],
    )

    correlation = EvidenceCorrelation(
        max_distance_km=100.0,
        max_time_difference_hours=24.0,
    )

    groups = correlation.correlate(
        [
            usgs_dataset,
            gdacs_dataset,
        ]
    )

    assert len(groups) == 1

    group = groups[0]

    assert group["event_count"] == 2
    assert "USGS" in group["sources"]
    assert "GDACS" in group["sources"]
    assert "earthquake" in group["hazard_types"]

    assert "USGS_TEST_001" in group["event_ids"]
    assert "GDACS_TEST_001" in group["event_ids"]

    print("PASS: Evidence Correlation Positive")


def test_evidence_correlation_different_hazard() -> None:
    event_time = datetime(
        2026,
        9,
        13,
        10,
        0,
        tzinfo=timezone.utc,
    )

    earthquake_event = build_test_event(
        event_id="USGS_TEST_002",
        source="USGS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time,
    )

    flood_event = build_test_event(
        event_id="GDACS_TEST_002",
        source="GDACS",
        hazard_type="flood",
        latitude=1.3000,
        longitude=36.8300,
        event_time=event_time,
    )

    datasets = [
        build_test_dataset(
            source="USGS",
            events=[earthquake_event],
        ),
        build_test_dataset(
            source="GDACS",
            events=[flood_event],
        ),
    ]

    correlation = EvidenceCorrelation()

    groups = correlation.correlate(datasets)

    assert groups == []

    print("PASS: Different Hazard Separation")


def test_evidence_correlation_far_distance() -> None:
    event_time = datetime(
        2026,
        9,
        13,
        10,
        0,
        tzinfo=timezone.utc,
    )

    event_a = build_test_event(
        event_id="USGS_TEST_003",
        source="USGS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time,
    )

    event_b = build_test_event(
        event_id="GDACS_TEST_003",
        source="GDACS",
        hazard_type="earthquake",
        latitude=35.6762,
        longitude=139.6503,
        event_time=event_time,
    )

    datasets = [
        build_test_dataset(
            source="USGS",
            events=[event_a],
        ),
        build_test_dataset(
            source="GDACS",
            events=[event_b],
        ),
    ]

    correlation = EvidenceCorrelation(
        max_distance_km=100.0,
        max_time_difference_hours=24.0,
    )

    groups = correlation.correlate(datasets)

    assert groups == []

    print("PASS: Geographic Separation")


def test_evidence_correlation_time_separation() -> None:
    event_time = datetime(
        2026,
        9,
        13,
        10,
        0,
        tzinfo=timezone.utc,
    )

    event_a = build_test_event(
        event_id="USGS_TEST_004",
        source="USGS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time,
    )

    event_b = build_test_event(
        event_id="GDACS_TEST_004",
        source="GDACS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time + timedelta(
            days=5
        ),
    )

    datasets = [
        build_test_dataset(
            source="USGS",
            events=[event_a],
        ),
        build_test_dataset(
            source="GDACS",
            events=[event_b],
        ),
    ]

    correlation = EvidenceCorrelation(
        max_distance_km=100.0,
        max_time_difference_hours=24.0,
    )

    groups = correlation.correlate(datasets)

    assert groups == []

    print("PASS: Temporal Separation")


def test_evidence_correlation_does_not_calculate_risk() -> None:
    event_time = datetime(
        2026,
        9,
        13,
        10,
        0,
        tzinfo=timezone.utc,
    )

    event_a = build_test_event(
        event_id="USGS_TEST_005",
        source="USGS",
        hazard_type="earthquake",
        latitude=1.2921,
        longitude=36.8219,
        event_time=event_time,
    )

    event_b = build_test_event(
        event_id="GDACS_TEST_005",
        source="GDACS",
        hazard_type="earthquake",
        latitude=1.3000,
        longitude=36.8300,
        event_time=event_time,
    )

    datasets = [
        build_test_dataset(
            source="USGS",
            events=[event_a],
        ),
        build_test_dataset(
            source="GDACS",
            events=[event_b],
        ),
    ]

    correlation = EvidenceCorrelation()

    groups = correlation.correlate(datasets)

    assert len(groups) == 1

    group = groups[0]

    assert "risk_score" not in group
    assert "risk_level" not in group
    assert "confidence" not in group

    print("PASS: Correlation/Risk Separation")


@_requires_live_network
def test_collect_and_correlate() -> None:
    """
    Verify the complete intelligence integration path:

    Sources
        ↓
    Collection
        ↓
    Normalization
        ↓
    Evidence Correlation
    """

    aggregator = IntelligenceAggregator()

    nasa_starttime = datetime(
        2026,
        9,
        1,
        tzinfo=timezone.utc,
    )

    nasa_endtime = datetime(
        2026,
        9,
        3,
        tzinfo=timezone.utc,
    )

    gdacs_endtime = datetime.now(timezone.utc)

    gdacs_starttime = (
        gdacs_endtime - timedelta(days=7)
    )

    result = aggregator.collect_and_correlate(
        source_names=[
            "USGS",
            "NASA_POWER",
            "GDACS",
        ],
        fetch_kwargs_by_source={
            "USGS": {
                "min_magnitude": 4.0,
                "limit": 5,
            },
            "NASA_POWER": {
                "latitude": 1.2921,
                "longitude": 36.8219,
                "starttime": nasa_starttime,
                "endtime": nasa_endtime,
            },
            "GDACS": {
                "starttime": gdacs_starttime,
                "endtime": gdacs_endtime,
                "limit": 100,
            },
        },
    )

    assert isinstance(result, dict)

    assert "datasets" in result
    assert "correlated_evidence" in result

    datasets = result["datasets"]
    correlated_evidence = result["correlated_evidence"]

    assert isinstance(datasets, list)
    assert isinstance(correlated_evidence, list)

    assert len(datasets) == 3

    sources = {
        dataset.source
        for dataset in datasets
    }

    assert sources == {
        "USGS",
        "NASA_POWER",
        "GDACS",
    }

    for group in correlated_evidence:
        assert "correlation_id" in group
        assert "event_count" in group
        assert "sources" in group
        assert "hazard_types" in group
        assert "event_ids" in group
        assert "events" in group

        assert "risk_score" not in group
        assert "risk_level" not in group
        assert "confidence" not in group

    print("PASS: Collect and Correlate Integration")


def main() -> None:
    print("Running MONJED Intelligence Layer tests...")

    test_source_registry()
    test_usgs_collection()
    test_nasa_power_collection()
    test_gdacs_collection()
    test_combined_collection()
    test_intelligence_risk_separation()
    test_multi_source_collection()
    test_collect_one()
    test_dataset_timestamps()

    test_evidence_correlation_positive()
    test_evidence_correlation_different_hazard()
    test_evidence_correlation_far_distance()
    test_evidence_correlation_time_separation()
    test_evidence_correlation_does_not_calculate_risk()

    test_collect_and_correlate()

    print()
    print("PASS: MONJED Intelligence Layer is working.")


if __name__ == "__main__":
    main()