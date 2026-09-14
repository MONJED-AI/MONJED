from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import requests

from .intelligence_schema import IntelligenceDataset
from .source_base import IntelligenceSource


class GDACSSource(IntelligenceSource):
    """
    GDACS disaster-intelligence source.

    Responsibilities:
    - Query the official GDACS Events API.
    - Retrieve disaster events as GeoJSON.
    - Normalize GDACS events into MONJED's common structure.

    This class does NOT:
    - calculate MONJED risk scores
    - make operational decisions
    - generate user-facing alerts
    - replace MONJED's risk engine
    """

    BASE_URL = (
        "https://www.gdacs.org/"
        "gdacsapi/api/events/geteventlist/SEARCH"
    )

    DEFAULT_TIMEOUT_SECONDS = 20
    DEFAULT_LOOKBACK_DAYS = 7
    DEFAULT_LIMIT = 100

    SUPPORTED_EVENT_TYPES = {
        "EQ": "earthquake",
        "TC": "tropical_cyclone",
        "FL": "flood",
        "VO": "volcano",
        "DR": "drought",
        "WF": "wildfire",
    }

    @property
    def source_name(self) -> str:
        """Return the stable source name."""
        return "GDACS"

    def fetch(
        self,
        *,
        event_types: list[str] | None = None,
        starttime: datetime | None = None,
        endtime: datetime | None = None,
        alert_levels: list[str] | None = None,
        country: str | None = None,
        limit: int = DEFAULT_LIMIT,
    ) -> dict[str, Any]:
        """
        Fetch disaster events from the official GDACS API.

        event_types:
            GDACS event codes such as:
            EQ, TC, FL, VO, DR, WF.

        alert_levels:
            GDACS alert levels such as:
            green, orange, red, reg.

        country:
            Optional country filter.

        If no time window is supplied, the default is the
        previous 7 days until the current UTC time.
        """

        if endtime is None:
            endtime = datetime.now(timezone.utc)

        if starttime is None:
            starttime = endtime - timedelta(
                days=self.DEFAULT_LOOKBACK_DAYS
            )

        starttime = self._ensure_utc(starttime)
        endtime = self._ensure_utc(endtime)

        if starttime > endtime:
            raise ValueError(
                "starttime must be earlier than or equal to endtime"
            )

        if limit < 1:
            raise ValueError("limit must be greater than 0")

        if limit > self.DEFAULT_LIMIT:
            limit = self.DEFAULT_LIMIT

        normalized_event_types = self._normalize_event_types(
            event_types
        )

        normalized_alert_levels = self._normalize_alert_levels(
            alert_levels
        )

        params: dict[str, Any] = {
            "fromdate": starttime.strftime("%Y-%m-%d"),
            "todate": endtime.strftime("%Y-%m-%d"),
        }

        if normalized_event_types:
            params["eventlist"] = ";".join(
                normalized_event_types
            )

        if normalized_alert_levels:
            params["alertlevel"] = ";".join(
                normalized_alert_levels
            )

        if country:
            params["country"] = country.strip()

        try:
            response = requests.get(
                self.BASE_URL,
                params=params,
                timeout=self.DEFAULT_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            data = response.json()

        except requests.RequestException as exc:
            # GDACS is corroborating intelligence, not the primary
            # scientific source. A temporary GDACS outage must not
            # invalidate an otherwise usable MONJED assessment.
            print(
                "MONJED GDACS warning: "
                f"source unavailable ({type(exc).__name__}: {exc})"
            )
            data = {"features": []}

        except ValueError as exc:
            # Keep malformed/empty GDACS responses non-fatal for the
            # same secondary-source resilience reason.
            print(
                "MONJED GDACS warning: "
                f"invalid response ({type(exc).__name__}: {exc})"
            )
            data = {"features": []}

        if not isinstance(data, dict):
            raise ValueError(
                "GDACS returned an unexpected response structure"
            )

        return {
            "data": data,
            "limit": limit,
        }

    def normalize(
        self,
        raw_data: Any,
    ) -> IntelligenceDataset:
        """
        Normalize GDACS GeoJSON into MONJED's common structure.

        No MONJED risk score is calculated here.
        """

        if not isinstance(raw_data, dict):
            raise ValueError(
                "GDACS raw data must be a dictionary"
            )

        data = raw_data.get("data", raw_data)

        if not isinstance(data, dict):
            raise ValueError(
                "GDACS response data must be a dictionary"
            )

        features = data.get("features")

        if not isinstance(features, list):
            features = []

        events: list[dict[str, Any]] = []

        for feature in features:
            if not isinstance(feature, dict):
                continue

            normalized = self._normalize_feature(feature)

            if normalized is not None:
                events.append(normalized)

        hazard_types = {
            event["hazard_type"]
            for event in events
            if event.get("hazard_type")
        }

        if len(hazard_types) == 1:
            hazard_type = next(iter(hazard_types))
        elif len(hazard_types) > 1:
            hazard_type = "multi_hazard"
        else:
            hazard_type = "unknown"

        return IntelligenceDataset.model_validate(
            {
                "source": self.source_name,
                "source_type": "disaster_event_catalog",
                "hazard_type": hazard_type,
                "retrieved_at": datetime.now(timezone.utc),
                "event_count": len(events),
                "events": events,
            }
        )

    def _normalize_feature(
        self,
        feature: dict[str, Any],
    ) -> dict[str, Any] | None:
        """
        Normalize one GDACS GeoJSON feature.

        GDACS can evolve its event payload, so the parser uses
        multiple safe fallbacks instead of assuming one exact
        property layout.
        """

        properties = feature.get("properties")

        if not isinstance(properties, dict):
            properties = {}

        geometry = feature.get("geometry")

        if not isinstance(geometry, dict):
            geometry = {}

        coordinates = geometry.get("coordinates")

        latitude: float | None = None
        longitude: float | None = None

        if (
            isinstance(coordinates, list)
            and len(coordinates) >= 2
        ):
            longitude = self._safe_float(coordinates[0])
            latitude = self._safe_float(coordinates[1])

        event_type = self._first_value(
            properties,
            "eventtype",
            "eventType",
            "event_type",
            "type",
        )

        hazard_type = self.SUPPORTED_EVENT_TYPES.get(
            str(event_type).upper()
            if event_type is not None
            else "",
            self._normalize_hazard_type(properties),
        )

        event_id = self._first_value(
            properties,
            "eventid",
            "eventId",
            "event_id",
            "id",
        )

        title = self._first_value(
            properties,
            "name",
            "eventname",
            "eventName",
            "title",
            "description",
        )

        place = self._first_value(
            properties,
            "country",
            "countryname",
            "countryName",
            "location",
            "place",
        )

        alert_level = self._first_value(
            properties,
            "alertlevel",
            "alertLevel",
            "alert_level",
        )

        status = self._first_value(
            properties,
            "status",
        )

        severity = self._first_value(
            properties,
            "severity",
        )

        from_date = self._first_value(
            properties,
            "fromdate",
            "fromDate",
            "startdate",
            "startDate",
        )

        to_date = self._first_value(
            properties,
            "todate",
            "toDate",
            "enddate",
            "endDate",
        )

        event_time = self._parse_datetime(
            from_date
        )

        updated_time = self._parse_datetime(
            to_date
        )

        url = self._first_value(
            properties,
            "url",
            "eventurl",
            "eventUrl",
        )

        detail_url = self._first_value(
            properties,
            "detail",
            "detailurl",
            "detailUrl",
        )

        magnitude = self._safe_float(
            self._first_value(
                properties,
                "magnitude",
                "mag",
            )
        )

        significance = self._safe_float(
            self._first_value(
                properties,
                "severity",
                "significance",
                "score",
            )
        )

        return {
            "event_id": (
                str(event_id)
                if event_id is not None
                else None
            ),
            "source": self.source_name,
            "hazard_type": hazard_type,
            "title": (
                str(title)
                if title is not None
                else None
            ),
            "latitude": latitude,
            "longitude": longitude,
            "magnitude": magnitude,
            "event_time": event_time,
            "updated_time": updated_time,
            "place": (
                str(place)
                if place is not None
                else None
            ),
            "alert_level": (
                str(alert_level)
                if alert_level is not None
                else None
            ),
            "significance": significance,
            "status": (
                str(status)
                if status is not None
                else None
            ),
            "review_status": (
                str(severity)
                if severity is not None
                else None
            ),
            "url": (
                str(url)
                if url is not None
                else None
            ),
            "detail_url": (
                str(detail_url)
                if detail_url is not None
                else None
            ),
        }

    @classmethod
    def _normalize_event_types(
        cls,
        event_types: list[str] | None,
    ) -> list[str]:
        if not event_types:
            return []

        normalized: list[str] = []

        for event_type in event_types:
            code = event_type.strip().upper()

            if code not in cls.SUPPORTED_EVENT_TYPES:
                raise ValueError(
                    f"Unsupported GDACS event type: {event_type}"
                )

            normalized.append(code)

        return normalized

    @staticmethod
    def _normalize_alert_levels(
        alert_levels: list[str] | None,
    ) -> list[str]:
        if not alert_levels:
            return []

        allowed = {
            "green",
            "orange",
            "red",
            "reg",
        }

        normalized: list[str] = []

        for level in alert_levels:
            value = level.strip().lower()

            if value not in allowed:
                raise ValueError(
                    f"Unsupported GDACS alert level: {level}"
                )

            normalized.append(value)

        return normalized

    @staticmethod
    def _normalize_hazard_type(
        properties: dict[str, Any],
    ) -> str:
        value = (
            properties.get("hazard_type")
            or properties.get("hazardType")
            or properties.get("hazard")
        )

        if value is None:
            return "unknown"

        return str(value).strip().lower()

    @staticmethod
    def _first_value(
        data: dict[str, Any],
        *keys: str,
    ) -> Any:
        for key in keys:
            value = data.get(key)

            if value is not None:
                return value

        return None

    @staticmethod
    def _safe_float(
        value: Any,
    ) -> float | None:
        if value is None:
            return None

        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _parse_datetime(
        value: Any,
    ) -> datetime | None:
        if value is None:
            return None

        if isinstance(value, datetime):
            return GDACSSource._ensure_utc(value)

        if not isinstance(value, str):
            return None

        value = value.strip()

        if not value:
            return None

        formats = (
            "%Y-%m-%dT%H:%M:%S.%fZ",
            "%Y-%m-%dT%H:%M:%SZ",
            "%Y-%m-%dT%H:%M:%S",
            "%Y-%m-%d",
        )

        for date_format in formats:
            try:
                parsed = datetime.strptime(
                    value,
                    date_format,
                )

                return parsed.replace(
                    tzinfo=timezone.utc
                )
            except ValueError:
                continue

        try:
            parsed = datetime.fromisoformat(
                value.replace("Z", "+00:00")
            )

            return GDACSSource._ensure_utc(parsed)
        except ValueError:
            return None

    @staticmethod
    def _ensure_utc(
        value: datetime,
    ) -> datetime:
        if value.tzinfo is None:
            value = value.replace(
                tzinfo=timezone.utc
            )

        return value.astimezone(timezone.utc)