"""Vercel Python Serverless entrypoint for the MONJED AI FastAPI backend."""

from __future__ import annotations

import os
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_BACKEND = _ROOT / "backend"

for _p in (str(_ROOT), str(_BACKEND)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("DEMO_MODE", "true")

from app.main import app, initialize_application  # noqa: E402

# Ensure indexes and initial admin account are ready on serverless cold starts.
initialize_application()
