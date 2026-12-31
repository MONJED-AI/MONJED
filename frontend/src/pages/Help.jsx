import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Anchor,
  ArrowRight,
  Baby,
  Brain,
  Car,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudLightning,
  Copy,
  Crosshair,
  Droplets,
  Ear,
  Eye,
  Flame,
  Footprints,
  Globe2,
  HeartPulse,
  LifeBuoy,
  Loader2,
  MapPin,
  Minus,
  Mountain,
  Phone,
  Plus,
  Route,
  Search,
  Send,
  ShieldAlert,
  Stethoscope,
  Thermometer,
  Users,
  Waves,
  X,
} from "lucide-react";
import {
  ApiError,
  createAssistanceRequest,
  createDistressRequest,
  toE164,
} from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { useLanguage } from "../lib/i18n.jsx";
import TextField from "../components/ui/TextField.jsx";
import PreparednessDrawer, {
  getChecklistProgress,
} from "../components/help/PreparednessDrawer.jsx";
import { ZONES } from "../data/zones.js";
import {
  COUNTRY_DIAL_CODES,
  getHelpCopy,
  HELP_ACCESSIBILITY_IDS,
  HELP_HAZARD_IDS,
  HELP_NEED_IDS,
  HELP_SUPPORT_IDS,
  MEDICAL_SUPPORT_IDS,
  NEED_PRIORITY_ORDER,
  REGION_ORDER,
  REQUEST_PRIORITY_MAP,
} from "../data/helpCopy.js";

const EASE_OUT = [0.22, 1, 0.36, 1];

const HAZARD_META = {
  flood: {
    icon: Waves,
    accentText: "text-blue-400",
    activeBorder: "border-blue-400/70",
    activeBg: "bg-blue-500/12",
    iconBg: "bg-blue-500/15 text-blue-400",
  },
  earthquake: {
    icon: Activity,
    accentText: "text-amber",
    activeBorder: "border-amber/70",
    activeBg: "bg-amber/12",
    iconBg: "bg-amber/15 text-amber",
  },
  storm: {
    icon: CloudLightning,
    accentText: "text-cyan-400",
    activeBorder: "border-cyan-400/70",
    activeBg: "bg-cyan-500/12",
    iconBg: "bg-cyan-500/15 text-cyan-400",
  },
  heat: {
    icon: Thermometer,
    accentText: "text-orange-400",
    activeBorder: "border-orange-400/70",
    activeBg: "bg-orange-500/12",
    iconBg: "bg-orange-500/15 text-orange-400",
  },
  landslide: {
    icon: Mountain,
    accentText: "text-amber",
    activeBorder: "border-amber/70",
    activeBg: "bg-amber/12",
    iconBg: "bg-amber/15 text-amber",
  },
  coastal: {
    icon: Anchor,
    accentText: "text-teal",
    activeBorder: "border-teal/70",
    activeBg: "bg-teal/12",
    iconBg: "bg-teal/15 text-teal",
  },
  fire: {
    icon: Flame,
    accentText: "text-crimson",
    activeBorder: "border-crimson/70",
    activeBg: "bg-crimson/12",
    iconBg: "bg-crimson/15 text-crimson",
  },
  other: {
    icon: AlertTriangle,
    accentText: "text-crimson",
    activeBorder: "border-crimson/65",
    activeBg: "bg-crimson/10",
    iconBg: "bg-crimson/15 text-crimson",
  },
};

const NEED_ICONS = {
  rescue_support: ShieldAlert,
  medical_support: Stethoscope,
  evacuation: Route,
  mobility_assistance: Footprints,
  transportation: Car,
  other: LifeBuoy,
};

const ACCESSIBILITY_ICONS = {
  mobility: Footprints,
  visual: Eye,
  hearing: Ear,
  cognitive: Brain,
};

const SUPPORT_ICONS = {
  pregnant: HeartPulse,
  diabetes: Stethoscope,
  child_present: Baby,
  menstrual_support: Droplets,
};

function toggleItem(current, id, { allowEmpty = false } = {}) {
  if (current.includes(id)) {
    const next = current.filter((x) => x !== id);
    return allowEmpty || next.length ? next : current;
  }
  return [...current, id];
}

function primaryRequestType(selectedIds) {
  for (const id of NEED_PRIORITY_ORDER) {
    if (selectedIds.includes(id)) return id;
  }
  return "other";
}

function sectionMotion(reducedMotion, delay = 0) {
  if (reducedMotion) return {};
  return {
    initial: { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.12 },
    transition: { duration: 0.36, delay, ease: EASE_OUT },
  };
}

export default function HelpPage() {
  const { session } = useAuth();
  const { lang, dir } = useLanguage();
  const copy = getHelpCopy(lang);
  const reducedMotion = useReducedMotion();
  const routeLocation = useLocation();

  const initialHazard = HELP_HAZARD_IDS.includes(routeLocation.state?.hazard)
    ? routeLocation.state.hazard
    : "";

  const [hazard, setHazard] = useState(initialHazard);
  const [needs, setNeeds] = useState([]);
  const [accessibilityNeeds, setAccessibilityNeeds] = useState(
    () => session?.accessibility_needs || []
  );
  const [supportNeeds, setSupportNeeds] = useState([]);
  const [guestZoneId, setGuestZoneId] = useState(() =>
    String(
      routeLocation.state?.zone_id ||
        session?.zone_id ||
        session?.countryCode ||
        ""
    )
      .trim()
      .toUpperCase()
  );
  const [countryQuery, setCountryQuery] = useState("");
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
  const [copiedId, setCopiedId] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);

  const selectedZone = useMemo(
    () => ZONES.find((z) => z.code === guestZoneId) || null,
    [guestZoneId]
  );

  const filteredZonesByRegion = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    const list = q
      ? ZONES.filter(
          (z) =>
            z.name.toLowerCase().includes(q) ||
            z.city.toLowerCase().includes(q) ||
            z.code.toLowerCase().includes(q) ||
            z.region.toLowerCase().includes(q)
        )
      : ZONES;

    return REGION_ORDER.map((region) => ({
      region,
      zones: list.filter((z) => z.region === region),
    })).filter((group) => group.zones.length > 0);
  }, [countryQuery]);

  const activeRequestType = needs.length ? primaryRequestType(needs) : "";
  const computedPriority = activeRequestType
    ? REQUEST_PRIORITY_MAP[activeRequestType] || "high"
    : null;
  const needsMedicalResponder = supportNeeds.some((id) =>
    MEDICAL_SUPPORT_IDS.has(id)
  );
  const dialCode = selectedZone ? COUNTRY_DIAL_CODES[selectedZone.code] || "" : "";
  const validPhone = Boolean(toE164(phone));
  const numericPeople = Number(people);
  const validPeople =
    Number.isInteger(numericPeople) && numericPeople >= 1 && numericPeople <= 50;
  const hasGps = latitude != null && longitude != null;
  const drawerHazard = hazard || "flood";
  const prepProgress = getChecklistProgress(drawerHazard);

  const completedCoreFields = [
    Boolean(hazard),
    needs.length > 0,
    Boolean(selectedZone),
    location.trim().length >= 2,
    validPhone,
  ].filter(Boolean).length;
  const readinessPct = Math.round((completedCoreFields / 5) * 100);

  function handleSelectHazard(nextHazard) {
    setHazard((prev) => (prev === nextHazard ? "" : nextHazard));
  }

  function handleSelectZone(code) {
    setGuestZoneId(code);
    const match = ZONES.find((z) => z.code === code);
    if (match && !location.trim()) {
      setLocation(`${match.city}, ${match.name}`);
    }
  }

  function stepPeople(delta) {
    const current = Number.isFinite(numericPeople) ? numericPeople : 1;
    const next = Math.min(50, Math.max(1, current + delta));
    setPeople(String(next));
  }

  function appendQuickTag(tag) {
    setDetails((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      const joined = trimmed ? `${trimmed}. ${tag}` : tag;
      return joined.slice(0, 280);
    });
  }

  function insertDialCode() {
    if (!dialCode) return;
    setPhone((prev) => {
      const clean = prev.trim();
      if (!clean) return dialCode;
      if (clean.startsWith("+")) return clean;
      return `${dialCode}${clean.replace(/^0+/, "")}`;
    });
  }

  function applyHubCoordinates() {
    if (!selectedZone) return;
    setLatitude(Number(selectedZone.lat.toFixed(6)));
    setLongitude(Number(selectedZone.lng.toFixed(6)));
    setError("");
  }

  function captureGps() {
    if (!navigator.geolocation) {
      setError(copy.errors.geoUnavailable);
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
        setError(copy.errors.geoDenied);
        setGeoBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function copyRequestId() {
    if (!saved?.request_id || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(saved.request_id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      /* Ignore clipboard denial */
    }
  }

  function resetFormForNewRequest() {
    setSaved(null);
    setError("");
    setDetails("");
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (!hazard || !HELP_HAZARD_IDS.includes(hazard)) {
      setError(copy.errors.hazardRequired);
      return;
    }
    if (!needs.length) {
      setError(copy.errors.needRequired);
      return;
    }
    const isGuest = !session?.access_token;
    const zone_id = String(
      guestZoneId || session?.zone_id || session?.countryCode || ""
    )
      .trim()
      .toUpperCase();
    if (!zone_id || !ZONES.some((zone) => zone.code === zone_id)) {
      setError(copy.errors.zoneRequired);
      return;
    }
    const peopleCount = Number(people);
    if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 50) {
      setError(copy.errors.peopleRange);
      return;
    }
    if ((latitude == null) !== (longitude == null)) {
      setError(copy.errors.gpsPair);
      return;
    }
    const requester_phone = toE164(phone.trim());
    if (!requester_phone) {
      setError(copy.errors.phoneInvalid);
      return;
    }

    const request_type = primaryRequestType(needs);
    const priority = REQUEST_PRIORITY_MAP[request_type] || "high";
    const labels = needs
      .map((id) => copy.needs[id]?.label || id)
      .filter(Boolean);
    const needsSummary = labels.join(", ");
    const detailText = details.trim();
    const locationText = location.trim();
    const supportSummary = supportNeeds
      .map((id) => copy.support[id]?.label || id)
      .filter(Boolean)
      .join(", ");
    const mainDescription = detailText
      ? `${needsSummary}. ${detailText}`
      : `${needsSummary}. People: ${peopleCount}.`;
    const description = supportSummary
      ? `${mainDescription} Support: ${supportSummary}.`.slice(0, 500)
      : mainDescription.slice(0, 500);

    setBusy(true);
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
          status:
            result.request?.status || (result.matched ? "assigned" : "pending"),
          assigned_volunteer_id: result.assigned_volunteer_id,
          zone_id: result.request?.zone_id || zone_id,
          location: result.request?.location || locationText,
          hazard: result.request?.hazard || hazard,
          request_type: result.request?.request_type || request_type,
          priority: result.request?.priority || priority,
          people_count: result.request?.people_count || peopleCount,
          description,
          latitude,
          longitude,
          accessibility_needs:
            result.request?.accessibility_needs || accessibilityNeeds,
          support_needs: result.request?.support_needs || supportNeeds,
        });
      } else {
        const record = await createAssistanceRequest({
          ...common,
          priority,
          requester_phone,
          description,
        });
        setSaved(record);
      }
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err?.message || copy.errors.submitFailed
      );
    } finally {
      setBusy(false);
    }
  }

  const priorityBadgeStyle =
    computedPriority === "critical"
      ? "border-crimson/45 bg-crimson/12 text-crimson"
      : computedPriority === "high"
        ? "border-amber/45 bg-amber/12 text-amber"
        : "border-teal/45 bg-teal/12 text-teal";

  const activeHazardLabel = hazard ? copy.hazards[hazard]?.label || hazard : "";

  return (
    <div dir={dir} className="mx-auto max-w-3xl px-5 sm:px-8 py-8 sm:py-10 pb-20">
      {/* Animated Emergency Header */}
      <motion.header
        initial={reducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_OUT }}
      >
        <div className="flex items-center gap-3">
          <span className="relative flex h-3.5 w-3.5 shrink-0" aria-hidden="true">
            {!reducedMotion && (
              <motion.span
                className="absolute inset-0 rounded-full bg-crimson"
                animate={{ scale: [1, 2.3], opacity: [0.65, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
              />
            )}
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-crimson" />
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-bone">
            {copy.pageTitle}
          </h1>
        </div>

        <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate max-w-2xl">
          {session?.access_token
            ? copy.signedInLead(session.name || "MONJED user")
            : copy.guestLead}
        </p>

        {/* CAP 3-second clarity strip */}
        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-y border-line py-3.5 text-[13px]">
          {copy.clarity.map((item, idx) => (
            <motion.div
              key={item.label}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.3,
                delay: 0.06 * idx,
                ease: EASE_OUT,
              }}
              className="rounded-lg bg-panel/45 px-3 py-2 border border-line/60"
            >
              <dt className="text-slate text-xs">{item.label}</dt>
              <dd className="mt-0.5 font-semibold text-bone">{item.value}</dd>
            </motion.div>
          ))}
        </dl>
      </motion.header>

      {/* Live Dispatch Readiness Progress Bar (only while filling form) */}
      {!saved && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.08, ease: EASE_OUT }}
          className="mt-5 rounded-xl border border-line bg-panel/60 p-3.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-bone">
              {copy.readinessTitle}
            </span>
            <span
              className={`font-semibold tabular-nums ${
                readinessPct === 100 ? "text-teal" : "text-amber"
              }`}
            >
              {readinessPct === 100
                ? copy.readinessReady
                : copy.readinessRemaining(completedCoreFields, 5)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-night/80">
            <motion.div
              className={`h-full rounded-full ${
                readinessPct === 100 ? "bg-teal" : "bg-amber"
              }`}
              initial={{ width: 0 }}
              animate={{ width: `${readinessPct}%` }}
              transition={{ duration: reducedMotion ? 0 : 0.35, ease: EASE_OUT }}
            />
          </div>
        </motion.div>
      )}

      {/* Synced Preparedness & Evacuation Checklist Banner */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.12, ease: EASE_OUT }}
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/35 bg-amber/8 px-4 py-3.5"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber/15 text-amber">
            <ClipboardCheck size={19} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-amber tabular-nums">
              {copy.prepTitle(prepProgress.ready, prepProgress.total)}
            </p>
            <AnimatePresence mode="wait">
              <motion.p
                key={hazard || "none"}
                initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="text-[13px] text-mist"
              >
                {activeHazardLabel
                  ? copy.prepDesc(activeHazardLabel)
                  : copy.prepDescGeneric}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
        <motion.button
          type="button"
          whileTap={reducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => setPrepOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber px-3.5 py-2 text-xs font-semibold text-ink hover:bg-amber-bright transition-colors duration-150 ease-monjed"
        >
          {copy.prepOpen} <ArrowRight size={13} aria-hidden="true" />
        </motion.button>
      </motion.div>

      <PreparednessDrawer
        open={prepOpen}
        onClose={() => setPrepOpen(false)}
        hazard={drawerHazard}
        onHazardChange={(nextHazard) => {
          if (HELP_HAZARD_IDS.includes(nextHazard)) {
            setHazard(nextHazard);
          }
        }}
      />

      {/* Animated Validation / Server Error Banner */}
      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={reducedMotion ? false : { opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-crimson/40 bg-crimson/12 px-4 py-3 text-sm text-crimson"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-crimson/15 transition-colors duration-150"
            >
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content: Animated Receipt OR Full Multi-Step Form */}
      <AnimatePresence mode="wait">
        {saved ? (
          <motion.section
            key="receipt"
            initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="mt-7 rounded-2xl border border-teal/40 bg-teal/10 p-6 sm:p-8 shadow-lg"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <motion.div
                  initial={reducedMotion ? false : { scale: 0.4, rotate: -18 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 360, damping: 22 }}
                  className="grid h-12 w-12 place-items-center rounded-xl bg-teal/20 text-teal"
                >
                  <CheckCircle2 size={26} aria-hidden="true" />
                </motion.div>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-bone">
                    {copy.receiptTitle}
                  </h2>
                  <p className="mt-0.5 text-sm font-medium text-teal">
                    {saved.status === "assigned"
                      ? copy.receiptAssigned
                      : copy.receiptQueued}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-teal/35 bg-panel/75 px-3 py-1.5">
                <span className="text-xs text-slate">{copy.receiptIdLabel}:</span>
                <span className="text-xs font-semibold text-bone tabular-nums">
                  {String(saved.request_id || "").slice(0, 14)}
                </span>
                <button
                  type="button"
                  onClick={copyRequestId}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold text-teal hover:bg-teal/15 transition-colors duration-150"
                >
                  {copiedId ? <Check size={12} /> : <Copy size={12} />}
                  {copiedId ? copy.copiedId : copy.copyId}
                </button>
              </div>
            </div>

            <div className="mt-6 grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-line bg-panel/70 p-3.5">
                <p className="text-xs text-slate">{copy.drawer.hazardLabel}</p>
                <p className="mt-1 text-sm font-semibold text-bone">
                  {copy.hazards[saved.hazard]?.label || saved.hazard || activeHazardLabel}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-panel/70 p-3.5">
                <p className="text-xs text-slate">{copy.priorityBadge}</p>
                <p className="mt-1 text-sm font-semibold text-bone capitalize">
                  {copy.priorities[saved.priority] || saved.priority || computedPriority}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-panel/70 p-3.5">
                <p className="text-xs text-slate">{copy.countryLabel}</p>
                <p className="mt-1 text-sm font-semibold text-bone">
                  {ZONES.find((z) => z.code === saved.zone_id)?.name || saved.zone_id}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-panel/65 p-4 space-y-2 text-sm">
              <p className="text-bone font-medium">{saved.description}</p>
              <p className="text-[13px] text-mist">
                {saved.location} · {saved.zone_id}
              </p>
              {saved.latitude != null && saved.longitude != null && (
                <p className="text-xs text-slate tabular-nums">
                  GPS {saved.latitude}, {saved.longitude}
                </p>
              )}
              {Array.isArray(saved.accessibility_needs) &&
                saved.accessibility_needs.length > 0 && (
                  <p className="text-[13px] text-mist">
                    {copy.accessibilityLabel}:{" "}
                    {saved.accessibility_needs
                      .map((id) => copy.accessibility[id]?.label || id)
                      .join(", ")}
                  </p>
                )}
              {Array.isArray(saved.support_needs) &&
                saved.support_needs.length > 0 && (
                  <p className="text-[13px] text-mist">
                    {copy.supportLabel}:{" "}
                    {saved.support_needs
                      .map((id) => copy.support[id]?.label || id)
                      .join(", ")}
                  </p>
                )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber px-4 py-2.5 text-sm font-semibold text-ink hover:bg-amber-bright transition-colors duration-150 ease-monjed"
              >
                {copy.backMap} <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={resetFormForNewRequest}
                className="rounded-lg border border-line bg-panel px-4 py-2.5 text-sm font-medium text-mist hover:text-bone hover:border-mist/40 transition-colors duration-150 ease-monjed"
              >
                {copy.newRequest}
              </button>
              <Link
                to="/"
                className="text-sm font-medium text-mist hover:text-bone px-2 py-2 transition-colors duration-150"
              >
                {copy.backHome}
              </Link>
            </div>
          </motion.section>
        ) : (
          <motion.form
            key="form"
            onSubmit={onSubmit}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-7 space-y-6"
          >
            {/* STEP 1: All 8 Hazards Interactive Card Grid */}
            <motion.section
              {...sectionMotion(reducedMotion, 0.02)}
              className="rounded-2xl border border-line bg-panel/50 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-bone">
                  {copy.stepHazardTitle}
                </h2>
                <span className="rounded-full border border-line bg-night/70 px-2.5 py-0.5 text-xs font-medium text-mist tabular-nums">
                  {HELP_HAZARD_IDS.length}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-slate">{copy.stepHazardHint}</p>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {HELP_HAZARD_IDS.map((hid, idx) => {
                  const active = hazard === hid;
                  const meta = HAZARD_META[hid];
                  const Icon = meta.icon;
                  const text = copy.hazards[hid];
                  return (
                    <motion.button
                      key={hid}
                      type="button"
                      aria-pressed={active}
                      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.25,
                        delay: idx * 0.03,
                        ease: EASE_OUT,
                      }}
                      whileHover={reducedMotion ? undefined : { y: -2 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                      onClick={() => handleSelectHazard(hid)}
                      className={`relative flex flex-col items-start rounded-xl border p-3.5 text-start transition-colors duration-150 ease-monjed focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                        active
                          ? `${meta.activeBorder} ${meta.activeBg}`
                          : "border-line bg-raised/70 hover:border-mist/35"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="help-hazard-active-ring"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className={`pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ${meta.activeBorder}`}
                          aria-hidden="true"
                        />
                      )}
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={`grid h-9 w-9 place-items-center rounded-lg transition-colors duration-150 ${
                            active ? meta.iconBg : "bg-night/80 text-slate"
                          }`}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border transition-colors duration-150 ${
                            active
                              ? "border-amber bg-amber text-ink"
                              : "border-line/80"
                          }`}
                        >
                          {active && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      </div>
                      <span className="mt-3 block text-sm font-semibold text-bone leading-tight">
                        {text.label}
                      </span>
                      <span className="mt-1 block text-xs text-slate leading-snug">
                        {text.hint}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.section>

            {/* STEP 2: All 6 Backend Request Types + Live Priority */}
            <motion.section
              {...sectionMotion(reducedMotion, 0.04)}
              className="rounded-2xl border border-line bg-panel/50 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-bone">
                    {copy.stepNeedsTitle}
                  </h2>
                  <p className="mt-1 text-[13px] text-slate">{copy.stepNeedsHint}</p>
                </div>
                <AnimatePresence mode="wait">
                  {computedPriority && (
                    <motion.span
                      key={computedPriority}
                      initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.16 }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${priorityBadgeStyle}`}
                    >
                      {copy.priorityBadge}: {copy.priorities[computedPriority]}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {HELP_NEED_IDS.map((nid) => {
                  const active = needs.includes(nid);
                  const Icon = NEED_ICONS[nid];
                  const text = copy.needs[nid];
                  const isCritical =
                    nid === "rescue_support" || nid === "medical_support";
                  return (
                    <motion.button
                      key={nid}
                      type="button"
                      aria-pressed={active}
                      whileHover={reducedMotion ? undefined : { y: -1.5 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                      onClick={() =>
                        setNeeds((prev) =>
                          toggleItem(prev, nid, { allowEmpty: true })
                        )
                      }
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-start transition-colors duration-150 ease-monjed focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                        active
                          ? isCritical
                            ? "border-crimson/65 bg-crimson/12"
                            : "border-amber/65 bg-amber/12"
                          : "border-line bg-raised/70 hover:border-mist/35"
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                          active
                            ? isCritical
                              ? "bg-crimson/20 text-crimson"
                              : "bg-amber/20 text-amber"
                            : "bg-night/80 text-slate"
                        }`}
                      >
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-bone leading-tight">
                          {text.label}
                        </span>
                        <span className="mt-1 block text-xs text-slate leading-snug">
                          {text.hint}
                        </span>
                      </span>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? isCritical
                              ? "border-crimson bg-crimson text-white"
                              : "border-amber bg-amber text-ink"
                            : "border-line"
                        }`}
                      >
                        {active && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence>
                {activeRequestType === "rescue_support" && (
                  <motion.p
                    initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="mt-3 overflow-hidden text-xs font-medium text-crimson flex items-center gap-1.5"
                  >
                    <ShieldAlert size={14} aria-hidden="true" />
                    {copy.trainedNote}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.section>

            {/* STEP 3: Country (54 Nations), Location, Live GPS, and People Count */}
            <motion.section
              {...sectionMotion(reducedMotion, 0.06)}
              className="rounded-2xl border border-line bg-panel/50 p-5 sm:p-6 space-y-5"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-bone">
                  {copy.stepLocationTitle}
                </h2>
                <p className="mt-1 text-[13px] text-slate">{copy.stepLocationHint}</p>
              </div>

              {/* Searchable 54-country selector */}
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <span className="block text-[13px] font-medium text-mist mb-1.5">
                    {copy.countryLabel}
                  </span>
                  <div className="relative mb-2">
                    <Search
                      size={14}
                      className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={countryQuery}
                      onChange={(e) => setCountryQuery(e.target.value)}
                      placeholder={copy.countrySearchPlaceholder}
                      aria-label={copy.countrySearchPlaceholder}
                      className="w-full rounded-lg border border-line bg-night/70 py-2 ps-8 pe-3 text-xs text-bone placeholder:text-muted focus:border-amber focus:outline-none transition-colors duration-150"
                    />
                  </div>
                  <div className="relative">
                    <Globe2
                      size={15}
                      className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate"
                      aria-hidden="true"
                    />
                    <select
                      value={guestZoneId}
                      onChange={(event) => handleSelectZone(event.target.value)}
                      required
                      className="w-full rounded-lg border border-line bg-panel py-2.5 ps-9 pe-3 text-sm text-bone focus:border-amber focus:outline-none transition-colors duration-150"
                    >
                      <option value="">{copy.countryPlaceholder}</option>
                      {filteredZonesByRegion.map((group) => (
                        <optgroup key={group.region} label={group.region}>
                          {group.zones.map((zone) => (
                            <option key={zone.code} value={zone.code}>
                              {zone.name} ({zone.city})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>

                {/* People count interactive stepper */}
                <div>
                  <span className="block text-[13px] font-medium text-mist mb-1.5">
                    {copy.peopleTitle}
                  </span>
                  <div className="rounded-xl border border-line bg-raised/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                        onClick={() => stepPeople(-1)}
                        disabled={numericPeople <= 1}
                        aria-label="Decrease people"
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-panel text-bone hover:border-amber disabled:opacity-40 transition-colors duration-150"
                      >
                        <Minus size={15} />
                      </motion.button>
                      <div className="flex items-center gap-2">
                        <Users size={16} className="text-amber" aria-hidden="true" />
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={people}
                            initial={reducedMotion ? false : { scale: 0.82, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={reducedMotion ? { opacity: 0 } : { scale: 1.15, opacity: 0 }}
                            transition={{ duration: 0.14 }}
                            className="font-display text-xl font-bold text-bone tabular-nums"
                          >
                            {validPeople ? numericPeople : 1}
                          </motion.span>
                        </AnimatePresence>
                        <span className="text-xs text-slate">
                          {copy.peopleUnit(validPeople ? numericPeople : 1)}
                        </span>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                        onClick={() => stepPeople(1)}
                        disabled={numericPeople >= 50}
                        aria-label="Increase people"
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-panel text-bone hover:border-amber disabled:opacity-40 transition-colors duration-150"
                      >
                        <Plus size={15} />
                      </motion.button>
                    </div>
                    <div className="mt-2.5 flex items-center gap-1.5">
                      {[1, 2, 4, 6, 10].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPeople(String(preset))}
                          className={`flex-1 rounded-md py-1 text-xs font-medium tabular-nums transition-colors duration-150 ${
                            Number(people) === preset
                              ? "bg-amber/20 text-amber border border-amber/50"
                              : "bg-night/60 text-slate border border-transparent hover:text-bone"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={people}
                        onChange={(e) => setPeople(e.target.value)}
                        aria-label={copy.peopleTitle}
                        className="w-14 rounded-md border border-line bg-night px-2 py-1 text-center text-xs text-bone tabular-nums focus:border-amber focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Location Landmark Field */}
              <TextField
                label={copy.locationLabel}
                icon={MapPin}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
                minLength={2}
                placeholder={copy.locationPlaceholder}
              />

              {/* GPS Coordinate Capture Box */}
              <div className="rounded-xl border border-line bg-raised/65 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-[13px] font-semibold text-bone">
                      {copy.gpsTitle}
                    </p>
                    <AnimatePresence>
                      {hasGps && (
                        <motion.span
                          initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.85 }}
                          className="inline-flex items-center gap-1 rounded-full border border-teal/45 bg-teal/15 px-2 py-0.5 text-[11px] font-semibold text-teal"
                        >
                          <Check size={11} strokeWidth={3} />
                          {copy.gpsLocked}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedZone && (
                      <button
                        type="button"
                        onClick={applyHubCoordinates}
                        className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-mist hover:border-mist/40 hover:text-bone transition-colors duration-150"
                      >
                        {copy.gpsUseHub(selectedZone.city)}
                      </button>
                    )}
                    {hasGps && (
                      <button
                        type="button"
                        onClick={() => {
                          setLatitude(null);
                          setLongitude(null);
                        }}
                        className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-slate hover:text-bone transition-colors duration-150"
                      >
                        {copy.gpsClear}
                      </button>
                    )}
                    <motion.button
                      type="button"
                      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                      onClick={captureGps}
                      disabled={geoBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber/45 bg-amber/12 px-3 py-1.5 text-xs font-semibold text-amber hover:bg-amber/20 disabled:opacity-60 transition-colors duration-150"
                    >
                      {geoBusy ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Crosshair size={13} aria-hidden="true" />
                      )}
                      {geoBusy ? copy.gpsBusy : copy.gpsBtn}
                    </motion.button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block text-xs text-mist">
                    {copy.gpsLat}
                    <input
                      type="number"
                      step="any"
                      className="mt-1 w-full rounded-lg border border-line bg-night px-2.5 py-2 text-sm text-bone tabular-nums focus:border-amber focus:outline-none"
                      value={latitude ?? ""}
                      onChange={(e) =>
                        setLatitude(
                          e.target.value === "" ? null : Number(e.target.value)
                        )
                      }
                      placeholder={selectedZone ? String(selectedZone.lat) : "30.0444"}
                    />
                  </label>
                  <label className="block text-xs text-mist">
                    {copy.gpsLng}
                    <input
                      type="number"
                      step="any"
                      className="mt-1 w-full rounded-lg border border-line bg-night px-2.5 py-2 text-sm text-bone tabular-nums focus:border-amber focus:outline-none"
                      value={longitude ?? ""}
                      onChange={(e) =>
                        setLongitude(
                          e.target.value === "" ? null : Number(e.target.value)
                        )
                      }
                      placeholder={selectedZone ? String(selectedZone.lng) : "31.2357"}
                    />
                  </label>
                </div>
                <p className="text-xs text-slate">{copy.gpsHint}</p>
              </div>
            </motion.section>

            {/* STEP 4: Accessibility & Special Medical/Family Support */}
            <motion.section
              {...sectionMotion(reducedMotion, 0.08)}
              className="rounded-2xl border border-line bg-panel/50 p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-bone">
                  {copy.stepCareTitle}
                </h2>
                <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-slate">
                  {copy.optionalBadge}
                </span>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-mist">
                  {copy.accessibilityLabel}
                </p>
                <p className="mt-0.5 text-xs text-slate mb-3">
                  {copy.accessibilityHint}
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {HELP_ACCESSIBILITY_IDS.map((aid) => {
                    const on = accessibilityNeeds.includes(aid);
                    const Icon = ACCESSIBILITY_ICONS[aid];
                    const text = copy.accessibility[aid];
                    return (
                      <motion.button
                        key={aid}
                        type="button"
                        aria-pressed={on}
                        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                        onClick={() =>
                          setAccessibilityNeeds((prev) =>
                            toggleItem(prev, aid, { allowEmpty: true })
                          )
                        }
                        className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-start transition-colors duration-150 ease-monjed focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                          on
                            ? "border-teal/65 bg-teal/12"
                            : "border-line bg-raised/70 hover:border-mist/35"
                        }`}
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                            on ? "bg-teal/20 text-teal" : "bg-night/80 text-slate"
                          }`}
                        >
                          <Icon size={17} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-bone">
                            {text.label}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate leading-snug">
                            {text.hint}
                          </span>
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            on ? "border-teal bg-teal text-ink" : "border-line"
                          }`}
                        >
                          {on && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-line/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-mist">
                      {copy.supportLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-slate">
                      {copy.supportHint}
                    </p>
                  </div>
                  <AnimatePresence>
                    {needsMedicalResponder && (
                      <motion.span
                        initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-teal/50 bg-teal/12 px-2.5 py-1 text-xs font-semibold text-teal"
                      >
                        <Stethoscope size={13} aria-hidden="true" />
                        {copy.medicalMatchBadge}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
                  {HELP_SUPPORT_IDS.map((sid) => {
                    const on = supportNeeds.includes(sid);
                    const Icon = SUPPORT_ICONS[sid];
                    const text = copy.support[sid];
                    return (
                      <motion.button
                        key={sid}
                        type="button"
                        aria-pressed={on}
                        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                        onClick={() =>
                          setSupportNeeds((prev) =>
                            toggleItem(prev, sid, { allowEmpty: true })
                          )
                        }
                        className={`flex min-h-[70px] items-center gap-3 rounded-xl border px-3.5 text-start transition-colors duration-150 ease-monjed focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                          on
                            ? "border-teal/70 bg-teal/12 text-bone"
                            : "border-line bg-raised/70 text-bone hover:border-mist/40"
                        }`}
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                            on ? "bg-teal/20 text-teal" : "bg-night/80 text-slate"
                          }`}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-tight">
                            {text.label}
                          </span>
                          <span className="mt-0.5 block text-xs leading-tight text-slate">
                            {text.hint}
                          </span>
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            on ? "border-teal bg-teal text-ink" : "border-line"
                          }`}
                        >
                          {on && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </motion.section>

            {/* STEP 5: Contact Phone, Quick Situation Tags & Dispatch Summary */}
            <motion.section
              {...sectionMotion(reducedMotion, 0.1)}
              className="rounded-2xl border border-line bg-panel/50 p-5 sm:p-6 space-y-5"
            >
              <h2 className="font-display text-lg font-bold text-bone">
                {copy.stepContactTitle}
              </h2>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-[13px] font-medium text-mist">
                    {copy.phoneLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    {dialCode && !phone.trim().startsWith("+") && (
                      <button
                        type="button"
                        onClick={insertDialCode}
                        className="rounded-md border border-amber/40 bg-amber/10 px-2 py-0.5 text-xs font-semibold text-amber hover:bg-amber/20 transition-colors duration-150 tabular-nums"
                      >
                        {copy.useDialCode(dialCode)}
                      </button>
                    )}
                    {phone.trim().length > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          validPhone ? "text-teal" : "text-slate"
                        }`}
                      >
                        {validPhone ? (
                          <>
                            <Check size={12} strokeWidth={3} />
                            {copy.phoneValid}
                          </>
                        ) : (
                          `${copy.phoneInvalidHint} ${dialCode || "+20"}1012345678`
                        )}
                      </span>
                    )}
                  </div>
                </div>
                <span className="relative flex items-center">
                  <Phone
                    size={15}
                    className="pointer-events-none absolute start-3 text-slate"
                    aria-hidden="true"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    minLength={7}
                    placeholder={`${dialCode || "+20"}1012345678`}
                    className="w-full rounded-lg border border-line bg-panel py-2.5 ps-9 pe-3 text-sm text-bone placeholder:text-muted focus:border-amber focus:outline-none transition-colors duration-150 tabular-nums"
                  />
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[13px] font-medium text-mist">
                    {copy.detailsLabel}
                  </span>
                  <span className="text-xs text-slate tabular-nums">
                    {details.length} / 280
                  </span>
                </div>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={280}
                  rows={3}
                  className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm text-bone placeholder:text-muted focus:border-amber focus:outline-none transition-colors duration-150"
                  placeholder={copy.detailsPlaceholder}
                />
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate me-1">
                    {copy.quickTagsLabel}:
                  </span>
                  {copy.quickTags.map((tag) => (
                    <motion.button
                      key={tag}
                      type="button"
                      whileTap={reducedMotion ? undefined : { scale: 0.95 }}
                      onClick={() => appendQuickTag(tag)}
                      className="rounded-full border border-line bg-raised px-2.5 py-1 text-xs text-mist hover:border-amber/50 hover:text-bone transition-colors duration-150"
                    >
                      + {tag}
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Live Dispatch Summary Strip */}
              <div className="rounded-xl border border-line bg-night/65 p-4">
                <p className="text-xs font-semibold text-mist">
                  {copy.summaryTitle}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                  {activeHazardLabel && (
                    <span className="rounded-md border border-line bg-panel px-2.5 py-1 font-semibold text-bone">
                      {activeHazardLabel}
                    </span>
                  )}
                  {computedPriority && (
                    <span className={`rounded-md border px-2.5 py-1 font-semibold ${priorityBadgeStyle}`}>
                      {copy.priorities[computedPriority]}
                    </span>
                  )}
                  <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-mist tabular-nums">
                    {validPeople ? numericPeople : 1}{" "}
                    {copy.peopleUnit(validPeople ? numericPeople : 1)}
                  </span>
                  {selectedZone && (
                    <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-mist">
                      {selectedZone.name}
                    </span>
                  )}
                  {hasGps && (
                    <span className="rounded-md border border-teal/40 bg-teal/10 px-2.5 py-1 font-medium text-teal">
                      {copy.gpsLocked}
                    </span>
                  )}
                </div>
                {completedCoreFields < 5 && (
                  <p className="mt-2.5 text-xs text-slate">{copy.summaryEmpty}</p>
                )}
              </div>

              <motion.button
                type="submit"
                disabled={busy}
                whileHover={reducedMotion || busy ? undefined : { scale: 1.01 }}
                whileTap={reducedMotion || busy ? undefined : { scale: 0.985 }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-crimson py-3.5 text-sm font-semibold text-white shadow-lg shadow-crimson/20 hover:bg-crimson/90 disabled:opacity-60 transition-colors duration-150 ease-monjed"
              >
                {busy ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    {copy.submitBusy}
                  </>
                ) : (
                  <>
                    <Send size={16} aria-hidden="true" />
                    {copy.submitBtn}
                  </>
                )}
              </motion.button>
            </motion.section>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
