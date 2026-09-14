from __future__ import annotations

from collections import Counter
from typing import Any


# ============================================================
# DISTRESS INTELLIGENCE
# ============================================================

DISTRESS_EVIDENCE_TYPES = {
    "people_trapped",
    "building_damage",
    "infrastructure_damage",
    "blocked_road",
    "rising_water",
}

ASSISTANCE_INDICATORS = {
    "help_needed",
    "transportation_needed",
    "mobility_assistance_needed",
}

HIGH_DISTRESS_SEVERITIES = {
    "high",
    "critical",
}


def _get_analysis(report: Any) -> Any:
    """
    Safely return the analysis object from a community report.
    """
    return getattr(report, "analysis", None)


def _get_value(
    report: Any,
    field: str,
    default: Any = None,
) -> Any:
    """
    Read a field from the report analysis without assuming
    whether the object is Pydantic-based or dictionary-based.
    """
    analysis = _get_analysis(report)

    if analysis is None:
        return default

    if isinstance(analysis, dict):
        return analysis.get(field, default)

    return getattr(analysis, field, default)


def _get_report_zone(report: Any) -> str | None:
    """
    Return the report zone_id.
    """
    if isinstance(report, dict):
        return report.get("zone_id")

    return getattr(report, "zone_id", None)


def _get_report_id(report: Any) -> str | None:
    """
    Return the report ID when available.
    """
    if isinstance(report, dict):
        return report.get("report_id")

    return getattr(report, "report_id", None)


def _get_report_verified(report: Any) -> bool:
    """
    Community reports remain unverified by default.
    """
    if isinstance(report, dict):
        return bool(report.get("verified", False))

    return bool(getattr(report, "verified", False))


def _is_distress_indicator_active(
    report: Any,
    indicator: str,
) -> bool:
    """
    Determine whether a specific distress indicator is active.
    """
    return bool(
        _get_value(
            report,
            indicator,
            False,
        )
    )


def _severity_value(report: Any) -> str | None:
    """
    Return normalized report severity.
    """
    severity = _get_value(
        report,
        "severity",
    )

    if severity is None:
        return None

    if hasattr(severity, "value"):
        severity = severity.value

    return str(severity).lower()


def _count_indicators(
    reports: list[Any],
    indicators: set[str],
) -> Counter:
    """
    Count active indicators across community reports.
    """
    counts = Counter()

    for report in reports:
        for indicator in indicators:
            if _is_distress_indicator_active(
                report,
                indicator,
            ):
                counts[indicator] += 1

    return counts


def analyze_distress(
    reports: list[Any],
    *,
    zone_id: str | None = None,
) -> dict:
    """
    Aggregate community distress intelligence.

    This layer:
    - summarizes distress signals from community reports
    - identifies assistance needs
    - counts severe reports
    - preserves report-level uncertainty
    - does NOT calculate scientific risk
    - does NOT modify risk_score, risk_level, or confidence
    - does NOT make notification decisions
    - does NOT verify community reports
    - does NOT replace the Decision Engine
    """

    # ========================================================
    # 1. Optional Zone Filtering
    # ========================================================

    if zone_id is not None:
        reports = [
            report
            for report in reports
            if _get_report_zone(report) == zone_id
        ]

    # ========================================================
    # 2. Evidence Counts
    # ========================================================

    evidence_counts = _count_indicators(
        reports,
        DISTRESS_EVIDENCE_TYPES,
    )

    # Keep the output schema stable even when
    # an indicator has zero occurrences.
    for indicator in DISTRESS_EVIDENCE_TYPES:
        evidence_counts.setdefault(
            indicator,
            0,
        )

    # ========================================================
    # 3. Assistance Counts
    # ========================================================

    assistance_counts = _count_indicators(
        reports,
        ASSISTANCE_INDICATORS,
    )

    # Keep the output schema stable even when
    # an indicator has zero occurrences.
    for indicator in ASSISTANCE_INDICATORS:
        assistance_counts.setdefault(
            indicator,
            0,
        )

    # ========================================================
    # 4. Severity Counts
    # ========================================================

    severity_counts = Counter()

    for report in reports:
        severity = _severity_value(report)

        if severity is not None:
            severity_counts[severity] += 1

    # ========================================================
    # 5. High/Critical Distress
    # ========================================================

    severe_reports = sum(
        severity_counts[level]
        for level in HIGH_DISTRESS_SEVERITIES
    )

    # ========================================================
    # 6. Verification Status
    # ========================================================

    verified_reports = sum(
        1
        for report in reports
        if _get_report_verified(report)
    )

    unverified_reports = (
        len(reports) - verified_reports
    )

    # ========================================================
    # 7. Specific Distress Counts
    # ========================================================

    people_trapped_count = evidence_counts[
        "people_trapped"
    ]

    assistance_needed_count = sum(
        assistance_counts.values()
    )

    # ========================================================
    # 8. Distress Signals
    # ========================================================

    distress_signals: list[str] = []

    if people_trapped_count > 0:
        distress_signals.append(
            "people_trapped"
        )

    if evidence_counts["building_damage"] > 0:
        distress_signals.append(
            "building_damage"
        )

    if evidence_counts["infrastructure_damage"] > 0:
        distress_signals.append(
            "infrastructure_damage"
        )

    if evidence_counts["blocked_road"] > 0:
        distress_signals.append(
            "blocked_road"
        )

    if evidence_counts["rising_water"] > 0:
        distress_signals.append(
            "rising_water"
        )

    if assistance_needed_count > 0:
        distress_signals.append(
            "assistance_needed"
        )

    if severe_reports > 0:
        distress_signals.append(
            "severe_reports"
        )

    # ========================================================
    # 9. Report IDs
    # ========================================================

    report_ids = [
        report_id
        for report in reports
        if (
            report_id := _get_report_id(report)
        ) is not None
    ]

    # ========================================================
    # 10. Verification Classification
    # ========================================================

    if verified_reports and unverified_reports:
        verified_status = "mixed"

    elif verified_reports:
        verified_status = "verified"

    else:
        verified_status = "unverified"

    # ========================================================
    # 11. Final Distress Intelligence
    # ========================================================

    return {
        "zone_id": zone_id,
        "total_reports": len(reports),

        "verified_reports": verified_reports,
        "unverified_reports": unverified_reports,

        "evidence_counts": dict(
            evidence_counts
        ),

        "assistance_counts": dict(
            assistance_counts
        ),

        "severity_counts": dict(
            severity_counts
        ),

        "people_trapped_count": (
            people_trapped_count
        ),

        "assistance_needed_count": (
            assistance_needed_count
        ),

        "severe_reports_count": (
            severe_reports
        ),

        "distress_signals": distress_signals,

        "report_ids": report_ids,

        "source": (
            "MONJED_COMMUNITY_REPORTS"
        ),

        "verified_status": verified_status,
    }


def has_critical_distress(
    distress: dict,
) -> bool:
    """
    Identify whether the aggregated distress intelligence
    contains an immediate high-priority human distress signal.

    This is NOT an emergency decision and does not trigger
    notification by itself.
    """
    return (
        distress.get(
            "people_trapped_count",
            0,
        ) > 0
        or distress.get(
            "severe_reports_count",
            0,
        ) > 0
    )


def get_distress_summary(
    distress: dict,
) -> dict:
    """
    Return a compact summary suitable for downstream
    Decision Engine / AI Adapter integration.
    """
    return {
        "total_reports": distress.get(
            "total_reports",
            0,
        ),
        "people_trapped": distress.get(
            "people_trapped_count",
            0,
        ),
        "assistance_needed": distress.get(
            "assistance_needed_count",
            0,
        ),
        "severe_reports": distress.get(
            "severe_reports_count",
            0,
        ),
        "distress_signals": distress.get(
            "distress_signals",
            [],
        ),
        "verified_status": distress.get(
            "verified_status",
            "unverified",
        ),
    }