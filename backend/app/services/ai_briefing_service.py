"""
MONJED AI - Briefing & AI Intelligence Status Service

Provides:
    1. AI stack health, capabilities, and zero-PII security telemetry
       (`get_ai_stack_status`).
    2. Deterministic, multilingual operational situation briefings
       (`generate_situation_briefing`) that summarize already-approved
       backend risk/decision/situation intelligence without ever
       recalculating risk or mutating operational decisions.

Core Invariant:
    "The system decides. AI communicates."
"""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
import os
from typing import Any, Dict, List
import uuid

from AI.ai_alert.alert_service import get_ai_alert_metrics
from AI.ai_alert.constants import (
    SUPPORTED_ACCESSIBILITY_NEEDS,
    SUPPORTED_HAZARDS,
    SUPPORTED_LANGUAGES,
    get_hazard_label,
    get_risk_level_label,
    normalize_language_code,
)
from AI.ai_alert.prompt_guard import (
    get_prompt_guard_telemetry,
    scan_untrusted_text,
)


_BRIEFING_COPY: Dict[str, Dict[str, str]] = {
    "en": {
        "headline_fmt": "MONJED Situation Briefing — {zone_id} ({country})",
        "summary_fmt": (
            "Zone {zone_id} ({country}) is currently assessed at {level} {hazard} risk "
            "with decision status '{status}'."
        ),
        "summary_monitoring_fmt": (
            "Zone {zone_id} ({country}) is under routine monitoring with no active high-risk hazard."
        ),
        "uncertainty": (
            "Community reports remain unverified operational context unless separately confirmed by authorities."
        ),
    },
    "ar": {
        "headline_fmt": "موجز الوضع الميداني من MONJED — {zone_id} ({country})",
        "summary_fmt": (
            "تم تقييم المنطقة {zone_id} ({country}) بمستوى خطر {level} لحالة {hazard} "
            "مع حالة القرار '{status}'."
        ),
        "summary_monitoring_fmt": (
            "المنطقة {zone_id} ({country}) تحت المتابعة الاعتيادية دون رصد خطر مرتفع نشط."
        ),
        "uncertainty": (
            "تبقى البلاغات المجتمعية سياقًا تشغيليًا غير مؤكد ما لم يتم التحقق منها بشكل مستقل."
        ),
    },
    "fr": {
        "headline_fmt": "Point de situation MONJED — {zone_id} ({country})",
        "summary_fmt": (
            "La zone {zone_id} ({country}) est évaluée au niveau de risque {level} ({hazard}) "
            "avec le statut décisionnel '{status}'."
        ),
        "summary_monitoring_fmt": (
            "La zone {zone_id} ({country}) est en surveillance normale sans risque élevé actif."
        ),
        "uncertainty": (
            "Les signalements communautaires restent non vérifiés sauf confirmation indépendante."
        ),
    },
    "sw": {
        "headline_fmt": "Muhtasari wa Hali wa MONJED — {zone_id} ({country})",
        "summary_fmt": (
            "Eneo la {zone_id} ({country}) limekadiriwa kuwa na hatari ya {hazard} kiwango cha {level} "
            "ikiwa na hali ya uamuzi '{status}'."
        ),
        "summary_monitoring_fmt": (
            "Eneo la {zone_id} ({country}) liko chini ya ufuatiliaji wa kawaida bila hatari kubwa."
        ),
        "uncertainty": (
            "Ripoti za jamii hazijathibitishwa isipokuwa zithibitishwe kando na mamlaka."
        ),
    },
}


def get_ai_stack_status(*, include_telemetry: bool = False) -> Dict[str, Any]:
    """
    Return MONJED AI layer capabilities, configuration status, and (for admins)
    zero-PII prompt-guard and alert composition metrics.
    """
    openai_configured = bool((os.getenv("OPENAI_API_KEY") or "").strip())
    openai_model = (os.getenv("OPENAI_MODEL") or "gpt-5.6-sol").strip() or "gpt-5.6-sol"

    payload: Dict[str, Any] = {
        "status": "operational",
        "principle": "The system decides. AI communicates.",
        "provider": {
            "primary": "openai",
            "openai_configured": openai_configured,
            "openai_model": openai_model,
            "failsafe_ready": True,
            "failsafe_provider": "deterministic_failsafe",
        },
        "capabilities": {
            "supported_hazards": list(SUPPORTED_HAZARDS),
            "supported_languages": list(SUPPORTED_LANGUAGES),
            "supported_accessibility_needs": list(SUPPORTED_ACCESSIBILITY_NEEDS),
            "channels": [
                "dashboard",
                "sms_gsm7_ucs2",
                "voice_ssml",
                "cap_v12_json",
                "cap_v12_xml",
            ],
            "prompt_injection_guard": True,
            "multilingual_report_analyzer": True,
        },
        "safety_invariants": [
            "the_system_decides_ai_communicates",
            "fail_closed_backend_payload_validation",
            "zero_pii_keyed_hmac_telemetry",
            "xml_elementtree_cap_v12_serialization",
        ],
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }

    if include_telemetry:
        payload["telemetry"] = {
            "prompt_guard": get_prompt_guard_telemetry(),
            "alert_composition": get_ai_alert_metrics(),
        }

    return payload


def generate_situation_briefing(
    *,
    zone_id: str,
    country: str,
    language: str = "en",
    risk_context: Dict[str, Any] | None = None,
    decision_context: Dict[str, Any] | None = None,
    situation_intelligence: Dict[str, Any] | None = None,
    community_reports: List[Dict[str, Any]] | None = None,
    accessibility_needs: List[str] | None = None,
) -> Dict[str, Any]:
    """
    Build a deterministic, read-only multilingual operational situation briefing.

    Never mutates input dicts, never recalculates risk, and never alters
    backend-approved operational decisions.
    """
    lang = normalize_language_code(language)
    copy_tpl = _BRIEFING_COPY[lang]

    risk = deepcopy(risk_context) if isinstance(risk_context, dict) else {}
    decision = deepcopy(decision_context) if isinstance(decision_context, dict) else {}
    situation = (
        deepcopy(situation_intelligence)
        if isinstance(situation_intelligence, dict)
        else {}
    )
    reports = deepcopy(community_reports) if isinstance(community_reports, list) else []
    acc_needs = list(dict.fromkeys(accessibility_needs or []))

    # Scan untrusted report texts via prompt guard (zero PII stored in telemetry).
    injections_flagged = 0
    matched_rules: List[str] = []
    for idx, rep in enumerate(reports):
        if isinstance(rep, dict):
            raw_text = rep.get("report_text") or rep.get("description") or ""
            scan = scan_untrusted_text(
                raw_text,
                field=f"briefing.community_reports[{idx}]",
                max_length=1000,
            )
            if scan.detected:
                injections_flagged += 1
                for rule in scan.matched_rules:
                    if rule not in matched_rules:
                        matched_rules.append(rule)

    hazard = str(risk.get("hazard") or "").strip().lower()
    risk_level = str(risk.get("risk_level") or "unknown").strip().lower()
    decision_status = str(decision.get("decision_status") or "no_adjustment").strip()

    if hazard:
        summary = copy_tpl["summary_fmt"].format(
            zone_id=zone_id,
            country=country,
            level=get_risk_level_label(risk_level, lang),
            hazard=get_hazard_label(hazard, lang),
            status=decision_status,
        )
    else:
        summary = copy_tpl["summary_monitoring_fmt"].format(
            zone_id=zone_id,
            country=country,
        )

    key_signals: List[str] = []
    for sig in situation.get("situation_signals", []) if isinstance(situation.get("situation_signals"), list) else []:
        s_str = str(sig).strip()
        if s_str and s_str not in key_signals:
            key_signals.append(s_str)

    recommended_actions: List[str] = []
    for key in ("current_action", "backup_action"):
        val = str(decision.get(key) or "").strip()
        if val and val not in recommended_actions:
            recommended_actions.append(val)

    return {
        "briefing_id": f"brief-{uuid.uuid4().hex[:12]}",
        "zone_id": zone_id,
        "country": country,
        "language": lang,
        "generation_mode": "deterministic",
        "headline": copy_tpl["headline_fmt"].format(zone_id=zone_id, country=country),
        "executive_summary": summary,
        "risk_context": risk,
        "decision_context": decision,
        "key_signals": key_signals,
        "recommended_actions": recommended_actions,
        "accessibility_needs": acc_needs,
        "community_report_count": len(reports),
        "uncertainty_disclaimer": copy_tpl["uncertainty"],
        "prompt_guard_summary": {
            "reports_scanned": len(reports),
            "injections_flagged": injections_flagged,
            "matched_rules": matched_rules,
        },
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
