"""Cryptographic security, anti-replay, anti-DoS, and device governance for LoRa/IoT nodes.

Defense-in-depth layers:
1. Per-device 256-bit HMAC-SHA256 payload authentication (constant-time verify).
2. Strict anti-replay: timestamp drift window + monotonic sequence number + nonce cache.
3. Anti-DoS: dual sliding-window rate limiting (per-device AND per-gateway IP).
4. Device governance: admin kill-switch (active / quarantined / revoked) + secret rotation.
5. Sensor anomaly checks & immutable security audit log.
"""

from __future__ import annotations

from collections import defaultdict, deque
from datetime import datetime, timezone
import hashlib
import hmac
import logging
import secrets
import threading
import time
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status

from app.schemas.lora import (
    DeviceStatus,
    LoRaDeviceProvisionResponse,
    LoRaDeviceRecord,
    LoRaDeviceRegisterRequest,
    LoRaIngestResponse,
    LoRaSecurityEvent,
    LoRaTelemetryPacket,
)

logger = logging.getLogger(__name__)

# Security policy constants
MAX_TIMESTAMP_DRIFT_SECONDS = 60
DEVICE_RATE_WINDOW_SECONDS = 60
DEVICE_RATE_MAX_PACKETS = 20
IP_RATE_WINDOW_SECONDS = 60
IP_RATE_MAX_PACKETS = 60
MAX_NONCES_PER_DEVICE = 256
MAX_AUDIT_EVENTS = 500
AUTO_QUARANTINE_AUTH_FAILURES = 10

_lock = threading.RLock()
_devices: dict[str, dict[str, Any]] = {}
_latest_telemetry: dict[str, dict[str, Any]] = {}
_seen_nonces: dict[str, deque[str]] = defaultdict(lambda: deque(maxlen=MAX_NONCES_PER_DEVICE))
_device_rate_window: dict[str, deque[float]] = defaultdict(deque)
_ip_rate_window: dict[str, deque[float]] = defaultdict(deque)
_audit_events: deque[LoRaSecurityEvent] = deque(maxlen=MAX_AUDIT_EVENTS)
_simulation_flags: dict[str, dict[str, bool]] = defaultdict(
    lambda: {"pump_simulation": False, "earthquake_simulation": False}
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _canonical_payload(packet: LoRaTelemetryPacket) -> str:
    """Deterministic canonical string signed by both ESP32 and backend."""
    return (
        f"{packet.device_id}|{packet.seq}|{packet.timestamp}|{packet.nonce}|"
        f"{packet.dynamic_g:.3f}|{packet.water_distance_cm:.1f}|{packet.rain_adc}|"
        f"{packet.temperature_c:.1f}|{packet.humidity_pct:.1f}|{packet.mq2}|"
        f"{packet.flame_count}|{packet.flame_direction}"
    )


def compute_lora_signature(device_secret: str, packet: LoRaTelemetryPacket) -> str:
    """Compute lowercase 64-char hex HMAC-SHA256 signature for a LoRa telemetry packet."""
    canonical = _canonical_payload(packet).encode("utf-8")
    return hmac.new(
        device_secret.encode("utf-8"),
        canonical,
        hashlib.sha256,
    ).hexdigest()


def _record_security_event(
    *,
    device_id: str,
    client_ip: str,
    event_type: str,
    detail: str,
) -> LoRaSecurityEvent:
    event = LoRaSecurityEvent(
        event_id=f"lsec_{uuid4().hex[:12]}",
        timestamp=_utc_now(),
        device_id=device_id,
        client_ip=client_ip,
        event_type=event_type,
        detail=detail,
    )
    with _lock:
        _audit_events.appendleft(event)
    if event_type != "accepted":
        logger.warning(
            "LoRa security event [%s] device=%s ip=%s: %s",
            event_type,
            device_id,
            client_ip,
            detail,
        )
    try:
        from database import connection as db_conn

        if db_conn.db is not None:
            db_conn.db["lora_security_events"].insert_one(event.model_dump(mode="json"))
    except Exception:
        # Mongo persistence is best-effort and never blocks the anti-DoS path.
        pass
    return event


def _check_rate_limit(
    bucket: dict[str, deque[float]],
    key: str,
    window_seconds: int,
    max_requests: int,
    now_mono: float,
) -> int | None:
    """Return retry_after seconds if rate-limited, else None."""
    if len(bucket) > 1000:
        stale = [k for k, dq in bucket.items() if not dq or now_mono - dq[-1] >= window_seconds]
        for k in stale:
            bucket.pop(k, None)
    dq = bucket[key]
    while dq and now_mono - dq[0] >= window_seconds:
        dq.popleft()
    if len(dq) >= max_requests:
        return max(1, int(window_seconds - (now_mono - dq[0])))
    return None


def _to_device_record(doc: dict[str, Any]) -> LoRaDeviceRecord:
    return LoRaDeviceRecord(
        device_id=doc["device_id"],
        zone_id=doc["zone_id"],
        name=doc["name"],
        status=doc["status"],
        latitude=doc.get("latitude"),
        longitude=doc.get("longitude"),
        last_seq=int(doc.get("last_seq", 0)),
        last_seen_at=doc.get("last_seen_at"),
        failed_auth_count=int(doc.get("failed_auth_count", 0)),
        created_at=doc["created_at"],
    )


def register_device(req: LoRaDeviceRegisterRequest) -> LoRaDeviceProvisionResponse:
    with _lock:
        if req.device_id in _devices:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"LoRa device '{req.device_id}' is already registered.",
            )
        secret = secrets.token_hex(32)  # 256-bit secret
        doc: dict[str, Any] = {
            "device_id": req.device_id,
            "zone_id": req.zone_id,
            "name": req.name.strip(),
            "status": "active",
            "latitude": req.latitude,
            "longitude": req.longitude,
            "device_secret": secret,
            "last_seq": 0,
            "last_seen_at": None,
            "failed_auth_count": 0,
            "created_at": _utc_now(),
        }
        _devices[req.device_id] = doc
        return LoRaDeviceProvisionResponse(
            device=_to_device_record(doc),
            device_secret=secret,
        )


def list_devices() -> list[LoRaDeviceRecord]:
    with _lock:
        return [_to_device_record(doc) for doc in _devices.values()]


def update_device_status(
    device_id: str,
    new_status: DeviceStatus,
    reason: str | None = None,
) -> LoRaDeviceRecord:
    with _lock:
        doc = _devices.get(device_id)
        if doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"LoRa device '{device_id}' not found.",
            )
        doc["status"] = new_status
        if new_status == "active":
            doc["failed_auth_count"] = 0
        _record_security_event(
            device_id=device_id,
            client_ip="admin",
            event_type=f"status_changed_{new_status}",
            detail=reason or f"Device status changed to {new_status}",
        )
        return _to_device_record(doc)


def rotate_device_secret(device_id: str) -> LoRaDeviceProvisionResponse:
    with _lock:
        doc = _devices.get(device_id)
        if doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"LoRa device '{device_id}' not found.",
            )
        new_secret = secrets.token_hex(32)
        doc["device_secret"] = new_secret
        doc["last_seq"] = 0
        doc["failed_auth_count"] = 0
        _seen_nonces.pop(device_id, None)
        _record_security_event(
            device_id=device_id,
            client_ip="admin",
            event_type="secret_rotated",
            detail="Device HMAC secret rotated and replay sequence reset.",
        )
        return LoRaDeviceProvisionResponse(
            device=_to_device_record(doc),
            device_secret=new_secret,
        )


def _evaluate_hazards_and_anomalies(packet: LoRaTelemetryPacket) -> tuple[dict[str, str], list[str]]:
    anomalies: list[str] = []

    # Stuck-sensor / disconnected-MPU6050 fault heuristic (dynamicG == 1.0 when reading 0,0,0)
    if 0.95 <= packet.dynamic_g <= 1.05:
        anomalies.append("possible_mpu6050_disconnect_fault")
    if packet.rain_adc == 0:
        anomalies.append("possible_rain_sensor_short_to_gnd")

    eq_flag = (
        "STRONG"
        if packet.dynamic_g >= 0.07
        else ("LIGHT" if packet.dynamic_g >= 0.05 else "NORMAL")
    )
    flood_flag = (
        "DANGER"
        if packet.water_distance_cm <= 25.0
        else ("WARNING" if packet.water_distance_cm <= 30.0 else "NORMAL")
    )
    fire_flag = (
        "DANGER"
        if (packet.flame_count > 0 or packet.mq2 >= 2800 or packet.temperature_c >= 55.0)
        else ("WARNING" if (packet.mq2 >= 1800 or packet.temperature_c >= 45.0) else "NORMAL")
    )
    rain_flag = (
        "DANGER"
        if packet.rain_adc <= 1600
        else ("WARNING" if packet.rain_adc <= 1800 else "NORMAL")
    )

    return {
        "earthquake": eq_flag,
        "flood": flood_flag,
        "fire": fire_flag,
        "rain": rain_flag,
    }, anomalies


def verify_and_ingest_telemetry(
    packet: LoRaTelemetryPacket,
    *,
    client_ip: str = "unknown",
    now_epoch: int | None = None,
) -> LoRaIngestResponse:
    """Authenticate, anti-replay check, rate-limit, and ingest LoRa telemetry."""
    now_ts = int(time.time()) if now_epoch is None else int(now_epoch)
    now_mono = time.monotonic()
    ip_key = (client_ip or "unknown").strip()

    with _lock:
        # 1. Anti-DoS Rate Limiting (per-IP first, then per-device)
        ip_retry = _check_rate_limit(
            _ip_rate_window, ip_key, IP_RATE_WINDOW_SECONDS, IP_RATE_MAX_PACKETS, now_mono
        )
        if ip_retry is not None:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="rate_limited_ip",
                detail=f"Gateway IP exceeded {IP_RATE_MAX_PACKETS} packets/{IP_RATE_WINDOW_SECONDS}s.",
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Gateway IP rate limit exceeded.",
                headers={"Retry-After": str(ip_retry)},
            )

        dev_retry = _check_rate_limit(
            _device_rate_window,
            packet.device_id,
            DEVICE_RATE_WINDOW_SECONDS,
            DEVICE_RATE_MAX_PACKETS,
            now_mono,
        )
        if dev_retry is not None:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="rate_limited_device",
                detail=f"Device exceeded {DEVICE_RATE_MAX_PACKETS} packets/{DEVICE_RATE_WINDOW_SECONDS}s.",
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Device telemetry rate limit exceeded.",
                headers={"Retry-After": str(dev_retry)},
            )

        _ip_rate_window[ip_key].append(now_mono)
        _device_rate_window[packet.device_id].append(now_mono)

        # 2. Device Registry & Status Check
        doc = _devices.get(packet.device_id)
        if doc is None:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="unknown_device",
                detail="Rejected telemetry from unregistered device_id.",
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unregistered LoRa device.",
            )

        if doc["status"] in {"revoked", "quarantined"}:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type=f"blocked_{doc['status']}",
                detail=f"Rejected telemetry because device is {doc['status']}.",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"LoRa device is {doc['status']} and cannot submit telemetry.",
            )

        # 3. Cryptographic HMAC-SHA256 Signature Verification
        expected_sig = compute_lora_signature(doc["device_secret"], packet)
        if not hmac.compare_digest(expected_sig, packet.signature.lower()):
            doc["failed_auth_count"] = int(doc.get("failed_auth_count", 0)) + 1
            if doc["failed_auth_count"] >= AUTO_QUARANTINE_AUTH_FAILURES:
                doc["status"] = "quarantined"
                _record_security_event(
                    device_id=packet.device_id,
                    client_ip=ip_key,
                    event_type="auto_quarantined",
                    detail=f"Device auto-quarantined after {doc['failed_auth_count']} failed HMAC signatures.",
                )
            else:
                _record_security_event(
                    device_id=packet.device_id,
                    client_ip=ip_key,
                    event_type="invalid_signature",
                    detail="HMAC-SHA256 verification failed (possible spoofing or tampering).",
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid HMAC-SHA256 packet signature.",
            )

        # 4. Anti-Replay: Timestamp Drift Window
        drift = abs(now_ts - packet.timestamp)
        if drift > MAX_TIMESTAMP_DRIFT_SECONDS:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="stale_timestamp",
                detail=f"Timestamp drift {drift}s exceeds allowed ±{MAX_TIMESTAMP_DRIFT_SECONDS}s.",
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Packet timestamp is outside the allowed anti-replay window.",
            )

        # 5. Anti-Replay: Monotonic Sequence & Nonce Cache
        last_seq = int(doc.get("last_seq", 0))
        if packet.seq <= last_seq:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="replay_detected_seq",
                detail=f"Rejected replayed/out-of-order seq={packet.seq} (last_seq={last_seq}).",
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Replayed or out-of-order sequence number.",
            )

        nonces = _seen_nonces[packet.device_id]
        if packet.nonce in nonces:
            _record_security_event(
                device_id=packet.device_id,
                client_ip=ip_key,
                event_type="replay_detected_nonce",
                detail=f"Rejected duplicate nonce={packet.nonce}.",
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Replayed packet nonce.",
            )

        # Commit verified packet state
        nonces.append(packet.nonce)
        doc["last_seq"] = packet.seq
        doc["last_seen_at"] = _utc_now()
        doc["failed_auth_count"] = 0

        hazards, anomalies = _evaluate_hazards_and_anomalies(packet)
        received_at = _utc_now()
        sim = _simulation_flags[packet.device_id]

        _latest_telemetry[packet.device_id] = {
            "device_id": packet.device_id,
            "zone_id": doc["zone_id"],
            "seq": packet.seq,
            "received_at": received_at.isoformat(),
            "telemetry": packet.model_dump(exclude={"signature"}),
            "hazard_flags": hazards,
            "anomalies": anomalies,
        }

        _record_security_event(
            device_id=packet.device_id,
            client_ip=ip_key,
            event_type="accepted",
            detail=f"Verified seq={packet.seq} hazards={hazards}",
        )

        return LoRaIngestResponse(
            accepted=True,
            device_id=packet.device_id,
            zone_id=doc["zone_id"],
            seq=packet.seq,
            received_at=received_at,
            hazard_flags=hazards,
            anomalies=anomalies,
            pump_simulation=sim["pump_simulation"],
            earthquake_simulation=sim["earthquake_simulation"],
        )


def get_latest_telemetry(device_id: str) -> dict[str, Any] | None:
    with _lock:
        return _latest_telemetry.get(device_id)


def list_security_events(limit: int = 50) -> list[LoRaSecurityEvent]:
    with _lock:
        return list(_audit_events)[: max(1, min(limit, MAX_AUDIT_EVENTS))]


def reset_lora_security_state() -> None:
    """Test helper to clear in-memory registries cleanly."""
    with _lock:
        _devices.clear()
        _latest_telemetry.clear()
        _seen_nonces.clear()
        _device_rate_window.clear()
        _ip_rate_window.clear()
        _audit_events.clear()
        _simulation_flags.clear()
