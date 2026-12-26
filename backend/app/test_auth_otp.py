"""Tests for serverless-safe Email OTP flow, resend cooldown, cold-start fallback, and /health email diagnostics."""

from __future__ import annotations

import time
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import auth as auth_router
from app.services.auth_service import (
    compute_otp_code_hash,
    decode_otp_token,
    generate_access_token,
    generate_otp_token,
)
from database import connection as db_conn


class _InMemoryCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, field, direction=-1):
        rev = direction == -1
        self._docs.sort(key=lambda d: d.get(field) or 0, reverse=rev)
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class _InMemoryCollection:
    def __init__(self):
        self.docs: list[dict] = []

    def _matches(self, doc: dict, query: dict) -> bool:
        for k, v in query.items():
            if k == "$and":
                if not all(self._matches(doc, sub) for sub in v):
                    return False
                continue
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
                continue
            val = doc.get(k)
            if isinstance(v, dict):
                if "$lt" in v and not (val is not None and val < v["$lt"]):
                    return False
                if "$gt" in v and not (val is not None and val > v["$gt"]):
                    return False
                if "$ne" in v and val == v["$ne"]:
                    return False
                if "$type" in v and v["$type"] == "string" and not isinstance(val, str):
                    return False
            else:
                if val != v:
                    return False
        return True

    def find_one(self, query=None, sort=None, projection=None):
        matches = [d for d in self.docs if self._matches(d, query or {})]
        if sort:
            field, direction = sort[0]
            matches.sort(key=lambda d: d.get(field) or 0, reverse=(direction == -1))
        return dict(matches[0]) if matches else None

    def find(self, query=None):
        matches = [dict(d) for d in self.docs if self._matches(d, query or {})]
        return _InMemoryCursor(matches)

    def insert_one(self, doc: dict):
        self.docs.append(dict(doc))

    def update_one(self, query: dict, update: dict):
        class _Res:
            modified_count = 0

        res = _Res()
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                if "$inc" in update:
                    for k, delta in update["$inc"].items():
                        doc[k] = doc.get(k, 0) + delta
                res.modified_count = 1
                break
        return res

    def update_many(self, query: dict, update: dict):
        class _Res:
            modified_count = 0

        res = _Res()
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                res.modified_count += 1
        return res

    def find_one_and_update(self, query: dict, update: dict, sort=None, return_document=None):
        matches = [d for d in self.docs if self._matches(d, query)]
        if not matches:
            return None
        if sort:
            field, direction = sort[0]
            matches.sort(key=lambda d: d.get(field) or 0, reverse=(direction == -1))
        target = matches[0]
        if "$inc" in update:
            for k, delta in update["$inc"].items():
                target[k] = target.get(k, 0) + delta
        if "$set" in update:
            target.update(update["$set"])
        return dict(target)

    def count_documents(self, query=None):
        return sum(1 for d in self.docs if self._matches(d, query or {}))


class _FakeDB:
    def __init__(self):
        self._cols: dict[str, _InMemoryCollection] = {}

    def __getitem__(self, name: str) -> _InMemoryCollection:
        if name not in self._cols:
            self._cols[name] = _InMemoryCollection()
        return self._cols[name]


@pytest.fixture()
def otp_env(monkeypatch):
    fake_db = _FakeDB()
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("DEMO_MODE", "true")
    monkeypatch.setenv("JWT_SECRET", "monjed-test-jwt-secret-0123456789abcdef")
    monkeypatch.delenv("DEMO_MASTER_OTP", raising=False)
    monkeypatch.setattr(db_conn, "get_database", lambda: fake_db)
    monkeypatch.setattr(db_conn, "db", fake_db)
    monkeypatch.setattr(db_conn, "is_mongomock_active", lambda: True)
    monkeypatch.setattr(auth_router, "is_mongomock_active", lambda: True)
    # Also patch repositories that import get_database directly
    import database.otp_repository as otp_repo
    import database.users_repository as users_repo
    import database.volunteers_repository as vols_repo

    monkeypatch.setattr(otp_repo, "get_database", lambda: fake_db)
    monkeypatch.setattr(users_repo, "get_database", lambda: fake_db)
    monkeypatch.setattr(vols_repo, "get_database", lambda: fake_db)

    with auth_router._otp_mem_lock:
        auth_router._consumed_cids_order.clear()
        auth_router._consumed_cids_set.clear()
        auth_router._inmem_attempts.clear()

    return fake_db


def test_register_and_verify_otp_end_to_end(otp_env):
    captured: list[tuple[str, str]] = []

    def fake_send(email: str, code: str):
        captured.append((email, code))
        return True, None

    client = TestClient(app)
    with patch.object(auth_router, "send_otp_email", side_effect=fake_send):
        reg = client.post(
            "/auth/register",
            json={
                "display_name": "Amina Hassan",
                "email": "amina@example.com",
                "password": "Password123!",
                "role": "citizen",
                "zone_id": "KE",
                "country": "Kenya",
            },
        )
    assert reg.status_code == 201, reg.text
    body = reg.json()
    assert body["requires_otp"] is True
    assert body["otp_token"]
    assert len(captured) == 1
    sent_email, sent_code = captured[0]
    assert sent_email == "amina@example.com"
    assert len(sent_code) == 6 and sent_code.isdigit()

    # Wrong code is rejected
    bad = client.post(
        "/auth/verify-otp",
        json={"otp_token": body["otp_token"], "code": "000000" if sent_code != "000000" else "111111"},
    )
    assert bad.status_code == 401

    # Valid code verifies and issues access token
    ok = client.post(
        "/auth/verify-otp",
        json={"otp_token": body["otp_token"], "code": sent_code},
    )
    assert ok.status_code == 200, ok.text
    auth_body = ok.json()
    assert auth_body["access_token"]
    assert auth_body["user"]["email"] == "amina@example.com"

    # Replaying the exact same otp_token + code is blocked
    replay = client.post(
        "/auth/verify-otp",
        json={"otp_token": body["otp_token"], "code": sent_code},
    )
    assert replay.status_code == 401


def test_serverless_cold_start_stateless_otp_verification(otp_env):
    """Simulate Vercel Lambda cold start: DB wiped between /register and /verify-otp."""
    captured: list[tuple[str, str]] = []
    client = TestClient(app)
    with patch.object(
        auth_router,
        "send_otp_email",
        side_effect=lambda e, c: (captured.append((e, c)) or (True, None)),
    ):
        reg = client.post(
            "/auth/register",
            json={
                "display_name": "Omar Volunteer",
                "email": "omar.vol@example.com",
                "password": "Password123!",
                "role": "volunteer",
                "zone_id": "EG",
                "country": "Egypt",
                "skills": ["medical_support"],
            },
        )
    assert reg.status_code == 201
    otp_token = reg.json()["otp_token"]
    sent_code = captured[0][1]

    # Wipe in-memory DB to simulate hitting a completely fresh serverless Lambda
    otp_env["otp_challenges"].docs.clear()
    otp_env["users"].docs.clear()

    verify = client.post(
        "/auth/verify-otp",
        json={"otp_token": otp_token, "code": sent_code},
    )
    assert verify.status_code == 200, verify.text
    assert verify.json()["user"]["role"] == "volunteer"
    assert verify.json()["access_token"]


def test_access_jwt_cannot_be_used_as_otp_token(otp_env):
    jwt_token = generate_access_token("user_123", "citizen")
    client = TestClient(app)
    resp = client.post(
        "/auth/verify-otp",
        json={"otp_token": jwt_token, "code": "123456"},
    )
    assert resp.status_code == 401


def test_resend_otp_enforces_cooldown_and_issues_fresh_token(otp_env):
    captured: list[tuple[str, str]] = []
    client = TestClient(app)
    with patch.object(
        auth_router,
        "send_otp_email",
        side_effect=lambda e, c: (captured.append((e, c)) or (True, None)),
    ):
        reg = client.post(
            "/auth/register",
            json={
                "display_name": "Resend Tester",
                "email": "resend@example.com",
                "password": "Password123!",
                "role": "citizen",
                "zone_id": "KE",
            },
        )
        assert reg.status_code == 201
        token1 = reg.json()["otp_token"]

        # Immediate resend hits 60s cooldown
        too_soon = client.post("/auth/resend-otp", json={"otp_token": token1})
        assert too_soon.status_code == 429
        assert "Retry-After" in too_soon.headers

        # Construct an older valid OTP token (iat 70s ago) to test post-cooldown resend
        claims = decode_otp_token(token1)
        old_token = generate_otp_token(
            challenge_id=claims["cid"],
            user_id=claims["sub"],
            email=claims["email"],
            role=claims["role"],
            purpose=claims["purpose"],
            salt=claims["salt"],
            code_hash=claims["code_hash"],
            display_name=claims.get("display_name"),
            zone_id=claims.get("zone_id"),
            country=claims.get("country"),
            preferred_language=claims.get("preferred_language", "en"),
        )
        # Shift iat check using monkeypatched time.time
        with patch.object(auth_router.time, "time", return_value=int(time.time()) + 70):
            resent = client.post("/auth/resend-otp", json={"otp_token": old_token})
            assert resent.status_code == 200, resent.text
            assert resent.json()["otp_token"] != old_token
            assert len(captured) == 2

            # Replaying the exact same superseded otp_token must be blocked (401)
            replayed_resend = client.post("/auth/resend-otp", json={"otp_token": old_token})
            assert replayed_resend.status_code == 401
            assert len(captured) == 2


def test_health_exposes_email_provider_diagnostics(otp_env):
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    email_comp = resp.json()["components"]["email"]
    assert email_comp["provider"] in {"resend", "gmail_smtp", "none"}
    assert "api_key" not in str(email_comp).lower()
    assert "password" not in str(email_comp).lower()
