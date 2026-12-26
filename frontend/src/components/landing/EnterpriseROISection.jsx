import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { API_BASE_URL } from "../../lib/api.js";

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
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const monjedTotal = nodeCount * monjedUnitCost;
  const legacyTotal = nodeCount * legacyUnitCost;
  const savings = Math.max(0, legacyTotal - monjedTotal);
  const reductionPct = legacyTotal > 0 ? ((savings / legacyTotal) * 100).toFixed(1) : "0.0";
  const coverageKm2 = Math.round(nodeCount * 12.5);

  return (
    <div className="space-y-16">
      {/* Deployment Economics — Editorial Financial Table */}
      <div className="grid lg:grid-cols-[1fr_1.15fr] gap-10 lg:gap-14 items-start">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
            04 · DEPLOYMENT ECONOMICS
          </p>
          <h2 className="mt-3 font-serif text-4xl sm:text-5xl tracking-tight text-bone leading-[1.06]">
            Built for ministries, municipalities, and industrial corridors.
          </h2>
          <p className="mt-4 text-base text-slate leading-relaxed">
            Proprietary telemetry stations price out regional coverage. Adjust
            the assumptions below to model capital outlay for modular MONJED
            LoRa field nodes against conventional station procurement.
          </p>

          <a
            href="https://github.com/MONJED-AI/MONJED/tree/main/docs"
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex items-center gap-1.5 border-b border-bone pb-1 text-sm font-semibold text-bone hover:text-amber hover:border-amber transition-colors"
          >
            Inspect 13-slide executive briefing <ArrowUpRight size={15} />
          </a>
        </div>

        <div className="border border-line bg-panel">
          <div className="p-6 border-b border-line space-y-5">
            <div>
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-slate uppercase">FIELD SENSOR NODES</span>
                <span className="text-bone font-semibold tabular-nums">
                  {nodeCount} units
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
                className="mt-3 w-full accent-[#d9381e] cursor-pointer"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-muted">
                <span>5 · Plant</span>
                <span>100 · District</span>
                <span>500 · National Corridor</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-line">
              <label className="block">
                <span className="block font-mono text-[10px] text-slate uppercase mb-1.5">
                  MONJED Unit Assumption (USD)
                </span>
                <input
                  type="number"
                  min={20}
                  max={500}
                  value={monjedUnitCost}
                  onChange={(e) =>
                    setMonjedUnitCost(Math.max(1, Number(e.target.value) || 45))
                  }
                  className="w-full rounded-[2px] border border-line bg-night px-3 py-2 font-mono text-sm text-bone"
                />
              </label>
              <label className="block">
                <span className="block font-mono text-[10px] text-slate uppercase mb-1.5">
                  Legacy Station Assumption (USD)
                </span>
                <input
                  type="number"
                  min={1000}
                  max={100000}
                  step={500}
                  value={legacyUnitCost}
                  onChange={(e) =>
                    setLegacyUnitCost(Math.max(100, Number(e.target.value) || 20000))
                  }
                  className="w-full rounded-[2px] border border-line bg-night px-3 py-2 font-mono text-sm text-bone"
                />
              </label>
            </div>
          </div>

          <dl className="grid grid-cols-2 divide-x divide-y divide-line">
            <div className="p-5">
              <dt className="font-mono text-[10px] text-slate uppercase">
                MONJED Hardware Outlay
              </dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold text-teal tabular-nums">
                ${monjedTotal.toLocaleString()}
              </dd>
            </div>
            <div className="p-5">
              <dt className="font-mono text-[10px] text-slate uppercase">
                Legacy Hardware Equivalent
              </dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold text-mist tabular-nums">
                ${legacyTotal.toLocaleString()}
              </dd>
            </div>
            <div className="p-5">
              <dt className="font-mono text-[10px] text-slate uppercase">
                Estimated CAPEX Reduction
              </dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold text-amber tabular-nums">
                {reductionPct}%{" "}
                <span className="text-xs font-normal text-slate">
                  (${savings.toLocaleString()})
                </span>
              </dd>
            </div>
            <div className="p-5">
              <dt className="font-mono text-[10px] text-slate uppercase">
                Offline LoRa Footprint
              </dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold text-bone tabular-nums">
                ~{coverageKm2.toLocaleString()} km²
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Verified Security Posture — Crisp Specification Rows (Zero Checkmark Card Grid) */}
      <div className="border-t border-line pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
              05 · SECURITY &amp; INTEGRITY SPECIFICATION
            </p>
            <h3 className="mt-2 font-serif text-3xl sm:text-4xl text-bone">
              Auditable controls across radio, API, and browser.
            </h3>
          </div>
          <span className="font-mono text-[10px] tracking-[0.14em] uppercase border border-line px-3 py-1.5 text-teal">
            {posture.live
              ? `LIVE API POSTURE · ${posture.threat_level}`
              : "VERIFIED BASELINE CONTROLS"}
          </span>
        </div>

        <div className="mt-8 border-t border-line divide-y divide-line">
          {posture.controls.map((ctrl, idx) => (
            <div
              key={ctrl.id}
              className="py-4 grid md:grid-cols-[64px_1.1fr_1.4fr_90px] gap-2 md:gap-6 items-baseline"
            >
              <span className="font-mono text-[11px] text-muted">
                0{idx + 1}
              </span>
              <span className="text-sm font-semibold text-bone">
                {ctrl.name}
              </span>
              <span className="text-sm text-slate">{ctrl.detail}</span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-teal md:text-right">
                {ctrl.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
