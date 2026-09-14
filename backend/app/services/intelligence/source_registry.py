from __future__ import annotations

from .gdacs import GDACSSource
from .nasa_power import NASAPowerWeatherSource
from .source_base import IntelligenceSource
from .usgs_earthquake import USGSEarthquakeSource


class IntelligenceSourceRegistry:
    """
    Registry of external disaster-intelligence sources.
    """

    def __init__(self) -> None:
        self._sources: dict[str, IntelligenceSource] = {}

        self.register(USGSEarthquakeSource())
        self.register(NASAPowerWeatherSource())
        self.register(GDACSSource())

    def register(
        self,
        source: IntelligenceSource,
    ) -> None:
        """
        Register an intelligence source.
        """

        if source.source_name in self._sources:
            raise ValueError(
                f"Intelligence source already registered: "
                f"{source.source_name}"
            )

        self._sources[source.source_name] = source

    def get(
        self,
        source_name: str,
    ) -> IntelligenceSource:
        """
        Retrieve a registered source by name.
        """

        try:
            return self._sources[source_name]
        except KeyError as exc:
            raise KeyError(
                f"Unknown intelligence source: {source_name}"
            ) from exc

    def list_sources(self) -> list[str]:
        """
        Return all registered source names.
        """

        return sorted(self._sources.keys())