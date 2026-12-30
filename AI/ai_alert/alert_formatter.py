"""
MONJED AI - Alert Formatter

Converts validated MONJED alerts into
communication formats:

- Dashboard
- SMS
- Voice-ready format

IMPORTANT:
- This module does NOT make decisions.
- It only formats validated alerts.
"""

import json
import re
from typing import Any, Dict, List
from xml.sax.saxutils import escape as xml_escape

from .cap_formatter import (
    format_cap_v12_dict,
    format_cap_v12_xml,
)
from .constants import (
    SUPPORTED_LANGUAGES,
    get_hazard_label,
    get_risk_level_label,
    normalize_language_code,
)


# ============================================================
# LANGUAGE LABELS
# ============================================================

LANGUAGE_LABELS = {
    "en": {
        "title": "MONJED ALERT",
        "action": "Action",
        "backup": "Backup",
        "risk": "Risk",
        "score": "Score",
    },

    "ar": {
        "title": "تنبيه MONJED",
        "action": "الإجراء",
        "backup": "الإجراء البديل",
        "risk": "الخطورة",
        "score": "الدرجة",
    },

    "fr": {
        "title": "ALERTE MONJED",
        "action": "Action",
        "backup": "Alternative",
        "risk": "Risque",
        "score": "Score",
    },

    "sw": {
        "title": "TAHADHARI MONJED",
        "action": "Hatua",
        "backup": "Hatua mbadala",
        "risk": "Hatari",
        "score": "Alama",
    },
}


# ============================================================
# HELPERS
# ============================================================

def _get_language(
    alert: dict,
) -> str:

    language = alert.get(
        "language",
        "en",
    )

    if language not in LANGUAGE_LABELS:
        return "en"

    return language


def _safe_value(
    value,
    default="",
):

    if value is None:
        return default

    return value


def _get_hazards(
    alert: dict,
):

    hazards = alert.get(
        "hazards",
        [],
    )

    if not isinstance(
        hazards,
        list,
    ):
        return []

    return hazards


# ============================================================
# DASHBOARD FORMAT
# ============================================================

def format_dashboard_alert(
    alert: dict,
) -> dict:

    """
    Convert validated MONJED AI alert into
    dashboard-friendly format.

    Dashboard receives only validated data.
    """

    hazards = []

    for hazard in _get_hazards(alert):

        if not isinstance(
            hazard,
            dict,
        ):
            continue

        hazards.append(
            {
                "type":
                    hazard.get(
                        "type",
                        "unknown",
                    ),

                "risk_score":
                    hazard.get(
                        "risk_score",
                        0,
                    ),

                "risk_level":
                    hazard.get(
                        "risk_level",
                        "unknown",
                    ),

                "confidence":
                    hazard.get(
                        "confidence",
                    ),

                "message":
                    hazard.get(
                        "message",
                        "",
                    ),
            }
        )

    final_decision = alert.get(
        "final_decision",
        {},
    )

    if not isinstance(
        final_decision,
        dict,
    ):
        final_decision = {}

    return {
        "title":
            _safe_value(
                alert.get("title"),
                "MONJED Alert",
            ),

        "zone_id":
            _safe_value(
                alert.get("zone_id"),
                "UNKNOWN",
            ),

        "country":
            _safe_value(
                alert.get("country"),
                "UNKNOWN",
            ),

        "language":
            _get_language(
                alert
            ),

        "generated_at":
            alert.get(
                "generated_at"
            ),

        "hazards":
            hazards,

        "community_evidence_summary":
            _safe_value(
                alert.get(
                    "community_evidence_summary"
                )
            ),

        "decision_status":
            final_decision.get(
                "decision_status"
            ),

        "current_action":
            final_decision.get(
                "current_action"
            ),

        "backup_action":
            final_decision.get(
                "backup_action"
            ),

        "accessibility_instructions":
            final_decision.get(
                "accessibility_instructions",
                [],
            ),

        "accessibility_needs":
            alert.get(
                "accessibility_needs",
                [],
            ),

        "alert_message":
            _safe_value(
                alert.get(
                    "alert_message"
                )
            ),
    }


# ============================================================
# SMS FORMAT - EXPANDED (OPTIONAL)
# ============================================================

def format_sms_alert_expanded(
    alert: dict,
) -> str:

    """
    Convert MONJED alert into
    human-readable emergency SMS.

    Optimized for:
    - Low bandwidth
    - Fast reading
    - Multiple languages
    """

    language = _get_language(alert)

    labels = {
        "en": {
            "do": "DO NOW",
            "avoid": "AVOID",
            "help": "Need help? Contact emergency support.",
        },

        "ar": {
            "do": "افعل الآن",
            "avoid": "تجنب",
            "help": "تحتاج مساعدة؟ تواصل مع الطوارئ.",
        },

        "fr": {
            "do": "À FAIRE",
            "avoid": "ÉVITER",
            "help": "Besoin d'aide ? Contactez les secours.",
        },

        "sw": {
            "do": "FANYA SASA",
            "avoid": "EPUKA",
            "help": "Unahitaji msaada? Wasiliana na huduma za dharura.",
        },
    }[language]

    title = LANGUAGE_LABELS[language]["title"]

    message = (
        f"{title} ⚠️\n\n"
    )

    # -------------------------
    # Hazard
    # -------------------------

    for hazard in _get_hazards(alert):
        if not isinstance(hazard, dict):
            continue

        hazard_type = str(hazard.get("type") or "unknown")
        level = str(hazard.get("risk_level") or "unknown")

        message += (
            f"{hazard_type.upper()} "
            f"RISK: {level.upper()}\n\n"
        )

        hazard_message = hazard.get(
            "message"
        )

        if hazard_message:
            message += (
                f"{hazard_message}\n\n"
            )

    # -------------------------
    # Actions
    # -------------------------

    decision = alert.get(
        "final_decision",
        {},
    )

    if not isinstance(
        decision,
        dict,
    ):
        decision = {}

    action = decision.get(
        "current_action"
    )

    if action:
        message += (
            f"{labels['do']}:\n"
            f"{action}\n\n"
        )

    backup = decision.get(
        "backup_action"
    )

    if backup:
        backup_label = LANGUAGE_LABELS.get(_get_language(alert), LANGUAGE_LABELS["en"])["backup"].upper()
        message += (
            f"{backup_label}:\n"
            f"{backup}\n\n"
        )

    message += labels["help"]

    return message.strip()


# ============================================================
# SMS FORMAT - CONCISE
# ============================================================

def format_sms_alert(
    alert: dict,
) -> str:

    """
    Convert the AI-generated MONJED alert_message into the
    final SMS content.

    The AI owns communication wording; the backend owns risk,
    decision, and notification state.

    The formatter intentionally does not rebuild the message
    from individual fields, because doing so would discard the
    AI's mobile-friendly formatting.
    """

    alert_message = alert.get(
        "alert_message",
        "",
    )

    if isinstance(
        alert_message,
        str,
    ) and alert_message.strip():

        return alert_message.strip()

    # Safe fallback if an older/generated alert has no
    # alert_message. This fallback does not make decisions.
    language = _get_language(alert)
    labels = LANGUAGE_LABELS[language]

    country = alert.get(
        "country",
        "UNKNOWN",
    )

    lines = [
        labels["title"],
        str(country),
    ]

    for hazard in _get_hazards(alert):

        if not isinstance(hazard, dict):
            continue

        hazard_type = hazard.get(
            "type",
            "unknown",
        )

        level = hazard.get(
            "risk_level",
            "unknown",
        )

        lines.append(
            f"{str(hazard_type).upper()} - "
            f"{str(level).upper()}"
        )

        hazard_message = hazard.get(
            "message"
        )

        if isinstance(
            hazard_message,
            str,
        ) and hazard_message.strip():

            lines.append(
                hazard_message.strip()
            )

    decision = alert.get(
        "final_decision",
        {},
    )

    if not isinstance(
        decision,
        dict,
    ):
        decision = {}

    action = decision.get(
        "current_action"
    )

    if isinstance(
        action,
        str,
    ) and action.strip():

        lines.extend([
            "",
            labels["action"].upper(),
            action.strip(),
        ])

    backup = decision.get(
        "backup_action"
    )

    if isinstance(
        backup,
        str,
    ) and backup.strip():

        lines.extend([
            "",
            labels["backup"].upper(),
            backup.strip(),
        ])

    return "\n".join(lines).strip()


# ============================================================
# VOICE READY FORMAT
# ============================================================

def format_voice_alert(
    alert: dict,
) -> dict:

    """
    Prepare alert for future Text-To-Speech integration.
    """

    decision = alert.get(
        "final_decision",
        {},
    )
    if not isinstance(decision, dict):
        decision = {}

    severity_rank = {"unknown": 0, "low": 1, "moderate": 2, "high": 3, "critical": 4}
    priority = str(alert.get("risk_level") or "unknown").lower()
    for hazard in _get_hazards(alert):
        if not isinstance(hazard, dict):
            continue
        level = str(hazard.get("risk_level") or "unknown").lower()
        if severity_rank.get(level, 0) > severity_rank.get(priority, 0):
            priority = level

    return {
        "language":
            _get_language(
                alert
            ),

        "priority":
            priority,

        "message":
            alert.get(
                "alert_message",
                "",
            ),

        "action":
            decision.get(
                "current_action",
                "",
            ),

        "accessibility_needs":
            alert.get(
                "accessibility_needs",
                [],
            ),
    }


# ============================================================
# TRUE GSM-7 / UCS-2 TELECOM SMS CHUNKING
# ============================================================

# Standard GSM 03.38 basic alphabet (1 septet per character)
_GSM7_BASIC_CHARS = frozenset(
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./"
    "0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿"
    "abcdefghijklmnopqrstuvwxyzäöñüà"
)

# GSM 03.38 extension table (2 septets per character: ESC + code)
_GSM7_EXTENDED_CHARS = frozenset("^{}\\[~]|€\f")


def _detect_sms_encoding(text: str) -> str:
    """Return 'GSM-7' if every character fits GSM 03.38, otherwise 'UCS-2'."""
    for ch in text:
        if ch not in _GSM7_BASIC_CHARS and ch not in _GSM7_EXTENDED_CHARS:
            return "UCS-2"
    return "GSM-7"


def _sms_char_units(ch: str, encoding: str) -> int:
    """Return septet count (GSM-7) or UTF-16 code unit count (UCS-2) for one char."""
    if encoding == "GSM-7":
        return 2 if ch in _GSM7_EXTENDED_CHARS else 1
    return len(ch.encode("utf-16-be")) // 2


def _sms_text_units(text: str, encoding: str) -> int:
    return sum(_sms_char_units(ch, encoding) for ch in text)


def _split_token_by_units(token: str, limit: int, encoding: str) -> List[str]:
    """Hard-split an oversize single token while respecting GSM-7/UCS-2 unit limits."""
    parts: List[str] = []
    buf: List[str] = []
    used = 0
    for ch in token:
        u = _sms_char_units(ch, encoding)
        if buf and used + u > limit:
            parts.append("".join(buf))
            buf = [ch]
            used = u
        else:
            buf.append(ch)
            used += u
    if buf:
        parts.append("".join(buf))
    return parts


def chunk_sms(
    message: str,
    *,
    max_segments: int = 4,
) -> Dict[str, Any]:
    """
    Segment an SMS message using true telecom GSM-7 septet and UCS-2 UTF-16
    code-unit accounting (160/153 for GSM-7; 70/67 for UCS-2).

    Returns:
        {
            "encoding": "GSM-7" | "UCS-2",
            "unit_count": int,
            "segment_limit": int,
            "segment_count": int,
            "segments": list[str],
            "truncated": bool,
        }
    """
    if not isinstance(max_segments, int) or isinstance(max_segments, bool) or max_segments < 1:
        raise ValueError("max_segments must be a positive integer.")

    cleaned = " ".join(str(message or "").split())
    if not cleaned:
        return {
            "encoding": "GSM-7",
            "unit_count": 0,
            "segment_limit": 160,
            "segment_count": 0,
            "segments": [],
            "truncated": False,
        }

    encoding = _detect_sms_encoding(cleaned)
    single_limit = 160 if encoding == "GSM-7" else 70
    multipart_limit = 153 if encoding == "GSM-7" else 67
    unit_count = _sms_text_units(cleaned, encoding)

    if unit_count <= single_limit:
        return {
            "encoding": encoding,
            "unit_count": unit_count,
            "segment_limit": single_limit,
            "segment_count": 1,
            "segments": [cleaned],
            "truncated": False,
        }

    # Compute exact prefix width in GSM-7 septets (where '[' and ']' cost 2 septets
    # each) or UCS-2 code units so no emitted segment can ever overflow multipart_limit.
    prefix_budget = _sms_text_units(f"[{max_segments}/{max_segments}] ", encoding)
    body_limit = max(1, multipart_limit - prefix_budget)

    words = cleaned.split(" ")
    raw_chunks: List[str] = []
    current_words: List[str] = []
    current_units = 0

    for word in words:
        word_units = _sms_text_units(word, encoding)
        if word_units > body_limit:
            if current_words:
                raw_chunks.append(" ".join(current_words))
                current_words = []
                current_units = 0
            raw_chunks.extend(_split_token_by_units(word, body_limit, encoding))
            continue

        added = word_units if not current_words else (1 + word_units)
        if current_words and current_units + added > body_limit:
            raw_chunks.append(" ".join(current_words))
            current_words = [word]
            current_units = word_units
        else:
            current_words.append(word)
            current_units += added

    if current_words:
        raw_chunks.append(" ".join(current_words))

    truncated = len(raw_chunks) > max_segments
    capped_chunks = raw_chunks[:max_segments]
    total = len(capped_chunks)
    segments = [
        f"[{idx}/{total}] {chunk}"
        for idx, chunk in enumerate(capped_chunks, start=1)
    ]

    return {
        "encoding": encoding,
        "unit_count": unit_count,
        "segment_limit": multipart_limit,
        "segment_count": total,
        "segments": segments,
        "truncated": truncated,
    }


# ============================================================
# MULTILINGUAL SSML VOICE FORMATTER
# ============================================================

_VOICE_BCP47 = {
    "en": "en-US",
    "ar": "ar-EG",
    "fr": "fr-FR",
    "sw": "sw-KE",
}

_VOICE_LABELS = {
    "en": {
        "opening": "MONJED emergency alert.",
        "action_prefix": "Immediate action:",
        "safety_prefix": "Safety guidance:",
        "hazard_fmt": "{level} {hazard} risk for {location}.",
    },
    "ar": {
        "opening": "تنبيه طوارئ من منجد.",
        "action_prefix": "الإجراء الفوري:",
        "safety_prefix": "إرشادات السلامة:",
        "hazard_fmt": "مستوى خطر {level} لحالة {hazard} في {location}.",
    },
    "fr": {
        "opening": "Alerte d'urgence MONJED.",
        "action_prefix": "Action immédiate :",
        "safety_prefix": "Consigne de sécurité :",
        "hazard_fmt": "Risque {level} ({hazard}) pour {location}.",
    },
    "sw": {
        "opening": "Tahadhari ya dharura ya MONJED.",
        "action_prefix": "Hatua ya haraka:",
        "safety_prefix": "Mwongozo wa usalama:",
        "hazard_fmt": "Hatari ya {hazard} kiwango cha {level} kwa {location}.",
    },
}


_XML10_ILLEGAL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _strip_xml_control_chars(value: Any) -> str:
    return _XML10_ILLEGAL_RE.sub("", str(value or ""))


def format_voice_ssml(
    alert: dict,
) -> dict:
    """
    Build an XML-escaped, multilingual SSML voice script that speaks the
    approved primary action BEFORE supporting details with clear <break>
    pacing for cognitive and visual accessibility.
    """
    if not isinstance(alert, dict):
        raise TypeError("alert must be a dictionary.")

    language = normalize_language_code(alert.get("language", "en"))
    bcp47 = _VOICE_BCP47.get(language, "en-US")
    labels = _VOICE_LABELS[language]

    decision = alert.get("final_decision", {})
    if not isinstance(decision, dict):
        decision = {}

    severity_rank = {"unknown": 0, "low": 1, "moderate": 2, "high": 3, "critical": 4}
    priority = str(alert.get("risk_level") or "unknown").strip().lower()
    primary_hazard_type = ""
    best_rank = severity_rank.get(priority, -1)
    for hazard in _get_hazards(alert):
        if not isinstance(hazard, dict):
            continue
        level = str(hazard.get("risk_level") or "unknown").strip().lower()
        rank = severity_rank.get(level, 0)
        h_type = str(hazard.get("type") or hazard.get("hazard") or "").strip().lower()
        if not primary_hazard_type:
            primary_hazard_type = h_type
        if rank > best_rank:
            best_rank = rank
            priority = level
            primary_hazard_type = h_type

    country = _strip_xml_control_chars(alert.get("country")).strip()
    zone_id = _strip_xml_control_chars(alert.get("zone_id")).strip()
    location = ", ".join(part for part in (zone_id, country) if part) or "your area"

    current_action = _strip_xml_control_chars(decision.get("current_action")).strip()
    backup_action = _strip_xml_control_chars(decision.get("backup_action")).strip()
    accessibility_needs = list(alert.get("accessibility_needs", [])) if isinstance(
        alert.get("accessibility_needs"), list
    ) else []
    accessibility_instructions = (
        [
            _strip_xml_control_chars(i).strip()
            for i in decision.get("accessibility_instructions", [])
            if isinstance(i, str) and _strip_xml_control_chars(i).strip()
        ]
        if isinstance(decision.get("accessibility_instructions"), list)
        else []
    )

    # Spoken primary action BEFORE supporting details for life-safety clarity.
    spoken_segments: List[str] = [labels["opening"]]

    if current_action:
        spoken_segments.append(f"{labels['action_prefix']} {current_action}")

    if primary_hazard_type:
        spoken_segments.append(
            labels["hazard_fmt"].format(
                level=get_risk_level_label(priority, language),
                hazard=get_hazard_label(primary_hazard_type, language),
                location=location,
            )
        )

    if backup_action and backup_action.casefold() != current_action.casefold():
        spoken_segments.append(f"{labels['safety_prefix']} {backup_action}")

    spoken_segments.extend(accessibility_instructions[:3])

    spoken_segments = [
        _strip_xml_control_chars(seg).strip()
        for seg in spoken_segments
        if _strip_xml_control_chars(seg).strip()
    ]
    plain_text = " ".join(spoken_segments).strip()

    # Slower, clearer speech rate for critical/high severity or cognitive accessibility needs.
    prosody_rate = (
        "92%"
        if ("cognitive" in accessibility_needs or priority in {"high", "critical"})
        else "100%"
    )
    break_ms = "600ms" if "cognitive" in accessibility_needs else "400ms"

    ssml_inner = f'<break time="{break_ms}"/>'.join(
        f"<s>{xml_escape(seg)}</s>" for seg in spoken_segments
    )
    ssml = (
        f'<speak version="1.0" xml:lang="{xml_escape(bcp47)}">'
        f'<prosody rate="{prosody_rate}">{ssml_inner}</prosody>'
        f"</speak>"
    )

    return {
        "language": language,
        "bcp47_lang": bcp47,
        "priority": priority,
        "plain_text": plain_text,
        "ssml": ssml,
        "accessibility_needs": accessibility_needs,
    }


# ============================================================
# MULTI-CHANNEL BUNDLE
# ============================================================

def format_multichannel_alert(
    alert: dict,
    *,
    max_sms_segments: int = 4,
) -> dict:
    """
    Format a validated/normalized MONJED alert across all channels:
    Dashboard, SMS (with true GSM-7/UCS-2 chunking), Voice (plain + SSML),
    and OASIS CAP v1.2 (dict + XML).
    """
    sms_text = format_sms_alert(alert)
    sms_chunked = chunk_sms(sms_text, max_segments=max_sms_segments)
    voice_basic = format_voice_alert(alert)
    voice_ssml = format_voice_ssml(alert)
    cap_dict = format_cap_v12_dict(alert)
    cap_xml = format_cap_v12_xml(
        alert,
        identifier=cap_dict["identifier"],
        sent=cap_dict["sent"],
    )

    return {
        "dashboard": format_dashboard_alert(alert),
        "sms": {
            "text": sms_text,
            **sms_chunked,
        },
        "voice": {
            **voice_basic,
            **voice_ssml,
        },
        "cap_v12": {
            "dict": cap_dict,
            "xml": cap_xml,
        },
    }


# ============================================================
# TEST
# ============================================================

if __name__ == "__main__":

    sample_alert = {
        "title":
            "MONJED Alert - Zone test_01",

        "zone_id":
            "test_01",

        "country":
            "Egypt",

        "language":
            "en",

        "generated_at":
            "2026-08-24T00:00:00Z",

        "hazards":
            [
                {
                    "type":
                        "earthquake",

                    "risk_score":
                        73,

                    "risk_level":
                        "high",

                    "confidence":
                        0.9,

                    "message":
                        "Strong earthquake magnitude",
                }
            ],

        "final_decision":
            {
                "decision_status":
                    "human_review_required",

                "current_action":
                    "Request emergency assistance.",

                "backup_action":
                    "Do not attempt unsafe rescue actions.",

                "accessibility_instructions":
                    [
                        "Request trained assistance."
                    ]
            },

        "accessibility_needs":
            [
                "mobility"
            ],

        "alert_message":
            "High risk earthquake alert."
    }

    print(
        json.dumps(
            format_dashboard_alert(
                sample_alert
            ),
            indent=2,
            ensure_ascii=False,
        )
    )

    print(
        format_sms_alert(
            sample_alert
        )
    )
