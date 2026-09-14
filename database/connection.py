"""
MONJED MongoDB Connection

Central MongoDB connection manager.
"""

import os
import threading
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError


# Load backend/.env whether the app is started from backend/ or repo root.
_REPO_ROOT = Path(__file__).resolve().parents[1]
_BACKEND_DIR = _REPO_ROOT / "backend"
load_dotenv(_BACKEND_DIR / ".env")


MONGO_URI = os.getenv(
    "MONGO_URI",
    "mongodb://localhost:27017/",
)

DB_NAME = os.getenv(
    "MONGO_DB_NAME",
    "monjed",
)

if os.getenv("ENVIRONMENT", "development").strip().lower() == "production":
    if MONGO_URI.startswith("mongodb://localhost"):
        raise RuntimeError("Production cannot use the default local MONGO_URI")


client = None
db = None
_connection_lock = threading.RLock()


def connect_to_mongodb():
    """
    Connect to MongoDB and return MONJED database.
    """

    global client, db

    with _connection_lock:
        if db is not None:
            return db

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
            print(f"MongoDB connected successfully: {DB_NAME}")
            return db
        except PyMongoError as exc:
            if candidate is not None:
                candidate.close()
            client = None
            db = None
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
        active_db.command("ping")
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
