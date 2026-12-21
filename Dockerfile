FROM python:3.12-slim

LABEL org.opencontainers.image.source="https://github.com/MONJED-AI/MONJED-AI"
LABEL org.opencontainers.image.title="MONJED AI API"
LABEL org.opencontainers.image.description="Multi-hazard disaster detection, deterministic decision engine, and controlled AI alert API."

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH="/app:/app/backend"

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY AI /app/AI
COPY database /app/database

WORKDIR /app/backend

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
