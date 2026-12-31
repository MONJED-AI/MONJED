# MONJED Database Layer

This package is designed to live beside `backend/` at the repository root.

## Required startup integration

Call database initialization once during FastAPI startup:

```python
from database.connection import initialize_database

@app.on_event("startup")
def initialize_persistence():
    initialize_database()
```

Do not silently continue in production when this fails. A demo environment may
use an explicitly labelled memory fallback, but the API response must not claim
MongoDB persistence when only memory was used.

## Authentication integration

- `otp_repository.py` stores only salted OTP hashes, enforces an attempt limit,
  invalidates older challenges, and uses a TTL-compatible `expires_at` field.
- `session_repository.py` manages multi-device sessions, device anomaly alerts,
  and session revocation using secure session identifiers and TTL expiry.

The backend authentication routes must call these repositories; adding the
files alone does not replace an in-process `otp_store` or protect API routes.

## Community reports

`reports_repository.py` is the persistent source for community reports. The
backend `community_report_store.py` must call it on create/read/update instead
of relying exclusively on an in-memory list.

## Safe deployment

- Never commit `.env`, BSON backups, credentials, raw OTP values, or bearer
  tokens.
- Run backups through encrypted, access-controlled storage.
- Create indexes before accepting traffic.
- Existing duplicate email/phone/ID data must be cleaned before adding unique
  indexes.
