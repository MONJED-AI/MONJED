"""Pydantic schemas for authenticated LoRa/IoT gateway telemetry and device management."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


DeviceStatus = Literal["active", "quarantined", "revoked"]
FlameDirection = Literal["NONE", "CENTER", "MID-RIGHT", "RIGHT", "LEFT", "WIDE"]


class LoRaDeviceRegisterRequest(BaseModel):
    device_id: str = Field(
        ...,
        min_length=3,
        max_length=64,
        pattern=r"^[A-Za-z0-9_-]+$",
        description="Unique field node identifier (e.g. MONJED-NODE-01).",
    )
    zone_id: str = Field(..., min_length=2, max_length=32)
    name: str = Field(default="MONJED LoRa Field Node", min_length=2, max_length=100)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("zone_id", mode="before")
    @classmethod
    def _normalize_zone(cls, value: str) -> str:
        return str(value).strip().upper()


class LoRaDeviceRecord(BaseModel):
    device_id: str
    zone_id: str
    name: str
    status: DeviceStatus = "active"
    latitude: float | None = None
    longitude: float | None = None
    last_seq: int = 0
    last_seen_at: datetime | None = None
    failed_auth_count: int = 0
    created_at: datetime


class LoRaDeviceProvisionResponse(BaseModel):
    device: LoRaDeviceRecord
    device_secret: str = Field(
        ...,
        description="256-bit hex secret. Shown once — store securely on the ESP32 node.",
    )


class LoRaDeviceStatusUpdate(BaseModel):
    status: DeviceStatus
    reason: str | None = Field(default=None, max_length=240)


class LoRaTelemetryPacket(BaseModel):
    device_id: str = Field(..., min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    seq: int = Field(..., ge=1, le=2_147_483_647)
    timestamp: int = Field(..., ge=1_600_000_000, le=4_102_444_800)
    nonce: str = Field(..., min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    signature: str = Field(..., min_length=64, max_length=64, pattern=r"^[0-9a-fA-F]{64}$")

    dynamic_g: float = Field(..., ge=0.0, le=20.0)
    water_distance_cm: float = Field(..., ge=0.0, le=500.0)
    rain_adc: int = Field(..., ge=0, le=4095)
    temperature_c: float = Field(..., ge=-40.0, le=125.0)
    humidity_pct: float = Field(..., ge=0.0, le=100.0)
    mq2: int = Field(..., ge=0, le=4095)
    flame_count: int = Field(..., ge=0, le=5)
    flame_direction: FlameDirection = "NONE"


class LoRaIngestResponse(BaseModel):
    accepted: bool = True
    device_id: str
    zone_id: str
    seq: int
    received_at: datetime
    hazard_flags: dict[str, str]
    anomalies: list[str] = Field(default_factory=list)
    pump_simulation: bool = False
    earthquake_simulation: bool = False


class LoRaEncryptedEnvelope(BaseModel):
    """Encrypt-then-MAC (AES-256-CTR + HMAC-SHA256) LoRa/IoT packet envelope."""
    device_id: str = Field(..., min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    seq: int = Field(..., ge=1, le=2_147_483_647)
    timestamp: int = Field(..., ge=1_600_000_000, le=4_102_444_800)
    iv: str = Field(..., min_length=32, max_length=32, pattern=r"^[0-9a-fA-F]{32}$")
    ciphertext: str = Field(..., min_length=2, max_length=4096, pattern=r"^[0-9a-fA-F]+$")
    mac: str = Field(..., min_length=64, max_length=64, pattern=r"^[0-9a-fA-F]{64}$")


class LoRaSecurityEvent(BaseModel):
    event_id: str
    timestamp: datetime
    device_id: str
    client_ip: str
    event_type: str
    detail: str


class LoRaSecurityOverview(BaseModel):
    threat_level: Literal["green", "elevated", "under_attack"]
    total_devices: int
    active_devices: int
    quarantined_devices: int
    revoked_devices: int
    silent_or_jammed_devices: list[str] = Field(default_factory=list)
    total_accepted_packets: int
    blocked_spoofing_attempts: int
    blocked_replay_attempts: int
    blocked_dos_attempts: int
    encryption_mode: str = "AES-256-CTR + HMAC-SHA256 (Encrypt-then-MAC)"


AttackScenario = Literal[
    "hmac_spoofing",
    "ciphertext_tampering",
    "replay_attack",
    "dos_burst",
    "legitimate_encrypted",
]

HazardPreset = Literal["normal", "flood_warning", "earthquake", "fire"]


class LoRaAttackSimulationRequest(BaseModel):
    device_id: str = Field(..., min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    scenario: AttackScenario
    hazard_preset: HazardPreset = "flood_warning"
    burst_count: int = Field(default=25, ge=21, le=35)
    reset_rate_window_after: bool = True


class LoRaAttackSimulationResponse(BaseModel):
    simulation_id: str
    scenario: AttackScenario
    device_id: str
    zone_id: str
    simulated_at: datetime
    attack_blocked: bool
    http_status: int
    verdict: str
    defense_layer: str
    detail: str
    packets_sent: int
    packets_accepted: int
    packets_blocked: int
    packet_preview: dict[str, Any]
    ingest_result: LoRaIngestResponse | None = None
    updated_device: LoRaDeviceRecord
    updated_overview: LoRaSecurityOverview
    generated_events: list[LoRaSecurityEvent]
