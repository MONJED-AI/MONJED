from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class IntelligenceSource(ABC):
    """
    Base contract for every external disaster-intelligence source.

    Each source must:
    - identify itself
    - fetch external data
    - normalize the result into MONJED's common structure

    Sources must not:
    - calculate the final MONJED risk score
    - make operational decisions
    - generate user-facing alerts
    """

    @property
    @abstractmethod
    def source_name(self) -> str:
        """Return the stable name of the external source."""
        raise NotImplementedError

    @abstractmethod
    def fetch(self, **kwargs: Any) -> Any:
        """
        Fetch raw data from the external source.

        Implementations should keep source-specific API logic here.
        """
        raise NotImplementedError

    @abstractmethod
    def normalize(self, raw_data: Any) -> dict[str, Any]:
        """
        Convert source-specific data into MONJED's common structure.
        """
        raise NotImplementedError