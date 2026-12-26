"""Security tests for multi-device session detection, remote revocation, IDOR, and logout."""

from __future__ import annotations

from datetime import datetime, timezone
import time

from fastapi.testclient import TestClient

from app.main import app
from app.routers import auth as auth_router
from app.services import auth_service
from app.services.auth_service import generate_access_token
from database import connection as db_conn
from database import session_repository
from database import users_repository


class _UpdateResult:
    def __init__(self, matched: int, modified: int):
        self.matched_count = matched
        self.modified_count = modified


def _matches(doc: dict, query: dict) -> bool:
    for k, expected in (query or {}).items():
        actual = doc.get(k)
        if isinstance(expected, dict) and "$ne" in expected:
            if actual == expected["$ne"]:
                return False
        elif actual != expected:
            return False
    return True


class _FakeCollection:
    def __init__(self):
        self.docs: list[dict] = []

    def insert_one(self, doc: dict):
        self.docs.append(dict(doc))

    def replace_one(self, query: dict, doc: dict, upsert: bool = False):
        for idx, existing in enumerate(self.docs):
            if _matches(existing, query):
                self.docs[idx] = dict(doc)
                return _UpdateResult(1, 1)
        if upsert:
            self.docs.append(dict(doc))
            return _UpdateResult(0, 1)
        return _UpdateResult(0, 0)

    def find_one(self, query: dict):
        for d in self.docs:
            if _matches(d, query):
                return dict(d)
        return None

    def find(self, query: dict | None = None):
        return [dict(d) for d in self.docs if _matches(d, query or {})]

    def update_one(self, query: dict, update: dict):
        for d in self.docs:
            if _matches(d, query):
                self._apply_update(d, update)
                return _UpdateResult(1, 1)
        return _UpdateResult(0, 0)

    def update_many(self, query: dict, update: dict):
        count = 0
        for d in self.docs:
            if _matches(d, query):
                self._apply_update(d, update)
                count += 1
        return _UpdateResult(count, count)

    @staticmethod
    def _apply_update(doc: dict, update: dict):
        for k, v in (update.get("$set") or {}).items():
            doc[k] = v
        for k, v in (update.get("$addToSet") or {}).items():
            lst = list(doc.get(k) or [])
            if v not in lst:
                lst.append(v)
            doc[k] = lst


class _FakeDB:
    def __init__(self):
        self._cols: dict[str, _FakeCollection] = {}

    def __getitem__(self, name: str) -> _FakeCollection:
        return self._cols.setdefault(name, _FakeCollection())


class _FakeReq:
    def __init__(self, ua: str, ip: str, city: str, country: str):
        self.headers = {
            "user-agent": ua,
            "x-forwarded-for": ip,
            "x-vercel-ip-city": city,
            "x-vercel-ip-country": country,
        }
        self.client = type("C", (), {"host": ip})()


def _install_mock_db(monkeypatch) -> _FakeDB:
    mock_db = _FakeDB()
    monkeypatch.setattr(db_conn, "get_database", lambda: mock_db)
    monkeypatch.setattr(session_repository, "get_database", lambda: mock_db)
    monkeypatch.setattr(users_repository, "get_database", lambda: mock_db)
    return mock_db


def _make_user(mock_db: _FakeDB, user_id: str, email: str, role: str = "citizen") -> dict:
    doc = {
        "user_id": user_id,
        "display_name": "Test User",
        "email": email,
        "role": role,
        "is_verified": True,
        "created_at": datetime.now(timezone.utc),
    }
    mock_db["users"].replace_one({"user_id": user_id}, doc, upsert=True)
    return doc


def test_second_device_login_alerts_original_device_and_can_be_revoked(monkeypatch):
    session_repository.reset_session_store()
    mock_db = _install_mock_db(monkeypatch)
    user = _make_user(mock_db, "user_multi_dev_1", "owner@example.com")

    emailed_alerts = []
    monkeypatch.setattr(
        auth_router,
        "send_new_device_alert_email",
        lambda **kwargs: emailed_alerts.append(kwargs) or (True, None),
    )

    client = TestClient(app)

    # 1. Original device (Device 1: Chrome on Windows) signs in
    req1 = _FakeReq(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
        "41.33.10.22",
        "Cairo",
        "EG",
    )
    auth1 = auth_router._issue_session(user, request=req1)
    h1 = {"Authorization": f"Bearer {auth1.access_token}"}

    # Device 1 checks sessions -> only itself, zero unseen new-device alerts
    r1 = client.get("/auth/sessions", headers=h1)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["active_count"] == 1
    assert d1["unseen_new_devices"] == []
    assert d1["sessions"][0]["device_label"] == "Chrome on Windows"
    assert d1["sessions"][0]["location"] == "Cairo, EG"
    assert emailed_alerts == []

    # Tiny tick so created_at ordering is strictly greater for Device 2
    time.sleep(0.02)

    # 2. Second device (Device 2: Safari on iPhone) signs into the SAME account
    req2 = _FakeReq(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
        "156.204.44.19",
        "Alexandria",
        "EG",
    )
    auth2 = auth_router._issue_session(user, request=req2)
    h2 = {"Authorization": f"Bearer {auth2.access_token}"}

    time.sleep(0.05)
    assert len(emailed_alerts) == 1
    assert emailed_alerts[0]["to_email"] == "owner@example.com"
    assert emailed_alerts[0]["device_label"] == "Safari on iPhone"
    assert emailed_alerts[0]["location"] == "Alexandria, EG"

    # 3. Original Device 1 polls /auth/sessions -> IMMEDIATELY sees Device 2 in unseen_new_devices!
    r1_after = client.get("/auth/sessions", headers=h1)
    assert r1_after.status_code == 200
    d1_after = r1_after.json()
    assert d1_after["active_count"] == 2
    assert len(d1_after["unseen_new_devices"]) == 1
    alert_dev = d1_after["unseen_new_devices"][0]
    assert alert_dev["device_label"] == "Safari on iPhone"
    assert alert_dev["location"] == "Alexandria, EG"
    assert alert_dev["ip_masked"] == "156.204.*.*"
    dev2_sid = alert_dev["session_id"]

    # Device 2 is currently valid before revocation
    assert client.get("/auth/sessions", headers=h2).status_code == 200

    # 4. IDOR check: Another user CANNOT revoke Device 2's session
    other_user = _make_user(mock_db, "user_attacker_2", "attacker@example.com")
    attacker_token = generate_access_token(other_user["user_id"], "citizen")
    idor_resp = client.post(
        f"/auth/sessions/{dev2_sid}/revoke",
        headers={"Authorization": f"Bearer {attacker_token}"},
    )
    assert idor_resp.status_code == 404

    # 5. Original Device 1 clicks "Sign out that device" -> Device 2 is immediately kicked out (401)!
    revoke_resp = client.post(f"/auth/sessions/{dev2_sid}/revoke", headers=h1)
    assert revoke_resp.status_code == 200
    assert revoke_resp.json()["status"] == "revoked"

    kicked = client.get("/auth/sessions", headers=h2)
    assert kicked.status_code == 401
    assert "another device" in kicked.json()["detail"].lower()

    # Original Device 1 stays active with 1 session and 0 alerts
    r1_final = client.get("/auth/sessions", headers=h1)
    assert r1_final.status_code == 200
    assert r1_final.json()["active_count"] == 1
    assert r1_final.json()["unseen_new_devices"] == []

    # 6. Server-side logout invalidates Device 1's own JWT immediately
    logout_resp = client.post("/auth/logout", headers=h1)
    assert logout_resp.status_code == 200
    assert client.get("/auth/sessions", headers=h1).status_code == 401


def test_acknowledge_and_revoke_all_other_devices(monkeypatch):
    session_repository.reset_session_store()
    mock_db = _install_mock_db(monkeypatch)
    user = _make_user(mock_db, "user_multi_dev_2", "owner2@example.com")
    monkeypatch.setattr(
        auth_router,
        "send_new_device_alert_email",
        lambda **kwargs: (True, None),
    )

    client = TestClient(app)
    a1 = auth_router._issue_session(
        user,
        request=_FakeReq("Mozilla/5.0 Chrome/131.0 Windows", "10.0.0.1", "Cairo", "EG"),
    )
    time.sleep(0.02)
    a2 = auth_router._issue_session(
        user,
        request=_FakeReq("Mozilla/5.0 Edg/131.0 Windows", "10.0.0.2", "Giza", "EG"),
    )
    time.sleep(0.02)
    a3 = auth_router._issue_session(
        user,
        request=_FakeReq("Mozilla/5.0 Android Mobile Chrome/131.0", "10.0.0.3", "Tanta", "EG"),
    )

    h1 = {"Authorization": f"Bearer {a1.access_token}"}
    h2 = {"Authorization": f"Bearer {a2.access_token}"}
    h3 = {"Authorization": f"Bearer {a3.access_token}"}

    # Device 1 sees 2 unseen new devices
    s1 = client.get("/auth/sessions", headers=h1).json()
    assert s1["active_count"] == 3
    assert len(s1["unseen_new_devices"]) == 2

    # Acknowledge one device alert -> only 1 unseen alert remains
    ack_sid = s1["unseen_new_devices"][0]["session_id"]
    ack_resp = client.post(f"/auth/sessions/{ack_sid}/acknowledge", headers=h1)
    assert ack_resp.status_code == 200
    s1_after_ack = client.get("/auth/sessions", headers=h1).json()
    assert len(s1_after_ack["unseen_new_devices"]) == 1

    # Sign out ALL other devices -> Device 2 & 3 immediately get 401, Device 1 stays 200
    rev_all = client.post("/auth/sessions/revoke-others", headers=h1)
    assert rev_all.status_code == 200
    assert rev_all.json()["revoked_count"] == 2
    assert client.get("/auth/sessions", headers=h2).status_code == 401
    assert client.get("/auth/sessions", headers=h3).status_code == 401
    assert client.get("/auth/sessions", headers=h1).status_code == 200
    assert auth_service.is_session_revoked(ack_sid) is True
