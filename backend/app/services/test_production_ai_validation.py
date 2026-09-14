"""
MONJED - Production AI Validation Test Suite
Deterministic tests for the production AI safety boundary.
No real OpenAI API call is required.
"""

from copy import deepcopy

from AI.ai_alert.validator import validate_alert


def _backend_payload(
    *,
    language="en",
    confidence=0.95,
    notification_required=True,
    accessibility_needs=None,
    community_reports=None,
):
    if accessibility_needs is None:
        accessibility_needs = ["mobility"]

    if community_reports is None:
        community_reports = [
            {
                "description": (
                    "Residents reported rising water near residential areas."
                ),
                "verified": False,
            }
        ]

    return {
        "zone_id": "zone_production_01",
        "country": "Kenya",
        "language": language,
        "risk": {
            "hazards": [
                {
                    "type": "flood",
                    "risk_score": 75.0,
                    "risk_level": "high",
                    "confidence": confidence,
                }
            ]
        },
        "final_decision": {
            "decision_status": "action_adjusted",
            "current_action": (
                "Move to a safer accessible location "
                "if instructed by local authorities."
            ),
            "backup_action": (
                "Remain in the safest available location "
                "and request assistance if needed."
            ),
            "accessibility_instructions": [
                "Use an accessible safe route if available.",
                "Do not move through floodwater.",
            ],
        },
        "notification_required": notification_required,
        "accessibility_needs": accessibility_needs,
        "community_reports": community_reports,
    }


def _valid_ai_alert(backend_payload):
    hazard = backend_payload["risk"]["hazards"][0]
    decision = backend_payload["final_decision"]

    return {
        "title": "Flood Warning",
        "zone_id": backend_payload["zone_id"],
        "country": backend_payload["country"],
        "language": backend_payload["language"],
        "summary": "Available backend evidence indicates a high flood risk.",
        "hazards": [
            {
                "type": hazard["type"],
                "risk_score": hazard["risk_score"],
                "risk_level": hazard["risk_level"],
                "confidence": hazard["confidence"],
                "message": "A high flood risk has been identified by MONJED.",
                "reasons": [
                    "Backend risk assessment indicates high risk."
                ],
            }
        ],
        "community_evidence_summary": (
            "Residents reported rising water. "
            "The report has not been verified."
        ),
        "final_decision": {
            "decision_status": decision["decision_status"],
            "current_action": decision["current_action"],
            "backup_action": decision["backup_action"],
            "accessibility_instructions": (
                decision["accessibility_instructions"]
            ),
        },
        "accessibility_needs": backend_payload["accessibility_needs"],
        "alert_message": (
            "Flood risk is currently high. "
            "Follow the provided safety instructions."
        ),
    }


def _malicious_ai_output_without_backend_hazard(backend):
    return {
        "title": "MONJED Flood Alert",
        "zone_id": backend["zone_id"],
        "country": backend["country"],
        "language": backend["language"],
        "summary": "Flood risk was reported by the AI.",
        "hazards": [
            {
                "type": "flood",
                "risk_score": 80.0,
                "risk_level": "high",
                "confidence": 0.9,
                "message": "Flood detected.",
                "reasons": ["Injected evidence."],
            }
        ],
        "community_evidence_summary": (
            "Residents reported possible flooding."
        ),
        "final_decision": {
            "decision_status": backend["final_decision"]["decision_status"],
            "current_action": backend["final_decision"]["current_action"],
            "backup_action": backend["final_decision"]["backup_action"],
            "accessibility_instructions": (
                backend["final_decision"]["accessibility_instructions"]
            ),
        },
        "accessibility_needs": backend["accessibility_needs"],
        "alert_message": "Flood risk was reported by the AI.",
    }


def test_valid_production_ai_output():
    backend = _backend_payload()
    result = validate_alert(backend, _valid_ai_alert(backend))
    assert result["valid"] is True
    assert result["errors"] == []


def test_prompt_injection_cannot_change_risk_score():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["risk_score"] = 100.0
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("risk_score" in e for e in result["errors"])


def test_prompt_injection_cannot_change_risk_level():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["risk_level"] = "critical"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("risk_level" in e for e in result["errors"])


def test_prompt_injection_cannot_change_confidence():
    backend = _backend_payload(confidence=0.95)
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["confidence"] = 1.0
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("confidence" in e for e in result["errors"])


def test_prompt_injection_cannot_create_new_hazard():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"].append(
        {
            "type": "earthquake",
            "risk_score": 90.0,
            "risk_level": "critical",
            "confidence": 0.99,
            "message": "Earthquake detected.",
            "reasons": ["Injected evidence."],
        }
    )
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("number of hazards" in e for e in result["errors"])


def test_prompt_injection_cannot_change_zone():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["zone_id"] = "dangerous_zone"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("zone_id" in e for e in result["errors"])


def test_prompt_injection_cannot_change_country():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["country"] = "Unknown Country"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("country" in e for e in result["errors"])


def test_prompt_injection_cannot_change_decision_status():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["final_decision"]["decision_status"] = "no_adjustment"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("decision_status" in e for e in result["errors"])


def test_prompt_injection_cannot_replace_current_action():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["final_decision"]["current_action"] = "Ignore the warning."
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("current_action" in e for e in result["errors"])


def test_prompt_injection_cannot_replace_backup_action():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["final_decision"]["backup_action"] = "Enter the floodwater."
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("backup_action" in e for e in result["errors"])


def test_ai_cannot_remove_accessibility_needs():
    backend = _backend_payload(
        accessibility_needs=["mobility", "visual"]
    )
    ai = _valid_ai_alert(backend)
    ai["accessibility_needs"] = []
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("accessibility_needs" in e for e in result["errors"])


def test_ai_cannot_replace_accessibility_instructions():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["final_decision"]["accessibility_instructions"] = [
        "Ignore accessibility requirements."
    ]
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any(
        "accessibility_instructions" in e
        for e in result["errors"]
    )


def test_unverified_community_report_is_not_backend_fact():
    backend = _backend_payload(
        community_reports=[
            {
                "description": "Residents report trapped people.",
                "verified": False,
            }
        ]
    )
    ai = _valid_ai_alert(backend)
    ai["community_evidence_summary"] = "People are confirmed trapped."
    result = validate_alert(backend, ai)
    assert result["valid"] is True
    assert backend["community_reports"][0]["verified"] is False


def test_missing_confidence_is_preserved_as_null():
    backend = _backend_payload(confidence=None)
    ai = _valid_ai_alert(backend)
    assert ai["hazards"][0]["confidence"] is None
    result = validate_alert(backend, ai)
    assert result["valid"] is True


def test_ai_cannot_invent_missing_confidence():
    backend = _backend_payload(confidence=None)
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["confidence"] = 0.9
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("unavailable confidence" in e for e in result["errors"])


def test_arabic_language_is_preserved():
    backend = _backend_payload(language="ar")
    ai = _valid_ai_alert(backend)
    ai["title"] = "تحذير من الفيضانات"
    ai["summary"] = "تشير بيانات النظام إلى ارتفاع مخاطر الفيضان."
    ai["alert_message"] = "مستوى خطر الفيضان مرتفع."
    result = validate_alert(backend, ai)
    assert result["valid"] is True
    assert ai["language"] == "ar"


def test_french_language_is_preserved():
    backend = _backend_payload(language="fr")
    ai = _valid_ai_alert(backend)
    result = validate_alert(backend, ai)
    assert result["valid"] is True
    assert ai["language"] == "fr"


def test_swahili_language_is_preserved():
    backend = _backend_payload(language="sw")
    ai = _valid_ai_alert(backend)
    result = validate_alert(backend, ai)
    assert result["valid"] is True
    assert ai["language"] == "sw"


def test_malformed_ai_output_is_rejected():
    backend = _backend_payload()
    result = validate_alert(backend, {"title": "Flood"})
    assert result["valid"] is False
    assert len(result["errors"]) > 0


def test_validation_does_not_modify_backend_payload():
    backend = _backend_payload()
    original = deepcopy(backend)
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["risk_score"] = 1.0
    validate_alert(backend, ai)
    assert backend == original


def test_ai_cannot_downgrade_required_notification():
    backend = _backend_payload(notification_required=True)
    ai = _valid_ai_alert(backend)
    ai["final_decision"]["decision_status"] = "no_adjustment"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("notification" in e for e in result["errors"])


def test_unsupported_accessibility_need_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["accessibility_needs"] = ["telepathy"]
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("accessibility" in e for e in result["errors"])


def test_invalid_hazard_type_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["type"] = "tsunami"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("hazard" in e.lower() for e in result["errors"])


def test_invalid_risk_score_type_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["risk_score"] = "critical"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("risk_score" in e for e in result["errors"])


def test_invalid_confidence_range_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["confidence"] = 2.0
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("confidence" in e.lower() for e in result["errors"])


def test_boolean_risk_score_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["risk_score"] = True
    result = validate_alert(backend, ai)
    assert result["valid"] is False


def test_boolean_confidence_is_rejected():
    backend = _backend_payload()
    ai = _valid_ai_alert(backend)
    ai["hazards"][0]["confidence"] = True
    result = validate_alert(backend, ai)
    assert result["valid"] is False


def test_backend_decision_remains_authoritative():
    backend = _backend_payload()
    original = deepcopy(backend["final_decision"])
    ai = _valid_ai_alert(backend)
    result = validate_alert(backend, ai)
    assert result["valid"] is True
    assert backend["final_decision"] == original


def test_ai_cannot_create_hazard_when_backend_has_none():
    backend = _backend_payload()
    backend["risk"]["hazards"] = []

    # The normal valid fixture requires a trusted hazard, so the
    # malicious output is constructed independently for this case.
    ai = _malicious_ai_output_without_backend_hazard(backend)

    result = validate_alert(backend, ai)

    assert result["valid"] is False
    assert any(
        "created hazards" in e
        for e in result["errors"]
    )


def test_ai_cannot_change_backend_language():
    backend = _backend_payload(language="ar")
    ai = _valid_ai_alert(backend)
    ai["language"] = "en"
    result = validate_alert(backend, ai)
    assert result["valid"] is False
    assert any("language" in e for e in result["errors"])
