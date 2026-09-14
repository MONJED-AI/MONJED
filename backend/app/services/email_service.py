import os
import smtplib
import ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText


def _smtp_config() -> tuple[str, int, str, str]:
    """Read SMTP settings at send time for reliable deployment configuration."""
    server = os.getenv("SMTP_SERVER", "smtp.gmail.com").strip()
    try:
        port = int(os.getenv("SMTP_PORT", "587"))
    except ValueError as exc:
        raise RuntimeError("SMTP_PORT must be a valid integer.") from exc

    sender = os.getenv("SENDER_EMAIL", "").strip()
    password = os.getenv("SENDER_PASSWORD", "").replace(" ", "")
    return server, port, sender, password


def send_otp_email(to_email: str, code: str) -> bool:
    """
    Send an OTP verification code to the user's email address via Free Gmail SMTP.
    """
    smtp_server, smtp_port, sender_email, sender_password = _smtp_config()

    if not sender_email or not sender_password:
        print("[EMAIL NOT SENT] SENDER_EMAIL or SENDER_PASSWORD is missing.")
        if os.getenv("ENVIRONMENT", "development").lower() != "production":
            print(f"[DEV ONLY] Verification OTP for {to_email} is: {code}")
        return False

    subject = f"{code} - Your MONJED Verification Code"

    # Clean and professional HTML email template in English
    html_content = f"""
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
            <div class="brand">🚨 MONJED Platform</div>
            <p class="text">Welcome! Use the verification code below to complete your authentication process:</p>
            <div class="code-box">{code}</div>
            <p class="text">This code is valid for <strong>10 minutes</strong>. For security reasons, please do not share this code with anyone.</p>
            <div class="footer">If you did not request this verification code, please ignore this email.<br>© MONJED AI Platform. All rights reserved.</div>
        </div>
    </body>
    </html>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"MONJED AI <{sender_email}>"
    msg["To"] = to_email

    msg.attach(MIMEText(f"Your verification code is: {code}", "plain", "utf-8"))
    msg.attach(MIMEText(html_content, "html", "utf-8"))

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

        print(f"[EMAIL SENT] OTP delivered to {to_email}")
        return True
    except (OSError, smtplib.SMTPException) as exc:
        print(
            f"[EMAIL ERROR] OTP delivery to {to_email} failed: "
            f"{type(exc).__name__}: {exc}"
        )
        return False
