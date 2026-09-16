"""Send a one-off OTP email to verify Gmail SMTP settings.

Usage (from backend/):
  python scripts/test_otp_email.py you@example.com
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env")

from app.services.email_service import send_otp_email  # noqa: E402


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python scripts/test_otp_email.py you@example.com")
        return 1

    to_email = sys.argv[1].strip()
    has_resend = bool(os.getenv("RESEND_API_KEY", "").strip())
    has_smtp = bool(
        os.getenv("SENDER_EMAIL", "").strip()
        and os.getenv("SENDER_PASSWORD", "").strip()
    )
    if not has_resend and not has_smtp:
        print("Set RESEND_API_KEY or SENDER_EMAIL/SENDER_PASSWORD in backend/.env first.")
        print("See OTP_SETUP.md (Render free blocks Gmail SMTP).")
        return 1

    code = "123456"
    via = "Resend+SMTP" if has_resend else "Gmail SMTP"
    print(f"Sending test OTP {code} via {via} to {to_email} ...")
    ok = send_otp_email(to_email, code)
    if isinstance(ok, tuple):
        ok = ok[0]
    if ok:
        print("OK — check the inbox (and spam) for the MONJED verification email.")
        return 0
    print("FAILED — see [EMAIL ERROR] above. Confirm App Password and 2-Step Verification.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
