from app.services.alert_normalizer import normalize_alert


def _backend_payload():
    return {
        "zone_id": "ZONE-1",
        "country": "Egypt",
        "language": "en",
        "hazards": [
            {
                "hazard": "flood",
                "risk_level": "high",
                "risk_score": 82.0,
                "confidence": 0.91,
                "reasons": [
                    "Heavy rainfall and rising water."
                ],
            }
        ],
        "community_evidence": {
            "matching_reports": 2,
        },
        "situation_intelligence": {
            "zone_id": "ZONE-1",
            "signals": [
                "rising_water",
                "blocked_road",
            ],
            "risk_context": {
                "risk_score": 82.0,
                "risk_level": "high",
                "confidence": 0.91,
            },
        },
        "decision": {
            "decision_status": "human_review_required",
            "notification_required": True,
            "current_action": (
                "Evacuate to a safe location."
            ),
            "backup_action": (
                "Move to higher ground."
            ),
            "accessibility_instructions": [
                "Use an accessible safe route."
            ],
        },
    }


def _ai_alert():
    return {
        "title": "Flood Warning",
        "country": "Malicious AI Country",
        "hazards": [
            {
                "type": "flood",
                "risk_level": "low",
                "risk_score": 5.0,
                "confidence": 0.01,
                "message": (
                    "Move to a safe location immediately."
                ),
            }
        ],
        "alert_message": (
            "Flooding is affecting the area. "
            "Please follow the official safety instructions."
        ),
        "community_evidence_summary": (
            "Community reports indicate rising water."
        ),
    }


def test_backend_risk_is_authoritative():
    result = normalize_alert(
        ai_alert=_ai_alert(),
        backend_payload=_backend_payload(),
    )

    hazard = result["hazards"][0]

    assert hazard["type"] == "flood"
    assert hazard["risk_level"] == "high"
    assert hazard["risk_score"] == 82.0
    assert hazard["confidence"] == 0.91


def test_ai_cannot_override_risk_metadata():
    backend = _backend_payload()

    ai = _ai_alert()

    ai["hazards"][0]["risk_level"] = "critical"
    ai["hazards"][0]["risk_score"] = 100.0
    ai["hazards"][0]["confidence"] = 1.0

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    hazard = result["hazards"][0]

    assert hazard["risk_level"] == "high"
    assert hazard["risk_score"] == 82.0
    assert hazard["confidence"] == 0.91


def test_backend_hazard_type_is_authoritative():
    backend = _backend_payload()

    ai = _ai_alert()

    ai["hazards"][0]["type"] = "earthquake"

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result["hazards"][0]["type"] == "flood"


def test_backend_country_is_authoritative():
    result = normalize_alert(
        ai_alert=_ai_alert(),
        backend_payload=_backend_payload(),
    )

    assert result["country"] == "Egypt"


def test_notification_gate_is_backend_owned():
    backend = _backend_payload()

    ai = _ai_alert()

    ai["notification_required"] = False

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result["notification_required"] is True
    assert (
        result["final_decision"][
            "notification_required"
        ]
        is True
    )


def test_backend_decision_actions_are_preserved():
    result = normalize_alert(
        ai_alert=_ai_alert(),
        backend_payload=_backend_payload(),
    )

    decision = result["final_decision"]

    assert (
        decision["decision_status"]
        == "human_review_required"
    )

    assert (
        decision["current_action"]
        == "Evacuate to a safe location."
    )

    assert (
        decision["backup_action"]
        == "Move to higher ground."
    )

    assert decision[
        "accessibility_instructions"
    ] == [
        "Use an accessible safe route."
    ]


def test_ai_communication_is_preserved():
    result = normalize_alert(
        ai_alert=_ai_alert(),
        backend_payload=_backend_payload(),
    )

    assert result["title"] == "Flood Warning"

    assert result["alert_message"] == (
        "Flooding is affecting the area. "
        "Please follow the official safety instructions."
    )

    assert result[
        "community_evidence_summary"
    ] == (
        "Community reports indicate rising water."
    )


def test_situation_intelligence_is_preserved():
    backend = _backend_payload()

    result = normalize_alert(
        ai_alert=_ai_alert(),
        backend_payload=backend,
    )

    assert result["situation_intelligence"] == (
        backend["situation_intelligence"]
    )


def test_ai_cannot_create_scientific_hazard_when_backend_has_no_hazards():
    backend = _backend_payload()

    backend["hazards"] = []

    ai = _ai_alert()

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result["hazards"] == []


def test_ai_country_is_not_used_as_backend_fallback():
    backend = _backend_payload()

    backend.pop("country")

    ai = _ai_alert()

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result["country"] == "UNKNOWN"


def test_ai_risk_values_are_not_used_in_defensive_path():
    backend = _backend_payload()

    backend["hazards"] = []

    ai = _ai_alert()

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result["hazards"] == []


def test_accessibility_needs_remain_backend_owned():
    backend = _backend_payload()

    backend["accessibility_needs"] = [
        "mobility",
        "visual",
    ]

    ai = _ai_alert()

    ai["accessibility_needs"] = [
        "hearing"
    ]

    result = normalize_alert(
        ai_alert=ai,
        backend_payload=backend,
    )

    assert result[
        "accessibility_needs"
    ] == [
        "mobility",
        "visual",
    ]