"""Security hardening tests: auth rate limiting, uniform 401 admin auth, HSTS/COOP headers, and /security/posture."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.rate_limiter import reset_rate_limiter


def test_security_posture_and_hardening_headers():
    reset_rate_limiter()
    client = TestClient(app)
    resp = client.get("/security/posture")
    assert resp.status_code == 200
    data = resp.json()
    assert data["service"] == "MONJED Cyber-Defense Shield"
    assert len(data["controls"]) >= 5
    # Zero secrets or PII exposed
    raw = resp.text.lower()
    assert "jwt_secret" not in raw
    assert "device_secret" not in raw
    assert "password" not in raw
    # Hardening headers present
    assert "max-age=31536000" in resp.headers.get("strict-transport-security", "")
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert resp.headers.get("cross-origin-opener-policy") == "same-origin"


def test_auth_login_rate_limiting_triggers_429_with_retry_after(monkeypatch):
    from app.routers import auth as auth_router

    reset_rate_limiter()
    monkeypatch.setattr(auth_router, "_find_user", lambda _id: None)
    client = TestClient(app)
    headers = {"X-Forwarded-For": "203.0.113.77"}
    got_429 = False
    for i in range(12):
        resp = client.post(
            "/auth/login",
            json={"identifier": "bruteforce@example.com", "password": f"wrong-{i}"},
            headers=headers,
        )
        if resp.status_code == 429:
            got_429 = True
            assert int(resp.headers.get("retry-after", "0")) >= 1
            break
        assert resp.status_code == 401
    assert got_429 is True
    reset_rate_limiter()
