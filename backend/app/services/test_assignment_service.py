from types import SimpleNamespace

import app.services.assignment_service as assignment_service


# ============================================================
# TEST HELPERS
# ============================================================

def make_request(
    *,
    status="pending",
    request_type="transportation",
    requires_trained_responder=False,
    zone_id="ZONE-1",
):
    return SimpleNamespace(
        request_id="request-1",
        zone_id=zone_id,
        status=status,
        request_type=request_type,
        requires_trained_responder=requires_trained_responder,
    )


def make_volunteer(
    volunteer_id,
    *,
    available=True,
    responder_level="volunteer",
):
    return SimpleNamespace(
        volunteer_id=volunteer_id,
        available=available,
        responder_level=responder_level,
    )


# ============================================================
# CANDIDATE DISCOVERY
# ============================================================

def test_get_assignment_candidates_uses_matching_engine(
    monkeypatch,
):
    request = make_request()

    volunteer_1 = make_volunteer(
        "volunteer-1"
    )

    volunteer_2 = make_volunteer(
        "volunteer-2"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_available_volunteers",
        lambda zone_id: [
            volunteer_1,
            volunteer_2,
        ],
    )

    captured = {}

    def fake_rank_volunteers(
        *,
        request,
        volunteers,
    ):
        captured["request"] = request
        captured["volunteers"] = volunteers

        return [
            volunteer_2,
            volunteer_1,
        ]

    monkeypatch.setattr(
        assignment_service,
        "rank_volunteers",
        fake_rank_volunteers,
    )

    candidates = (
        assignment_service
        .get_assignment_candidates(
            request
        )
    )

    assert candidates == [
        volunteer_2,
        volunteer_1,
    ]

    assert captured["request"] is request
    assert captured["volunteers"] == [
        volunteer_1,
        volunteer_2,
    ]


# ============================================================
# NOT PENDING
# ============================================================

def test_get_assignment_candidates_rejects_non_pending_request(
    monkeypatch,
):
    request = make_request(
        status="assigned"
    )

    called = {
        "value": False
    }

    def fake_get_available(zone_id):
        called["value"] = True
        return []

    monkeypatch.setattr(
        assignment_service,
        "get_available_volunteers",
        fake_get_available,
    )

    result = (
        assignment_service
        .get_assignment_candidates(
            request
        )
    )

    assert result == []
    assert called["value"] is False


# ============================================================
# NO MATCH
# ============================================================

def test_assign_best_volunteer_returns_none_when_no_candidates(
    monkeypatch,
):
    request = make_request()

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [],
    )

    result = (
        assignment_service
        .assign_best_volunteer(
            request
        )
    )

    assert result is None


# ============================================================
# SUCCESSFUL ASSIGNMENT
# ============================================================

def test_assign_best_volunteer_claims_and_assigns(
    monkeypatch,
):
    request = make_request()

    volunteer = make_volunteer(
        "volunteer-1"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            volunteer
        ],
    )

    claimed_ids = []
    assigned_ids = []

    monkeypatch.setattr(
        assignment_service,
        "claim_volunteer",
        lambda volunteer_id: (
            claimed_ids.append(volunteer_id)
            or volunteer
        ),
    )

    assigned_request = SimpleNamespace(
        request_id="request-1",
        status="assigned",
        assigned_volunteer_id="volunteer-1",
    )

    monkeypatch.setattr(
        assignment_service,
        "assign_request",
        lambda request_id, volunteer_id: (
            assigned_ids.append(
                (
                    request_id,
                    volunteer_id,
                )
            )
            or assigned_request
        ),
    )

    release_called = {
        "value": False
    }

    monkeypatch.setattr(
        assignment_service,
        "release_claimed_volunteer",
        lambda volunteer_id: (
            release_called.__setitem__(
                "value",
                True,
            )
        ),
    )

    result = (
        assignment_service
        .assign_best_volunteer(
            request
        )
    )

    assert result is assigned_request
    assert claimed_ids == [
        "volunteer-1"
    ]
    assert assigned_ids == [
        (
            "request-1",
            "volunteer-1",
        )
    ]
    assert release_called["value"] is False


# ============================================================
# CLAIM FAILURE → NEXT CANDIDATE
# ============================================================

def test_assign_best_volunteer_skips_failed_claim(
    monkeypatch,
):
    request = make_request()

    first = make_volunteer(
        "volunteer-1"
    )

    second = make_volunteer(
        "volunteer-2"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            first,
            second,
        ],
    )

    claimed_ids = []

    def fake_claim(volunteer_id):
        claimed_ids.append(
            volunteer_id
        )

        if volunteer_id == "volunteer-1":
            return None

        return second

    monkeypatch.setattr(
        assignment_service,
        "claim_volunteer",
        fake_claim,
    )

    assigned_request = SimpleNamespace(
        request_id="request-1",
        status="assigned",
        assigned_volunteer_id="volunteer-2",
    )

    monkeypatch.setattr(
        assignment_service,
        "assign_request",
        lambda request_id, volunteer_id:
            assigned_request
    )

    result = (
        assignment_service
        .assign_best_volunteer(
            request
        )
    )

    assert result is assigned_request
    assert claimed_ids == [
        "volunteer-1",
        "volunteer-2",
    ]


# ============================================================
# ASSIGNMENT FAILURE → RELEASE CLAIM
# ============================================================

def test_assign_best_volunteer_releases_after_assignment_failure(
    monkeypatch,
):
    request = make_request()

    volunteer = make_volunteer(
        "volunteer-1"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            volunteer
        ],
    )

    monkeypatch.setattr(
        assignment_service,
        "claim_volunteer",
        lambda volunteer_id: volunteer,
    )

    monkeypatch.setattr(
        assignment_service,
        "assign_request",
        lambda request_id, volunteer_id: None,
    )

    released_ids = []

    monkeypatch.setattr(
        assignment_service,
        "release_claimed_volunteer",
        lambda volunteer_id: (
            released_ids.append(
                volunteer_id
            )
        ),
    )

    result = (
        assignment_service
        .assign_best_volunteer(
            request
        )
    )

    assert result is None
    assert released_ids == [
        "volunteer-1"
    ]


# ============================================================
# SPECIFIC VOLUNTEER
# ============================================================

def test_assign_specific_volunteer_requires_candidate_qualification(
    monkeypatch,
):
    request = make_request()

    qualified = make_volunteer(
        "qualified"
    )

    unqualified = make_volunteer(
        "unqualified"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            qualified
        ],
    )

    monkeypatch.setattr(
        assignment_service,
        "claim_volunteer",
        lambda volunteer_id: qualified,
    )

    monkeypatch.setattr(
        assignment_service,
        "assign_request",
        lambda request_id, volunteer_id:
            SimpleNamespace(
                request_id=request_id,
                status="assigned",
                assigned_volunteer_id=volunteer_id,
            ),
    )

    assert (
        assignment_service
        .assign_specific_volunteer(
            request,
            qualified,
        )
        is not None
    )

    assert (
        assignment_service
        .assign_specific_volunteer(
            request,
            unqualified,
        )
        is None
    )


# ============================================================
# SPECIFIC VOLUNTEER — UNAVAILABLE
# ============================================================

def test_assign_specific_volunteer_rejects_unavailable_volunteer(
    monkeypatch,
):
    request = make_request()

    unavailable = make_volunteer(
        "volunteer-1",
        available=False,
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [],
    )

    result = (
        assignment_service
        .assign_specific_volunteer(
            request,
            unavailable,
        )
    )

    assert result is None


# ============================================================
# ASSIGNMENT ASSESSMENT
# ============================================================

def test_build_assignment_result_when_candidates_exist(
    monkeypatch,
):
    request = make_request()

    volunteer_1 = make_volunteer(
        "volunteer-1"
    )

    volunteer_2 = make_volunteer(
        "volunteer-2"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            volunteer_1,
            volunteer_2,
        ],
    )

    result = (
        assignment_service
        .build_assignment_result(
            request
        )
    )

    assert result["status"] == "ready"
    assert result["request_id"] == "request-1"
    assert result["assigned_volunteer_id"] is None
    assert result["candidate_count"] == 2
    assert result["candidate_ids"] == [
        "volunteer-1",
        "volunteer-2",
    ]


# ============================================================
# ASSIGNMENT ASSESSMENT — NO TRAINED RESPONDER
# ============================================================

def test_build_assignment_result_trained_request_has_specific_reason(
    monkeypatch,
):
    request = make_request(
        request_type="rescue_support",
        requires_trained_responder=True,
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [],
    )

    result = (
        assignment_service
        .build_assignment_result(
            request
        )
    )

    assert result["status"] == "no_match"
    assert result["candidate_count"] == 0
    assert (
        result["reason"]
        ==
        "No qualified trained responder "
        "is currently available."
    )


# ============================================================
# NO AUTOMATIC ASSIGNMENT IN ASSESSMENT
# ============================================================

def test_build_assignment_result_does_not_assign(
    monkeypatch,
):
    request = make_request()

    volunteer = make_volunteer(
        "volunteer-1"
    )

    monkeypatch.setattr(
        assignment_service,
        "get_assignment_candidates",
        lambda request: [
            volunteer
        ],
    )

    assign_called = {
        "value": False
    }

    monkeypatch.setattr(
        assignment_service,
        "assign_request",
        lambda *args, **kwargs: (
            assign_called.__setitem__(
                "value",
                True,
            )
        ),
    )

    result = (
        assignment_service
        .build_assignment_result(
            request
        )
    )

    assert result["status"] == "ready"
    assert assign_called["value"] is False