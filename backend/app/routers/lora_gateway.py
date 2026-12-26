"""Authenticated LoRa / IoT Field Gateway Router.

Prefix: /lora
"""

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.schemas.lora import (
    LoRaAttackSimulationRequest,
    LoRaAttackSimulationResponse,
    LoRaDeviceProvisionResponse,
    LoRaDeviceRecord,
    LoRaDeviceRegisterRequest,
    LoRaDeviceStatusUpdate,
    LoRaEncryptedEnvelope,
    LoRaIngestResponse,
    LoRaSecurityEvent,
    LoRaSecurityOverview,
    LoRaTelemetryPacket,
)
from app.services import lora_security as security
from app.services.auth_service import require_roles
from app.services.rate_limiter import extract_client_ip


router = APIRouter(prefix="/lora", tags=["LoRa IoT Security Gateway"])
_admin_only = [Depends(require_roles("admin"))]


@router.post("/ingest", response_model=LoRaIngestResponse)
def ingest_lora_telemetry(
    payload: LoRaTelemetryPacket,
    request: Request,
) -> LoRaIngestResponse:
    """Ingest HMAC-SHA256 authenticated, anti-replay verified telemetry from a LoRa field node."""
    client_ip = extract_client_ip(request)
    return security.verify_and_ingest_telemetry(payload, client_ip=client_ip)


@router.post("/ingest/encrypted", response_model=LoRaIngestResponse)
def ingest_encrypted_lora_telemetry(
    payload: LoRaEncryptedEnvelope,
    request: Request,
) -> LoRaIngestResponse:
    """Ingest AES-256-CTR + HMAC-SHA256 (Encrypt-then-MAC) encrypted telemetry from a LoRa field node."""
    client_ip = extract_client_ip(request)
    return security.verify_and_decrypt_envelope(payload, client_ip=client_ip)


@router.get(
    "/security-overview",
    response_model=LoRaSecurityOverview,
    dependencies=_admin_only,
)
def get_lora_security_overview() -> LoRaSecurityOverview:
    return security.get_security_overview()


@router.post(
    "/devices",
    response_model=LoRaDeviceProvisionResponse,
    status_code=201,
    dependencies=_admin_only,
)
def register_lora_device(payload: LoRaDeviceRegisterRequest) -> LoRaDeviceProvisionResponse:
    return security.register_device(payload)


@router.get(
    "/devices",
    response_model=list[LoRaDeviceRecord],
    dependencies=_admin_only,
)
def list_lora_devices() -> list[LoRaDeviceRecord]:
    return security.list_devices()


@router.patch(
    "/devices/{device_id}/status",
    response_model=LoRaDeviceRecord,
    dependencies=_admin_only,
)
def set_lora_device_status(
    device_id: str,
    payload: LoRaDeviceStatusUpdate,
) -> LoRaDeviceRecord:
    return security.update_device_status(device_id, payload.status, payload.reason)


@router.post(
    "/devices/{device_id}/rotate-secret",
    response_model=LoRaDeviceProvisionResponse,
    dependencies=_admin_only,
)
def rotate_lora_device_secret(device_id: str) -> LoRaDeviceProvisionResponse:
    return security.rotate_device_secret(device_id)


@router.get(
    "/security-events",
    response_model=list[LoRaSecurityEvent],
    dependencies=_admin_only,
)
def list_lora_security_events(
    limit: int = Query(default=50, ge=1, le=200),
) -> list[LoRaSecurityEvent]:
    return security.list_security_events(limit=limit)


@router.get(
    "/telemetry/{device_id}/latest",
    dependencies=_admin_only,
)
def get_latest_lora_telemetry(device_id: str):
    rec = security.get_latest_telemetry(device_id)
    if rec is None:
        raise HTTPException(status_code=404, detail=f"No telemetry recorded for '{device_id}'.")
    return rec


@router.post(
    "/simulate-attack",
    response_model=LoRaAttackSimulationResponse,
)
def simulate_lora_attack(
    payload: LoRaAttackSimulationRequest,
    current_admin: dict = Depends(require_roles("admin")),
) -> LoRaAttackSimulationResponse:
    """Admin-only live cyberattack defense drill through the genuine LoRa security engine."""
    actor_id = str(current_admin.get("user_id") or "admin")
    return security.simulate_attack(payload, actor_id=actor_id)
