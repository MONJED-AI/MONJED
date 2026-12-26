"""Tests for real-time Open-Meteo + USGS live feed aggregation endpoint."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services import live_feed_service


def test_live_feeds_endpoint_scores_real_shaped_upstream_data(monkeypatch):
    live_feed_service.reset_live_feed_cache()

    fake_weather = {
        c["code"]: {
            "rainfall_1h_mm": 32.0 if c["code"] == "KE" else 1.5,
            "rainfall_24h_mm": 92.0 if c["code"] == "KE" else 4.2,
            "previous_rainfall_24h_mm": 40.0 if c["code"] == "KE" else 2.0,
            "temperature_c": 26.4,
            "wind_kmh": 14.2,
        }
        for c in live_feed_service.MONITORED_CORRIDORS
    }
    fake_quakes = [
        {
            "id": "us_test_ma_1",
            "magnitude": 5.4,
            "place": "38 km SW of Marrakech, Morocco",
            "lat": 31.30,
            "lng": -8.00,
            "depth_km": 10.0,
            "time_utc": "2026-12-26T18:00:00+00:00",
            "age_minutes": 45,
            "age_hours": 0.8,
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us_test_ma_1",
        }
    ]

    monkeypatch.setattr(live_feed_service, "_fetch_open_meteo_batch", lambda corridors: fake_weather)
    monkeypatch.setattr(live_feed_service, "_fetch_usgs_africa_earthquakes", lambda: fake_quakes)

    client = TestClient(app)
    resp = client.get("/dashboard/live-feeds")
    assert resp.status_code == 200
    data = resp.json()

    assert data["source"] == "live_scientific_feeds"
    assert data["feeds"]["rainfall"]["status"] == "live"
    assert data["feeds"]["seismic"]["status"] == "live"
    assert data["feeds"]["seismic"]["events_7d"] == 1
    assert len(data["zones"]) == len(live_feed_service.MONITORED_CORRIDORS)
    assert len(data["recent_earthquakes"]) == 1

    by_code = {z["code"]: z for z in data["zones"]}
    # KE had 32mm/1h and 92mm/24h -> deterministic high/critical flood score
    assert by_code["KE"]["flood_score"] >= 80
    assert by_code["KE"]["rainfall_24h_mm"] == 92.0
    assert by_code["KE"]["earthquake_score"] == 0
    assert by_code["KE"]["nearest_quake"] is None

    # MA had M5.4 within ~6km -> elevated seismic score with real nearest_quake metadata
    assert by_code["MA"]["earthquake_score"] >= 50
    assert by_code["MA"]["nearest_quake"]["magnitude"] == 5.4
    assert by_code["MA"]["nearest_quake"]["distance_km"] < 20.0

    # Second call should hit in-memory TTL cache without re-querying upstreams
    resp2 = client.get("/dashboard/live-feeds")
    assert resp2.status_code == 200
    assert resp2.json()["cache_hit"] is True


def test_live_feeds_graceful_degradation_when_one_upstream_fails(monkeypatch):
    live_feed_service.reset_live_feed_cache()

    def _boom(*args, **kwargs):
        raise RuntimeError("Upstream timeout")

    monkeypatch.setattr(live_feed_service, "_fetch_open_meteo_batch", _boom)
    monkeypatch.setattr(live_feed_service, "_fetch_usgs_africa_earthquakes", lambda: [])

    client = TestClient(app)
    resp = client.get("/dashboard/live-feeds")
    assert resp.status_code == 200
    data = resp.json()
    assert data["feeds"]["rainfall"]["status"] == "degraded"
    assert data["feeds"]["seismic"]["status"] == "live"
    assert len(data["zones"]) == len(live_feed_service.MONITORED_CORRIDORS)
