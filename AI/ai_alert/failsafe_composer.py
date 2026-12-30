"""
MONJED AI - Deterministic Multilingual Fail-Safe Alert Composer

Guarantees that MONJED NEVER goes silent or drops multilingual clarity
during an OpenAI outage, missing API key, rate limit, or double AI
validator rejection.

Core Safety Invariants:
    1. "The system decides. AI communicates."
       Never calculates or modifies risk_score, risk_level, confidence,
       decision_status, notification_required, current_action,
       backup_action, accessibility_needs, or accessibility_instructions.
    2. FAIL-CLOSED on invalid backend payloads:
       If backend_payload is empty or missing required authoritative
       fields (zone_id, country, language, valid hazards, valid
       decision, notification_required, accessibility_needs), raise
       ValueError instead of fabricating an emergency alert.
    3. Every composed alert strictly satisfies ALERT_OUTPUT_SCHEMA and
       passes validate_alert(backend_payload, composed) == {"valid": True}.
"""

from __future__ import annotations

from copy import deepcopy
from enum import Enum
import math
from typing import Any, Dict, List, Tuple

from .constants import (
    SUPPORTED_ACCESSIBILITY_NEEDS,
    SUPPORTED_DECISION_STATUSES,
    SUPPORTED_HAZARDS,
    SUPPORTED_LANGUAGES,
    SUPPORTED_RISK_LEVELS,
    get_hazard_label,
    get_risk_level_label,
)
from .validator import assert_valid_alert


class AlertSource(str, Enum):
    """Explicit alert composition source selector."""

    AUTO = "auto"
    OPENAI = "openai"
    DETERMINISTIC_FAILSAFE = "deterministic_failsafe"


_LOCALE_TEMPLATES: Dict[str, Dict[str, str]] = {
    "en": {
        "header": "MONJED ALERT",
        "action_heading": "ACTION",
        "safety_heading": "SAFETY",
        "accessibility_heading": "ACCESSIBILITY",
        "human_review_note": "Trained human assistance has been flagged as required.",
        "title_fmt": "MONJED {hazard} Alert ({level}) — {country}",
        "summary_fmt": (
            "MONJED backend assessment indicates {level} {hazard} risk "
            "for zone {zone_id} in {country}. Follow the approved safety action."
        ),
        "hazard_msg_fmt": (
            "Backend assessment reports {level} {hazard} risk "
            "(score {score}/100)."
        ),
        "default_reason_fmt": "Backend risk engine classified {hazard} risk as {level}.",
        "evidence_none": (
            "No recent community reports were included in this operational assessment."
        ),
        "evidence_unverified_fmt": (
            "{count} community report(s) were noted as operational context. "
            "Community reports remain unverified unless separately confirmed."
        ),
    },
    "ar": {
        "header": "تنبيه MONJED",
        "action_heading": "الإجراء",
        "safety_heading": "السلامة",
        "accessibility_heading": "إمكانية الوصول",
        "human_review_note": "تم تصنيف الحالة على أنها تتطلب مراجعة أو مساعدة بشرية مدرّبة.",
        "title_fmt": "تنبيه MONJED: {hazard} ({level}) — {country}",
        "summary_fmt": (
            "يشير تقييم نظام MONJED إلى مستوى خطر {level} لحالة {hazard} "
            "في المنطقة {zone_id} ({country}). يُرجى اتباع الإجراء المعتمد."
        ),
        "hazard_msg_fmt": (
            "رصد النظام مستوى خطر {level} لحالة {hazard} "
            "(الدرجة {score}/100)."
        ),
        "default_reason_fmt": "صنّف محرك المخاطر حالة {hazard} بمستوى {level}.",
        "evidence_none": (
            "لم يتم تضمين بلاغات مجتمعية حديثة في هذا التقييم التشغيلي."
        ),
        "evidence_unverified_fmt": (
            "تمت الإشارة إلى {count} بلاغ(ات) مجتمعية كسياق تشغيلي. "
            "تبقى البلاغات المجتمعية غير مؤكدة ما لم يتم التحقق منها بشكل مستقل."
        ),
    },
    "fr": {
        "header": "ALERTE MONJED",
        "action_heading": "ACTION",
        "safety_heading": "SÉCURITÉ",
        "accessibility_heading": "ACCESSIBILITÉ",
        "human_review_note": "Une assistance humaine formée a été signalée comme nécessaire.",
        "title_fmt": "Alerte MONJED : {hazard} ({level}) — {country}",
        "summary_fmt": (
            "L'évaluation du système MONJED indique un risque {level} ({hazard}) "
            "pour la zone {zone_id} ({country}). Suivez la consigne approuvée."
        ),
        "hazard_msg_fmt": (
            "Le système signale un risque {level} ({hazard}) "
            "(score {score}/100)."
        ),
        "default_reason_fmt": "Le moteur de risque a classé {hazard} au niveau {level}.",
        "evidence_none": (
            "Aucun signalement communautaire récent n'a été inclus dans cette évaluation."
        ),
        "evidence_unverified_fmt": (
            "{count} signalement(s) communautaire(s) ont été pris en compte comme contexte. "
            "Ces signalements restent non vérifiés sauf confirmation indépendante."
        ),
    },
    "sw": {
        "header": "TAHADHARI YA MONJED",
        "action_heading": "HATUA",
        "safety_heading": "USALAMA",
        "accessibility_heading": "UWEZO WA KUFIKIA",
        "human_review_note": "Msaada wa watu waliofunzwa umewekwa alama kuwa unahitajika.",
        "title_fmt": "Tahadhari ya MONJED: {hazard} ({level}) — {country}",
        "summary_fmt": (
            "Tathmini ya mfumo wa MONJED inaonyesha hatari ya {hazard} ({level}) "
            "kwa eneo {zone_id} ({country}). Fuata hatua iliyoidhinishwa."
        ),
        "hazard_msg_fmt": (
            "Mfumo umeonyesha hatari ya {hazard} kiwango cha {level} "
            "(alama {score}/100)."
        ),
        "default_reason_fmt": "Mfumo wa hatari umeainisha {hazard} kuwa kiwango cha {level}.",
        "evidence_none": (
            "Hakuna ripoti za hivi karibuni za jamii zilizojumuishwa katika tathmini hii."
        ),
        "evidence_unverified_fmt": (
            "Ripoti {count} za jamii zimezingatiwa kama muktadha wa uendeshaji. "
            "Ripoti za jamii hazijathibitishwa isipokuwa zithibitishwe kando."
        ),
    },
}


def _try_localize_action(action_text: str, language: str) -> str:
    """
    Use MONJED's deterministic approved action_localizer when available.
    Falls back safely to the exact backend action string.
    """
    if language == "en":
        return action_text
    try:
        from app.services.sms.action_localizer import localize_action

        return localize_action(action_text, language)
    except Exception:
        return action_text


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _extract_backend_hazards(backend_payload: Dict[str, Any]) -> Any:
    if "hazards" in backend_payload:
        return backend_payload.get("hazards")
    risk = backend_payload.get("risk")
    if isinstance(risk, dict) and "hazards" in risk:
        return risk.get("hazards")
    return None


def _extract_backend_decision(backend_payload: Dict[str, Any]) -> Any:
    if isinstance(backend_payload.get("final_decision"), dict):
        return backend_payload["final_decision"]
    if isinstance(backend_payload.get("decision"), dict):
        return backend_payload["decision"]
    return None


def validate_backend_payload_for_composition(
    backend_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Strictly validate authoritative backend payload fields BEFORE any AI or
    deterministic fail-safe composition (FAIL-CLOSED invariant).

    Raises:
        ValueError: if backend_payload is invalid or missing required backend truth.
    """
    errors: List[str] = []

    if not isinstance(backend_payload, dict) or not backend_payload:
        raise ValueError("backend_payload must be a non-empty dictionary.")

    zone_id = backend_payload.get("zone_id")
    if not isinstance(zone_id, str) or not zone_id.strip():
        errors.append("Backend zone_id must be a non-empty string.")

    country = backend_payload.get("country")
    if not isinstance(country, str) or not country.strip():
        errors.append("Backend country must be a non-empty string.")

    language = backend_payload.get("language")
    if not isinstance(language, str) or language not in SUPPORTED_LANGUAGES:
        errors.append(f"Unsupported or missing backend language: {language}")

    raw_hazards = _extract_backend_hazards(backend_payload)
    normalized_hazards: List[Dict[str, Any]] = []
    if not isinstance(raw_hazards, list) or not raw_hazards:
        errors.append("Backend hazards must be a non-empty list.")
    else:
        for idx, item in enumerate(raw_hazards):
            if not isinstance(item, dict):
                errors.append(f"Backend hazard at index {idx} must be a dictionary.")
                continue
            h_type = item.get("type") or item.get("hazard")
            if h_type not in SUPPORTED_HAZARDS:
                errors.append(f"Invalid backend hazard type at index {idx}: {h_type}")
            score = item.get("risk_score")
            if score is None:
                score = item.get("score")
            if not _is_number(score) or not math.isfinite(float(score)) or not (0 <= float(score) <= 100):
                errors.append(f"Invalid backend risk_score at index {idx}.")
            level = item.get("risk_level")
            if level is None:
                level = item.get("level")
            if level not in SUPPORTED_RISK_LEVELS:
                errors.append(f"Invalid backend risk_level at index {idx}: {level}")
            confidence = item.get("confidence")
            if confidence is not None:
                if (
                    not _is_number(confidence)
                    or not math.isfinite(float(confidence))
                    or not (0 <= float(confidence) <= 1)
                ):
                    errors.append(f"Invalid backend confidence at index {idx}.")
            reasons = item.get("reasons", [])
            if not isinstance(reasons, list):
                reasons = []
            normalized_hazards.append(
                {
                    "type": h_type,
                    "risk_score": score,
                    "risk_level": level,
                    "confidence": confidence,
                    "reasons": [
                        str(r).strip()
                        for r in reasons
                        if isinstance(r, str) and r.strip()
                    ],
                }
            )

    decision = _extract_backend_decision(backend_payload)
    if not isinstance(decision, dict) or not decision:
        errors.append("Backend decision is missing.")
        decision = {}

    decision_status = decision.get("decision_status")
    if decision_status not in SUPPORTED_DECISION_STATUSES:
        errors.append(f"Invalid backend decision_status: {decision_status}")

    current_action = decision.get("current_action")
    if not isinstance(current_action, str) or not current_action.strip():
        errors.append("Backend current_action must be a non-empty string.")

    backup_action = decision.get("backup_action")
    if not isinstance(backup_action, str) or not backup_action.strip():
        errors.append("Backend backup_action must be a non-empty string.")

    accessibility_instructions = decision.get("accessibility_instructions")
    if not isinstance(accessibility_instructions, list):
        errors.append("Backend accessibility_instructions must be a list.")
    else:
        for instr in accessibility_instructions:
            if not isinstance(instr, str) or not instr.strip():
                errors.append("Backend accessibility_instructions must contain non-empty strings.")
                break

    accessibility_needs = backend_payload.get("accessibility_needs")
    if not isinstance(accessibility_needs, list):
        errors.append("Backend accessibility_needs must be a list.")
    else:
        for need in accessibility_needs:
            if not isinstance(need, str) or need not in SUPPORTED_ACCESSIBILITY_NEEDS:
                errors.append(f"Invalid backend accessibility need: {need}")

    top_has_notif = "notification_required" in backend_payload
    dec_has_notif = "notification_required" in decision
    if not top_has_notif and not dec_has_notif:
        notification_required = None
        errors.append("Backend notification_required is missing.")
    elif top_has_notif and dec_has_notif:
        top_val = backend_payload.get("notification_required")
        dec_val = decision.get("notification_required")
        if not isinstance(top_val, bool) or not isinstance(dec_val, bool):
            notification_required = None
            errors.append("Backend notification_required must be a boolean.")
        elif top_val != dec_val:
            notification_required = None
            errors.append(
                "Conflicting backend notification_required between top-level payload and decision."
            )
        else:
            notification_required = top_val
    else:
        notification_required = (
            backend_payload.get("notification_required")
            if top_has_notif
            else decision.get("notification_required")
        )
        if not isinstance(notification_required, bool):
            errors.append("Backend notification_required must be a boolean.")

    if notification_required is True and decision_status == "no_adjustment":
        errors.append(
            "Inconsistent backend payload: notification_required is True with decision_status no_adjustment."
        )

    if errors:
        raise ValueError(
            "Invalid MONJED backend payload for alert composition:\n"
            + "\n".join(f"- {err}" for err in errors)
        )

    return {
        "zone_id": zone_id,
        "country": country,
        "language": language,
        "hazards": normalized_hazards,
        "decision": {
            "decision_status": decision_status,
            "current_action": current_action,
            "backup_action": backup_action,
            "accessibility_instructions": deepcopy(accessibility_instructions),
            "notification_required": notification_required,
        },
        "accessibility_needs": deepcopy(accessibility_needs),
    }


def _count_community_reports(backend_payload: Dict[str, Any]) -> int:
    community_evidence = backend_payload.get("community_evidence")
    if isinstance(community_evidence, dict):
        count = community_evidence.get("matching_reports")
        if isinstance(count, int) and not isinstance(count, bool) and count >= 0:
            return count

    reports = backend_payload.get("community_reports")
    if isinstance(reports, list):
        return len(reports)

    situation = backend_payload.get("situation_intelligence")
    if isinstance(situation, dict):
        ev_sum = situation.get("evidence_summary")
        if isinstance(ev_sum, dict):
            count = ev_sum.get("community_report_count")
            if isinstance(count, int) and not isinstance(count, bool) and count >= 0:
                return count

    return 0


def compose_failsafe_alert(
    backend_payload: Dict[str, Any],
    *,
    reason: str = "deterministic_fallback",
) -> Dict[str, Any]:
    """
    Deterministically compose a schema-valid, validator-passing MONJED alert
    in en/ar/fr/sw strictly from authoritative backend truth.

    Never mutates backend_payload and fails closed on invalid backend input.
    """
    validated = validate_backend_payload_for_composition(backend_payload)

    lang = validated["language"]
    tpl = _LOCALE_TEMPLATES[lang]
    zone_id = validated["zone_id"]
    country = validated["country"]
    decision = validated["decision"]

    severity_rank = {"low": 1, "moderate": 2, "high": 3, "critical": 4}
    primary = max(
        validated["hazards"],
        key=lambda h: (
            severity_rank.get(str(h["risk_level"]).lower(), 0),
            float(h["risk_score"]),
        ),
    )
    primary_hazard_label = get_hazard_label(primary["type"], lang)
    primary_level_label = get_risk_level_label(primary["risk_level"], lang)

    composed_hazards: List[Dict[str, Any]] = []
    for hazard in validated["hazards"]:
        h_label = get_hazard_label(hazard["type"], lang)
        l_label = get_risk_level_label(hazard["risk_level"], lang)
        score_display = (
            int(hazard["risk_score"])
            if float(hazard["risk_score"]).is_integer()
            else round(float(hazard["risk_score"]), 1)
        )
        reasons = list(hazard["reasons"])
        if not reasons:
            reasons = [
                tpl["default_reason_fmt"].format(
                    hazard=h_label,
                    level=l_label,
                )
            ]
        composed_hazards.append(
            {
                "type": hazard["type"],
                "risk_score": hazard["risk_score"],
                "risk_level": hazard["risk_level"],
                "confidence": hazard["confidence"],
                "message": tpl["hazard_msg_fmt"].format(
                    hazard=h_label,
                    level=l_label,
                    score=score_display,
                ),
                "reasons": reasons[:20],
            }
        )

    report_count = _count_community_reports(backend_payload)
    if report_count > 0:
        community_summary = tpl["evidence_unverified_fmt"].format(count=report_count)
    else:
        community_summary = tpl["evidence_none"]

    localized_action = _try_localize_action(decision["current_action"], lang)
    localized_backup = _try_localize_action(decision["backup_action"], lang)

    message_lines: List[str] = [
        tpl["header"],
        "",
        f"{primary_hazard_label.upper()} — {primary_level_label.upper()}",
        f"{country} / {zone_id}",
        "",
        tpl["action_heading"],
        localized_action,
        "",
        tpl["safety_heading"],
        localized_backup,
    ]

    if decision["decision_status"] == "human_review_required":
        message_lines.extend(["", tpl["human_review_note"]])

    if decision["accessibility_instructions"]:
        message_lines.extend(["", tpl["accessibility_heading"]])
        for instr in decision["accessibility_instructions"][:3]:
            message_lines.append(f"- {instr}")

    alert_message = "\n".join(message_lines).strip()

    title = tpl["title_fmt"].format(
        hazard=primary_hazard_label,
        level=primary_level_label,
        country=country,
    )[:200]

    summary = tpl["summary_fmt"].format(
        hazard=primary_hazard_label,
        level=primary_level_label,
        zone_id=zone_id,
        country=country,
    )[:2000]

    composed: Dict[str, Any] = {
        "title": title,
        "zone_id": zone_id,
        "country": country,
        "language": lang,
        "summary": summary,
        "hazards": composed_hazards,
        "community_evidence_summary": community_summary[:2000],
        "final_decision": {
            "decision_status": decision["decision_status"],
            "current_action": decision["current_action"],
            "backup_action": decision["backup_action"],
            "accessibility_instructions": deepcopy(
                decision["accessibility_instructions"]
            ),
        },
        "accessibility_needs": deepcopy(validated["accessibility_needs"]),
        "alert_message": alert_message[:4000],
    }

    # Final invariant verification against authoritative backend truth.
    assert_valid_alert(backend_payload, composed)
    return composed
