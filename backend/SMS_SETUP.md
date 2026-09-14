# MONJED Africa's Talking sandbox setup

Set these values in the backend deployment environment:

```env
AFRICAS_TALKING_USERNAME=sandbox
AFRICAS_TALKING_API_KEY=your_sandbox_api_key
AFRICAS_TALKING_SENDER_ID=
AFRICAS_TALKING_SANDBOX_PHONES=+2547XXXXXXXX
```

The API key must come from the Africa's Talking **Sandbox** app, not a live
production app. Keep `AFRICAS_TALKING_SENDER_ID` empty in sandbox mode. Add the
same destination number to the Africa's Talking phone simulator before testing.

After changing deployment variables, restart or redeploy the backend.

## Direct diagnostic endpoint

Request:

```http
POST /sms/simulate
Content-Type: application/json

{
  "phone": "+2547XXXXXXXX",
  "message": "MONJED sandbox test"
}
```

Success returns the normalized Africa's Talking response. Provider rejection
returns HTTP 502 with `provider_result`, so the frontend can display the real
reason instead of silently failing.

## Alert pipeline behavior

Automatic alert SMS is sent only when `notification_required` is true. The
recipient must either be an eligible MongoDB user in the same zone or be listed
in `AFRICAS_TALKING_SANDBOX_PHONES`.
