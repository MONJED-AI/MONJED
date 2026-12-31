import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  Menu,
  X,
  ChevronDown,
  Waves,
  Activity,
  CloudLightning,
  ThermometerSun,
  Mountain,
  Anchor,
  Sun,
  Radio,
  ShieldCheck,
} from "lucide-react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import LanguageSwitcher from "../components/LanguageSwitcher.jsx";
import MonjedLogo from "../components/MonjedLogo.jsx";
import UserProfileMenu from "../components/UserProfileMenu.jsx";
import TelemetryTicker from "../components/landing/TelemetryTicker.jsx";
import DisasterLifecycleStepper from "../components/landing/DisasterLifecycleStepper.jsx";
import AlertSimulator from "../components/landing/AlertSimulator.jsx";
import { useAuth } from "../lib/auth.jsx";
import { useLanguage } from "../lib/i18n.jsx";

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

function HeroFallback({ heroLead, loadingLabel }) {
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-20 pb-8 sm:pt-24 lg:pt-24 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-5">{heroLead}</div>
      <div className="lg:col-span-7 flex h-[360px] sm:h-[440px] items-center justify-center rounded-2xl bg-raised/50 text-sm font-medium text-slate">
        {loadingLabel}
      </div>
    </div>
  );
}

const HAZARD_ICONS = [
  Waves,
  Activity,
  CloudLightning,
  ThermometerSun,
  Mountain,
  Anchor,
];

export default function Landing() {
  const { isSignedIn } = useAuth();
  const { t } = useLanguage();
  const mapTo = isSignedIn ? "/map" : "/login";
  const mapState = isSignedIn ? undefined : { from: "/map" };
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);

  const navItems = [
    { to: "#hazards", label: t.nav.hazards, hash: true },
    { to: "#alert-simulator", label: t.nav.alertPreview, hash: true },
    { to: "#preparedness", label: t.nav.preparedness, hash: true },
    { to: "#coverage", label: t.nav.coverage, hash: true },
    { to: "/volunteer", label: t.nav.volunteers, hash: false },
  ];

  const heroPhrases = t.hero.phrases;
  const hazardsList = t.hazards.items.map((item, idx) => ({
    ...item,
    icon: HAZARD_ICONS[idx % HAZARD_ICONS.length],
  }));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % 4);
    }, 3400);
    return () => clearInterval(id);
  }, [reduced]);

  const activePhrase = heroPhrases[(reduced ? 0 : phraseIndex) % heroPhrases.length];

  const heroLead = (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <h1 className="font-display text-[2.45rem] sm:text-[3.2rem] lg:text-[3.65rem] font-bold leading-[1.08] tracking-[-0.03em] text-bone">
        <span className="block">{t.hero.line1}</span>
        <span className="block mt-1">
          {t.hero.beforeWord}{" "}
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
                  className="absolute left-0 right-0 bottom-0 h-[3px] origin-left rtl:origin-right rounded-full bg-amber/40"
                />
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
      </h1>

      <p className="mt-5 text-base sm:text-[1.0625rem] leading-relaxed text-mist max-w-lg">
        {t.hero.subtitle}
      </p>

      <div className="mt-7 flex flex-wrap items-center gap-3.5">
        <Link
          to={mapTo}
          state={mapState}
          className="inline-flex items-center gap-2 rounded-lg bg-amber px-6 py-3.5 text-sm font-semibold text-white hover:bg-amber-bright transition-[background-color,transform] duration-200 ease-monjed active:scale-[0.98]"
        >
          {t.hero.primaryCta} <ArrowRight size={16} className="rtl:rotate-180" />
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
          {t.hero.emergencyCta}
        </Link>
      </div>
    </motion.div>
  );

  return (
    <div id="top" className="min-h-screen bg-night text-bone overflow-x-clip">
      <a
        href="#hazards"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-20 focus:z-50 focus:rounded-lg focus:bg-amber focus:text-white focus:px-3 focus:py-2 text-sm"
      >
        {t.nav.skipToMain}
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
              {navItems.map((l) =>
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

            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
              <div className="hidden sm:block">
                <UserProfileMenu />
              </div>
              <button
                type="button"
                className="lg:hidden text-bone p-1.5"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden border-t border-line bg-panel px-5 py-4 space-y-3">
            {navItems.map((l) =>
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
                {t.auth.signIn}
              </Link>
              <Link
                to={mapTo}
                state={mapState}
                className="flex-1 text-center rounded-lg bg-amber px-3 py-2.5 text-sm font-semibold text-white"
                onClick={() => setMenuOpen(false)}
              >
                {t.nav.liveHazardMap}
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* HERO: FULL-BLEED CONTINENTAL STAGE EXTENDING TO Y=0 */}
      <section className="relative bg-[radial-gradient(ellipse_82%_74%_at_72%_38%,#b6cde8_0%,#c9daee_46%,#d5e0ec_100%)] dark:bg-[radial-gradient(ellipse_78%_68%_at_72%_40%,#13284f_0%,#0b1730_52%,#09101d_100%)]">
        <Suspense
          fallback={
            <HeroFallback heroLead={heroLead} loadingLabel={t.hero.loadingMap} />
          }
        >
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
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="lg:sticky lg:top-24"
          >
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.25rem] font-bold tracking-tight leading-[1.12] text-bone">
              {t.hazards.heading}
            </h2>
            <p className="mt-4 text-base text-mist leading-relaxed">
              {t.hazards.body}
            </p>
            {t.hazards.detail && (
              <p className="mt-3 text-sm text-slate leading-relaxed">
                {t.hazards.detail}
              </p>
            )}

            {Array.isArray(t.hazards.pillars) && t.hazards.pillars.length > 0 && (
              <dl className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-line py-4">
                {t.hazards.pillars.map((pillar, idx) => (
                  <motion.div
                    key={pillar.label}
                    initial={reduced ? false : { opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: 0.36,
                      delay: reduced ? 0 : 0.08 + idx * 0.06,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <dt className="text-xs font-medium text-slate">
                      {pillar.label}
                    </dt>
                    <dd className="mt-1 text-[13px] font-semibold text-bone">
                      {pillar.value}
                    </dd>
                  </motion.div>
                ))}
              </dl>
            )}

            <div className="mt-7 flex flex-wrap gap-6 text-sm font-semibold">
              <Link
                to={mapTo}
                state={mapState}
                className="group inline-flex items-center gap-1.5 text-amber hover:text-amber-bright transition-colors duration-150 ease-monjed"
              >
                <span>{t.hazards.exploreMap}</span>
                <ArrowRight
                  size={15}
                  className="rtl:rotate-180 transition-transform duration-200 ease-monjed group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                />
              </Link>
              <Link
                to="/trends"
                className="group inline-flex items-center gap-1.5 text-mist hover:text-bone transition-colors duration-150 ease-monjed"
              >
                <span>{t.hazards.regionalHistory}</span>
                <ArrowRight
                  size={15}
                  className="rtl:rotate-180 transition-transform duration-200 ease-monjed group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                />
              </Link>
            </div>
          </motion.div>

          <ul className="divide-y divide-line border-y border-line">
            {hazardsList.map((item, idx) => {
              const accents = [
                { box: "bg-amber/12 text-amber", bar: "bg-amber", dot: "bg-amber" },
                { box: "bg-crimson/12 text-crimson", bar: "bg-crimson", dot: "bg-crimson" },
                { box: "bg-warn/12 text-warn", bar: "bg-warn", dot: "bg-warn" },
                { box: "bg-warn/12 text-warn", bar: "bg-warn", dot: "bg-warn" },
                { box: "bg-teal/12 text-teal", bar: "bg-teal", dot: "bg-teal" },
                { box: "bg-amber/12 text-amber", bar: "bg-amber", dot: "bg-amber" },
              ];
              const tone = accents[idx % accents.length];
              return (
                <motion.li
                  key={item.name}
                  initial={reduced ? false : { opacity: 0, x: 14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.38,
                    delay: reduced ? 0 : Math.min(idx * 0.055, 0.3),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group relative flex items-start gap-4 px-3 sm:px-4 py-5 transition-colors duration-200 ease-monjed hover:bg-raised/45"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute start-0 top-3 bottom-3 w-[3px] origin-center scale-y-0 rounded-full transition-transform duration-200 ease-monjed group-hover:scale-y-100 ${tone.bar}`}
                  />
                  <span
                    className={`relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ease-monjed group-hover:scale-105 ${tone.box}`}
                  >
                    {!reduced && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-xl opacity-0 group-hover:opacity-20 group-hover:animate-ping ${tone.dot}`}
                      />
                    )}
                    <item.icon size={19} strokeWidth={1.9} className="relative" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-bold text-bone group-hover:text-amber transition-colors duration-150 ease-monjed">
                      {item.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-mist leading-relaxed">
                      {item.scope}
                    </p>
                    {item.focus && (
                      <p className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-slate">
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                        />
                        <span>{item.focus}</span>
                      </p>
                    )}
                  </div>
                </motion.li>
              );
            })}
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
              {t.preparedness.heading}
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
        className="relative overflow-hidden border-b border-[#1c2b46] bg-[#0b1528] text-[#eef3fb] scroll-mt-20"
      >
        {/* Subtle ambient top signal glow */}
        {!reduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] overflow-hidden"
          >
            <div className="footer-horizon-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-sky-400/80 to-transparent" />
          </div>
        )}

        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 lg:gap-14 items-center">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-bold tracking-tight leading-[1.15] text-white">
              {t.coverage.heading}
            </h2>
            <p className="mt-4 text-base text-[#cbd5e1] leading-relaxed">
              {t.coverage.body}
            </p>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              {[
                {
                  label: t.coverage.stat1Label,
                  value: t.coverage.stat1Value,
                  icon: Sun,
                  accent: "text-amber-300",
                  dot: "bg-amber-400",
                },
                {
                  label: t.coverage.stat2Label,
                  value: t.coverage.stat2Value,
                  icon: Radio,
                  accent: "text-sky-300",
                  dot: "bg-sky-400",
                },
                {
                  label: t.coverage.stat3Label,
                  value: t.coverage.stat3Value,
                  icon: ShieldCheck,
                  accent: "text-emerald-300",
                  dot: "bg-emerald-400",
                },
              ].map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={reduced ? false : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.4,
                    delay: reduced ? 0 : 0.1 + idx * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group rounded-lg p-2 -m-2 hover:bg-white/[0.04] transition-colors duration-200 ease-monjed"
                >
                  <dt className="flex items-center gap-1.5 text-[13px] text-[#9eb0c7]">
                    <stat.icon
                      size={14}
                      className={`${stat.accent} transition-transform duration-200 ease-monjed group-hover:scale-110`}
                    />
                    <span>{stat.label}</span>
                  </dt>
                  <dd className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                      {!reduced && (
                        <span
                          className={`absolute inline-flex h-full w-full rounded-full ${stat.dot} animate-ping opacity-70`}
                          style={{ animationDelay: `${idx * 450}ms` }}
                        />
                      )}
                      <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${stat.dot}`}
                      />
                    </span>
                    <span>{stat.value}</span>
                  </dd>
                </motion.div>
              ))}
            </dl>
          </motion.div>

          <motion.figure
            initial={reduced ? false : { opacity: 0, scale: 0.96, y: 20 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: reduced ? 0 : 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden rounded-xl border border-white/15 bg-[#101c33] shadow-xl shadow-black/25"
          >
            <div className="relative overflow-hidden">
              <img
                src="/media/monjed-orbital-earth.jpg"
                alt="Regional view across the Nile Valley, Red Sea, and East African highlands"
                width={1600}
                height={900}
                loading="lazy"
                decoding="async"
                className={`w-full aspect-[16/10] object-cover block ${
                  reduced ? "" : "orbital-pan"
                }`}
              />
              {!reduced && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-sky-400/20 to-transparent orbital-scan"
                />
              )}
            </div>
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 px-4 py-3 text-[13px] text-[#cbd5e1]">
              <span>{t.coverage.captionLeft}</span>
              <span className="inline-flex items-center gap-2 font-medium text-white">
                <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                  {!reduced && (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 animate-ping opacity-75" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {t.coverage.captionRight}
              </span>
            </figcaption>
          </motion.figure>
        </div>
      </section>

      {/* CITIZEN HELP, VOLUNTEERS & FAQ: OPEN ARCHITECTURAL SPLIT */}
      <section className="bg-night">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 sm:py-24 space-y-20">
          <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-line border-y border-line">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="group py-8 md:py-10 md:pe-12 transition-colors duration-200 ease-monjed hover:bg-crimson/[0.035] rounded-lg px-2 -mx-2 md:mx-0 md:px-4"
            >
              <div className="flex items-center gap-2.5" aria-hidden="true">
                <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                  {!reduced && (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-crimson animate-ping opacity-70" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-crimson" />
                </span>
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                  className="h-1 w-10 group-hover:w-16 origin-start rounded-full bg-crimson transition-[width] duration-200 ease-monjed"
                />
              </div>
              <h2 className="mt-5 font-display text-2xl sm:text-[1.75rem] font-bold text-bone">
                {t.assist.helpHeading}
              </h2>
              <p className="mt-3 text-base text-mist leading-relaxed">
                {t.assist.helpBody}
              </p>
              <Link
                to="/help"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-crimson hover:underline"
              >
                <span>{t.assist.helpCta}</span>
                <ArrowRight
                  size={15}
                  className="rtl:rotate-180 transition-transform duration-200 ease-monjed group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                />
              </Link>
            </motion.div>

            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, delay: reduced ? 0 : 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="group py-8 md:py-10 md:ps-12 transition-colors duration-200 ease-monjed hover:bg-teal/[0.035] rounded-lg px-2 -mx-2 md:mx-0 md:px-4"
            >
              <div className="flex items-center gap-2.5" aria-hidden="true">
                <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                  {!reduced && (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-teal animate-ping opacity-70" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-teal" />
                </span>
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="h-1 w-10 group-hover:w-16 origin-start rounded-full bg-teal transition-[width] duration-200 ease-monjed"
                />
              </div>
              <h2 className="mt-5 font-display text-2xl sm:text-[1.75rem] font-bold text-bone">
                {t.assist.volHeading}
              </h2>
              <p className="mt-3 text-base text-mist leading-relaxed">
                {t.assist.volBody}
              </p>
              <Link
                to="/volunteer"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
              >
                <span>{t.assist.volCta}</span>
                <ArrowRight
                  size={15}
                  className="rtl:rotate-180 transition-transform duration-200 ease-monjed group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                />
              </Link>
            </motion.div>
          </div>

          {/* Practical FAQ with smooth Framer Motion accordion & scroll reveal */}
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-bone">
              {t.faq.heading}
            </h2>
            <div className="mt-7 divide-y divide-line border-y border-line">
              {t.faq.items.map((item, i) => {
                const on = faqOpen === i;
                const num = String(i + 1).padStart(2, "0");
                return (
                  <motion.div
                    key={item.q}
                    initial={reduced ? false : { opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.35,
                      delay: reduced ? 0 : Math.min(i * 0.045, 0.28),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className={`transition-colors duration-200 ease-monjed ${
                      on ? "bg-panel/65" : "hover:bg-panel/35"
                    }`}
                  >
                    <button
                      type="button"
                      className="group flex w-full items-center justify-between gap-4 px-3 sm:px-4 py-4.5 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 rounded-lg"
                      onClick={() => setFaqOpen(on ? -1 : i)}
                      aria-expanded={on}
                    >
                      <span className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-colors duration-200 ease-monjed ${
                            on
                              ? "bg-amber text-white"
                              : "bg-raised text-slate group-hover:text-bone"
                          }`}
                        >
                          {num}
                        </span>
                        <span
                          className={`text-base font-semibold transition-colors duration-200 ease-monjed ${
                            on ? "text-amber" : "text-bone group-hover:text-amber"
                          }`}
                        >
                          {item.q}
                        </span>
                      </span>
                      <motion.span
                        animate={{ rotate: on ? 180 : 0 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ease-monjed ${
                          on
                            ? "bg-amber/15 text-amber"
                            : "text-slate group-hover:bg-raised group-hover:text-bone"
                        }`}
                      >
                        <ChevronDown size={17} />
                      </motion.span>
                    </button>

                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.div
                          key="faq-body"
                          initial={
                            reduced
                              ? { opacity: 1 }
                              : { height: 0, opacity: 0 }
                          }
                          animate={{ height: "auto", opacity: 1 }}
                          exit={
                            reduced
                              ? { opacity: 0 }
                              : { height: 0, opacity: 0 }
                          }
                          transition={{
                            duration: 0.28,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="overflow-hidden"
                        >
                          <motion.p
                            initial={reduced ? false : { y: -6, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={reduced ? undefined : { y: -4, opacity: 0 }}
                            transition={{
                              duration: 0.22,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="ps-[3.4rem] pe-4 sm:pe-6 pb-5 pt-0.5 text-sm leading-relaxed text-mist"
                          >
                            {item.a}
                          </motion.p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ANIMATED INSTITUTIONAL FOOTER */}
      <footer className="relative overflow-hidden border-t border-line bg-panel">
        {/* Animated top telemetry horizon light sweep */}
        {!reduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden"
          >
            <div className="footer-horizon-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-amber to-transparent" />
          </div>
        )}

        {/* Calm drifting seismic/coastal horizon contour ribbon */}
        <div
          aria-hidden="true"
          dir="ltr"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 overflow-hidden opacity-[0.14] dark:opacity-[0.16]"
        >
          <div
            className={`flex w-[200%] h-full ${reduced ? "" : "footer-wave-drift"}`}
          >
            {[0, 1].map((idx) => (
              <svg
                key={idx}
                viewBox="0 0 1200 120"
                preserveAspectRatio="none"
                className="w-1/2 h-full shrink-0"
              >
                <path
                  d="M0,78 C150,42 300,104 450,70 C600,36 750,98 900,66 C1050,38 1125,84 1200,78"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="text-amber"
                />
                <path
                  d="M0,96 C180,68 320,114 500,88 C680,62 840,108 1020,84 C1110,72 1160,90 1200,96"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  className="text-teal"
                />
              </svg>
            ))}
          </div>
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 py-12">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6"
          >
            <div>
              <div className="relative inline-flex items-center">
                {!reduced && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -start-1.5 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full border border-amber/35 animate-ping opacity-35"
                  />
                )}
                <MonjedLogo size="md" tone="inherit" className="text-bone" />
              </div>
              <p className="mt-3 max-w-sm text-sm text-slate leading-relaxed">
                {t.footer.tagline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm font-medium text-mist">
              {[
                { to: mapTo, state: mapState, label: t.nav.liveHazardMap },
                { to: "/about", label: t.nav.about },
                { to: "/volunteer", label: t.nav.volunteers },
                { to: "/help", label: t.nav.requestHelp },
                { to: "/contact", label: t.nav.contact },
              ].map((item, idx) => (
                <motion.div
                  key={item.to}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.35,
                    delay: reduced ? 0 : 0.06 + idx * 0.045,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <Link
                    to={item.to}
                    state={item.state}
                    className="group relative inline-flex py-1 hover:text-amber transition-[color,transform] duration-150 ease-monjed hover:-translate-y-0.5"
                  >
                    <span>{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] origin-start scale-x-0 rounded-full bg-amber transition-transform duration-200 ease-monjed group-hover:scale-x-100"
                    />
                  </Link>
                </motion.div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, delay: reduced ? 0 : 0.14 }}
            className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-slate"
          >
            <span className="inline-flex items-center gap-2">
              <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                {!reduced && (
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#10b981] animate-ping opacity-70" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10b981]" />
              </span>
              {t.footer.bottomLeft}
            </span>

            <div className="flex items-center gap-4">
              <span>{t.footer.bottomRight}</span>
              <a
                href="#top"
                aria-label="Back to top"
                className="group inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-night/40 text-mist hover:border-amber/60 hover:text-amber transition-[color,border-color,transform] duration-150 ease-monjed hover:-translate-y-0.5"
              >
                <ArrowUp
                  size={14}
                  className="transition-transform duration-150 ease-monjed group-hover:-translate-y-0.5"
                />
              </a>
            </div>
          </motion.div>
        </div>
      </footer>
    </div>
  );
}
