from datetime import datetime, timedelta, timezone
import logging

from fastapi import APIRouter, Depends, HTTPException, Query

from app.services.auth_service import require_roles

from app.schemas.risk import (
    FloodRiskInput,
    EarthquakeRiskInput,
    RiskAssessment,
)

from app.schemas.decision import (
    DecisionInput,
    FinalDecision,
)

from app.schemas.pipeline import (
    MonjedAssessment,
)

from app.schemas.accessibility import (
    AccessibilityNeed,
    AccessibilityProfile,
)

from app.schemas.assistance import (
    AssistanceRequestRecord,
)

from app.services.flood_risk import (
    calculate_flood_risk,
)

from app.services.earthquake_risk import (
    calculate_earthquake_risk,
)

from app.services.community_report_store import (
    get_recent_reports,
)

from app.services.community_evidence_mapper import (
    reports_to_evidence,
)

from app.services.accessibility_adapter import (
    adapt_decision_for_accessibility,
)

from app.services.accessibility_intelligence import (
    analyze_accessibility_requirements,
)

from app.services.community_intelligence import (
    analyze_zone_reports,
)

from app.services.distress_intelligence import (
    analyze_distress,
)

from app.services.situation_intelligence import (
    analyze_situation,
)

from app.services.assistance_store import (
    create_decision_assistance_request,
)

from app.engines.decision import (
    evaluate_decision,
)

from app.services.ai_adapter import (
    build_ai_payload,
)

from AI.ai_alert.alert_service import (
    generate_alert,
)

from AI.ai_alert.failsafe_composer import (
    compose_failsafe_alert,
)

from app.services.persistence_service import (
    safe_persist_assessment,
)

from app.services.alert_normalizer import (
    normalize_alert,
)

from app.services.alert_dispatcher import (
    dispatch_alert,
)

from app.services.sms.recipients import (
    get_sms_recipients_for_zone,
)

from app.services.intelligence.intelligence_aggregator import (
    IntelligenceAggregator,
)

from app.services.intelligence.risk_intelligence_adapter import (
    build_earthquake_risk_input,
    build_flood_risk_input,
)

from app.services.intelligence.risk_evidence import (
    build_risk_evidence_from_groups,
)


from database.alerts_repository import (
    create_alert,
)


router = APIRouter(
    prefix="/pipeline",
    tags=["MONJED Pipeline"],
)

logger = logging.getLogger(__name__)


# ============================================================
# MULTI-SOURCE INTELLIGENCE HELPERS
# ============================================================

def _require_coordinates(data):
    """Require zone coordinates for production intelligence collection."""
    if data.latitude is None or data.longitude is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "latitude and longitude are required for MONJED "
                "multi-source intelligence collection"
            ),
        )

    return data.latitude, data.longitude


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _safe_collect_one(aggregator, source_name, **kwargs):
    """Collect one real source and convert source failures to 502."""
    try:
        return aggregator.collect_one(source_name, **kwargs)
    except Exception as exc:
        logger.exception("Intelligence source %s failed", source_name)
        raise HTTPException(
            status_code=502,
            detail=f"MONJED intelligence source {source_name} is temporarily unavailable.",
        ) from exc


def _collect_flood_intelligence(data):
    """Collect the 48-hour NASA POWER window needed by the flood adapter."""
    latitude, longitude = _require_coordinates(data)
    endtime = _utc_now()
    starttime = endtime - timedelta(hours=48)

    aggregator = IntelligenceAggregator()

    return _safe_collect_one(
        aggregator,
        "NASA_POWER",
        latitude=latitude,
        longitude=longitude,
        starttime=starttime,
        endtime=endtime,
    )


def _collect_earthquake_intelligence(data):
    """Collect USGS primary evidence plus GDACS corroborating evidence."""
    latitude, longitude = _require_coordinates(data)
    endtime = _utc_now()
    starttime = endtime - timedelta(days=30)

    aggregator = IntelligenceAggregator()

    usgs_dataset = _safe_collect_one(
        aggregator,
        "USGS",
        starttime=starttime,
        endtime=endtime,
        latitude=latitude,
        longitude=longitude,
        max_radius_km=500.0,
        min_magnitude=4.0,
        limit=100,
    )

    # GDACS is corroborating evidence. Its outage must not discard a valid
    # USGS assessment, which is the primary earthquake source.
    try:
        gdacs_dataset = aggregator.collect_one(
            "GDACS",
            starttime=starttime,
            endtime=endtime,
            event_types=["EQ"],
            limit=100,
        )
    except Exception:
        logger.exception("Optional intelligence source GDACS failed")
        gdacs_dataset = None

    combined = aggregator.combine_with_correlation(
        [dataset for dataset in (usgs_dataset, gdacs_dataset) if dataset is not None]
    )

    evidence_groups = combined.get(
        "correlated_evidence",
        [],
    )

    risk_evidence = build_risk_evidence_from_groups(
        evidence_groups
    )

    return usgs_dataset, gdacs_dataset, risk_evidence


def _append_intelligence_evidence(
    reasons: list[str],
    risk_evidence: list[dict],
) -> list[str]:
    """Expose source corroboration to downstream AI without changing risk."""
    enriched = list(reasons)

    corroborated_groups = [
        item
        for item in risk_evidence
        if item.get("corroborated")
    ]

    if corroborated_groups:
        sources = sorted({
            source
            for item in corroborated_groups
            for source in item.get("sources", [])
        })
        enriched.append(
            "Independent intelligence sources corroborated "
            "at least one earthquake event: "
            + ", ".join(sources)
            + "."
        )

    return enriched


# ============================================================
# DECISION BUILDER
# ============================================================


def build_final_decision(
    risk: RiskAssessment,
) -> FinalDecision:
    """
    Combine scientific risk assessment with recent community
    evidence to produce the operational decision.

    Community evidence may modify operational actions,
    but it does NOT modify the scientific risk score.
    """

    reports = get_recent_reports(
        zone_id=risk.zone_id,
        max_age_minutes=180,
    )

    evidence = reports_to_evidence(
        reports
    )

    decision_input = DecisionInput(
        hazard=risk.hazard,
        zone_id=risk.zone_id,
        risk_score=risk.risk_score,
        risk_level=risk.risk_level,
        confidence=risk.confidence,
        evidence=evidence,
    )

    decision_result = evaluate_decision(
        decision_input
    )

    return FinalDecision(
        **decision_result
    )


# ============================================================
# ACCESSIBILITY LAYER
# ============================================================


def build_situation_intelligence(
    risk: RiskAssessment,
    decision: FinalDecision,
    multi_source_intelligence,
    accessibility_needs: list[AccessibilityNeed] | None,
) -> dict:
    """Build read-only situation context from approved backend outputs."""
    reports = get_recent_reports(
        zone_id=risk.zone_id,
        max_age_minutes=180,
    )

    community_intelligence = analyze_zone_reports(reports)
    distress_intelligence = analyze_distress(
        reports,
        zone_id=risk.zone_id,
    )

    accessibility_intelligence = None
    if accessibility_needs:
        profile = AccessibilityProfile(
            accessibility_needs=accessibility_needs
        )
        accessibility_intelligence = analyze_accessibility_requirements(
            decision=decision,
            profile=profile,
        )

    return analyze_situation(
        risk_assessment=risk,
        decision=decision,
        multi_source_intelligence=multi_source_intelligence,
        community_intelligence=community_intelligence,
        distress_intelligence=distress_intelligence,
        accessibility_intelligence=accessibility_intelligence,
    )


def build_accessible_action(
    decision: FinalDecision,
    accessibility_needs: list[AccessibilityNeed] | None,
):
    """
    Adapt backend-approved actions for accessibility needs.

    Accessibility does NOT modify scientific risk.
    """

    if not accessibility_needs:
        return None

    profile = AccessibilityProfile(
        accessibility_needs=accessibility_needs
    )

    return adapt_decision_for_accessibility(
        decision=decision,
        profile=profile,
    )


# ============================================================
# HUMAN ASSISTANCE ESCALATION
# ============================================================


def build_assistance_request(
    decision: FinalDecision,
    accessibility_needs: list[AccessibilityNeed] | None,
) -> AssistanceRequestRecord | None:
    """
    Automatically create an assistance request when the
    deterministic Decision Engine requires human review.

    Current safety policy:

    people_trapped
        -> human_review_required
        -> critical rescue_support request
        -> trained responder required

    IMPORTANT:
    - This does NOT automatically assign a responder.
    - Matching remains controlled by the safety-aware
      volunteer matching layer.
    - Community reports remain unverified unless separately
      confirmed.
    """

    # --------------------------------------------------------
    # 1. ESCALATE ONLY HUMAN-REVIEW DECISIONS
    # --------------------------------------------------------

    if (
        decision.decision_status
        != "human_review_required"
    ):
        return None

    # --------------------------------------------------------
    # 2. LOAD RECENT COMMUNITY REPORTS
    # --------------------------------------------------------

    reports = get_recent_reports(
        zone_id=decision.zone_id,
        max_age_minutes=180,
    )

    # --------------------------------------------------------
    # 3. IDENTIFY REPORTS SUPPORTING THE ESCALATION
    #
    # Currently people_trapped is the safety-critical signal
    # that triggers human_review_required.
    # --------------------------------------------------------

    escalation_reports = [
        report
        for report in reports
        if report.analysis.people_trapped
    ]

    # Human review should currently have a corresponding
    # trapped-person report.
    #
    # If none exists, fail safely instead of inventing
    # location/report metadata.

    if not escalation_reports:

        print(
            "MONJED assistance escalation warning: "
            "human_review_required was produced, but no recent "
            "people_trapped report was found."
        )

        return None

    # --------------------------------------------------------
    # 4. USE MOST RECENT RELEVANT LOCATION
    # --------------------------------------------------------

    latest_report = max(
        escalation_reports,
        key=lambda report: report.created_at,
    )

    location = latest_report.location

    # --------------------------------------------------------
    # 5. TRACE SOURCE REPORTS
    # --------------------------------------------------------

    source_report_ids = [
        report.report_id
        for report in escalation_reports
    ]

    # Remove duplicates while preserving order.

    source_report_ids = list(
        dict.fromkeys(
            source_report_ids
        )
    )

    # --------------------------------------------------------
    # 6. ACCESSIBILITY METADATA
    # --------------------------------------------------------

    normalized_accessibility_needs = list(
        dict.fromkeys(
            accessibility_needs or []
        )
    )

    # --------------------------------------------------------
    # 7. CREATE SAFE SYSTEM-GENERATED REQUEST
    # --------------------------------------------------------

    return create_decision_assistance_request(
        zone_id=decision.zone_id,
        location=location,
        hazard=decision.hazard,
        request_type="rescue_support",
        priority="critical",
        description=(
            "Human review is required because recent community "
            "evidence indicates that people may be trapped. "
            "Trained rescue assistance is required. "
            "Community evidence remains unverified unless "
            "separately confirmed."
        ),
        evidence_used=decision.evidence_used,
        source_report_ids=source_report_ids,
        accessibility_needs=(
            normalized_accessibility_needs
        ),
        requires_trained_responder=True,
    )


# ============================================================
# AI COMMUNICATION LAYER
# ============================================================


def add_ai_alert(
    assessment: MonjedAssessment,
    accessibility_action=None,
) -> MonjedAssessment:
    """
    Complete MONJED OpenAI communication + delivery pipeline.

    Flow:

    deterministic backend assessment
        ->
    OpenAI AI communication
        ->
    protected alert normalization
        ->
    core persistence
        ->
    recipient selection
        ->
    dashboard / SMS / voice dispatch
        ->
    final alert + delivery persistence

    IMPORTANT:
    - Generative AI cannot modify scientific risk.
    - Generative AI cannot modify the deterministic decision.
    - MongoDB cannot modify risk or decision.
    - SMS / Voice are gated by backend notification_required.
    """

    # ========================================================
    # 1. BUILD BACKEND-OWNED AI PAYLOAD
    # ========================================================

    backend_payload = build_ai_payload(
        assessment=assessment,
        accessibility=accessibility_action,
    )

    # ========================================================
    # 2. OPENAI AI COMMUNICATION
    # ========================================================

    # The deterministic risk/decision pipeline remains available if the AI
    # provider is unavailable, rate-limited, or returns invalid output.
    # If backend_payload itself fails fail-closed composition validation,
    # log a redacted diagnostic and raise instead of silently normalizing {}.
    try:
        raw_ai_alert = generate_alert(
            backend_payload
        )
    except Exception as exc:
        logger.warning(
            "AI alert generation failed (%s); falling back to deterministic multilingual fail-safe composer for zone %s",
            type(exc).__name__,
            assessment.risk.zone_id,
        )
        try:
            raw_ai_alert = compose_failsafe_alert(
                backend_payload,
                reason="pipeline_ai_outage_fallback",
            )
        except Exception as comp_exc:
            logger.error(
                "Fail-closed deterministic alert composition failed (%s) for zone %s",
                type(comp_exc).__name__,
                assessment.risk.zone_id,
            )
            raise

    # ========================================================
    # 3. PROTECTED NORMALIZATION
    #
    # Backend values remain authoritative.
    # ========================================================

    normalized_alert = normalize_alert(
        ai_alert=raw_ai_alert,
        backend_payload=backend_payload,
    )

    # ========================================================
    # 4. FINAL API ASSESSMENT
    # ========================================================

    final_assessment = MonjedAssessment(
        country=assessment.country,
        risk=assessment.risk,
        decision=assessment.decision,
        accessible_action=(
            assessment.accessible_action
        ),
        assistance_request=(
            assessment.assistance_request
        ),
        situation_intelligence=(
            assessment.situation_intelligence
        ),
        ai_alert=normalized_alert,
    )

    # ========================================================
    # 5. PERSIST SCIENTIFIC RISK + DECISION
    # ========================================================

    persistence_result = (
        safe_persist_assessment(
            final_assessment
        )
    )

    # ========================================================
    # 6. RECIPIENT SELECTION
    # ========================================================

    sms_recipients = []

    if normalized_alert.get(
        "notification_required",
        False,
    ):

        sms_recipients = get_sms_recipients_for_zone(
            assessment.risk.zone_id
        )

    # ========================================================
    # 7. DELIVERY
    #
    # Dispatcher itself respects notification_required.
    # Dashboard always receives the update.
    # ========================================================

    try:

        delivery_result = dispatch_alert(
            alert=normalized_alert,
            sms_recipients=sms_recipients,
        )

    except Exception as exc:

        print(
            "MONJED delivery warning: "
            f"{type(exc).__name__}: {exc}"
        )

        delivery_result = {
            "dashboard":
                None,

            "sms":
                [],

            "voice":
                {
                    "success":
                        False,

                    "error":
                        type(exc).__name__,
                },

            "notification_required":
                bool(
                    normalized_alert.get(
                        "notification_required",
                        False,
                    )
                ),
        }

    # ========================================================
    # 8. STORE FINAL NORMALIZED ALERT + DELIVERY RESULT
    # ========================================================

    alert_for_storage = dict(
        normalized_alert
    )

    if persistence_result.get(
        "success"
    ):

        alert_for_storage[
            "risk_id"
        ] = persistence_result.get(
            "risk_id"
        )

        alert_for_storage[
            "decision_id"
        ] = persistence_result.get(
            "decision_id"
        )

    try:

        create_alert(
            alert_data=alert_for_storage,
            delivery_result=delivery_result,
        )

    except Exception as exc:

        # Delivery already happened.
        # Database failure must not invalidate the assessment.

        print(
            "MONJED alert persistence warning: "
            f"{type(exc).__name__}: {exc}"
        )

    # ========================================================
    # 9. RETURN ASSESSMENT
    # ========================================================

    return final_assessment.model_copy(
        update={
            "delivery": delivery_result,
        }
    )


# ============================================================
# FLOOD PIPELINE
# ============================================================


@router.post(
    "/flood",
    response_model=MonjedAssessment,
    dependencies=[Depends(require_roles("admin"))],
)
def flood_pipeline(
    data: FloodRiskInput,
    accessibility_needs: list[AccessibilityNeed] | None = Query(
        default=None
    ),
):

    # --------------------------------------------------------
    # 1. REAL-WORLD FLOOD INTELLIGENCE
    # --------------------------------------------------------
    intelligence_dataset = _collect_flood_intelligence(data)

    # The operator-submitted rainfall values are the authoritative
    # inputs for the scientific flood-risk calculation.
    # NASA POWER remains available as external situation intelligence.
    flood_input = FloodRiskInput(
        zone_id=data.zone_id,
        country=data.country,
        rainfall_1h_mm=data.rainfall_1h_mm,
        rainfall_24h_mm=data.rainfall_24h_mm,
        previous_rainfall_24h_mm=data.previous_rainfall_24h_mm,
        data_age_minutes=data.data_age_minutes,
        latitude=data.latitude,
        longitude=data.longitude,
    )

    # --------------------------------------------------------
    # 2. SCIENTIFIC RISK ENGINE
    # --------------------------------------------------------
    risk_score, risk_level, reasons, confidence = (
        calculate_flood_risk(
            flood_input
        )
    )

    risk_assessment = RiskAssessment(
        hazard="flood",
        zone_id=data.zone_id,
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        reasons=reasons,
        evaluated_at=_utc_now(),
    )

    # --------------------------------------------------------
    # 3. OPERATIONAL DECISION ENGINE
    # --------------------------------------------------------
    decision = build_final_decision(
        risk_assessment
    )

    # --------------------------------------------------------
    # 4. ACCESSIBILITY LAYER
    # --------------------------------------------------------
    accessible_action = build_accessible_action(
        decision,
        accessibility_needs,
    )

    # --------------------------------------------------------
    # 5. HUMAN ASSISTANCE ESCALATION
    # --------------------------------------------------------
    assistance_request = (
        build_assistance_request(
            decision=decision,
            accessibility_needs=(
                accessibility_needs
            ),
        )
    )

    # --------------------------------------------------------
    # 6. SITUATION INTELLIGENCE
    # --------------------------------------------------------
    situation_intelligence = build_situation_intelligence(
        risk=risk_assessment,
        decision=decision,
        multi_source_intelligence={
            "datasets": [intelligence_dataset],
        },
        accessibility_needs=accessibility_needs,
    )

    # --------------------------------------------------------
    # 7. MONJED ASSESSMENT
    # --------------------------------------------------------
    assessment = MonjedAssessment(
        country=data.country,
        risk=risk_assessment,
        decision=decision,
        accessible_action=accessible_action,
        assistance_request=assistance_request,
        situation_intelligence=situation_intelligence,
    )

    # --------------------------------------------------------
    # 8. AI COMMUNICATION LAYER
    # --------------------------------------------------------
    return add_ai_alert(
        assessment,
        accessible_action,
    )


# ============================================================
# EARTHQUAKE PIPELINE
# ============================================================


@router.post(
    "/earthquake",
    response_model=MonjedAssessment,
    dependencies=[Depends(require_roles("admin"))],
)
def earthquake_pipeline(
    data: EarthquakeRiskInput,
    accessibility_needs: list[AccessibilityNeed] | None = Query(
        default=None
    ),
):

    # --------------------------------------------------------
    # 1. REAL-WORLD MULTI-SOURCE EARTHQUAKE INTELLIGENCE
    # --------------------------------------------------------
    usgs_dataset, gdacs_dataset, risk_evidence = (
        _collect_earthquake_intelligence(data)
    )

    # USGS remains the primary scientific event dataset.
    # GDACS is used as independent corroborating evidence.
    earthquake_input = build_earthquake_risk_input(
        usgs_dataset,
        zone_id=data.zone_id,
        zone_latitude=data.latitude,
        zone_longitude=data.longitude,
        country=data.country,
    )

    # --------------------------------------------------------
    # 2. SCIENTIFIC RISK / IMPACT ENGINE
    # --------------------------------------------------------
    risk_score, risk_level, reasons, confidence = (
        calculate_earthquake_risk(
            earthquake_input
        )
    )

    reasons = _append_intelligence_evidence(
        reasons,
        risk_evidence,
    )

    risk_assessment = RiskAssessment(
        hazard="earthquake",
        zone_id=data.zone_id,
        risk_score=risk_score,
        risk_level=risk_level,
        confidence=confidence,
        reasons=reasons,
        evaluated_at=_utc_now(),
    )

    # --------------------------------------------------------
    # 3. OPERATIONAL DECISION ENGINE
    # --------------------------------------------------------
    decision = build_final_decision(
        risk_assessment
    )

    # --------------------------------------------------------
    # 4. ACCESSIBILITY LAYER
    # --------------------------------------------------------
    accessible_action = build_accessible_action(
        decision,
        accessibility_needs,
    )

    # --------------------------------------------------------
    # 5. HUMAN ASSISTANCE ESCALATION
    # --------------------------------------------------------
    assistance_request = (
        build_assistance_request(
            decision=decision,
            accessibility_needs=(
                accessibility_needs
            ),
        )
    )

    # --------------------------------------------------------
    # 6. SITUATION INTELLIGENCE
    # --------------------------------------------------------
    situation_intelligence = build_situation_intelligence(
        risk=risk_assessment,
        decision=decision,
        multi_source_intelligence={
            "datasets": [
                dataset
                for dataset in (
                    usgs_dataset,
                    gdacs_dataset,
                )
                if dataset is not None
            ],
            "risk_evidence": risk_evidence,
        },
        accessibility_needs=accessibility_needs,
    )

    # --------------------------------------------------------
    # 7. MONJED ASSESSMENT
    # --------------------------------------------------------
    assessment = MonjedAssessment(
        country=data.country,
        risk=risk_assessment,
        decision=decision,
        accessible_action=accessible_action,
        assistance_request=assistance_request,
        situation_intelligence=situation_intelligence,
    )

    # --------------------------------------------------------
    # 8. AI COMMUNICATION LAYER
    # --------------------------------------------------------
    return add_ai_alert(
        assessment,
        accessible_action,
    )

