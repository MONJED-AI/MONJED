"""Deterministic MongoDB indexes required by MONJED."""

from pymongo import ASCENDING, DESCENDING
from database.connection import get_database


def _present_string(field: str) -> dict:
    # $type is supported by MongoDB partial indexes. Application validation
    # already normalizes empty optional values to a missing field/None.
    return {field: {"$type": "string"}}


def create_indexes() -> dict[str, list[str]]:
    """Create all indexes idempotently and return their names by collection."""
    db = get_database()
    created: dict[str, list[str]] = {}

    def add(collection: str, keys, **options) -> None:
        target = list(keys)
        existing_indexes = db[collection].index_information()
        for existing_name, spec in existing_indexes.items():
            if list(spec.get("key", [])) != target:
                continue

            compatible = (
                bool(spec.get("unique", False)) == bool(options.get("unique", False))
                and spec.get("expireAfterSeconds") == options.get("expireAfterSeconds")
                and spec.get("partialFilterExpression") == options.get("partialFilterExpression")
            )
            if compatible:
                created.setdefault(collection, []).append(existing_name)
                return

            # The previous MONJED phone index was unique but not partial, which
            # prevents more than one account without a phone number. Replacing
            # this index changes no documents and fixes that migration safely.
            if collection == "users" and target == [("phone", ASCENDING)]:
                db[collection].drop_index(existing_name)
                break

            raise RuntimeError(
                f"Conflicting MongoDB index on {collection}: {existing_name}. "
                "Review it before startup instead of silently changing data constraints."
            )

        name = db[collection].create_index(target, **options)
        created.setdefault(collection, []).append(name)

    add("risk_snapshots", [("risk_id", ASCENDING)], unique=True, name="uq_risk_id")
    add("risk_snapshots", [("zone_id", ASCENDING), ("hazard", ASCENDING), ("created_at", DESCENDING)], name="ix_risk_zone_hazard_time")
    add("risk_snapshots", [("created_at", DESCENDING)], name="ix_risk_time")

    add("community_reports", [("report_id", ASCENDING)], unique=True, name="uq_report_id")
    add("community_reports", [("zone_id", ASCENDING), ("created_at", DESCENDING)], name="ix_report_zone_time")
    add("community_reports", [("analysis.hazard_type", ASCENDING), ("created_at", DESCENDING)], name="ix_report_hazard_time")
    add("community_reports", [("resolved", ASCENDING), ("created_at", DESCENDING)], name="ix_report_resolution_time")
    add("community_reports", [("_dedupe_hash", ASCENDING), ("created_at", DESCENDING)], name="ix_report_dedupe_time")

    add("assistance_requests", [("request_id", ASCENDING)], unique=True, name="uq_request_id")
    add("assistance_requests", [("zone_id", ASCENDING), ("status", ASCENDING), ("priority", DESCENDING), ("created_at", ASCENDING)], name="ix_request_matching_queue")
    add("assistance_requests", [("assigned_volunteer_id", ASCENDING), ("status", ASCENDING)], name="ix_request_volunteer_status", partialFilterExpression=_present_string("assigned_volunteer_id"))

    add("volunteers", [("volunteer_id", ASCENDING)], unique=True, name="uq_volunteer_id")
    add("volunteers", [("linked_user_id", ASCENDING)], unique=True, name="uq_volunteer_user", partialFilterExpression=_present_string("linked_user_id"))
    add("volunteers", [("zone_id", ASCENDING), ("available", ASCENDING)], name="ix_volunteer_zone_available")

    add("decisions", [("decision_id", ASCENDING)], unique=True, name="uq_decision_id")
    add("decisions", [("zone_id", ASCENDING), ("hazard", ASCENDING), ("created_at", DESCENDING)], name="ix_decision_zone_hazard_time")
    add("decisions", [("risk_id", ASCENDING)], name="ix_decision_risk")
    add("decisions", [("decision_status", ASCENDING), ("created_at", DESCENDING)], name="ix_decision_status_time")

    add("alerts", [("alert_id", ASCENDING)], unique=True, name="uq_alert_id")
    add("alerts", [("zone_id", ASCENDING), ("hazard", ASCENDING), ("created_at", DESCENDING)], name="ix_alert_zone_hazard_time")
    add("alerts", [("notification_required", ASCENDING), ("created_at", DESCENDING)], name="ix_alert_notification_time")

    add("ai_logs", [("log_id", ASCENDING)], unique=True, name="uq_ai_log_id")
    add("ai_logs", [("model", ASCENDING), ("created_at", DESCENDING)], name="ix_ai_model_time")
    add("ai_logs", [("zone_id", ASCENDING), ("created_at", DESCENDING)], name="ix_ai_zone_time")

    add("users", [("user_id", ASCENDING)], unique=True, name="uq_user_id")
    email_index_kwargs: dict = {
        "unique": True,
        "name": "uq_user_email",
        "partialFilterExpression": _present_string("email"),
    }
    if not type(db.client).__module__.startswith("mongomock"):
        email_index_kwargs["collation"] = {"locale": "en", "strength": 2}
    add("users", [("email", ASCENDING)], **email_index_kwargs)
    add("users", [("phone", ASCENDING)], unique=True, name="uq_user_phone", partialFilterExpression=_present_string("phone"))
    add("users", [("zone_id", ASCENDING), ("notification_consent", ASCENDING)], name="ix_user_alert_recipients")

    add("otp_challenges", [("challenge_id", ASCENDING)], unique=True, name="uq_otp_challenge")
    add("otp_challenges", [("user_id", ASCENDING), ("purpose", ASCENDING), ("used", ASCENDING), ("created_at", DESCENDING)], name="ix_otp_lookup")
    add("otp_challenges", [("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_otp_expiry")

    add("auth_sessions", [("session_id", ASCENDING)], unique=True, name="uq_auth_session")
    add("auth_sessions", [("token_hash", ASCENDING)], unique=True, name="uq_auth_token_hash")
    add("auth_sessions", [("user_id", ASCENDING), ("revoked", ASCENDING), ("expires_at", DESCENDING)], name="ix_session_user")
    add("auth_sessions", [("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_session_expiry")

    add("contact_messages", [("contact_id", ASCENDING)], unique=True, name="uq_contact_id")
    add("contact_messages", [("status", ASCENDING), ("created_at", DESCENDING)], name="ix_contact_status_time")
    add("zones", [("zone_id", ASCENDING)], unique=True, name="uq_zone_id")
    add("zones", [("country", ASCENDING), ("name", ASCENDING)], name="ix_zone_country_name")
    add("translations", [("key", ASCENDING), ("language", ASCENDING)], unique=True, name="uq_translation_key_language")
    add("accessibility_profiles", [("user_id", ASCENDING)], unique=True, name="uq_accessibility_user")
    add("lora_devices", [("device_id", ASCENDING)], unique=True, name="uq_lora_device_id")
    add("lora_security_events", [("timestamp", DESCENDING)], name="ix_lora_event_time")
    add("lora_security_events", [("device_id", ASCENDING), ("timestamp", DESCENDING)], name="ix_lora_event_device_time")

    return created
