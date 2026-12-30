import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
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
import UserProfileMenu from "../components/UserProfileMenu.jsx";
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

function HeroFallback({ heroLead }) {
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-20 pb-8 sm:pt-24 lg:pt-24 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-5">{heroLead}</div>
      <div className="lg:col-span-7 flex h-[360px] sm:h-[440px] items-center justify-center rounded-2xl bg-raised/50 text-sm font-medium text-slate">
        Loading live continental view…
      </div>
    </div>
  );
}

const HAZARDS_TRACKED = [
  {
    icon: Waves,
    name: "River and flash floods",
    scope:
      "Tracks heavy rainfall accumulation, rising waterways, and flooded road corridors on an independent risk scale.",
  },
  {
    icon: Activity,
    name: "Earthquakes and tremors",
    scope:
      "Monitors regional ground motion and nearby seismic activity separately from weather so instructions stay clear.",
  },
  {
    icon: CloudLightning,
    name: "Severe storms and high winds",
    scope:
      "Watches sudden squalls, heavy wind gusts, and storm bands moving across inland valleys and coastal cities.",
  },
  {
    icon: ThermometerSun,
    name: "Extreme heat advisories",
    scope:
      "Highlights dangerous midday temperatures with practical hydration and cooling guidance for vulnerable residents.",
  },
  {
    icon: Mountain,
    name: "Landslides and slope instability",
    scope:
      "Flags prolonged rainfall saturation over steep hillsides and mountain transport routes.",
  },
  {
    icon: Anchor,
    name: "Coastal risks and storm surge",
    scope:
      "Provides early advisories for low-lying ports, shorelines, and coastal neighborhoods facing severe weather.",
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
  { to: "#alert-simulator", label: "Alert preview", hash: true },
  { to: "#preparedness", label: "Preparedness", hash: true },
  { to: "#coverage", label: "Coverage", hash: true },
  { to: "/volunteer", label: "Volunteers", hash: false },
];

const HERO_PHRASES = [
  "the waters rise.",
  "the earth shakes.",
  "the storm arrives.",
  "the heat peaks.",
];

export default function Landing() {
  const { isSignedIn } = useAuth();
  const mapTo = isSignedIn ? "/map" : "/login";
  const mapState = isSignedIn ? undefined : { from: "/map" };
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % HERO_PHRASES.length);
    }, 3400);
    return () => clearInterval(id);
  }, [reduced]);

  const activePhrase = HERO_PHRASES[reduced ? 0 : phraseIndex];

  const heroLead = (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <h1 className="font-display text-[2.45rem] sm:text-[3.2rem] lg:text-[3.65rem] font-bold leading-[1.06] tracking-[-0.03em] text-bone">
        <span className="block">Protect every life</span>
        <span className="block mt-1">
          before{" "}
          <span className="relative inline-grid min-h-[1.15em] align-bottom overflow-hidden pb-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={activePhrase}
                initial={reduced ? false : { y: "45%", opacity: 0 }}
                animate={{ y: "0%", opacity: 1 }}
                exit={reduced ? undefined : { y: "-45%", opacity: 0 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="relative inline-block text-amber"
              >
                {activePhrase}
                <motion.span
                  aria-hidden="true"
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 right-0 bottom-0 h-[3px] origin-left rounded-full bg-amber/40"
                />
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
      </h1>

      <p className="mt-5 text-base sm:text-[1.0625rem] leading-relaxed text-mist max-w-lg">
        Continental early warning across all 54 African nations, turning live
        weather and seismic signals into clear four-language alerts and local
        rescue.
      </p>

      <div className="mt-7 flex flex-wrap items-center gap-3.5">
        <Link
          to={mapTo}
          state={mapState}
          className="inline-flex items-center gap-2 rounded-lg bg-amber px-6 py-3.5 text-sm font-semibold text-white hover:bg-amber-bright transition-[background-color,transform] duration-200 ease-monjed active:scale-[0.98]"
        >
          Open Live Hazard Map <ArrowRight size={16} />
        </Link>

        <Link
          to="/help"
          className="inline-flex items-center gap-2.5 rounded-lg bg-red-600 hover:bg-red-700 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-red-600/25 active:scale-[0.98] transition-[background-color,box-shadow,transform] duration-200 ease-monjed"
        >
          <span
            className="relative flex h-3 w-3 items-center justify-center"
            aria-hidden="true"
          >
            <span className="sos-wave-outer absolute inline-flex h-full w-full rounded-full bg-white/80" />
            <span className="sos-wave-inner absolute inline-flex h-full w-full rounded-full bg-white/90" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)]" />
          </span>
          Request Emergency Help
        </Link>
      </div>
    </motion.div>
  );

  return (
    <div id="top" className="min-h-screen bg-night text-bone overflow-x-clip">
      <a
        href="#hazards"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-20 focus:z-50 focus:rounded-lg focus:bg-amber focus:text-white focus:px-3 focus:py-2 text-sm"
      >
        Skip to main content
      </a>

      {/* SEAMLESS SINGLE-ROW NAVIGATION FLOATING OVER HERO AT Y=0 */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-[background-color,border-color,box-shadow] duration-200 ease-monjed ${
          scrolled || menuOpen
            ? "border-b border-line bg-panel/95 backdrop-blur-md shadow-xs"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex h-[68px] items-center justify-between gap-4">
            <a href="#top" className="shrink-0 text-bone">
              <MonjedLogo size="md" tone="inherit" />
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
                    className="hover:text-amber transition-colors duration-150 ease-monjed"
                  >
                    {l.label}
                  </a>
                ) : (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="hover:text-amber transition-colors duration-150 ease-monjed"
                  >
                    {l.label}
                  </Link>
                )
              )}
            </nav>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <div className="hidden sm:block">
                <UserProfileMenu />
              </div>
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
                to="/login"
                className="flex-1 text-center rounded-lg border border-line bg-panel px-3 py-2.5 text-sm font-semibold text-bone"
                onClick={() => setMenuOpen(false)}
              >
                Sign in
              </Link>
              <Link
                to={mapTo}
                state={mapState}
                className="flex-1 text-center rounded-lg bg-amber px-3 py-2.5 text-sm font-semibold text-white"
                onClick={() => setMenuOpen(false)}
              >
                Live Hazard Map
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* HERO: FULL-BLEED CONTINENTAL STAGE EXTENDING TO Y=0 */}
      <section className="relative bg-[radial-gradient(ellipse_82%_74%_at_72%_38%,#b6cde8_0%,#c9daee_46%,#d5e0ec_100%)] dark:bg-[radial-gradient(ellipse_78%_68%_at_72%_40%,#13284f_0%,#0b1730_52%,#09101d_100%)]">
        <Suspense fallback={<HeroFallback heroLead={heroLead} />}>
          <HolographicGlobe3D reduced={reduced} heroLead={heroLead} />
        </Suspense>
      </section>

      {/* REGIONAL CONDITIONS STRIP */}
      <TelemetryTicker />

      {/* MULTI-HAZARD COVERAGE DIRECTORY */}
      <section
        id="hazards"
        className="border-b border-line bg-panel scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-[0.88fr_1.12fr] gap-10 lg:gap-16 items-start">
          <div className="lg:sticky lg:top-24">
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.25rem] font-bold tracking-tight leading-[1.12] text-bone">
              Six hazard tracks, always reported separately.
            </h2>
            <p className="mt-4 text-base text-mist leading-relaxed">
              Weather forecasts and seismic bulletins exist everywhere, yet
              families, schools, and local offices still lose critical time when
              warnings are vague or bundled into one confusing number. MONJED
              tracks each hazard independently and explains conditions in plain
              language.
            </p>
            <div className="mt-7 flex flex-wrap gap-6 text-sm font-semibold">
              <Link
                to={mapTo}
                state={mapState}
                className="inline-flex items-center gap-1.5 text-amber hover:text-amber-bright transition-colors duration-150 ease-monjed"
              >
                Explore Live Hazard Map <ArrowRight size={15} />
              </Link>
              <Link
                to="/trends"
                className="inline-flex items-center gap-1.5 text-mist hover:text-bone transition-colors duration-150 ease-monjed"
              >
                Regional history <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <ul className="divide-y divide-line border-y border-line">
            {HAZARDS_TRACKED.map((item) => (
              <li
                key={item.name}
                className="flex items-start gap-4 py-5 first:pt-4 last:pb-4"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-raised text-amber">
                  <item.icon size={18} strokeWidth={1.9} />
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
        className="border-b border-line bg-night scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24">
          <AlertSimulator />
        </div>
      </section>

      {/* BEFORE / DURING / AFTER PREPAREDNESS GUIDE */}
      <section
        id="preparedness"
        className="border-b border-line bg-panel scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-bone">
              Before a hazard arrives, during response, and throughout recovery
            </h2>
          </div>
          <div className="mt-8">
            <DisasterLifecycleStepper />
          </div>
        </div>
      </section>

      {/* ALWAYS-ON REGIONAL COVERAGE: HIGH-CONTRAST MARITIME SPREAD */}
      <section
        id="coverage"
        className="border-b border-[#1c2b46] bg-[#0b1528] text-[#eef3fb] scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 lg:gap-14 items-center">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-bold tracking-tight leading-[1.15] text-white">
              Built to keep warning when storms knock out power and phone lines.
            </h2>
            <p className="mt-4 text-base text-[#cbd5e1] leading-relaxed">
              Severe storms and floods often disrupt local electricity and
              mobile towers right when communities need updates most. MONJED
              combines solar-powered regional monitoring stations, continuous
              weather and seismic observations, and verified local ground
              reports so timely warnings still reach families and responders.
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <dt className="text-[13px] text-[#9eb0c7]">Field power</dt>
                <dd className="mt-1 text-sm font-semibold text-white">
                  Solar-backed
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-[#9eb0c7]">Continuity</dt>
                <dd className="mt-1 text-sm font-semibold text-white">
                  Off-grid ready
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-[#9eb0c7]">Monitoring</dt>
                <dd className="mt-1 text-sm font-semibold text-white">
                  24/7 active
                </dd>
              </div>
            </dl>
          </div>

          <figure className="overflow-hidden rounded-xl border border-white/15 bg-[#101c33]">
            <img
              src="/media/monjed-orbital-earth.jpg"
              alt="Regional view across the Nile Valley, Red Sea, and East African highlands"
              width={1600}
              height={900}
              loading="lazy"
              decoding="async"
              className="w-full aspect-[16/10] object-cover block"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 px-4 py-3 text-[13px] text-[#cbd5e1]">
              <span>River basins, coastal plains, and seismic corridors</span>
              <span className="font-medium text-white">Continuous regional watch</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* CITIZEN HELP, VOLUNTEERS & FAQ: OPEN ARCHITECTURAL SPLIT */}
      <section className="bg-night">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 space-y-20">
          <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line border-y border-line">
            <div className="py-8 md:py-10 md:pr-12">
              <div className="h-1 w-10 rounded-full bg-crimson" aria-hidden="true" />
              <h2 className="mt-5 font-display text-2xl sm:text-[1.75rem] font-bold text-bone">
                Need emergency help right now?
              </h2>
              <p className="mt-3 text-base text-mist leading-relaxed">
                Send an emergency help request without creating an account.
                Share your location, note any medical or mobility needs, and
                review practical preparedness steps.
              </p>
              <Link
                to="/help"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson hover:underline"
              >
                Request emergency help <ArrowRight size={15} />
              </Link>
            </div>

            <div className="py-8 md:py-10 md:pl-12">
              <div className="h-1 w-10 rounded-full bg-teal" aria-hidden="true" />
              <h2 className="mt-5 font-display text-2xl sm:text-[1.75rem] font-bold text-bone">
                Help protect your neighborhood.
              </h2>
              <p className="mt-3 text-base text-mist leading-relaxed">
                Register your skills, transport availability, and local area
                once. Verified volunteers receive clear, private assignments
                when nearby residents need support.
              </p>
              <Link
                to="/volunteer"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
              >
                Join as a volunteer <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* Practical FAQ */}
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-bone">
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
                        className={`shrink-0 text-slate transition-transform duration-200 ease-monjed ${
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
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                Live Hazard Map
              </Link>
              <Link
                to="/about"
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                About
              </Link>
              <Link
                to="/volunteer"
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                Volunteers
              </Link>
              <Link
                to="/help"
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                Request help
              </Link>
              <Link
                to="/contact"
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                Contact
              </Link>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row justify-between gap-3 text-[13px] text-slate">
            <span>Separate, clear warnings for every natural hazard.</span>
            <span>MONJED · Public Early Warning Service</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
