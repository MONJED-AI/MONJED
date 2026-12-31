<div align="center">

<!-- Animated Continental Radar & 54-Nation Hero Banner -->
<img src="./assets/banner.svg" alt="MONJED — Continental Multi-Hazard Early Warning & Public Safety Platform" width="100%" />

<br/><br/>

<!-- Animated Typing Headline -->
<a href="https://monjed-app.vercel.app">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=18&duration=3000&pause=850&color=34D399&center=true&vCenter=true&width=900&lines=Real-Time+Multi-Hazard+Early+Warning+Across+All+54+African+Nations.;The+System+Decides.+AI+Communicates.;OASIS+CAP+v1.2+%2B+Multilingual+Prompt+Guard+%2B+Fail-Closed+AI+Stack.;4-Language+UI+%26+20+Natural+Voice+Broadcasts+(EN+%C2%B7+AR+RTL+%C2%B7+FR+%C2%B7+SW).;AES-256-CTR+%2B+HMAC-SHA256+LoRa+IoT+%26+Multi-Device+Session+Defense." alt="MONJED Animated Tagline" />
</a>

<br/>

<!-- Primary Live Action & CI Badges -->
[![Live Platform](https://img.shields.io/badge/LIVE_PLATFORM-monjed--app.vercel.app-10B981?style=for-the-badge&logo=vercel&logoColor=white)](https://monjed-app.vercel.app)
[![Live API](https://img.shields.io/badge/LIVE_API-monjed--api.vercel.app-0284C7?style=for-the-badge&logo=fastapi&logoColor=white)](https://monjed-api.vercel.app/health)
[![AI Intelligence](https://img.shields.io/badge/AI_STACK-OASIS_CAP_v1.2_%2B_Guard-7C3AED?style=for-the-badge&logo=openai&logoColor=white)](https://monjed-api.vercel.app/ai/status)
[![54 Nations Live Feed](https://img.shields.io/badge/LIVE_TELEMETRY-54_African_Nations-2563EB?style=for-the-badge&logo=leaflet&logoColor=white)](https://monjed-api.vercel.app/dashboard/live-feeds)
[![Open PowerPoint Live](https://img.shields.io/badge/PITCH_DECK-Open_PowerPoint_Live-D24726?style=for-the-badge&logo=microsoftpowerpoint&logoColor=white)](https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx)
[![Release](https://img.shields.io/github/v/release/MONJED-AI/MONJED?style=for-the-badge&color=2563EB&logo=github)](https://github.com/MONJED-AI/MONJED/releases/tag/v1.0.0)
[![MONJED CI](https://img.shields.io/github/actions/workflow/status/MONJED-AI/MONJED/ci.yml?branch=main&label=CI%20SUITE&style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/MONJED-AI/MONJED/actions/workflows/ci.yml)
[![ESP32 Firmware CI](https://img.shields.io/github/actions/workflow/status/MONJED-AI/MONJED/firmware-ci.yml?branch=main&label=ESP32%20LORA%20CI&style=for-the-badge&logo=espressif&logoColor=white)](https://github.com/MONJED-AI/MONJED/actions/workflows/firmware-ci.yml)
[![Zero-Trust Security](https://img.shields.io/badge/SECURITY-AES--256--CTR%20%2B%20HMAC-F59E0B?style=for-the-badge&logo=letsencrypt&logoColor=white)](#-security--cyber-defense-architecture)

<!-- Quick Navigation Bar -->
<p>
  <a href="#-live-continental-telemetry-54-nations">54-Nation Telemetry</a> ·
  <a href="#-the-problem--why-monjed">The Problem</a> ·
  <a href="#%EF%B8%8F-animated-system-architecture">Architecture</a> ·
  <a href="#-multilingual-voice--rtl-accessibility">Voice &amp; RTL</a> ·
  <a href="#-live-web-platform-tour">Web Platform</a> ·
  <a href="#-hardware-iot--lora-field-nodes">LoRa Hardware</a> ·
  <a href="#-security--cyber-defense-architecture">Cyber Defense</a> ·
  <a href="#-api-reference">API</a> ·
  <a href="#-quick-start--deployment">Quick Start</a>
</p>

<br/>

<!-- 3D Multi-Hazard Detection & Early Warning Showcase -->
<img src="./assets/hero-3d.jpg" alt="MONJED 3D Multi-Hazard Disaster Detection and Early Warning Command Center" width="100%" />

<sub><i>Real-Time Multi-Hazard Early Warning Intelligence — Correlating Live Open-Meteo Rainfall, USGS Seismic Feeds, NASA POWER, GDACS &amp; Off-Grid ESP32/LoRa Field Stations Across Africa.</i></sub>

</div>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🌍 Live Continental Telemetry (54 Nations)

<div align="center">
  <img src="./assets/africa-telemetry.svg" alt="MONJED Animated 54-Nation Telemetry, Seismic Stream & Rainfall Matrix" width="100%" />
</div>

<br/>

MONJED continuously monitors **all 54 sovereign African nations** via live keyless scientific feeds (`GET /dashboard/live-feeds`), rendered on a crisp **2K satellite Africa map + 50m GeoJSON vector borders + 0.2ms HiDPI Canvas animated beacon overlay**:
- **Live Weather & Rainfall (54/54 nations):** Hourly and 24-hour precipitation, temperature, and wind speed from **Open-Meteo**, evaluated by MONJED's deterministic flood engine (`calculate_flood_risk`).
- **Live Seismic Monitoring (Continent-Wide):** Real `M >= 2.0` earthquakes across Africa from the **USGS Earthquake Hazards Program**, correlated by distance and depth through the independent seismic engine (`calculate_earthquake_risk`).
- **Zero-Jank Moment-by-Moment Sync:** Auto-refreshes every **30 seconds** with synchronized client pub/sub (`liveFeeds.js`), isolated GPU scroll layers, and a **45-second** thread-safe backend cache.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🚨 The Problem & Why MONJED

During floods, earthquakes, severe storms, and extreme heat, **receiving a raw technical alert is rarely enough to save a life.**

Frontline communities face compounding operational barriers:
- **Zero or degraded power and mobile coverage** right when storms hit hardest.
- **Blocked roads, flooded bridges, and rapidly shifting ground hazards** not visible in satellite feeds alone.
- **Language barriers and technical jargon** that cost families critical evacuation minutes.
- **Unmet accessibility and medical needs** (mobility limitations, visual or hearing impairments, pregnancy, diabetes, or elderly neighbors needing escorted evacuation).
- **Fragmented response** where urgent distress signals never reach the nearest qualified local volunteer.

### Traditional Warning Systems vs. MONJED

| Dimension | Traditional Early Warning | 🌍 MONJED Platform |
| :--- | :--- | :--- |
| **Continental Scope** | Isolated static bulletins | **All 54 African nations** live on a crisp 2K satellite + GeoJSON + animated Canvas map |
| **Hazard Modeling** | Blended or opaque alerts | Independent **Flood** & **Earthquake** engines (`0–100` score + confidence + explainable reasons) |
| **Decision Authority** | Uncontrolled AI or rigid text | **Deterministic Backend Decision Core** — *"The system decides. AI communicates."* |
| **AI Safety Gate** | Prone to drift & hallucination | Strict JSON schema + **Zero-Hallucination Output Validator** |
| **Voice & Languages** | English-only plain text | **Full 4-Language UI (`EN`, `AR RTL`, `FR`, `SW`)** + **20 Natural Human Voice MP3 Broadcasts** |
| **Last-Mile Action** | Stops at publishing a banner | **Volunteer Auto-Dispatch**, **Africa's Talking SMS**, **Solar ESP32 + LoRa 433 MHz Field Nodes** |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🎯 Core Architectural Principle

> ### **"The system decides. AI communicates."**
>
> **`Live Scientific Signals` ➔ `Community Ground Truth` ➔ `Deterministic Decision Core` ➔ `Controlled Multilingual AI + Validator` ➔ `Voice / Web / SMS / Rescue Dispatch`**

Artificial Intelligence is **strictly prohibited** from computing risk scores, modifying severity levels, inventing evacuation guidance, or overriding backend safety decisions. Every AI-formatted alert is validated against protected backend values before release.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🏗️ Animated System Architecture

<div align="center">
  <img src="./assets/architecture.svg" alt="MONJED Animated 5-Layer Deterministic Resilience Pipeline" width="100%" />
</div>

### Layer-by-Layer Architecture Breakdown

| Layer | Module(s) | Core Responsibility |
| :--- | :--- | :--- |
| **01 · Signal & Telemetry** | `backend/app/services/live_feed_service.py`, `intelligence/`, `Hardware/` | Ingests live Open-Meteo rainfall/wind/temp, USGS seismic events, NASA POWER, GDACS, community reports, and encrypted ESP32/LoRa sensor packets. |
| **02 · Scientific Risk** | `AI/risk_engine/`, `backend/app/services/*_risk.py` | Independently calculates flood and earthquake risk scores (`0–100`), levels (`low` / `moderate` / `high` / `critical`), confidence, and human-readable reasons. |
| **03 · Decision Core** | `backend/app/engines/decision.py`, `AI/decision_engine/` | Deterministic source of truth fusing scientific risk with verified ground evidence to select `current_action`, `backup_action`, and human-review escalation. |
| **04 · Accessibility & Distress** | `backend/app/services/accessibility_*.py`, `distress_intelligence.py` | Adapts protective steps for mobility, visual, hearing, and medical needs and prioritizes urgent rescue escalation signals. |
| **05 · Controlled AI & Gate** | `AI/ai_alert/`, `backend/app/routers/ai_intelligence.py`, `ai_adapter.py` | Enforces NFKC/BiDi prompt-injection guarding, fail-closed multi-hazard composition, OASIS CAP v1.2 JSON+XML + GSM-7/UCS-2 SMS + SSML voice formatting, and zero-hallucination field validation. |
| **06 · Resilient Action** | `frontend/`, `backend/app/services/sms/`, `auto_dispatch.py` | Delivers alerts via the 4-language Web Platform, 20 natural voice broadcasts, Volunteer Auto-Dispatch, Africa's Talking SMS, and Ops Command Center. |

<details>
<summary><b>🔎 Expand End-to-End Lifecycle Sequence Diagram (Mermaid)</b></summary>

```mermaid
sequenceDiagram
    autonumber
    participant Ext as 🛰️ Open-Meteo / USGS / LoRa / Ground
    participant Risk as 🌊 Independent Risk Engines
    participant Dec as ⚖️ Deterministic Decision Core
    participant AI as 🤖 Controlled AI + Validator
    participant DB as 🗄️ MongoDB Atlas
    participant Out as 🔊 Web Map / Voice / SMS / Volunteers

    Ext->>Risk: Live weather, seismic, LoRa & community signals
    Risk->>Dec: Separate Flood & Seismic scores (0-100) + confidence
    Dec->>DB: Load recent verified community evidence
    Dec->>Dec: Compute deterministic actions + escalation flag
    Dec->>AI: Protected decision payload + accessibility profile
    AI->>AI: Format multilingual alert & verify protected fields
    AI->>DB: Persist risk snapshot, decision, alert & audit log
    AI->>Out: Update 54-nation map, play voice alerts, send SMS & dispatch volunteers
```

</details>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔊 Multilingual Voice & RTL Accessibility

<div align="center">
  <img src="./assets/voice-multilingual.svg" alt="MONJED 4-Language Natural Voice and CAP Alert Broadcast Studio" width="100%" />
</div>

<br/>

- **Instant 4-Language Navbar Switcher (`EN`, `AR`, `FR`, `SW`):** One-click language switching persisted across sessions with full native **RTL layout** for Arabic while keeping map coordinates and visualizations razor-sharp.
- **20 Natural Human Voice Alert Broadcasts (`frontend/public/audio/alerts/`):** Pre-generated expressive neural human MP3 voice alerts across all **5 hazard types** (`flood`, `earthquake`, `storm`, `heat`, `landslide`) × **4 languages** (`EN`, `AR`, `FR`, `SW`) with animated audio visualizer bars and progress playback.
- **CAP 3-Second Clarity Standard:** Every alert preview exposes `Severity · Urgency · Certainty · Action window`, color-universal icons (`RiskBadge`), and accessibility adaptations (`Standard`, `Audio guidance`, `Visual captions`, `Mobility support`).

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## ✨ Platform Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌍 Crisp 2K 54-Nation Africa Monitor</h3>
      <p>Full-continent 2K Day/Night satellite imagery paired with infinite-resolution 50m GeoJSON borders and a dedicated <b>0.2ms HiDPI Canvas beacon overlay</b> rendering live animated green/amber/red radar stations and USGS seismic shockwaves at 60fps.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🌊 Independent Multi-Hazard Engines</h3>
      <p>Flood and earthquake hazards are never blended into one misleading index. Live <b>Open-Meteo</b>, <b>USGS</b>, <b>NASA POWER</b>, and <b>GDACS</b> feeds are scored separately with resilient outage guards and <code>NaN</code>-safe normalization.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚖️ Deterministic Decision Core &amp; AI Gate</h3>
      <p>Fuses scientific risk with verified <b>Community Reports</b> (rising water, blocked roads, structural damage, trapped residents). OpenAI Structured Outputs rewrite approved messages into plain language while the strict validator blocks any score or action drift.</p>
    </td>
    <td width="50%" valign="top">
      <h3>♿ Public SOS &amp; Volunteer Auto-Dispatch</h3>
      <p>Zero-account 4-language emergency intake (<code>/help</code>) featuring an interactive <b>8-hazard selector</b>, all <b>6 backend request types</b> with automatic dispatch priority, searchable <b>54-country picker</b> with E.164 dial-code helper, live GPS lock, people stepper, synced 8-hazard Preparedness Drawer, and medical/accessibility matching with atomic responder claiming (<code>claim_volunteer</code>).</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎬 2.5D Scroll-Driven Story &amp; Adaptive Themes</h3>
      <p>Calm <b>Nordic Mist-Slate</b> daylight canvas and <b>Deep Maritime Navy</b> dark mode (WCAG AA ≥ 4.5:1), Framer Motion micro-interactions, and a 5-scene scroll-driven 2.5D parallax story at <code>/about</code>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📡 Off-Grid SMS &amp; LoRa 433 MHz Field Nodes</h3>
      <p>Continues operating when power and mobile towers fail using <b>Africa's Talking SMS</b> and solar-backed <b>ESP32 + SX1278 LoRa (433 MHz)</b> sensor nodes with encrypted telemetry and local OLED/buzzer alarms.</p>
    </td>
  </tr>
</table>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🌐 Live Web Platform Tour

Live Production URL: **[https://monjed-app.vercel.app](https://monjed-app.vercel.app)**

| Route | Access Role | What It Does |
| :--- | :--- | :--- |
| **`/`** | Public | Flagship landing experience with 54-nation live Africa monitor, 4-language switcher (`EN/AR/FR/SW`), calm live telemetry ticker, enriched 6-hazard directory, animated 20-voice `AlertSimulator` with 5-bar audio equalizer, 5-step Before/During/After preparedness guide, coverage spread, and 8-item animated FAQ. |
| **`/about`** | Public | Full-bleed 5-scene scroll-driven **2.5D parallax visual story** walking through Africa watch, solar LoRa stations, independent engines, voice-to-rescue response, and emergency actions. |
| **`/help`** | Public (No Login) | Full 4-language (`EN/AR/FR/SW` + RTL) emergency help intake with interactive **8-hazard card grid**, all **6 dispatch request types** + automatic priority calculation, searchable 54-country zone picker with dial-code helper, live GPS lock, people stepper, synced 8-hazard preparedness drawer, and instant volunteer matching. |
| **`/map`** | Members (`citizen` / `volunteer` / `admin`) | Interactive Leaflet multi-hazard map synced with live 54-country feeds, independent flood/earthquake layers, and rule-based flood assessment panel. |
| **`/report`** | Members | Community ground hazard reporting with AI-assisted severity extraction persisted directly to MongoDB. |
| **`/trends`** | Members | Subtractive-visual flood vs. earthquake risk trend charts and multi-zone comparison panel powered by `/dashboard/risks`. |
| **`/volunteer`** | Public Auth | Dedicated Volunteer onboarding/login (skills, vehicle type, passenger capacity) and Staff/Admin operations login. |
| **`/volunteer/dashboard`** | Volunteer | Private responder inbox (`/assistance/volunteers/me/requests`), mission lifecycle controls (`Start` ➔ `Resolve`), and live availability toggle. |
| **`/admin`** | Admin | Operations command center: live KPI overview, **AI Intelligence Center** (live prompt-guard telemetry, multilingual report analyzer, CAP v1.2 / SMS / SSML preview), community report verification/resolution, assistance dispatch queue, user directory, flood/quake pipeline runner, and **LoRa Cyber-Defense Shield** (`Threat Level`, node provisioning, one-click quarantine, secret rotation & intrusion feed). |
| **`/admin/rescue-robot`** | Admin | Interactive Three.js Operations Simulation Sandbox for visualizing flood/earthquake scenarios, routing, and telemetry mirroring. |
| **`/contact`** | Public | Validated institutional & municipal partnership intake persisted in MongoDB. |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🛡️ Security & Cyber-Defense Architecture

<div align="center">
  <img src="./assets/security-shield.svg" alt="MONJED Zero-Trust LoRa Cryptographic Gateway and Multi-Device Session Shield" width="100%" />
</div>

<br/>

- **End-to-End LoRa / IoT Cryptographic Gateway (`AES-256-CTR + HMAC-SHA256`):**
  - **Encrypt-then-MAC (`POST /lora/ingest/encrypted`)** & **Signed Telemetry (`POST /lora/ingest`):** Derives independent 256-bit `enc_key` and `mac_key` subkeys per field node and verifies `HMAC-SHA256` in constant time **before** decrypting (`mbedTLS` on ESP32 ↔ `cryptography` on FastAPI).
  - **Triple-Layer Anti-Replay:** Enforces UTC timestamp drift window (`±60s`), strict monotonic sequence counters (`seq > last_seq`), and a per-device nonce replay cache.
  - **Anti-DoS & Auto-Quarantine:** Dual sliding-window rate limiting (per-device + per-IP), global `1 MB` payload guard (`413`), automatic quarantine on repeated spoofing attempts, admin kill-switch (`active / quarantined / revoked`), and one-click 256-bit key rotation.
  - **Byzantine Cross-Node Consensus & Jamming Watchdog:** Flags single-node anomaly mismatches against neighboring nodes and detects silent/jammed nodes inside `GET /lora/security-overview` and the Admin LoRa Shield.
- **Multi-Device Session Security & Active Device Guard:**
  - Tracks every active login session with device/browser metadata, notifies the original active device in real time when another device signs into the same account (`SecuritySessionGuard.jsx`), and lets users revoke sessions immediately.
- **Hardened Authentication & Zero Frontend Vulnerabilities:**
  - PBKDF2-SHA256 (`310,000` iterations), signed HS256 JWTs verified against live DB roles, email OTP verification with resend cooldown and lockout, strict HTTP security headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on `/auth` & `/lora`), and **`0` npm audit vulnerabilities**.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🤖 Controlled Multilingual AI & Zero-Hallucination Contract

MONJED's 5-pillar AI communication stack (`AI/ai_alert/` + `backend/app/routers/ai_intelligence.py`, verified by **344 passing automated & red-team tests**) enforces a strict fail-closed safety contract:

- **Canonical 6-Hazard × 4-Language Engine (`constants.py`):** Single source of truth across `flood`, `earthquake`, `storm`, `heat`, `landslide`, and `coastal` in `EN`, `AR`, `FR`, and `SW`.
- **Multilingual Prompt-Injection Guard (`prompt_guard.py`):** NFKC normalization, invisible/BiDi control-character stripping, `</untrusted_report>` tag-breakout blocking across `EN/AR/FR/SW`, and zero-PII keyed HMAC-SHA256 telemetry — always preserving genuine life-safety distress phrases.
- **Fail-Closed Provenance-Aware Composer (`failsafe_composer.py` & `alert_service.py`):** Strictly validates backend payloads (rejecting malformed scores, NaN/Inf, booleans, and split-brain `notification_required` flags), prioritizes highest-severity multi-hazard events, and falls back deterministically whenever an upstream LLM is offline.
- **OASIS CAP v1.2 + GSM-7/UCS-2 SMS + SSML Voice (`cap_formatter.py` & `alert_formatter.py`):** Emits XML-safe OASIS CAP v1.2 JSON and XML, true GSM-7 (`160/153` septet budget with 2-septet extension counting) and UCS-2 (`70/67` UTF-16) SMS chunking, and XML-escaped action-first SSML voice scripts.

| Protected Backend Field | AI Allowed to Modify? | Validation Enforcement |
| :--- | :---: | :--- |
| `risk_score` & `risk_level` | ❌ **NEVER** | Float-safe exact equality check against backend payload |
| `confidence` & `hazards` | ❌ **NEVER** | Exact hazard type & score integrity check |
| `current_action` & `backup_action` | ❌ **NEVER** | Must preserve backend-approved protective guidance |
| `notification_required` | ❌ **NEVER** | AI cannot suppress or downgrade a required warning |
| `alert_message`, CAP & SMS copy | ✅ **YES** | Formatted into calm, plain-language `EN / AR / FR / SW` |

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

## 📡 Hardware IoT & LoRa Field Nodes

Located in [`Hardware/`](./Hardware/), MONJED includes ESP32-based offline disaster telemetry nodes verified on every push by GitHub Actions **ESP32 LoRa Firmware CI**:

| Node | File | Hardware Components | Capabilities |
| :--- | :--- | :--- | :--- |
| **Field Sensor Transmitter** | [`Hardware/Transmitter.ino`](./Hardware/Transmitter.ino) | ESP32, SX1278 LoRa (433 MHz), JSN-SR04T Waterproof Ultrasonic, MPU6050 IMU, MQ-2 Gas, Flame Sensors, DHT11, SH1106 OLED, Relays | Continuous flood depth, seismic vibration (`dynamicG`), fire/gas/rain sensing, local OLED + LED/buzzer alerts, encrypted LoRa packet broadcast, and cloud sync. |
| **Local Alert Receiver** | [`Hardware/Receiver.ino`](./Hardware/Receiver.ino) | ESP32, SX1278 LoRa (433 MHz), SH1106 128×64 OLED, Dual Buzzers, Status LEDs | Receives 433 MHz LoRa hazard packets offline, parses EQ/Water/Fire/Gas/Rain telemetry, cycles 4 live OLED monitor pages, and triggers local audio/visual alarms. |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔌 API Reference

The FastAPI backend ([`backend/app/main.py`](./backend/app/main.py)) exposes modular, OpenAPI-documented routes:

| Domain | Key Endpoints | Access |
| :--- | :--- | :--- |
| **Health & Live Telemetry** | `GET /`, `GET /health`, `GET /dashboard/live-feeds` | Public (54 nations live Open-Meteo + USGS) |
| **Authentication & Sessions** | `POST /auth/register`, `POST /auth/login`, `POST /auth/admin`, `POST /auth/verify-otp`, `GET /auth/sessions`, `DELETE /auth/sessions/{id}`, `POST /auth/contact` | Public / JWT (Multi-device session guard) |
| **Users & Profiles** | `GET /users`, `GET /users/{id}/profile`, `PATCH /users/{id}/profile` | JWT (`self` or `admin`) |
| **Risk & Decision Engines** | `POST /risk/flood`, `POST /risk/earthquake`, `POST /decision/from-risk`, `POST /accessibility/adapt` | Public |
| **Community Reports** | `POST /api/community-reports/analyze`, `POST /api/community-reports/submit`, `GET /api/community-reports`, `PATCH .../verify`, `PATCH .../resolve` | Submit: Public · Ops: `admin` |
| **AI Intelligence Center** | `GET /ai/status`, `POST /ai/analyze-report`, `POST /ai/compose-alert`, `POST /ai/format-alert` | `/status` & `/analyze-report`: Public · Compose/Format: `admin` |
| **Assistance & Volunteers** | `POST /assistance/distress`, `POST /assistance/requests` (8 hazards · 6 types), `GET /assistance/volunteers/me/requests`, `POST /assistance/requests/{id}/start`, `POST .../resolve` | Distress: Public (rate-limited) · Ops: JWT |
| **Operations Pipelines** | `POST /pipeline/flood`, `POST /pipeline/earthquake` | `admin` only |
| **Dashboard & Analytics** | `GET /dashboard/overview`, `GET /dashboard/risks`, `GET /dashboard/decisions`, `GET /dashboard/alerts`, `GET /dashboard/zones/{zone_id}` | `/risks`: Members · Others: `admin` |
| **LoRa IoT Gateway** | `POST /lora/ingest`, `POST /lora/ingest/encrypted`, `GET /lora/security-overview`, `POST /lora/devices`, `PATCH /lora/devices/{id}/status`, `POST .../rotate-secret` | `/ingest*`: AES-256-CTR + HMAC-SHA256 · Admin: `admin` |
| **Rescue Robot Sandbox** | `GET /rescue-robot/health`, `POST /rescue-robot/missions`, `POST /rescue-robot/telemetry`, `GET /rescue-robot/events` | `/health`: Public · Ops: `admin` |
| **SMS Delivery** | `POST /sms/simulate`, `GET /sms/status` | `admin` only |

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🛠️ Tech Stack

<div align="center">

#### Frontend, Geospatial & Motion
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-0055FF?style=for-the-badge&logo=framer&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

#### Backend, AI & Persistence
![Python](https://img.shields.io/badge/Python_3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic_v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI_Structured_Outputs-412991?style=for-the-badge&logo=openai&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)

#### Hardware & CI/CD
![ESP32](https://img.shields.io/badge/ESP32-E7352C?style=for-the-badge&logo=espressif&logoColor=white)
![LoRa](https://img.shields.io/badge/LoRa_433MHz-0B3D91?style=for-the-badge&logo=radio&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_GHCR-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions_CI-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 📂 Repository Blueprint

```text
MONJED/
├── api/                             # Vercel Python Serverless entrypoint (api/index.py)
├── assets/                          # Animated README SVG suites & 3D showcase
│   ├── banner.svg                   # Animated continental radar hero banner
│   ├── africa-telemetry.svg         # Animated 54-nation telemetry & seismograph showcase
│   ├── architecture.svg             # Animated 5-layer deterministic resilience pipeline
│   ├── voice-multilingual.svg       # Animated 4-language neural voice equalizer studio
│   ├── security-shield.svg          # Animated Zero-Trust LoRa & session defense diagram
│   ├── divider.svg                  # Dual-pulse animated horizon divider
│   └── hero-3d.jpg                  # 3D multi-hazard operations showcase
├── frontend/                        # React 19 + Vite 8 + Tailwind 4 + Framer Motion + Leaflet + Three.js
│   ├── public/audio/alerts/         # 20 expressive human MP3 alerts (5 hazards × EN/AR/FR/SW)
│   ├── public/geo/                  # 50m Natural Earth GeoJSON for all 54 African nations
│   ├── public/textures/             # 2K Africa Day & Night satellite relief imagery
│   ├── src/pages/                   # Landing, About (2.5D Parallax), Map, Help (8-Hazard SOS), Report, Trends, Volunteer, Admin, RescueRobot
│   ├── src/components/              # HolographicGlobe3D (2K SVG + HiDPI Canvas), LanguageSwitcher, AlertSimulator, AiIntelligencePanel, CyberDefenseLab
│   ├── src/data/                    # zones (54 African nations), helpCopy (4-language SOS & checklists), mockRisk
│   ├── src/lib/                     # i18n (EN/AR/FR/SW + RTL), liveFeeds (30s sync), auth, theme, motion, rescueRobot
│   └── vercel.json                  # SPA rewrites + strict CSP & audio cache headers
├── backend/                         # FastAPI production API
│   ├── app/routers/                 # Auth, Users, AI Intelligence, Flood, Earthquake, Pipeline, Assistance, Dashboard, SMS, LoRa, Robot
│   ├── app/services/                # live_feed_service (54 nations), Intelligence (USGS/NASA/GDACS), Community Analyzer v2, LoRa Security, SMS, Email
│   ├── app/engines/                 # Deterministic decision engine & atomic volunteer matching
│   └── scripts/                     # Admin seeding & OTP diagnostics
├── AI/                              # Standalone AI & Risk Intelligence modules
│   ├── ai_alert/                    # constants, prompt_guard, failsafe_composer, cap_formatter, alert_formatter, alert_service, validator & OpenAI client
│   ├── decision_engine/             # Deterministic operational decision logic
│   └── risk_engine/                 # Independent flood & earthquake scoring engines
├── database/                        # Lean MongoDB repositories (users, sessions, otp, reports, assistance, volunteers, alerts, contact) & indexes
├── Hardware/                        # ESP32 + SX1278 LoRa Transmitter & Receiver firmware (AES-256-CTR + HMAC-SHA256)
├── docs/                            # Executive PowerPoint Presentation (MONJED_Presentation.pptx)
├── Dockerfile                       # Production FastAPI + AI container image (published to GHCR)
├── vercel.json                      # Vercel Serverless Python API routing
├── render.yaml                      # Render production blueprint
└── .github/workflows/               # MONJED CI, ESP32 Firmware CI, GHCR Docker Publish & OpenAI Smoke
```

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🚀 Quick Start & Deployment

<details open>
<summary><b>⚡ 1. Run Frontend Locally (React 19 + Vite 8)</b></summary>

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
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` / `RESEND_API_KEY` | Backend | Transactional email OTP delivery |
| `AFRICAS_TALKING_USERNAME` / `AFRICAS_TALKING_API_KEY` | Backend | SMS delivery (auto-routes Sandbox vs. Production) |
| `CORS_ORIGINS` / `CORS_ORIGIN_REGEX` | Backend | Allowed frontend origins |
| `VITE_API_BASE_URL` | Frontend | Backend API base URL (`https://monjed-api.vercel.app`) |

</details>

<details>
<summary><b>🧪 5. Run Automated Verification & Security Audits</b></summary>

```bash
# Frontend ESLint, Security Audit (0 vulnerabilities) & Production Build
cd frontend && npm ci && npm audit && npm run lint && npm run build

# Full Backend Pytest Suite (live-API smoke tests auto-skipped without external keys)
cd backend && pytest app --ignore=app/routers/test_ui.py -v
```

</details>

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🗺️ Roadmap

- [x] **Phase 1 — Core Engines & Persistence:** Independent Flood & Earthquake risk engines, deterministic Decision Core, MongoDB repositories & indexes.
- [x] **Phase 2 — Controlled Multilingual AI & SMS:** OpenAI Structured Outputs (`EN`, `AR`, `FR`, `SW`), strict output validator, and Africa's Talking SMS delivery.
- [x] **Phase 3 — 54-Nation Live Platform, Natural Voice & Cyber Shield:** Crisp 2K Africa monitor with 0.2ms Canvas beacons, 30s live Open-Meteo + USGS sync, 4-language RTL UI, 20 natural human voice MP3 broadcasts, 5-scene 2.5D parallax story, AES-256-CTR + HMAC-SHA256 LoRa gateway, multi-device session security, and Vercel Production Launch.
- [ ] **Phase 4 — Municipal & Industrial Field Rollout:** Direct live ESP32/LoRa gateway hardware deployments streaming local river-level & seismic telemetry directly from partner municipalities, schools, and industrial sites.

<br/>

<img src="./assets/divider.svg" width="100%" alt="" />

## 👥 Built by MONJED

<div align="center">

<a href="https://github.com/MONJED-AI">
  <img src="https://img.shields.io/badge/ORGANIZATION-MONJED-1D4ED8?style=for-the-badge&logo=github&logoColor=white" alt="MONJED Organization" />
</a>
<a href="https://monjed-app.vercel.app">
  <img src="https://img.shields.io/badge/LAUNCH_WEB_APP-monjed--app.vercel.app-10B981?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch MONJED" />
</a>
<a href="https://monjed-api.vercel.app/health">
  <img src="https://img.shields.io/badge/API_STATUS-ONLINE-0284C7?style=for-the-badge&logo=fastapi&logoColor=white" alt="API Status" />
</a>
<a href="https://github.com/MONJED-AI/MONJED/releases/tag/v1.0.0">
  <img src="https://img.shields.io/badge/RELEASE-v1.0.0-F59E0B?style=for-the-badge&logo=github&logoColor=white" alt="Latest Release v1.0.0" />
</a>

<br/><br/>

<sub><b>MONJED</b> — <i>Protect every life before the waters rise.</i></sub>

</div>
