import { useCallback, useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Radio,
  KeyRound,
  RefreshCw,
  Ban,
  Plus,
  Copy,
  Check,
} from "lucide-react";
import {
  getLoRaSecurityOverview,
  listLoRaDevices,
  listLoRaSecurityEvents,
  registerLoRaDevice,
  rotateLoRaDeviceSecret,
  setLoRaDeviceStatus,
  ApiError,
} from "../lib/api.js";
import CyberDefenseLab from "./lora/CyberDefenseLab.jsx";

const THREAT_STYLES = {
  green: "border-teal/40 bg-teal/10 text-teal",
  elevated: "border-warn/40 bg-warn/10 text-warn",
  under_attack: "border-crimson/40 bg-crimson/10 text-crimson",
};

export default function LoRaSecurityPanel() {
  const [overview, setOverview] = useState(null);
  const [devices, setDevices] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [provisionedSecret, setProvisionedSecret] = useState(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [busyId, setBusyId] = useState("");

  const [deviceId, setDeviceId] = useState("MONJED-NODE-01");
  const [zoneId, setZoneId] = useState("KE");
  const [nodeName, setNodeName] = useState("Field Sensor Node 01");

  const refresh = useCallback(async () => {
    try {
      const [ov, devs, evs] = await Promise.all([
        getLoRaSecurityOverview(),
        listLoRaDevices(),
        listLoRaSecurityEvents(25),
      ]);
      setOverview(ov);
      setDevices(Array.isArray(devs) ? devs : []);
      setEvents(Array.isArray(evs) ? evs : []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load LoRa security telemetry."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    const id = setInterval(() => {
      void refresh();
    }, 15000);
    return () => {
      clearTimeout(timer);
      clearInterval(id);
    };
  }, [refresh]);

  async function onProvision(e) {
    e.preventDefault();
    setError("");
    setProvisionedSecret(null);
    setBusyId("provision");
    try {
      const res = await registerLoRaDevice({
        device_id: deviceId.trim(),
        zone_id: zoneId.trim().toUpperCase(),
        name: nodeName.trim() || "MONJED LoRa Node",
      });
      setProvisionedSecret({
        device_id: res.device.device_id,
        secret: res.device_secret,
      });
      setCopiedSecret(false);
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to register LoRa node."
      );
    } finally {
      setBusyId("");
    }
  }

  async function onStatusChange(id, status) {
    setBusyId(id);
    setError("");
    try {
      await setLoRaDeviceStatus(
        id,
        status,
        `Updated via Operations Console (${status})`
      );
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update node status."
      );
    } finally {
      setBusyId("");
    }
  }

  async function onRotate(id) {
    setBusyId(id);
    setError("");
    try {
      const res = await rotateLoRaDeviceSecret(id);
      setProvisionedSecret({
        device_id: res.device.device_id,
        secret: res.device_secret,
      });
      setCopiedSecret(false);
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to rotate secret."
      );
    } finally {
      setBusyId("");
    }
  }

  function handleSimulationComplete(sim) {
    if (sim?.updated_overview) {
      setOverview(sim.updated_overview);
    }
    void refresh();
  }

  async function copySecret() {
    if (!provisionedSecret?.secret) return;
    try {
      await navigator.clipboard?.writeText(provisionedSecret.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      /* Clipboard optional */
    }
  }

  const threat = overview?.threat_level || "green";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel/60 p-4">
        <div className="flex items-center gap-3">
          {threat === "green" ? (
            <ShieldCheck className="text-teal" size={24} />
          ) : (
            <ShieldAlert
              className={
                threat === "under_attack" ? "text-crimson" : "text-warn"
              }
              size={24}
            />
          )}
          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-slate uppercase">
              LoRa &amp; IoT Cryptographic Gateway
            </p>
            <p className="text-sm font-semibold">
              {overview?.encryption_mode ||
                "AES-256-CTR + HMAC-SHA256 (Encrypt-then-MAC)"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${
              THREAT_STYLES[threat] || THREAT_STYLES.green
            }`}
          >
            THREAT: {threat.replace("_", " ")}
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-mist hover:text-bone"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-crimson/40 bg-crimson/10 px-4 py-2.5 text-sm text-crimson">
          {error}
        </p>
      )}

      {Array.isArray(overview?.silent_or_jammed_devices) &&
        overview.silent_or_jammed_devices.length > 0 && (
          <p className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm text-warn">
            RF Jamming / Silence Watchdog:{" "}
            {overview.silent_or_jammed_devices.join(", ")} have not reported
            recently.
          </p>
        )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] text-slate uppercase">
            Active Nodes
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-teal tabular-nums">
            {loading ? "—" : (overview?.active_devices ?? 0)}
            <span className="ml-1 text-xs font-normal text-slate">
              / {overview?.total_devices ?? 0}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] text-slate uppercase">
            Verified Packets
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-bone tabular-nums">
            {loading ? "—" : (overview?.total_accepted_packets ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] text-slate uppercase">
            Blocked Spoof / Replay
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-warn tabular-nums">
            {loading
              ? "—"
              : (overview?.blocked_spoofing_attempts ?? 0) +
                (overview?.blocked_replay_attempts ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] text-slate uppercase">
            Blocked DoS Floods
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-crimson tabular-nums">
            {loading ? "—" : (overview?.blocked_dos_attempts ?? 0)}
          </p>
        </div>
      </div>

      {/* Live Cyberattack Defense Lab */}
      <CyberDefenseLab
        devices={devices}
        onSimulationComplete={handleSimulationComplete}
      />

      <form
        onSubmit={onProvision}
        className="rounded-xl border border-line bg-panel/50 p-4 space-y-3"
      >
        <p className="font-mono text-[10px] tracking-[0.14em] text-amber uppercase">
          Provision New Authenticated LoRa Node
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            placeholder="Device ID (e.g. MONJED-NODE-01)"
            className="rounded-lg border border-line bg-night/60 px-3 py-2 text-sm text-bone"
            required
          />
          <input
            value={zoneId}
            onChange={(e) => setZoneId(e.target.value)}
            placeholder="Zone (e.g. KE, EG)"
            className="rounded-lg border border-line bg-night/60 px-3 py-2 text-sm text-bone"
            required
          />
          <input
            value={nodeName}
            onChange={(e) => setNodeName(e.target.value)}
            placeholder="Node Label"
            className="rounded-lg border border-line bg-night/60 px-3 py-2 text-sm text-bone"
          />
        </div>
        <button
          type="submit"
          disabled={busyId === "provision"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal px-4 py-2 text-xs font-semibold text-night hover:opacity-90 disabled:opacity-50"
        >
          <Plus size={14} /> Generate 256-bit HMAC Key &amp; Register
        </button>

        {provisionedSecret && (
          <div className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-amber">
                One-Time 256-bit Secret for {provisionedSecret.device_id} (flash
                to ESP32 LORA_HMAC_SECRET):
              </p>
              <button
                type="button"
                onClick={() => void copySecret()}
                className="inline-flex items-center gap-1 rounded border border-amber/40 px-2 py-1 text-[10px] font-mono text-bone hover:bg-amber/20"
              >
                {copiedSecret ? <Check size={11} /> : <Copy size={11} />}
                {copiedSecret ? "Copied" : "Copy"}
              </button>
            </div>
            <code className="block break-all font-mono text-[11px] text-bone">
              {provisionedSecret.secret}
            </code>
          </div>
        )}
      </form>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] tracking-[0.14em] text-slate uppercase mb-3">
            Registered Field Nodes ({devices.length})
          </p>
          {devices.length === 0 ? (
            <p className="text-xs text-slate py-4">
              No LoRa nodes provisioned yet. Register a field node above to
              issue its 256-bit HMAC key.
            </p>
          ) : (
            <div className="space-y-2.5">
              {devices.map((d) => (
                <div
                  key={d.device_id}
                  className="rounded-lg border border-line bg-night/40 p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold flex items-center gap-1.5">
                      <Radio size={13} className="text-teal" /> {d.device_id}
                      <span className="font-mono text-[10px] text-slate">
                        ({d.zone_id})
                      </span>
                    </p>
                    <p className="font-mono text-[10px] text-slate">
                      status: {d.status} · seq: {d.last_seq} · auth fails:{" "}
                      {d.failed_auth_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {d.status !== "active" ? (
                      <button
                        type="button"
                        disabled={busyId === d.device_id}
                        onClick={() => void onStatusChange(d.device_id, "active")}
                        className="rounded border border-teal/40 px-2 py-1 text-[11px] text-teal hover:bg-teal/10"
                      >
                        Activate
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === d.device_id}
                        onClick={() =>
                          void onStatusChange(d.device_id, "quarantined")
                        }
                        className="inline-flex items-center gap-1 rounded border border-crimson/40 px-2 py-1 text-[11px] text-crimson hover:bg-crimson/10"
                      >
                        <Ban size={11} /> Quarantine
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === d.device_id}
                      onClick={() => void onRotate(d.device_id)}
                      className="inline-flex items-center gap-1 rounded border border-amber/40 px-2 py-1 text-[11px] text-amber hover:bg-amber/10"
                    >
                      <KeyRound size={11} /> Rotate Key
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-panel/50 p-4">
          <p className="font-mono text-[10px] tracking-[0.14em] text-slate uppercase mb-3">
            Live Intrusion &amp; Security Audit Feed
          </p>
          {events.length === 0 ? (
            <p className="text-xs text-slate py-4">
              No LoRa security events recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.event_id}
                  className="rounded-lg border border-line bg-night/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] uppercase ${
                        ev.event_type === "accepted"
                          ? "text-teal"
                          : "text-crimson"
                      }`}
                    >
                      {ev.event_type}
                    </span>
                    <span className="font-mono text-[10px] text-slate">
                      {ev.device_id} · {ev.client_ip}
                    </span>
                  </div>
                  <p className="mt-1 text-mist">{ev.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
