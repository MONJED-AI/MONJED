from __future__ import annotations

from typing import Any

from .evidence_correlation import EvidenceCorrelation
from .intelligence_schema import IntelligenceDataset
from .source_registry import IntelligenceSourceRegistry


class IntelligenceAggregator:
    """
    Collect intelligence from multiple registered sources.

    Responsibilities:
    - select registered sources
    - pass source-specific fetch parameters
    - fetch source data
    - normalize source data
    - validate normalized datasets
    - optionally correlate normalized evidence
    - combine datasets into one MONJED intelligence result

    This class does NOT:
    - calculate risk scores
    - calculate risk levels
    - make operational decisions
    - generate alerts
    """

    def __init__(
        self,
        registry: IntelligenceSourceRegistry | None = None,
        correlation: EvidenceCorrelation | None = None,
    ) -> None:
        self.registry = registry or IntelligenceSourceRegistry()
        self.correlation = correlation or EvidenceCorrelation()

    def collect(
        self,
        source_names: list[str] | None = None,
        fetch_kwargs_by_source: dict[str, dict[str, Any]]
        | None = None,
        correlate: bool = False,
    ) -> list[IntelligenceDataset] | dict[str, Any]:
        """
        Collect intelligence from selected registered sources.

        Each source receives only its own fetch parameters.

        When correlate=False:
            Returns a list of IntelligenceDataset objects.

        When correlate=True:
            Returns:

                {
                    "datasets": [...],
                    "correlated_evidence": [...]
                }

        Example:

            result = aggregator.collect(
                source_names=[
                    "USGS",
                    "GDACS",
                    "NASA_POWER",
                ],
                fetch_kwargs_by_source={
                    "USGS": {
                        "min_magnitude": 4.0,
                    },
                    "GDACS": {
                        ...
                    },
                    "NASA_POWER": {
                        ...
                    },
                },
                correlate=True,
            )
        """

        if source_names is None:
            source_names = self.registry.list_sources()

        fetch_kwargs_by_source = fetch_kwargs_by_source or {}

        datasets: list[IntelligenceDataset] = []

        for source_name in source_names:
            source = self.registry.get(source_name)

            source_kwargs = fetch_kwargs_by_source.get(
                source_name,
                {},
            )

            raw_data = source.fetch(**source_kwargs)

            normalized_data = source.normalize(raw_data)

            if not isinstance(
                normalized_data,
                IntelligenceDataset,
            ):
                raise TypeError(
                    f"{source.source_name} returned an invalid "
                    "intelligence dataset"
                )

            datasets.append(normalized_data)

        if not correlate:
            return datasets

        correlated_evidence = self.correlation.correlate(
            datasets
        )

        return {
            "datasets": datasets,
            "correlated_evidence": correlated_evidence,
        }

    def collect_one(
        self,
        source_name: str,
        **fetch_kwargs: Any,
    ) -> IntelligenceDataset:
        """
        Collect intelligence from exactly one registered source.
        """

        result = self.collect(
            source_names=[source_name],
            fetch_kwargs_by_source={
                source_name: fetch_kwargs,
            },
            correlate=False,
        )

        if not isinstance(result, list):
            raise TypeError(
                "Expected a list of intelligence datasets"
            )

        if not result:
            raise RuntimeError(
                f"No intelligence dataset returned by "
                f"{source_name}"
            )

        return result[0]

    def collect_and_correlate(
        self,
        source_names: list[str] | None = None,
        fetch_kwargs_by_source: dict[
            str,
            dict[str, Any],
        ]
        | None = None,
    ) -> dict[str, Any]:
        """
        Collect intelligence and correlate the resulting evidence.

        This is a convenience method that keeps the normal
        collect() API backward-compatible.
        """

        result = self.collect(
            source_names=source_names,
            fetch_kwargs_by_source=fetch_kwargs_by_source,
            correlate=True,
        )

        if not isinstance(result, dict):
            raise TypeError(
                "Expected correlated intelligence result"
            )

        return result

    @staticmethod
    def combine(
        datasets: list[IntelligenceDataset],
    ) -> dict[str, Any]:
        """
        Combine normalized datasets without calculating risk.

        The result preserves each source dataset separately so that
        downstream risk/decision layers can apply their own logic.
        """

        total_events = sum(
            dataset.event_count
            for dataset in datasets
        )

        return {
            "dataset_count": len(datasets),
            "total_event_count": total_events,
            "sources": [
                dataset.model_dump(mode="json")
                for dataset in datasets
            ],
        }

    def combine_with_correlation(
        self,
        datasets: list[IntelligenceDataset],
    ) -> dict[str, Any]:
        """
        Combine datasets together with their correlated evidence.

        No risk calculation is performed.
        """

        combined = self.combine(datasets)

        correlated_evidence = self.correlation.correlate(
            datasets
        )

        combined["correlated_evidence"] = (
            correlated_evidence
        )

        combined["correlation_group_count"] = len(
            correlated_evidence
        )

        return combined