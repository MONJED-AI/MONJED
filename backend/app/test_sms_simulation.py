import json
import sys
import types
import unittest
from unittest.mock import patch

# Keep this provider unit test independent from optional local dotenv loading.
if "dotenv" not in sys.modules:
    dotenv_stub = types.ModuleType("dotenv")
    dotenv_stub.load_dotenv = lambda *_args, **_kwargs: None
    sys.modules["dotenv"] = dotenv_stub

from app.services.sms import africas_talking


class _FakeResponse:
    status = 201

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return json.dumps(
            {
                "SMSMessageData": {
                    "Message": "Sent to 1/1 Total Cost: KES 0.8000",
                    "Recipients": [
                        {
                            "status": "Success",
                            "statusCode": 101,
                            "number": "+254700000000",
                        }
                    ],
                }
            }
        ).encode("utf-8")


class SmsProviderTests(unittest.TestCase):
    def test_provider_success_is_normalized(self):
        with patch.object(africas_talking, "AFRICAS_TALKING_USERNAME", "sandbox"):
            with patch.object(africas_talking, "AFRICAS_TALKING_API_KEY", "key"):
                with patch.object(
                    africas_talking.urllib.request,
                    "urlopen",
                    return_value=_FakeResponse(),
                ):
                    result = africas_talking.send_sms(
                        "+254700000000", "MONJED test"
                    )

        self.assertTrue(result["success"])
        self.assertEqual(result["status_code"], 201)

    def test_missing_key_is_reported_before_network_call(self):
        with patch.object(africas_talking, "AFRICAS_TALKING_USERNAME", "sandbox"):
            with patch.object(africas_talking, "AFRICAS_TALKING_API_KEY", ""):
                result = africas_talking.send_sms(
                    "+254700000000", "MONJED test"
                )

        self.assertFalse(result["success"])
        self.assertEqual(result["stage"], "validation")
        self.assertIn("API key", result["error"])


if __name__ == "__main__":
    unittest.main()
