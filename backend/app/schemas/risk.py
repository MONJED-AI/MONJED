from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


# ============================================================
# RISK TYPES
# ============================================================

RiskLevel = Literal[
    "low",
    "moderate",
    "high",
    "critical",
]

HazardType = Literal[
    "flood",
    "earthquake",
]


# ============================================================
# FLOOD RISK INPUT
# ============================================================

class FloodRiskInput(BaseModel):

    zone_id: str = Field(
        min_length=1
    )

    country: str = Field(
        min_length=1
    )

    rainfall_1h_mm: float = Field(
        ge=0
    )

    rainfall_24h_mm: float = Field(
        ge=0
    )

    previous_rainfall_24h_mm: float | None = Field(
        default=None,
        ge=0
    )

    data_age_minutes: int = Field(
        default=0,
        ge=0
    )

    # --------------------------------------------------------
    # OPTIONAL ZONE COORDINATES
    #
    # Kept optional for backward compatibility.
    # Production intelligence endpoints can require them
    # when external geospatial sources are used.
    # --------------------------------------------------------

    latitude: float | None = Field(
        default=None,
        ge=-90,
        le=90
    )

    longitude: float | None = Field(
        default=None,
        ge=-180,
        le=180
    )


# ============================================================
# EARTHQUAKE RISK INPUT
# ============================================================

class EarthquakeRiskInput(BaseModel):

    zone_id: str = Field(
        min_length=1
    )

    country: str = Field(
        min_length=1
    )

    magnitude: float = Field(
        ge=0
    )

    depth_km: float = Field(
        ge=0
    )

    distance_km: float = Field(
        ge=0
    )

    data_age_minutes: int = Field(
        default=0,
        ge=0
    )

    source_verified: bool = True

    # --------------------------------------------------------
    # OPTIONAL ZONE COORDINATES
    #
    # These preserve the location used to determine the
    # distance between the earthquake and the monitored zone.
    # --------------------------------------------------------

    latitude: float | None = Field(
        default=None,
        ge=-90,
        le=90
    )

    longitude: float | None = Field(
        default=None,
        ge=-180,
        le=180
    )


# ============================================================
# RISK ASSESSMENT
# ============================================================

class RiskAssessment(BaseModel):

    hazard: HazardType

    zone_id: str

    risk_score: int = Field(
        ge=0,
        le=100
    )

    risk_level: RiskLevel

    confidence: float = Field(
        ge=0,
        le=1
    )

    reasons: list[str]

    current_action: str | None = None

    backup_action: str | None = None

    evaluated_at: datetime