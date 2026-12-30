"""
MONJED AI - Intelligence, Alert Composition & Multi-Channel Formatting Router

Endpoints:
    - GET  /ai/status          (member/admin; admin gets zero-PII guard & fallback telemetry)
    - POST /ai/analyze-report  (member/admin; multilingual analyzer v2 with deterministic fallback)
    - POST /ai/compose-alert   (admin only; provenance-aware fail-closed alert composer)
    - POST /ai/format-alert    (admin only; CAP v1.2 JSON+XML, GSM-7/UCS-2 SMS, SSML Voice)

Security & Safety:
    - All routes require authenticated MONJED user roles.
    - Strictly preserves "The system decides. AI communicates."
    - Never returns secrets or raw user PII in telemetry.
"""

from __future__ import annotations

import os
from typing import Any, Dict, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from AI.ai_alert.alert_formatter import (
    chunk_sms,
    format_dashboard_alert,
    format_sms_alert,
    format_voice_alert,
    format_voice_ssml,
)
from AI.ai_alert.alert_service import compose_alert
from AI.ai_alert.cap_formatter import (
    format_cap_v12_dict,
    format_cap_v12_xml,
)
from AI.ai_alert.constants import (
    SUPPORTED_HAZARDS,
    SUPPORTED_RISK_LEVELS,
)
from app.schemas.community_report import CommunityReportInput
from app.services.ai_briefing_service import get_ai_stack_status
from app.services.auth_service import require_roles
from app.services.community_report_analyzer import analyze_community_report


router = APIRouter(
    prefix="/ai",
    tags=["MONJED AI Intelligence"],
)

_member_or_admin = require_roles("user", "citizen", "volunteer", "admin")
_admin_only = require_roles("admin")


def _get_server_cap_sender() -> str:
    """Lock CAP v1.2 sender identity strictly to server configuration."""
    return (os.getenv("MONJED_CAP_SENDER") or "alerts@monjed.org").strip() or "alerts@monjed.org"


def _validate_alert_for_formatting(alert: Dict[str, Any]) -> None:
    """Fail closed if an alert lacks authoritative decision action or valid hazards."""
    if not isinstance(alert, dict) or not alert:
        raise ValueError("alert must be a non-empty dictionary.")

    decision = alert.get("final_decision")
    if not isinstance(decision, dict):
        raise ValueError("alert.final_decision must be a dictionary.")

    current_action = decision.get("current_action")
    if not isinstance(current_action, str) or not current_action.strip():
        raise ValueError("alert.final_decision.current_action must be a non-empty string.")

    hazards = alert.get("hazards")
    if not isinstance(hazards, list) or not hazards:
        raise ValueError("alert.hazards must be a non-empty list.")

    for idx, item in enumerate(hazards):
        if not isinstance(item, dict):
            raise ValueError(f"alert.hazards[{idx}] must be a dictionary.")
        h_type = str(item.get("type") or item.get("hazard") or "").strip().lower()
        if h_type not in SUPPORTED_HAZARDS:
            raise ValueError(f"Unsupported hazard type in alert.hazards[{idx}]: {h_type!r}")
        level = str(item.get("risk_level") or item.get("level") or "").strip().lower()
        if level not in SUPPORTED_RISK_LEVELS:
            raise ValueError(f"Invalid risk_level in alert.hazards[{idx}]: {level!r}")


# ============================================================
# REQUEST SCHEMAS
# ============================================================

class AnalyzeReportRequest(BaseModel):
    report_text: str = Field(..., min_length=3, max_length=1000)
    zone_id: str = Field(..., min_length=1, max_length=64)
    location: str = Field(..., min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    reporter_id: str | None = Field(default=None, min_length=1, max_length=128)
    allow_fallback: bool = Field(
        default=True,
        description=(
            "When True, falls back to MONJED's deterministic multilingual analyzer "
            "if OpenAI is unavailable or unconfigured."
        ),
    )


class ComposeAlertRequest(BaseModel):
    backend_payload: Dict[str, Any] = Field(
        ...,
        description="Authoritative backend risk & decision payload.",
    )
    source: str = Field(
        default="auto",
        max_length=40,
        description="Composition source: 'auto', 'openai', or 'deterministic_failsafe'.",
    )


class FormatAlertRequest(BaseModel):
    alert: Dict[str, Any] = Field(
        ...,
        description="Validated or normalized MONJED alert dictionary.",
    )
    max_sms_segments: int = Field(default=4, ge=1, le=10)
    cap_status: Literal["Actual", "Exercise", "System", "Test", "Draft"] = "Actual"
    cap_msg_type: Literal["Alert", "Update", "Cancel", "Ack", "Error"] = "Alert"
    cap_scope: Literal["Public", "Restricted", "Private"] = "Public"
    expires_minutes: int = Field(default=180, ge=1, le=10080)


# ============================================================
# ENDPOINTS
# ============================================================

@router.get("/status")
def ai_status(
    current_user: dict = Depends(_member_or_admin),
) -> Dict[str, Any]:
    """
    Return MONJED AI layer status and capabilities.
    Admin users additionally receive zero-PII prompt-guard and alert metrics.
    """
    is_admin = str(current_user.get("role") or "").strip().lower() == "admin"
    return get_ai_stack_status(include_telemetry=is_admin)


@router.post("/analyze-report")
def ai_analyze_report(
    payload: AnalyzeReportRequest,
    _current_user: dict = Depends(_member_or_admin),
) -> Dict[str, Any]:
    """
    Run MONJED's multilingual Community Report Analyzer v2 (EN/AR/FR/SW) with
    pre-LLM prompt-injection scanning, entity extraction, and urgency scoring.
    """
    report = CommunityReportInput(
        report_text=payload.report_text,
        zone_id=payload.zone_id,
        location=payload.location,
        latitude=payload.latitude,
        longitude=payload.longitude,
        reporter_id=payload.reporter_id,
    )
    try:
        analysis, analysis_source = analyze_community_report(
            report,
            allow_fallback=payload.allow_fallback,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail="AI analysis provider is currently unavailable.",
        ) from exc

    return {
        "analysis": analysis.model_dump(mode="json"),
        "analysis_source": analysis_source.value,
        "verified": False,
    }


@router.post("/compose-alert")
def ai_compose_alert(
    payload: ComposeAlertRequest,
    _current_user: dict = Depends(_admin_only),
) -> Dict[str, Any]:
    """
    Compose a schema-valid, backend-truth-verified emergency alert with explicit
    provenance (`openai` or `deterministic_failsafe`) and fail-closed validation.
    Restricted to admin operators to prevent unauthorized LLM spend or alert minting.
    """
    try:
        return compose_alert(
            payload.backend_payload,
            source=payload.source,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail="OpenAI alert generation failed and strict source='openai' was requested.",
        ) from exc


@router.post("/format-alert")
def ai_format_alert(
    payload: FormatAlertRequest,
    _current_user: dict = Depends(_admin_only),
) -> Dict[str, Any]:
    """
    Format a validated/normalized MONJED alert into Dashboard, true GSM-7/UCS-2
    chunked SMS, multilingual SSML Voice, and OASIS CAP v1.2 (JSON + XML).
    Restricted to admin operators; CAP sender identity is locked to server config.
    """
    try:
        _validate_alert_for_formatting(payload.alert)
        cap_sender = _get_server_cap_sender()
        cap_dict = format_cap_v12_dict(
            payload.alert,
            sender=cap_sender,
            status=payload.cap_status,
            msg_type=payload.cap_msg_type,
            scope=payload.cap_scope,
            expires_minutes=payload.expires_minutes,
        )
        cap_xml = format_cap_v12_xml(
            payload.alert,
            sender=cap_sender,
            identifier=cap_dict["identifier"],
            sent=cap_dict["sent"],
            status=payload.cap_status,
            msg_type=payload.cap_msg_type,
            scope=payload.cap_scope,
            expires_minutes=payload.expires_minutes,
        )
        sms_text = format_sms_alert(payload.alert)
        sms_chunked = chunk_sms(
            sms_text,
            max_segments=payload.max_sms_segments,
        )
        voice_basic = format_voice_alert(payload.alert)
        voice_ssml = format_voice_ssml(payload.alert)
        dashboard = format_dashboard_alert(payload.alert)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    return {
        "dashboard": dashboard,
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
