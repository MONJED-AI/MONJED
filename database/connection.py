"""
MONJED MongoDB Connection

Central MongoDB connection manager.
"""

import logging
import os
import threading
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)


# Load backend/.env whether the app is started from backend/ or repo root.
_REPO_ROOT = Path(__file__).resolve().parents[1]
_BACKEND_DIR = _REPO_ROOT / "backend"
load_dotenv(_BACKEND_DIR / ".env")


def _current_mongo_uri() -> str:
    return os.getenv("MONGO_URI", "mongodb://localhost:27017/").strip()


def _current_db_name() -> str:
    return os.getenv("MONGO_DB_NAME", "Monjed").strip() or "Monjed"


def _validate_mongo_uri(uri: str) -> None:
    if os.getenv("ENVIRONMENT", "development").strip().lower() == "production":
        lowered = uri.lower()
        if lowered.startswith((
            "mongodb://localhost",
            "mongodb://127.0.0.1",
            "mongodb://[::1]",
        )):
            raise RuntimeError("Production cannot use a local loopback MONGO_URI")


MONGO_URI = _current_mongo_uri()
DB_NAME = _current_db_name()
_validate_mongo_uri(MONGO_URI)


client = None
db = None
_connection_lock = threading.RLock()


def _is_demo_fallback_allowed() -> bool:
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
    return env != "production" and demo


def is_mongomock_active() -> bool:
    return client is not None and type(client).__module__.startswith("mongomock")


def _use_mongomock_database():
    global client, db
    import mongomock

    if hasattr(mongomock, "ignore_feature"):
        try:
            mongomock.ignore_feature("collation")
        except Exception:
            pass

    client = mongomock.MongoClient()
    db = client[DB_NAME]
    logger.warning("Using in-memory mongomock database (DEMO_MODE=true): %s", DB_NAME)
    return db


def connect_to_mongodb():
    """
    Connect to MongoDB and return MONJED database.
    """

    global client, db, MONGO_URI, DB_NAME

    with _connection_lock:
        if db is not None:
            return db

        MONGO_URI = _current_mongo_uri()
        DB_NAME = _current_db_name()
        _validate_mongo_uri(MONGO_URI)

        # In DEMO_MODE without an explicit external MONGO_URI, use in-memory mongomock immediately.
        if _is_demo_fallback_allowed() and (
            not os.getenv("MONGO_URI", "").strip()
            or MONGO_URI.lower().startswith(("mongodb://localhost", "mongodb://127.0.0.1"))
        ):
            try:
                return _use_mongomock_database()
            except ImportError:
                pass

        candidate = None
        try:
            candidate = MongoClient(
                MONGO_URI,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                socketTimeoutMS=10000,
                retryWrites=True,
                appname="MONJED-API",
            )
            candidate.admin.command("ping")
            client = candidate
            db = client[DB_NAME]
            logger.info("MongoDB connected successfully: %s", DB_NAME)
            return db
        except PyMongoError as exc:
            if candidate is not None:
                candidate.close()
            client = None
            db = None
            if _is_demo_fallback_allowed():
                try:
                    return _use_mongomock_database()
                except ImportError:
                    pass
            raise RuntimeError(
                "MongoDB connection failed. Check MONGO_URI, network access, "
                "TLS settings, and database credentials."
            ) from exc


def get_database():
    """
    Return active database connection.

    Connect automatically when necessary.
    """

    global db

    if db is None:
        return connect_to_mongodb()

    return db


def close_connection():
    """
    Close MongoDB connection safely.
    """

    global client, db

    with _connection_lock:
        if client is not None:
            client.close()
        client = None
        db = None


def reset_connection():
    """Drop cached client/db so the next call uses current env vars."""
    close_connection()


def check_database_health() -> dict:
    """Return a secret-safe MongoDB readiness result."""
    try:
        active_db = get_database()
        try:
            active_db.command("ping")
        except NotImplementedError:
            return {"ok": True, "database": active_db.name, "mode": "in_memory_demo"}
        return {"ok": True, "database": active_db.name}
    except Exception as exc:
        return {
            "ok": False,
            "database": DB_NAME,
            "error_type": type(exc).__name__,
        }


def initialize_database() -> dict[str, list[str]]:
    """Verify connectivity and create required indexes at app startup."""
    connect_to_mongodb()
    from database.indexes import create_indexes
    return create_indexes()
