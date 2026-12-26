"""Real-time scientific hazard feed aggregator (Open-Meteo + USGS).

Fetches genuinely live, keyless scientific data for MONJED's monitored African
corridors and evaluates every zone through MONJED's deterministic flood and
earthquake risk engines:
  1. Open-Meteo Forecast/Past-48h API (batch multi-coordinate rainfall, wind, temp)
  2. USGS Earthquake Hazards Program GeoJSON API (real M>=2.0 events, last 7 days)

Results are cached in memory for CACHE_TTL_SECONDS (default 600s) with thread-safe
locking so bursts of visitors never rate-limit upstream scientific APIs.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import logging
import math
import os
import threading
import time
from typing import Any

import httpx

from app.schemas.risk import EarthquakeRiskInput, FloodRiskInput
from app.services.earthquake_risk import calculate_earthquake_risk
from app.services.flood_risk import calculate_flood_risk

logger = logging.getLogger(__name__)

CACHE_TTL_SECONDS = int(os.getenv("LIVE_FEED_CACHE_TTL_SEC", "600"))
UPSTREAM_TIMEOUT_SECONDS = float(os.getenv("LIVE_FEED_TIMEOUT_SEC", "7.0"))
SEISMIC_SEARCH_RADIUS_KM = 600.0

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
USGS_QUERY_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query"

# Canonical 20 high-risk monitored African countries matching frontend/src/data/zones.js
MONITORED_CORRIDORS: list[dict[str, Any]] = [
    {"code": "EG", "zone_id": "EG", "name": "Egypt", "city": "Cairo", "region": "North Africa", "lat": 30.04, "lng": 31.24, "coords": "30.04°N 31.24°E"},
    {"code": "KE", "zone_id": "KE", "name": "Kenya", "city": "Kisumu", "region": "East Africa", "lat": -0.09, "lng": 34.77, "coords": "00.09°S 34.77°E"},
    {"code": "MA", "zone_id": "MA", "name": "Morocco", "city": "Al Haouz", "region": "North Africa", "lat": 31.34, "lng": -7.95, "coords": "31.34°N 07.95°W"},
    {"code": "SO", "zone_id": "SO", "name": "Somalia", "city": "Beledweyne", "region": "East Africa", "lat": 4.74, "lng": 45.20, "coords": "04.74°N 45.20°E"},
    {"code": "MZ", "zone_id": "MZ", "name": "Mozambique", "city": "Beira", "region": "Southern Africa", "lat": -19.84, "lng": 34.84, "coords": "19.84°S 34.84°E"},
    {"code": "NG", "zone_id": "NG", "name": "Nigeria", "city": "Lokoja", "region": "West Africa", "lat": 7.80, "lng": 6.74, "coords": "07.80°N 06.74°E"},
    {"code": "ET", "zone_id": "ET", "name": "Ethiopia", "city": "Awash", "region": "East Africa", "lat": 8.99, "lng": 40.17, "coords": "08.99°N 40.17°E"},
    {"code": "ZA", "zone_id": "ZA", "name": "South Africa", "city": "Durban", "region": "Southern Africa", "lat": -29.86, "lng": 31.02, "coords": "29.86°S 31.02°E"},
    {"code": "SD", "zone_id": "SD", "name": "Sudan", "city": "Khartoum", "region": "East Africa", "lat": 15.50, "lng": 32.56, "coords": "15.50°N 32.56°E"},
    {"code": "LY", "zone_id": "LY", "name": "Libya", "city": "Derna", "region": "North Africa", "lat": 32.76, "lng": 22.64, "coords": "32.76°N 22.64°E"},
    {"code": "DZ", "zone_id": "DZ", "name": "Algeria", "city": "Algiers", "region": "North Africa", "lat": 36.75, "lng": 3.06, "coords": "36.75°N 03.06°E"},
    {"code": "CD", "zone_id": "CD", "name": "DR Congo", "city": "Goma", "region": "Central Africa", "lat": -1.66, "lng": 29.22, "coords": "01.66°S 29.22°E"},
    {"code": "TZ", "zone_id": "TZ", "name": "Tanzania", "city": "Dar es Salaam", "region": "East Africa", "lat": -6.79, "lng": 39.21, "coords": "06.79°S 39.21°E"},
    {"code": "UG", "zone_id": "UG", "name": "Uganda", "city": "Kasese", "region": "East Africa", "lat": 0.18, "lng": 30.08, "coords": "00.18°N 30.08°E"},
    {"code": "MG", "zone_id": "MG", "name": "Madagascar", "city": "Toamasina", "region": "Southern Africa", "lat": -18.14, "lng": 49.40, "coords": "18.14°S 49.40°E"},
    {"code": "MW", "zone_id": "MW", "name": "Malawi", "city": "Blantyre", "region": "Southern Africa", "lat": -15.79, "lng": 35.01, "coords": "15.79°S 35.01°E"},
    {"code": "GH", "zone_id": "GH", "name": "Ghana", "city": "Accra", "region": "West Africa", "lat": 5.60, "lng": -0.19, "coords": "05.60°N 00.19°W"},
    {"code": "CM", "zone_id": "CM", "name": "Cameroon", "city": "Douala", "region": "Central Africa", "lat": 4.05, "lng": 9.77, "coords": "04.05°N 09.77°E"},
    {"code": "TD", "zone_id": "TD", "name": "Chad", "city": "N'Djamena", "region": "Central Africa", "lat": 12.13, "lng": 15.05, "coords": "12.13°N 15.05°E"},
    {"code": "SS", "zone_id": "SS", "name": "South Sudan", "city": "Bor", "region": "East Africa", "lat": 6.21, "lng": 31.56, "coords": "06.21°N 31.56°E"},
]

_cache_lock = threading.Lock()
_cached_payload: dict[str, Any] | None = None
_cached_monotonic: float = 0.0


def reset_live_feed_cache() -> None:
    """Clear in-memory live feed cache (used by tests and manual refresh)."""
    global _cached_payload, _cached_monotonic
    with _cache_lock:
        _cached_payload = None
        _cached_monotonic = 0.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometres between two WGS84 points."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = (
        math.sin(dp / 2.0) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _fetch_open_meteo_batch(corridors: list[dict[str, Any]]) -> dict[str, dict[str, float]]:
    """Fetch live precipitation, wind, and temperature for all corridors in 1 HTTP call."""
    lats = ",".join(str(c["lat"]) for c in corridors)
    lngs = ",".join(str(c["lng"]) for c in corridors)
    params = {
        "latitude": lats,
        "longitude": lngs,
        "current": "temperature_2m,precipitation,wind_speed_10m",
        "hourly": "precipitation",
        "past_days": 2,
        "forecast_days": 1,
        "timezone": "UTC",
    }
    with httpx.Client(timeout=UPSTREAM_TIMEOUT_SECONDS, follow_redirects=True) as client:
        resp = client.get(OPEN_METEO_URL, params=params)
        resp.raise_for_status()
        raw = resp.json()

    items = raw if isinstance(raw, list) else [raw]
    now_utc = datetime.now(timezone.utc)
    now_hour_iso = now_utc.strftime("%Y-%m-%dT%H:00")

    parsed: dict[str, dict[str, float]] = {}
    for corridor, entry in zip(corridors, items):
        code = corridor["code"]
        current = entry.get("current") or {}
        hourly = entry.get("hourly") or {}
        times = hourly.get("time") or []
        precip = hourly.get("precipitation") or []

        # Locate the index of the current UTC hour so we only sum past observed hours
        end_idx = len(times)
        for i, t_str in enumerate(times):
            if str(t_str) <= now_hour_iso:
                end_idx = i + 1
            else:
                break

        obs_precip = [float(v or 0.0) for v in precip[:end_idx]]
        last_24 = obs_precip[-24:] if obs_precip else []
        prev_24 = obs_precip[-48:-24] if len(obs_precip) > 24 else []

        rain_1h = max(
            float(current.get("precipitation") or 0.0),
            obs_precip[-1] if obs_precip else 0.0,
        )
        rain_24h = round(sum(last_24), 2)
        prev_rain_24h = round(sum(prev_24), 2) if prev_24 else 0.0

        parsed[code] = {
            "rainfall_1h_mm": round(max(0.0, rain_1h), 2),
            "rainfall_24h_mm": max(0.0, rain_24h),
            "previous_rainfall_24h_mm": max(0.0, prev_rain_24h),
            "temperature_c": round(float(current.get("temperature_2m") or 0.0), 1),
            "wind_kmh": round(float(current.get("wind_speed_10m") or 0.0), 1),
        }
    return parsed


def _fetch_usgs_africa_earthquakes() -> list[dict[str, Any]]:
    """Fetch real M>=2.0 earthquakes across Africa, Red Sea & Mediterranean (last 7 days)."""
    now_utc = datetime.now(timezone.utc)
    start_utc = now_utc - timedelta(days=7)
    params = {
        "format": "geojson",
        "starttime": start_utc.strftime("%Y-%m-%dT%H:%M:%S"),
        "minmagnitude": 2.0,
        "minlatitude": -38.0,
        "maxlatitude": 40.0,
        "minlongitude": -22.0,
        "maxlongitude": 56.0,
        "orderby": "time",
        "limit": 100,
    }
    with httpx.Client(timeout=UPSTREAM_TIMEOUT_SECONDS, follow_redirects=True) as client:
        resp = client.get(USGS_QUERY_URL, params=params)
        resp.raise_for_status()
        raw = resp.json()

    events: list[dict[str, Any]] = []
    for feat in raw.get("features") or []:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if len(coords) < 2:
            continue
        mag = props.get("mag")
        if mag is None:
            continue
        lng = float(coords[0])
        lat = float(coords[1])
        depth_km = max(0.0, float(coords[2] if len(coords) > 2 and coords[2] is not None else 10.0))
        ts_ms = props.get("time")
        if ts_ms is not None:
            ev_dt = datetime.fromtimestamp(float(ts_ms) / 1000.0, tz=timezone.utc)
            age_minutes = max(0, int((now_utc - ev_dt).total_seconds() // 60))
            time_iso = ev_dt.isoformat()
        else:
            age_minutes = 60
            time_iso = now_utc.isoformat()

        events.append(
            {
                "id": str(feat.get("id") or ""),
                "magnitude": round(float(mag), 2),
                "place": str(props.get("place") or "Regional seismic event"),
                "lat": round(lat, 4),
                "lng": round(lng, 4),
                "depth_km": round(depth_km, 1),
                "time_utc": time_iso,
                "age_minutes": age_minutes,
                "age_hours": round(age_minutes / 60.0, 1),
                "url": str(props.get("url") or ""),
            }
        )
    return events


def _score_corridor(
    corridor: dict[str, Any],
    weather: dict[str, float] | None,
    quakes: list[dict[str, Any]],
    generated_at: str,
) -> dict[str, Any]:
    """Run MONJED's deterministic flood and earthquake engines on real upstream data."""
    w = weather or {
        "rainfall_1h_mm": 0.0,
        "rainfall_24h_mm": 0.0,
        "previous_rainfall_24h_mm": 0.0,
        "temperature_c": None,
        "wind_kmh": None,
    }

    flood_in = FloodRiskInput(
        zone_id=corridor["zone_id"],
        country=corridor["name"],
        rainfall_1h_mm=float(w["rainfall_1h_mm"]),
        rainfall_24h_mm=float(w["rainfall_24h_mm"]),
        previous_rainfall_24h_mm=float(w["previous_rainfall_24h_mm"]),
        data_age_minutes=15 if weather else 360,
        latitude=corridor["lat"],
        longitude=corridor["lng"],
    )
    f_score, f_level, f_reasons, f_conf = calculate_flood_risk(flood_in)

    # Pick highest-impact real USGS earthquake within SEISMIC_SEARCH_RADIUS_KM
    best_quake: dict[str, Any] | None = None
    best_score = -1
    best_result: tuple[int, str, list[str], float] | None = None
    best_dist_km: float | None = None

    for ev in quakes:
        dist = haversine_km(corridor["lat"], corridor["lng"], ev["lat"], ev["lng"])
        if dist > SEISMIC_SEARCH_RADIUS_KM:
            continue
        q_in = EarthquakeRiskInput(
            zone_id=corridor["zone_id"],
            country=corridor["name"],
            magnitude=ev["magnitude"],
            depth_km=ev["depth_km"],
            distance_km=round(dist, 1),
            data_age_minutes=ev["age_minutes"],
            source_verified=True,
            latitude=corridor["lat"],
            longitude=corridor["lng"],
        )
        res = calculate_earthquake_risk(q_in)
        if res[0] > best_score or (
            res[0] == best_score
            and best_quake is not None
            and ev["magnitude"] > best_quake["magnitude"]
        ):
            best_score = res[0]
            best_quake = ev
            best_result = res
            best_dist_km = round(dist, 1)

    if best_result is None:
        q_zero = EarthquakeRiskInput(
            zone_id=corridor["zone_id"],
            country=corridor["name"],
            magnitude=0.0,
            depth_km=10.0,
            distance_km=0.0,
            data_age_minutes=5,
            source_verified=True,
            latitude=corridor["lat"],
            longitude=corridor["lng"],
        )
        q_score, q_level, q_reasons, q_conf = calculate_earthquake_risk(q_zero)
    else:
        q_score, q_level, q_reasons, q_conf = best_result

    return {
        "zone_id": corridor["zone_id"],
        "code": corridor["code"],
        "name": corridor["name"],
        "city": corridor["city"],
        "region": corridor["region"],
        "lat": corridor["lat"],
        "lng": corridor["lng"],
        "coords": corridor["coords"],
        "flood_score": f_score,
        "flood_level": f_level,
        "flood_confidence": f_conf,
        "flood_reasons": f_reasons,
        "rainfall_1h_mm": w["rainfall_1h_mm"],
        "rainfall_24h_mm": w["rainfall_24h_mm"],
        "previous_rainfall_24h_mm": w["previous_rainfall_24h_mm"],
        "temperature_c": w.get("temperature_c"),
        "wind_kmh": w.get("wind_kmh"),
        "earthquake_score": q_score,
        "earthquake_level": q_level,
        "earthquake_confidence": q_conf,
        "earthquake_reasons": q_reasons,
        "nearest_quake": (
            {
                "id": best_quake["id"],
                "magnitude": best_quake["magnitude"],
                "depth_km": best_quake["depth_km"],
                "distance_km": best_dist_km,
                "place": best_quake["place"],
                "time_utc": best_quake["time_utc"],
                "age_hours": best_quake["age_hours"],
            }
            if best_quake
            else None
        ),
        "updated_at": generated_at,
    }


def get_live_africa_telemetry(force_refresh: bool = False) -> dict[str, Any]:
    """Return cached or freshly fetched real-time Open-Meteo + USGS telemetry."""
    global _cached_payload, _cached_monotonic

    now_mono = time.monotonic()
    with _cache_lock:
        if (
            not force_refresh
            and _cached_payload is not None
            and (now_mono - _cached_monotonic) < CACHE_TTL_SECONDS
        ):
            return {
                **_cached_payload,
                "cache_hit": True,
                "cache_age_seconds": round(now_mono - _cached_monotonic, 1),
            }

    weather_by_code: dict[str, dict[str, float]] = {}
    quakes: list[dict[str, Any]] = []
    weather_status = "live"
    seismic_status = "live"

    with ThreadPoolExecutor(max_workers=2) as pool:
        f_weather = pool.submit(_fetch_open_meteo_batch, MONITORED_CORRIDORS)
        f_quakes = pool.submit(_fetch_usgs_africa_earthquakes)

        try:
            weather_by_code = f_weather.result()
        except Exception as exc:
            logger.warning("Open-Meteo live batch fetch failed: %s", exc)
            weather_status = "degraded"

        try:
            quakes = f_quakes.result()
        except Exception as exc:
            logger.warning("USGS live earthquake fetch failed: %s", exc)
            seismic_status = "degraded"

    generated_at = datetime.now(timezone.utc).isoformat()

    # If both upstreams failed but we have a previous live cache, serve stale cache honestly
    if weather_status == "degraded" and seismic_status == "degraded":
        with _cache_lock:
            if _cached_payload is not None:
                return {
                    **_cached_payload,
                    "source": "stale_cache",
                    "cache_hit": True,
                    "cache_age_seconds": round(time.monotonic() - _cached_monotonic, 1),
                }

    scored_zones = [
        _score_corridor(
            corridor=c,
            weather=weather_by_code.get(c["code"]),
            quakes=quakes,
            generated_at=generated_at,
        )
        for c in MONITORED_CORRIDORS
    ]

    payload = {
        "source": (
            "live_scientific_feeds"
            if (weather_status == "live" or seismic_status == "live")
            else "degraded"
        ),
        "generated_at": generated_at,
        "cache_ttl_seconds": CACHE_TTL_SECONDS,
        "cache_hit": False,
        "cache_age_seconds": 0.0,
        "feeds": {
            "rainfall": {
                "provider": "Open-Meteo Meteorological API",
                "status": weather_status,
            },
            "seismic": {
                "provider": "USGS Earthquake Hazards Program (7-day M>=2.0)",
                "status": seismic_status,
                "events_7d": len(quakes),
            },
        },
        "zones": scored_zones,
        "recent_earthquakes": quakes[:25],
    }

    if weather_status == "live" or seismic_status == "live":
        with _cache_lock:
            _cached_payload = payload
            _cached_monotonic = time.monotonic()

    return payload
