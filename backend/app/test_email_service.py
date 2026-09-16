import os
import unittest
from unittest.mock import MagicMock, patch

from app.services.email_service import send_otp_email


class EmailServiceTests(unittest.TestCase):
    def test_missing_credentials_reports_failure(self):
        with patch.dict(os.environ, {"ENVIRONMENT": "production"}, clear=True):
            ok, err = send_otp_email("judge@example.com", "654321")
            self.assertFalse(ok)
            self.assertTrue(err)

    def test_resend_delivery(self):
        env = {
            "RESEND_API_KEY": "re_test",
            "RESEND_FROM_EMAIL": "MONJED <onboarding@resend.dev>",
            "ENVIRONMENT": "production",
        }
        fake = MagicMock()
        fake.ok = True
        fake.status_code = 200
        fake.text = "{}"
        with patch.dict(os.environ, env, clear=True):
            with patch("app.services.email_service.requests.post", return_value=fake) as post:
                ok, err = send_otp_email("judge@example.com", "654321")
                self.assertTrue(ok)
                self.assertIsNone(err)
                post.assert_called_once()
                kwargs = post.call_args.kwargs
                self.assertIn("Authorization", kwargs["headers"])
                self.assertEqual(kwargs["json"]["to"], ["judge@example.com"])

    def test_resend_surfaces_domain_error(self):
        env = {
            "RESEND_API_KEY": "re_test",
            "ENVIRONMENT": "production",
        }
        fake = MagicMock()
        fake.ok = False
        fake.status_code = 403
        fake.text = '{"message":"You can only send testing emails to your own email address."}'
        fake.json.return_value = {
            "message": "You can only send testing emails to your own email address."
        }
        with patch.dict(os.environ, env, clear=True):
            with patch("app.services.email_service.requests.post", return_value=fake):
                with patch(
                    "app.services.email_service._send_via_gmail_smtp",
                    return_value=(False, "smtp blocked"),
                ):
                    ok, err = send_otp_email("other@example.com", "654321")
                    self.assertFalse(ok)
                    self.assertIn("only send testing emails", (err or "").lower())

    def test_starttls_delivery_when_resend_absent(self):
        env = {
            "SMTP_SERVER": "smtp.example.com",
            "SMTP_PORT": "587",
            "SENDER_EMAIL": "sender@example.com",
            "SENDER_PASSWORD": "app-password",
            "ENVIRONMENT": "production",
        }
        with patch.dict(os.environ, env, clear=True):
            with patch("app.services.email_service.ssl.create_default_context"):
                with patch("app.services.email_service.smtplib.SMTP") as smtp:
                    ok, err = send_otp_email("judge@example.com", "654321")
                    self.assertTrue(ok)
                    self.assertIsNone(err)
                    client = smtp.return_value.__enter__.return_value
                    client.starttls.assert_called_once()
                    client.login.assert_called_once_with(
                        "sender@example.com", "app-password"
                    )
                    client.sendmail.assert_called_once()


if __name__ == "__main__":
    unittest.main()
