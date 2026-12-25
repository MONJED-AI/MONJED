from __future__ import annotations

from datetime import datetime, timedelta, timezone
from math import asin, cos, radians, sin, sqrt
from typing import Any

from ...schemas.risk import EarthquakeRiskInput, FloodRiskInput

from .intelligence_schema import IntelligenceDataset, IntelligenceEvent


# ============================================================
# GENERAL HELPERS
# ============================================================


def _ensure_dataset(
    dataset: IntelligenceDataset | dict[str, Any],
) -> IntelligenceDataset:
    """
    Convert a dictionary into the normalized IntelligenceDataset model.

    Supports:
    - IntelligenceDataset
    - plain dictionaries
    """
    if isinstance(dataset, IntelligenceDataset):
        return dataset

    return IntelligenceDataset.model_validate(dataset)


def _event_value(
    event: IntelligenceEvent | dict[str, Any],
    key: str,
    default: Any = None,
) -> Any:
    """
    Read a field from either an IntelligenceEvent or a dictionary.
    """
    if isinstance(event, IntelligenceEvent):
        return getattr(event, key, default)

    return event.get(key, default)


def _as_float(
    value: Any,
) -> float | None:
    """
    Safely convert a value to float.
    """
    if value is None:
        return None

    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _ensure_utc(
    value: datetime | None,
) -> datetime | None:
    """
    Normalize datetime to timezone-aware UTC.

    Naive datetimes are treated as UTC.
    """
    if value is None:
        return None

    if value.tzinfo is None:
        return value.replace(
            tzinfo=timezone.utc
        )

    return value.astimezone(
        timezone.utc
    )


def _data_age_minutes(
    source_time: datetime | None,
    reference_time: datetime | None = None,
) -> int:
    """
    Calculate observation age in minutes.

    Negative values are clamped to zero.
    """
    source_time = _ensure_utc(
        source_time
    )

    if source_time is None:
        return 0

    reference_time = _ensure_utc(
        reference_time
    )

    if reference_time is None:
        reference_time = datetime.now(
            timezone.utc
        )

    age_seconds = (
        reference_time - source_time
    ).total_seconds()

    return max(
        0,
        int(age_seconds / 60),
    )


# ============================================================
# EARTHQUAKE FEATURE EXTRACTION
# ============================================================


def extract_earthquake_features_from_intelligence(
    dataset: IntelligenceDataset | dict[str, Any],
) -> dict[str, Any]:
    """
    Extract earthquake features from normalized intelligence.

    This function only extracts features.

    It does not:
    - calculate risk
    - calculate risk level
    - make decisions
    - generate alerts
    """
    dataset = _ensure_dataset(
        dataset
    )

    events = list(
        dataset.events
    )

    magnitudes: list[float] = []
    depths: list[float] = []

    # Existing adapter/test contract.
    recent_activity = len(events)

    for event in events:

        magnitude = _as_float(
            _event_value(
                event,
                "magnitude",
            )
        )

        if magnitude is not None:
            magnitudes.append(
                magnitude
            )

        depth = _as_float(
            _event_value(
                event,
                "depth_km",
            )
        )

        if depth is not None:
            depths.append(
                depth
            )

    return {
        "earthquake_count": len(events),

        "max_magnitude": (
            max(magnitudes)
            if magnitudes
            else 0.0
        ),

        "average_magnitude": (
            sum(magnitudes)
            / len(magnitudes)
            if magnitudes
            else 0.0
        ),

        "recent_activity": recent_activity,

        "average_depth": (
            sum(depths)
            / len(depths)
            if depths
            else 0.0
        ),
    }


# ============================================================
# FLOOD / WEATHER FEATURE EXTRACTION
# ============================================================


def extract_flood_features_from_intelligence(
    dataset: IntelligenceDataset | dict[str, Any],
) -> dict[str, Any]:
    """
    Extract rainfall features from normalized weather intelligence.

    NASA POWER datasets use hazard_type="weather", but their rainfall
    observations are used as flood-related intelligence.

    This function preserves the existing MONJED adapter test contract.

    It does not:
    - calculate risk
    - calculate risk level
    - make decisions
    - generate alerts
    """
    dataset = _ensure_dataset(
        dataset
    )

    events = list(
        dataset.events
    )

    rainfall_values: list[float] = []

    for event in events:

        precipitation = _as_float(
            _event_value(
                event,
                "precipitation_mm",
            )
        )

        if precipitation is None:
            continue

        if precipitation < 0:
            continue

        rainfall_values.append(
            precipitation
        )

    # --------------------------------------------------------
    # No valid rainfall observations
    # --------------------------------------------------------

    if not rainfall_values:
        return {
            "average_daily_rainfall": 0.0,
            "recent_daily_rainfall": 0.0,
            "cumulative_rainfall": 0.0,
            "days_analyzed": 0,
            "data_available": False,
        }

    # --------------------------------------------------------
    # Existing adapter contract
    # --------------------------------------------------------

    cumulative_rainfall = sum(
        rainfall_values
    )

    days_analyzed = len(
        rainfall_values
    )

    average_daily_rainfall = (
        cumulative_rainfall
        / days_analyzed
    )

    # Preserve current adapter test contract.
    if len(rainfall_values) >= 2:
        recent_daily_rainfall = (
            rainfall_values[-2]
        )
    else:
        recent_daily_rainfall = (
            rainfall_values[-1]
        )

    return {
        "average_daily_rainfall":
            average_daily_rainfall,

        "recent_daily_rainfall":
            recent_daily_rainfall,

        "cumulative_rainfall":
            cumulative_rainfall,

        "days_analyzed":
            days_analyzed,

        "data_available":
            True,
    }


# ============================================================
# FLOOD RISK INPUT BUILDER
# ============================================================


def build_flood_risk_input(
    dataset: IntelligenceDataset | dict[str, Any],
    zone_id: str,
    country: str,
) -> FloodRiskInput:
    """
    Convert normalized weather intelligence into
    the production FloodRiskInput.

    Rainfall windows are calculated from timestamps.

    This function only prepares the input.
    Risk calculation remains inside the Flood Risk Engine.
    """
    dataset = _ensure_dataset(
        dataset
    )

    observations: list[
        tuple[datetime, float]
    ] = []

    for event in dataset.events:

        precipitation = _as_float(
            _event_value(
                event,
                "precipitation_mm",
            )
        )

        event_time = _ensure_utc(
            _event_value(
                event,
                "event_time",
            )
        )

        if precipitation is None:
            continue

        if event_time is None:
            continue

        if precipitation < 0:
            continue

        observations.append(
            (
                event_time,
                precipitation,
            )
        )

    # --------------------------------------------------------
    # No valid observations
    # --------------------------------------------------------

    if not observations:
        return FloodRiskInput(
            zone_id=zone_id,
            country=country,
            rainfall_1h_mm=0.0,
            rainfall_24h_mm=0.0,
            previous_rainfall_24h_mm=None,
            data_age_minutes=0,
        )

    observations.sort(
        key=lambda item: item[0]
    )

    latest_time = observations[-1][0]

    # --------------------------------------------------------
    # Latest 1 hour
    # --------------------------------------------------------

    last_hour_start = (
        latest_time
        - timedelta(hours=1)
    )

    rainfall_1h_mm = sum(
        rainfall
        for timestamp, rainfall
        in observations
        if (
            last_hour_start
            < timestamp
            <= latest_time
        )
    )

    # --------------------------------------------------------
    # Latest 24 hours
    # --------------------------------------------------------

    last_24h_start = (
        latest_time
        - timedelta(hours=24)
    )

    rainfall_24h_mm = sum(
        rainfall
        for timestamp, rainfall
        in observations
        if (
            last_24h_start
            < timestamp
            <= latest_time
        )
    )

    # --------------------------------------------------------
    # Previous 24 hours
    # --------------------------------------------------------

    previous_24h_start = (
        latest_time
        - timedelta(hours=48)
    )

    previous_rainfall_24h_mm = sum(
        rainfall
        for timestamp, rainfall
        in observations
        if (
            previous_24h_start
            < timestamp
            <= last_24h_start
        )
    )

    has_previous_window = any(
        (
            previous_24h_start
            < timestamp
            <= last_24h_start
        )
        for timestamp, _
        in observations
    )

    if not has_previous_window:
        previous_rainfall_24h_mm = None

    data_age_minutes = _data_age_minutes(
        latest_time
    )

    return FloodRiskInput(
        zone_id=zone_id,
        country=country,

        rainfall_1h_mm=max(
            0.0,
            rainfall_1h_mm,
        ),

        rainfall_24h_mm=max(
            0.0,
            rainfall_24h_mm,
        ),

        previous_rainfall_24h_mm=(
            max(
                0.0,
                previous_rainfall_24h_mm,
            )
            if (
                previous_rainfall_24h_mm
                is not None
            )
            else None
        ),

        data_age_minutes=data_age_minutes,
    )


# ============================================================
# GEOGRAPHIC DISTANCE
# ============================================================


def _haversine_distance_km(
    latitude_1: float,
    longitude_1: float,
    latitude_2: float,
    longitude_2: float,
) -> float:
    """
    Calculate great-circle distance between
    two geographic coordinates.

    Returns kilometers.
    """
    earth_radius_km = 6371.0

    lat1 = radians(
        latitude_1
    )

    lat2 = radians(
        latitude_2
    )

    delta_lat = radians(
        latitude_2
        - latitude_1
    )

    delta_lon = radians(
        longitude_2
        - longitude_1
    )

    a = (
        sin(delta_lat / 2) ** 2
        +
        cos(lat1)
        * cos(lat2)
        * sin(delta_lon / 2) ** 2
    )

    a = min(
        1.0,
        max(0.0, a),
    )

    c = 2 * asin(
        sqrt(a)
    )

    return (
        earth_radius_km
        * c
    )


# ============================================================
# EARTHQUAKE RISK INPUT BUILDER
# ============================================================


def build_earthquake_risk_input(
    dataset: IntelligenceDataset | dict[str, Any],
    zone_id: str,
    zone_latitude: float,
    zone_longitude: float,
    country: str,
) -> EarthquakeRiskInput:
    """
    Convert normalized earthquake intelligence into
    the production EarthquakeRiskInput.

    The strongest valid earthquake is selected.

    Distance is calculated from the MONJED zone to
    the selected earthquake.
    """
    dataset = _ensure_dataset(
        dataset
    )

    candidates: list[
        tuple[
            float,
            IntelligenceEvent
            | dict[str, Any],
        ]
    ] = []

    for event in dataset.events:

        magnitude = _as_float(
            _event_value(
                event,
                "magnitude",
            )
        )

        latitude = _as_float(
            _event_value(
                event,
                "latitude",
            )
        )

        longitude = _as_float(
            _event_value(
                event,
                "longitude",
            )
        )

        depth = _as_float(
            _event_value(
                event,
                "depth_km",
            )
        )

        if magnitude is None:
            continue

        if latitude is None:
            continue

        if longitude is None:
            continue

        if depth is None:
            continue

        if magnitude < 0:
            continue

        if depth < 0:
            continue

        candidates.append(
            (
                magnitude,
                event,
            )
        )

    # --------------------------------------------------------
    # No valid earthquake
    # --------------------------------------------------------

    if not candidates:
        # A successful, empty USGS result means no qualifying event was found;
        # it is valid evidence for a low-risk assessment, not a server error.
        # The zero magnitude is an explicit sentinel handled by the
        # deterministic earthquake risk service.
        return EarthquakeRiskInput(
            zone_id=zone_id,
            country=country,
            magnitude=0.0,
            depth_km=100.0,
            distance_km=500.0,
            data_age_minutes=0,
            source_verified=(str(dataset.source).upper() == "USGS"),
        )

    # --------------------------------------------------------
    # Select strongest earthquake
    # --------------------------------------------------------

    candidates.sort(
        key=lambda item: item[0],
        reverse=True,
    )

    _, selected_event = candidates[0]

    magnitude = _as_float(
        _event_value(
            selected_event,
            "magnitude",
        )
    )

    depth_km = _as_float(
        _event_value(
            selected_event,
            "depth_km",
        )
    )

    earthquake_latitude = _as_float(
        _event_value(
            selected_event,
            "latitude",
        )
    )

    earthquake_longitude = _as_float(
        _event_value(
            selected_event,
            "longitude",
        )
    )

    event_time = _ensure_utc(
        _event_value(
            selected_event,
            "event_time",
        )
    )

    if magnitude is None:
        raise ValueError(
            "Selected earthquake has no valid magnitude."
        )

    if depth_km is None:
        raise ValueError(
            "Selected earthquake has no valid depth."
        )

    if (
        earthquake_latitude is None
        or earthquake_longitude is None
    ):
        raise ValueError(
            "Selected earthquake has no valid coordinates."
        )

    # --------------------------------------------------------
    # Real geographic distance
    # --------------------------------------------------------

    distance_km = _haversine_distance_km(
        zone_latitude,
        zone_longitude,
        earthquake_latitude,
        earthquake_longitude,
    )

    # --------------------------------------------------------
    # Source verification
    # --------------------------------------------------------

    source = str(
        _event_value(
            selected_event,
            "source",
            dataset.source,
        )
    ).upper()

    source_verified = source in {
        "USGS",
        "GDACS",
    }

    # --------------------------------------------------------
    # Freshness
    # --------------------------------------------------------

    data_age_minutes = _data_age_minutes(
        event_time
    )

    return EarthquakeRiskInput(
        zone_id=zone_id,
        country=country,

        magnitude=magnitude,

        depth_km=depth_km,

        distance_km=max(
            0.0,
            distance_km,
        ),

        data_age_minutes=data_age_minutes,

        source_verified=source_verified,
    )


# ============================================================
# GENERIC RISK FEATURE BUILDER
# ============================================================


def build_risk_features(
    dataset: IntelligenceDataset | dict[str, Any],
    hazard_type: str | None = None,
) -> dict[str, Any]:
    """
    Build risk features from normalized intelligence.

    hazard_type is optional for backward compatibility.

    If hazard_type is omitted, the value from dataset.hazard_type
    is used.

    Supported mappings:

        earthquake -> earthquake features

        flood      -> flood features

        weather    -> flood/weather features

    NASA POWER uses "weather" because it is a weather dataset,
    while its precipitation observations provide flood-related
    intelligence.
    """
    dataset = _ensure_dataset(
        dataset
    )

    if hazard_type is None:
        hazard_type = dataset.hazard_type

    hazard_type = (
        str(hazard_type)
        .lower()
        .strip()
    )

    # --------------------------------------------------------
    # Earthquake intelligence
    # --------------------------------------------------------

    if hazard_type == "earthquake":
        return (
            extract_earthquake_features_from_intelligence(
                dataset
            )
        )

    # --------------------------------------------------------
    # Flood intelligence
    # --------------------------------------------------------

    if hazard_type == "flood":
        return (
            extract_flood_features_from_intelligence(
                dataset
            )
        )

    # --------------------------------------------------------
    # NASA POWER weather intelligence
    #
    # Weather observations are used as rainfall
    # intelligence for the flood risk engine.
    # --------------------------------------------------------

    if hazard_type == "weather":
        return (
            extract_flood_features_from_intelligence(
                dataset
            )
        )

    raise ValueError(
        f"Unsupported hazard type: {hazard_type}"
    )
