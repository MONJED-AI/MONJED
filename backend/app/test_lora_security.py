"""Attack-simulation security test suite for MONJED LoRa/IoT Gateway."""

from __future__ import annotations

import time
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.lora import LoRaDeviceRegisterRequest, LoRaTelemetryPacket
from app.services import lora_security as sec


@pytest.fixture(autouse=True)
def clean_lora_state():
    sec.reset_lora_security_state()
    yield
    sec.reset_lora_security_state()


def _signed_packet(
    device_id: str,
    secret: str,
    *,
    seq: int = 1,
    timestamp: int | None = None,
    nonce: str | None = None,
    dynamic_g: float = 0.012,
    water_distance_cm: float = 45.0,
    rain_adc: int = 3800,
    temperature_c: float = 27.5,
    humidity_pct: float = 55.0,
    mq2: int = 420,
    flame_count: int = 0,
    flame_direction: str = "NONE",
) -> dict:
    ts = int(time.time()) if timestamp is None else timestamp
    n = nonce or f"nonce{seq:08d}"
    draft = LoRaTelemetryPacket(
        device_id=device_id,
        seq=seq,
        timestamp=ts,
        nonce=n,
        signature="0" * 64,
        dynamic_g=dynamic_g,
        water_distance_cm=water_distance_cm,
        rain_adc=rain_adc,
        temperature_c=temperature_c,
        humidity_pct=humidity_pct,
        mq2=mq2,
        flame_count=flame_count,
        flame_direction=flame_direction,
    )
    sig = sec.compute_lora_signature(secret, draft)
    data = draft.model_dump()
    data["signature"] = sig
    return data


def test_valid_signed_packet_accepted():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1, water_distance_cm=22.0)
    res = client.post("/lora/ingest", json=pkt)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["accepted"] is True
    assert body["hazard_flags"]["flood"] == "DANGER"
    assert body["seq"] == 1


def test_tampered_sensor_value_rejected_with_401():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1, water_distance_cm=45.0)
    # Attacker alters water distance to forge a flood after signing
    pkt["water_distance_cm"] = 5.0
    res = client.post("/lora/ingest", json=pkt)
    assert res.status_code == 401


def test_unregistered_device_rejected_with_401():
    client = TestClient(app)
    pkt = _signed_packet("ROGUE-NODE-99", "a" * 64, seq=1)
    res = client.post("/lora/ingest", json=pkt)
    assert res.status_code == 401


def test_replay_attack_same_sequence_and_nonce_rejected_with_409():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    pkt1 = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=5, nonce="abc12345")
    assert client.post("/lora/ingest", json=pkt1).status_code == 200

    # Exact replay -> 409
    assert client.post("/lora/ingest", json=pkt1).status_code == 409

    # Older seq with new signature -> 409
    pkt_old = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=4, nonce="xyz98765")
    assert client.post("/lora/ingest", json=pkt_old).status_code == 409

    # Higher seq but reused nonce -> 409
    pkt_reused_nonce = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=6, nonce="abc12345")
    assert client.post("/lora/ingest", json=pkt_reused_nonce).status_code == 409


def test_stale_timestamp_attack_rejected_with_409():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    old_ts = int(time.time()) - 300
    pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1, timestamp=old_ts)
    assert client.post("/lora/ingest", json=pkt).status_code == 409


def test_dos_flooding_rate_limit_triggers_429():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    statuses = []
    for i in range(1, sec.DEVICE_RATE_MAX_PACKETS + 3):
        pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=i)
        statuses.append(client.post("/lora/ingest", json=pkt).status_code)

    assert statuses[: sec.DEVICE_RATE_MAX_PACKETS] == [200] * sec.DEVICE_RATE_MAX_PACKETS
    assert 429 in statuses[sec.DEVICE_RATE_MAX_PACKETS :]


def test_admin_kill_switch_revoked_and_quarantined_blocks_device():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    sec.update_device_status("MONJED-NODE-01", "revoked", reason="Physical tampering suspected")
    pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1)
    assert client.post("/lora/ingest", json=pkt).status_code == 403


def test_secret_rotation_invalidates_old_key():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    old_secret = prov.device_secret
    rotated = sec.rotate_device_secret("MONJED-NODE-01")
    assert rotated.device_secret != old_secret

    old_pkt = _signed_packet("MONJED-NODE-01", old_secret, seq=1)
    assert client.post("/lora/ingest", json=old_pkt).status_code == 401

    new_pkt = _signed_packet("MONJED-NODE-01", rotated.device_secret, seq=1)
    assert client.post("/lora/ingest", json=new_pkt).status_code == 200


def test_auto_quarantine_after_repeated_spoofing_attempts():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    bad_pkt = _signed_packet("MONJED-NODE-01", "f" * 64, seq=1)
    for _ in range(sec.AUTO_QUARANTINE_AUTH_FAILURES):
        assert client.post("/lora/ingest", json=bad_pkt).status_code == 401

    # Now even a legitimately signed packet is blocked (403) until admin clears quarantine
    good_pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1)
    assert client.post("/lora/ingest", json=good_pkt).status_code == 403


def test_mpu6050_disconnect_anomaly_flagged():
    prov = sec.register_device(LoRaDeviceRegisterRequest(device_id="MONJED-NODE-01", zone_id="KE"))
    client = TestClient(app)

    pkt = _signed_packet("MONJED-NODE-01", prov.device_secret, seq=1, dynamic_g=1.0)
    res = client.post("/lora/ingest", json=pkt)
    assert res.status_code == 200
    assert "possible_mpu6050_disconnect_fault" in res.json()["anomalies"]


def test_admin_device_management_endpoints_require_auth():
    client = TestClient(app)
    assert client.get("/lora/devices").status_code == 401
    assert client.get("/lora/security-events").status_code == 401
    assert client.post("/lora/devices", json={"device_id": "N1", "zone_id": "KE"}).status_code == 401
