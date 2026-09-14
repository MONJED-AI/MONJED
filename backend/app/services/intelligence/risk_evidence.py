"""
MONJED - Risk Evidence Corroboration

Responsibilities:
- Analyze correlated intelligence evidence
- Build risk-evidence metadata
- Identify multi-source corroboration
- Preserve original evidence

This module does NOT:
- calculate risk scores
- modify risk scores
- classify risk levels
- make decisions
- generate alerts
- modify source evidence
"""

from __future__ import annotations

from typing import Any


# ============================================================
# CONSTANTS
# ============================================================


MIN_CORROBORATING_SOURCES = 2


# ============================================================
# HELPERS
# ============================================================


def _get_value(
    item: Any,
    key: str,
    default: Any = None,
) -> Any:
    """
    Safely read a value from a dictionary or object.
    """

    if isinstance(item, dict):
        return item.get(
            key,
            default,
        )

    return getattr(
        item,
        key,
        default,
    )


# ============================================================
# SOURCE ANALYSIS
# ============================================================


def get_source_count(
    correlated_group: dict[str, Any],
) -> int:
    """
    Return the number of unique intelligence sources
    supporting a correlated evidence group.
    """

    sources = correlated_group.get(
        "sources",
        [],
    )

    if not isinstance(
        sources,
        list,
    ):
        return 0

    return len(
        {
            str(source)
            for source in sources
            if source
        }
    )


def get_sources(
    correlated_group: dict[str, Any],
) -> list[str]:
    """
    Return unique source names in deterministic order.
    """

    sources = correlated_group.get(
        "sources",
        [],
    )

    if not isinstance(
        sources,
        list,
    ):
        return []

    return sorted(
        {
            str(source)
            for source in sources
            if source
        }
    )


# ============================================================
# CORROBORATION
# ============================================================


def is_corroborated(
    correlated_group: dict[str, Any],
) -> bool:
    """
    Determine whether at least two independent source
    labels support the correlated evidence group.

    This is evidence metadata only.
    It does NOT increase or decrease risk.
    """

    return (
        get_source_count(
            correlated_group
        )
        >= MIN_CORROBORATING_SOURCES
    )


# ============================================================
# EVIDENCE SUMMARY
# ============================================================


def build_risk_evidence(
    correlated_group: dict[str, Any],
) -> dict[str, Any]:
    """
    Convert a correlated evidence group into a standardized
    risk-evidence metadata object.

    Example:

    {
        "corroborated": True,
        "source_count": 2,
        "sources": [
            "GDACS",
            "USGS"
        ],
        "hazard_types": [
            "earthquake"
        ],
        "event_count": 2,
        "event_ids": [
            "..."
        ]
    }

    The original evidence is preserved under "evidence".
    """

    if not isinstance(
        correlated_group,
        dict,
    ):
        raise TypeError(
            "correlated_group must be a dictionary."
        )

    sources = get_sources(
        correlated_group
    )

    hazard_types = correlated_group.get(
        "hazard_types",
        [],
    )

    event_ids = correlated_group.get(
        "event_ids",
        [],
    )

    events = correlated_group.get(
        "events",
        [],
    )

    if not isinstance(
        hazard_types,
        list,
    ):
        hazard_types = []

    if not isinstance(
        event_ids,
        list,
    ):
        event_ids = []

    if not isinstance(
        events,
        list,
    ):
        events = []

    return {

        "corroborated":
            is_corroborated(
                correlated_group
            ),

        "source_count":
            len(sources),

        "sources":
            sources,

        "hazard_types":
            sorted(
                {
                    str(hazard)
                    for hazard in hazard_types
                    if hazard
                }
            ),

        "event_count":
            correlated_group.get(
                "event_count",
                len(events),
            ),

        "event_ids":
            [
                str(event_id)
                for event_id in event_ids
                if event_id
            ],

        "evidence":
            correlated_group,

    }


# ============================================================
# MULTI-GROUP EVIDENCE
# ============================================================


def build_risk_evidence_from_groups(
    correlated_groups: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Convert multiple correlated evidence groups
    into risk-evidence metadata.

    No risk calculation is performed.
    """

    if not isinstance(
        correlated_groups,
        list,
    ):
        raise TypeError(
            "correlated_groups must be a list."
        )

    return [
        build_risk_evidence(
            group
        )
        for group in correlated_groups
        if isinstance(
            group,
            dict,
        )
    ]


# ============================================================
# HAZARD FILTERING
# ============================================================


def filter_evidence_by_hazard(
    evidence: list[dict[str, Any]],
    hazard_type: str,
) -> list[dict[str, Any]]:
    """
    Return evidence groups matching a specific hazard.
    """

    if not isinstance(
        evidence,
        list,
    ):
        raise TypeError(
            "evidence must be a list."
        )

    return [

        item

        for item in evidence

        if hazard_type
        in item.get(
            "hazard_types",
            [],
        )

    ]


# ============================================================
# SOURCE FILTERING
# ============================================================


def filter_multi_source_evidence(
    evidence: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Return only evidence groups supported by
    at least two unique sources.
    """

    if not isinstance(
        evidence,
        list,
    ):
        raise TypeError(
            "evidence must be a list."
        )

    return [

        item

        for item in evidence

        if item.get(
            "corroborated",
            False,
        )

    ]