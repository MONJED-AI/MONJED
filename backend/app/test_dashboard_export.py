"""Tests for public telemetry and admin incident CSV/JSON export endpoints."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.services.auth_service import get_current_user
from app.services import lora_security
from database import connection as db_conn


class _SimpleCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, field, direction=-1):
        self._docs.sort(key=lambda d: str(d.get(field) or ""), reverse=(direction == -1))
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class _SimpleCollection:
    def __init__(self, docs=None):
        self.docs = list(docs or [])

    def find(self, query=None):
        q = query or {}
        out = [
            dict(d)
            for d in self.docs
            if all(d.get(k) == v for k, v in q.items())
        ]
        return _SimpleCursor(out)


class _SimpleDB:
    def __init__(self, collections):
        self._cols = collections

    def __getitem__(self, name):
        return self._cols.setdefault(name, _SimpleCollection())


def test_public_telemetry_and_export_csv_sanitization(monkeypatch):
    now = datetime.now(timezone.utc)
    fake_db = _SimpleDB(
        {
            "risk_snapshots": _SimpleCollection(
                [
                    {
                        "zone_id": "KE",
                        "hazard": "flood",
                        "risk_score": 82,
                        "risk_level": "high",
                        "created_at": now,
                    },
                    {
                        "zone_id": "KE",
                        "hazard": "earthquake",
                        "risk_score": 21,
                        "risk_level": "low",
                        "created_at": now,
                    },
                ]
            ),
            "community_reports": _SimpleCollection(
                [
                    {
                        "report_id": "rep_1",
                        "zone_id": "KE",
                        "location": "=HYPERLINK(\"http://evil\",\"click\")",
                        "report_text": "Road flooded near Kisumu",
                        "verified": True,
                        "resolved": False,
                        "created_at": now,
                    }
                ]
            ),
            "assistance_requests": _SimpleCollection(
                [
                    {
                        "request_id": "req_1",
                        "zone_id": "KE",
                        "request_type": "evacuation",
                        "urgency": "critical",
                        "status": "pending",
                        "location": "Mathare North",
                        "notes": "+cmd|' /C calc'!A0",
                        "requester_phone": "+254712345678",
                        "created_at": now,
                    }
                ]
            ),
        }
    )

    import app.routers.dashboard as dash_router

    monkeypatch.setattr(db_conn, "get_database", lambda: fake_db)
    monkeypatch.setattr(dash_router, "get_database", lambda: fake_db)
    lora_security.reset_lora_security_state()

    client = TestClient(app)

    # Public telemetry requires no auth and returns live KE scores
    pub = client.get("/dashboard/public-telemetry")
    assert pub.status_code == 200
    pub_json = pub.json()
    assert pub_json["source"] == "live"
    assert pub_json["zones"][0]["zone_id"] == "KE"
    assert pub_json["zones"][0]["flood_score"] == 82

    # Export requires admin auth
    unauth = client.get("/dashboard/export/incidents")
    assert unauth.status_code == 401

    app.dependency_overrides[get_current_user] = lambda: {
        "user_id": "admin_1",
        "role": "admin",
        "is_verified": True,
    }
    try:
        jresp = client.get("/dashboard/export/incidents?format=json")
        assert jresp.status_code == 200
        jdata = jresp.json()
        assert jdata["brand"] == "MONJED"
        assert jdata["summary"]["community_reports"] == 1
        # Phone must be masked
        req_rows = [r for r in jdata["incidents"] if r["category"] == "assistance_request"]
        assert req_rows[0]["contact"] != "+254712345678"
        assert "*" in req_rows[0]["contact"]

        cresp = client.get("/dashboard/export/incidents?format=csv")
        assert cresp.status_code == 200
        assert "text/csv" in cresp.headers["content-type"]
        csv_text = cresp.text
        # Formula-injection payloads must be neutralized with leading single quote
        assert "'=HYPERLINK" in csv_text
        assert "'+2547******78" in csv_text
        assert "+254712345678" not in csv_text
    finally:
        app.dependency_overrides.pop(get_current_user, None)
