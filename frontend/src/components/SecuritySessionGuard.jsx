import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ShieldAlert,
  ShieldCheck,
  Monitor,
  Smartphone,
  Tablet,
  LogOut,
  X,
  Check,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import {
  listAuthSessions,
  revokeAuthSession,
  revokeOtherAuthSessions,
  acknowledgeAuthSessionAlert,
} from "../lib/api.js";

const POLL_INTERVAL_MS = 12_000;

function DeviceIcon({ type }) {
  if (type === "mobile") return <Smartphone size={18} className="shrink-0" />;
  if (type === "tablet") return <Tablet size={18} className="shrink-0" />;
  return <Monitor size={18} className="shrink-0" />;
}

function formatShortTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function SecuritySessionGuard() {
  const { isSignedIn, session } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [revokingAll, setRevokingAll] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [kickedNotice, setKickedNotice] = useState(false);
  const mountedRef = useRef(true);

  const fetchSessions = useCallback(async () => {
    if (!isSignedIn || !session?.accessToken) return;
    try {
      const data = await listAuthSessions();
      if (!mountedRef.current || !data) return;
      setSessions(Array.isArray(data.sessions) ? data.sessions : []);
      setAlerts(
        Array.isArray(data.unseen_new_devices) ? data.unseen_new_devices : []
      );
    } catch {
      // 401 is handled globally by monjed:unauthorized
    }
  }, [isSignedIn, session?.accessToken]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Poll for new-device logins while signed in (mount + focus + 12s interval)
  useEffect(() => {
    if (!isSignedIn) {
      const reset = setTimeout(() => {
        setSessions([]);
        setAlerts([]);
        setModalOpen(false);
      }, 0);
      return () => clearTimeout(reset);
    }

    const initial = setTimeout(() => {
      void fetchSessions();
    }, 300);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchSessions();
      }
    }, POLL_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchSessions();
      }
    };
    const onFocus = () => {
      void fetchSessions();
    };
    const onOpenModal = () => {
      setModalOpen(true);
      void fetchSessions();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("monjed:open-sessions", onOpenModal);

    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("monjed:open-sessions", onOpenModal);
    };
  }, [isSignedIn, fetchSessions]);

  // Show notice if this device was remotely signed out
  useEffect(() => {
    const onUnauthorized = () => {
      setKickedNotice(true);
      setTimeout(() => {
        if (mountedRef.current) setKickedNotice(false);
      }, 8000);
    };
    window.addEventListener("monjed:unauthorized", onUnauthorized);
    return () => window.removeEventListener("monjed:unauthorized", onUnauthorized);
  }, []);

  async function handleAcknowledge(sessionId) {
    setBusyId(sessionId);
    try {
      await acknowledgeAuthSessionAlert(sessionId);
      setAlerts((prev) => prev.filter((a) => a.session_id !== sessionId));
    } finally {
      setBusyId("");
    }
  }

  async function handleRevokeOne(sessionId) {
    setBusyId(sessionId);
    setStatusMsg("");
    try {
      await revokeAuthSession(sessionId);
      setAlerts((prev) => prev.filter((a) => a.session_id !== sessionId));
      setSessions((prev) => prev.filter((s) => s.session_id !== sessionId));
      setStatusMsg("Device signed out immediately.");
    } finally {
      setBusyId("");
    }
  }

  async function handleRevokeOthers() {
    setRevokingAll(true);
    setStatusMsg("");
    try {
      const res = await revokeOtherAuthSessions();
      setAlerts([]);
      setSessions((prev) => prev.filter((s) => s.is_current));
      setStatusMsg(
        res?.revoked_count
          ? `Signed out ${res.revoked_count} other device${res.revoked_count === 1 ? "" : "s"}.`
          : "No other active devices were signed in."
      );
    } finally {
      setRevokingAll(false);
    }
  }

  if (typeof document === "undefined") return null;

  const latestAlert = isSignedIn && alerts.length > 0 ? alerts[0] : null;
  const otherDevicesCount = sessions.filter((s) => !s.is_current).length;

  return createPortal(
    <>
      {/* Notice if this device was signed out from another device */}
      {kickedNotice && !isSignedIn && (
        <div
          role="alert"
          className="fixed right-4 top-20 z-[110] w-[calc(100vw-2rem)] max-w-md rounded-xl border border-crimson/40 bg-panel p-4 shadow-xl"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-crimson" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-bone">
                Session ended
              </p>
              <p className="mt-1 text-xs text-mist leading-relaxed">
                Your session expired or was signed out from another device.
                Please sign in again to continue.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setKickedNotice(false)}
              aria-label="Dismiss notice"
              className="text-slate hover:text-bone p-1"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Real-Time New Device Sign-In Security Alert on Original Device */}
      {latestAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed right-4 top-20 z-[110] w-[calc(100vw-2rem)] max-w-md overflow-hidden rounded-xl border border-crimson/45 bg-panel shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 bg-crimson px-4 py-2.5 text-white">
            <span className="inline-flex items-center gap-2 text-xs font-semibold">
              <ShieldAlert size={15} />
              New device signed in to your account
            </span>
            {alerts.length > 1 && (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold tabular-nums">
                +{alerts.length - 1} more
              </span>
            )}
          </div>

          <div className="p-4 space-y-3.5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-raised text-amber">
                <DeviceIcon type={latestAlert.device_type} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-bone">
                  {latestAlert.device_label}
                </p>
                <p className="mt-0.5 text-xs text-mist">
                  {latestAlert.location} · {latestAlert.ip_masked}
                </p>
                <p className="mt-0.5 text-[11px] text-slate">
                  Signed in {formatShortTime(latestAlert.created_at)}
                </p>
              </div>
            </div>

            <p className="text-xs text-mist leading-relaxed">
              Was this you? If you do not recognize this sign-in, end that
              device&apos;s session immediately.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyId === latestAlert.session_id}
                onClick={() => handleRevokeOne(latestAlert.session_id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <LogOut size={13} />
                {busyId === latestAlert.session_id
                  ? "Signing out…"
                  : "Sign out that device"}
              </button>
              <button
                type="button"
                disabled={busyId === latestAlert.session_id}
                onClick={() => handleAcknowledge(latestAlert.session_id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-2 text-xs font-semibold text-bone hover:border-amber transition-colors"
              >
                <Check size={13} />
                Yes, this was me
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="ml-auto text-xs font-semibold text-amber hover:underline"
              >
                All devices
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Devices & Account Security Modal */}
      {modalOpen && isSignedIn && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="active-devices-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-line bg-panel shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={19} className="text-amber" />
                <div>
                  <h2
                    id="active-devices-title"
                    className="font-display text-base font-bold text-bone"
                  >
                    Active devices &amp; security
                  </h2>
                  <p className="text-xs text-slate">
                    Devices currently signed in to your MONJED account
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close active devices dialog"
                className="rounded-lg p-1.5 text-slate hover:bg-raised hover:text-bone"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto divide-y divide-line">
              {sessions.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate">
                  Checking active sessions…
                </div>
              ) : (
                sessions.map((item) => (
                  <div
                    key={item.session_id}
                    className="flex items-center justify-between gap-4 px-5 py-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          item.is_current
                            ? "bg-amber/12 text-amber"
                            : "bg-raised text-mist"
                        }`}
                      >
                        <DeviceIcon type={item.device_type} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-bone truncate">
                            {item.device_label}
                          </p>
                          {item.is_current && (
                            <span className="rounded-full bg-teal/15 px-2 py-0.5 text-xs font-semibold text-teal">
                              This device
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-mist">
                          {item.location} · {item.ip_masked}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate">
                          Signed in {formatShortTime(item.created_at)}
                        </p>
                      </div>
                    </div>

                    {!item.is_current && (
                      <button
                        type="button"
                        disabled={busyId === item.session_id}
                        onClick={() => handleRevokeOne(item.session_id)}
                        className="shrink-0 rounded-lg border border-crimson/35 px-3 py-1.5 text-xs font-semibold text-crimson hover:bg-crimson hover:text-white disabled:opacity-60 transition-colors"
                      >
                        {busyId === item.session_id ? "Ending…" : "Sign out"}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {statusMsg && (
              <div className="border-t border-line bg-raised/60 px-5 py-2.5 text-xs font-medium text-teal">
                {statusMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-night/50 px-5 py-3.5">
              <button
                type="button"
                onClick={() => void fetchSessions()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate hover:text-bone"
              >
                <RefreshCw size={13} />
                Refresh
              </button>

              {otherDevicesCount > 0 && (
                <button
                  type="button"
                  disabled={revokingAll}
                  onClick={handleRevokeOthers}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  <LogOut size={13} />
                  {revokingAll
                    ? "Signing out…"
                    : `Sign out ${otherDevicesCount} other device${otherDevicesCount === 1 ? "" : "s"}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
