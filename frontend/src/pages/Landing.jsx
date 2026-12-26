import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Menu,
  X,
  ChevronDown,
  Waves,
  Activity,
  CloudLightning,
  ThermometerSun,
  Mountain,
  Anchor,
} from "lucide-react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import MonjedLogo from "../components/MonjedLogo.jsx";
import TelemetryTicker from "../components/landing/TelemetryTicker.jsx";
import DisasterLifecycleStepper from "../components/landing/DisasterLifecycleStepper.jsx";
import AlertSimulator from "../components/landing/AlertSimulator.jsx";
import { useAuth } from "../lib/auth.jsx";

const HolographicGlobe3D = lazy(() =>
  import("../components/landing/HolographicGlobe3D.jsx")
);

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fn = (e) => setReduced(e.matches);
    mq.addEventListener?.("change", fn);
    return () => mq.removeEventListener?.("change", fn);
  }, []);
  return reduced;
}

function GlobeFallback() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
      <div className="border-b border-line px-4 py-2.5 text-xs font-medium text-slate">
        Regional Monitoring · Live Globe
      </div>
      <div className="flex h-[370px] sm:h-[430px] items-center justify-center bg-[#112347] text-xs font-medium text-slate-200">
        Loading regional view…
      </div>
      <div className="h-[58px] border-t border-line bg-panel" />
    </div>
  );
}

const HAZARDS_TRACKED = [
  {
    icon: Waves,
    tone: "bg-amber",
    name: "River & Flash Floods",
    scope: "Tracks heavy rainfall accumulation, rising waterways, and flooded road corridors on an independent risk scale.",
  },
  {
    icon: Activity,
    tone: "bg-crimson",
    name: "Earthquakes & Tremors",
    scope: "Monitors regional ground motion and nearby seismic activity separately from weather so instructions stay clear.",
  },
  {
    icon: CloudLightning,
    tone: "bg-warn",
    name: "Severe Storms & High Winds",
    scope: "Watches sudden squalls, heavy wind gusts, and storm bands moving across inland valleys and coastal cities.",
  },
  {
    icon: ThermometerSun,
    tone: "bg-warn",
    name: "Extreme Heat Advisories",
    scope: "Highlights dangerous midday temperatures with practical hydration and cooling guidance for vulnerable residents.",
  },
  {
    icon: Mountain,
    tone: "bg-teal",
    name: "Landslides & Slope Instability",
    scope: "Flags prolonged rainfall saturation over steep hillsides and mountain transport routes.",
  },
  {
    icon: Anchor,
    tone: "bg-amber",
    name: "Coastal Risks & Storm Surge",
    scope: "Provides early advisories for low-lying ports, shorelines, and coastal neighborhoods facing severe weather.",
  },
];

const FAQ = [
  {
    q: "Which natural hazards does MONJED monitor?",
    a: "MONJED tracks floods, earthquakes, severe storms, extreme heat, landslides, and coastal risks. Each hazard is assessed and communicated clearly so residents and local authorities know what is happening and what action to take.",
  },
  {
    q: "How do warnings continue working if mobile networks or power go down?",
    a: "Local monitoring stations run on solar power and stay connected through long-range radio links that do not depend on local electricity or mobile towers. Alerts are also formatted as lightweight text messages so they reach basic phones as well as smartphones.",
  },
  {
    q: "Why are flood, earthquake, and weather warnings never combined into one score?",
    a: "A town can face serious river flooding during calm seismic conditions, or experience an earthquake during dry weather. Keeping each hazard separate prevents confusion and gives families, schools, and responders clear guidance.",
  },
  {
    q: "Do I need an account to check conditions or request emergency help?",
    a: "No. Anyone can request emergency assistance or review preparedness guidance without signing in. Creating a free account lets you save your neighborhood and receive timely alerts in your preferred language.",
  },
];

const NAV = [
  { to: "#hazards", label: "Hazards", hash: true },
  { to: "#alert-simulator", label: "Alert Preview", hash: true },
  { to: "#preparedness", label: "Preparedness", hash: true },
  { to: "#coverage", label: "Coverage", hash: true },
  { to: "/volunteer", label: "Volunteers", hash: false },
];

export default function Landing() {
  const { isSignedIn } = useAuth();
  const mapTo = isSignedIn ? "/map" : "/login";
  const mapState = isSignedIn ? undefined : { from: "/map" };
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(0);

  return (
    <div id="top" className="min-h-screen bg-night text-bone overflow-x-clip">
      <a
        href="#hazards"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-20 focus:z-50 focus:rounded-lg focus:bg-amber focus:text-white focus:px-3 focus:py-2 text-sm"
      >
        Skip to main content
      </a>

      {/* CLEAN INSTITUTIONAL NAVIGATION */}
      <header className="sticky top-0 z-40 border-b border-line bg-panel/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <a href="#top" className="shrink-0 text-bone">
              <MonjedLogo size="sm" tone="inherit" />
            </a>

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-7 text-sm font-medium text-mist"
            >
              {NAV.map((l) =>
                l.hash ? (
                  <a
                    key={l.to}
                    href={l.to}
                    className="hover:text-amber transition-colors"
                  >
                    {l.label}
                  </a>
                ) : (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="hover:text-amber transition-colors"
                  >
                    {l.label}
                  </Link>
                )
              )}
            </nav>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <Link
                to="/help"
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-line bg-panel px-3.5 py-2 text-xs font-semibold text-bone hover:border-amber transition-colors"
              >
                <span className="h-2 w-2 rounded-full bg-crimson" />
                Request Help
              </Link>
              <Link
                to={mapTo}
                state={mapState}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-amber px-4 py-2 text-xs font-semibold text-white hover:bg-amber-bright transition-colors"
              >
                Live Hazard Map <ArrowRight size={14} />
              </Link>
              <button
                type="button"
                className="lg:hidden text-bone p-1.5"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-line bg-panel px-5 py-4 space-y-3">
            {NAV.map((l) =>
              l.hash ? (
                <a
                  key={l.to}
                  href={l.to}
                  className="block text-sm font-medium text-mist"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.to}
                  to={l.to}
                  className="block text-sm font-medium text-mist"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </Link>
              )
            )}
            <div className="flex gap-2.5 pt-2">
              <Link
                to="/help"
                className="flex-1 text-center rounded-lg border border-line bg-panel px-3 py-2.5 text-xs font-semibold text-bone"
                onClick={() => setMenuOpen(false)}
              >
                Request Help
              </Link>
              <Link
                to={mapTo}
                state={mapState}
                className="flex-1 text-center rounded-lg bg-amber px-3 py-2.5 text-xs font-semibold text-white"
                onClick={() => setMenuOpen(false)}
              >
                Live Hazard Map
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* HERO — CALM DAYLIGHT OVERVIEW + SUNLIT 3D EARTH */}
      <section className="border-b border-line bg-night">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-[1.02fr_1fr] gap-10 lg:gap-14 items-center">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs font-medium text-mist">
              <span className="h-2 w-2 rounded-full bg-teal" />
              Public Multi-Hazard Early Warning Service
            </div>

            <h1 className="mt-6 font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.08] tracking-[-0.025em] text-bone">
              Clear warnings before hazards strike.
            </h1>

            <p className="mt-5 text-base sm:text-lg leading-relaxed text-mist max-w-xl">
              MONJED monitors floods, earthquakes, severe storms, extreme heat,
              landslides, and coastal risks across vulnerable regions —
              delivering plain-language alerts in four languages and
              coordinating local emergency assistance when conditions turn
              dangerous.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={mapTo}
                state={mapState}
                className="inline-flex items-center gap-2 rounded-lg bg-amber px-5 py-3 text-sm font-semibold text-white hover:bg-amber-bright transition-colors"
              >
                Open Live Hazard Map <ArrowRight size={16} />
              </Link>
              <Link
                to="/help"
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel px-5 py-3 text-sm font-semibold text-bone hover:border-amber transition-colors"
              >
                <span className="h-2 w-2 rounded-full bg-crimson" />
                Request Emergency Help
              </Link>
            </div>

            {/* Quiet Factual Summary Strip */}
            <dl className="mt-10 grid grid-cols-3 border-t border-line pt-6 gap-4 sm:gap-6">
              <div>
                <dt className="text-xs font-medium text-slate">
                  Monitored regions
                </dt>
                <dd className="mt-1 font-display text-2xl font-bold text-bone tabular-nums">
                  20+
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate">
                  Natural hazards
                </dt>
                <dd className="mt-1 font-display text-2xl font-bold text-bone tabular-nums">
                  6 tracked
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate">
                  Alert languages
                </dt>
                <dd className="mt-1 font-display text-lg sm:text-xl font-bold text-bone">
                  EN · AR · FR · SW
                </dd>
              </div>
            </dl>
          </div>

          <div className="min-w-0 w-full">
            <Suspense fallback={<GlobeFallback />}>
              <HolographicGlobe3D reduced={reduced} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* LIVE REGIONAL CONDITIONS STRIP */}
      <TelemetryTicker />

      {/* MULTI-HAZARD COVERAGE DIRECTORY */}
      <section
        id="hazards"
        className="border-b border-line bg-panel scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-[0.88fr_1.12fr] gap-10 lg:gap-16 items-start">
          <div className="lg:sticky lg:top-24">
            <p className="text-xs font-semibold text-amber">
              All-Hazards Monitoring
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-bold tracking-tight leading-[1.15] text-bone">
              Six hazard tracks, always reported separately.
            </h2>
            <p className="mt-4 text-base text-mist leading-relaxed">
              Weather forecasts and seismic bulletins exist everywhere, yet
              families, schools, and local offices still lose critical time when
              warnings are vague or bundled into one confusing number. MONJED
              tracks each hazard independently and explains the conditions in
              plain language.
            </p>
            <div className="mt-7 flex flex-wrap gap-5 text-sm font-semibold">
              <Link
                to={mapTo}
                state={mapState}
                className="inline-flex items-center gap-1.5 text-amber hover:text-amber-bright transition-colors"
              >
                Explore Live Hazard Map <ArrowRight size={15} />
              </Link>
              <Link
                to="/trends"
                className="inline-flex items-center gap-1.5 text-mist hover:text-bone transition-colors"
              >
                Regional History <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-night/40">
            {HAZARDS_TRACKED.map((item) => (
              <li
                key={item.name}
                className="flex items-start gap-4 bg-panel px-5 py-4.5 sm:px-6"
              >
                <span
                  className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.tone}/12 text-bone`}
                >
                  <item.icon size={18} className="text-amber" strokeWidth={1.9} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-bone">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate leading-relaxed">
                    {item.scope}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* INTERACTIVE PUBLIC ALERT PREVIEW */}
      <section
        id="alert-simulator"
        className="border-b border-line bg-night scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24">
          <AlertSimulator />
        </div>
      </section>

      {/* BEFORE / DURING / AFTER PREPAREDNESS GUIDE */}
      <section
        id="preparedness"
        className="border-b border-line bg-panel scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-amber">
              Preparedness &amp; Response
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-bone">
              Before a hazard arrives, during response, and throughout recovery
            </h2>
          </div>
          <div className="mt-8">
            <DisasterLifecycleStepper />
          </div>
        </div>
      </section>

      {/* ALWAYS-ON REGIONAL COVERAGE SPREAD */}
      <section
        id="coverage"
        className="border-b border-line bg-raised/55 scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 lg:gap-14 items-center">
          <div>
            <p className="text-xs font-semibold text-amber">
              Resilient Coverage
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight leading-[1.15] text-bone">
              Built to keep warning when storms knock out power and phone lines.
            </h2>
            <p className="mt-4 text-base text-mist leading-relaxed">
              Severe storms and floods often disrupt local electricity and
              mobile towers right when communities need updates most. MONJED
              combines solar-powered regional monitoring stations, continuous
              weather and seismic observations, and verified local ground
              reports so timely warnings still reach families and responders.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-6">
              <div>
                <dt className="text-xs text-slate">Field power</dt>
                <dd className="mt-1 text-sm font-bold text-bone">
                  Solar-backed
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate">Continuity</dt>
                <dd className="mt-1 text-sm font-bold text-bone">
                  Off-grid ready
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate">Monitoring</dt>
                <dd className="mt-1 text-sm font-bold text-bone">
                  24/7 active
                </dd>
              </div>
            </dl>
          </div>

          <figure className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
            <img
              src="/media/monjed-orbital-earth.jpg"
              alt="Regional view across the Nile Valley, Red Sea, and East African highlands"
              width={1600}
              height={900}
              loading="lazy"
              decoding="async"
              className="w-full aspect-[16/10] object-cover block"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-slate">
              <span>River basins, coastal plains, and seismic corridors</span>
              <span className="font-medium text-mist">Continuous regional watch</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* CITIZEN HELP, VOLUNTEERS & FAQ */}
      <section className="bg-night">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 space-y-20">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-line border-t-4 border-t-crimson bg-panel p-6 sm:p-8">
              <p className="text-xs font-semibold text-crimson">
                Emergency Assistance
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold text-bone">
                Need help right now?
              </h3>
              <p className="mt-3 text-sm text-mist leading-relaxed">
                Send an emergency help request without creating an account.
                Share your location, note any medical or mobility needs, and
                review practical preparedness steps.
              </p>
              <Link
                to="/help"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson hover:underline"
              >
                Request Emergency Help <ArrowRight size={15} />
              </Link>
            </div>

            <div className="rounded-xl border border-line border-t-4 border-t-teal bg-panel p-6 sm:p-8">
              <p className="text-xs font-semibold text-teal">
                Community Volunteers
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold text-bone">
                Help protect your neighborhood.
              </h3>
              <p className="mt-3 text-sm text-mist leading-relaxed">
                Register your skills, transport availability, and local area
                once. Verified volunteers receive clear, private assignments
                when nearby residents need support.
              </p>
              <Link
                to="/volunteer"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
              >
                Join as a Volunteer <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* Practical FAQ */}
          <div className="max-w-3xl">
            <p className="text-xs font-semibold text-amber">Common Questions</p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-bone">
              How MONJED keeps warnings clear and reliable
            </h2>
            <div className="mt-6 divide-y divide-line border-y border-line">
              {FAQ.map((item, i) => {
                const on = faqOpen === i;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 py-4.5 text-left"
                      onClick={() => setFaqOpen(on ? -1 : i)}
                      aria-expanded={on}
                    >
                      <span className="text-base font-semibold text-bone">
                        {item.q}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`shrink-0 text-slate transition-transform ${
                          on ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {on && (
                      <p className="pb-5 text-sm leading-relaxed text-mist">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CLEAN INSTITUTIONAL FOOTER */}
      <footer className="border-t border-line bg-panel">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
            <div>
              <MonjedLogo size="md" tone="inherit" className="text-bone" />
              <p className="mt-3 max-w-sm text-sm text-slate leading-relaxed">
                Public multi-hazard early warning, community ground reporting,
                and local emergency coordination.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-mist">
              <Link
                to={mapTo}
                state={mapState}
                className="hover:text-amber transition-colors"
              >
                Live Hazard Map
              </Link>
              <Link to="/about" className="hover:text-amber transition-colors">
                About
              </Link>
              <Link
                to="/volunteer"
                className="hover:text-amber transition-colors"
              >
                Volunteers
              </Link>
              <Link to="/help" className="hover:text-amber transition-colors">
                Request Help
              </Link>
              <Link to="/contact" className="hover:text-amber transition-colors">
                Contact
              </Link>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row justify-between gap-3 text-xs text-slate">
            <span>Separate, clear warnings for every natural hazard.</span>
            <span>MONJED · Public Early Warning Service</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
