from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import requests

from .intelligence_schema import IntelligenceDataset
from .source_base import IntelligenceSource


class USGSEarthquakeSource(IntelligenceSource):
    """
    USGS earthquake intelligence source.

    Responsibilities:
    - Query the official USGS Earthquake Catalog API.
    - Return raw GeoJSON data.
    - Normalize earthquake events into MONJED's common
      intelligence structure.

    This class does NOT:
    - calculate MONJED risk scores
    - make operational decisions
    - generate user-facing alerts
    """

    BASE_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query"

    DEFAULT_TIMEOUT_SECONDS = 15
    DEFAULT_LOOKBACK_HOURS = 24
    DEFAULT_MIN_MAGNITUDE = 4.0
    DEFAULT_LIMIT = 100

    @property
    def source_name(self) -> str:
        """Return the stable source name."""
        return "USGS"

    def fetch(
        self,
        *,
        starttime: datetime | None = None,
        endtime: datetime | None = None,
        min_magnitude: float = DEFAULT_MIN_MAGNITUDE,
        max_magnitude: float | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        max_radius_km: float | None = None,
        min_depth_km: float | None = None,
        max_depth_km: float | None = None,
        limit: int = DEFAULT_LIMIT,
    ) -> dict[str, Any]:
        """
        Fetch earthquake events from the official USGS
        GeoJSON endpoint.

        If no time window is supplied, the default window is
        the previous 24 hours until the current UTC time.
        """

        if endtime is None:
            endtime = datetime.now(timezone.utc)

        if starttime is None:
            starttime = endtime - timedelta(
                hours=self.DEFAULT_LOOKBACK_HOURS
            )

        if starttime > endtime:
            raise ValueError(
                "starttime must be earlier than or equal to endtime"
            )

        if min_magnitude < -10:
            raise ValueError(
                "min_magnitude is outside the supported USGS range"
            )

        if max_magnitude is not None:
            if max_magnitude < min_magnitude:
                raise ValueError(
                    "max_magnitude must be greater than or equal "
                    "to min_magnitude"
                )

        if limit < 1 or limit > 20_000:
            raise ValueError("limit must be between 1 and 20000")

        has_latitude = latitude is not None
        has_longitude = longitude is not None
        has_radius = max_radius_km is not None

        if has_latitude or has_longitude or has_radius:
            if not (
                has_latitude
                and has_longitude
                and has_radius
            ):
                raise ValueError(
                    "latitude, longitude, and max_radius_km "
                    "must be provided together"
                )

            if not -90 <= latitude <= 90:
                raise ValueError(
                    "latitude must be between -90 and 90"
                )

            if not -180 <= longitude <= 180:
                raise ValueError(
                    "longitude must be between -180 and 180"
                )

            if not 0 <= max_radius_km <= 20_001.6:
                raise ValueError(
                    "max_radius_km must be between 0 and 20001.6"
                )

        params: dict[str, Any] = {
            "format": "geojson",
            "starttime": self._format_datetime(starttime),
            "endtime": self._format_datetime(endtime),
            "minmagnitude": min_magnitude,
            "limit": limit,
            "orderby": "time",
            "eventtype": "earthquake",
        }

        if max_magnitude is not None:
            params["maxmagnitude"] = max_magnitude

        if min_depth_km is not None:
            params["mindepth"] = min_depth_km

        if max_depth_km is not None:
            params["maxdepth"] = max_depth_km

        if latitude is not None:
            params["latitude"] = latitude
            params["longitude"] = longitude
            params["maxradiuskm"] = max_radius_km

        response = requests.get(
            self.BASE_URL,
            params=params,
            timeout=self.DEFAULT_TIMEOUT_SECONDS,
        )

        response.raise_for_status()

        data = response.json()

        if not isinstance(data, dict):
            raise ValueError(
                "USGS returned an unexpected response structure"
            )

        return data

    def normalize(self, raw_data: Any) -> IntelligenceDataset:
        """
        Normalize USGS GeoJSON into MONJED's common
        intelligence structure.

        No risk score is calculated here.
        """

        if not isinstance(raw_data, dict):
            raise ValueError(
                "USGS raw data must be a dictionary"
            )

        features = raw_data.get("features", [])

        if not isinstance(features, list):
            raise ValueError(
                "USGS response contains an invalid features field"
            )

        events: list[dict[str, Any]] = []

        for feature in features:
            if not isinstance(feature, dict):
                continue

            properties = feature.get("properties") or {}
            geometry = feature.get("geometry") or {}

            coordinates = geometry.get("coordinates")

            if (
                not isinstance(coordinates, list)
                or len(coordinates) < 2
            ):
                coordinates = [None, None, None]

            longitude = coordinates[0]
            latitude = coordinates[1]

            depth_km = (
                coordinates[2]
                if len(coordinates) > 2
                else None
            )

            event = {
                "event_id": feature.get("id"),
                "source": self.source_name,
                "hazard_type": "earthquake",
                "title": properties.get("title"),
                "magnitude": properties.get("mag"),
                "magnitude_type": properties.get("magType"),
                "latitude": latitude,
                "longitude": longitude,
                "depth_km": depth_km,
                "event_time": self._timestamp_to_iso(
                    properties.get("time")
                ),
                "updated_time": self._timestamp_to_iso(
                    properties.get("updated")
                ),
                "place": properties.get("place"),
                "alert_level": properties.get("alert"),
                "significance": properties.get("sig"),
                "felt_reports": properties.get("felt"),
                "maximum_intensity": properties.get("mmi"),
                "community_intensity": properties.get("cdi"),
                "status": properties.get("status"),
                "review_status": properties.get("status"),
                "url": properties.get("url"),
                "detail_url": properties.get("detail"),
            }

            events.append(event)

        return IntelligenceDataset.model_validate(
            {
                "source": self.source_name,
                "source_type": "earthquake_catalog",
                "hazard_type": "earthquake",
                "retrieved_at": datetime.now(timezone.utc),
                "event_count": len(events),
                "events": events,
            }
        )

    @staticmethod
    def _format_datetime(value: datetime) -> str:
        """
        Convert datetime to an ISO8601 UTC string accepted by USGS.
        """

        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)

        value = value.astimezone(timezone.utc)

        return value.isoformat().replace("+00:00", "Z")

    @staticmethod
    def _timestamp_to_iso(value: Any) -> str | None:
        """
        Convert a USGS millisecond timestamp into ISO8601 UTC.
        """

        if value is None:
            return None

        try:
            timestamp_seconds = float(value) / 1000.0

            return datetime.fromtimestamp(
                timestamp_seconds,
                tz=timezone.utc,
            ).isoformat()

        except (
            TypeError,
            ValueError,
            OverflowError,
        ):
            return None