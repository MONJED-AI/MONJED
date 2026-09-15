"""Compatibility entry point for the single authoritative MONJED API app.

The backend owns startup validation, database setup, CORS, authentication and
route registration. Running ``uvicorn AI.main:app`` must use that same app,
not a second FastAPI instance with a different route/security configuration.
"""

import sys
from pathlib import Path


_BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if not _BACKEND_DIR.is_dir():
    raise RuntimeError("MONJED backend/ must be next to AI/ at the project root")

if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.main import app  # noqa: E402  (backend path must be configured first)

__all__ = ["app"]
