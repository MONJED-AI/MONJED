"""
MONJED AI Risk Engine Orchestrator

Responsibilities:
- Collect hazard data
- Extract risk features
- Run scoring models
- Return standardized risk assessments

The engine can operate with:
1. Existing source-specific data collectors
2. Normalized IntelligenceDataset objects

This module does NOT:
- make decisions
- generate alerts
- communicate with users
"""


from datetime import (
    datetime,
    timedelta,
    timezone,
)


from .earthquake import (
    get_earthquakes,
    parse_earthquakes,
    extract_earthquake_features,
)


from .flood import (
    get_rainfall_data,
    parse_rainfall_data,
    extract_flood_features,
)


from .scoring import (
    calculate_earthquake_score,
    calculate_flood_score,
)


from backend.app.services.intelligence.risk_intelligence_adapter import (
    extract_earthquake_features_from_intelligence,
    extract_flood_features_from_intelligence,
)


from backend.app.services.intelligence.intelligence_schema import (
    IntelligenceDataset,
)


# ============================================================
# HELPERS
# ============================================================


def _current_time():

    return datetime.now(
        timezone.utc
    )


# ============================================================
# STANDARDIZED RESULT BUILDERS
# ============================================================


def _build_risk_result(
    *,
    hazard,
    country,
    assessment,
    features,
    data_source,
    evaluated_at,
):
    """
    Build the standardized MONJED risk assessment.
    """

    return {

        "hazard":
            hazard,

        "country":
            country,

        "risk_score":
            assessment["score"],

        "risk_level":
            assessment["risk_level"],

        "confidence":
            assessment["confidence"],

        "reasons":
            assessment["reasons"],

        "features":
            features,

        "data_available":
            bool(features.get("data_available", True))
            if isinstance(features, dict)
            else True,

        "data_source":
            data_source,

        "evaluated_at":
            evaluated_at,

    }


# ============================================================
# EARTHQUAKE - EXISTING PATH
# ============================================================


def evaluate_earthquake_risk(
    country: str,
    days_window: int = 30,
):

    now = _current_time()

    start = now - timedelta(
        days=days_window
    )

    raw_data = get_earthquakes(

        country=country,

        start_time=start.strftime(
            "%Y-%m-%d"
        ),

        end_time=now.strftime(
            "%Y-%m-%d"
        ),

        min_magnitude=2.0,

    )

    try:

        cleaned = parse_earthquakes(
            raw_data
        )

        features = extract_earthquake_features(
            cleaned,
            recent_days=7,
        )

        assessment = calculate_earthquake_score(
            features
        )

    except Exception as error:

        return {

            "hazard":
                "earthquake",

            "country":
                country,

            "risk_score":
                0,

            "risk_level":
                "unknown",

            "confidence":
                0,

            "reasons":
                [
                    f"Earthquake data processing failed: {error}"
                ],

            "features":
                {},

            "data_available":
                False,

            "evaluated_at":
                now.isoformat(),

        }

    return _build_risk_result(

        hazard="earthquake",

        country=country,

        assessment=assessment,

        features=features,

        data_source="USGS",

        evaluated_at=now.isoformat(),

    )


# ============================================================
# EARTHQUAKE - INTELLIGENCE PATH
# ============================================================


def evaluate_earthquake_risk_from_intelligence(
    dataset: IntelligenceDataset,
    country: str | None = None,
):

    """
    Evaluate earthquake risk using a normalized
    IntelligenceDataset.

    The adapter extracts features.

    scoring.py calculates:
    - score
    - risk level
    - confidence

    The Intelligence Layer does NOT calculate risk.
    """

    if not isinstance(
        dataset,
        IntelligenceDataset,
    ):
        raise TypeError(
            "dataset must be an IntelligenceDataset."
        )

    if dataset.hazard_type != "earthquake":

        raise ValueError(
            "Expected an earthquake IntelligenceDataset."
        )

    now = _current_time()

    features = (
        extract_earthquake_features_from_intelligence(
            dataset
        )
    )

    assessment = calculate_earthquake_score(
        features
    )

    resolved_country = (
        country
        if country is not None
        else "unknown"
    )

    return _build_risk_result(

        hazard="earthquake",

        country=resolved_country,

        assessment=assessment,

        features=features,

        data_source=dataset.source,

        evaluated_at=now.isoformat(),

    )


# ============================================================
# FLOOD - EXISTING PATH
# ============================================================


def evaluate_flood_risk(
    country: str,
    days_window: int = 30,
):

    now = _current_time()

    start = now - timedelta(
        days=days_window
    )

    raw_data = get_rainfall_data(

        country=country,

        start_date=start.strftime(
            "%Y-%m-%d"
        ),

        end_date=now.strftime(
            "%Y-%m-%d"
        ),

    )

    if not raw_data.get(
        "available",
        False,
    ):

        return {

            "hazard":
                "flood",

            "country":
                country,

            "risk_score":
                0,

            "risk_level":
                "unknown",

            "confidence":
                0,

            "reasons":
                [
                    "NASA POWER rainfall data unavailable."
                ],

            "features":
                {},

            "data_available":
                False,

            "data_source":
                "NASA_POWER",

            "evaluated_at":
                now.isoformat(),

        }

    cleaned = parse_rainfall_data(
        raw_data
    )

    features = extract_flood_features(

        cleaned,

        recent_days=3,

    )

    assessment = calculate_flood_score(
        features
    )

    return _build_risk_result(

        hazard="flood",

        country=country,

        assessment=assessment,

        features=features,

        data_source="NASA_POWER",

        evaluated_at=now.isoformat(),

    )


# ============================================================
# FLOOD - INTELLIGENCE PATH
# ============================================================


def evaluate_flood_risk_from_intelligence(
    dataset: IntelligenceDataset,
    country: str | None = None,
):

    """
    Evaluate flood risk using a normalized
    NASA POWER IntelligenceDataset.

    The adapter extracts rainfall features.

    scoring.py calculates:
    - score
    - risk level
    - confidence

    The Intelligence Layer does NOT calculate risk.
    """

    if not isinstance(
        dataset,
        IntelligenceDataset,
    ):
        raise TypeError(
            "dataset must be an IntelligenceDataset."
        )

    if dataset.source != "NASA_POWER":

        raise ValueError(
            "Expected a NASA_POWER IntelligenceDataset."
        )

    if dataset.hazard_type != "weather":

        raise ValueError(
            "Expected a weather IntelligenceDataset."
        )

    now = _current_time()

    features = (
        extract_flood_features_from_intelligence(
            dataset
        )
    )

    assessment = calculate_flood_score(
        features
    )

    resolved_country = (
        country
        if country is not None
        else "unknown"
    )

    return _build_risk_result(

        hazard="flood",

        country=resolved_country,

        assessment=assessment,

        features=features,

        data_source=dataset.source,

        evaluated_at=now.isoformat(),

    )