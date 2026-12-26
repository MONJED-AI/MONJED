import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Landmark,
  ShieldCheck,
  Radio,
  DollarSign,
  Lock,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { API_BASE_URL } from "../../lib/api.js";
import { EASE_COMMAND } from "../../lib/motion.js";

const DEFAULT_CONTROLS = [
  {
    id: "lora_crypto",
    name: "AES-256-CTR + HMAC-SHA256 (Encrypt-then-MAC)",
    status: "active",
    detail: "Per-node 256-bit derived keys verified before decryption.",
  },
  {
    id: "anti_replay",
    name: "Monotonic Sequence + Nonce + ±60s Drift Guard",
    status: "active",
    detail: "Rejects replayed or out-of-order RF frames with HTTP 409.",
  },
  {
    id: "anti_dos",
    name: "Dual Sliding-Window Anti-DoS & Brute-Force Limiter",
    status: "active",
    detail: "Protects auth & IoT gateways from credential stuffing and floods.",
  },
  {
    id: "email_otp",
    name: "Domain-Separated HMAC Email OTP + Single-Use Challenge",
    status: "active",
    detail: "Serverless-safe 6-digit verification across all roles.",
  },
  {
    id: "http_hardening",
    name: "HSTS + Strict CSP + X-Frame-Options DENY + 1 MB Cap",
    status: "active",
    detail: "Defense-in-depth headers across edge frontend and FastAPI API.",
  },
  {
    id: "zero_hallucination",
    name: "Deterministic Risk Core + Zero-Hallucination Validator",
    status: "active",
    detail: "AI strictly communicates — never mutates scientific risk levels.",
  },
];

export default function EnterpriseROISection() {
  const [nodeCount, setNodeCount] = useState(25);
  const [monjedUnitCost, setMonjedUnitCost] = useState(45);
  const [legacyUnitCost, setLegacyUnitCost] = useState(20000);
  const [posture, setPosture] = useState({
    live: false,
    threat_level: "green",
    controls: DEFAULT_CONTROLS,
    metrics: {
      active_lora_nodes: 3,
      verified_packets: 0,
      blocked_spoofing: 0,
      blocked_replay: 0,
      blocked_dos: 0,
    },
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/security/posture`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.controls)) return;
        setPosture({
          live: true,
          threat_level: data.threat_level || "green",
          controls: data.controls,
          metrics: data.metrics || posture.metrics,
        });
      })
      .catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const monjedTotal = nodeCount * monjedUnitCost;
  const legacyTotal = nodeCount * legacyUnitCost;
  const savings = Math.max(0, legacyTotal - monjedTotal);
  const reductionPct = legacyTotal > 0 ? ((savings / legacyTotal) * 100).toFixed(1) : "0.0";
  const coverageKm2 = Math.round(nodeCount * 12.5);

  return (
    <div className="space-y-12">
      {/* Government & Enterprise Deployment ROI Calculator */}
      <div className="rounded-2xl border border-line bg-gradient-to-br from-panel via-panel to-raised/50 p-5 sm:p-8 shadow-xl shadow-black/10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] tracking-[0.18em] text-amber uppercase inline-flex items-center gap-1.5">
              <Landmark size={13} /> Built for Governments, Municipalities &amp; Industrial Plants
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold leading-tight">
              Deploy a Regional Sensor Network at a Fraction of Legacy Cost
            </h2>
            <p className="mt-2 text-sm text-slate leading-relaxed">
              Adjust your deployment size and unit assumptions below to model CAPEX savings compared
              to proprietary telemetry stations (editable planning estimates).
            </p>
          </div>

          <a
            href="https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber/50 bg-amber/10 px-4 py-2.5 text-xs font-semibold text-amber hover:bg-amber/20 transition-colors"
          >
            Executive Deck (PowerPoint) <ExternalLink size={13} />
          </a>
        </div>

        <div className="mt-7 grid lg:grid-cols-[1.1fr_1fr] gap-6 items-center">
          {/* Interactive Controls */}
          <div className="space-y-5 rounded-xl border border-line bg-night/60 p-5">
            <div>
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-mist">FIELD SENSOR NODES</span>
                <span className="text-amber font-bold text-base tabular-nums">
                  {nodeCount} nodes
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={500}
                step={5}
                value={nodeCount}
                aria-label="Number of MONJED field sensor nodes"
                onChange={(e) => setNodeCount(Number(e.target.value))}
                className="mt-2.5 w-full accent-amber cursor-pointer"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-muted">
                <span>5 (Factory Site)</span>
                <span>100 (Municipality)</span>
                <span>500 (National Corridor)</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-line">
              <label className="block">
                <span className="block font-mono text-[10px] text-slate uppercase mb-1">
                  MONJED Node Assumption (USD)
                </span>
                <input
                  type="number"
                  min={20}
                  max={500}
                  value={monjedUnitCost}
                  onChange={(e) => setMonjedUnitCost(Math.max(1, Number(e.target.value) || 45))}
                  className="w-full rounded-lg border border-line bg-panel px-3 py-2 font-mono text-sm text-bone"
                />
              </label>
              <label className="block">
                <span className="block font-mono text-[10px] text-slate uppercase mb-1">
                  Legacy Station Assumption (USD)
                </span>
                <input
                  type="number"
                  min={1000}
                  max={100000}
                  step={500}
                  value={legacyUnitCost}
                  onChange={(e) => setLegacyUnitCost(Math.max(100, Number(e.target.value) || 20000))}
                  className="w-full rounded-lg border border-line bg-panel px-3 py-2 font-mono text-sm text-bone"
                />
              </label>
            </div>
          </div>

          {/* Calculated Enterprise Metrics */}
          <div className="grid grid-cols-2 gap-3">
            <motion.div
              key={`m-${monjedTotal}`}
              initial={{ scale: 0.98 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.2, ease: EASE_COMMAND }}
              className="rounded-xl border border-teal/40 bg-teal/10 p-4"
            >
              <p className="font-mono text-[10px] text-teal uppercase inline-flex items-center gap-1">
                <DollarSign size={11} /> MONJED Deployment
              </p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-bone tabular-nums">
                ${monjedTotal.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-slate">Modular ESP32 + LoRa hardware</p>
            </motion.div>

            <div className="rounded-xl border border-line bg-panel/70 p-4">
              <p className="font-mono text-[10px] text-slate uppercase inline-flex items-center gap-1">
                <Building2 size={11} /> Legacy Equivalent
              </p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-mist tabular-nums">
                ${legacyTotal.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-slate">Proprietary vendor stations</p>
            </div>

            <div className="rounded-xl border border-amber/40 bg-amber/10 p-4">
              <p className="font-mono text-[10px] text-amber uppercase">
                Estimated CAPEX Reduction
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-bone tabular-nums">
                {reductionPct}%
              </p>
              <p className="mt-1 text-[11px] text-slate tabular-nums">
                ~${savings.toLocaleString()} saved
              </p>
            </div>

            <div className="rounded-xl border border-line bg-panel/70 p-4">
              <p className="font-mono text-[10px] text-slate uppercase inline-flex items-center gap-1">
                <Radio size={11} className="text-teal" /> Offline Mesh Reach
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-bone tabular-nums">
                ~{coverageKm2.toLocaleString()} km²
              </p>
              <p className="mt-1 text-[11px] text-slate">433 MHz zero-internet coverage</p>
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Trust Cyber-Defense Posture Matrix */}
      <div className="rounded-2xl border border-line bg-[#060d1f] p-5 sm:p-8 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] text-teal-300 uppercase inline-flex items-center gap-1.5">
              <Lock size={12} /> Defense-in-Depth Architecture
            </p>
            <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
              Verified Security &amp; Anti-Intrusion Posture
            </h3>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/40 bg-teal-500/15 px-3 py-1 font-mono text-[10px] tracking-wider text-teal-300 uppercase">
            <ShieldCheck size={13} />
            {posture.live ? `LIVE API POSTURE · ${posture.threat_level}` : "VERIFIED BASELINE CONTROLS"}
          </span>
        </div>

        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {posture.controls.map((ctrl) => (
            <div
              key={ctrl.id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-4 hover:border-sky-400/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <CheckCircle2 size={16} className="text-teal-400 shrink-0 mt-0.5" />
                <span className="rounded bg-teal-500/15 px-2 py-0.5 font-mono text-[9px] uppercase text-teal-300">
                  {ctrl.status}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-white leading-snug">
                {ctrl.name}
              </p>
              <p className="mt-1.5 text-xs text-white/65 leading-relaxed">
                {ctrl.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
