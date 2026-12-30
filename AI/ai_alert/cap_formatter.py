"""
MONJED AI - OASIS Common Alerting Protocol (CAP) v1.2 Formatter

Converts a validated/normalized MONJED alert dictionary into:
    1. Structured OASIS CAP v1.2 dictionary (`format_cap_v12_dict`)
    2. Injection-safe OASIS CAP v1.2 XML (`format_cap_v12_xml`)

Core Safety Invariants:
    - Does NOT calculate risk or modify risk_score / risk_level / confidence.
    - Does NOT modify backend decisions or actions.
    - Does NOT mutate the input alert dictionary.
    - Builds XML strictly via `xml.etree.ElementTree` (100% XML-injection safe).
    - Validates all required CAP v1.2 fields and enumerations upfront.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re
from typing import Any, Dict, List
import uuid
import xml.etree.ElementTree as ET

from .constants import (
    get_hazard_label,
    normalize_language_code,
)


CAP_XML_NAMESPACE = "urn:oasis:names:tc:emergency:cap:1.2"

_XML10_ILLEGAL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _xml_safe_text(value: Any) -> str:
    """Strip illegal XML 1.0 control characters before writing XML text nodes."""
    return _XML10_ILLEGAL_RE.sub("", str(value or ""))

_VALID_STATUSES = frozenset({"Actual", "Exercise", "System", "Test", "Draft"})
_VALID_MSG_TYPES = frozenset({"Alert", "Update", "Cancel", "Ack", "Error"})
_VALID_SCOPES = frozenset({"Public", "Restricted", "Private"})

_BCP47_MAP = {
    "en": "en-US",
    "ar": "ar",
    "fr": "fr",
    "sw": "sw",
}

_HAZARD_TO_CAP_CATEGORY = {
    "flood": "Met",
    "storm": "Met",
    "heat": "Met",
    "coastal": "Met",
    "earthquake": "Geo",
    "landslide": "Geo",
}

_RISK_LEVEL_TO_CAP_SEVERITY = {
    "critical": "Extreme",
    "high": "Severe",
    "moderate": "Moderate",
    "low": "Minor",
    "unknown": "Unknown",
}

_RISK_LEVEL_TO_CAP_URGENCY = {
    "critical": "Immediate",
    "high": "Expected",
    "moderate": "Expected",
    "low": "Future",
    "unknown": "Unknown",
}


def _cap_timestamp(dt: datetime) -> str:
    """Format a UTC datetime in OASIS CAP v1.2 ISO-8601 format (+00:00)."""
    utc_dt = dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    return utc_dt.replace(microsecond=0).isoformat()


def _parse_sent_datetime(sent: datetime | str | None) -> datetime:
    if sent is None:
        return datetime.now(timezone.utc)
    if isinstance(sent, datetime):
        return sent.astimezone(timezone.utc) if sent.tzinfo else sent.replace(tzinfo=timezone.utc)
    if isinstance(sent, str) and sent.strip():
        raw = sent.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        parsed = datetime.fromisoformat(raw)
        return parsed.astimezone(timezone.utc) if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    raise ValueError("sent must be a datetime, ISO-8601 string, or None.")


def _map_certainty(confidence: Any) -> str:
    if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
        return "Unknown"
    value = float(confidence)
    if value >= 0.85:
        return "Observed"
    if value >= 0.60:
        return "Likely"
    if value >= 0.30:
        return "Possible"
    return "Unknown"


def _primary_hazard(alert: Dict[str, Any]) -> Dict[str, Any]:
    hazards = alert.get("hazards")
    if isinstance(hazards, list):
        severity_rank = {"unknown": 0, "low": 1, "moderate": 2, "high": 3, "critical": 4}
        valid_hazards = [h for h in hazards if isinstance(h, dict)]
        if valid_hazards:
            return max(
                valid_hazards,
                key=lambda h: severity_rank.get(
                    str(h.get("risk_level") or "unknown").strip().lower(),
                    0,
                ),
            )
    return {}


def _build_instruction(alert: Dict[str, Any]) -> str:
    decision = alert.get("final_decision")
    if not isinstance(decision, dict):
        decision = {}

    parts: List[str] = []
    current_action = str(decision.get("current_action") or "").strip()
    backup_action = str(decision.get("backup_action") or "").strip()
    if current_action:
        parts.append(current_action)
    if backup_action and backup_action.casefold() != current_action.casefold():
        parts.append(backup_action)

    accessibility_instructions = decision.get("accessibility_instructions")
    if isinstance(accessibility_instructions, list):
        for instr in accessibility_instructions:
            text = str(instr or "").strip()
            if text:
                parts.append(text)

    return " ".join(parts).strip() or "Follow official safety guidance."


def format_cap_v12_dict(
    alert: Dict[str, Any],
    *,
    sender: str = "alerts@monjed.org",
    identifier: str | None = None,
    sent: datetime | str | None = None,
    status: str = "Actual",
    msg_type: str = "Alert",
    scope: str = "Public",
    expires_minutes: int = 180,
) -> Dict[str, Any]:
    """
    Build a validated OASIS CAP v1.2 structured dictionary strictly from a
    MONJED alert without mutating input or altering backend decisions.
    """
    if not isinstance(alert, dict) or not alert:
        raise ValueError("alert must be a non-empty dictionary.")

    if not isinstance(sender, str) or not sender.strip():
        raise ValueError("CAP sender must be a non-empty string.")
    if status not in _VALID_STATUSES:
        raise ValueError(f"Invalid CAP status: {status}")
    if msg_type not in _VALID_MSG_TYPES:
        raise ValueError(f"Invalid CAP msgType: {msg_type}")
    if scope not in _VALID_SCOPES:
        raise ValueError(f"Invalid CAP scope: {scope}")
    if not isinstance(expires_minutes, int) or isinstance(expires_minutes, bool) or expires_minutes < 1:
        raise ValueError("expires_minutes must be a positive integer.")

    sent_dt = _parse_sent_datetime(sent or alert.get("generated_at"))
    expires_dt = sent_dt + timedelta(minutes=expires_minutes)

    zone_id = str(alert.get("zone_id") or "UNKNOWN").strip() or "UNKNOWN"
    country = str(alert.get("country") or "UNKNOWN").strip() or "UNKNOWN"
    language = normalize_language_code(alert.get("language", "en"))
    bcp47 = _BCP47_MAP.get(language, "en-US")

    primary = _primary_hazard(alert)
    hazard_type = str(primary.get("type") or primary.get("hazard") or "unknown").strip().lower()
    risk_level = str(primary.get("risk_level") or "unknown").strip().lower()
    risk_score = primary.get("risk_score")
    confidence = primary.get("confidence")

    category = _HAZARD_TO_CAP_CATEGORY.get(hazard_type, "Other")
    severity = _RISK_LEVEL_TO_CAP_SEVERITY.get(risk_level, "Unknown")
    urgency = _RISK_LEVEL_TO_CAP_URGENCY.get(risk_level, "Unknown")
    certainty = _map_certainty(confidence)
    event_name = get_hazard_label(hazard_type, language) if hazard_type != "unknown" else "Emergency Alert"

    decision = alert.get("final_decision") if isinstance(alert.get("final_decision"), dict) else {}
    decision_status = str(decision.get("decision_status") or "no_adjustment").strip()
    notification_required = bool(
        alert.get(
            "notification_required",
            decision.get("notification_required", False),
        )
    )

    cap_identifier = (
        identifier.strip()
        if isinstance(identifier, str) and identifier.strip()
        else f"MONJED-{zone_id}-{sent_dt.strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:8]}"
    )

    default_headline = (
        "MONJED Emergency Alert"
        if hazard_type == "unknown"
        else f"MONJED {event_name} Alert"
    )
    headline = _xml_safe_text(alert.get("title") or default_headline).strip() or default_headline
    description_parts: List[str] = []
    for key in ("alert_message", "summary", "community_evidence_summary"):
        val = _xml_safe_text(alert.get(key)).strip()
        if val and val not in description_parts:
            description_parts.append(val)
    description = "\n\n".join(description_parts) or headline

    instruction = _xml_safe_text(_build_instruction(alert)).strip() or "Follow official safety guidance."

    parameters: List[Dict[str, str]] = [
        {"valueName": "MONJED_HAZARD_TYPE", "value": hazard_type},
        {"valueName": "MONJED_RISK_LEVEL", "value": risk_level},
        {"valueName": "MONJED_DECISION_STATUS", "value": decision_status},
        {
            "valueName": "MONJED_NOTIFICATION_REQUIRED",
            "value": "true" if notification_required else "false",
        },
    ]
    if risk_score is not None and not isinstance(risk_score, bool):
        parameters.append({"valueName": "MONJED_RISK_SCORE", "value": str(risk_score)})
    if confidence is not None and not isinstance(confidence, bool):
        parameters.append({"valueName": "MONJED_CONFIDENCE", "value": str(confidence)})

    accessibility_needs = alert.get("accessibility_needs")
    if isinstance(accessibility_needs, list) and accessibility_needs:
        parameters.append(
            {
                "valueName": "MONJED_ACCESSIBILITY_NEEDS",
                "value": ",".join(str(need) for need in accessibility_needs),
            }
        )

    area_desc = f"{zone_id}, {country}"

    cap_dict: Dict[str, Any] = {
        "schema": CAP_XML_NAMESPACE,
        "identifier": cap_identifier,
        "sender": sender.strip(),
        "sent": _cap_timestamp(sent_dt),
        "status": status,
        "msgType": msg_type,
        "scope": scope,
        "info": [
            {
                "language": bcp47,
                "category": category,
                "event": event_name,
                "urgency": urgency,
                "severity": severity,
                "certainty": certainty,
                "expires": _cap_timestamp(expires_dt),
                "senderName": "MONJED Early Warning System",
                "headline": headline[:160],
                "description": description,
                "instruction": instruction,
                "parameter": parameters,
                "area": [
                    {
                        "areaDesc": area_desc,
                        "geocode": [
                            {
                                "valueName": "MONJED_ZONE_ID",
                                "value": zone_id,
                            },
                            {
                                "valueName": "MONJED_COUNTRY",
                                "value": country,
                            },
                        ],
                    }
                ],
            }
        ],
    }

    # Validate required CAP v1.2 fields before returning.
    required_top = ("identifier", "sender", "sent", "status", "msgType", "scope")
    for field in required_top:
        if not cap_dict.get(field):
            raise ValueError(f"Missing required CAP top-level field: {field}")

    info_block = cap_dict["info"][0]
    for field in ("category", "event", "urgency", "severity", "certainty"):
        if not info_block.get(field):
            raise ValueError(f"Missing required CAP info field: {field}")

    return cap_dict


def format_cap_v12_xml(
    alert: Dict[str, Any],
    **kwargs: Any,
) -> str:
    """
    Serialize a MONJED alert to valid OASIS CAP v1.2 XML using ElementTree
    (100% XML-injection safe; never concatenates untrusted strings into XML).
    """
    cap = format_cap_v12_dict(alert, **kwargs)

    root = ET.Element("alert", {"xmlns": CAP_XML_NAMESPACE})

    for tag in ("identifier", "sender", "sent", "status", "msgType", "scope"):
        el = ET.SubElement(root, tag)
        el.text = _xml_safe_text(cap[tag])

    for info in cap["info"]:
        info_el = ET.SubElement(root, "info")
        for tag in (
            "language",
            "category",
            "event",
            "urgency",
            "severity",
            "certainty",
            "expires",
            "senderName",
            "headline",
            "description",
            "instruction",
        ):
            val = info.get(tag)
            if val is not None:
                child = ET.SubElement(info_el, tag)
                child.text = _xml_safe_text(val)

        for param in info.get("parameter", []):
            param_el = ET.SubElement(info_el, "parameter")
            vn = ET.SubElement(param_el, "valueName")
            vn.text = _xml_safe_text(param["valueName"])
            val_el = ET.SubElement(param_el, "value")
            val_el.text = _xml_safe_text(param["value"])

        for area in info.get("area", []):
            area_el = ET.SubElement(info_el, "area")
            desc_el = ET.SubElement(area_el, "areaDesc")
            desc_el.text = _xml_safe_text(area["areaDesc"])
            for geocode in area.get("geocode", []):
                geo_el = ET.SubElement(area_el, "geocode")
                vn = ET.SubElement(geo_el, "valueName")
                vn.text = _xml_safe_text(geocode["valueName"])
                val_el = ET.SubElement(geo_el, "value")
                val_el.text = _xml_safe_text(geocode["value"])

    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(
        root,
        encoding="unicode",
    )
