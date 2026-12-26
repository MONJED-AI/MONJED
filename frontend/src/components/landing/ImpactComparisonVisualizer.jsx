import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Play, Pause } from "lucide-react";
import { EASE_COMMAND } from "../../lib/motion.js";

const SCENARIOS = {
  flood: {
    label: "Flash Flood · Kisumu Basin",
    stages: [
      {
        t: 0,
        label: "T-60 MIN",
        without: "Upstream rainfall intensity crosses 18 mm/h while municipal channels remain silent.",
        withMonjed: "ESP32 ultrasonic and rain sensors transmit a signed 433 MHz LoRa reading without cellular power.",
      },
      {
        t: 35,
        label: "T-38 MIN",
        without: "Low-lying roads begin to flood; commuters and freight trucks continue entering the corridor.",
        withMonjed: "AES-256-CTR envelope verified. Deterministic Flood Engine locks score at 78 / 100 (HIGH).",
      },
      {
        t: 70,
        label: "T-18 MIN",
        without: "First distress calls arrive after bridges are already submerged and power lines drop.",
        withMonjed: "Zero-hallucination alerts broadcast in English, Arabic, French, and Kiswahili via SMS and audio.",
      },
      {
        t: 100,
        label: "T-00 MIN",
        without: "Unverified rumors and blocked routes delay emergency dispatch across affected wards.",
        withMonjed: "Mobility-impaired and stranded residents are matched to verified local volunteers on passable routes.",
      },
    ],
  },
  earthquake: {
    label: "Seismic Event · Atlas / Rift",
    stages: [
      {
        t: 0,
        label: "T+00 SEC",
        without: "Localized tremor goes unmeasured; contradictory social media claims circulate.",
        withMonjed: "MPU6050 triaxial accelerometer detects 0.14g peak dynamic load and signs HMAC-SHA256 frame.",
      },
      {
        t: 35,
        label: "T+15 SEC",
        without: "Factory floors and schools have no confirmed severity threshold or aftershock status.",
        withMonjed: "USGS feed correlation + independent Earthquake Engine locks score at 74 / 100 (HIGH).",
      },
      {
        t: 70,
        label: "T+45 SEC",
        without: "Deaf, blind, and mobility-limited residents receive no tailored protective instructions.",
        withMonjed: "Accessible visual and spoken Drop-Cover-Hold guidance dispatches across feature phones and web.",
      },
      {
        t: 100,
        label: "T+03 MIN",
        without: "Structural damage reports sit unverified for hours before civil defense allocates crews.",
        withMonjed: "Field reports triaged live alongside verified volunteer assignments and rescue twin telemetry.",
      },
    ],
  },
};

export default function ImpactComparisonVisualizer() {
  const [scenario, setScenario] = useState("flood");
  const [progress, setProgress] = useState(68);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setProgress((p) => (p >= 100 ? 0 : p + 1));
    }, 85);
    return () => clearInterval(id);
  }, [playing]);

  const current = SCENARIOS[scenario];
  const activeStage =
    [...current.stages].reverse().find((s) => progress >= s.t) || current.stages[0];

  const leadMinutes = Math.round((progress / 100) * 48);
  const reachedPct = Math.min(96, Math.round(16 + (progress / 100) * 80));
  const blindPct = Math.min(24, Math.round(4 + (progress / 100) * 20));

  return (
    <div className="border-t border-line pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
            01 · OPERATIONAL TIMELINE MODEL (ILLUSTRATIVE SCENARIO)
          </p>
          <h3 className="mt-2 font-serif text-3xl sm:text-4xl tracking-tight text-bone">
            Forty-eight minutes changes the outcome.
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(SCENARIOS).map(([key, cfg]) => {
            const on = scenario === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setScenario(key)}
                className={`rounded-[2px] border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                  on
                    ? "border-bone bg-bone text-night font-medium"
                    : "border-line bg-transparent text-slate hover:border-bone/50 hover:text-bone"
                }`}
              >
                {cfg.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-line px-3 py-1.5 font-mono text-[11px] text-bone hover:border-bone"
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
            {playing ? "Pause" : "Simulate"}
          </button>
        </div>
      </div>

      {/* Hairline Scrubber */}
      <div className="mt-8 border-y border-line py-5">
        <div className="flex items-center justify-between font-mono text-[11px] text-slate">
          <span>
            MARKER · <strong className="text-bone">{activeStage.label}</strong>
          </span>
          <span className="tabular-nums">{progress}% ELAPSED</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          aria-label="Operational timeline progression"
          onChange={(e) => {
            setPlaying(false);
            setProgress(Number(e.target.value));
          }}
          className="mt-3 w-full accent-[#d9381e] cursor-pointer"
        />
        <div className="mt-2 grid grid-cols-4 font-mono text-[10px] text-muted">
          {current.stages.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setPlaying(false);
                setProgress(s.t);
              }}
              className={`text-left transition-colors ${
                activeStage.label === s.label ? "text-amber font-semibold" : "hover:text-bone"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Broadsheet Split Columns (Zero Bubbly Cards) */}
      <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line border-b border-line">
        <div className="py-7 md:pr-8">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] uppercase">
            <span className="text-slate">WITHOUT EARLY SIGNAL</span>
            <span className="text-crimson tabular-nums">REACHED: {blindPct}%</span>
          </div>
          <div className="mt-4 h-1.5 w-full bg-raised overflow-hidden">
            <motion.div
              className="h-full bg-crimson"
              animate={{ width: `${blindPct}%` }}
              transition={{ duration: 0.25, ease: EASE_COMMAND }}
            />
          </div>
          <p className="mt-5 text-base text-mist leading-relaxed min-h-[56px]">
            {activeStage.without}
          </p>
        </div>

        <div className="py-7 md:pl-8">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] uppercase">
            <span className="text-teal font-medium">WITH MONJED</span>
            <span className="text-teal tabular-nums">
              +{leadMinutes} MIN LEAD · REACHED: {reachedPct}%
            </span>
          </div>
          <div className="mt-4 h-1.5 w-full bg-raised overflow-hidden">
            <motion.div
              className="h-full bg-teal"
              animate={{ width: `${reachedPct}%` }}
              transition={{ duration: 0.25, ease: EASE_COMMAND }}
            />
          </div>
          <p className="mt-5 text-base text-bone font-medium leading-relaxed min-h-[56px]">
            {activeStage.withMonjed}
          </p>
        </div>
      </div>
    </div>
  );
}
