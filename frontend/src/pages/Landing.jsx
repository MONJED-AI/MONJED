import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Menu, X, ChevronDown, Search } from "lucide-react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import MonjedLogo from "../components/MonjedLogo.jsx";
import TelemetryTicker from "../components/landing/TelemetryTicker.jsx";
import ImpactComparisonVisualizer from "../components/landing/ImpactComparisonVisualizer.jsx";
import SensorMeshVisualizer from "../components/landing/SensorMeshVisualizer.jsx";
import DisasterLifecycleStepper from "../components/landing/DisasterLifecycleStepper.jsx";
import EnterpriseROISection from "../components/landing/EnterpriseROISection.jsx";
import AlertSimulator from "../components/landing/AlertSimulator.jsx";
import AnimatedCounter from "../components/ui/AnimatedCounter.jsx";
import { EASE_COMMAND } from "../lib/motion.js";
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
    <div className="border border-[#252a34] bg-[#0d1016]">
      <div className="border-b border-[#252a34] px-4 py-2.5 font-mono text-[10px] tracking-[0.14em] text-[#8a909b] uppercase">
        AFRICA COVERAGE INSTRUMENT · 3D RELIEF
      </div>
      <div className="flex h-[360px] sm:h-[420px] items-center justify-center bg-[#090b0f] font-mono text-[11px] tracking-[0.14em] text-[#8a909b]">
        LOADING RELIEF MODEL…
      </div>
      <div className="h-[54px] border-t border-[#252a34]" />
    </div>
  );
}

const FAQ = [
  {
    q: "How does MONJED prevent AI hallucinations during life-safety warnings?",
    a: "All risk scoring and alert decisions happen inside deterministic backend engines. The AI layer is strictly schema-bound and validated against protected backend fields so it only translates and adapts verified safety instructions into English, Arabic, French, and Swahili.",
  },
  {
    q: "How does the field hardware operate when cellular networks go down?",
    a: "Each modular ESP32 + SX1278 LoRa node transmits on 433 MHz radio over 10+ km line-of-sight without internet, encrypted with per-device AES-256-CTR + HMAC-SHA256 and protected by monotonic sequence anti-replay and dual anti-DoS rate limiting.",
  },
  {
    q: "Why are flood and earthquake scores never combined into one index?",
    a: "A district can experience critical river flooding while seismic risk is negligible, or face an active fault line during dry weather. Keeping both axes separate gives civil defense, industrial sites, and families unambiguous guidance.",
  },
];

const NAV = [
  { to: "#mission", label: "Mission", hash: true },
  { to: "#hardware", label: "Hardware", hash: true },
  { to: "#alert-simulator", label: "Simulator", hash: true },
  { to: "#enterprise", label: "Deployment", hash: true },
  { to: "/volunteer", label: "Responders", hash: false },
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
        href="#mission"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-20 focus:z-50 focus:bg-amber focus:text-ink focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      {/* MINIMAL ARCHITECTURAL HEADER */}
      <header className="sticky top-0 z-40 border-b border-[#252a34] bg-[#0a0c10]/95 backdrop-blur-md text-[#f4f3ef]">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <a href="#top" className="shrink-0">
              <MonjedLogo size="sm" tone="light" />
            </a>

            <nav className="hidden lg:flex items-center gap-7 text-sm text-[#a6abb4]">
              {NAV.map((l) =>
                l.hash ? (
                  <a
                    key={l.to}
                    href={l.to}
                    className="hover:text-[#f4f3ef] transition-colors"
                  >
                    {l.label}
                  </a>
                ) : (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="hover:text-[#f4f3ef] transition-colors"
                  >
                    {l.label}
                  </Link>
                )
              )}
            </nav>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new Event("monjed:open-command"))
                }
                className="hidden sm:inline-flex items-center gap-2 rounded-[2px] border border-[#252a34] bg-[#111419] px-3 py-1.5 font-mono text-[11px] text-[#8a909b] hover:border-[#8a909b] hover:text-[#f4f3ef] transition-colors"
                aria-label="Open command palette"
              >
                <Search size={12} />
                <span>Jump</span>
                <kbd className="text-[10px] text-[#c7c6c0]">⌘K</kbd>
              </button>
              <ThemeToggle />
              <Link
                to={mapTo}
                state={mapState}
                className="hidden md:inline-flex items-center gap-2 rounded-[2px] bg-[#e54b32] px-4 py-2 text-xs font-mono font-medium tracking-wide uppercase text-white hover:bg-[#d9381e] transition-colors"
              >
                Open Risk Map <ArrowRight size={14} />
              </Link>
              <button
                type="button"
                className="lg:hidden text-[#f4f3ef] p-1"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-[#252a34] bg-[#0a0c10] px-5 py-4 space-y-3">
            {NAV.map((l) =>
              l.hash ? (
                <a
                  key={l.to}
                  href={l.to}
                  className="block text-sm text-[#c7c6c0]"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.to}
                  to={l.to}
                  className="block text-sm text-[#c7c6c0]"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </Link>
              )
            )}
            <Link
              to={mapTo}
              state={mapState}
              className="block text-center rounded-[2px] bg-[#e54b32] px-4 py-2.5 font-mono text-xs uppercase text-white"
              onClick={() => setMenuOpen(false)}
            >
              Open Risk Map
            </Link>
          </div>
        )}
      </header>

      {/* HERO — EDITORIAL MISSION BRIEF + PHYSICAL 3D EARTH INSTRUMENT */}
      <section className="border-b border-[#252a34] bg-[#0a0c10] text-[#f4f3ef]">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-14 items-center">
          <div className="min-w-0">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#a6adb8] uppercase">
              MONJED · MULTI-HAZARD EARLY WARNING INFRASTRUCTURE
            </p>

            <h1 className="mt-6 font-serif text-5xl sm:text-6xl lg:text-[4.35rem] leading-[1.02] tracking-[-0.02em] text-[#f4f3ef]">
              Early warning that reaches the{" "}
              <span className="italic text-[#e54b32]">last mile.</span>
            </h1>

            <p className="mt-6 text-base sm:text-lg leading-relaxed text-[#d0cfc9] max-w-xl">
              MONJED pairs autonomous 433 MHz LoRa field sensors with NASA,
              USGS, and GDACS feeds to score flood and earthquake risk
              independently — then coordinates multilingual alerts and enrolled
              local responders from Kisumu to Cairo and Beira.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                to={mapTo}
                state={mapState}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#e54b32] px-6 py-3.5 font-mono text-xs font-medium tracking-[0.1em] uppercase text-white hover:bg-[#d9381e] transition-colors"
              >
                Open Live Risk Map <ArrowRight size={15} />
              </Link>
              <Link
                to="/help"
                className="inline-flex items-center gap-2.5 rounded-[2px] border border-[#454c5a] bg-transparent px-6 py-3.5 font-mono text-xs font-medium tracking-[0.1em] uppercase text-[#f4f3ef] hover:border-[#f4f3ef] transition-colors"
              >
                <span className="h-2 w-2 rounded-full bg-[#e54b32]" />
                Request Help
              </Link>
            </div>

            {/* Compact Hairline Telemetry Index */}
            <dl className="mt-12 grid grid-cols-2 sm:grid-cols-4 border-t border-[#252a34] pt-6 gap-y-5 gap-x-6">
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-[#a6adb8] uppercase">
                  Monitored Corridors
                </dt>
                <dd className="mt-1 font-mono text-xl font-medium text-[#f4f3ef]">
                  <AnimatedCounter value={20} suffix="+" />
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-[#a6adb8] uppercase">
                  Hazard Axes
                </dt>
                <dd className="mt-1 font-mono text-xl font-medium text-[#f4f3ef]">
                  <AnimatedCounter value={2} />{" "}
                  <span className="text-xs text-[#a6adb8]">separate</span>
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-[#a6adb8] uppercase">
                  Radio Auth
                </dt>
                <dd className="mt-1 font-mono text-xl font-medium text-[#f4f3ef]">
                  AES-256
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-[#a6adb8] uppercase">
                  Languages
                </dt>
                <dd className="mt-1 font-mono text-xl font-medium text-[#f4f3ef]">
                  EN · AR · FR · SW
                </dd>
              </div>
            </dl>
          </div>

          {/* Physical Relief 3D Earth Instrument */}
          <motion.div
            className="min-w-0 w-full"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_COMMAND }}
          >
            <Suspense fallback={<GlobeFallback />}>
              <HolographicGlobe3D reduced={reduced} />
            </Suspense>
          </motion.div>
        </div>
      </section>

      {/* LIVE MULTI-HAZARD TELEMETRY STRIP */}
      <TelemetryTicker />

      {/* UNIFIED EDITORIAL CANVAS — MISSION + ORBITAL PHOTOGRAPHY + IMPACT MODEL */}
      <section id="mission" className="bg-night text-bone scroll-mt-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-28 space-y-16">
          <div className="grid lg:grid-cols-[0.95fr_1.15fr] gap-10 lg:gap-14 items-end">
            <div>
              <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
                THE OPERATIONAL GAP
              </p>
              <h2 className="mt-3 font-serif text-4xl sm:text-5xl tracking-tight leading-[1.05] text-bone">
                Raw forecasts stop at the screen. Action has to reach the street.
              </h2>
            </div>
            <p className="text-base sm:text-lg text-slate leading-relaxed">
              Satellite rainfall models and seismic bulletins already exist, yet
              industrial sites, municipalities, and families still lose critical
              minutes to language barriers, offline telecoms, and unverified
              ground routes. MONJED closes that gap from sensor silicon to
              human response.
            </p>
          </div>

          <figure className="border border-line bg-panel">
            <img
              src="/media/monjed-orbital-earth.jpg"
              alt="Orbital Earth observation across the Nile River valley, Red Sea, and East African highlands"
              width={1600}
              height={900}
              loading="lazy"
              decoding="async"
              className="w-full aspect-[21/9] object-cover block"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 font-mono text-[10px] text-slate uppercase">
              <span>ORBITAL CORRIDOR · NILE BASIN, RED SEA &amp; EAST AFRICAN RIFT</span>
              <span>CORRELATED WITH NASA POWER · USGS · GDACS</span>
            </figcaption>
          </figure>

          <ImpactComparisonVisualizer />
        </div>
      </section>

      {/* SINGLE HEROIC DARK IMMERSION BAND — FIELD HARDWARE & 5-STAGE ARCHITECTURE */}
      <section
        id="hardware"
        className="border-y border-[#252a34] bg-[#0a0c10] text-[#f4f3ef] scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-28">
          <SensorMeshVisualizer />
        </div>
      </section>

      {/* UNIFIED EDITORIAL CANVAS — LIFECYCLE, BROADCAST SIMULATOR, ECONOMICS & SECURITY */}
      <section className="bg-night text-bone">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-28 space-y-24">
          {/* Before / During / After */}
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
              FULL LIFECYCLE COORDINATION
            </p>
            <h2 className="mt-3 font-serif text-4xl sm:text-5xl tracking-tight text-bone max-w-2xl">
              Before the surge, during dispatch, and after recovery.
            </h2>
            <div className="mt-10">
              <DisasterLifecycleStepper />
            </div>
          </div>

          {/* Interactive Broadcast Simulator */}
          <div id="alert-simulator" className="scroll-mt-20">
            <AlertSimulator />
          </div>

          {/* Enterprise Economics + Security Spec */}
          <div id="enterprise" className="scroll-mt-20">
            <EnterpriseROISection />
          </div>

          {/* Two Direct Actions — Editorial Columns */}
          <div className="grid md:grid-cols-2 border-y border-line divide-y md:divide-y-0 md:divide-x divide-line">
            <div className="py-10 md:pr-10">
              <p className="font-mono text-[10px] tracking-[0.16em] text-amber uppercase">
                CITIZEN ASSISTANCE
              </p>
              <h3 className="mt-3 font-serif text-3xl text-bone">
                Need emergency help right now?
              </h3>
              <p className="mt-3 text-sm text-slate leading-relaxed max-w-md">
                Submit a distress request with no account required, attach
                mobility or medical flags, and review the offline preparedness
                checklist.
              </p>
              <Link
                to="/help"
                className="mt-6 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-bone border-b border-bone pb-1 hover:text-amber hover:border-amber transition-colors"
              >
                Open Emergency Hub <ArrowRight size={13} />
              </Link>
            </div>
            <div className="py-10 md:pl-10">
              <p className="font-mono text-[10px] tracking-[0.16em] text-teal uppercase">
                VERIFIED RESPONDER NETWORK
              </p>
              <h3 className="mt-3 font-serif text-3xl text-bone">
                Volunteer in your district.
              </h3>
              <p className="mt-3 text-sm text-slate leading-relaxed max-w-md">
                Register your skills, transport capacity, and coverage zone
                once. Assignments arrive in your private OTP-verified dashboard.
              </p>
              <Link
                to="/volunteer"
                className="mt-6 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-bone border-b border-bone pb-1 hover:text-teal hover:border-teal transition-colors"
              >
                Register as a responder <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          {/* FAQ */}
          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
              TECHNICAL GOVERNANCE FAQ
            </p>
            <h2 className="mt-3 font-serif text-3xl sm:text-4xl text-bone">
              How the system is bounded and verified
            </h2>
            <div className="mt-8 divide-y divide-line border-y border-line">
              {FAQ.map((item, i) => {
                const on = faqOpen === i;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 py-5 text-left"
                      onClick={() => setFaqOpen(on ? -1 : i)}
                      aria-expanded={on}
                    >
                      <span className="text-base sm:text-lg font-medium text-bone">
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
                      <p className="pb-5 max-w-3xl text-sm leading-relaxed text-slate">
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

      {/* MINIMALIST FOOTER */}
      <footer className="border-t border-[#252a34] bg-[#0a0c10] text-[#f4f3ef]">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
            <div>
              <MonjedLogo size="md" tone="light" />
              <p className="mt-3 max-w-sm text-sm text-[#a6adb8] leading-relaxed">
                Multi-hazard early warning, encrypted LoRa field telemetry, and
                coordinated emergency response across Africa.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#d0cfc9]">
              <Link to="/about" className="hover:text-white transition-colors">
                About
              </Link>
              <Link to="/contact" className="hover:text-white transition-colors">
                Contact
              </Link>
              <Link to="/volunteer" className="hover:text-white transition-colors">
                Responders
              </Link>
              <Link to="/help" className="hover:text-white transition-colors">
                Request Help
              </Link>
              <a
                href="https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#e54b32] transition-colors"
              >
                Executive Deck (PowerPoint)
              </a>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-[#252a34] flex flex-col sm:flex-row justify-between gap-3 font-mono text-[10px] tracking-[0.12em] text-[#a6adb8] uppercase">
            <span>FLOOD AND EARTHQUAKE SCORES ARE NEVER BLENDED.</span>
            <span>MONJED · EARLY WARNING INFRASTRUCTURE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
