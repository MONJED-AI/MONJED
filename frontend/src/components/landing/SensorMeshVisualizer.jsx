import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_COMMAND } from "../../lib/motion.js";

const STAGES = [
  {
    id: "edge",
    index: "01",
    short: "Field Node",
    title: "ESP32 + SX1278 LoRa Telemetry Unit",
    spec: "433 MHz · $45 BOM · Zero Internet",
    latency: "12 ms",
    body: "Ruggedized autonomous field enclosure sampling ultrasonic river level, rain ADC, MPU6050 triaxial seismic load, MQ2 gas, and 5-channel flame arrays on solar power.",
    bullets: [
      "Long-range 433 MHz LoRa RF link when cellular towers fail",
      "Hardware monotonic sequence counter prevents replay",
      "Unique 256-bit pre-shared key provisioned per node",
    ],
  },
  {
    id: "firewall",
    index: "02",
    short: "Crypto Gateway",
    title: "AES-256-CTR + HMAC-SHA256 Firewall",
    spec: "Encrypt-then-MAC · Anti-Replay · Anti-DoS",
    latency: "4 ms",
    body: "Every incoming RF packet is authenticated in constant time before decryption. Spoofed frames fail with HTTP 401, replayed sequences fail with HTTP 409, and flood bursts fail with HTTP 429.",
    bullets: [
      "Separate derived encryption and MAC keys per sensor node",
      "Strict ±60s timestamp drift window + seen-nonce cache",
      "Dual sliding-window rate limits per gateway IP and per device",
    ],
  },
  {
    id: "fusion",
    index: "03",
    short: "Risk Engines",
    title: "Independent Flood & Seismic Correlation",
    spec: "NASA POWER · USGS · GDACS · Ground Reports",
    latency: "140 ms",
    body: "Correlates verified LoRa readings with satellite rainfall, seismic feeds, and citizen reports. Flood and earthquake scores remain strictly unblended on independent 0–100 axes.",
    bullets: [
      "Deterministic, auditable scoring rules — zero opaque averages",
      "Cross-node Byzantine consensus check flags faulty sensors",
      "Ground-truth road blockages annotate evacuation feasibility",
    ],
  },
  {
    id: "ai",
    index: "04",
    short: "Controlled AI",
    title: "Zero-Hallucination Multilingual Communication",
    spec: "EN · AR · FR · SW · Strict Schema Validator",
    latency: "85 ms",
    body: "The deterministic backend decides the risk tier. The AI layer is strictly constrained to translating and adapting plain-language safety guidance for visual, hearing, and mobility needs.",
    bullets: [
      "AI cannot raise, lower, or invent severity levels",
      "Output validator blocks any drift from backend parameters",
      "Feature-phone-ready SMS format plus Web Speech audio",
    ],
  },
  {
    id: "action",
    index: "05",
    short: "Last Mile",
    title: "Responder Dispatch & Rescue Digital Twin",
    spec: "SMS · Volunteer Inbox · Exportable Audit",
    latency: "Real-Time",
    body: "Citizens who cannot evacuate submit distress requests with medical or mobility flags. MONJED routes verified local responders privately and mirrors live missions to its 3D rescue twin.",
    bullets: [
      "Private OTP-verified responder dashboard and availability sync",
      "Masked-PII CSV and JSON incident exports for ministries",
      "Public-safe operational posture and health diagnostics",
    ],
  },
];

export default function SensorMeshVisualizer() {
  const [activeId, setActiveId] = useState("edge");
  const active = STAGES.find((s) => s.id === activeId) || STAGES[0];

  return (
    <div className="space-y-10">
      {/* Studio Hardware Photography Spread */}
      <div className="grid lg:grid-cols-[1.1fr_1fr] gap-8 lg:gap-12 items-center">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-[#8a909b] uppercase">
            02 · FIELD HARDWARE TO CLOUD ARCHITECTURE
          </p>
          <h2 className="mt-3 font-serif text-4xl sm:text-5xl tracking-tight text-[#f4f3ef] leading-[1.05]">
            Engineered for flooded roads and dead cell towers.
          </h2>
          <p className="mt-5 text-base text-[#c7c6c0] leading-relaxed max-w-xl">
            Most warning platforms fail the exact minute storm winds knock out
            local telecoms. MONJED starts at the physical edge with an
            autonomous, solar-backed LoRa telemetry node and carries every
            verified signal through to human dispatch in under 250 milliseconds.
          </p>

          <dl className="mt-8 grid grid-cols-3 border-y border-[#252a34] divide-x divide-[#252a34]">
            <div className="py-4 pr-4">
              <dt className="font-mono text-[10px] text-[#8a909b] uppercase">UNIT BOM</dt>
              <dd className="mt-1 font-mono text-lg text-[#f4f3ef] tabular-nums">$37–$53</dd>
            </div>
            <div className="py-4 px-4">
              <dt className="font-mono text-[10px] text-[#8a909b] uppercase">RF LINK</dt>
              <dd className="mt-1 font-mono text-lg text-[#f4f3ef]">433 MHz</dd>
            </div>
            <div className="py-4 pl-4">
              <dt className="font-mono text-[10px] text-[#8a909b] uppercase">CIPHER</dt>
              <dd className="mt-1 font-mono text-lg text-[#f4f3ef]">AES-256</dd>
            </div>
          </dl>
        </div>

        <figure className="border border-[#252a34] bg-[#0a0c10]">
          <img
            src="/media/monjed-hardware-studio.jpg"
            alt="MONJED weather-sealed matte-black aluminum and titanium LoRa field telemetry enclosure on dark basalt stone"
            width={1600}
            height={900}
            loading="lazy"
            decoding="async"
            className="w-full aspect-video object-cover block"
          />
          <figcaption className="flex items-center justify-between border-t border-[#252a34] px-4 py-2.5 font-mono text-[10px] text-[#8a909b] uppercase">
            <span>MONJED FIELD ENCLOSURE · INDUSTRIAL REFERENCE</span>
            <span>IP66 · SOLAR + LORA</span>
          </figcaption>
        </figure>
      </div>

      {/* Architectural 5-Stage Interactive Specification Table */}
      <div className="border border-[#252a34] bg-[#0d1016]">
        <div
          role="tablist"
          aria-label="MONJED telemetry pipeline stages"
          className="grid grid-cols-2 sm:grid-cols-5 border-b border-[#252a34] divide-x divide-y sm:divide-y-0 divide-[#252a34]"
        >
          {STAGES.map((stage) => {
            const on = stage.id === activeId;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveId(stage.id)}
                className={`px-4 py-4 text-left transition-colors relative ${
                  on
                    ? "bg-[#161b22] text-[#f4f3ef]"
                    : "bg-[#0d1016] text-[#8a909b] hover:bg-[#12161e] hover:text-[#f4f3ef]"
                }`}
              >
                {on && (
                  <span className="absolute inset-x-0 top-0 h-[2px] bg-[#e54b32]" />
                )}
                <p className="font-mono text-[10px] text-[#8a909b]">
                  [{stage.index}] · {stage.latency}
                </p>
                <p className="mt-1.5 text-sm font-semibold">{stage.short}</p>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: EASE_COMMAND }}
            className="grid lg:grid-cols-[1.2fr_1fr] divide-y lg:divide-y-0 lg:divide-x divide-[#252a34]"
          >
            <div className="p-6 sm:p-8">
              <p className="font-mono text-[10px] tracking-[0.14em] text-[#e54b32] uppercase">
                STAGE {active.index} · {active.spec}
              </p>
              <h3 className="mt-2 font-serif text-2xl sm:text-3xl text-[#f4f3ef]">
                {active.title}
              </h3>
              <p className="mt-3 text-sm sm:text-base text-[#c7c6c0] leading-relaxed">
                {active.body}
              </p>
            </div>
            <ul className="p-6 sm:p-8 space-y-3 text-sm text-[#c7c6c0]">
              {active.bullets.map((b, i) => (
                <li key={b} className="flex gap-3">
                  <span className="font-mono text-[11px] text-[#8a909b] pt-0.5">
                    0{i + 1}
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
