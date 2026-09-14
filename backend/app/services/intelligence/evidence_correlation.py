from __future__ import annotations

from datetime import datetime
from math import atan2, cos, radians, sin, sqrt
from typing import Any

from .intelligence_schema import IntelligenceDataset


class EvidenceCorrelation:
    """
    Correlate intelligence evidence from multiple external sources.

    Correlation is based on:
    - hazard type
    - geographic proximity
    - temporal proximity

    This class does NOT:
    - calculate MONJED risk scores
    - calculate risk levels
    - make operational decisions
    - generate alerts
    - modify source evidence
    """

    DEFAULT_DISTANCE_KM = 100.0
    DEFAULT_TIME_WINDOW_HOURS = 24.0

    def __init__(
        self,
        *,
        max_distance_km: float = DEFAULT_DISTANCE_KM,
        max_time_difference_hours: float = DEFAULT_TIME_WINDOW_HOURS,
    ) -> None:
        if max_distance_km <= 0:
            raise ValueError(
                "max_distance_km must be greater than 0"
            )

        if max_time_difference_hours <= 0:
            raise ValueError(
                "max_time_difference_hours must be greater than 0"
            )

        self.max_distance_km = max_distance_km
        self.max_time_difference_hours = (
            max_time_difference_hours
        )

    def correlate(
        self,
        datasets: list[IntelligenceDataset],
    ) -> list[dict[str, Any]]:
        """
        Correlate events across normalized intelligence datasets.

        Each returned group contains references to related events.
        Original source datasets are never modified.
        """

        events = self._flatten_datasets(datasets)

        groups: list[dict[str, Any]] = []
        visited: set[int] = set()

        for index, event_a in enumerate(events):
            if index in visited:
                continue

            related_indices: list[int] = []

            for other_index in range(
                index + 1,
                len(events),
            ):
                if other_index in visited:
                    continue

                event_b = events[other_index]

                if self._events_correlate(
                    event_a,
                    event_b,
                ):
                    related_indices.append(other_index)

            if related_indices:
                group_indices = [
                    index,
                    *related_indices,
                ]

                for group_index in group_indices:
                    visited.add(group_index)

                group_events = [
                    events[group_index]
                    for group_index in group_indices
                ]

                groups.append(
                    self._build_group(group_events)
                )

        return groups

    def _events_correlate(
        self,
        event_a: dict[str, Any],
        event_b: dict[str, Any],
    ) -> bool:
        """
        Determine whether two events are correlated.
        """

        if not self._same_hazard_type(
            event_a,
            event_b,
        ):
            return False

        if not self._geographically_close(
            event_a,
            event_b,
        ):
            return False

        if not self._temporally_close(
            event_a,
            event_b,
        ):
            return False

        return True

    @staticmethod
    def _same_hazard_type(
        event_a: dict[str, Any],
        event_b: dict[str, Any],
    ) -> bool:
        hazard_a = str(
            event_a.get("hazard_type", "")
        ).strip().lower()

        hazard_b = str(
            event_b.get("hazard_type", "")
        ).strip().lower()

        if not hazard_a or not hazard_b:
            return False

        return hazard_a == hazard_b

    def _geographically_close(
        self,
        event_a: dict[str, Any],
        event_b: dict[str, Any],
    ) -> bool:
        latitude_a = self._safe_float(
            event_a.get("latitude")
        )

        longitude_a = self._safe_float(
            event_a.get("longitude")
        )

        latitude_b = self._safe_float(
            event_b.get("latitude")
        )

        longitude_b = self._safe_float(
            event_b.get("longitude")
        )

        if None in {
            latitude_a,
            longitude_a,
            latitude_b,
            longitude_b,
        }:
            return False

        distance = self._haversine_distance_km(
            latitude_a,
            longitude_a,
            latitude_b,
            longitude_b,
        )

        return distance <= self.max_distance_km

    def _temporally_close(
        self,
        event_a: dict[str, Any],
        event_b: dict[str, Any],
    ) -> bool:
        time_a = self._parse_datetime(
            event_a.get("event_time")
        )

        time_b = self._parse_datetime(
            event_b.get("event_time")
        )

        if time_a is None or time_b is None:
            return False

        difference_hours = (
            abs(
                (
                    time_a - time_b
                ).total_seconds()
            )
            / 3600.0
        )

        return (
            difference_hours
            <= self.max_time_difference_hours
        )

    @staticmethod
    def _build_group(
        events: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """
        Build a correlation group without calculating risk.
        """

        sources = sorted(
            {
                str(event.get("source"))
                for event in events
                if event.get("source")
            }
        )

        hazard_types = sorted(
            {
                str(event.get("hazard_type"))
                for event in events
                if event.get("hazard_type")
            }
        )

        event_ids = [
            event.get("event_id")
            for event in events
            if event.get("event_id") is not None
        ]

        return {
            "correlation_id": (
                f"CORR-{len(event_ids)}-"
                f"{abs(hash(tuple(event_ids)))}"
            ),
            "event_count": len(events),
            "sources": sources,
            "hazard_types": hazard_types,
            "event_ids": event_ids,
            "events": events,
        }

    @staticmethod
    def _flatten_datasets(
        datasets: list[IntelligenceDataset],
    ) -> list[dict[str, Any]]:
        events: list[dict[str, Any]] = []

        for dataset in datasets:
            dataset_events = [
                event.model_dump(mode="json")
                for event in dataset.events
            ]

            events.extend(dataset_events)

        return events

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
            return value

        if not isinstance(value, str):
            return None

        try:
            return datetime.fromisoformat(
                value.replace(
                    "Z",
                    "+00:00",
                )
            )
        except ValueError:
            return None

    @staticmethod
    def _haversine_distance_km(
        latitude_a: float,
        longitude_a: float,
        latitude_b: float,
        longitude_b: float,
    ) -> float:
        """
        Calculate great-circle distance between two coordinates.
        """

        earth_radius_km = 6371.0

        lat1 = radians(latitude_a)
        lat2 = radians(latitude_b)

        delta_lat = radians(
            latitude_b - latitude_a
        )

        delta_lon = radians(
            longitude_b - longitude_a
        )

        a = (
            sin(delta_lat / 2) ** 2
            + cos(lat1)
            * cos(lat2)
            * sin(delta_lon / 2) ** 2
        )

        c = 2 * atan2(
            sqrt(a),
            sqrt(1 - a),
        )

        return earth_radius_km * c