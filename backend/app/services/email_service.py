"""OTP email delivery.

Prefer Resend HTTPS (works on Render free tier). Fall back to Gmail SMTP
(works locally and on paid Render — free Render blocks ports 465/587).
"""

from __future__ import annotations

import os
import smtplib
import ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import requests


def _clean_env(name: str) -> str:
    """Strip whitespace and accidental wrapping quotes from env values."""
    return os.getenv(name, "").strip().strip('"').strip("'")


def email_provider_status() -> dict:
    """Safe diagnostics for /health (no secrets)."""
    resend = bool(_clean_env("RESEND_API_KEY"))
    smtp = bool(_clean_env("SENDER_EMAIL") and _clean_env("SENDER_PASSWORD"))
    provider = "resend" if resend else ("gmail_smtp" if smtp else "none")
    return {
        "status": "configured" if (resend or smtp) else "not_configured",
        "provider": provider,
        "resend": resend,
        "gmail_smtp": smtp,
    }


def _smtp_config() -> tuple[str, int, str, str]:
    server = _clean_env("SMTP_SERVER") or "smtp.gmail.com"
    try:
        port = int(_clean_env("SMTP_PORT") or "587")
    except ValueError as exc:
        raise RuntimeError("SMTP_PORT must be a valid integer.") from exc

    sender = _clean_env("SENDER_EMAIL")
    password = _clean_env("SENDER_PASSWORD").replace(" ", "")
    return server, port, sender, password


def _otp_html(code: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <style>
            body {{ font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f6f9; margin: 0; padding: 20px; }}
            .card {{ max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 32px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); text-align: center; }}
            .brand {{ font-size: 24px; font-weight: bold; color: #0f172a; margin-bottom: 20px; letter-spacing: -0.5px; }}
            .code-box {{ background-color: #f1f5f9; border: 2px dashed #0284c7; border-radius: 8px; padding: 16px; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0284c7; margin: 24px 0; }}
            .text {{ font-size: 15px; color: #334155; line-height: 1.6; margin: 0 0 16px 0; }}
            .footer {{ font-size: 12px; color: #94a3b8; margin-top: 28px; line-height: 1.5; border-top: 1px solid #e2e8f0; padding-top: 16px; }}
        </style>
    </head>
    <body>
        <div class="card">
            <div class="brand">MONJED Platform</div>
            <p class="text">Welcome! Use the verification code below to complete your authentication process:</p>
            <div class="code-box">{code}</div>
            <p class="text">This code is valid for <strong>10 minutes</strong>. For security reasons, please do not share this code with anyone.</p>
            <div class="footer">If you did not request this verification code, please ignore this email.<br>© MONJED AI Platform. All rights reserved.</div>
        </div>
    </body>
    </html>
    """


def _resend_error_message(response: requests.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return (response.text or response.reason or "unknown error")[:240]

    message = payload.get("message") or payload.get("error") or payload.get("name")
    if isinstance(message, dict):
        message = message.get("message") or str(message)
    if not message:
        message = str(payload)[:240]
    # Common free-tier Resend restriction
    lower = str(message).lower()
    if "only send testing emails" in lower or "verify a domain" in lower:
        return (
            f"{message} — With onboarding@resend.dev you can only send to the "
            "email on your Resend account. Verify a domain to email other users."
        )
    return str(message)[:240]


def _send_via_resend(to_email: str, code: str) -> tuple[bool, str | None]:
    api_key = _clean_env("RESEND_API_KEY")
    if not api_key:
        return False, None

    from_email = _clean_env("RESEND_FROM_EMAIL") or "MONJED <onboarding@resend.dev>"
    subject = f"{code} - Your MONJED Verification Code"
    try:
        response = requests.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_email,
                "to": [to_email],
                "subject": subject,
                "text": f"Your verification code is: {code}",
                "html": _otp_html(code),
            },
            timeout=20,
        )
        if response.ok:
            print(f"[EMAIL SENT] OTP delivered via Resend to {to_email}")
            return True, None
        detail = _resend_error_message(response)
        print(
            f"[EMAIL ERROR] Resend failed for {to_email}: "
            f"HTTP {response.status_code} {detail}"
        )
        return False, detail
    except requests.RequestException as exc:
        detail = f"{type(exc).__name__}: {exc}"
        print(f"[EMAIL ERROR] Resend request failed for {to_email}: {detail}")
        return False, detail


def _send_via_gmail_smtp(to_email: str, code: str) -> tuple[bool, str | None]:
    smtp_server, smtp_port, sender_email, sender_password = _smtp_config()

    if not sender_email or not sender_password:
        print("[EMAIL NOT SENT] SENDER_EMAIL or SENDER_PASSWORD is missing.")
        return False, None

    subject = f"{code} - Your MONJED Verification Code"
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"MONJED AI <{sender_email}>"
    msg["To"] = to_email
    msg.attach(MIMEText(f"Your verification code is: {code}", "plain", "utf-8"))
    msg.attach(MIMEText(_otp_html(code), "html", "utf-8"))

    try:
        tls_context = ssl.create_default_context()
        if smtp_port == 465:
            with smtplib.SMTP_SSL(
                smtp_server, smtp_port, timeout=15, context=tls_context
            ) as server:
                server.login(sender_email, sender_password)
                server.sendmail(sender_email, to_email, msg.as_string())
        else:
            with smtplib.SMTP(smtp_server, smtp_port, timeout=15) as server:
                server.ehlo()
                server.starttls(context=tls_context)
                server.ehlo()
                server.login(sender_email, sender_password)
                server.sendmail(sender_email, to_email, msg.as_string())

        print(f"[EMAIL SENT] OTP delivered via Gmail SMTP to {to_email}")
        return True, None
    except (OSError, smtplib.SMTPException) as exc:
        detail = f"{type(exc).__name__}: {exc}"
        print(f"[EMAIL ERROR] Gmail SMTP to {to_email} failed: {detail}")
        print(
            "[EMAIL HINT] Render free web services block outbound SMTP "
            "(ports 25/465/587). Use RESEND_API_KEY (HTTPS) or upgrade the instance."
        )
        return False, (
            "Gmail SMTP failed (often blocked on Render free tier). "
            f"{detail}"
        )[:240]


def send_otp_email(to_email: str, code: str) -> tuple[bool, str | None]:
    """
    Send an OTP verification code.

    Returns (ok, error_detail). error_detail is set when delivery fails.
    Order: Resend HTTPS (if configured) → Gmail SMTP → dev log fallback.
    """
    ok, err = _send_via_resend(to_email, code)
    if ok:
        return True, None
    last_error = err

    ok, err = _send_via_gmail_smtp(to_email, code)
    if ok:
        return True, None
    # Prefer the Resend error when both fail — it is usually the actionable one.
    if err and not last_error:
        last_error = err

    if os.getenv("ENVIRONMENT", "development").lower() != "production":
        print(f"[DEV ONLY] Verification OTP for {to_email} is: {code}")
        # Dev without providers: treat printed code as usable.
        if not _clean_env("RESEND_API_KEY") and not (
            _clean_env("SENDER_EMAIL") and _clean_env("SENDER_PASSWORD")
        ):
            return True, None

    return False, last_error or "Email delivery failed."
