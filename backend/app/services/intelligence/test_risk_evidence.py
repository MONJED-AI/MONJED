"""
MONJED - Risk Evidence Tests

Tests:
- Source analysis
- Multi-source corroboration
- Risk evidence construction
- Evidence filtering

This test does NOT:
- calculate risk scores
- modify risk scores
- generate alerts
- call generative AI
- send notifications
"""


from .risk_evidence import (
    build_risk_evidence,
    build_risk_evidence_from_groups,
    filter_evidence_by_hazard,
    filter_multi_source_evidence,
    get_source_count,
    get_sources,
    is_corroborated,
)


# ============================================================
# HELPERS
# ============================================================


def assert_equal(
    actual,
    expected,
    message,
):

    if actual != expected:

        raise AssertionError(
            f"{message}: expected {expected}, got {actual}"
        )


def assert_true(
    condition,
    message,
):

    if not condition:

        raise AssertionError(
            message
        )


# ============================================================
# TEST DATA
# ============================================================


def build_correlated_group():

    return {

        "correlation_id":
            "corr_test_001",

        "event_count":
            2,

        "sources":
            [
                "USGS",
                "GDACS",
            ],

        "hazard_types":
            [
                "earthquake",
            ],

        "event_ids":
            [
                "eq_001",
                "gdacs_eq_001",
            ],

        "events":
            [
                {
                    "event_id":
                        "eq_001",

                    "source":
                        "USGS",
                },

                {
                    "event_id":
                        "gdacs_eq_001",

                    "source":
                        "GDACS",
                },
            ],

    }


# ============================================================
# SOURCE ANALYSIS TEST
# ============================================================


def test_source_analysis():

    group = build_correlated_group()

    assert_equal(
        get_source_count(group),
        2,
        "Source count",
    )

    assert_equal(
        get_sources(group),
        [
            "GDACS",
            "USGS",
        ],
        "Sources",
    )

    print(
        "PASS: Source Analysis"
    )


# ============================================================
# CORROBORATION TEST
# ============================================================


def test_corroboration():

    group = build_correlated_group()

    assert_true(
        is_corroborated(group),
        "Two independent sources should be corroborated.",
    )

    single_source = {

        "sources":
            [
                "USGS",
            ]

    }

    assert_true(
        not is_corroborated(
            single_source
        ),
        "Single source should not be corroborated.",
    )

    print(
        "PASS: Multi-Source Corroboration"
    )


# ============================================================
# RISK EVIDENCE TEST
# ============================================================


def test_risk_evidence():

    group = build_correlated_group()

    evidence = build_risk_evidence(
        group
    )

    assert_true(
        evidence["corroborated"],
        "Evidence should be corroborated.",
    )

    assert_equal(
        evidence["source_count"],
        2,
        "Evidence source count",
    )

    assert_equal(
        evidence["sources"],
        [
            "GDACS",
            "USGS",
        ],
        "Evidence sources",
    )

    assert_equal(
        evidence["hazard_types"],
        [
            "earthquake",
        ],
        "Evidence hazard type",
    )

    assert_equal(
        evidence["event_count"],
        2,
        "Evidence event count",
    )

    assert_equal(
        evidence["event_ids"],
        [
            "eq_001",
            "gdacs_eq_001",
        ],
        "Evidence event IDs",
    )

    assert_true(
        evidence["evidence"] == group,
        "Original evidence must be preserved.",
    )

    print(
        "PASS: Risk Evidence"
    )


# ============================================================
# MULTIPLE GROUPS TEST
# ============================================================


def test_multiple_groups():

    groups = [

        build_correlated_group(),

        {

            "correlation_id":
                "corr_test_002",

            "event_count":
                1,

            "sources":
                [
                    "NASA_POWER",
                ],

            "hazard_types":
                [
                    "weather",
                ],

            "event_ids":
                [
                    "rain_001",
                ],

            "events":
                [
                    {
                        "event_id":
                            "rain_001",

                        "source":
                            "NASA_POWER",
                    }
                ],

        },

    ]

    evidence = (
        build_risk_evidence_from_groups(
            groups
        )
    )

    assert_equal(
        len(evidence),
        2,
        "Evidence group count",
    )

    earthquake_evidence = (
        filter_evidence_by_hazard(
            evidence,
            "earthquake",
        )
    )

    assert_equal(
        len(earthquake_evidence),
        1,
        "Earthquake evidence count",
    )

    multi_source = (
        filter_multi_source_evidence(
            evidence
        )
    )

    assert_equal(
        len(multi_source),
        1,
        "Multi-source evidence count",
    )

    print(
        "PASS: Evidence Filtering"
    )


# ============================================================
# RUN
# ============================================================


if __name__ == "__main__":

    print(
        """
========================================
MONJED RISK EVIDENCE TEST
========================================
"""
    )

    test_source_analysis()

    test_corroboration()

    test_risk_evidence()

    test_multiple_groups()

    print(
        """
========================================
PASS: Risk Evidence Layer is working.
========================================
"""
    )