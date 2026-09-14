import os
import unittest
from unittest.mock import patch

from app.services.email_service import send_otp_email


class EmailServiceTests(unittest.TestCase):
    def test_missing_credentials_reports_failure(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(send_otp_email("judge@example.com", "654321"))

    def test_starttls_delivery(self):
        env = {
            "SMTP_SERVER": "smtp.example.com",
            "SMTP_PORT": "587",
            "SENDER_EMAIL": "sender@example.com",
            "SENDER_PASSWORD": "app-password",
            "ENVIRONMENT": "production",
        }
        with patch.dict(os.environ, env, clear=True):
            with patch("app.services.email_service.smtplib.SMTP") as smtp:
                self.assertTrue(
                    send_otp_email("judge@example.com", "654321")
                )
                client = smtp.return_value.__enter__.return_value
                client.starttls.assert_called_once()
                client.login.assert_called_once_with(
                    "sender@example.com", "app-password"
                )
                client.sendmail.assert_called_once()


if __name__ == "__main__":
    unittest.main()
