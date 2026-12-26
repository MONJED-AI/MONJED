<div align="center">

<!-- Animated 3D Radar Hero Banner -->
<img src="./assets/banner.svg" alt="MONJED — Multi-Hazard Early Warning & Community Resilience Platform" width="100%" />

<br/><br/>

<!-- Animated Typing Tagline -->
<a href="https://monjed-app.vercel.app">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=18&duration=3200&pause=900&color=2DD4BF&center=true&vCenter=true&width=840&lines=Full-Stack+Multi-Hazard+Disaster+Detection+%26+Early+Warning+System.;The+System+Decides.+AI+Communicates.;Real-Time+Flood+%2B+Earthquake+Detection+%C2%B7+USGS+%C2%B7+NASA+%C2%B7+GDACS.;Multilingual+Alerts+(EN+%C2%B7+AR+%C2%B7+FR+%C2%B7+SW)+with+Zero+Hallucination.;Accessibility-First+Volunteer+Dispatch+%26+Offline+SMS+%2B+LoRa+IoT." alt="MONJED Animated Tagline" />
</a>

<br/>

<!-- Primary Action & Status Badges -->
[![Live Platform](https://img.shields.io/badge/LIVE_PLATFORM-monjed--app.vercel.app-0D9488?style=for-the-badge&logo=vercel&logoColor=white)](https://monjed-app.vercel.app)
[![Live API](https://img.shields.io/badge/LIVE_API-monjed--api.vercel.app-0284C7?style=for-the-badge&logo=fastapi&logoColor=white)](https://monjed-api.vercel.app/health)
[![View Presentation](https://img.shields.io/badge/PRESENTATION-View_Slides_(PDF)-E11D48?style=for-the-badge&logo=adobeacrobatreader&logoColor=white)](./docs/MONJED_Presentation.pdf)
[![PowerPoint Live](https://img.shields.io/badge/POWERPOINT-Open_Live_Deck-D24726?style=for-the-badge&logo=microsoftpowerpoint&logoColor=white)](https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx)
[![Release](https://img.shields.io/github/v/release/MONJED-AI/MONJED?style=for-the-badge&color=2563EB&logo=github)](https://github.com/MONJED-AI/MONJED/releases/tag/v1.0.0)
[![MONJED CI](https://img.shields.io/github/actions/workflow/status/MONJED-AI/MONJED/ci.yml?branch=main&label=CI%20238%20TESTS&style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/MONJED-AI/MONJED/actions/workflows/ci.yml)
[![ESP32 Firmware](https://img.shields.io/github/actions/workflow/status/MONJED-AI/MONJED/firmware-ci.yml?branch=main&label=ESP32%20LORA%20CI&style=for-the-badge&logo=espressif&logoColor=white)](https://github.com/MONJED-AI/MONJED/actions/workflows/firmware-ci.yml)
[![GHCR Package](https://img.shields.io/badge/GHCR-monjed--api-0EA5E9?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/MONJED-AI/MONJED/pkgs/container/monjed-api)
[![Security](https://img.shields.io/badge/LORA_SECURITY-AES--256--CTR%20%2B%20HMAC-F59E0B?style=for-the-badge&logo=letsencrypt&logoColor=white)](#-security--cyber-defense-architecture)

<!-- Quick Navigation Bar -->
<p>
  <a href="#-the-problem--why-monjed">The Problem</a> ·
  <a href="#%EF%B8%8F-animated-system-architecture">Architecture</a> ·
  <a href="#-platform-capabilities">Capabilities</a> ·
  <a href="#-live-web-platform-tour">Web Tour</a> ·
  <a href="#-scientific-risk-engines">Risk Engines</a> ·
  <a href="#-controlled-multilingual-ai--zero-hallucination-contract">AI Safety</a> ·
  <a href="#-accessibility-first--volunteer-auto-dispatch">Volunteer Dispatch</a> ·
  <a href="#-hardware-iot--lora-field-nodes">Hardware IoT</a> ·
  <a href="#-api-reference">API</a> ·
  <a href="#-quick-start--deployment">Quick Start</a>
</p>

<br/>

<!-- 3D Multi-Hazard Detection & Early Warning Showcase -->
<img src="./assets/hero-3d.jpg" alt="MONJED 3D Holographic Multi-Hazard Disaster Detection and Early Warning Command Center" width="100%" />

<sub><i>3D Geospatial Multi-Hazard Detection &amp; Early Warning Intelligence — Real-Time Flood, Seismic, Satellite &amp; LoRa Sensor Correlation.</i></sub>

</div>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🚨 The Problem & Why MONJED

During floods and earthquakes, **receiving a raw warning is rarely enough to save a life.**

Communities on the frontlines face compounding operational barriers:
- **Zero or degraded internet connectivity** during storms and infrastructure outages.
- **Blocked roads, damaged bridges, and rapidly changing local hazards** not yet reflected in satellite feeds.
- **Technical jargon and language barriers** that slow down life-saving decisions.
- **Unmet accessibility and medical needs** (mobility limitations, visual/hearing impairments, pregnancy, diabetes, or children needing safe evacuation).
- **Disconnected emergency response** where distress calls never reach the nearest qualified local volunteer or rescue unit.

### Traditional Warning Systems vs. MONJED

| Dimension | Traditional Early Warning | 🌍 MONJED Platform |
| :--- | :--- | :--- |
| **Hazard Modeling** | Single-hazard, opaque alerts | Independent **Flood** & **Earthquake** scientific engines (`0–100` score + confidence + reasons) |
| **Local Ground Truth** | Ignored or manually delayed | Real-time **Community Reports** correlated with **USGS**, **NASA POWER**, and **GDACS** |
| **Decision Authority** | Uncontrolled AI or static templates | **Deterministic Backend Decision Core** — *"The system decides. AI communicates."* |
| **AI Safety** | Prone to hallucinations & drift | Strict JSON schema + **Zero-Hallucination Output Validator** |
| **Inclusivity** | One-size-fits-all English text | **4 Languages (`EN`, `AR`, `FR`, `SW`)** + Accessibility-adapted instructions |
| **Last-Mile Action** | Stops at publishing an alert | **Volunteer Auto-Dispatch**, **SMS (Africa's Talking)**, **Live Risk Map**, & **LoRa 433 MHz IoT** |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🎯 Core Architectural Principle

> ### **"The system decides. AI communicates."**
>
> **`Risk Intelligence` ➔ `Community Evidence` ➔ `Deterministic Decision` ➔ `Controlled AI Communication` ➔ `Accessible Action` ➔ `Coordinated Human Support`**

Artificial Intelligence is **strictly prohibited** from calculating scientific risk, changing severity levels, inventing evacuation instructions, or overriding backend safety decisions. Every AI-generated alert is verified against protected backend values before delivery.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🏗️ Animated System Architecture

<div align="center">
  <img src="./assets/architecture.svg" alt="MONJED Animated Layered Architecture" width="100%" />
</div>

### Layer-by-Layer Architecture Breakdown

| Layer | Module(s) | Core Responsibility |
| :--- | :--- | :--- |
| **01 · Signal & Telemetry** | `backend/app/services/intelligence/`, `Hardware/` | Ingests USGS seismic feeds, NASA POWER rainfall, GDACS global alerts, community reports, and ESP32/LoRa field sensors. |
| **02 · Scientific Risk** | `AI/risk_engine/`, `backend/app/services/*_risk.py` | Independently calculates flood and earthquake risk scores (`0–100`), levels (`low` / `moderate` / `high` / `critical`), confidence, and explainable reasons. |
| **03 · Decision Core** | `backend/app/engines/decision.py`, `AI/decision_engine/` | Deterministic source of truth that fuses scientific risk with recent community evidence to select `current_action`, `backup_action`, and human-review escalation. |
| **04 · Accessibility & Distress** | `backend/app/services/accessibility_*.py`, `distress_intelligence.py` | Adapts guidance for mobility, visual, hearing, and cognitive needs and detects urgent rescue/medical escalation signals. |
| **05 · Controlled AI & Gate** | `AI/ai_alert/`, `backend/app/services/ai_adapter.py` | Formats approved decisions into clear multilingual alerts via OpenAI Structured Outputs and validates every protected field before release. |
| **06 · Resilient Action** | `frontend/`, `backend/app/services/sms/`, `auto_dispatch.py` | Delivers alerts and coordinates response across the Web Risk Map, Volunteer Auto-Dispatch, Africa's Talking SMS, and Ops Command Center. |

<details>
<summary><b>🔎 Expand End-to-End Lifecycle Sequence Diagram (Mermaid)</b></summary>

```mermaid
sequenceDiagram
    autonumber
    participant Ext as 🛰️ USGS / NASA / Community
    participant Risk as 🌊 Risk Engine
    participant Dec as ⚖️ Decision Engine
    participant AI as 🤖 Controlled AI + Validator
    participant DB as 🗄️ MongoDB
    participant Out as 📱 SMS / Web / Volunteers

    Ext->>Risk: Environmental + seismic + field signals
    Risk->>Dec: Independent RiskAssessment (score, level, confidence)
    Dec->>DB: Load recent verified community evidence
    Dec->>Dec: Compute deterministic actions + escalation flag
    Dec->>AI: Protected decision payload + accessibility context
    AI->>AI: Generate structured multilingual alert & validate integrity
    AI->>DB: Persist risk snapshot, decision, alert, and AI log
    AI->>Out: Dispatch web alert, Africa's Talking SMS, & auto-match volunteers
```

</details>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## ✨ Platform Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌊 Independent Multi-Hazard Engines</h3>
      <p>Flood and earthquake hazards are evaluated separately so neither masks the other. Integrates live <b>NASA POWER</b>, <b>USGS</b>, and <b>GDACS</b> feeds with resilient outage handling and <code>NaN</code>-safe normalization.</p>
    </td>
    <td width="50%" valign="top">
      <h3>⚖️ Deterministic Decision Core</h3>
      <p>Combines scientific risk with verified <b>Community Reports</b> (rising water, blocked roads, structural damage, people trapped) to output authoritative safety actions and automatic <code>human_review_required</code> escalation.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🤖 Controlled Multilingual AI Alerts</h3>
      <p>Generates calm, plain-language, SMS-ready warnings in <b>English, Arabic (RTL), French, and Swahili</b> using OpenAI Structured Outputs — verified by a strict validator that blocks hallucinated risk scores or actions.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🛰️ Multi-Source Intelligence Correlation</h3>
      <p>Cross-checks satellite precipitation (<b>NASA POWER</b>), live seismic feeds (<b>USGS</b> &amp; <b>GDACS</b>), local ground <b>ESP32/LoRa</b> sensor telemetry, and verified community reports into one unified situation picture.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>♿ Accessibility &amp; Volunteer Auto-Dispatch</h3>
      <p>Supports public guest distress requests (no login required) with accessibility and medical needs (<code>mobility</code>, <code>visual</code>, <code>hearing</code>, <code>cognitive</code>, <code>pregnant</code>, <code>diabetes</code>) and atomically matches the best qualified responder.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📡 Low-Connectivity SMS &amp; LoRa IoT</h3>
      <p>Delivers alerts even when internet fails via <b>Africa's Talking SMS</b> (auto-switching Sandbox/Live URLs) and <b>ESP32 + SX1278 LoRa (433 MHz)</b> field nodes with ultrasonic flood, MPU6050 seismic, MQ-2 gas, and flame sensors.</p>
    </td>
  </tr>
</table>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🌐 Live Web Platform Tour

Live Production URL: **[https://monjed-app.vercel.app](https://monjed-app.vercel.app)**

| Route | Access Role | What It Does |
| :--- | :--- | :--- |
| **`/`** | Public | High-impact landing page with live multilingual SMS alert preview (`EN`, `SW`, `FR`, `AR`), dark/light mode, and platform walkthrough. |
| **`/help`** | Public (No Login) | Rapid distress & assistance intake with GPS capture, optional accessibility & medical support chips, and instant volunteer matching. |
| **`/map`** | Members (`citizen` / `volunteer` / `admin`) | Interactive Leaflet multi-zone risk map across 12 African & MENA zones with live flood/earthquake assessments and flood assessment simulator. |
| **`/report`** | Members | Community hazard reporting with AI-assisted report analysis (detecting trapped people, blocked roads, rising water) saved to MongoDB. |
| **`/trends`** | Members | Historical flood vs. earthquake risk trend visualizations powered by `/dashboard/risks`. |
| **`/volunteer`** | Public Auth | Dedicated Volunteer registration/login (with skills, vehicle type, passenger capacity) and Staff/Admin operations login tab. |
| **`/volunteer/dashboard`** | Volunteer | Private responder inbox (`/assistance/volunteers/me/requests`), mission lifecycle controls (`Start` → `Resolve`), and availability toggle. |
| **`/admin`** | Admin | Operations command center: live KPI overview, community report verification/resolution, assistance queue, user directory, flood pipeline runner, and **LoRa & IoT Cybersecurity Shield** (`Threat Level`, node provisioning, one-click quarantine, key rotation & live intrusion feed). |
| **`/admin/rescue-robot`** | Admin | Optional 3D Three.js Operations Simulation Sandbox for testing disaster scenarios and telemetry flows inside the admin suite. |
| **`/about` & `/contact`** | Public | Platform mission overview and validated contact intake persisted in MongoDB. |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔬 Scientific Risk Engines

### 🌊 Flood Risk Engine
- **Inputs:** `rainfall_1h_mm`, `rainfall_24h_mm`, `previous_rainfall_24h_mm`, `data_age_minutes`, geographic coordinates (`latitude`, `longitude`), and NASA POWER precipitation history.
- **Outputs:** Deterministic `risk_score` (`0–100`), `risk_level` (`low` / `moderate` / `high` / `critical`), `confidence` (`0.0–1.0`), human-readable `reasons`, `current_action`, and `backup_action`.
- **Resilience:** Explicitly flags `data_available: false` when upstream feeds return fill values (`-999`) instead of masking outages as safe.

### 🌎 Earthquake Risk Engine
- **Inputs:** Live **USGS** seismic GeoJSON events (magnitude, depth, distance from zone) corroborated with **GDACS** multi-source hazard intelligence.
- **Safety Guards:** Handles malformed upstream JSON, `null` geometries/properties, network outages, and `NaN` / `inf` values safely without false escalation.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🤖 Controlled Multilingual AI & Zero-Hallucination Contract

MONJED's AI communication layer (`AI/ai_alert/`) operates under a **strict safety contract**:

| Protected Backend Field | AI Allowed to Modify? | Validation Enforcement |
| :--- | :---: | :--- |
| `risk_score` & `risk_level` | ❌ **NEVER** | Verified with float-safe equality against backend payload |
| `confidence` & `hazards` | ❌ **NEVER** | Exact hazard type & score integrity check |
| `current_action` & `backup_action` | ❌ **NEVER** | Must preserve backend-approved protective guidance |
| `notification_required` | ❌ **NEVER** | AI cannot downgrade a backend-required alert |
| `alert_message` & SMS copy | ✅ **YES** | Rewritten into calm, accessible, plain-language `EN / AR / FR / SW` |

<details>
<summary><b>📄 View Sample Validated Alert Output & SMS Format</b></summary>

```json
{
  "language": "en",
  "hazards": [
    {
      "type": "flood",
      "risk_level": "critical",
      "risk_score": 88,
      "message": "Severe flash flooding detected in low-lying roads near your zone."
    }
  ],
  "final_decision": {
    "decision_status": "action_adjusted",
    "notification_required": true,
    "current_action": "Move away from flood-prone and low-lying areas and relocate to a safer elevated location if it is safe to do so.",
    "backup_action": "Do not walk or drive through floodwater. If safe movement is not possible, remain in the safest available elevated location and request assistance."
  }
}
```

Formatted SMS output:
```text
MONJED ALERT — FLOOD RISK: CRITICAL
DO: Move away from flood-prone and low-lying areas and relocate to a safer elevated location if it is safe to do so.
BACKUP: Do not walk or drive through floodwater. If safe movement is not possible, remain in the safest available elevated location and request assistance.
```

</details>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🧪 Optional Admin Operations Simulation Sandbox

Inside the Admin portal (`/admin/rescue-robot`), MONJED also includes an optional Three.js **Disaster Operations Simulation Sandbox** (`frontend/src/lib/rescueRobot/`) to visualize flood/earthquake scenario response, obstacle routing, and backend telemetry mirroring (`/rescue-robot/missions` & `/rescue-robot/telemetry`) alongside the core detection platform.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## ♿ Accessibility-First & Volunteer Auto-Dispatch

When a citizen submits a distress signal via `/help` (`POST /assistance/distress` or `POST /assistance/requests`):
1. **Guest Provisioning:** Citizens without an account can still request emergency help using only their phone number and zone.
2. **Need-Aware Skill Matching:** Selecting medical support needs (e.g., `pregnant` or `diabetes`) automatically enforces matching with a responder who holds `medical_support` skills; `mobility_assistance` and `transportation` prioritize responders with matching skills and vehicle capacity.
3. **Atomic Concurrency Safety:** Volunteers are claimed atomically (`claim_volunteer`) so two concurrent emergencies never double-book the same responder.
4. **Priority Queue Draining:** Higher-priority emergencies (`critical` → `high` → `moderate`) are automatically dispatched as soon as responders become available or resolve active missions.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 📡 Hardware IoT & LoRa Field Nodes

Located in [`Hardware/`](./Hardware/), MONJED includes ESP32-based offline disaster telemetry nodes for areas without cellular or internet coverage:

| Node | File | Hardware Components | Capabilities |
| :--- | :--- | :--- | :--- |
| **Field Sensor Transmitter** | `Hardware/Transmitter.ino` | ESP32, SX1278 LoRa (433 MHz), JSN-SR04T Waterproof Ultrasonic, MPU6050 IMU, MQ-2 Gas, Flame Sensors, DHT11, SH1106 OLED, Relays | Continuous flood depth, seismic vibration (`dynamicG`), fire/gas/rain sensing, local OLED + LED/buzzer alerts, LoRa packet broadcast, and cloud sync. |
| **Local Alert Receiver** | `Hardware/Receiver.ino` | ESP32, SX1278 LoRa (433 MHz), SH1106 128×64 OLED, Dual Buzzers, Status LEDs | Receives 433 MHz LoRa hazard packets offline, parses EQ/Water/Fire/Gas/Rain telemetry, cycles 4 live OLED monitor pages, and drives local visual/audio alarms. |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔌 API Reference

The FastAPI backend (`backend/app/main.py`) exposes modular, OpenAPI-documented endpoints:

| Domain | Endpoints | Auth |
| :--- | :--- | :--- |
| **Health & Root** | `GET /`, `GET /health` | Public |
| **Authentication** | `POST /auth/register`, `POST /auth/login`, `POST /auth/admin`, `POST /auth/verify-otp`, `POST /auth/contact` | Public (Admin registration blocked) |
| **Users & Profiles** | `GET /users`, `GET /users/{id}/profile`, `PATCH /users/{id}/profile` | JWT (`self` or `admin`) |
| **Risk Assessment** | `POST /risk/flood`, `POST /risk/earthquake` | Public |
| **Decision & Accessibility** | `POST /decision/from-risk`, `POST /accessibility/adapt` | Public |
| **Community Reports** | `POST /api/community-reports/analyze`, `POST /api/community-reports/submit`, `GET /api/community-reports`, `PATCH .../verify`, `PATCH .../resolve` | Submit: Public · Ops: `admin` |
| **Assistance & Volunteers** | `POST /assistance/distress`, `POST /assistance/requests`, `GET /assistance/volunteers/me/requests`, `POST /assistance/requests/{id}/start`, `POST .../resolve` | Distress: Public (rate-limited) · Ops: JWT |
| **Operations Pipelines** | `POST /pipeline/flood`, `POST /pipeline/earthquake` | `admin` only |
| **Dashboard & Analytics** | `GET /dashboard/overview`, `GET /dashboard/risks`, `GET /dashboard/decisions`, `GET /dashboard/alerts`, `GET /dashboard/zones/{zone_id}`, `GET /dashboard/recipients/count` | `/risks`: Members · Others: `admin` |
| **Rescue Robot Twin** | `GET /rescue-robot/health`, `POST /rescue-robot/missions`, `GET /rescue-robot/missions`, `POST /rescue-robot/telemetry`, `GET /rescue-robot/events` | `/health`: Public · Ops: `admin` |
| **LoRa IoT Gateway** | `POST /lora/ingest`, `POST /lora/ingest/encrypted`, `GET /lora/security-overview`, `POST /lora/devices`, `GET /lora/devices`, `PATCH /lora/devices/{id}/status`, `POST .../rotate-secret`, `GET /lora/security-events` | `/ingest*`: AES-256-CTR + HMAC-SHA256 + Anti-Replay · Admin: `admin` |
| **SMS Delivery** | `POST /sms/simulate`, `GET /sms/status` | `admin` only |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🛠️ Tech Stack

<div align="center">

#### Frontend & 3D Visualization
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

#### Backend, AI & Persistence
![Python](https://img.shields.io/badge/Python_3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic_v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI_Structured_Outputs-412991?style=for-the-badge&logo=openai&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)

#### Hardware & DevOps
![ESP32](https://img.shields.io/badge/ESP32-E7352C?style=for-the-badge&logo=espressif&logoColor=white)
![LoRa](https://img.shields.io/badge/LoRa_433MHz-0B3D91?style=for-the-badge&logo=radio&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions_CI-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 📂 Repository Blueprint

```text
MONJED/
├── api/                             # Vercel Python Serverless entrypoint (api/index.py)
├── assets/                          # Animated SVG banners, 3D hero showcase & architecture visuals
│   ├── banner.svg                   # Animated 3D radar hero header
│   ├── architecture.svg             # Animated 5-layer resilience pipeline
│   ├── divider.svg                  # Animated glowing horizon pulse divider
│   └── hero-3d.jpg                  # 3D holographic multi-hazard detection command table
├── frontend/                        # React 19 + Vite + Tailwind + Leaflet + Three.js
│   ├── src/pages/                   # Landing, Map, Help, Report, Trends, Volunteer, Admin, RescueRobot
│   ├── src/components/              # RiskMap, FloodAssessPanel, LoRaSecurityPanel, RescueScene, Shells
│   ├── src/lib/rescueRobot/         # Optional Ops simulation engine & hardware interfaces
│   └── vercel.json                  # SPA rewrites + HTTP security headers
├── backend/                         # FastAPI production API
│   ├── app/routers/                 # Auth, Users, Flood, Earthquake, Pipeline, Assistance, Dashboard, SMS, LoRa, Robot
│   ├── app/services/                # Intelligence layer (USGS/NASA/GDACS), LoRa Security, SMS, Voice, Auth, Stores
│   ├── app/engines/                 # Deterministic decision engine & volunteer matching engine
│   └── scripts/                     # Admin seeding & diagnostics
├── AI/                              # Standalone AI & Risk Intelligence modules
│   ├── ai_alert/                    # OpenAI client, prompts, schemas, strict validator, formatters
│   ├── decision_engine/             # Deterministic operational decision logic
│   └── risk_engine/                 # Independent flood & earthquake scoring engines
├── database/                        # MongoDB repositories, deterministic indexes & connection manager
├── Hardware/                        # ESP32 + SX1278 LoRa Transmitter & Receiver firmware (HMAC-SHA256 + Anti-Replay)
├── docs/                            # Executive Product Presentation (MONJED_Presentation.pdf inline viewer + MONJED_Presentation.pptx)
├── Dockerfile                       # Production FastAPI + AI container image (published to GHCR)
├── vercel.json                      # Vercel Serverless Python API routing
├── render.yaml                      # Render production blueprint
└── .github/workflows/               # MONJED CI (233+ tests), ESP32 Firmware CI, GHCR Docker Publish & OpenAI Smoke
```

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🚀 Quick Start & Deployment

<details open>
<summary><b>⚡ 1. Run Frontend Locally (React + Vite)</b></summary>

```bash
git clone https://github.com/MONJED-AI/MONJED.git
cd MONJED/frontend
npm ci
npm run dev
```

</details>

<details>
<summary><b>🧠 2. Run Backend API Locally (FastAPI + MongoDB)</b></summary>

```bash
cd MONJED/backend
cp .env.example .env
pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

Seed an initial administrator account:
```bash
cd MONJED/backend
python scripts/seed_admin.py
```

</details>

<details>
<summary><b>🐳 3. Run via Official Docker Package (GHCR)</b></summary>

```bash
docker pull ghcr.io/monjed-ai/monjed-api:latest
docker run -p 8000:8000 --env-file backend/.env ghcr.io/monjed-ai/monjed-api:latest
```

</details>

<details>
<summary><b>🔑 4. Key Environment Variables</b></summary>

| Variable | Service | Purpose |
| :--- | :--- | :--- |
| `MONGO_URI` / `MONGO_DB_NAME` | Backend | MongoDB Atlas or local connection string (`Monjed`) |
| `JWT_SECRET` | Backend | 32+ character signing key for HS256 access tokens |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Backend / AI | Structured multilingual alert generation |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Backend | HTTPS email OTP delivery (preferred on Render) |
| `AFRICAS_TALKING_USERNAME` / `AFRICAS_TALKING_API_KEY` | Backend | SMS delivery (`sandbox` auto-routes to sandbox; live username routes to production) |
| `CORS_ORIGINS` / `CORS_ORIGIN_REGEX` | Backend | Allowed frontend origins |
| `VITE_API_BASE_URL` | Frontend | Backend API base URL (`https://monjed-api.vercel.app` in production) |

</details>

<details>
<summary><b>🧪 5. Run Automated Tests & Security Audits</b></summary>

```bash
# Frontend ESLint, Security Audit (0 vulnerabilities) & Production Build
cd frontend && npm ci && npm audit && npm run lint && npm run build

# Full Backend Pytest Suite (233 passed, 0 failed; live-API smoke tests auto-skipped without keys)
cd backend && pytest app --ignore=app/routers/test_ui.py -v
```

</details>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🛡️ Security & Cyber-Defense Architecture

- **End-to-End LoRa / IoT Cryptographic Gateway (`AES-256-CTR + HMAC-SHA256`)**:
  - **Encrypt-then-MAC (`POST /lora/ingest/encrypted`)** & **Signed Telemetry (`POST /lora/ingest`)**: Derives independent 256-bit `enc_key` and `mac_key` subkeys per field node (`MONJED-NODE-01`, etc.) and verifies `HMAC-SHA256` in constant time **before** decrypting (powered by `mbedTLS` on ESP32 and `cryptography` on FastAPI).
  - **Triple-Layer Anti-Replay**: Enforces UTC timestamp drift window (`±60s`), strict monotonic sequence counters (`seq > last_seq`), and a per-device nonce replay cache.
  - **Anti-DoS & Auto-Quarantine**: Dual sliding-window rate limiting (per-device + per-IP), global `1 MB` HTTP payload size guard (`413`), automatic node quarantine after repeated spoofing attempts, admin kill-switch (`active / quarantined / revoked`), and one-click 256-bit secret rotation.
  - **Byzantine Cross-Node Consensus & Jamming Watchdog**: Flags single-node anomaly mismatches against neighboring nodes in the same zone and detects silent/possibly jammed nodes in `GET /lora/security-overview` and the live **Admin LoRa Security Shield** dashboard.
- **Hardened Authentication & RBAC**: PBKDF2-SHA256 (`310,000` iterations), signed HS256 JWTs verified against live DB roles, OTP challenges with 60s resend cooldown and max-attempt lockout, and public registration locked strictly to `citizen` and `volunteer`.
- **Protected Critical Endpoints**: `/pipeline/*`, `/dashboard/*`, `/sms/*`, `/lora/devices*`, and `/rescue-robot/*` require authenticated `admin` roles; `/assistance/distress` enforces dual IP + phone sliding-window rate limiting.
- **Global HTTP Hardening Middleware & Zero Frontend Vulnerabilities**: Strict deployment-scoped CORS regex, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/auth` & `/lora`, and **`0` npm audit vulnerabilities**.
- **Code-Split Bundle & Full CI/CD**: `React.lazy` route splitting keeps initial JS lightweight (`~98 KB` gzipped); protected `main` branch runs **MONJED CI** (`233+` backend tests + ESLint + Vite build), **GHCR Docker Package Publishing**, and optional **Live OpenAI Smoke Tests** (`openai-smoke.yml`), with automatic production deploys to [monjed-ai.vercel.app](https://monjed-ai.vercel.app).

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🗺️ Roadmap

- [x] **Phase 1 — Core Engines & Persistence**: Independent Flood & Earthquake risk engines, deterministic Decision Core, MongoDB repositories & indexes.
- [x] **Phase 2 — Controlled Multilingual AI & SMS**: OpenAI Structured Outputs (`EN`, `AR`, `FR`, `SW`), strict output validator, and Africa's Talking SMS integration.
- [x] **Phase 3 — Web Platform, Volunteer Dispatch & 3D Twin**: React 19 + Leaflet Risk Map, Accessibility-aware Help & Volunteer Auto-Dispatch, Three.js Rescue Robot Digital Twin, Security Hardening, GitHub Actions CI, and Vercel Production Launch (`v1.0.0`).
- [ ] **Phase 4 — Physical Hardware Bridge & Voice TTS**: Live ESP32/LoRa gateway streaming directly into `/rescue-robot/telemetry` and multilingual neural Voice TTS alerts for low-literacy & visually impaired communities.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 👥 Built by MONJED

<div align="center">

<a href="https://github.com/MONJED-AI">
  <img src="https://img.shields.io/badge/ORGANIZATION-MONJED-1D4ED8?style=for-the-badge&logo=github&logoColor=white" alt="MONJED Organization" />
</a>
<a href="https://monjed-app.vercel.app">
  <img src="https://img.shields.io/badge/LAUNCH_WEB_APP-monjed--app.vercel.app-0D9488?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch MONJED" />
</a>
<a href="https://github.com/MONJED-AI/MONJED/releases/tag/v1.0.0">
  <img src="https://img.shields.io/badge/LATEST_RELEASE-v1.0.0-F59E0B?style=for-the-badge&logo=github&logoColor=white" alt="Latest Release v1.0.0" />
</a>

<br/><br/>

<sub><b>MONJED</b> — <i>From Risk Intelligence to Resilient Action.</i></sub>

</div>
