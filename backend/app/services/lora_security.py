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
import json
import logging
import secrets
import threading
import time
from typing import Any
from uuid import uuid4

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from fastapi import HTTPException, status

from app.schemas.lora import (
    DeviceStatus,
    LoRaAttackSimulationRequest,
    LoRaAttackSimulationResponse,
    LoRaDeviceProvisionResponse,
    LoRaDeviceRecord,
    LoRaDeviceRegisterRequest,
    LoRaEncryptedEnvelope,
    LoRaIngestResponse,
    LoRaSecurityEvent,
    LoRaSecurityOverview,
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
HEARTBEAT_SILENCE_SECONDS = 180

_lock = threading.RLock()
_devices: dict[str, dict[str, Any]] = {}
_latest_telemetry: dict[str, dict[str, Any]] = {}
_seen_nonces: dict[str, deque[str]] = defaultdict(lambda: deque(maxlen=MAX_NONCES_PER_DEVICE))
_device_rate_window: dict[str, deque[float]] = defaultdict(deque)
_ip_rate_window: dict[str, deque[float]] = defaultdict(deque)
_audit_events: deque[LoRaSecurityEvent] = deque(maxlen=MAX_AUDIT_EVENTS)
_security_counters: dict[str, int] = {
    "accepted": 0,
    "spoofing": 0,
    "replay": 0,
    "dos": 0,
}
_admin_sim_rate_window: dict[str, deque[float]] = defaultdict(deque)
_ADMIN_SIM_RATE_MAX = 20
_ADMIN_SIM_RATE_WINDOW = 60

_HAZARD_PRESETS: dict[str, dict[str, Any]] = {
    "normal": {
        "dynamic_g": 0.012,
        "water_distance_cm": 118.5,
        "rain_adc": 3400,
        "temperature_c": 26.4,
        "humidity_pct": 54.0,
        "mq2": 420,
        "flame_count": 0,
        "flame_direction": "NONE",
    },
    "flood_warning": {
        "dynamic_g": 0.015,
        "water_distance_cm": 18.2,
        "rain_adc": 1280,
        "temperature_c": 22.1,
        "humidity_pct": 91.5,
        "mq2": 390,
        "flame_count": 0,
        "flame_direction": "NONE",
    },
    "earthquake": {
        "dynamic_g": 0.145,
        "water_distance_cm": 112.0,
        "rain_adc": 3250,
        "temperature_c": 25.0,
        "humidity_pct": 52.0,
        "mq2": 460,
        "flame_count": 0,
        "flame_direction": "NONE",
    },
    "fire": {
        "dynamic_g": 0.018,
        "water_distance_cm": 130.0,
        "rain_adc": 3600,
        "temperature_c": 64.5,
        "humidity_pct": 21.0,
        "mq2": 3250,
        "flame_count": 2,
        "flame_direction": "CENTER",
    },
}

_simulation_flags: dict[str, dict[str, bool]] = defaultdict(
    lambda: {"pump_simulation": False, "earthquake_simulation": False}
)


def _derive_subkeys(device_secret: str) -> tuple[bytes, bytes]:
    """Derive independent 256-bit AES encryption key and HMAC key from device_secret."""
    enc_key = hashlib.sha256(f"enc:{device_secret}".encode("utf-8")).digest()
    mac_key = hashlib.sha256(f"mac:{device_secret}".encode("utf-8")).digest()
    return enc_key, mac_key


def encrypt_lora_envelope(
    *,
    device_id: str,
    device_secret: str,
    seq: int,
    timestamp: int,
    sensor_payload: dict[str, Any],
    iv_hex: str | None = None,
) -> LoRaEncryptedEnvelope:
    """Encrypt sensor JSON using AES-256-CTR and authenticate via Encrypt-then-MAC HMAC-SHA256."""
    enc_key, mac_key = _derive_subkeys(device_secret)
    iv = bytes.fromhex(iv_hex) if iv_hex else secrets.token_bytes(16)
    plaintext = json.dumps(sensor_payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    cipher = Cipher(algorithms.AES(enc_key), modes.CTR(iv))
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(plaintext) + encryptor.finalize()
    ct_hex = ciphertext.hex()
    iv_str = iv.hex()
    mac_input = f"{device_id}|{seq}|{timestamp}|{iv_str}|{ct_hex}".encode("utf-8")
    mac = hmac.new(mac_key, mac_input, hashlib.sha256).hexdigest()
    return LoRaEncryptedEnvelope(
        device_id=device_id,
        seq=seq,
        timestamp=timestamp,
        iv=iv_str,
        ciphertext=ct_hex,
        mac=mac,
    )


def verify_and_decrypt_envelope(
    envelope: LoRaEncryptedEnvelope,
    *,
    client_ip: str = "unknown",
    now_epoch: int | None = None,
) -> LoRaIngestResponse:
    """Verify Encrypt-then-MAC (HMAC-SHA256), decrypt AES-256-CTR payload, and ingest."""
    now_ts = int(time.time()) if now_epoch is None else int(now_epoch)
    now_mono = time.monotonic()
    ip_key = (client_ip or "unknown").strip()

    with _lock:
        # Enforce gateway IP rate-limit BEFORE MAC verification to stop unauthenticated CPU/audit floods.
        ip_retry = _check_rate_limit(
            _ip_rate_window, ip_key, IP_RATE_WINDOW_SECONDS, IP_RATE_MAX_PACKETS, now_mono
        )
        if ip_retry is not None:
            _security_counters["dos"] += 1
            _record_security_event(
                device_id=envelope.device_id,
                client_ip=ip_key,
                event_type="rate_limited_ip",
                detail=f"Gateway IP exceeded {IP_RATE_MAX_PACKETS} encrypted packets/{IP_RATE_WINDOW_SECONDS}s.",
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Gateway IP rate limit exceeded.",
                headers={"Retry-After": str(ip_retry)},
            )
        _ip_rate_window[ip_key].append(now_mono)

        doc = _devices.get(envelope.device_id)
        if doc is None:
            _security_counters["spoofing"] += 1
            _record_security_event(
                device_id=envelope.device_id,
                client_ip=ip_key,
                event_type="unknown_device",
                detail="Rejected encrypted envelope from unregistered device_id.",
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unregistered LoRa device.",
            )

        if doc["status"] in {"revoked", "quarantined"}:
            _record_security_event(
                device_id=envelope.device_id,
                client_ip=ip_key,
                event_type=f"blocked_{doc['status']}",
                detail=f"Rejected encrypted envelope because device is {doc['status']}.",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"LoRa device is {doc['status']} and cannot submit telemetry.",
            )

        enc_key, mac_key = _derive_subkeys(doc["device_secret"])
        mac_input = (
            f"{envelope.device_id}|{envelope.seq}|{envelope.timestamp}|"
            f"{envelope.iv.lower()}|{envelope.ciphertext.lower()}"
        ).encode("utf-8")
        expected_mac = hmac.new(mac_key, mac_input, hashlib.sha256).hexdigest()

        # Always verify MAC BEFORE decrypting (Encrypt-then-MAC prevents chosen-ciphertext attacks)
        if not hmac.compare_digest(expected_mac, envelope.mac.lower()):
            _security_counters["spoofing"] += 1
            doc["failed_auth_count"] = int(doc.get("failed_auth_count", 0)) + 1
            if doc["failed_auth_count"] >= AUTO_QUARANTINE_AUTH_FAILURES:
                doc["status"] = "quarantined"
                _record_security_event(
                    device_id=envelope.device_id,
                    client_ip=ip_key,
                    event_type="auto_quarantined",
                    detail=f"Device auto-quarantined after {doc['failed_auth_count']} failed encrypted MAC checks.",
                )
            else:
                _record_security_event(
                    device_id=envelope.device_id,
                    client_ip=ip_key,
                    event_type="invalid_encrypted_mac",
                    detail="Encrypt-then-MAC verification failed before decryption.",
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid encrypted packet MAC.",
            )

        _SENSOR_KEYS = {
            "dynamic_g",
            "water_distance_cm",
            "rain_adc",
            "temperature_c",
            "humidity_pct",
            "mq2",
            "flame_count",
            "flame_direction",
        }
        try:
            iv = bytes.fromhex(envelope.iv)
            ct = bytes.fromhex(envelope.ciphertext)
            cipher = Cipher(algorithms.AES(enc_key), modes.CTR(iv))
            decryptor = cipher.decryptor()
            plaintext = decryptor.update(ct) + decryptor.finalize()
            sensor_data = json.loads(plaintext.decode("utf-8"))
            if not isinstance(sensor_data, dict):
                raise ValueError("decrypted payload must be a JSON object")
            clean_sensors = {k: v for k, v in sensor_data.items() if k in _SENSOR_KEYS}
            draft = LoRaTelemetryPacket(
                device_id=envelope.device_id,
                seq=envelope.seq,
                timestamp=envelope.timestamp,
                nonce=envelope.iv.lower(),
                signature="0" * 64,
                **clean_sensors,
            )
            signed = draft.model_copy(
                update={"signature": compute_lora_signature(doc["device_secret"], draft)}
            )
        except Exception as exc:
            _security_counters["spoofing"] += 1
            _record_security_event(
                device_id=envelope.device_id,
                client_ip=ip_key,
                event_type="decryption_error",
                detail=f"Failed to decode decrypted payload: {type(exc).__name__}",
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Malformed encrypted telemetry payload.",
            ) from exc

    return verify_and_ingest_telemetry(
        signed,
        client_ip=client_ip,
        now_epoch=now_ts,
        _skip_ip_rate_check=True,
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
    _skip_ip_rate_check: bool = False,
) -> LoRaIngestResponse:
    """Authenticate, anti-replay check, rate-limit, and ingest LoRa telemetry."""
    now_ts = int(time.time()) if now_epoch is None else int(now_epoch)
    now_mono = time.monotonic()
    ip_key = (client_ip or "unknown").strip()

    with _lock:
        # 1. Anti-DoS IP Rate Limiting (pre-auth guard)
        if not _skip_ip_rate_check:
            ip_retry = _check_rate_limit(
                _ip_rate_window, ip_key, IP_RATE_WINDOW_SECONDS, IP_RATE_MAX_PACKETS, now_mono
            )
            if ip_retry is not None:
                _security_counters["dos"] += 1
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
            _ip_rate_window[ip_key].append(now_mono)

        # 2. Device Registry & Status Check
        doc = _devices.get(packet.device_id)
        if doc is None:
            _security_counters["spoofing"] += 1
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
            _security_counters["spoofing"] += 1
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

        # 3b. Per-Device Anti-DoS Rate Limiting (only after HMAC proves authentic device)
        dev_retry = _check_rate_limit(
            _device_rate_window,
            packet.device_id,
            DEVICE_RATE_WINDOW_SECONDS,
            DEVICE_RATE_MAX_PACKETS,
            now_mono,
        )
        if dev_retry is not None:
            _security_counters["dos"] += 1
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
        _device_rate_window[packet.device_id].append(now_mono)

        # 4. Anti-Replay: Timestamp Drift Window
        drift = abs(now_ts - packet.timestamp)
        if drift > MAX_TIMESTAMP_DRIFT_SECONDS:
            _security_counters["replay"] += 1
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
            _security_counters["replay"] += 1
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
            _security_counters["replay"] += 1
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

        # Byzantine / Cross-Node Consensus Check within the same zone
        peer_states = [
            entry
            for dev_id, entry in _latest_telemetry.items()
            if dev_id != packet.device_id and entry.get("zone_id") == doc["zone_id"]
        ]
        if hazards["flood"] == "DANGER" and len(peer_states) >= 1:
            if all(p.get("hazard_flags", {}).get("flood") == "NORMAL" for p in peer_states):
                anomalies.append("single_node_flood_consensus_mismatch")
        if hazards["earthquake"] == "STRONG" and len(peer_states) >= 1:
            if all(p.get("hazard_flags", {}).get("earthquake") == "NORMAL" for p in peer_states):
                anomalies.append("single_node_earthquake_consensus_mismatch")

        _security_counters["accepted"] += 1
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


def get_security_overview(*, now: datetime | None = None) -> LoRaSecurityOverview:
    current = now or _utc_now()
    with _lock:
        active = 0
        quarantined = 0
        revoked = 0
        silent: list[str] = []
        for dev_id, doc in _devices.items():
            st = doc["status"]
            if st == "active":
                active += 1
                last_seen = doc.get("last_seen_at")
                if isinstance(last_seen, datetime):
                    if (current - last_seen).total_seconds() > HEARTBEAT_SILENCE_SECONDS:
                        silent.append(dev_id)
            elif st == "quarantined":
                quarantined += 1
            elif st == "revoked":
                revoked += 1

        attacks = (
            _security_counters["spoofing"]
            + _security_counters["replay"]
            + _security_counters["dos"]
        )
        if attacks >= 10 or quarantined > 0:
            threat_level = "under_attack"
        elif attacks > 0 or len(silent) > 0:
            threat_level = "elevated"
        else:
            threat_level = "green"

        return LoRaSecurityOverview(
            threat_level=threat_level,
            total_devices=len(_devices),
            active_devices=active,
            quarantined_devices=quarantined,
            revoked_devices=revoked,
            silent_or_jammed_devices=silent,
            total_accepted_packets=_security_counters["accepted"],
            blocked_spoofing_attempts=_security_counters["spoofing"],
            blocked_replay_attempts=_security_counters["replay"],
            blocked_dos_attempts=_security_counters["dos"],
        )


def simulate_attack(
    req: LoRaAttackSimulationRequest,
    *,
    actor_id: str = "admin",
) -> LoRaAttackSimulationResponse:
    """Run a safe, admin-authorized cyberattack simulation through the real LoRa verifier."""
    now_mono = time.monotonic()
    now_ts = int(time.time())
    attack_ip = "198.51.100.42"
    legit_ip = "10.255.0.10"

    with _lock:
        retry = _check_rate_limit(
            _admin_sim_rate_window,
            actor_id,
            _ADMIN_SIM_RATE_WINDOW,
            _ADMIN_SIM_RATE_MAX,
            now_mono,
        )
        if retry is not None:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Simulation rate limit exceeded. Wait briefly before running more drills.",
                headers={"Retry-After": str(retry)},
            )
        _admin_sim_rate_window[actor_id].append(now_mono)

        doc = _devices.get(req.device_id)
        if doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"LoRa device '{req.device_id}' not found.",
            )

        prev_event_id = _audit_events[0].event_id if _audit_events else None
        # Snapshot live operational state so attack drills NEVER desync/quarantine real physical ESP32 nodes.
        saved_last_seq = int(doc.get("last_seq", 0))
        saved_failed_auth = int(doc.get("failed_auth_count", 0))
        saved_status = doc["status"]
        saved_last_seen = doc.get("last_seen_at")
        saved_telemetry = _latest_telemetry.get(req.device_id)
        saved_nonces = deque(_seen_nonces[req.device_id], maxlen=MAX_NONCES_PER_DEVICE)
        saved_dev_rate = deque(_device_rate_window[req.device_id])
        saved_ip_rate = deque(_ip_rate_window[attack_ip])

        sensor_data = dict(_HAZARD_PRESETS[req.hazard_preset])
        device_secret = str(doc["device_secret"])
        zone_id = str(doc["zone_id"])

        packets_sent = 0
        packets_accepted = 0
        packets_blocked = 0
        http_status = 200
        attack_blocked = False
        verdict = "ACCEPTED_ENCRYPTED_TELEMETRY"
        defense_layer = "AES-256-CTR + HMAC-SHA256 + Anti-Replay"
        detail = ""
        ingest_result: LoRaIngestResponse | None = None
        packet_preview: dict[str, Any] = {}

        if req.scenario == "hmac_spoofing":
            seq = int(doc.get("last_seq", 0)) + 1
            nonce = f"simspoof{secrets.token_hex(4)}"
            draft = LoRaTelemetryPacket(
                device_id=req.device_id,
                seq=seq,
                timestamp=now_ts,
                nonce=nonce,
                signature="0" * 64,
                **sensor_data,
            )
            valid_sig = compute_lora_signature(device_secret, draft)
            tampered = draft.model_copy(
                update={"water_distance_cm": 4.2, "signature": valid_sig}
            )
            packet_preview = {
                "mode": "hmac_authenticated",
                "seq": seq,
                "timestamp": now_ts,
                "nonce": nonce,
                "tampered_field": "water_distance_cm: forged -> 4.2cm after signing",
                "signature_prefix": f"{valid_sig[:16]}...",
            }
            packets_sent = 1
            try:
                ingest_result = verify_and_ingest_telemetry(
                    tampered, client_ip=attack_ip, now_epoch=now_ts
                )
                packets_accepted = 1
                detail = "Unexpectedly accepted tampered packet."
            except HTTPException as exc:
                http_status = exc.status_code
                packets_blocked = 1
                attack_blocked = True
                verdict = (
                    "BLOCKED_DEVICE_QUARANTINED"
                    if http_status == 403
                    else "BLOCKED_INVALID_HMAC"
                )
                defense_layer = "Layer 1: 256-bit HMAC-SHA256 Signature Check"
                detail = str(exc.detail)

        elif req.scenario == "ciphertext_tampering":
            seq = int(doc.get("last_seq", 0)) + 1
            env = encrypt_lora_envelope(
                device_id=req.device_id,
                device_secret=device_secret,
                seq=seq,
                timestamp=now_ts,
                sensor_payload=sensor_data,
            )
            flipped_first = "0" if env.ciphertext[0].lower() != "0" else "f"
            tampered_ct = flipped_first + env.ciphertext[1:]
            tampered_env = env.model_copy(update={"ciphertext": tampered_ct})
            packet_preview = {
                "mode": "aes_256_ctr_encrypt_then_mac",
                "seq": seq,
                "timestamp": now_ts,
                "iv": env.iv,
                "ciphertext_preview": f"{tampered_ct[:32]}...",
                "mac_preview": f"{env.mac[:16]}...",
                "tampered_field": "ciphertext bit-flip (rejected before AES decrypt)",
            }
            packets_sent = 1
            try:
                ingest_result = verify_and_decrypt_envelope(
                    tampered_env, client_ip=attack_ip, now_epoch=now_ts
                )
                packets_accepted = 1
                detail = "Unexpectedly accepted tampered ciphertext."
            except HTTPException as exc:
                http_status = exc.status_code
                packets_blocked = 1
                attack_blocked = True
                verdict = (
                    "BLOCKED_DEVICE_QUARANTINED"
                    if http_status == 403
                    else "BLOCKED_ENCRYPT_THEN_MAC"
                )
                defense_layer = "Layer 1: Encrypt-then-MAC (Pre-Decryption Auth)"
                detail = str(exc.detail)

        elif req.scenario == "replay_attack":
            if int(doc.get("last_seq", 0)) == 0 and doc["status"] == "active":
                prime_nonce = f"simbase{secrets.token_hex(4)}"
                prime_draft = LoRaTelemetryPacket(
                    device_id=req.device_id,
                    seq=1,
                    timestamp=now_ts,
                    nonce=prime_nonce,
                    signature="0" * 64,
                    **sensor_data,
                )
                prime_pkt = prime_draft.model_copy(
                    update={"signature": compute_lora_signature(device_secret, prime_draft)}
                )
                try:
                    verify_and_ingest_telemetry(
                        prime_pkt, client_ip=legit_ip, now_epoch=now_ts
                    )
                except HTTPException:
                    pass
            replayed_seq = max(1, int(doc.get("last_seq", 1)))
            existing_nonces = _seen_nonces.get(req.device_id)
            replayed_nonce = (
                existing_nonces[-1]
                if existing_nonces
                else f"simrep{secrets.token_hex(4)}"
            )
            rep_draft = LoRaTelemetryPacket(
                device_id=req.device_id,
                seq=replayed_seq,
                timestamp=now_ts,
                nonce=replayed_nonce,
                signature="0" * 64,
                **sensor_data,
            )
            rep_sig = compute_lora_signature(device_secret, rep_draft)
            rep_pkt = rep_draft.model_copy(update={"signature": rep_sig})
            packet_preview = {
                "mode": "anti_replay_check",
                "seq": replayed_seq,
                "last_accepted_seq": int(doc.get("last_seq", 0)),
                "timestamp": now_ts,
                "nonce": replayed_nonce,
                "signature_prefix": f"{rep_sig[:16]}...",
            }
            packets_sent = 1
            try:
                ingest_result = verify_and_ingest_telemetry(
                    rep_pkt, client_ip=attack_ip, now_epoch=now_ts
                )
                packets_accepted = 1
                detail = "Unexpectedly accepted replayed sequence."
            except HTTPException as exc:
                http_status = exc.status_code
                packets_blocked = 1
                attack_blocked = True
                verdict = (
                    "BLOCKED_DEVICE_QUARANTINED"
                    if http_status == 403
                    else "BLOCKED_REPLAY_SEQ"
                )
                defense_layer = "Layer 2: Monotonic Sequence & Nonce Anti-Replay"
                detail = str(exc.detail)

        elif req.scenario == "dos_burst":
            prev_dev_len = len(_device_rate_window[req.device_id])
            prev_ip_len = len(_ip_rate_window[attack_ip])
            burst = req.burst_count
            last_exc_status = 200
            last_exc_detail = ""
            start_seq = int(doc.get("last_seq", 0)) + 1
            for offset in range(burst):
                packets_sent += 1
                seq = int(doc.get("last_seq", 0)) + 1
                nonce = f"simdos{offset:02d}{secrets.token_hex(3)}"
                draft = LoRaTelemetryPacket(
                    device_id=req.device_id,
                    seq=seq,
                    timestamp=now_ts,
                    nonce=nonce,
                    signature="0" * 64,
                    **sensor_data,
                )
                pkt = draft.model_copy(
                    update={"signature": compute_lora_signature(device_secret, draft)}
                )
                try:
                    verify_and_ingest_telemetry(
                        pkt, client_ip=attack_ip, now_epoch=now_ts
                    )
                    packets_accepted += 1
                except HTTPException as exc:
                    packets_blocked += 1
                    last_exc_status = exc.status_code
                    last_exc_detail = str(exc.detail)
            if req.reset_rate_window_after:
                while len(_device_rate_window[req.device_id]) > prev_dev_len:
                    _device_rate_window[req.device_id].pop()
                while len(_ip_rate_window[attack_ip]) > prev_ip_len:
                    _ip_rate_window[attack_ip].pop()
            http_status = last_exc_status if packets_blocked > 0 else 200
            attack_blocked = packets_blocked > 0
            verdict = (
                "BLOCKED_DEVICE_QUARANTINED"
                if http_status == 403
                else "BLOCKED_DOS_RATE_LIMIT"
            )
            defense_layer = f"Layer 3: Dual Sliding-Window Anti-DoS ({DEVICE_RATE_MAX_PACKETS} pkt/{DEVICE_RATE_WINDOW_SECONDS}s)"
            detail = (
                f"Blocked {packets_blocked}/{packets_sent} flood packets ({last_exc_detail})."
                if packets_blocked > 0
                else "Burst completed without hitting rate limit."
            )
            packet_preview = {
                "mode": "dos_burst_drill",
                "burst_count": burst,
                "start_seq": start_seq,
                "rate_limit_cap": f"{DEVICE_RATE_MAX_PACKETS} packets / {DEVICE_RATE_WINDOW_SECONDS}s",
                "synthetic_attacker_ip": attack_ip,
            }

        else:  # legitimate_encrypted
            seq = int(doc.get("last_seq", 0)) + 1
            env = encrypt_lora_envelope(
                device_id=req.device_id,
                device_secret=device_secret,
                seq=seq,
                timestamp=now_ts,
                sensor_payload=sensor_data,
            )
            packet_preview = {
                "mode": "aes_256_ctr_encrypt_then_mac",
                "hazard_preset": req.hazard_preset,
                "seq": seq,
                "timestamp": now_ts,
                "iv": env.iv,
                "ciphertext_preview": f"{env.ciphertext[:32]}...",
                "mac_preview": f"{env.mac[:16]}...",
            }
            packets_sent = 1
            try:
                ingest_result = verify_and_decrypt_envelope(
                    env, client_ip=legit_ip, now_epoch=now_ts
                )
                packets_accepted = 1
                http_status = 200
                attack_blocked = False
                verdict = "ACCEPTED_ENCRYPTED_TELEMETRY"
                defense_layer = "Full Stack Verified (AES-256-CTR + HMAC + Anti-Replay)"
                detail = f"Decrypted & verified seq={seq} (hazards={ingest_result.hazard_flags})."
            except HTTPException as exc:
                http_status = exc.status_code
                packets_blocked = 1
                attack_blocked = True
                verdict = (
                    "BLOCKED_DEVICE_QUARANTINED"
                    if http_status == 403
                    else "BLOCKED_TELEMETRY"
                )
                defense_layer = "Layer 4: Device Governance Kill-Switch"
                detail = str(exc.detail)

        # Restore operational node state for attack drills so physical hardware never desyncs or quarantines.
        if req.scenario != "legitimate_encrypted":
            doc["last_seq"] = saved_last_seq
            doc["failed_auth_count"] = saved_failed_auth
            doc["status"] = saved_status
            doc["last_seen_at"] = saved_last_seen
            _seen_nonces[req.device_id] = saved_nonces
            if saved_telemetry is None:
                _latest_telemetry.pop(req.device_id, None)
            else:
                _latest_telemetry[req.device_id] = saved_telemetry
            if req.reset_rate_window_after:
                _device_rate_window[req.device_id] = saved_dev_rate
                _ip_rate_window[attack_ip] = saved_ip_rate

        generated: list[LoRaSecurityEvent] = []
        for ev in _audit_events:
            if prev_event_id is not None and ev.event_id == prev_event_id:
                break
            generated.append(ev)
            if len(generated) >= 15:
                break

        return LoRaAttackSimulationResponse(
            simulation_id=f"sim_{uuid4().hex[:10]}",
            scenario=req.scenario,
            device_id=req.device_id,
            zone_id=zone_id,
            simulated_at=_utc_now(),
            attack_blocked=attack_blocked,
            http_status=http_status,
            verdict=verdict,
            defense_layer=defense_layer,
            detail=detail,
            packets_sent=packets_sent,
            packets_accepted=packets_accepted,
            packets_blocked=packets_blocked,
            packet_preview=packet_preview,
            ingest_result=ingest_result,
            updated_device=_to_device_record(doc),
            updated_overview=get_security_overview(),
            generated_events=generated,
        )


def reset_lora_security_state() -> None:
    """Test helper to clear in-memory registries cleanly."""
    with _lock:
        _devices.clear()
        _latest_telemetry.clear()
        _seen_nonces.clear()
        _device_rate_window.clear()
        _ip_rate_window.clear()
        _admin_sim_rate_window.clear()
        _audit_events.clear()
        _simulation_flags.clear()
        for k in _security_counters:
            _security_counters[k] = 0
