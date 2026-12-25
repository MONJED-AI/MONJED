"""Idempotent demo-mode data seeding for serverless / in-memory environments.

Strictly gated on ``DEMO_MODE=true`` and ``ENVIRONMENT != 'production'``.
Uses deterministic IDs so repeated calls across serverless cold starts are safe
and never create duplicate records.
"""

from __future__ import annotations

import hashlib
import logging
import os
from datetime import datetime, timedelta, timezone

logger = logging.getLogger(__name__)


def _demo_seeding_enabled() -> bool:
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
    return env != "production" and demo


def seed_demo_data_if_needed() -> None:
    """Populate realistic baseline zones, risk trends, responders, reports, requests & LoRa nodes."""
    if not _demo_seeding_enabled():
        return

    try:
        from database.connection import get_database

        db = get_database()
        now = datetime.now(timezone.utc)

        # 1. Seed core African monitoring zones
        zones = [
            {"zone_id": "KE", "name": "Kenya", "country": "Kenya", "latitude": -1.2921, "longitude": 36.8219},
            {"zone_id": "EG", "name": "Egypt", "country": "Egypt", "latitude": 30.0444, "longitude": 31.2357},
            {"zone_id": "SO", "name": "Somalia", "country": "Somalia", "latitude": 2.0469, "longitude": 45.3182},
            {"zone_id": "MA", "name": "Morocco", "country": "Morocco", "latitude": 31.6295, "longitude": -7.9811},
            {"zone_id": "ET", "name": "Ethiopia", "country": "Ethiopia", "latitude": 9.03, "longitude": 38.74},
            {"zone_id": "MZ", "name": "Mozambique", "country": "Mozambique", "latitude": -19.8436, "longitude": 34.8389},
            {"zone_id": "NG", "name": "Nigeria", "country": "Nigeria", "latitude": 6.5244, "longitude": 3.3792},
            {"zone_id": "ZA", "name": "South Africa", "country": "South Africa", "latitude": -29.8587, "longitude": 31.0218},
            {"zone_id": "GH", "name": "Ghana", "country": "Ghana", "latitude": 5.6037, "longitude": -0.187},
            {"zone_id": "TZ", "name": "Tanzania", "country": "Tanzania", "latitude": -6.7924, "longitude": 39.2083},
            {"zone_id": "SD", "name": "Sudan", "country": "Sudan", "latitude": 15.5007, "longitude": 32.5599},
            {"zone_id": "CD", "name": "DR Congo", "country": "DR Congo", "latitude": -4.4419, "longitude": 15.2663},
        ]
        for z in zones:
            db["zones"].update_one({"zone_id": z["zone_id"]}, {"$setOnInsert": z}, upsert=True)

        # 2. Seed 14 days of realistic risk snapshots (Kenya + Egypt + Somalia + Morocco)
        if db["risk_snapshots"].count_documents({}) == 0:
            ke_flood = [22, 26, 31, 38, 44, 52, 61, 68, 74, 71, 64, 58, 53, 49]
            ke_rain = [8, 12, 16, 22, 29, 41, 56, 68, 82, 74, 52, 39, 31, 24]
            ke_quake = [14, 15, 16, 15, 18, 22, 19, 17, 21, 24, 20, 18, 16, 17]
            snapshots = []
            for idx in range(14):
                ts = now - timedelta(days=13 - idx)
                f_score = ke_flood[idx]
                f_level = "high" if f_score >= 65 else ("moderate" if f_score >= 35 else "low")
                q_score = ke_quake[idx]
                q_level = "moderate" if q_score >= 35 else "low"
                snapshots.append(
                    {
                        "risk_id": f"seed_risk_ke_flood_{idx:02d}",
                        "zone_id": "KE",
                        "country": "Kenya",
                        "hazard": "flood",
                        "risk_score": f_score,
                        "risk_level": f_level,
                        "confidence": 0.91,
                        "rainfall_24h_mm": ke_rain[idx],
                        "reasons": [f"24h rainfall {ke_rain[idx]} mm observed in Tana/Nairobi basin"],
                        "created_at": ts,
                    }
                )
                snapshots.append(
                    {
                        "risk_id": f"seed_risk_ke_eq_{idx:02d}",
                        "zone_id": "KE",
                        "country": "Kenya",
                        "hazard": "earthquake",
                        "risk_score": q_score,
                        "risk_level": q_level,
                        "confidence": 0.88,
                        "reasons": ["Minor East African Rift seismic background activity"],
                        "created_at": ts,
                    }
                )
            for zid, cname, f_s, q_s, rain_mm in [
                ("EG", "Egypt", 28, 34, 6),
                ("SO", "Somalia", 72, 18, 64),
                ("MA", "Morocco", 31, 56, 14),
            ]:
                snapshots.append(
                    {
                        "risk_id": f"seed_risk_{zid.lower()}_flood",
                        "zone_id": zid,
                        "country": cname,
                        "hazard": "flood",
                        "risk_score": f_s,
                        "risk_level": "high" if f_s >= 65 else ("moderate" if f_s >= 35 else "low"),
                        "confidence": 0.89,
                        "rainfall_24h_mm": rain_mm,
                        "reasons": [f"Regional hydrological monitoring for {cname}"],
                        "created_at": now - timedelta(hours=2),
                    }
                )
                snapshots.append(
                    {
                        "risk_id": f"seed_risk_{zid.lower()}_eq",
                        "zone_id": zid,
                        "country": cname,
                        "hazard": "earthquake",
                        "risk_score": q_s,
                        "risk_level": "high" if q_s >= 65 else ("moderate" if q_s >= 35 else "low"),
                        "confidence": 0.87,
                        "reasons": [f"Regional USGS seismic baseline for {cname}"],
                        "created_at": now - timedelta(hours=2),
                    }
                )
            db["risk_snapshots"].insert_many(snapshots)

        # 3. Seed demo volunteer login account + 4 regional responders so /help auto-matches immediately
        from app.services.auth_service import hash_password
        from database.users_repository import create_user, get_user_by_email
        from database.volunteers_repository import ensure_volunteer_profile

        demo_vol_email = "volunteer@monjed.org"
        demo_vol_uid = f"user_{hashlib.sha256(demo_vol_email.encode('utf-8')).hexdigest()[:24]}"
        if get_user_by_email(demo_vol_email) is None:
            create_user(
                {
                    "user_id": demo_vol_uid,
                    "display_name": "Amina Hassan",
                    "email": demo_vol_email,
                    "password_hash": hash_password("MonjedVolunteer2026!"),
                    "role": "volunteer",
                    "zone_id": "KE",
                    "country": "Kenya",
                    "preferred_language": "en",
                    "skills": ["medical_support", "rescue_support", "mobility_assistance", "general_support"],
                    "vehicle_type": "van",
                    "capacity": 6,
                    "notification_consent": True,
                    "notifications_enabled": True,
                    "is_verified": True,
                }
            )

        demo_responders = [
            {
                "volunteer_id": f"vol_{hashlib.sha256(demo_vol_uid.encode('utf-8')).hexdigest()[:24]}",
                "linked_user_id": demo_vol_uid,
                "name": "Amina Hassan",
                "zone_id": "KE",
                "latitude": -1.2921,
                "longitude": 36.8219,
                "available": True,
                "responder_level": "trained_responder",
                "vehicle_type": "van",
                "capacity": 6,
                "skills": ["medical_support", "rescue_support", "mobility_assistance", "transportation", "general_support"],
            },
            {
                "volunteer_id": "vol_demo_eg_01",
                "linked_user_id": "user_demo_eg_01",
                "name": "Omar El-Sayed",
                "zone_id": "EG",
                "latitude": 30.0444,
                "longitude": 31.2357,
                "available": True,
                "responder_level": "trained_responder",
                "vehicle_type": "van",
                "capacity": 5,
                "skills": ["medical_support", "rescue_support", "transportation", "general_support"],
            },
            {
                "volunteer_id": "vol_demo_so_01",
                "linked_user_id": "user_demo_so_01",
                "name": "Farah Warsame",
                "zone_id": "SO",
                "latitude": 2.0469,
                "longitude": 45.3182,
                "available": True,
                "responder_level": "volunteer",
                "vehicle_type": "boat",
                "capacity": 8,
                "skills": ["rescue_support", "mobility_assistance", "general_support"],
            },
            {
                "volunteer_id": "vol_demo_ma_01",
                "linked_user_id": "user_demo_ma_01",
                "name": "Youssef Benali",
                "zone_id": "MA",
                "latitude": 31.6295,
                "longitude": -7.9811,
                "available": True,
                "responder_level": "volunteer",
                "vehicle_type": "car",
                "capacity": 4,
                "skills": ["medical_support", "transportation", "general_support"],
            },
        ]
        for resp in demo_responders:
            ensure_volunteer_profile(resp)

        # 4. Seed realistic community reports using exact CommunityReportRecord schema
        try:
            if db["community_reports"].count_documents({}) == 0:
                db["community_reports"].insert_many(
                    [
                        {
                            "report_id": "rep_demo_001",
                            "zone_id": "KE",
                            "location": "Mathare River Bridge, Nairobi",
                            "latitude": -1.2611,
                            "longitude": 36.8588,
                            "report_text": "Water rising rapidly near the lower bridge, road flooded and impassable.",
                            "reporter_id": None,
                            "analysis": {
                                "hazard_type": "flood",
                                "severity": "high",
                                "rising_water": True,
                                "blocked_road": True,
                                "building_damage": False,
                                "infrastructure_damage": False,
                                "people_trapped": False,
                                "transportation_needed": False,
                                "help_needed": True,
                                "mobility_assistance_needed": False,
                                "analysis_confidence": 0.93,
                                "extracted_evidence": [
                                    "Water rising rapidly near lower bridge",
                                    "Road flooded and impassable",
                                ],
                                "analysis_version": "1.0",
                            },
                            "analysis_source": "openai",
                            "verified": True,
                            "resolved": False,
                            "verified_at": now - timedelta(hours=2),
                            "resolved_at": None,
                            "created_at": now - timedelta(hours=3),
                        },
                        {
                            "report_id": "rep_demo_002",
                            "zone_id": "EG",
                            "location": "10th of Ramadan Industrial Zone B2",
                            "latitude": 30.2994,
                            "longitude": 31.7416,
                            "report_text": "Heavy drainage overflow near warehouse gate 3; transport access slowed.",
                            "reporter_id": None,
                            "analysis": {
                                "hazard_type": "flood",
                                "severity": "moderate",
                                "rising_water": True,
                                "blocked_road": True,
                                "building_damage": False,
                                "infrastructure_damage": False,
                                "people_trapped": False,
                                "transportation_needed": False,
                                "help_needed": False,
                                "mobility_assistance_needed": False,
                                "analysis_confidence": 0.86,
                                "extracted_evidence": [
                                    "Heavy drainage overflow near warehouse gate 3",
                                ],
                                "analysis_version": "1.0",
                            },
                            "analysis_source": "openai",
                            "verified": False,
                            "resolved": False,
                            "verified_at": None,
                            "resolved_at": None,
                            "created_at": now - timedelta(hours=1),
                        },
                    ]
                )
        except Exception:
            logger.exception("Demo community_reports seeding failed")

        # 5. Seed realistic assistance requests using exact AssistanceRequestRecord schema
        try:
            if db["assistance_requests"].count_documents({}) == 0:
                db["assistance_requests"].insert_many(
                    [
                        {
                            "request_id": "req_demo_001",
                            "zone_id": "KE",
                            "location": "Kibera Sector 4, Nairobi",
                            "latitude": -1.3127,
                            "longitude": 36.7885,
                            "hazard": "flood",
                            "request_type": "mobility_assistance",
                            "priority": "critical",
                            "status": "pending",
                            "source": "manual",
                            "description": "Elderly resident using wheelchair needs safe transport to higher ground.",
                            "accessibility_needs": ["mobility"],
                            "support_needs": ["diabetes"],
                            "people_count": 2,
                            "requester_phone": "+254712000101",
                            "assigned_volunteer_id": None,
                            "created_at": (now - timedelta(hours=2)).isoformat(),
                            "updated_at": (now - timedelta(hours=2)).isoformat(),
                        },
                        {
                            "request_id": "req_demo_002",
                            "zone_id": "EG",
                            "location": "New Cairo District 5",
                            "latitude": 30.0074,
                            "longitude": 31.4913,
                            "hazard": "flood",
                            "request_type": "evacuation",
                            "priority": "high",
                            "status": "resolved",
                            "source": "manual",
                            "description": "Family evacuated safely after local storm surge.",
                            "accessibility_needs": [],
                            "support_needs": ["child_present"],
                            "people_count": 4,
                            "requester_phone": "+201000000202",
                            "assigned_volunteer_id": "vol_demo_eg_01",
                            "created_at": (now - timedelta(days=1)).isoformat(),
                            "updated_at": (now - timedelta(hours=18)).isoformat(),
                        },
                    ]
                )
        except Exception:
            logger.exception("Demo assistance_requests seeding failed")

        # 6. Seed LoRa Security Shield demo nodes & security audit feed
        try:
            from app.schemas.lora import LoRaDeviceRegisterRequest
            from app.services import lora_security

            if not lora_security.list_devices():
                lora_security.register_device(
                    LoRaDeviceRegisterRequest(
                        device_id="MONJED-NODE-KE01",
                        zone_id="KE",
                        name="Nairobi River Flood & Seismic Node",
                        latitude=-1.2921,
                        longitude=36.8219,
                    )
                )
                lora_security.register_device(
                    LoRaDeviceRegisterRequest(
                        device_id="MONJED-NODE-EG01",
                        zone_id="EG",
                        name="New Cairo Industrial Factory Node",
                        latitude=30.0444,
                        longitude=31.2357,
                    )
                )
                lora_security.register_device(
                    LoRaDeviceRegisterRequest(
                        device_id="MONJED-NODE-SO02",
                        zone_id="SO",
                        name="Mogadishu Coastal Sensor Node",
                        latitude=2.0469,
                        longitude=45.3182,
                    )
                )
                lora_security.update_device_status(
                    "MONJED-NODE-SO02",
                    "quarantined",
                    reason="Isolated automatically after anomalous spoofed packet burst",
                )
        except Exception:
            logger.exception("Demo LoRa Security Shield seeding failed")

        logger.info("Seeded deterministic MONJED demo dataset cleanly.")
    except Exception:
        logger.exception("Demo data seeding encountered a non-fatal error")
