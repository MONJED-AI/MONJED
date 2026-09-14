from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import requests

from .intelligence_schema import IntelligenceDataset
from .source_base import IntelligenceSource


class NASAPowerWeatherSource(IntelligenceSource):
    """
    NASA POWER meteorological intelligence source.

    Responsibilities:
    - Query the official NASA POWER Hourly API.
    - Retrieve meteorological observations for a geographic point.
    - Normalize observations into MONJED's common intelligence structure.

    This class does NOT:
    - calculate flood risk
    - calculate final risk scores
    - make operational decisions
    - generate alerts
    """

    BASE_URL = (
        "https://power.larc.nasa.gov/api/temporal/hourly/point"
    )

    DEFAULT_TIMEOUT_SECONDS = 20
    DEFAULT_LOOKBACK_HOURS = 24

    DEFAULT_PARAMETERS = (
        "PRECTOTCORR"
        ",T2M"
        ",RH2M"
        ",WS10M"
        ",WD10M"
        ",PS"
    )

    MISSING_VALUE = -999.0

    @property
    def source_name(self) -> str:
        """Return the stable source name."""
        return "NASA_POWER"

    def fetch(
        self,
        *,
        latitude: float,
        longitude: float,
        starttime: datetime | None = None,
        endtime: datetime | None = None,
        parameters: str = DEFAULT_PARAMETERS,
        community: str = "AG",
    ) -> dict[str, Any]:
        """
        Fetch hourly meteorological observations from NASA POWER.

        If no time window is supplied, the default window is the
        previous 24 hours until the current UTC time.
        """

        if not -90 <= latitude <= 90:
            raise ValueError(
                "latitude must be between -90 and 90"
            )

        if not -180 <= longitude <= 180:
            raise ValueError(
                "longitude must be between -180 and 180"
            )

        if not parameters.strip():
            raise ValueError(
                "parameters cannot be empty"
            )

        if not community.strip():
            raise ValueError(
                "community cannot be empty"
            )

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

        starttime = self._ensure_utc(starttime)
        endtime = self._ensure_utc(endtime)

        params: dict[str, Any] = {
            "parameters": parameters,
            "community": community,
            "longitude": longitude,
            "latitude": latitude,
            "start": starttime.strftime("%Y%m%d"),
            "end": endtime.strftime("%Y%m%d"),
            "format": "JSON",
            "time-standard": "UTC",
        }

        response = requests.get(
            self.BASE_URL,
            params=params,
            timeout=self.DEFAULT_TIMEOUT_SECONDS,
        )

        response.raise_for_status()

        data = response.json()

        if not isinstance(data, dict):
            raise ValueError(
                "NASA POWER returned an unexpected response structure"
            )

        return data

    def normalize(self, raw_data: Any) -> IntelligenceDataset:
        """
        Normalize NASA POWER hourly data into MONJED's common
        intelligence structure.

        No flood risk score is calculated here.
        """

        if not isinstance(raw_data, dict):
            raise ValueError(
                "NASA POWER raw data must be a dictionary"
            )

        properties = raw_data.get("properties")

        if not isinstance(properties, dict):
            raise ValueError(
                "NASA POWER response is missing properties"
            )

        parameter_data = properties.get("parameter")

        if not isinstance(parameter_data, dict):
            raise ValueError(
                "NASA POWER response is missing parameter data"
            )

        geometry = raw_data.get("geometry") or {}

        coordinates = geometry.get("coordinates")

        latitude: float | None = None
        longitude: float | None = None

        if (
            isinstance(coordinates, list)
            and len(coordinates) >= 2
        ):
            longitude = self._safe_float(coordinates[0])
            latitude = self._safe_float(coordinates[1])

        if latitude is None:
            latitude = self._extract_metadata_coordinate(
                raw_data,
                "latitude",
            )

        if longitude is None:
            longitude = self._extract_metadata_coordinate(
                raw_data,
                "longitude",
            )

        times: set[str] = set()

        for values in parameter_data.values():
            if isinstance(values, dict):
                times.update(
                    str(timestamp)
                    for timestamp in values.keys()
                )

        events: list[dict[str, Any]] = []

        for timestamp in sorted(times):
            precipitation = self._get_parameter_value(
                parameter_data,
                "PRECTOTCORR",
                timestamp,
            )

            if precipitation is None:
                precipitation = self._get_parameter_value(
                    parameter_data,
                    "PRECTOT",
                    timestamp,
                )

            temperature = self._get_parameter_value(
                parameter_data,
                "T2M",
                timestamp,
            )

            humidity = self._get_parameter_value(
                parameter_data,
                "RH2M",
                timestamp,
            )

            wind_speed = self._get_parameter_value(
                parameter_data,
                "WS10M",
                timestamp,
            )

            wind_direction = self._get_parameter_value(
                parameter_data,
                "WD10M",
                timestamp,
            )

            pressure = self._get_parameter_value(
                parameter_data,
                "PS",
                timestamp,
            )

            event = {
                "event_id": (
                    f"NASA_POWER_"
                    f"{timestamp}_"
                    f"{latitude}_"
                    f"{longitude}"
                ),
                "source": self.source_name,
                "hazard_type": "weather",
                "title": (
                    "NASA POWER meteorological observation"
                ),
                "latitude": latitude,
                "longitude": longitude,
                "event_time": self._parse_timestamp(
                    timestamp
                ),
                "precipitation_mm": precipitation,
                "temperature_c": temperature,
                "relative_humidity_percent": humidity,
                "wind_speed_mps": wind_speed,
                "wind_direction_degrees": wind_direction,
                "surface_pressure_kpa": pressure,
            }

            events.append(event)

        return IntelligenceDataset.model_validate(
            {
                "source": self.source_name,
                "source_type": (
                    "meteorological_observation"
                ),
                "hazard_type": "weather",
                "retrieved_at": datetime.now(timezone.utc),
                "event_count": len(events),
                "events": events,
            }
        )

    @classmethod
    def _get_parameter_value(
        cls,
        parameter_data: dict[str, Any],
        parameter_name: str,
        timestamp: str,
    ) -> float | None:
        """Get one valid parameter value for one timestamp."""

        values = parameter_data.get(parameter_name)

        if not isinstance(values, dict):
            return None

        return cls._safe_float(
            values.get(timestamp)
        )

    @classmethod
    def _safe_float(cls, value: Any) -> float | None:
        """
        Safely convert a value to float.

        NASA POWER uses -999 as a missing-data marker.
        Missing values are represented as None in MONJED.
        """

        if value is None:
            return None

        try:
            numeric_value = float(value)
        except (TypeError, ValueError):
            return None

        if numeric_value == cls.MISSING_VALUE:
            return None

        return numeric_value

    @staticmethod
    def _extract_metadata_coordinate(
        raw_data: dict[str, Any],
        coordinate_name: str,
    ) -> float | None:
        """
        Extract latitude/longitude from NASA POWER metadata when
        coordinates are not exposed through the top-level geometry.
        """

        metadata_candidates = [
            raw_data.get("header"),
            raw_data.get("properties"),
            raw_data.get("geometry"),
        ]

        for candidate in metadata_candidates:
            if not isinstance(candidate, dict):
                continue

            value = candidate.get(coordinate_name)

            if value is not None:
                try:
                    return float(value)
                except (TypeError, ValueError):
                    continue

            header = candidate.get("header")

            if isinstance(header, dict):
                value = header.get(coordinate_name)

                if value is not None:
                    try:
                        return float(value)
                    except (TypeError, ValueError):
                        continue

        return None

    @staticmethod
    def _ensure_utc(value: datetime) -> datetime:
        """Ensure a datetime is timezone-aware and represented in UTC."""

        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)

        return value.astimezone(timezone.utc)

    @staticmethod
    def _parse_timestamp(
        timestamp: str,
    ) -> datetime | None:
        """
        Convert NASA POWER hourly timestamps such as
        YYYYMMDDHH into UTC datetime objects.
        """

        try:
            return datetime.strptime(
                timestamp,
                "%Y%m%d%H",
            ).replace(tzinfo=timezone.utc)

        except (TypeError, ValueError):
            return None