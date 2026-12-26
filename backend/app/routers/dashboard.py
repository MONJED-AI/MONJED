import csv
from datetime import datetime, timezone
import io
import re
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    Query,
    Response,
)

from app.services import lora_security
from app.services.auth_service import require_roles
from app.services.live_feed_service import get_live_africa_telemetry

from database.connection import (
    get_database,
)


router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"],
)

_admin_only = [Depends(require_roles("admin"))]
_member_or_admin = [Depends(require_roles("user", "citizen", "volunteer", "admin"))]


def _clean_document(
    document,
):

    if document is None:
        return None

    document = dict(
        document
    )

    document.pop(
        "_id",
        None,
    )

    return document


def _clean_documents(
    documents,
):

    return [
        _clean_document(
            document
        )
        for document in documents
    ]


@router.get(
    "/overview",
    dependencies=_admin_only,
)
def dashboard_overview():

    db = get_database()

    latest_risks = {}

    cursor = (
        db[
            "risk_snapshots"
        ]
        .find()
        .sort(
            "created_at",
            -1,
        )
        .limit(
            500
        )
    )

    for document in cursor:

        key = (
            document.get(
                "zone_id"
            ),
            document.get(
                "hazard"
            ),
        )

        if key not in latest_risks:

            latest_risks[
                key
            ] = document

    risk_levels = {
        "unknown":
            0,
        "low":
            0,
        "moderate":
            0,
        "high":
            0,
        "critical":
            0,
    }

    for document in (
        latest_risks.values()
    ):

        level = str(
            document.get(
                "risk_level",
                "unknown",
            )
        ).lower()

        if level not in risk_levels:
            level = "unknown"

        risk_levels[
            level
        ] += 1

    return {

        "status":
            "ok",

        "latest_risk_assessments":
            len(
                latest_risks
            ),

        "risk_levels":
            risk_levels,

        "active_notifications":
            db[
                "alerts"
            ].count_documents(
                {
                    "notification_required":
                        True
                }
            ),

        "human_review_cases":
            db[
                "decisions"
            ].count_documents(
                {
                    "decision_status":
                        "human_review_required"
                }
            ),

        "community_reports":
            db[
                "community_reports"
            ].count_documents(
                {}
            ),

        "registered_users":
            db[
                "users"
            ].count_documents(
                {}
            ),

        "zones":
            db[
                "zones"
            ].count_documents(
                {}
            ),
    }


@router.get(
    "/risks",
    dependencies=_member_or_admin,
)
def dashboard_risks(
    zone_id: str | None = None,
    hazard: str | None = None,
    limit: int = Query(
        default=50,
        ge=1,
        le=200,
    ),
):

    db = get_database()

    query = {}

    if zone_id:
        query[
            "zone_id"
        ] = zone_id

    if hazard:
        query[
            "hazard"
        ] = hazard

    documents = (
        db[
            "risk_snapshots"
        ]
        .find(
            query
        )
        .sort(
            "created_at",
            -1,
        )
        .limit(
            limit
        )
    )

    return _clean_documents(
        documents
    )


@router.get(
    "/decisions",
    dependencies=_admin_only,
)
def dashboard_decisions(
    zone_id: str | None = None,
    hazard: str | None = None,
    limit: int = Query(
        default=50,
        ge=1,
        le=200,
    ),
):

    db = get_database()

    query = {}

    if zone_id:
        query[
            "zone_id"
        ] = zone_id

    if hazard:
        query[
            "hazard"
        ] = hazard

    documents = (
        db[
            "decisions"
        ]
        .find(
            query
        )
        .sort(
            "created_at",
            -1,
        )
        .limit(
            limit
        )
    )

    return _clean_documents(
        documents
    )


@router.get(
    "/alerts",
    dependencies=_admin_only,
)
def dashboard_alerts(
    zone_id: str | None = None,
    hazard: str | None = None,
    limit: int = Query(
        default=50,
        ge=1,
        le=200,
    ),
):

    db = get_database()

    query = {}

    if zone_id:
        query[
            "zone_id"
        ] = zone_id

    if hazard:
        query[
            "hazard"
        ] = hazard

    documents = (
        db[
            "alerts"
        ]
        .find(
            query
        )
        .sort(
            "created_at",
            -1,
        )
        .limit(
            limit
        )
    )

    return _clean_documents(
        documents
    )


@router.get(
    "/zones/{zone_id}",
    dependencies=_admin_only,
)
def dashboard_zone(
    zone_id: str,
):

    db = get_database()

    risks_cursor = (
        db[
            "risk_snapshots"
        ]
        .find(
            {
                "zone_id":
                    zone_id
            }
        )
        .sort(
            "created_at",
            -1,
        )
    )

    latest_risks = {}

    for document in risks_cursor:

        hazard = document.get(
            "hazard",
            "unknown",
        )

        if hazard not in latest_risks:

            latest_risks[
                hazard
            ] = _clean_document(
                document
            )

    latest_decision = (
        db[
            "decisions"
        ]
        .find_one(
            {
                "zone_id":
                    zone_id
            },
            sort=[
                (
                    "created_at",
                    -1,
                )
            ],
        )
    )

    latest_alert = (
        db[
            "alerts"
        ]
        .find_one(
            {
                "zone_id":
                    zone_id
            },
            sort=[
                (
                    "created_at",
                    -1,
                )
            ],
        )
    )

    recent_reports = (
        db[
            "community_reports"
        ]
        .find(
            {
                "zone_id":
                    zone_id
            }
        )
        .sort(
            "created_at",
            -1,
        )
        .limit(
            20
        )
    )

    return {

        "zone_id":
            zone_id,

        "risks":
            latest_risks,

        "latest_decision":
            _clean_document(
                latest_decision
            ),

        "latest_alert":
            _clean_document(
                latest_alert
            ),

        "recent_community_reports":
            _clean_documents(
                recent_reports
            ),
    }


@router.get(
    "/recipients/count",
    dependencies=_admin_only,
)
def recipient_count(
    zone_id: str,
):

    db = get_database()

    count = db[
        "users"
    ].count_documents(
        {
            "zone_id": zone_id,
            "is_verified": True,
            "$and": [
                {
                    "$or": [
                        {"notification_consent": True},
                        {"notifications_enabled": True},
                    ]
                },
                {
                    "$or": [
                        {"phone": {"$type": "string", "$ne": ""}},
                        {"phone_number": {"$type": "string", "$ne": ""}},
                    ]
                },
            ],
        }
    )

    return {
        "zone_id":
            zone_id,

        "eligible_recipient_count":
            count,
    }


def _csv_safe(value) -> str:
    text = "" if value is None else str(value)
    stripped = text.lstrip(" \t\r\n")
    if (text and text[0] in ("=", "+", "-", "@", "|", "\t", "\r", "\n")) or (
        stripped and stripped[0] in ("=", "+", "-", "@", "|")
    ):
        return f"'{text}"
    return text


def _mask_phone_export(phone) -> str | None:
    if not phone:
        return None
    value = str(phone).strip()
    if len(value) < 7:
        return "****"
    return f"{value[:5]}{'*' * max(len(value) - 7, 2)}{value[-2:]}"


@router.get("/public-telemetry")
def public_telemetry():
    """Non-PII latest zone hazard scores for the public MONJED telemetry ticker."""
    db = get_database()
    by_zone: dict[str, dict] = {}
    cursor = db["risk_snapshots"].find().sort("created_at", -1).limit(300)
    for doc in cursor:
        zone_id = str(doc.get("zone_id") or "").strip().upper()
        if not zone_id:
            continue
        entry = by_zone.setdefault(
            zone_id,
            {
                "zone_id": zone_id,
                "flood_score": None,
                "flood_level": "low",
                "earthquake_score": None,
                "earthquake_level": "low",
                "updated_at": None,
            },
        )
        hazard = str(doc.get("hazard") or "").lower()
        score = doc.get("risk_score")
        level = str(doc.get("risk_level") or "low").lower()
        ts = doc.get("created_at")
        ts_str = ts.isoformat() if isinstance(ts, datetime) else (str(ts) if ts else None)
        if "flood" in hazard and entry["flood_score"] is None:
            entry["flood_score"] = score
            entry["flood_level"] = level
            if ts_str and not entry["updated_at"]:
                entry["updated_at"] = ts_str
        elif ("earthquake" in hazard or "quake" in hazard) and entry["earthquake_score"] is None:
            entry["earthquake_score"] = score
            entry["earthquake_level"] = level
            if ts_str and not entry["updated_at"]:
                entry["updated_at"] = ts_str

    zones_list = sorted(by_zone.values(), key=lambda z: z["zone_id"])
    return {
        "source": "live" if zones_list else "empty",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "zones": zones_list,
    }


@router.get("/live-feeds")
def live_scientific_feeds(
    refresh: bool = Query(default=False),
):
    """Real-time Open-Meteo precipitation + USGS earthquake feeds scored by MONJED engines."""
    return get_live_africa_telemetry(force_refresh=refresh)


@router.get(
    "/export/incidents",
    dependencies=_admin_only,
)
def export_incidents(
    zone_id: str | None = Query(default=None, max_length=32),
    format: Literal["json", "csv"] = Query(default="json"),
    limit: int = Query(default=200, ge=1, le=1000),
):
    """Export masked incident & operations summary as JSON or CSV (formula-safe)."""
    db = get_database()
    norm_zone = zone_id.strip().upper() if zone_id and zone_id.strip() else None
    query = {"zone_id": norm_zone} if norm_zone else {}
    now_iso = datetime.now(timezone.utc).isoformat()
    date_tag = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    reports = _clean_documents(
        db["community_reports"].find(query).sort("created_at", -1).limit(limit)
    )
    requests_raw = _clean_documents(
        db["assistance_requests"].find(query).sort("created_at", -1).limit(limit)
    )
    risks = _clean_documents(
        db["risk_snapshots"].find(query).sort("created_at", -1).limit(limit)
    )
    lora_overview = lora_security.get_security_overview().model_dump(mode="json")
    device_zones = {d.device_id: d.zone_id for d in lora_security.list_devices()}
    lora_events = [
        ev.model_dump(mode="json")
        for ev in lora_security.list_security_events(limit=min(limit, 100))
    ]

    rows: list[dict] = []
    for r in reports:
        rows.append(
            {
                "category": "community_report",
                "id": r.get("report_id", ""),
                "zone_id": r.get("zone_id", ""),
                "status": "resolved"
                if r.get("resolved")
                else ("verified" if r.get("verified") else "new"),
                "severity": (r.get("analysis") or {}).get("severity", "unknown"),
                "location": r.get("location", ""),
                "summary": r.get("report_text", ""),
                "contact": "",
                "created_at": str(r.get("created_at", "")),
            }
        )
    for h in requests_raw:
        desc = h.get("description") or h.get("notes") or ""
        prio = h.get("priority") or h.get("urgency") or "high"
        rows.append(
            {
                "category": "assistance_request",
                "id": h.get("request_id", ""),
                "zone_id": h.get("zone_id", ""),
                "status": h.get("status", "pending"),
                "severity": prio,
                "location": h.get("location", ""),
                "summary": f"{h.get('request_type', '')}: {desc}".strip(": "),
                "contact": _mask_phone_export(h.get("requester_phone")) or "",
                "created_at": str(h.get("created_at", "")),
            }
        )
    for ev in lora_events:
        dev_zone = device_zones.get(ev.get("device_id", ""), "LORA")
        if norm_zone and dev_zone != norm_zone:
            continue
        rows.append(
            {
                "category": "lora_security_event",
                "id": ev.get("event_id", ""),
                "zone_id": dev_zone,
                "status": ev.get("event_type", ""),
                "severity": "low" if ev.get("event_type") == "accepted" else "high",
                "location": ev.get("device_id", ""),
                "summary": ev.get("detail", ""),
                "contact": "",
                "created_at": str(ev.get("timestamp", "")),
            }
        )

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        headers = [
            "category",
            "id",
            "zone_id",
            "status",
            "severity",
            "location",
            "summary",
            "contact",
            "created_at",
        ]
        writer.writerow(headers)
        for row in rows:
            writer.writerow([_csv_safe(row.get(col, "")) for col in headers])
        zone_slug = re.sub(r"[^a-z0-9_-]", "", (norm_zone or "all").lower())[:32] or "all"
        return Response(
            content="\ufeff" + buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="monjed-incidents-{zone_slug}-{date_tag}.csv"'
            },
        )

    return {
        "brand": "MONJED",
        "generated_at": now_iso,
        "zone_filter": norm_zone,
        "summary": {
            "community_reports": len(reports),
            "assistance_requests": len(requests_raw),
            "risk_snapshots": len(risks),
            "lora_threat_level": lora_overview["threat_level"],
            "lora_blocked_attacks": (
                lora_overview["blocked_spoofing_attempts"]
                + lora_overview["blocked_replay_attempts"]
                + lora_overview["blocked_dos_attempts"]
            ),
        },
        "incidents": rows,
    }
