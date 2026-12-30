import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldAlert,
  ShieldCheck,
  Zap,
  RotateCcw,
  Radio,
  Cpu,
  Lock,
  Activity,
  Loader2,
  CheckCircle2,
  XOctagon,
} from "lucide-react";
import { simulateLoRaAttack, ApiError } from "../../lib/api.js";
import { EASE_COMMAND, SPRING_SNAPPY } from "../../lib/motion.js";

const SCENARIOS = [
  {
    id: "hmac_spoofing",
    label: "Spoofed HMAC",
    hint: "Forge flood sensor to 4.2cm after signing",
    tone: "crimson",
    icon: ShieldAlert,
  },
  {
    id: "ciphertext_tampering",
    label: "Ciphertext Bit-Flip",
    hint: "Mutate AES-256-CTR payload before MAC",
    tone: "crimson",
    icon: Lock,
  },
  {
    id: "replay_attack",
    label: "Replay Packet",
    hint: "Resend captured seq + nonce frame",
    tone: "warn",
    icon: RotateCcw,
  },
  {
    id: "dos_burst",
    label: "DoS Flood Burst",
    hint: "Fire 25 rapid packets to trip rate cap",
    tone: "crimson",
    icon: Zap,
  },
  {
    id: "legitimate_encrypted",
    label: "Valid AES-256 Frame",
    hint: "Encrypt-then-MAC sensor telemetry",
    tone: "teal",
    icon: ShieldCheck,
  },
];

const BUTTON_TONE = {
  crimson:
    "border-crimson/40 bg-crimson/10 text-crimson hover:bg-crimson/20",
  warn: "border-warn/40 bg-warn/10 text-warn hover:bg-warn/20",
  teal: "border-teal/40 bg-teal/10 text-teal hover:bg-teal/20",
};

export default function CyberDefenseLab({ devices = [], onSimulationComplete }) {
  const [selectedDevice, setSelectedDevice] = useState("");
  const [busyScenario, setBusyScenario] = useState("");
  const [result, setResult] = useState(null);
  const [packetPulse, setPacketPulse] = useState(null);
  const [error, setError] = useState("");
  const pulseSeqRef = useRef(0);

  const activeDeviceId =
    selectedDevice ||
    devices.find((d) => d.status === "active")?.device_id ||
    devices[0]?.device_id ||
    "";

  async function runScenario(scenarioId) {
    if (!activeDeviceId) {
      setError("Register at least one LoRa node below before running a defense drill.");
      return;
    }
    setError("");
    setBusyScenario(scenarioId);
    pulseSeqRef.current += 1;
    setPacketPulse({ id: pulseSeqRef.current, scenario: scenarioId, phase: "flying" });
    try {
      const res = await simulateLoRaAttack({
        device_id: activeDeviceId,
        scenario: scenarioId,
        hazard_preset: "flood_warning",
      });
      setResult(res);
      pulseSeqRef.current += 1;
      setPacketPulse({
        id: pulseSeqRef.current,
        scenario: scenarioId,
        phase: res.attack_blocked ? "blocked" : "accepted",
      });
      if (typeof onSimulationComplete === "function") {
        onSimulationComplete(res);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not execute cyberattack defense drill."
      );
      setPacketPulse(null);
    } finally {
      setBusyScenario("");
    }
  }

  return (
    <div className="rounded-2xl border border-amber/30 bg-gradient-to-br from-panel via-panel to-raised/60 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-amber">
            Live cyberattack defense lab · Real verifier engine
          </p>
          <h3 className="mt-1 font-display text-lg font-bold">
            Test MONJED’s LoRa cryptographic firewall in real time
          </h3>
          <p className="mt-1 text-[13px] text-slate max-w-2xl">
            Every drill hits the live backend HMAC-SHA256, AES-256-CTR Encrypt-then-MAC,
            monotonic anti-replay, and sliding-window anti-DoS layers on a real registered node.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-mist">
            Target node
            <select
              value={activeDeviceId}
              onChange={(e) => setSelectedDevice(e.target.value)}
              className="ml-2 rounded-lg border border-line bg-night/80 px-2.5 py-1.5 text-xs text-bone"
            >
              {devices.length === 0 ? (
                <option value="">No nodes</option>
              ) : (
                devices.map((d) => (
                  <option key={d.device_id} value={d.device_id}>
                    {d.device_id} ({d.status})
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
      </div>

      {/* Animated Packet-to-Firewall Visualizer */}
      <div className="relative overflow-hidden rounded-xl border border-line bg-night/70 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-center relative z-10">
          <div className="rounded-lg border border-line bg-panel/70 p-3">
            <Radio size={18} className="mx-auto text-amber" />
            <p className="mt-1.5 text-xs text-slate">
              Field RF transmitter
            </p>
            <p className="text-xs font-semibold text-bone truncate">
              {activeDeviceId || "MONJED-NODE"}
            </p>
          </div>

          <div className="relative flex flex-col items-center justify-center py-2">
            <motion.div
              key={packetPulse?.id || "idle"}
              animate={
                packetPulse?.phase === "blocked"
                  ? { scale: [1, 1.14, 1], borderColor: "#b91c3c" }
                  : packetPulse?.phase === "accepted"
                    ? { scale: [1, 1.1, 1], borderColor: "#0f766e" }
                    : { scale: 1 }
              }
              transition={SPRING_SNAPPY}
              className={`rounded-2xl border-2 px-4 py-3 ${
                packetPulse?.phase === "blocked"
                  ? "border-crimson bg-crimson/15 text-crimson"
                  : packetPulse?.phase === "accepted"
                    ? "border-teal bg-teal/15 text-teal"
                    : "border-amber/50 bg-amber/10 text-amber"
              }`}
            >
              {busyScenario ? (
                <Loader2 size={22} className="mx-auto animate-spin" />
              ) : packetPulse?.phase === "blocked" ? (
                <XOctagon size={22} className="mx-auto" />
              ) : (
                <ShieldCheck size={22} className="mx-auto" />
              )}
              <p className="mt-1 text-xs font-semibold">
                {busyScenario
                  ? "Verifying…"
                  : packetPulse?.phase === "blocked"
                    ? "Threat blocked"
                    : packetPulse?.phase === "accepted"
                      ? "Frame verified"
                      : "Crypto firewall"}
              </p>
            </motion.div>

            <AnimatePresence>
              {packetPulse && (
                <motion.span
                  key={`pkt-${packetPulse.id}`}
                  initial={{ x: -95, opacity: 0 }}
                  animate={
                    packetPulse.phase === "blocked"
                      ? { x: [-95, -6, -34], opacity: [0, 1, 0] }
                      : packetPulse.phase === "accepted"
                        ? { x: [-95, 0, 95], opacity: [0, 1, 0] }
                        : { x: [-95, 0], opacity: [0.2, 1] }
                  }
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.75, ease: EASE_COMMAND }}
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-xs font-bold ${
                    packetPulse.phase === "accepted"
                      ? "bg-teal text-night"
                      : "bg-crimson text-white"
                  }`}
                >
                  PKT
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="rounded-lg border border-line bg-panel/70 p-3">
            <Cpu size={18} className="mx-auto text-teal" />
            <p className="mt-1.5 text-xs text-slate">
              MONJED risk engine
            </p>
            <p className="text-xs font-semibold text-bone">
              {result && !result.attack_blocked
                ? "Telemetry ingested"
                : "Protected core"}
            </p>
          </div>
        </div>
      </div>

      {/* 1-Click Scenario Triggers */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {SCENARIOS.map((sc) => {
          const Icon = sc.icon;
          const isBusy = busyScenario === sc.id;
          return (
            <motion.button
              key={sc.id}
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={!!busyScenario || !activeDeviceId}
              onClick={() => void runScenario(sc.id)}
              className={`rounded-xl border px-3 py-3 text-left transition-[background-color,border-color,color,opacity] duration-150 ease-monjed disabled:opacity-50 ${BUTTON_TONE[sc.tone]}`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon size={15} />
                {isBusy && <Loader2 size={13} className="animate-spin" />}
              </div>
              <p className="mt-2 text-xs font-semibold text-bone">{sc.label}</p>
              <p className="mt-0.5 text-[11px] text-slate leading-snug">{sc.hint}</p>
            </motion.button>
          );
        })}
      </div>

      {error && (
        <p className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-xs text-crimson">
          {error}
        </p>
      )}

      {/* Verdict & Packet Forensics */}
      <AnimatePresence mode="wait">
        {result && (
          <motion.div
            key={result.simulation_id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: EASE_COMMAND }}
            className={`rounded-xl border p-4 space-y-3 ${
              result.attack_blocked
                ? "border-crimson/40 bg-crimson/5"
                : "border-teal/40 bg-teal/5"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.attack_blocked ? (
                  <XOctagon size={16} className="text-crimson shrink-0" />
                ) : (
                  <CheckCircle2 size={16} className="text-teal shrink-0" />
                )}
                <span className="text-xs font-bold">
                  {result.verdict}
                </span>
                <span className="rounded bg-night/70 border border-line px-2 py-0.5 text-xs font-medium tabular-nums text-mist">
                  HTTP {result.http_status}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-slate tabular-nums">
                <Activity size={12} />
                Sent: {result.packets_sent} · Accepted: {result.packets_accepted} · Blocked:{" "}
                {result.packets_blocked}
              </span>
            </div>

            <p className="text-xs text-mist">
              <strong className="text-bone">{result.defense_layer}:</strong> {result.detail}
            </p>

            <div className="rounded-lg border border-line bg-night/80 p-3 font-mono text-xs text-mist overflow-x-auto">
              <p className="font-sans text-xs font-medium text-amber mb-1.5">
                Wire packet forensics (secrets redacted)
              </p>
              <pre className="whitespace-pre-wrap break-all">
                {JSON.stringify(result.packet_preview, null, 2)}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
