import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ShieldCheck,
  Clock,
  Waves,
  Mountain,
  Play,
  Pause,
  Users,
  Radio,
} from "lucide-react";
import { EASE_COMMAND } from "../../lib/motion.js";

const SCENARIOS = {
  flood: {
    label: "Flash Flood Scenario",
    icon: Waves,
    color: "#38bdf8",
    stages: [
      {
        t: 0,
        label: "T-60 min",
        without: "Heavy upstream rain goes unnoticed by legacy news channels.",
        withMonjed: "ESP32 ultrasonic & rain node detects 18mm/h surge via LoRa.",
      },
      {
        t: 35,
        label: "T-38 min",
        without: "Riverbanks swell; ground commuters still enter low-lying roads.",
        withMonjed: "AES-256-CTR frame verified → Deterministic Flood Score hits 78 (HIGH).",
      },
      {
        t: 70,
        label: "T-18 min",
        without: "First emergency calls arrive after streets are already submerged.",
        withMonjed: "Zero-hallucination SMS & Audio alerts reach citizens in EN/AR/FR/SW.",
      },
      {
        t: 100,
        label: "T-00 min",
        without: "Blind chaos: stranded families, blocked routes, delayed dispatch.",
        withMonjed: "Vulnerable residents matched to nearby verified volunteers & safe routes.",
      },
    ],
  },
  earthquake: {
    label: "Seismic Event Scenario",
    icon: Mountain,
    color: "#fb7185",
    stages: [
      {
        t: 0,
        label: "T-00 sec",
        without: "No localized tremor verification; contradictory social rumors spread.",
        withMonjed: "MPU6050 triaxial sensor detects 0.14g tremor & signs HMAC-SHA256 frame.",
      },
      {
        t: 35,
        label: "T+15 sec",
        without: "Factory floors and schools remain unaware of aftershock corridors.",
        withMonjed: "USGS correlation + independent Earthquake Engine locks score 74 (HIGH).",
      },
      {
        t: 70,
        label: "T+45 sec",
        without: "Accessibility & mobility-impaired residents left without tailored guidance.",
        withMonjed: "Accessible visual/audio Drop-Cover-Hold alerts broadcast even on weak cellular.",
      },
      {
        t: 100,
        label: "T+03 min",
        without: "Unverified structural reports delay civil defense triage for hours.",
        withMonjed: "Ground reports triaged live + rescue robot twin & volunteers dispatched.",
      },
    ],
  },
};

export default function ImpactComparisonVisualizer() {
  const [scenario, setScenario] = useState("flood");
  const [progress, setProgress] = useState(65);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setProgress((p) => (p >= 100 ? 0 : p + 1));
    }, 90);
    return () => clearInterval(id);
  }, [playing]);

  const current = SCENARIOS[scenario];
  const activeStage =
    [...current.stages].reverse().find((s) => progress >= s.t) || current.stages[0];

  const leadMinutes = Math.round((progress / 100) * 48);
  const reachedPct = Math.min(98, Math.round(18 + (progress / 100) * 80));
  const blindPct = Math.min(26, Math.round(4 + (progress / 100) * 22));

  return (
    <div className="rounded-2xl border border-line bg-gradient-to-br from-panel via-panel to-raised/60 p-5 sm:p-7 shadow-xl shadow-black/15">
      {/* Header + Scenario Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] text-amber uppercase">
            Interactive Operational Impact Simulation
          </p>
          <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold">
            Without MONJED vs. With MONJED
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate max-w-xl">
            Scrub the live timeline to see how autonomous LoRa telemetry, deterministic risk
            scoring, and volunteer dispatch transform disaster response (illustrative scenario).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(SCENARIOS).map(([key, cfg]) => {
            const Icon = cfg.icon;
            const on = scenario === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setScenario(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-mono transition-all ${
                  on
                    ? "border-amber bg-amber text-ink font-bold"
                    : "border-line bg-night/60 text-mist hover:border-amber/50"
                }`}
              >
                <Icon size={13} />
                {cfg.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-night/60 px-3 py-2 text-xs font-mono text-bone hover:border-amber/50"
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      {/* Interactive Timeline Scrubber */}
      <div className="mt-6 rounded-xl border border-line bg-night/70 p-4">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate">
          <span className="inline-flex items-center gap-1.5 text-amber">
            <Clock size={12} /> TIMELINE STAGE: {activeStage.label}
          </span>
          <span>{progress}% PROGRESSION</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          aria-label="Simulation timeline progression"
          onChange={(e) => {
            setPlaying(false);
            setProgress(Number(e.target.value));
          }}
          className="mt-3 w-full accent-amber cursor-pointer"
        />
        <div className="mt-2 grid grid-cols-4 text-[10px] font-mono text-muted">
          {current.stages.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setPlaying(false);
                setProgress(s.t);
              }}
              className={`text-left hover:text-bone transition-colors ${
                activeStage.label === s.label ? "text-amber font-bold" : ""
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Animated Comparison Panels */}
      <div className="mt-5 grid lg:grid-cols-2 gap-4">
        {/* WITHOUT MONJED */}
        <div className="relative overflow-hidden rounded-xl border border-crimson/35 bg-crimson/5 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-crimson uppercase font-bold">
              <AlertTriangle size={13} /> Legacy / Without MONJED
            </span>
            <span className="rounded-full border border-crimson/40 bg-crimson/10 px-2.5 py-0.5 font-mono text-[10px] text-crimson">
              BLIND GAP
            </span>
          </div>

          {/* Animated Rising Hazard Bar */}
          <div className="mt-4 h-24 rounded-lg border border-crimson/20 bg-night/80 p-3 relative overflow-hidden flex flex-col justify-between">
            <motion.div
              className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-crimson/40 to-crimson/10"
              animate={{ height: `${Math.max(12, progress)}%` }}
              transition={{ duration: 0.25, ease: EASE_COMMAND }}
            />
            <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-white/80">
              <span>UNMONITORED HAZARD SURGE</span>
              <span className="text-crimson font-bold">{progress}% SEVERITY</span>
            </div>
            <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-white/70">
              <span>POPULATION WARNED IN TIME</span>
              <span className="text-crimson font-bold">{blindPct}%</span>
            </div>
          </div>

          <p className="mt-4 text-sm text-mist leading-relaxed min-h-[44px]">
            {activeStage.without}
          </p>
        </div>

        {/* WITH MONJED */}
        <div className="relative overflow-hidden rounded-xl border border-teal/40 bg-teal/5 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-teal uppercase font-bold">
              <ShieldCheck size={13} /> With MONJED Command Mesh
            </span>
            <span className="rounded-full border border-teal/40 bg-teal/15 px-2.5 py-0.5 font-mono text-[10px] text-teal">
              +{leadMinutes}m LEAD TIME
            </span>
          </div>

          {/* Animated Multi-Layer Readiness Bars */}
          <div className="mt-4 h-24 rounded-lg border border-teal/25 bg-night/80 p-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between font-mono text-[10px] text-white/80">
                <span className="inline-flex items-center gap-1">
                  <Radio size={11} className="text-sky-400" /> MULTILINGUAL REACH
                </span>
                <span className="text-teal font-bold">{reachedPct}%</span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-400"
                  animate={{ width: `${reachedPct}%` }}
                  transition={{ duration: 0.25, ease: EASE_COMMAND }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between font-mono text-[10px] text-white/75">
              <span className="inline-flex items-center gap-1">
                <Users size={11} className="text-teal" /> RESPONDER DISPATCH
              </span>
              <span className="text-sky-300 font-bold">
                {progress >= 70 ? "ACTIVE MATCHING" : progress >= 35 ? "STANDBY READY" : "TELEMETRY LOCK"}
              </span>
            </div>
          </div>

          <p className="mt-4 text-sm text-bone leading-relaxed min-h-[44px]">
            {activeStage.withMonjed}
          </p>
        </div>
      </div>
    </div>
  );
}
