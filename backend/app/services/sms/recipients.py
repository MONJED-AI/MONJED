"""Resolve SMS recipients for alert delivery.

Priority:
1. Eligible MongoDB users in the requested zone.
2. Configured Africa's Talking sandbox phones.
"""

from app.services.sms.config import (
    AFRICAS_TALKING_SANDBOX_PHONES,
    AFRICAS_TALKING_USERNAME,
)

try:
    from database.users_repository import get_alert_recipients_by_zone
except ImportError:
    get_alert_recipients_by_zone = None


def _sandbox_fallback_recipients() -> list[dict]:
    if AFRICAS_TALKING_USERNAME.lower() != "sandbox":
        return []

    phones = [
        phone.strip()
        for phone in AFRICAS_TALKING_SANDBOX_PHONES.split(",")
        if phone.strip()
    ]

    return [
        {
            "user_id": None,
            "phone": phone,
            "preferred_language": "en",
            "accessibility_needs": [],
        }
        for phone in phones
    ]


def get_sms_recipients_for_zone(zone_id: str) -> list[dict]:
    normalized_zone = str(zone_id or "").strip()
    if not normalized_zone:
        return []

    recipients: list[dict] = []
    if get_alert_recipients_by_zone is not None:
        try:
            recipients = get_alert_recipients_by_zone(normalized_zone) or []
        except Exception as exc:
            print(
                "MONJED recipient selection warning: "
                f"{type(exc).__name__}: {exc}"
            )

    if recipients:
        return recipients

    fallback = _sandbox_fallback_recipients()
    if fallback:
        print(
            "MONJED SMS: using sandbox fallback recipients "
            f"for zone {normalized_zone}."
        )
    else:
        print(
            "MONJED SMS: no eligible recipient and no sandbox fallback "
            f"phone is configured for zone {normalized_zone}."
        )

    return fallback
