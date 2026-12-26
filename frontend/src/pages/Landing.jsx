import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Waves,
  Mountain,
  Users,
  LifeBuoy,
  Menu,
  X,
  ChevronDown,
  ShieldCheck,
  Globe2,
  Cpu,
  Search,
  Radio,
  Sparkles,
} from "lucide-react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import MonjedLogo from "../components/MonjedLogo.jsx";
import OrbitalRadarBackdrop from "../components/landing/OrbitalRadarBackdrop.jsx";
import TelemetryTicker from "../components/landing/TelemetryTicker.jsx";
import ImpactComparisonVisualizer from "../components/landing/ImpactComparisonVisualizer.jsx";
import SensorMeshVisualizer from "../components/landing/SensorMeshVisualizer.jsx";
import DisasterLifecycleStepper from "../components/landing/DisasterLifecycleStepper.jsx";
import EnterpriseROISection from "../components/landing/EnterpriseROISection.jsx";
import AlertSimulator from "../components/landing/AlertSimulator.jsx";
import AnimatedCounter from "../components/ui/AnimatedCounter.jsx";
import { fadeUpItem, staggerContainer, EASE_COMMAND } from "../lib/motion.js";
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
    <div className="relative flex h-[430px] sm:h-[490px] w-full flex-col items-center justify-center rounded-2xl border border-white/15 bg-[#060d1f]/80 backdrop-blur-xl text-center">
      <div className="relative h-32 w-32 rounded-full border border-sky-400/30 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border-t-2 border-sky-400 animate-spin" />
        <Radio size={28} className="text-sky-400" />
      </div>
      <p className="mt-4 font-mono text-[10px] tracking-[0.18em] text-sky-300 uppercase">
        INITIALIZING 3D COMMAND GLOBE…
      </p>
    </div>
  );
}

const STEPS = [
  {
    n: "01",
    t: "Watch independent signals",
    d: "Rainfall, ultrasonic river level, soil moisture, and triaxial seismic feeds stay separate — never blended into one vague index.",
  },
  {
    n: "02",
    t: "Deterministic risk scoring",
    d: "Every hazard produces an explainable 0–100 score, plain severity tier, and auditable triggers — zero black-box AI guesses.",
  },
  {
    n: "03",
    t: "Ground-truth verification",
    d: "Field LoRa nodes and citizen ground reports confirm blocked roads, flash surges, and structural damage in real time.",
  },
  {
    n: "04",
    t: "Human & robotic last mile",
    d: "When someone cannot evacuate, MONJED matches verified local volunteers and dispatches its rescue robot digital twin.",
  },
];

const FAQ = [
  {
    q: "How does MONJED prevent AI hallucinations during life-safety alerts?",
    a: "The deterministic backend risk engine computes every score and operational decision. The AI layer is strictly schema-bound and validated against protected backend values — it only translates and adapts safety directives into English, Arabic, French, and Swahili.",
  },
  {
    q: "How does MONJED operate when cellular towers or internet fail?",
    a: "Modular ESP32 + SX1278 LoRa 433 MHz nodes transmit encrypted telemetry over long-range radio (up to 10+ km line-of-sight) without internet, secured end-to-end with AES-256-CTR + HMAC-SHA256, monotonic anti-replay, and dual anti-DoS firewalls.",
  },
  {
    q: "Why are Flood and Earthquake scores never combined?",
    a: "A zone can face a critical flood while seismic risk is low (or vice versa). Averaging hides which threat is moving. Keeping both axes independent gives factories, ministries, and communities unambiguous action orders.",
  },
];

const NAV = [
  { to: "#impact-sim", label: "Impact", hash: true },
  { to: "#sensor-mesh", label: "Architecture", hash: true },
  { to: "#enterprise-roi", label: "Enterprise", hash: true },
  { to: "#alert-simulator", label: "Simulator", hash: true },
  { to: "/volunteer", label: "Volunteer", hash: false },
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
        href="#impact-sim"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-20 focus:z-50 focus:bg-amber focus:text-ink focus:px-3 focus:py-2 focus:rounded"
      >
        Skip to content
      </a>

      {/* STICKY GLASS COMMAND HEADER */}
      <header className="sticky top-0 z-40 border-b border-line bg-panel/80 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <a href="#top" className="shrink-0">
              <MonjedLogo size="sm" tone="dark" />
            </a>

            <nav className="hidden lg:flex items-center gap-6 text-sm text-mist">
              {NAV.map((l) =>
                l.hash ? (
                  <a
                    key={l.to}
                    href={l.to}
                    className="hover:text-bone transition-colors"
                  >
                    {l.label}
                  </a>
                ) : (
                  <Link
                    key={l.to}
                    to={l.to}
                    className="hover:text-bone transition-colors"
                  >
                    {l.label}
                  </Link>
                )
              )}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new Event("monjed:open-command"))
                }
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-line bg-night/50 px-3 py-1.5 font-mono text-[11px] text-slate hover:border-amber/60 hover:text-bone transition-colors"
                aria-label="Open command palette"
              >
                <Search size={13} className="text-amber" />
                <span>Quick jump</span>
                <kbd className="rounded bg-raised px-1.5 py-0.5 text-[9px] text-mist">
                  ⌘K
                </kbd>
              </button>
              <ThemeToggle />
              <Link
                to={mapTo}
                state={mapState}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink hover:bg-amber-bright shadow-lg shadow-amber/20 transition-all active:scale-95"
              >
                Open live map <ArrowRight size={15} />
              </Link>
              <button
                type="button"
                className="lg:hidden text-bone p-1"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-line bg-night px-5 py-4 space-y-3">
            {NAV.map((l) =>
              l.hash ? (
                <a
                  key={l.to}
                  href={l.to}
                  className="block text-sm text-mist"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.to}
                  to={l.to}
                  className="block text-sm text-mist"
                  onClick={() => setMenuOpen(false)}
                >
                  {l.label}
                </Link>
              )
            )}
            <Link
              to={mapTo}
              state={mapState}
              className="block text-center rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink"
              onClick={() => setMenuOpen(false)}
            >
              Open live map
            </Link>
          </div>
        )}
      </header>

      {/* HERO — 100% 3D HOLOGRAPHIC COMMAND CENTER (ZERO STOCK PHOTOS) */}
      <section className="relative min-h-[min(92vh,880px)] overflow-hidden border-b border-line bg-[#040814] text-white flex flex-col">
        {/* Deep Space Gradient Mesh + Tactical Grid + Orbital Radar */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 75% 65% at 72% 42%, rgba(56,189,248,0.18), transparent 62%), radial-gradient(ellipse 55% 55% at 15% 85%, rgba(45,212,191,0.14), transparent 60%)",
          }}
        />
        <div className="bg-tactical-grid pointer-events-none absolute inset-0 opacity-60" />
        <OrbitalRadarBackdrop reduced={reduced} />

        <div className="relative flex-1 mx-auto w-full max-w-7xl px-5 sm:px-8 pt-12 pb-12 lg:py-16 grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-12 items-center">
          <motion.div
            variants={staggerContainer(0.08, 0.04)}
            initial="hidden"
            animate="show"
            className="max-w-2xl"
          >
            <motion.div variants={fadeUpItem} className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/10 px-3.5 py-1.5 font-mono text-[10px] tracking-[0.18em] text-sky-300 uppercase">
              <Sparkles size={12} />
              AUTONOMOUS MULTI-HAZARD INTELLIGENCE · ZERO-INTERNET LORA
            </motion.div>

            <motion.h1
              variants={fadeUpItem}
              className="mt-6 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.05] tracking-tight text-white"
            >
              Detect before impact.
              <br />
              <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-teal-300 bg-clip-text text-transparent">
                Command every second.
              </span>
            </motion.h1>

            <motion.p
              variants={fadeUpItem}
              className="mt-6 text-base sm:text-lg leading-relaxed text-slate-300 max-w-xl"
            >
              MONJED fuses AES-256 encrypted LoRa field sensors, USGS/NASA/GDACS
              satellite feeds, deterministic risk engines, and verified responder
              dispatch into one defense-grade platform for governments,
              industrial plants, and communities.
            </motion.p>

            <motion.div variants={fadeUpItem} className="mt-8 flex flex-wrap gap-3">
              <Link
                to={mapTo}
                state={mapState}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-400 px-6 py-3.5 text-sm sm:text-base font-bold text-[#040814] hover:bg-sky-300 shadow-lg shadow-sky-400/25 transition-all active:scale-95"
              >
                Launch live risk map <ArrowRight size={18} />
              </Link>
              <Link
                to="/help"
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-lg shadow-rose-600/30 active:scale-95 transition-all"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                </span>
                Emergency SOS
              </Link>
              <a
                href="#alert-simulator"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white hover:border-sky-400/50 hover:bg-white/10 transition-all"
              >
                Try Alert Simulator
              </a>
            </motion.div>

            {/* Animated Flagship KPI Bar */}
            <motion.div
              variants={fadeUpItem}
              className="mt-9 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-white/12 bg-white/[0.04] backdrop-blur-md p-4"
            >
              <div>
                <p className="font-mono text-[9px] tracking-[0.14em] text-slate-400 uppercase inline-flex items-center gap-1">
                  <Globe2 size={10} className="text-sky-400" /> Coverage
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  <AnimatedCounter value={20} suffix="+" />
                </p>
                <p className="text-[10px] text-slate-400">African zones</p>
              </div>
              <div>
                <p className="font-mono text-[9px] tracking-[0.14em] text-slate-400 uppercase inline-flex items-center gap-1">
                  <Waves size={10} className="text-teal-300" /> Engines
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  <AnimatedCounter value={2} />
                </p>
                <p className="text-[10px] text-slate-400">Unblended axes</p>
              </div>
              <div>
                <p className="font-mono text-[9px] tracking-[0.14em] text-slate-400 uppercase inline-flex items-center gap-1">
                  <ShieldCheck size={10} className="text-teal-300" /> LoRa Auth
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  <AnimatedCounter value={256} suffix="-bit" />
                </p>
                <p className="text-[10px] text-slate-400">AES-CTR + HMAC</p>
              </div>
              <div>
                <p className="font-mono text-[9px] tracking-[0.14em] text-slate-400 uppercase inline-flex items-center gap-1">
                  <Cpu size={10} className="text-sky-400" /> Languages
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  <AnimatedCounter value={4} />
                </p>
                <p className="text-[10px] text-slate-400">EN · AR · FR · SW</p>
              </div>
            </motion.div>
          </motion.div>

          {/* REAL 3D INTERACTIVE THREE.JS AFRICA COMMAND GLOBE */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.12, ease: EASE_COMMAND }}
          >
            <Suspense fallback={<GlobeFallback />}>
              <HolographicGlobe3D reduced={reduced} />
            </Suspense>
          </motion.div>
        </div>
      </section>

      {/* LIVE MULTI-HAZARD TELEMETRY TICKER */}
      <TelemetryTicker />

      {/* INTERACTIVE OPERATIONAL IMPACT VISUALIZER (REPLACES NEPAL PHOTO) */}
      <section
        id="impact-sim"
        className="border-b border-line bg-night scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.45, ease: EASE_COMMAND }}
          >
            <ImpactComparisonVisualizer />
          </motion.div>
        </div>
      </section>

      {/* 3D SENSOR-TO-ACTION HOLOGRAPHIC PIPELINE (REPLACES CARTOON BOT) */}
      <section
        id="sensor-mesh"
        className="border-b border-line bg-panel/30 scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.45, ease: EASE_COMMAND }}
          >
            <SensorMeshVisualizer />
          </motion.div>
        </div>
      </section>

      {/* BEFORE / DURING / AFTER LIFECYCLE */}
      <section
        id="how-it-works"
        className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24"
      >
        <p className="font-mono text-[11px] tracking-[0.18em] text-amber uppercase">
          BEFORE · DURING · AFTER
        </p>
        <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold max-w-2xl">
          Full-lifecycle disaster intelligence, built for action
        </h2>
        <div className="mt-10">
          <DisasterLifecycleStepper />
        </div>
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((s) => (
            <div
              key={s.n}
              className="rounded-xl border border-line bg-panel/60 p-5 hover:border-amber/40 transition-colors"
            >
              <span className="font-mono text-xs text-amber">{s.n}</span>
              <h3 className="mt-3 font-display text-lg font-bold">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TWO INDEPENDENT SCIENTIFIC ENGINES */}
      <section id="platform" className="border-y border-line bg-panel/30">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <p className="font-mono text-[11px] tracking-[0.18em] text-amber uppercase">
            TWO HAZARDS · TWO INDEPENDENT AXES
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold max-w-3xl">
            Flood and earthquake never share one blended number.
          </h2>
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-line bg-panel/70 p-6 sm:p-7">
              <Waves size={24} className="text-amber" strokeWidth={1.75} />
              <h3 className="mt-4 font-display text-xl font-bold">
                Hydrological Flood Engine
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate">
                Correlates 1h/24h rainfall surge, soil saturation, ultrasonic
                LoRa water-distance readings, and rising trends into an
                explainable 0–100 score with plain triggers.
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-panel/70 p-6 sm:p-7">
              <Mountain size={24} className="text-crimson" strokeWidth={1.75} />
              <h3 className="mt-4 font-display text-xl font-bold">
                Seismic Earthquake Engine
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate">
                Tracks USGS epicenters, depth, distance attenuation, and local
                MPU6050 triaxial acceleration independently so seismic alerts
                never get diluted by dry weather.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* GOVERNMENT & ENTERPRISE ROI + ZERO-TRUST SECURITY POSTURE */}
      <section
        id="enterprise-roi"
        className="border-b border-line bg-night scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.45, ease: EASE_COMMAND }}
          >
            <EnterpriseROISection />
          </motion.div>
        </div>
      </section>

      {/* INTERACTIVE MULTI-HAZARD & MULTILINGUAL ALERT SIMULATOR */}
      <section
        id="alert-simulator"
        className="border-b border-line bg-panel/30 scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.45, ease: EASE_COMMAND }}
          >
            <AlertSimulator />
          </motion.div>
        </div>
      </section>

      {/* RESPONDERS & CITIZEN ACTION */}
      <section
        id="responders"
        className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24"
      >
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-crimson/30 bg-crimson/5 p-7">
            <LifeBuoy size={24} className="text-crimson" strokeWidth={1.75} />
            <h3 className="mt-4 font-display text-2xl font-bold">
              Need emergency help right now?
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate max-w-md">
              Send a distress request with zero login required, attach mobility
              or medical needs, and use the interactive Preparedness Checklist.
            </p>
            <Link
              to="/help"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson hover:underline"
            >
              Open Emergency Hub <ArrowRight size={15} />
            </Link>
          </div>
          <div className="rounded-2xl border border-teal/30 bg-teal/5 p-7">
            <Users size={24} className="text-teal" strokeWidth={1.75} />
            <h3 className="mt-4 font-display text-2xl font-bold">
              Join the verified responder mesh
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate max-w-md">
              Register your skills, vehicle capacity, and zone once. Verified
              assignments arrive in your private OTP-protected responder inbox.
            </p>
            <Link
              to="/volunteer"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
            >
              Become a volunteer <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-line bg-panel/20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-20 sm:py-24">
          <p className="font-mono text-[11px] tracking-[0.18em] text-amber uppercase">
            ARCHITECTURE &amp; GOVERNANCE FAQ
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold">
            Built for transparent, auditable deployment
          </h2>
          <div className="mt-10 divide-y divide-line border-y border-line">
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
                    <span className="font-display text-base sm:text-lg font-bold">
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
      </section>

      <footer className="border-t border-line bg-night">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
            <div>
              <MonjedLogo size="md" tone="dark" />
              <p className="mt-3 max-w-sm text-sm text-slate leading-relaxed">
                Autonomous multi-hazard early warning, AES-256 LoRa sensor mesh,
                and coordinated last-mile response for governments, enterprises,
                and communities.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-mist">
              <Link to="/about" className="hover:text-bone transition-colors">
                About
              </Link>
              <Link to="/contact" className="hover:text-bone transition-colors">
                Contact
              </Link>
              <Link
                to="/volunteer"
                className="hover:text-bone transition-colors"
              >
                Volunteer
              </Link>
              <Link to="/help" className="hover:text-bone transition-colors">
                Emergency SOS
              </Link>
              <a
                href="https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx"
                target="_blank"
                rel="noreferrer"
                className="hover:text-amber transition-colors"
              >
                Executive Deck (PPTX)
              </a>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row justify-between gap-3 font-mono text-[11px] text-muted">
            <span>FLOOD AND EARTHQUAKE SCORES ARE NEVER BLENDED.</span>
            <span>MONJED · ZERO-TRUST EARLY WARNING PLATFORM</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
