# MONJED email OTP setup

The API sends OTP messages through the Python service in
`app/services/email_service.py`. The JavaScript file in `app/integrations` is
not part of the FastAPI email flow.

## Gmail configuration

Set these environment variables locally and in the deployment dashboard:

```env
SMTP_SERVER=smtp.gmail.com
SMTP_PORT=587
SENDER_EMAIL=your-project-email@gmail.com
SENDER_PASSWORD=your_16_character_google_app_password
ENVIRONMENT=production
```

`SENDER_PASSWORD` must be a Google App Password. Do not use the normal Gmail
password, and do not commit a real password to Git.

After changing deployment environment variables, restart/redeploy the service.
The logs will show either `[EMAIL SENT]` or a specific `[EMAIL ERROR]`.

## Pitch fallback

Enable the fixed fallback only for the live demo:

```env
DEMO_MODE=true
DEMO_MASTER_OTP=123456
```

Set `DEMO_MODE=false` immediately after the pitch.

## Important deployment note

The current OTP store is in process memory. Run a single API worker for the
pitch. A service restart clears generated OTPs. For multi-worker production,
move OTP records to MongoDB or Redis with a TTL index.
