import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Cpu,
  ShieldCheck,
  Satellite,
  BrainCircuit,
  Siren,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { EASE_COMMAND, SPRING_SNAPPY } from "../../lib/motion.js";

const NODES = [
  {
    id: "edge",
    step: "01",
    title: "ESP32 + SX1278 LoRa Node",
    short: "Field Sensors",
    icon: Cpu,
    latency: "12 ms",
    badge: "433 MHz OFFLINE",
    detail:
      "Autonomous $45 field unit reads ultrasonic water level, rain ADC, MPU6050 seismic acceleration, MQ2 gas, and 5-channel flame array without requiring internet.",
    specs: ["Zero-internet 10+ km LoRa range", "Hardware monotonic sequence counter", "Per-device 256-bit key"],
  },
  {
    id: "firewall",
    step: "02",
    title: "Cryptographic Gateway Firewall",
    short: "AES-256 + HMAC",
    icon: ShieldCheck,
    latency: "4 ms",
    badge: "ZERO-TRUST",
    detail:
      "Every RF packet is authenticated via Encrypt-then-MAC (AES-256-CTR + HMAC-SHA256) before decryption, with anti-replay nonce caching and dual anti-DoS rate limits.",
    specs: ["Blocks spoofing & bit-flips (HTTP 401)", "Blocks replay packets (HTTP 409)", "Blocks DoS bursts (HTTP 429)"],
  },
  {
    id: "fusion",
    step: "03",
    title: "Satellite & Ground Fusion",
    short: "USGS · NASA · GDACS",
    icon: Satellite,
    latency: "140 ms",
    badge: "UNBLENDED AXES",
    detail:
      "Correlates live LoRa telemetry with NASA POWER rainfall, USGS seismic feeds, GDACS alerts, and verified citizen ground reports — keeping Flood and Quake strictly separate.",
    specs: ["Independent 0–100 Flood score", "Independent 0–100 Quake score", "Cross-node Byzantine consensus check"],
  },
  {
    id: "ai",
    step: "04",
    title: "Zero-Hallucination Alert Engine",
    short: "Controlled AI",
    icon: BrainCircuit,
    latency: "85 ms",
    badge: "4 LANGUAGES",
    detail:
      "The deterministic backend decides the risk level; the AI layer strictly translates and adapts safety instructions into English, Arabic, French, and Swahili.",
    specs: ["Strict JSON schema validation", "Zero severity mutation allowed", "Accessibility-tailored guidance"],
  },
  {
    id: "action",
    step: "05",
    title: "Last-Mile Dispatch & Rescue Twin",
    short: "SMS + Responders",
    icon: Siren,
    latency: "Real-Time",
    badge: "HUMAN + ROBOT",
    detail:
      "Matches citizens who cannot evacuate (mobility, medical, family needs) with verified local volunteers, offline SMS gateways, and MONJED’s 3D rescue robot digital twin.",
    specs: ["Private volunteer assignment inbox", "Africa’s Talking SMS delivery", "Live Ops CSV/JSON incident audit"],
  },
];

export default function SensorMeshVisualizer() {
  const [activeId, setActiveId] = useState("edge");
  const active = NODES.find((n) => n.id === activeId) || NODES[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-amber uppercase">
            End-to-End Autonomous Architecture
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold leading-tight">
            From 433 MHz Field Silicon to Coordinated Rescue
          </h2>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate">
            Click any stage in the live telemetry pipeline to inspect its cryptographic guarantees,
            latency budget, and operational output.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-teal/40 bg-teal/10 px-3 py-1.5 font-mono text-[10px] tracking-wider text-teal uppercase">
          <span className="h-2 w-2 rounded-full bg-teal animate-pulse" />
          TOTAL PIPELINE &lt; 250ms
        </span>
      </div>

      {/* Animated Glowing Node Pipeline */}
      <div className="relative rounded-2xl border border-line bg-[#060d1f] p-5 sm:p-6 overflow-hidden">
        <div className="bg-tactical-grid absolute inset-0 opacity-40 pointer-events-none" />

        {/* Animated horizontal optical beam (desktop) */}
        <div className="hidden lg:block absolute left-10 right-10 top-[62px] h-0.5 bg-white/10 overflow-hidden">
          <motion.div
            className="h-full w-32 bg-gradient-to-r from-transparent via-sky-400 to-teal-300"
            animate={{ x: ["-20%", "780%"] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "linear" }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {NODES.map((node) => {
            const Icon = node.icon;
            const isSelected = node.id === activeId;
            return (
              <motion.button
                key={node.id}
                type="button"
                whileHover={{ y: -4, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_SNAPPY}
                onClick={() => setActiveId(node.id)}
                className={`relative rounded-xl border p-4 text-left transition-colors ${
                  isSelected
                    ? "border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/15"
                    : "border-white/12 bg-white/[0.03] hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`grid h-10 w-10 place-items-center rounded-xl border ${
                      isSelected
                        ? "border-sky-400/60 bg-sky-500/20 text-sky-300"
                        : "border-white/15 bg-white/5 text-white/75"
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <span className="font-mono text-[10px] text-white/50">
                    {node.step}
                  </span>
                </div>
                <p className="mt-3 font-mono text-[9px] tracking-[0.14em] text-teal-300 uppercase">
                  {node.badge}
                </p>
                <p className="mt-1 font-display text-sm font-bold text-white leading-snug">
                  {node.short}
                </p>
                <p className="mt-1.5 font-mono text-[10px] text-white/55">
                  Latency: {node.latency}
                </p>
              </motion.button>
            );
          })}
        </div>

        {/* Active Node Deep Inspection Drawer */}
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_COMMAND }}
            className="relative z-10 mt-5 rounded-xl border border-white/12 bg-[#0b152b]/90 p-5 grid lg:grid-cols-[1.3fr_1fr] gap-5 items-center"
          >
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] text-sky-300 uppercase">
                STAGE {active.step} · {active.badge}
              </p>
              <h3 className="mt-1.5 font-display text-xl font-bold text-white">
                {active.title}
              </h3>
              <p className="mt-2.5 text-sm text-white/75 leading-relaxed">
                {active.detail}
              </p>
            </div>
            <ul className="space-y-2 border-t lg:border-t-0 lg:border-l border-white/10 pt-4 lg:pt-0 lg:pl-5">
              {active.specs.map((spec) => (
                <li
                  key={spec}
                  className="flex items-start gap-2 text-xs text-white/85"
                >
                  <CheckCircle2 size={14} className="text-teal-400 mt-0.5 shrink-0" />
                  <span>{spec}</span>
                </li>
              ))}
              <li className="pt-1 font-mono text-[10px] text-sky-300 inline-flex items-center gap-1">
                VERIFIED IN AUTOMATED CI <ArrowRight size={11} />
              </li>
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
