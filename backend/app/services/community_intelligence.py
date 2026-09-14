from collections import Counter

from app.schemas.community_report import CommunityReportRecord


def analyze_zone_reports(
    reports: list[CommunityReportRecord],
) -> dict:
    """
    Aggregate structured community evidence
    across multiple reports in the same zone.

    This service does NOT:
    - calculate scientific risk
    - verify reports
    - make emergency decisions
    """

    if not reports:
        return {
            "total_reports": 0,
            "zone_id": None,
            "hazard_counts": {},
            "severity_counts": {},
            "evidence_counts": {},
            "assistance_counts": {},
            "potential_incident": False,
        }

    zone_id = reports[0].zone_id

    hazard_counts = Counter()
    severity_counts = Counter()

    evidence_counts = {
        "rising_water": 0,
        "blocked_road": 0,
        "building_damage": 0,
        "infrastructure_damage": 0,
        "people_trapped": 0,
    }

    assistance_counts = {
        "transportation_needed": 0,
        "help_needed": 0,
        "mobility_assistance_needed": 0,
    }

    for report in reports:

        analysis = report.analysis

        hazard_counts[analysis.hazard_type.value] += 1
        severity_counts[analysis.severity.value] += 1

        if analysis.rising_water:
            evidence_counts["rising_water"] += 1

        if analysis.blocked_road:
            evidence_counts["blocked_road"] += 1

        if analysis.building_damage:
            evidence_counts["building_damage"] += 1

        if analysis.infrastructure_damage:
            evidence_counts["infrastructure_damage"] += 1

        if analysis.people_trapped:
            evidence_counts["people_trapped"] += 1

        if analysis.transportation_needed:
            assistance_counts["transportation_needed"] += 1

        if analysis.help_needed:
            assistance_counts["help_needed"] += 1

        if analysis.mobility_assistance_needed:
            assistance_counts["mobility_assistance_needed"] += 1

    # --------------------------------------------------------
    # Emerging incident detection
    # --------------------------------------------------------

    flood_reports = hazard_counts.get("flood", 0)
    earthquake_reports = hazard_counts.get("earthquake", 0)

    potential_incident = (
        flood_reports >= 3
        or earthquake_reports >= 3
    )

    if flood_reports >= 3:
        incident_type = "flood"

    elif earthquake_reports >= 3:
        incident_type = "earthquake"

    else:
        incident_type = None

    return {
        "zone_id": zone_id,
        "total_reports": len(reports),

        "hazard_counts": dict(hazard_counts),
        "severity_counts": dict(severity_counts),

        "evidence_counts": evidence_counts,
        "assistance_counts": assistance_counts,

        "potential_incident": potential_incident,
        "incident_type": incident_type,
    }