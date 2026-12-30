import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MapPin, Phone, ArrowRight, CheckCircle2, Droplets, Baby, HeartPulse, Check, ClipboardCheck } from "lucide-react";
import {
  createAssistanceRequest,
  createDistressRequest,
  ApiError,
  toE164,
} from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import TextField from "../components/ui/TextField.jsx";
import PreparednessDrawer, {
  getChecklistProgress,
} from "../components/help/PreparednessDrawer.jsx";
import { ZONES } from "../data/zones.js";

const NEEDS = [
  { id: "other", label: "Need help", api: "other" },
  { id: "transportation", label: "No transport", api: "transportation" },
  { id: "mobility_assistance", label: "Mobility assistance", api: "mobility_assistance" },
];

/** Most specific type wins for volunteer matching when several are selected. */
const NEED_PRIORITY = ["mobility_assistance", "transportation", "other"];

function toggleItem(current, id, { allowEmpty = false } = {}) {
  if (current.includes(id)) {
    const next = current.filter((x) => x !== id);
    return allowEmpty || next.length ? next : current;
  }
  return [...current, id];
}

function primaryRequestType(selectedIds) {
  const apis = selectedIds
    .map((id) => NEEDS.find((n) => n.id === id)?.api)
    .filter(Boolean);
  for (const api of NEED_PRIORITY) {
    if (apis.includes(api)) return api;
  }
  return "other";
}

function selectedNeedLabels(selectedIds) {
  return selectedIds
    .map((id) => NEEDS.find((n) => n.id === id)?.label)
    .filter(Boolean);
}

const ACCESSIBILITY_OPTIONS = [
  { id: "mobility", label: "Mobility", hint: "Wheelchair, walker, or difficulty moving" },
  { id: "visual", label: "Visual", hint: "Blind or low vision" },
  { id: "hearing", label: "Hearing", hint: "Deaf or hard of hearing" },
  { id: "cognitive", label: "Cognitive", hint: "Clear plain-language instructions" },
];

// These values match backend SupportNeed exactly. In particular, pregnancy and
// diabetes require a responder with medical_support in the matching engine.
const SUPPORT_OPTIONS = [
  { id: "menstrual_support", label: "Period support", hint: "Period supplies", icon: Droplets },
  { id: "pregnant", label: "Pregnant", hint: "Pregnancy care", icon: HeartPulse },
  { id: "child_present", label: "Child with me", hint: "Child-safe help", icon: Baby },
  { id: "diabetes", label: "Diabetes", hint: "Diabetes support", icon: HeartPulse },
];

export default function HelpPage() {
  const { session } = useAuth();
  const routeLocation = useLocation();
  const [needs, setNeeds] = useState(["other"]);
  const [hazard, setHazard] = useState("flood");
  const [accessibilityNeeds, setAccessibilityNeeds] = useState(
    () => session?.accessibility_needs || []
  );
  const [supportNeeds, setSupportNeeds] = useState([]);
  const [guestZoneId, setGuestZoneId] = useState(
    () =>
      String(
        routeLocation.state?.zone_id ||
          session?.zone_id ||
          session?.countryCode ||
          ""
      )
        .trim()
        .toUpperCase()
  );
  const [location, setLocation] = useState(() => {
    if (routeLocation.state?.country) return routeLocation.state.country;
    if (!session) return "";
    return [session.zone, session.country].filter(Boolean).join(", ");
  });
  const [phone, setPhone] = useState(() => {
    const raw = session?.phone || "";
    return raw.includes("*") ? "" : raw;
  });
  const [details, setDetails] = useState("");
  const [people, setPeople] = useState("1");
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepHazard, setPrepHazard] = useState("flood");

  const prepProgress = getChecklistProgress(prepHazard);

  function captureGps() {
    if (!navigator.geolocation) {
      setError("Geolocation is not available in this browser.");
      return;
    }
    setGeoBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGeoBusy(false);
      },
      () => {
        setError("Could not read GPS. Allow location access or enter coordinates.");
        setGeoBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const isGuest = !session?.access_token;
    const zone_id = String(
      guestZoneId || session?.zone_id || session?.countryCode || ""
    ).trim().toUpperCase();
    if (!zone_id || !ZONES.some((zone) => zone.code === zone_id)) {
      setError("Select your country / zone before requesting help.");
      return;
    }
    const peopleCount = Number(people);
    if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 50) {
      setError("Enter a number of people between 1 and 50.");
      return;
    }
    if ((latitude == null) !== (longitude == null)) {
      setError("Enter both GPS coordinates, or leave both empty.");
      return;
    }
    const labels = selectedNeedLabels(needs);
    const needsSummary = labels.join(", ");
    const request_type = primaryRequestType(needs);
    const phoneRaw = phone.trim();
    const requester_phone = toE164(phoneRaw);
    if (!requester_phone) {
      setError("Enter a valid phone number with country code (e.g. +201012345678).");
      return;
    }
    setBusy(true);
    const detailText = details.trim();
    const locationText = location.trim();
    const supportSummary = supportNeeds
      .map((id) => SUPPORT_OPTIONS.find((item) => item.id === id)?.label)
      .filter(Boolean)
      .join(", ");
    const mainDescription = detailText
      ? `${needsSummary}. ${detailText}`
      : `${needsSummary}. People: ${peopleCount}.`;
    const description = supportSummary
      ? `${mainDescription} Additional support: ${supportSummary}.`
      : mainDescription;
    try {
      const common = {
        zone_id,
        location: locationText,
        hazard,
        request_type,
        people_count: peopleCount,
        accessibility_needs: accessibilityNeeds,
        support_needs: supportNeeds,
        ...(latitude != null && longitude != null ? { latitude, longitude } : {}),
      };

      if (isGuest) {
        const result = await createDistressRequest({
          ...common,
          phone: requester_phone,
          details: description,
        });
        setSaved({
          request_id: result.request_id,
          status: result.request?.status || (result.matched ? "assigned" : "pending"),
          assigned_volunteer_id: result.assigned_volunteer_id,
          zone_id: result.request?.zone_id || zone_id,
          location: result.request?.location || locationText,
          description,
          latitude,
          longitude,
          accessibility_needs: result.request?.accessibility_needs || accessibilityNeeds,
          support_needs: result.request?.support_needs || supportNeeds,
        });
      } else {
        const record = await createAssistanceRequest({
          ...common,
          priority: "high",
          requester_phone,
          description,
        });
        setSaved(record);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err?.message || "Could not create help request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-5 sm:px-8 py-10 pb-16">
      <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
        Request help
      </h1>
      <p className="mt-3 text-sm text-slate">
        {session?.access_token
          ? `Signed in as ${session.name || "a MONJED user"}. Send a request to find an available responder.`
          : "No account needed. Provide a contact number so responders can reach you immediately."}
      </p>

      {/* CAP 3-second clarity strip for high-stress arrival */}
      <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-line py-3.5 text-[13px]">
        <div>
          <dt className="text-slate">Access</dt>
          <dd className="mt-0.5 font-semibold text-bone">No account required</dd>
        </div>
        <div>
          <dt className="text-slate">Dispatch</dt>
          <dd className="mt-0.5 font-semibold text-bone">Zone-matched help</dd>
        </div>
        <div>
          <dt className="text-slate">Support</dt>
          <dd className="mt-0.5 font-semibold text-bone">Medical &amp; mobility</dd>
        </div>
      </dl>

      {/* Interactive Preparedness & Evacuation Checklist Banner */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/35 bg-amber/8 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber/15 text-amber">
            <ClipboardCheck size={18} />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-amber tabular-nums">
              Preparedness &amp; evacuation checklist · {prepProgress.ready}/{prepProgress.total} ready
            </p>
            <p className="text-[13px] text-mist">
              Keep your go-bag, routes, and accessibility kit ready for{" "}
              <strong className="text-bone capitalize">{prepHazard}</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPrepOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber px-3.5 py-2 text-xs font-semibold text-ink hover:bg-amber-bright transition-colors"
        >
          Open checklist <ArrowRight size={13} />
        </button>
      </div>

      <PreparednessDrawer
        open={prepOpen}
        onClose={() => setPrepOpen(false)}
        hazard={prepHazard}
        onHazardChange={(nextHazard) => {
          setPrepHazard(nextHazard);
          if (nextHazard === "flood" || nextHazard === "earthquake") {
            setHazard(nextHazard);
          }
        }}
      />

      {error && (
        <p className="mt-4 text-sm text-crimson border border-crimson/30 bg-crimson/10 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {saved ? (
        <div className="mt-8 rounded-xl border border-teal/30 bg-teal/10 p-6 sm:p-8">
          <div className="flex items-center gap-2 text-teal">
            <CheckCircle2 size={20} />
            <p className="text-[13px] font-semibold tabular-nums">
              Request received · {saved.request_id} · {saved.status}
            </p>
          </div>
          <p className="mt-4 text-sm text-mist">{saved.description}</p>
          <p className="mt-2 text-[13px] text-slate">{saved.location} · zone {saved.zone_id}</p>
          {saved.latitude != null && saved.longitude != null && (
            <p className="mt-1 text-xs text-slate tabular-nums">
              GPS {saved.latitude}, {saved.longitude}
            </p>
          )}
          {Array.isArray(saved.accessibility_needs) && saved.accessibility_needs.length > 0 && (
            <p className="mt-2 text-[13px] text-slate">
              Accessibility: {saved.accessibility_needs.join(", ")}
            </p>
          )}
          {Array.isArray(saved.support_needs) && saved.support_needs.length > 0 && (
            <p className="mt-2 text-[13px] text-slate">
              Additional support: {saved.support_needs.map((id) => SUPPORT_OPTIONS.find((item) => item.id === id)?.label || id).join(", ")}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-4">
            <Link to={session?.access_token ? "/map" : "/"} className="inline-flex items-center gap-1.5 text-sm text-amber hover:underline">
              {session?.access_token ? "Back to map" : "Back to home"} <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <p className="text-[13px] font-semibold text-mist mb-3">
              What do you need? (Pick one or more)
            </p>
            <div className="flex flex-wrap gap-2">
              {NEEDS.map((n) => {
                const on = needs.includes(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setNeeds((prev) => toggleItem(prev, n.id))}
                    className={`rounded-md border px-3 py-2 text-sm transition-colors duration-150 ease-monjed ${
                      on ? "border-amber/50 bg-amber/10" : "border-line hover:border-mist/30"
                    }`}
                  >
                    {n.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-mist mb-1">
              Disabilities or accessibility (optional)
            </p>
            <p className="text-[13px] text-slate mb-3">
              Helps responders prepare the right support. Saved with your request for admin and volunteers.
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {ACCESSIBILITY_OPTIONS.map((opt) => {
                const on = accessibilityNeeds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setAccessibilityNeeds((prev) =>
                        toggleItem(prev, opt.id, { allowEmpty: true })
                      )
                    }
                    className={`rounded-lg border px-3.5 py-3 text-left transition-colors duration-150 ease-monjed ${
                      on
                        ? "border-teal/50 bg-teal/10"
                        : "border-line bg-panel/40 hover:border-mist/30"
                    }`}
                  >
                    <span className="text-sm font-semibold text-bone">{opt.label}</span>
                    <span className="block text-[13px] text-slate mt-1 leading-snug">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 mb-1">
              <p className="text-[13px] font-semibold text-bone">
                Any extra support?
              </p>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs text-slate">
                Optional
              </span>
            </div>
            <p className="text-[13px] text-slate mb-3">
              Select what applies so responders come prepared.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SUPPORT_OPTIONS.map((opt) => {
                const on = supportNeeds.includes(opt.id);
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setSupportNeeds((prev) =>
                        toggleItem(prev, opt.id, { allowEmpty: true })
                      )
                    }
                    className={`flex min-h-[72px] items-center gap-3 rounded-xl border px-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                      on
                        ? "border-teal/70 bg-teal/10 text-bone"
                        : "border-line bg-panel/40 text-bone hover:border-mist/40"
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      on ? "bg-teal/20 text-teal" : "bg-night text-slate"
                    }`}>
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium leading-tight">{opt.label}</span>
                      <span className="mt-1 block text-[11px] leading-tight text-slate">{opt.hint}</span>
                    </span>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      on ? "border-teal bg-teal text-ink" : "border-line"
                    }`}>
                      {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-[13px] font-medium text-mist mb-1.5">
                Country or zone
              </span>
              <select
                value={guestZoneId}
                onChange={(event) => setGuestZoneId(event.target.value)}
                required
                className="w-full rounded-md border border-line bg-panel px-3 py-2.5 text-sm"
              >
                <option value="">Select your country</option>
                {ZONES.map((zone) => (
                  <option key={zone.code} value={zone.code}>{zone.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[13px] font-medium text-mist mb-1.5">
                Hazard type
              </span>
              <select
                value={hazard}
                onChange={(event) => setHazard(event.target.value)}
                className="w-full rounded-md border border-line bg-panel px-3 py-2.5 text-sm"
              >
                <option value="flood">Flood</option>
                <option value="earthquake">Earthquake</option>
              </select>
            </label>
          </div>

          <TextField
            label="Where are you"
            icon={MapPin}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
            minLength={2}
          />
          <div className="rounded-lg border border-line bg-panel/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-mist">
                GPS coordinates for dispatch
              </p>
              <button
                type="button"
                onClick={captureGps}
                disabled={geoBusy}
                className="rounded-md border border-line px-2.5 py-1 text-xs font-medium text-mist hover:text-bone disabled:opacity-50 transition-colors duration-150 ease-monjed"
              >
                {geoBusy ? "Reading…" : "Use my location"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-mist">
                Latitude
                <input
                  type="number"
                  step="any"
                  className="mt-1 w-full rounded-md border border-line bg-night px-2 py-1.5 text-sm text-bone tabular-nums"
                  value={latitude ?? ""}
                  onChange={(e) =>
                    setLatitude(
                      e.target.value === "" ? null : Number(e.target.value)
                    )
                  }
                  placeholder="-1.2921"
                />
              </label>
              <label className="block text-xs text-mist">
                Longitude
                <input
                  type="number"
                  step="any"
                  className="mt-1 w-full rounded-md border border-line bg-night px-2 py-1.5 text-sm text-bone tabular-nums"
                  value={longitude ?? ""}
                  onChange={(e) =>
                    setLongitude(
                      e.target.value === "" ? null : Number(e.target.value)
                    )
                  }
                  placeholder="36.8219"
                />
              </label>
            </div>
            <p className="text-xs text-slate">
              Optional but recommended. Helps operations dispatch response units to your exact location.
            </p>
          </div>
          <TextField
            label="How many people"
            type="number"
            min="1"
            max="50"
            value={people}
            onChange={(e) => setPeople(e.target.value)}
            required
          />
          <TextField
            label="Phone"
            icon={Phone}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            minLength={7}
            placeholder="+201012345678"
          />
          <label className="block">
            <span className="block text-[13px] font-medium text-mist mb-1.5">Details</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={280}
              rows={4}
              className="w-full rounded-md border border-line bg-panel px-3 py-2 text-sm"
              placeholder="What do you need?"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-amber py-2.5 text-sm font-semibold text-ink disabled:opacity-60"
          >
            {busy ? "Sending…" : "Submit help request"}
          </button>
        </form>
      )}
    </div>
  );
}
