import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Phone,
  Clock,
  CheckCircle2,
  CircleDot,
  Inbox,
  Activity,
  ArrowRight,
  MessageSquare,
  LayoutDashboard,
  Settings2,
  Copy,
  Check,
} from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import {
  healthCheck,
  getMyVolunteerProfile,
  listMyVolunteerInbox,
  startAssistanceRequest,
  resolveAssistanceRequest,
  ApiError,
} from "../lib/api.js";
import DashboardShell from "../components/DashboardShell.jsx";
import {
  BarChart,
  DonutChart,
  Legend,
  SparkBars,
} from "../components/dashboard/MiniCharts.jsx";

function StatusPill({ status }) {
  const styles = {
    assigned: "border-teal/40 text-teal bg-teal/10",
    in_progress: "border-amber/40 text-amber bg-amber/10",
    resolved: "border-line text-slate bg-raised/40",
    pending: "border-mist/30 text-mist bg-panel",
  };
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${styles[status] || "border-amber/40 text-amber bg-amber/10"
        }`}
    >
      {String(status || "").replace(/_/g, " ")}
    </span>
  );
}

function phoneFromDescription(description) {
  const m = String(description || "").match(/Phone:\s*([+\d][\d\s-]{6,})/i);
  return m ? m[1].trim() : "";
}

function resolveRequesterPhone(request) {
  return request?.requester_phone || phoneFromDescription(request?.description);
}

function normalizePhone(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned || /^n\/a$/i.test(cleaned)) return null;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const tel = cleaned.startsWith("+") ? cleaned.replace(/\s/g, "") : `+${digits}`;
  return { display: tel, tel, wa: digits };
}

function ContactActions({ phone, name }) {
  const [copied, setCopied] = useState(false);
  const n = normalizePhone(phone);

  if (!n) {
    return (
      <p className="text-xs text-slate rounded-md border border-line bg-raised/40 px-3 py-2">
        No phone number on this request. Check the notes or ask ops for a callback
        number.
      </p>
    );
  }

  const message = encodeURIComponent(
    `Hello, this is a MONJED volunteer following up on your help request${name ? ` near ${name}` : ""
    }.`
  );

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(n.display);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-night/30 px-3 py-2.5">
        <Phone size={15} className="text-amber shrink-0" />
        <span className="text-sm font-medium text-bone tabular-nums">{n.display}</span>
        <button
          type="button"
          onClick={copyPhone}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-slate hover:border-amber/40 hover:text-amber transition-colors duration-150 ease-monjed"
        >
          {copied ? <Check size={12} className="text-teal" /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <a
          href={`tel:${n.tel}`}
          className="inline-flex items-center gap-1.5 rounded-md bg-amber px-3.5 py-2 text-sm font-semibold text-ink hover:bg-amber-bright transition-colors"
        >
          <Phone size={14} /> Call
        </a>
        <a
          href={`https://wa.me/${n.wa}?text=${message}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-teal/40 bg-teal/10 px-3.5 py-2 text-sm font-semibold text-teal hover:bg-teal/20 transition-colors"
        >
          <MessageSquare size={14} /> WhatsApp
        </a>
        <a
          href={`sms:${n.tel}?body=${message}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-line px-3.5 py-2 text-sm font-semibold hover:border-amber/40 transition-colors"
        >
          SMS
        </a>
      </div>
    </div>
  );
}

function dayKey(iso) {
  try {
    return new Date(iso).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

function isActiveStatus(status) {
  return status === "assigned" || status === "in_progress";
}

export default function VolunteerDashboardPage() {
  const { session, setAvailability, setSession } = useAuth();
  const [section, setSection] = useState("overview");
  const [filter, setFilter] = useState("active");
  const [apiStatus, setApiStatus] = useState("checking");
  const [requests, setRequests] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState("");
  const actionInFlight = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const [ok, inbox, profile] = await Promise.all([
        healthCheck()
          .then((r) => r?.status === "ok")
          .catch(() => false),
        listMyVolunteerInbox(),
        getMyVolunteerProfile().catch(() => null),
      ]);
      setApiStatus(ok ? "ok" : "down");
      setRequests(Array.isArray(inbox) ? inbox : []);
      setLoadError("");
      if (
        profile &&
        session &&
        setSession &&
        (profile.available !== session.available ||
          profile.volunteer_id !== session.volunteer_id)
      ) {
        setSession(session, {
          available: profile.available,
          volunteer_id: profile.volunteer_id || session.volunteer_id,
        });
      }
    } catch (err) {
      setApiStatus("down");
      setLoadError(
        err instanceof ApiError ? err.message : "Could not load assignments."
      );
      setRequests([]);
    }
  }, [session, setSession]);

  useEffect(() => {
    const startTimer = setTimeout(() => {
      void refresh();
    }, 0);
    const id = setInterval(() => {
      void refresh();
    }, 15000);
    return () => {
      clearTimeout(startTimer);
      clearInterval(id);
    };
  }, [refresh]);

  const mine = useMemo(() => requests, [requests]);

  const assigned = mine.filter((r) => isActiveStatus(r.status));
  const completed = mine.filter((r) => r.status === "resolved");
  const visible = filter === "completed" ? completed : assigned;

  const needBreakdown = useMemo(() => {
    const map = {};
    mine.forEach((r) => {
      const k = r.request_type || "other";
      map[k] = (map[k] || 0) + 1;
    });
    const colors = ["#1d4ed8", "#0d9488", "#e11d48", "#64748b", "#3b82f6"];
    return Object.entries(map).map(([label, value], i) => ({
      label,
      value,
      color: colors[i % colors.length],
    }));
  }, [mine]);

  const activityBars = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(undefined, { weekday: "short" });
      const count = mine.filter((r) => dayKey(r.created_at) === key).length;
      days.push({ label, value: count, color: "var(--color-amber)" });
    }
    return days;
  }, [mine]);

  const spark = useMemo(
    () => activityBars.map((d) => d.value),
    [activityBars]
  );

  async function updateRequest(id, expectedStatus) {
    if (actionInFlight.current) return;
    const current = requests.find((request) => request.request_id === id);
    if (!current || current.status !== expectedStatus) return;
    actionInFlight.current = true;
    setBusyId(id);
    setLoadError("");
    try {
      const updated = expectedStatus === "assigned"
        ? await startAssistanceRequest(id)
        : await resolveAssistanceRequest(id);
      setRequests((previous) => previous.map((request) =>
        request.request_id === id ? updated : request
      ));
      await refresh();
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : expectedStatus === "assigned"
            ? "Could not start the mission."
            : "Could not complete the mission."
      );
    } finally {
      actionInFlight.current = false;
      setBusyId("");
    }
  }

  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "inbox",
      label: "My inbox",
      icon: Inbox,
      count: assigned.length,
    },
    { id: "settings", label: "Availability", icon: Settings2 },
  ];

  const apiBadge = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${apiStatus === "ok"
          ? "border-teal/40 text-teal"
          : apiStatus === "down"
            ? "border-crimson/40 text-crimson"
            : "border-line text-slate"
        }`}
    >
      <Activity size={12} />
      API{" "}
      {apiStatus === "ok" ? "live" : apiStatus === "down" ? "offline" : "checking"}
    </span>
  );

  return (
    <DashboardShell
      title={
        section === "overview"
          ? "Overview"
          : section === "inbox"
            ? "My inbox"
            : "Availability"
      }
      subtitle={`${session.name} · ${session.zone || session.zone_id || "Zone"}, ${session.country || "Not set"
        } · Assignments from the assistance API`}
      navItems={navItems}
      activeId={section}
      onNavigate={setSection}
      badge={apiBadge}
    >
      {loadError && (
        <p className="mb-4 text-sm text-crimson border border-crimson/30 bg-crimson/10 rounded-md px-3 py-2">
          {loadError}
        </p>
      )}

      {section === "overview" && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              {
                label: "Active",
                value: assigned.length,
                hint: "Assigned to contact and respond",
                spark,
                color: "var(--color-amber)",
              },
              {
                label: "Completed",
                value: completed.length,
                hint: "Resolved on the API",
                spark: spark.map((v) => Math.max(0, completed.length ? v : 0)),
                color: "var(--color-teal)",
              },
              {
                label: "Availability",
                value: session.available ? "On" : "Off",
                hint: "Operations uses this when assigning",
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-line bg-panel/60 px-4 py-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate">
                      {s.label}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                      {s.value}
                    </p>
                  </div>
                  {s.spark && <SparkBars values={s.spark} color={s.color} />}
                </div>
                <p className="mt-1 text-xs text-slate">{s.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-line bg-panel/50 p-5">
              <p className="text-[13px] font-semibold text-amber">
                7-day assignment activity
              </p>
              <p className="mt-1 text-sm text-slate">
                How many of your assignments were created each day.
              </p>
              <div className="mt-4">
                <BarChart rows={activityBars} height={150} />
              </div>
            </div>

            <div className="rounded-xl border border-line bg-panel/50 p-5 flex flex-col sm:flex-row gap-6 items-center sm:items-start">
              <div>
                <p className="text-[13px] font-semibold text-amber">
                  Need mix
                </p>
                <p className="mt-1 text-sm text-slate mb-4">
                  Breakdown of request types across your history.
                </p>
                <DonutChart
                  segments={
                    needBreakdown.length
                      ? needBreakdown
                      : [{ label: "None", value: 1, color: "#cfd8e6" }]
                  }
                  centerValue={mine.length}
                  centerLabel="Total"
                />
              </div>
              <div className="flex-1 w-full min-w-0">
                <Legend
                  items={
                    needBreakdown.length
                      ? needBreakdown
                      : [{ label: "No assignments yet", value: 0, color: "#cfd8e6" }]
                  }
                />
                <button
                  type="button"
                  onClick={() => setSection("inbox")}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-amber hover:underline"
                >
                  Open inbox <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>

          {assigned.length > 0 && (
            <div className="rounded-xl border border-teal/30 bg-teal/5 p-5">
              <p className="text-[13px] font-semibold text-teal">
                Needs attention
              </p>
              <ul className="mt-3 space-y-2">
                {assigned.slice(0, 3).map((r) => (
                  <li
                    key={r.request_id}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <span className="font-medium">
                      {r.request_type} · {r.location}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSection("inbox")}
                      className="text-xs font-medium text-amber hover:underline"
                    >
                      Respond
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {section === "inbox" && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <p className="text-sm text-slate max-w-xl">
              You only see requests assigned to you on the MONJED assistance API.
            </p>
            <div className="flex gap-1.5">
              {[
                { key: "active", label: "Active" },
                { key: "completed", label: "Done" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors duration-150 ease-monjed ${filter === f.key
                      ? "bg-amber text-ink border-amber"
                      : "border-line text-slate bg-panel hover:text-bone"
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visible.length === 0 && (
              <div className="rounded-xl border border-dashed border-line p-8 text-center">
                <CircleDot size={22} className="mx-auto text-slate" />
                <p className="mt-3 text-sm text-slate max-w-md mx-auto">
                  {filter === "completed"
                    ? "No completed assignments yet."
                    : "Nothing assigned to you right now. Stay available so operations can match requests from the admin console."}
                </p>
              </div>
            )}

            {visible.map((r) => {
              const active = isActiveStatus(r.status);
              const phone = resolveRequesterPhone(r);
              return (
                <article
                  key={r.request_id}
                  className={`rounded-xl border p-5 ${active
                      ? "border-teal/40 bg-teal/5"
                      : "border-line bg-panel/30"
                    }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-amber">
                          {r.request_type}
                        </span>
                        <StatusPill status={r.status} />
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold flex items-center gap-2">
                        <MapPin size={16} className="text-slate shrink-0" />
                        {r.location}
                      </h3>
                    </div>
                    <p className="text-xs text-slate tabular-nums inline-flex items-center gap-1">
                      <Clock size={11} />
                      {r.created_at
                        ? new Date(r.created_at).toLocaleString()
                        : "N/A"}
                    </p>
                  </div>

                  <p className="mt-3 text-sm text-mist leading-relaxed">
                    {r.description}
                  </p>

                  {active && (
                    <div className="mt-5 pt-4 border-t border-line space-y-3">
                      <p className="text-xs font-semibold text-mist">
                        Contact the requester
                      </p>
                      <ContactActions phone={phone} name={r.location} />
                    </div>
                  )}

                  {r.status === "assigned" && (
                    <div className="mt-4">
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => updateRequest(r.request_id, "assigned")}
                        className="rounded-md border border-amber/40 px-4 py-2 text-sm font-semibold text-amber hover:bg-amber/10 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <ArrowRight size={15} />{" "}
                        {busyId === r.request_id ? "Starting…" : "Start mission"}
                      </button>
                    </div>
                  )}

                  {r.status === "in_progress" && (
                    <div className="mt-4">
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => updateRequest(r.request_id, "in_progress")}
                        className="rounded-md border border-teal/40 px-4 py-2 text-sm font-semibold text-teal hover:bg-teal/10 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <CheckCircle2 size={15} />{" "}
                        {busyId === r.request_id
                          ? "Resolving…"
                          : "Mark completed"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {section === "settings" && (
        <div className="rounded-xl border border-line bg-panel/50 p-6 max-w-md">
          <p className="text-[13px] font-semibold text-amber">
            Matching availability
          </p>
          <p className="mt-2 text-sm text-slate leading-relaxed">
            When you are available, operations can assign help requests to your
            private inbox via the assistance API.
          </p>
          <label className="mt-5 inline-flex items-center gap-3 text-sm border border-line rounded-lg px-4 py-3 bg-night/30 cursor-pointer w-full">
            <input
              type="checkbox"
              checked={!!session.available}
              onChange={async (e) => {
                setLoadError("");
                try {
                  await setAvailability(e.target.checked);
                } catch (err) {
                  setLoadError(
                    err instanceof ApiError
                      ? err.message
                      : "Could not update availability."
                  );
                }
              }}
              className="accent-amber size-4"
            />
            <span>
              <span className="font-semibold block">Available for matching</span>
              <span className="text-xs text-slate">
                Currently {session.available ? "ON" : "OFF"}
              </span>
            </span>
          </label>
        </div>
      )}
    </DashboardShell>
  );
}
