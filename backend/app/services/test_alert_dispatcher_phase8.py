from copy import deepcopy

import pytest

from app.services import alert_dispatcher


def _alert(notification_required=True):
    return {
        "title": "Flood Warning",
        "zone_id": "ZONE-1",
        "country": "Egypt",
        "language": "en",
        "hazards": [
            {
                "type": "flood",
                "risk_level": "high",
                "risk_score": 82.0,
                "confidence": 0.91,
                "message": (
                    "Flooding is affecting the area."
                ),
            }
        ],
        "community_evidence_summary": (
            "Community reports indicate rising water."
        ),
        "final_decision": {
            "decision_status": "human_review_required",
            "notification_required": notification_required,
            "current_action": (
                "Evacuate to a safe location."
            ),
            "backup_action": (
                "Move to higher ground."
            ),
        },
        "notification_required": notification_required,
        "accessibility_needs": [],
        "alert_message": (
            "Flooding is affecting the area. "
            "Please follow official safety instructions."
        ),
        "situation_intelligence": {
            "zone_id": "ZONE-1",
            "signals": ["rising_water"],
        },
    }


def test_dispatch_rejects_non_dictionary_alert():
    with pytest.raises(TypeError):
        alert_dispatcher.dispatch_alert(
            alert="invalid"
        )


def test_dispatch_rejects_empty_alert():
    with pytest.raises(ValueError):
        alert_dispatcher.dispatch_alert(
            alert={}
        )


def test_notification_gate_defaults_to_false():
    alert = _alert()

    alert.pop("notification_required")

    assert (
        alert_dispatcher._notification_allowed(
            alert
        )
        is False
    )


def test_dashboard_is_prepared_regardless_of_notification_gate(
    monkeypatch,
):
    alert = _alert(
        notification_required=False
    )

    expected = {
        "dashboard": True
    }

    monkeypatch.setattr(
        alert_dispatcher,
        "format_dashboard_alert",
        lambda value: expected,
    )

    result = (
        alert_dispatcher.prepare_dashboard_alert(
            alert
        )
    )

    assert result == expected


def test_notification_false_means_dashboard_only(
    monkeypatch,
):
    alert = _alert(
        notification_required=False
    )

    sms_calls = []
    voice_calls = []

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_dashboard_alert",
        lambda value: {
            "dashboard": True
        },
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "send_sms_alert",
        lambda *args, **kwargs: (
            sms_calls.append(
                (args, kwargs)
            )
            or []
        ),
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "send_voice_alert",
        lambda *args, **kwargs: (
            voice_calls.append(
                (args, kwargs)
            )
            or {
                "success": True
            }
        ),
    )

    result = alert_dispatcher.dispatch_alert(
        alert,
        sms_recipients=[
            "+201000000000"
        ],
    )

    assert result["notification_required"] is False
    assert result["dashboard"] == {
        "dashboard": True
    }
    assert result["sms"] == []
    assert result["voice"]["success"] is False

    assert sms_calls == []
    assert voice_calls == []


def test_notification_true_allows_sms_and_voice(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    sms_calls = []
    voice_calls = []

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_dashboard_alert",
        lambda value: {
            "dashboard": True
        },
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "send_alert_sms",
        lambda phone, localized_alert: (
            sms_calls.append(
                (
                    phone,
                    deepcopy(
                        localized_alert
                    ),
                )
            )
            or {
                "success": True
            }
        ),
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "send_voice_alert",
        lambda value: (
            voice_calls.append(
                deepcopy(value)
            )
            or {
                "success": True
            }
        ),
    )

    result = alert_dispatcher.dispatch_alert(
        alert,
        sms_recipients=[
            "+201000000000"
        ],
    )

    assert result["notification_required"] is True

    assert len(result["sms"]) == 1
    assert result["sms"][0]["result"] == {
        "success": True
    }

    assert result["voice"] == {
        "success": True
    }

    assert len(sms_calls) == 1
    assert len(voice_calls) == 1


def test_sms_recipient_can_be_plain_phone_string():
    result = (
        alert_dispatcher._normalize_sms_recipient(
            "+201000000000"
        )
    )

    assert result == {
        "user_id": None,
        "phone": "+201000000000",
        "preferred_language": "en",
        "accessibility_needs": [],
    }


def test_sms_recipient_normalizes_language_and_accessibility():
    result = (
        alert_dispatcher._normalize_sms_recipient(
            {
                "user_id": "USER-1",
                "phone": "+201000000000",
                "preferred_language": "ar",
                "accessibility_needs": [
                    "mobility",
                    "hearing",
                ],
            }
        )
    )

    assert result == {
        "user_id": "USER-1",
        "phone": "+201000000000",
        "preferred_language": "ar",
        "accessibility_needs": [
            "mobility",
            "hearing",
        ],
    }


def test_unsupported_language_falls_back_to_english():
    result = (
        alert_dispatcher._normalize_sms_recipient(
            {
                "phone": "+201000000000",
                "preferred_language": "de",
            }
        )
    )

    assert (
        result["preferred_language"]
        == "en"
    )


def test_sms_is_localized_per_recipient_without_mutating_original(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    original = deepcopy(alert)
    calls = []

    def fake_sms(phone, localized_alert):
        calls.append(
            (
                phone,
                deepcopy(
                    localized_alert
                ),
            )
        )

        return {
            "success": True
        }

    monkeypatch.setattr(
        alert_dispatcher,
        "send_alert_sms",
        fake_sms,
    )

    recipients = [
        {
            "user_id": "USER-AR",
            "phone": "+201000000001",
            "preferred_language": "ar",
            "accessibility_needs": [
                "hearing"
            ],
        },
        {
            "user_id": "USER-FR",
            "phone": "+201000000002",
            "preferred_language": "fr",
            "accessibility_needs": [
                "visual"
            ],
        },
    ]

    result = alert_dispatcher.send_sms_alert(
        alert,
        recipients,
    )

    assert len(result) == 2
    assert len(calls) == 2

    assert calls[0][1]["language"] == "ar"
    assert calls[0][1][
        "accessibility_needs"
    ] == ["hearing"]

    assert calls[1][1]["language"] == "fr"
    assert calls[1][1][
        "accessibility_needs"
    ] == ["visual"]

    assert alert == original


def test_sms_failure_for_one_recipient_does_not_stop_others(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    calls = []

    def fake_sms(phone, localized_alert):
        calls.append(phone)

        if phone == "+201000000001":
            raise RuntimeError(
                "SMS provider failed"
            )

        return {
            "success": True
        }

    monkeypatch.setattr(
        alert_dispatcher,
        "send_alert_sms",
        fake_sms,
    )

    recipients = [
        "+201000000001",
        "+201000000002",
    ]

    result = alert_dispatcher.send_sms_alert(
        alert,
        recipients,
    )

    assert len(result) == 2
    assert calls == [
        "+201000000001",
        "+201000000002",
    ]

    assert result[0]["result"]["success"] is False
    assert (
        "SMS provider failed"
        in result[0]["result"]["error"]
    )

    assert result[1]["result"] == {
        "success": True
    }


def test_voice_failure_is_captured_without_crashing_dispatch(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_dashboard_alert",
        lambda value: {
            "dashboard": True
        },
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_voice_alert",
        lambda value: (
            (_ for _ in ()).throw(
                RuntimeError(
                    "Voice provider failed"
                )
            )
        ),
    )

    result = alert_dispatcher.dispatch_alert(
        alert
    )

    assert result[
        "notification_required"
    ] is True

    assert result[
        "voice"
    ]["success"] is False

    assert (
        "Voice provider failed"
        in result["voice"]["error"]
    )


def test_empty_sms_recipient_list_does_not_send_sms(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    sms_calls = []

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_dashboard_alert",
        lambda value: {
            "dashboard": True
        },
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "send_alert_sms",
        lambda *args, **kwargs: (
            sms_calls.append(
                (args, kwargs)
            )
            or {
                "success": True
            }
        ),
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_voice_alert",
        lambda value: {
            "success": True
        },
    )

    result = alert_dispatcher.dispatch_alert(
        alert,
        sms_recipients=[],
    )

    assert result["sms"] == []
    assert sms_calls == []
    assert result["voice"] == {
        "success": True
    }


def test_notification_gate_does_not_modify_alert():
    alert = _alert(
        notification_required=True
    )

    original = deepcopy(alert)

    allowed = (
        alert_dispatcher._notification_allowed(
            alert
        )
    )

    assert allowed is True
    assert alert == original


def test_normalized_alert_data_is_passed_to_voice_unchanged(
    monkeypatch,
):
    alert = _alert(
        notification_required=True
    )

    captured = {}

    def fake_voice(value):
        captured["alert"] = deepcopy(value)

        return {
            "success": True
        }

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_dashboard_alert",
        lambda value: {
            "dashboard": True
        },
    )

    monkeypatch.setattr(
        alert_dispatcher,
        "prepare_voice_alert",
        fake_voice,
    )

    result = alert_dispatcher.dispatch_alert(
        alert
    )

    assert result["voice"] == {
        "success": True
    }

    assert captured["alert"] == alert