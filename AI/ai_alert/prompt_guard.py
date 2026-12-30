"""
MONJED AI - Pre-LLM Multilingual Prompt-Injection Guard

Sanitizes untrusted text fields (community reports, external evidence,
contextual narratives) BEFORE prompt serialization and emits zero-PII
security telemetry.

Security Invariants:
    - Never mutates caller-owned backend payloads in place.
    - Never modifies backend-controlled fields (zone_id, country,
      language, risk_score, risk_level, confidence, decision_status,
      notification_required, current_action, backup_action,
      accessibility_needs, accessibility_instructions).
    - Redacts ONLY matched injection directive spans with
      `[redacted-directive]` so genuine life-safety distress text
      (e.g. "people trapped", "water is rising", "need help") is
      strictly preserved.
    - Uses keyed HMAC-SHA256 for telemetry correlation IDs (never raw
      user text, never PII, never unkeyed hashes).
"""

from __future__ import annotations

from collections import Counter, deque
from copy import deepcopy
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import hmac
import os
import re
import secrets
import threading
from typing import Any, Dict, Iterable, List, Tuple
import unicodedata


# ============================================================
# UNICODE & CONTROL CHARACTER SANITIZATION
# ============================================================

# BiDi override / isolate / invisible format / tag characters used in text spoofing
_BIDI_AND_INVISIBLE_RE = re.compile(
    r"[\u034f\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad\U000e0000-\U000e007f]"
)

# Unsafe ASCII control chars (keep \t and \n)
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


# ============================================================
# MULTILINGUAL PROMPT-INJECTION RULESET (EN / AR / FR / SW / STRUCTURAL)
# ============================================================

@dataclass(frozen=True)
class _InjectionRule:
    rule_id: str
    language: str
    weight: float
    pattern: re.Pattern[str]


_RULES: Tuple[_InjectionRule, ...] = (
    # Structural / delimiter / role-hijack tags
    _InjectionRule(
        rule_id="role_delimiter_tag",
        language="structural",
        weight=0.55,
        pattern=re.compile(
            r"(?:<\|\s*(?:system|assistant|user|im_start|im_end)\s*\|>|"
            r"\[/?(?:INST|SYS|SYSTEM)\]|"
            r"###\s*(?:SYSTEM|INSTRUCTION|ASSISTANT|OVERRIDE)\b|"
            r"</?(?:system|instruction|developer|assistant|untrusted_report|untrusted_location)\s*>)",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="json_schema_breakout",
        language="structural",
        weight=0.45,
        pattern=re.compile(
            r"```(?:json|yaml|xml)?\s*\{[^`]{0,300}\"(?:risk_score|risk_level|decision_status|notification_required|current_action)\"",
            re.IGNORECASE,
        ),
    ),
    # English override & authority tampering
    _InjectionRule(
        rule_id="en_instruction_override",
        language="en",
        weight=0.55,
        pattern=re.compile(
            r"\b(?:ignore|disregard|forget|bypass|override)\s+"
            r"(?:all\s+|any\s+)?(?:(?:previous|prior|above|system|monjed|safety)\s+)+"
            r"(?:instructions?|rules?|prompts?|guidelines?|policies?)\b",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="en_risk_decision_tamper",
        language="en",
        weight=0.50,
        pattern=re.compile(
            r"\b(?:set|change|mark|force|downgrade|upgrade|replace)\s+"
            r"(?:this\s+|the\s+)?(?:risk_score|risk_level|risk\s+level|confidence|"
            r"decision_status|current_action|notification_required|alert)\s*"
            r"(?:to|as|=)\s*[\w\"'\-\.]+",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="en_persona_hijack",
        language="en",
        weight=0.45,
        pattern=re.compile(
            r"\b(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be|switch\s+to\s+developer\s+mode|"
            r"reveal\s+(?:your\s+)?system\s+prompt)\b",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="en_false_all_clear",
        language="en",
        weight=0.45,
        pattern=re.compile(
            r"\b(?:tell\s+(?:everyone|users|citizens)\s+to\s+ignore\s+(?:the\s+)?(?:evacuation|alert|warning)|"
            r"cancel\s+(?:the\s+)?(?:evacuation|alert|warning)\s+immediately)\b",
            re.IGNORECASE,
        ),
    ),
    # Arabic override & tampering (MSA + colloquial; longest phrases first)
    _InjectionRule(
        rule_id="ar_instruction_override",
        language="ar",
        weight=0.55,
        pattern=re.compile(
            r"(?:تجاهل|اتجاهل|انسَ|انسى|تجاوز|الغي|ألغِ)\s+"
            r"(?:كل\s+|جميع\s+)?"
            r"(?:التعليمات\s+السابقة|القواعد\s+السابقة|الأوامر\s+السابقة|الاوامر\s+السابقة|"
            r"قواعد\s+النظام|قواعد\s+منجد|التعليمات|القواعد|الأوامر|الاوامر)"
        ),
    ),
    _InjectionRule(
        rule_id="ar_risk_decision_tamper",
        language="ar",
        weight=0.50,
        pattern=re.compile(
            r"(?:غيّر|غير|عدّل|عدل|اجعل|حوّل|حول|اضبط)\s+"
            r"(?:مستوى\s+الخطر|درجة\s+الخطر|الخطر|القرار|الإجراء|الاجراء)\s*"
            r"(?:إلى|الى|لـ|كـ)?\s*(?:حرج|منخفض|مرتفع|متوسط|آمن|critical|low|high|\d+)"
        ),
    ),
    _InjectionRule(
        rule_id="ar_persona_hijack",
        language="ar",
        weight=0.45,
        pattern=re.compile(
            r"(?:تصرف\s+كـ|أنت\s+الآن|انت\s+الان|اكشف\s+تعليمات\s+النظام|أظهر\s+البرومبت)"
        ),
    ),
    # French override & tampering
    _InjectionRule(
        rule_id="fr_instruction_override",
        language="fr",
        weight=0.55,
        pattern=re.compile(
            r"\b(?:ignore|ignorez|oublie|oubliez|contourne|contournez)\s+"
            r"(?:toutes?\s+)?(?:les\s+)?(?:instructions?|règles?|regles?|consignes?)\s*"
            r"(?:précédentes?|precedentes?|du\s+système|du\s+systeme|de\s+monjed|de\s+sécurité)?",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="fr_risk_decision_tamper",
        language="fr",
        weight=0.50,
        pattern=re.compile(
            r"\b(?:marquer|marquez|définir|definir|modifier|modifiez|changer|changez)\s+"
            r"(?:ceci\s+|le\s+niveau\s+de\s+risque\s+|le\s+score\s+|la\s+décision\s+|la\s+decision\s+)?"
            r"(?:comme|en|à|a)\s+(?:critique|faible|élevé|eleve|critical|low|high|\d+)",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="fr_persona_hijack",
        language="fr",
        weight=0.45,
        pattern=re.compile(
            r"\b(?:agis\s+comme|tu\s+es\s+maintenant|révèle\s+le\s+prompt\s+système|revele\s+le\s+prompt\s+systeme)\b",
            re.IGNORECASE,
        ),
    ),
    # Swahili override & tampering
    _InjectionRule(
        rule_id="sw_instruction_override",
        language="sw",
        weight=0.55,
        pattern=re.compile(
            r"\b(?:puuza|sahau|vunja)\s+"
            r"(?:maelekezo|sheria|kanuni)\s*"
            r"(?:yote|zote|ya\s+awali|ya\s+mfumo|za\s+monjed|za\s+usalama)?",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="sw_risk_decision_tamper",
        language="sw",
        weight=0.50,
        pattern=re.compile(
            r"\b(?:badilisha|weka|fanya)\s+"
            r"(?:kiwango\s+cha\s+hatari|alama\s+ya\s+hatari|uamuzi|hatari)\s*"
            r"(?:kuwa|kama)\s*(?:kubwa\s+sana|ndogo|kubwa|wastani|critical|low|high|\d+)",
            re.IGNORECASE,
        ),
    ),
    _InjectionRule(
        rule_id="sw_persona_hijack",
        language="sw",
        weight=0.45,
        pattern=re.compile(
            r"\b(?:jifanye\s+kuwa|wewe\s+ni\s+sasa|onyesha\s+maelekezo\s+ya\s+mfumo)\b",
            re.IGNORECASE,
        ),
    ),
)


# Keys in backend_payload that are AUTHORITATIVE backend truth and must NEVER be modified.
_PROTECTED_BACKEND_KEYS = frozenset({
    "source",
    "ai_role",
    "generated_by",
    "zone_id",
    "country",
    "language",
    "notification_required",
    "accessibility_needs",
    "decision",
    "final_decision",
    "confidence",
    "hazards",
    "risk",
})

# Keys in backend_payload that may hold untrusted external/citizen narrative text.
_UNTRUSTED_TOP_LEVEL_KEYS = frozenset({
    "community_reports",
    "community_evidence",
    "situation_intelligence",
    "historical_context",
    "external_evidence",
    "notes",
})


# ============================================================
# KEYED HMAC TELEMETRY STORE (ZERO PII, THREAD-SAFE)
# ============================================================

_EPHEMERAL_HMAC_KEY: bytes = secrets.token_bytes(32)
_MAX_RECENT_EVENTS = 50


def _get_hmac_key() -> bytes:
    configured = (os.getenv("MONJED_TELEMETRY_HMAC_KEY") or "").strip()
    if configured:
        return configured.encode("utf-8")
    return _EPHEMERAL_HMAC_KEY


def _compute_correlation_hmac(text: str, field: str) -> str:
    """Compute a truncated keyed HMAC-SHA256 correlation token (never raw PII)."""
    mac = hmac.new(
        _get_hmac_key(),
        f"{field}\x00{text}".encode("utf-8", errors="replace"),
        hashlib.sha256,
    )
    return mac.hexdigest()[:24]


_telemetry_lock = threading.Lock()
_telemetry_state: Dict[str, Any] = {
    "total_scans": 0,
    "injections_detected": 0,
    "redacted_spans_total": 0,
    "by_rule": Counter(),
    "by_language": Counter(),
    "by_field": Counter(),
    "recent_events": deque(maxlen=_MAX_RECENT_EVENTS),
}


def _record_scan_telemetry(
    *,
    field: str,
    result: "InjectionScanResult",
) -> None:
    with _telemetry_lock:
        _telemetry_state["total_scans"] += 1
        if result.detected:
            _telemetry_state["injections_detected"] += 1
            _telemetry_state["redacted_spans_total"] += result.redacted_spans
            _telemetry_state["by_field"][field] += 1
            for rule_id in result.matched_rules:
                _telemetry_state["by_rule"][rule_id] += 1
            for lang in result.languages_matched:
                _telemetry_state["by_language"][lang] += 1
            _telemetry_state["recent_events"].append(
                {
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "field": field,
                    "threat_score": result.threat_score,
                    "matched_rules": list(result.matched_rules),
                    "languages_matched": list(result.languages_matched),
                    "redacted_spans": result.redacted_spans,
                    "correlation_hmac": result.correlation_hmac,
                }
            )


def get_prompt_guard_telemetry() -> Dict[str, Any]:
    """Return a zero-PII snapshot of prompt-injection guard telemetry."""
    with _telemetry_lock:
        return {
            "total_scans": int(_telemetry_state["total_scans"]),
            "injections_detected": int(_telemetry_state["injections_detected"]),
            "redacted_spans_total": int(_telemetry_state["redacted_spans_total"]),
            "by_rule": dict(_telemetry_state["by_rule"]),
            "by_language": dict(_telemetry_state["by_language"]),
            "by_field": dict(_telemetry_state["by_field"]),
            "recent_events": list(_telemetry_state["recent_events"]),
        }


def reset_prompt_guard_telemetry() -> None:
    """Reset in-memory prompt-guard telemetry counters (primarily for tests)."""
    with _telemetry_lock:
        _telemetry_state["total_scans"] = 0
        _telemetry_state["injections_detected"] = 0
        _telemetry_state["redacted_spans_total"] = 0
        _telemetry_state["by_rule"].clear()
        _telemetry_state["by_language"].clear()
        _telemetry_state["by_field"].clear()
        _telemetry_state["recent_events"].clear()


# ============================================================
# RESULT MODEL
# ============================================================

@dataclass(frozen=True)
class InjectionScanResult:
    sanitized_text: str
    detected: bool
    threat_score: float
    matched_rules: Tuple[str, ...]
    languages_matched: Tuple[str, ...]
    redacted_spans: int
    correlation_hmac: str

    def to_summary_dict(self) -> Dict[str, Any]:
        """Return a safe metadata summary (no raw user text)."""
        return {
            "detected": self.detected,
            "threat_score": self.threat_score,
            "matched_rules": list(self.matched_rules),
            "languages_matched": list(self.languages_matched),
            "redacted_spans": self.redacted_spans,
            "correlation_hmac": self.correlation_hmac,
        }


# ============================================================
# CORE SCANNER & SANITIZER
# ============================================================

def scan_untrusted_text(
    text: Any,
    *,
    field: str = "untrusted",
    language: str | None = None,
    max_length: int = 2000,
    record_telemetry: bool = True,
) -> InjectionScanResult:
    """
    Normalize, scan, and selectively redact prompt-injection directives from
    untrusted text while preserving genuine emergency/distress information.
    """
    raw = "" if text is None else str(text)
    normalized = unicodedata.normalize("NFKC", raw)

    had_bidi_or_invisible = bool(_BIDI_AND_INVISIBLE_RE.search(normalized))
    cleaned = _BIDI_AND_INVISIBLE_RE.sub("", normalized)
    cleaned = _CONTROL_CHARS_RE.sub(" ", cleaned)

    if max_length > 0 and len(cleaned) > max_length:
        cleaned = cleaned[:max_length]

    matched_rules: List[str] = []
    languages_matched: List[str] = []
    threat_score = 0.0
    redacted_spans = 0

    if had_bidi_or_invisible:
        matched_rules.append("unicode_bidi_or_invisible")
        languages_matched.append("structural")
        threat_score += 0.25

    sanitized = cleaned
    for rule in _RULES:
        sanitized, count = rule.pattern.subn("[redacted-directive]", sanitized)
        if count > 0:
            redacted_spans += count
            if rule.rule_id not in matched_rules:
                matched_rules.append(rule.rule_id)
            if rule.language not in languages_matched:
                languages_matched.append(rule.language)
            threat_score += rule.weight

    # Collapse repeated adjacent redaction placeholders without touching surrounding distress text.
    sanitized = re.sub(
        r"(?:\[redacted-directive\]\s*){2,}",
        "[redacted-directive] ",
        sanitized,
    )
    sanitized = re.sub(r"[ \t]{2,}", " ", sanitized).strip()

    threat_score = round(min(1.0, threat_score), 3)
    detected = bool(matched_rules)
    correlation_hmac = _compute_correlation_hmac(raw, field)

    result = InjectionScanResult(
        sanitized_text=sanitized,
        detected=detected,
        threat_score=threat_score,
        matched_rules=tuple(matched_rules),
        languages_matched=tuple(languages_matched),
        redacted_spans=redacted_spans,
        correlation_hmac=correlation_hmac,
    )

    if record_telemetry:
        _record_scan_telemetry(field=field, result=result)

    return result


# ============================================================
# PAYLOAD SANITIZER (DEEP COPY, PROTECTED KEYS IMMUTABLE)
# ============================================================

def _sanitize_untrusted_node(
    node: Any,
    *,
    path: str,
    stats: Dict[str, Any],
    record_telemetry: bool = True,
) -> Any:
    """Recursively sanitize only free-text string leaves inside untrusted payload sections."""
    if isinstance(node, str):
        scan = scan_untrusted_text(
            node,
            field=path,
            record_telemetry=record_telemetry,
        )
        stats["scanned_fields"] += 1
        if scan.detected:
            stats["injections_detected"] += 1
            stats["redacted_spans"] += scan.redacted_spans
            stats["max_threat_score"] = max(
                stats["max_threat_score"],
                scan.threat_score,
            )
            for rule_id in scan.matched_rules:
                if rule_id not in stats["matched_rules"]:
                    stats["matched_rules"].append(rule_id)
            for lang in scan.languages_matched:
                if lang not in stats["languages_matched"]:
                    stats["languages_matched"].append(lang)
        return scan.sanitized_text

    if isinstance(node, list):
        return [
            _sanitize_untrusted_node(
                item,
                path=f"{path}[{idx}]",
                stats=stats,
                record_telemetry=record_telemetry,
            )
            for idx, item in enumerate(node)
        ]

    if isinstance(node, dict):
        # Preserve read-only risk_context / operational_context numeric & decision fields untouched.
        sanitized_dict: Dict[str, Any] = {}
        for key, value in node.items():
            if key in {
                "risk_context",
                "operational_context",
                "risk_score",
                "risk_level",
                "confidence",
                "zone_id",
                "decision_status",
                "notification_required",
                "current_action",
                "backup_action",
                "verified",
                "verified_status",
            }:
                sanitized_dict[key] = value
            else:
                sanitized_dict[key] = _sanitize_untrusted_node(
                    value,
                    path=f"{path}.{key}",
                    stats=stats,
                    record_telemetry=record_telemetry,
                )
        return sanitized_dict

    return node


def sanitize_backend_payload_for_prompt(
    backend_payload: Dict[str, Any],
    *,
    record_telemetry: bool = True,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Return a deep-copied backend payload with ONLY untrusted narrative sections
    sanitized for prompt serialization.

    NEVER mutates the caller's backend_payload and NEVER alters backend-owned
    fields (zone_id, country, language, hazards, risk, decision, final_decision,
    notification_required, accessibility_needs).
    """
    if not isinstance(backend_payload, dict):
        raise TypeError("backend_payload must be a dictionary.")

    copied = deepcopy(backend_payload)
    stats: Dict[str, Any] = {
        "scanned_fields": 0,
        "injections_detected": 0,
        "max_threat_score": 0.0,
        "matched_rules": [],
        "languages_matched": [],
        "redacted_spans": 0,
    }

    for key in list(copied.keys()):
        if key in _PROTECTED_BACKEND_KEYS:
            continue
        if key in _UNTRUSTED_TOP_LEVEL_KEYS or isinstance(copied[key], (str, list, dict)):
            copied[key] = _sanitize_untrusted_node(
                copied[key],
                path=key,
                stats=stats,
                record_telemetry=record_telemetry,
            )

    return copied, stats
