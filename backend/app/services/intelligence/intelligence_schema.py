from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class IntelligenceEvent(BaseModel):
    """
    Common representation of one external intelligence event.

    The model intentionally allows optional source-specific evidence.
    """

    model_config = ConfigDict(extra="allow")

    event_id: str | None = None
    source: str
    hazard_type: str

    title: str | None = None

    latitude: float | None = None
    longitude: float | None = None
    depth_km: float | None = None

    magnitude: float | None = None
    magnitude_type: str | None = None

    event_time: datetime | None = None
    updated_time: datetime | None = None

    place: str | None = None

    alert_level: str | None = None
    significance: float | None = None

    felt_reports: int | None = None
    maximum_intensity: float | None = None
    community_intensity: float | None = None

    status: str | None = None
    review_status: str | None = None

    url: str | None = None
    detail_url: str | None = None


class IntelligenceDataset(BaseModel):
    """
    Common MONJED container for data received from an external
    disaster-intelligence source.
    """

    model_config = ConfigDict(extra="allow")

    source: str
    source_type: str
    hazard_type: str

    retrieved_at: datetime

    event_count: int = Field(ge=0)

    events: list[IntelligenceEvent] = Field(default_factory=list)


def validate_intelligence_dataset(
    data: dict[str, Any],
) -> IntelligenceDataset:
    """
    Validate and normalize an external intelligence dataset.
    """

    return IntelligenceDataset.model_validate(data)