import sys
import os
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

# Repo root so top-level AI/ package imports resolve when running from backend/.
_REPO_ROOT = Path(__file__).resolve().parents[2]
_BACKEND_DIR = Path(__file__).resolve().parent.parent

load_dotenv(_BACKEND_DIR / ".env")

if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.community_reports import router as community_reports_router
from app.routers.flood import router as flood_router
from app.routers.earthquake import router as earthquake_router
from app.routers.test_ui import router as test_ui_router
from app.routers.decision import router as decision_router
from app.routers.pipeline import router as pipeline_router
from app.routers.assistance import router as assistance_router
from app.routers.accessibility import router as accessibility_router
from app.routers.dashboard import router as dashboard_router
from app.routers.rescue_robot import router as rescue_robot_router
from app.routers.lora_gateway import router as lora_gateway_router
from app.routers.sms import router as sms_router
from app.routers.ai_intelligence import router as ai_intelligence_router

from app.routers import users
from app.routers import auth

from database.connection import (
    DB_NAME,
    check_database_health,
    initialize_database,
)

from app.services.auth_service import validate_auth_configuration
from app.services.email_service import email_provider_status
from app.services import lora_security
from app.services.rate_limiter import rate_limiter_stats
from AI.ai_alert.prompt_guard import get_prompt_guard_telemetry

from app.services.sms.config import (
    AFRICAS_TALKING_API_KEY,
    AFRICAS_TALKING_USERNAME,
)

logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Fail fast when required security or persistence setup is unsafe."""
    initialize_application()
    yield


app = FastAPI(
    title="MONJED API",
    description=(
        "AI-powered disaster risk interpretation "
        "and action support platform"
    ),
    version="0.1.0",
    lifespan=lifespan,
)


_app_initialized = False


def initialize_application():
    """Fail fast when required security or persistence setup is unsafe."""
    global _app_initialized
    if _app_initialized:
        return

    validate_auth_configuration()

    environment = os.getenv(
        "ENVIRONMENT",
        "development",
    ).strip().lower()

    demo_mode = os.getenv(
        "DEMO_MODE",
        "false",
    ).strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }

    try:
        created_indexes = initialize_database()

        logger.info(
            "MONJED database initialized: %s (%d collections indexed)",
            DB_NAME,
            len(created_indexes),
        )
    except Exception:
        if environment == "production" or not demo_mode:
            raise
        logger.exception(
            "MongoDB startup failed; "
            "DEMO_MODE permits explicit memory fallback"
        )

    # Auto-seed initial admin account independently so index edge cases never block admin login.
    try:
        admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
        admin_password = os.getenv("ADMIN_PASSWORD", "").strip()
        if admin_email and len(admin_password) >= 8:
            import hashlib
            from app.services.auth_service import hash_password
            from database.users_repository import create_user, get_user_by_email

            if get_user_by_email(admin_email) is None:
                stable_admin_id = f"admin_{hashlib.sha256(admin_email.encode('utf-8')).hexdigest()[:24]}"
                create_user(
                    {
                        "user_id": stable_admin_id,
                        "display_name": os.getenv("ADMIN_DISPLAY_NAME", "MONJED Admin").strip() or "MONJED Admin",
                        "email": admin_email,
                        "password_hash": hash_password(admin_password),
                        "role": "admin",
                        "zone_id": os.getenv("ADMIN_ZONE_ID", "KE").strip() or "KE",
                        "country": "Kenya",
                        "preferred_language": "en",
                        "notification_consent": True,
                        "notifications_enabled": True,
                        "is_verified": True,
                    }
                )
                logger.info("Seeded initial admin account for %s", admin_email)
    except Exception:
        logger.exception("Admin account auto-seeding failed")

    # Seed realistic demo dataset when running in serverless/in-memory DEMO_MODE.
    if demo_mode and environment != "production":
        from app.services.demo_seed import seed_demo_data_if_needed

        seed_demo_data_if_needed()

    _app_initialized = True


# ============================================================
# CORS
# ============================================================

# Local frontend development origins.
# Browsers treat localhost and 127.0.0.1 as different origins.
_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    # Production frontends
    "https://monjed.vercel.app",
    "https://monjed-app.vercel.app",
    "https://monjed-ai.vercel.app",
    "https://monjed-web.onrender.com",
]

_extra_origins = os.getenv("CORS_ORIGINS", "")
allowed_origins = list(
    dict.fromkeys(
        [
            origin.strip().rstrip("/")
            for origin in (_default_origins + _extra_origins.split(","))
            if origin.strip()
        ]
    )
)

# Preview / alias hosts scoped strictly to MONJED deployments
_cors_origin_regex = os.getenv(
    "CORS_ORIGIN_REGEX",
    r"^https://monjed(-[a-z0-9-]+)?\.(vercel\.app|onrender\.com)$",
)

_MAX_REQUEST_BODY_BYTES = 1_048_576  # 1 MB anti-DoS payload guard


@app.middleware("http")
async def security_hardening_middleware(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > _MAX_REQUEST_BODY_BYTES:
        return JSONResponse(
            status_code=413,
            content={"detail": "Request payload exceeds maximum allowed size (1 MB)."},
        )
    response = await call_next(request)
    response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)")
    if request.url.path.startswith(("/auth", "/lora")):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


# Register CORSMiddleware AFTER security_hardening_middleware so CORS sits on the outside
# and attaches Access-Control-Allow-Origin even on 413/500 responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["Retry-After"],
)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Please try again."},
    )


# ============================================================
# ROUTERS
# ============================================================

app.include_router(flood_router)
app.include_router(earthquake_router)
app.include_router(community_reports_router)
app.include_router(decision_router)
app.include_router(pipeline_router)
app.include_router(assistance_router)
app.include_router(accessibility_router)

if os.getenv(
    "ENVIRONMENT",
    "development",
).strip().lower() != "production":
    app.include_router(test_ui_router)

app.include_router(dashboard_router)
app.include_router(rescue_robot_router)
app.include_router(lora_gateway_router)
app.include_router(sms_router)
app.include_router(ai_intelligence_router)
app.include_router(users.router)
app.include_router(auth.router)


# ============================================================
# ROOT
# ============================================================

@app.get("/")
def root():
    return {
        "message": "Welcome to MONJED API",
        "service": "MONJED API",
        "status": "running",
    }


# ============================================================
# HEALTH
# ============================================================

@app.get("/health")
def health_check():

    database_health = check_database_health()

    ai_configured = bool(
        os.getenv(
            "OPENAI_API_KEY",
            "",
        ).strip()
    )

    sms_configured = bool(
        AFRICAS_TALKING_USERNAME
        and AFRICAS_TALKING_API_KEY
    )

    components = {
        "database": {
            "status": (
                "ok"
                if database_health["ok"]
                else "unavailable"
            ),
        },

        "ai": {
            "status": (
                "configured"
                if ai_configured
                else "not_configured"
            ),
            "provider": "openai",
        },

        "sms": {
            "status": (
                "configured"
                if sms_configured
                else "not_configured"
            ),
            "mode": (
                "sandbox"
                if AFRICAS_TALKING_USERNAME.lower() == "sandbox"
                else "production"
            )
            if AFRICAS_TALKING_USERNAME
            else "disabled",
        },

        "email": email_provider_status(),
    }

    return {
        "status": (
            "ok"
            if database_health["ok"]
            else "degraded"
        ),
        "service": "MONJED API",
        "components": components,
    }


@app.get("/security/posture")
def security_posture():
    """Public-safe zero-trust security posture telemetry (zero secrets or PII)."""
    lora_ov = lora_security.get_security_overview()
    rl = rate_limiter_stats()
    pg = get_prompt_guard_telemetry()
    return {
        "service": "MONJED Cyber-Defense Shield",
        "threat_level": lora_ov.threat_level,
        "controls": [
            {
                "id": "lora_crypto",
                "name": "AES-256-CTR + HMAC-SHA256 (Encrypt-then-MAC)",
                "status": "active",
                "detail": "Per-node 256-bit derived keys verified before decryption.",
            },
            {
                "id": "anti_replay",
                "name": "Monotonic Sequence + Nonce + ±60s Drift Guard",
                "status": "active",
                "detail": f"Blocked {lora_ov.blocked_replay_attempts} replay attempts.",
            },
            {
                "id": "anti_dos",
                "name": "Dual Sliding-Window Anti-DoS & Brute-Force Limiter",
                "status": "active",
                "detail": f"Blocked {lora_ov.blocked_dos_attempts + rl['blocked_requests']} flood/abuse requests.",
            },
            {
                "id": "email_otp",
                "name": "Domain-Separated HMAC Email OTP + Single-Use Challenge",
                "status": "active",
                "detail": f"Provider: {email_provider_status()['provider']}.",
            },
            {
                "id": "http_hardening",
                "name": "HSTS + Strict CSP + X-Frame-Options DENY + 1 MB Payload Cap",
                "status": "active",
                "detail": "Active across Vercel edge frontend and FastAPI API.",
            },
            {
                "id": "zero_hallucination",
                "name": "Deterministic Risk Core + Zero-Hallucination Output Validator",
                "status": "active",
                "detail": "AI is strictly prohibited from mutating severity or thresholds.",
            },
            {
                "id": "prompt_injection_guard",
                "name": "Multilingual Pre-LLM Prompt-Injection Guard (EN/AR/FR/SW)",
                "status": "active",
                "detail": (
                    f"Scanned {pg['total_scans']} untrusted fields; "
                    f"redacted {pg['redacted_spans_total']} injection spans across "
                    f"{pg['injections_detected']} flagged inputs."
                ),
            },
        ],
        "metrics": {
            "active_lora_nodes": lora_ov.active_devices,
            "verified_packets": lora_ov.total_accepted_packets,
            "blocked_spoofing": lora_ov.blocked_spoofing_attempts,
            "blocked_replay": lora_ov.blocked_replay_attempts,
            "blocked_dos": lora_ov.blocked_dos_attempts + rl["blocked_requests"],
            "prompt_guard_scans": pg["total_scans"],
            "prompt_guard_injections_detected": pg["injections_detected"],
            "prompt_guard_redacted_spans": pg["redacted_spans_total"],
        },
    }
