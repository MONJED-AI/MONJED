"""OTP email delivery.

Prefer Resend HTTPS (works reliably on serverless platforms). Fall back to
Gmail SMTP (works locally and on Vercel Serverless with a Google App Password).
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


def _email_timeout_seconds() -> int:
    raw = _clean_env("EMAIL_TIMEOUT_SECONDS")
    try:
        parsed = int(raw) if raw else 8
    except ValueError:
        parsed = 8
    return max(3, min(parsed, 20))


def email_provider_status() -> dict:
    """Safe diagnostics for /health (no secrets)."""
    resend = bool(_clean_env("RESEND_API_KEY"))
    smtp = bool(_clean_env("SENDER_EMAIL") and _clean_env("SENDER_PASSWORD"))
    from_email = _clean_env("RESEND_FROM_EMAIL")
    resend_custom_domain = bool(
        resend and from_email and "onboarding@resend.dev" not in from_email.lower()
    )
    provider = "resend" if resend else ("gmail_smtp" if smtp else "none")
    return {
        "status": "configured" if (resend or smtp) else "not_configured",
        "provider": provider,
        "resend": resend,
        "gmail_smtp": smtp,
        "resend_custom_domain": resend_custom_domain,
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
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
            body {{ font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif; background-color: #0b1220; margin: 0; padding: 28px 16px; color: #e2e8f0; }}
            .card {{ max-width: 500px; margin: 0 auto; background: #121a2b; border: 1px solid #1e293b; border-radius: 16px; padding: 36px 32px; box-shadow: 0 20px 45px rgba(0,0,0,0.45); text-align: center; }}
            .badge {{ display: inline-block; font-family: 'Courier New', monospace; font-size: 11px; letter-spacing: 2px; color: #38bdf8; background: rgba(56,189,248,0.12); border: 1px solid rgba(56,189,248,0.3); border-radius: 999px; padding: 5px 14px; text-transform: uppercase; }}
            .brand {{ font-size: 28px; font-weight: 800; color: #ffffff; margin: 16px 0 8px 0; letter-spacing: 1px; }}
            .subtitle {{ font-size: 13px; color: #94a3b8; margin: 0 0 24px 0; }}
            .code-box {{ background: linear-gradient(135deg, rgba(29,78,216,0.22), rgba(13,148,136,0.18)); border: 1.5px solid #3b82f6; border-radius: 12px; padding: 20px; font-family: 'Courier New', monospace; font-size: 36px; font-weight: 800; letter-spacing: 10px; color: #ffffff; margin: 22px 0; }}
            .text {{ font-size: 14px; color: #cbd5e1; line-height: 1.65; margin: 0 0 14px 0; }}
            .meta {{ font-size: 12px; color: #94a3b8; background: rgba(15,23,42,0.7); border-radius: 8px; padding: 10px 14px; margin-top: 18px; }}
            .footer {{ font-size: 11px; color: #64748b; margin-top: 26px; line-height: 1.6; border-top: 1px solid #1e293b; padding-top: 16px; }}
        </style>
    </head>
    <body>
        <div class="card">
            <span class="badge">Security Verification</span>
            <div class="brand">MONJED</div>
            <p class="subtitle">Multi-Hazard Early Warning &amp; Community Resilience Platform</p>
            <p class="text">Use the 6-digit verification code below to complete your sign-in:</p>
            <div class="code-box">{code}</div>
            <p class="text">This code expires in <strong>10 minutes</strong> and can only be used once.</p>
            <div class="meta">For your protection, MONJED staff will never ask you to share this code.</div>
            <div class="footer">If you did not request this verification code, you can safely ignore this email.<br>&copy; MONJED Platform. All rights reserved.</div>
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
    subject = f"{code} — Your MONJED Verification Code"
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
                "text": f"Your MONJED verification code is: {code} (valid for 10 minutes).",
                "html": _otp_html(code),
            },
            timeout=_email_timeout_seconds(),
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
    try:
        smtp_server, smtp_port, sender_email, sender_password = _smtp_config()
    except (RuntimeError, ValueError) as exc:
        detail = f"{type(exc).__name__}: {exc}"
        print(f"[EMAIL ERROR] Invalid SMTP configuration: {detail}")
        return False, detail[:240]

    if not sender_email or not sender_password:
        print("[EMAIL NOT SENT] SENDER_EMAIL or SENDER_PASSWORD is missing.")
        return False, None

    subject = f"{code} — Your MONJED Verification Code"
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"MONJED <{sender_email}>"
    msg["To"] = to_email
    msg.attach(
        MIMEText(
            f"Your MONJED verification code is: {code} (valid for 10 minutes).",
            "plain",
            "utf-8",
        )
    )
    msg.attach(MIMEText(_otp_html(code), "html", "utf-8"))

    timeout = _email_timeout_seconds()
    try:
        tls_context = ssl.create_default_context()
        if smtp_port == 465:
            with smtplib.SMTP_SSL(
                smtp_server, smtp_port, timeout=timeout, context=tls_context
            ) as server:
                server.login(sender_email, sender_password)
                server.sendmail(sender_email, to_email, msg.as_string())
        else:
            with smtplib.SMTP(smtp_server, smtp_port, timeout=timeout) as server:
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
        return False, f"Gmail SMTP delivery failed: {detail}"[:240]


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
    if err and not last_error:
        last_error = err

    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    if env in {"development", "test", "local"}:
        if not _clean_env("RESEND_API_KEY") and not (
            _clean_env("SENDER_EMAIL") and _clean_env("SENDER_PASSWORD")
        ):
            print(f"[DEV ONLY] Verification OTP for {to_email} is: {code}")
            return True, None

    return False, last_error or "Email delivery failed."


def send_new_device_alert_email(
    to_email: str,
    *,
    device_label: str,
    location: str,
    ip_masked: str,
    signed_in_at: str,
) -> tuple[bool, str | None]:
    """Notify the account owner by email when a second device signs into their account."""
    if not to_email or "@" not in to_email:
        return False, "Missing recipient email"

    subject = f"Security Alert: New sign-in to your MONJED account ({device_label})"
    plain = (
        f"A new device just signed in to your MONJED account.\n\n"
        f"Device: {device_label}\n"
        f"Location: {location}\n"
        f"Network: {ip_masked}\n"
        f"Time (UTC): {signed_in_at}\n\n"
        f"If this was you, no action is needed. If you do not recognize this sign-in, "
        f"open MONJED on your trusted device and sign out all other devices immediately."
    )
    html = f"""
    <!DOCTYPE html>
    <html lang="en">
    <head><meta charset="UTF-8" /></head>
    <body style="font-family:'Segoe UI',Arial,sans-serif;background:#f5f7fb;margin:0;padding:24px;color:#0f172a;">
      <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #cfd8e6;border-top:4px solid #be123c;border-radius:12px;padding:28px;">
        <p style="margin:0;font-size:12px;font-weight:700;color:#be123c;text-transform:uppercase;letter-spacing:1px;">MONJED Account Security Alert</p>
        <h2 style="margin:10px 0 8px 0;font-size:20px;color:#0f172a;">New device sign-in detected</h2>
        <p style="margin:0 0 18px 0;font-size:14px;color:#334155;line-height:1.6;">
          Your MONJED account was just signed in from another device while an existing session was active.
        </p>
        <table style="width:100%;border-collapse:collapse;background:#f5f7fb;border:1px solid #cfd8e6;border-radius:8px;font-size:13px;">
          <tr><td style="padding:10px 14px;color:#475569;font-weight:600;">Device</td><td style="padding:10px 14px;color:#0f172a;">{device_label}</td></tr>
          <tr><td style="padding:10px 14px;color:#475569;font-weight:600;border-top:1px solid #cfd8e6;">Location</td><td style="padding:10px 14px;color:#0f172a;border-top:1px solid #cfd8e6;">{location}</td></tr>
          <tr><td style="padding:10px 14px;color:#475569;font-weight:600;border-top:1px solid #cfd8e6;">Network</td><td style="padding:10px 14px;color:#0f172a;border-top:1px solid #cfd8e6;">{ip_masked}</td></tr>
          <tr><td style="padding:10px 14px;color:#475569;font-weight:600;border-top:1px solid #cfd8e6;">Time (UTC)</td><td style="padding:10px 14px;color:#0f172a;border-top:1px solid #cfd8e6;">{signed_in_at}</td></tr>
        </table>
        <p style="margin:18px 0 0 0;font-size:13px;color:#475569;line-height:1.6;">
          If this was you, you can ignore this message. If you did not authorize this sign-in, open MONJED on your primary device and click <strong>Sign out that device</strong> in the Security Alert banner.
        </p>
      </div>
    </body>
    </html>
    """

    try:
        smtp_server, smtp_port, sender_email, sender_password = _smtp_config()
    except (RuntimeError, ValueError):
        return False, "SMTP not configured"

    if not sender_email or not sender_password:
        return False, None

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"MONJED Security <{sender_email}>"
    msg["To"] = to_email
    msg.attach(MIMEText(plain, "plain", "utf-8"))
    msg.attach(MIMEText(html, "html", "utf-8"))

    timeout = _email_timeout_seconds()
    try:
        tls_context = ssl.create_default_context()
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=timeout, context=tls_context) as server:
                server.login(sender_email, sender_password)
                server.sendmail(sender_email, to_email, msg.as_string())
        else:
            with smtplib.SMTP(smtp_server, smtp_port, timeout=timeout) as server:
                server.ehlo()
                server.starttls(context=tls_context)
                server.ehlo()
                server.login(sender_email, sender_password)
                server.sendmail(sender_email, to_email, msg.as_string())
        return True, None
    except (OSError, smtplib.SMTPException) as exc:
        return False, str(exc)[:200]
