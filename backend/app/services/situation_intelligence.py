from __future__ import annotations

from collections import Counter
from typing import Any


# ============================================================
# SITUATION INTELLIGENCE
# ============================================================
#
# Responsibility:
#   Build a deterministic, structured picture of the current
#   situation from already-produced backend intelligence.
#
# IMPORTANT:
#   This layer does NOT:
#       - calculate scientific risk
#       - change risk_score
#       - change risk_level
#       - change confidence
#       - make notification decisions
#       - override the Decision Engine
#       - verify community reports
#       - create rescue decisions
#       - assign volunteers
#
# It only correlates and summarizes existing facts so that
# downstream AI / alert layers can understand the situation.
# ============================================================


def _get_value(source: Any, key: str, default: Any = None) -> Any:
    """Read a value from either a dict-like object or an object."""
    if source is None:
        return default

    if isinstance(source, dict):
        return source.get(key, default)

    return getattr(source, key, default)


def _as_dict(source: Any) -> dict[str, Any]:
    """Return a shallow dictionary copy from a dict or compatible object."""
    if source is None:
        return {}

    if isinstance(source, dict):
        return dict(source)

    if hasattr(source, "model_dump"):
        return dict(source.model_dump())

    if hasattr(source, "__dict__"):
        return dict(vars(source))

    return {}


def _normalize_text(value: Any) -> str | None:
    """Normalize optional enum/string values to lowercase text."""
    if value is None:
        return None

    if hasattr(value, "value"):
        value = value.value

    value = str(value).strip().lower()
    return value or None


def _normalize_list(values: Any) -> list[str]:
    """Normalize a list of strings/enums and remove duplicates."""
    if not values:
        return []

    normalized: list[str] = []

    for value in values:
        item = _normalize_text(value)
        if item and item not in normalized:
            normalized.append(item)

    return normalized


def _merge_counts(*count_maps: Any) -> dict[str, int]:
    """Merge numeric counters without inventing values."""
    merged: Counter[str] = Counter()

    for count_map in count_maps:
        if not isinstance(count_map, dict):
            continue

        for key, value in count_map.items():
            try:
                numeric_value = int(value)
            except (TypeError, ValueError):
                continue

            if numeric_value >= 0:
                merged[str(key)] += numeric_value

    return dict(merged)


def _extract_source_names(
    intelligence: Any,
) -> list[str]:
    """
    Extract source names from multi-source evidence.

    Supports the current correlated-evidence shape:
        {"sources": [...]}

    and dataset-like objects containing:
        source / sources.
    """
    names: list[str] = []

    if intelligence is None:
        return names

    if isinstance(intelligence, dict):
        sources = intelligence.get("sources")

        if isinstance(sources, (list, tuple, set)):
            names.extend(_normalize_list(sources))

        source = intelligence.get("source")
        if source is not None:
            normalized = _normalize_text(source)
            if normalized and normalized not in names:
                names.append(normalized)

        datasets = intelligence.get("datasets", [])
        if isinstance(datasets, list):
            for dataset in datasets:
                for name in _extract_source_names(dataset):
                    if name not in names:
                        names.append(name)

        correlated = intelligence.get("correlated_evidence", [])
        if isinstance(correlated, list):
            for group in correlated:
                for name in _extract_source_names(group):
                    if name not in names:
                        names.append(name)

        return names

    source = _normalize_text(_get_value(intelligence, "source"))
    if source and source not in names:
        names.append(source)

    sources = _get_value(intelligence, "sources", [])
    for name in _normalize_list(sources):
        if name not in names:
            names.append(name)

    return names


def _collect_hazards(
    risk_assessment: Any,
    multi_source_intelligence: Any,
    community_intelligence: Any,
) -> list[str]:
    """Collect hazard labels already present in backend outputs."""
    hazards: list[str] = []

    for source in (
        risk_assessment,
        multi_source_intelligence,
        community_intelligence,
    ):
        if source is None:
            continue

        if isinstance(source, dict):
            values = []

            for key in ("hazard", "hazard_type", "incident_type"):
                value = source.get(key)
                if value is not None:
                    values.append(value)

            for key in ("hazards", "hazard_types"):
                value = source.get(key)
                if isinstance(value, (list, tuple, set)):
                    values.extend(value)

        else:
            values = [
                _get_value(source, "hazard"),
                _get_value(source, "hazard_type"),
                _get_value(source, "incident_type"),
            ]

        for value in values:
            normalized = _normalize_text(value)
            if normalized and normalized not in hazards:
                hazards.append(normalized)

    return hazards


def _build_evidence_summary(
    multi_source_intelligence: Any,
    community_intelligence: Any,
    distress_intelligence: Any,
) -> dict[str, Any]:
    """Summarize existing evidence without assigning risk."""
    community = _as_dict(community_intelligence)
    distress = _as_dict(distress_intelligence)

    evidence_counts = _merge_counts(
        community.get("evidence_counts"),
        distress.get("evidence_counts"),
    )

    assistance_counts = _merge_counts(
        community.get("assistance_counts"),
        distress.get("assistance_counts"),
    )

    severity_counts = _merge_counts(
        community.get("severity_counts"),
        distress.get("severity_counts"),
    )

    sources = _extract_source_names(multi_source_intelligence)

    return {
        "external_sources": sources,
        "external_source_count": len(sources),
        "community_report_count": int(
            community.get(
                "total_reports",
                distress.get("total_reports", 0),
            )
            or 0
        ),
        "verified_community_reports": int(
            distress.get("verified_reports", 0) or 0
        ),
        "unverified_community_reports": int(
            distress.get("unverified_reports", 0) or 0
        ),
        "evidence_counts": evidence_counts,
        "assistance_counts": assistance_counts,
        "severity_counts": severity_counts,
        "distress_signals": _normalize_list(
            distress.get("distress_signals", [])
        ),
        "verified_status": (
            distress.get("verified_status", "unverified")
            or "unverified"
        ),
    }


def _build_operational_context(
    decision: Any,
    distress_intelligence: Any,
    accessibility_intelligence: Any,
) -> dict[str, Any]:
    """
    Summarize operational context that has already been determined
    by backend services.
    """
    decision_data = _as_dict(decision)
    distress = _as_dict(distress_intelligence)
    accessibility = _as_dict(accessibility_intelligence)

    return {
        "decision_status": decision_data.get("decision_status"),
        "notification_required": decision_data.get(
            "notification_required"
        ),
        "current_action": decision_data.get("current_action"),
        "backup_action": decision_data.get("backup_action"),
        "people_trapped_count": int(
            distress.get("people_trapped_count", 0) or 0
        ),
        "assistance_needed_count": int(
            distress.get("assistance_needed_count", 0) or 0
        ),
        "human_review_required": bool(
            distress.get("human_review_required", False)
            or decision_data.get("decision_status")
            == "human_review_required"
        ),
        "accessibility_needs": _normalize_list(
            accessibility.get("accessibility_needs", [])
        ),
        "accessibility_assistance_recommended": bool(
            accessibility.get(
                "assistance_request_recommended",
                False,
            )
        ),
    }


def analyze_situation(
    *,
    risk_assessment: Any = None,
    decision: Any = None,
    multi_source_intelligence: Any = None,
    community_intelligence: Any = None,
    distress_intelligence: Any = None,
    accessibility_intelligence: Any = None,
) -> dict[str, Any]:
    """
    Build a structured situation context from existing backend outputs.

    The function is intentionally deterministic. It does not calculate
    a new risk score or make a new operational decision.

    All scientific risk values remain read-only context copied from the
    existing Risk Assessment.
    """
    risk = _as_dict(risk_assessment)
    community = _as_dict(community_intelligence)
    distress = _as_dict(distress_intelligence)
    accessibility = _as_dict(accessibility_intelligence)

    hazards = _collect_hazards(
        risk_assessment,
        multi_source_intelligence,
        community_intelligence,
    )

    evidence_summary = _build_evidence_summary(
        multi_source_intelligence,
        community_intelligence,
        distress_intelligence,
    )

    operational_context = _build_operational_context(
        decision,
        distress_intelligence,
        accessibility_intelligence,
    )

    incident_type = (
        community.get("incident_type")
        or distress.get("incident_type")
    )

    potential_incident = bool(
        community.get("potential_incident", False)
    )

    situation_signals = list(
        dict.fromkeys(
            [
                *evidence_summary["distress_signals"],
                *(
                    ["potential_incident"]
                    if potential_incident
                    else []
                ),
            ]
        )
    )

    risk_context = {
        "hazard": risk.get("hazard"),
        "zone_id": risk.get("zone_id"),
        "risk_score": risk.get("risk_score"),
        "risk_level": risk.get("risk_level"),
        "confidence": risk.get("confidence"),
    }

    return {
        "zone_id": (
            risk.get("zone_id")
            or community.get("zone_id")
            or distress.get("zone_id")
            or accessibility.get("zone_id")
        ),
        "hazards": hazards,
        "incident_type": incident_type,
        "potential_incident": potential_incident,
        "situation_signals": situation_signals,
        "risk_context": risk_context,
        "evidence_summary": evidence_summary,
        "operational_context": operational_context,
        "source": "MONJED_SITUATION_INTELLIGENCE",
    }


def get_situation_summary(
    situation: dict[str, Any],
) -> dict[str, Any]:
    """Return a compact situation context for downstream consumers."""
    evidence = situation.get("evidence_summary", {})
    operational = situation.get("operational_context", {})
    risk = situation.get("risk_context", {})

    return {
        "zone_id": situation.get("zone_id"),
        "hazards": situation.get("hazards", []),
        "incident_type": situation.get("incident_type"),
        "potential_incident": situation.get(
            "potential_incident",
            False,
        ),
        "situation_signals": situation.get(
            "situation_signals",
            [],
        ),
        "risk_level": risk.get("risk_level"),
        "risk_score": risk.get("risk_score"),
        "confidence": risk.get("confidence"),
        "external_source_count": evidence.get(
            "external_source_count",
            0,
        ),
        "community_report_count": evidence.get(
            "community_report_count",
            0,
        ),
        "verified_community_reports": evidence.get(
            "verified_community_reports",
            0,
        ),
        "unverified_community_reports": evidence.get(
            "unverified_community_reports",
            0,
        ),
        "people_trapped_count": operational.get(
            "people_trapped_count",
            0,
        ),
        "assistance_needed_count": operational.get(
            "assistance_needed_count",
            0,
        ),
        "human_review_required": operational.get(
            "human_review_required",
            False,
        ),
    }
