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
DEMO_MASTER_OTP=<choose-a-temporary-6-digit-code>
```

Set `DEMO_MODE=false` immediately after the pitch.

## Important deployment note

OTP challenges are stored in MongoDB with expiry and lookup indexes. Make sure
MongoDB is reachable before authentication testing. The demo master OTP is
blocked in production and should be removed immediately after the pitch.
