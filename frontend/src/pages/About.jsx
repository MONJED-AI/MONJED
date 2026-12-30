import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  CloudLightning,
  Globe2,
  Mountain,
  Radio,
  ShieldCheck,
  Sun,
  ThermometerSun,
  Users,
  Waves,
} from "lucide-react";
import MonjedLogo from "../components/MonjedLogo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import LanguageSwitcher from "../components/LanguageSwitcher.jsx";
import RiskBadge from "../components/ui/RiskBadge.jsx";
import { useAuth } from "../lib/auth.jsx";

const SCENES = [
  { id: "scene-cover", label: "Africa watch" },
  { id: "scene-stations", label: "Off-grid stations" },
  { id: "scene-engines", label: "Separate hazards" },
  { id: "scene-response", label: "Alerts to rescue" },
  { id: "scene-action", label: "Take action" },
];

const HAZARD_TRACKS = [
  {
    name: "River and flash floods",
    icon: Waves,
    level: "high",
    metric: "68 mm / 24h",
    note: "Rainfall accumulation and rising waterways scored on a dedicated flood scale.",
    barPct: 78,
    color: "#1d4ed8",
  },
  {
    name: "Earthquakes and tremors",
    icon: Activity,
    level: "low",
    metric: "M2.8 · 180 km",
    note: "Regional ground motion stays isolated from weather so instructions never conflict.",
    barPct: 18,
    color: "#b91c3c",
  },
  {
    name: "Severe storms and squalls",
    icon: CloudLightning,
    level: "medium",
    metric: "64 km/h gusts",
    note: "Tracks moving storm corridors across inland valleys and coastal cities.",
    barPct: 54,
    color: "#a14908",
  },
  {
    name: "Extreme heat advisories",
    icon: ThermometerSun,
    level: "medium",
    metric: "41°C peak",
    note: "Flags midday heat stress with hydration and cooling steps for vulnerable residents.",
    barPct: 61,
    color: "#a14908",
  },
  {
    name: "Landslides and slopes",
    icon: Mountain,
    level: "low",
    metric: "Stable ridge",
    note: "Monitors prolonged saturation over steep mountain roads and hillside settlements.",
    barPct: 24,
    color: "#0f766e",
  },
];

const LANGUAGE_CARDS = [
  {
    lang: "English",
    dir: "ltr",
    code: "en",
    text: "Flood warning: Move to higher ground now. Do not cross moving water.",
  },
  {
    lang: "العربية",
    dir: "rtl",
    code: "ar",
    text: "تحذير من فيضان: انتقل إلى أرض مرتفعة فوراً. لا تعبر المياه الجارية.",
  },
  {
    lang: "Français",
    dir: "ltr",
    code: "fr",
    text: "Alerte inondation : rejoignez un terrain élevé immédiatement.",
  },
  {
    lang: "Kiswahili",
    dir: "ltr",
    code: "sw",
    text: "Onyo la mafuriko: Hamia sehemu ya juu mara moja.",
  },
];

function SceneCover({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.06, 1.16]);
  const gridY = useTransform(scrollYProgress, [0, 1], ["0%", "-10%"]);
  const titleY = useTransform(scrollYProgress, [0, 1], ["0%", "-26%"]);
  const titleOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0.12]);
  const ridgeY = useTransform(scrollYProgress, [0, 1], ["0%", "-20%"]);

  return (
    <section
      id="scene-cover"
      ref={ref}
      className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[#071122] text-white"
    >
      {/* Layer 0: Far Orbital Satellite Backdrop */}
      <motion.div
        aria-hidden="true"
        style={reduced ? undefined : { y: bgY, scale: bgScale }}
        className="pointer-events-none absolute inset-0"
      >
        <img
          src="/media/monjed-orbital-earth.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-55"
          decoding="async"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_75%_at_50%_38%,rgba(12,30,62,0.28)_0%,rgba(7,17,34,0.82)_72%,#071122_100%)]" />
      </motion.div>

      {/* Layer 1: Mid-Plane Continental Latitude Arcs & Station Beacons */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={reduced ? undefined : { y: gridY }}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <defs>
          <linearGradient id="arcGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0" />
            <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-80 620 Q 720 340 1520 560"
          fill="none"
          stroke="url(#arcGlow)"
          strokeWidth="1.5"
        />
        <path
          d="M-80 700 Q 720 430 1520 650"
          fill="none"
          stroke="url(#arcGlow)"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
        {[
          { cx: 340, cy: 485, label: "Casablanca" },
          { cx: 615, cy: 432, label: "Cairo" },
          { cx: 880, cy: 495, label: "Addis Ababa" },
          { cx: 990, cy: 560, label: "Nairobi" },
          { cx: 470, cy: 575, label: "Lagos" },
        ].map((pt) => (
          <g key={pt.label}>
            <circle cx={pt.cx} cy={pt.cy} r="10" fill="#2dd4bf" fillOpacity="0.16" />
            <circle cx={pt.cx} cy={pt.cy} r="3.5" fill="#2dd4bf" />
          </g>
        ))}
      </motion.svg>

      {/* Layer 2: Monumental Title Sandwiched Between Background and Foreground Ridge */}
      <motion.div
        style={reduced ? undefined : { y: titleY, opacity: titleOpacity }}
        className="relative z-10 mx-auto max-w-6xl w-full px-5 sm:px-8 pt-24 sm:pt-32 lg:pt-36"
      >
        <p className="text-sm font-semibold text-[#93c5fd]">
          MONJED · Continental Early Warning Story
        </p>
        <h1 className="mt-4 font-display text-[2.75rem] sm:text-[4.25rem] lg:text-[5.25rem] font-bold leading-[0.98] tracking-[-0.035em] text-white max-w-4xl">
          Before the water rises, the warning arrives.
        </h1>
        <p className="mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-[#cbd5e1]">
          Follow how a single environmental reading crosses off-grid field
          stations, independent hazard engines, and four languages to reach
          families and local responders across all 54 African nations.
        </p>
      </motion.div>

      {/* Layer 3: Foreground Topographic Ridge Silhouette Overlapping Bottom of Title */}
      <motion.div
        aria-hidden="true"
        style={reduced ? undefined : { y: ridgeY }}
        className="pointer-events-none relative z-20 w-full mt-auto pt-12"
      >
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="block w-full h-[120px] sm:h-[170px]"
        >
          <path
            d="M0 135 L180 98 L360 128 L570 66 L790 118 L1020 52 L1240 104 L1440 72 L1440 220 L0 220 Z"
            fill="#0b172d"
            fillOpacity="0.82"
          />
          <path
            d="M0 175 L240 132 L490 162 L760 104 L1060 154 L1290 118 L1440 142 L1440 220 L0 220 Z"
            fill="var(--color-night)"
          />
        </svg>

        <div className="absolute bottom-6 inset-x-0 flex justify-center">
          <a
            href="#scene-stations"
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-line bg-panel/92 backdrop-blur-md px-4 py-2 text-[13px] font-semibold text-bone shadow-sm hover:border-amber transition-colors duration-150 ease-monjed"
          >
            Scroll to explore the 5-stage journey
            <ArrowDown size={14} className="text-amber" />
          </a>
        </div>
      </motion.div>
    </section>
  );
}

function SceneStations({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const mediaY = useTransform(scrollYProgress, [0, 1], [32, -32]);
  const wavesY = useTransform(scrollYProgress, [0, 1], [54, -54]);

  return (
    <section
      id="scene-stations"
      ref={ref}
      className="relative overflow-hidden border-b border-line bg-night py-20 sm:py-28 lg:py-36 scroll-mt-20"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8 grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        <div className="lg:col-span-5">
          <p className="text-[13px] font-semibold text-amber tabular-nums">
            02 / 05 · Field resilience
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-bone">
            Solar-backed stations keep watching when the grid fails.
          </h2>
          <p className="mt-4 text-base text-mist leading-relaxed">
            Severe storms and flash floods regularly cut neighborhood power and
            silence mobile towers right when rivers crest. MONJED field stations
            run on solar storage and transmit authenticated long-range radio
            readings over kilometer-scale hops, keeping local warning telemetry
            flowing off the grid.
          </p>

          <dl className="mt-8 grid grid-cols-2 gap-5 border-t border-line pt-6">
            <div>
              <dt className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate">
                <Sun size={14} className="text-amber" /> Power autonomy
              </dt>
              <dd className="mt-1 text-base font-bold text-bone">
                Solar + battery reserve
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate">
                <Radio size={14} className="text-teal" /> Telemetry link
              </dt>
              <dd className="mt-1 text-base font-bold text-bone">
                Off-grid LoRa relay
              </dd>
            </div>
          </dl>
        </div>

        {/* 2.5D Layered Hardware Stage */}
        <div className="relative lg:col-span-7">
          {/* Midground Floating Radio Wave Contours */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 640 420"
            style={reduced ? undefined : { y: wavesY }}
            className="pointer-events-none absolute -inset-6 h-[calc(100%+3rem)] w-[calc(100%+3rem)] text-amber/30 dark:text-amber/35"
          >
            <circle cx="520" cy="90" r="56" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 6" />
            <circle cx="520" cy="90" r="102" fill="none" stroke="currentColor" strokeWidth="1.25" strokeOpacity="0.6" />
            <circle cx="520" cy="90" r="154" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.35" />
          </motion.svg>

          <motion.figure
            style={reduced ? undefined : { y: mediaY }}
            className="relative z-10 overflow-hidden rounded-2xl border border-line bg-panel shadow-md"
          >
            <img
              src="/media/monjed-hardware-studio.jpg"
              alt="MONJED solar-backed off-grid weather and water-level field sensor unit"
              width={1400}
              height={900}
              loading="lazy"
              decoding="async"
              className="w-full aspect-[16/10] object-cover block"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3.5 text-[13px] text-slate">
              <span>Authenticated off-grid sensor relay</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal">
                <ShieldCheck size={14} /> Tamper-verified frames
              </span>
            </figcaption>
          </motion.figure>
        </div>
      </div>
    </section>
  );
}

function SceneEngines({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const leftShift = useTransform(scrollYProgress, [0, 1], [24, -24]);
  const rightShift = useTransform(scrollYProgress, [0, 1], [-18, 18]);

  return (
    <section
      id="scene-engines"
      ref={ref}
      className="relative overflow-hidden border-b border-line bg-panel py-20 sm:py-28 lg:py-36 scroll-mt-20"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-[13px] font-semibold text-amber tabular-nums">
            03 / 05 · Separate risk engines
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-bone">
            Five hazards evaluated on independent axes, never averaged.
          </h2>
          <p className="mt-4 text-base text-mist leading-relaxed">
            A rising river during calm seismic conditions requires a completely
            different public action than a tremor during dry weather. MONJED
            keeps every hazard track separate and encodes severity using color,
            distinct symbols, and plain words.
          </p>
        </div>

        {/* Multi-Plane Subtractive Depth Tracks */}
        <div className="mt-12 divide-y divide-line border-y border-line">
          {HAZARD_TRACKS.map((track, idx) => {
            const Icon = track.icon;
            const shift = idx % 2 === 0 ? leftShift : rightShift;
            return (
              <motion.div
                key={track.name}
                style={reduced ? undefined : { x: shift }}
                className="grid grid-cols-1 md:grid-cols-[1.15fr_0.9fr_1.15fr] gap-4 md:gap-8 items-center py-5"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-raised text-amber">
                    <Icon size={19} strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-bone">
                      {track.name}
                    </h3>
                    <p className="text-[13px] text-slate tabular-nums">
                      {track.metric}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${track.barPct}%`,
                        backgroundColor: track.color,
                      }}
                    />
                  </div>
                  <RiskBadge level={track.level} />
                </div>

                <p className="text-sm text-mist leading-relaxed">{track.note}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SceneResponse({ reduced }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const layerSlow = useTransform(scrollYProgress, [0, 1], [34, -34]);
  const layerFast = useTransform(scrollYProgress, [0, 1], [58, -58]);

  return (
    <section
      id="scene-response"
      ref={ref}
      className="relative overflow-hidden border-b border-line bg-night py-20 sm:py-28 lg:py-36 scroll-mt-20"
    >
      {/* Subtle Background Route Grid Parallax */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 1200 600"
        style={reduced ? undefined : { y: layerSlow }}
        className="pointer-events-none absolute right-0 top-12 w-full max-w-4xl opacity-25 dark:opacity-20 text-amber"
      >
        <path
          d="M60 480 C 260 390, 390 220, 620 260 S 940 160, 1140 90"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="6 8"
        />
        <path
          d="M120 540 C 360 450, 520 340, 780 370 S 1020 260, 1160 210"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      </motion.svg>

      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <p className="text-[13px] font-semibold text-amber tabular-nums">
            04 / 05 · Warning to ground rescue
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-bone">
            Plain language for every household, coordinated help on the street.
          </h2>
          <p className="mt-4 text-base text-mist leading-relaxed">
            When an alert fires, instructions go out in English, Arabic, French,
            and Swahili with natural voice broadcasts and accessibility formats.
            Residents who cannot evacuate alone send a help request without
            signing in, routing directly to verified neighborhood volunteers and
            field rescue units.
          </p>

          <ul className="mt-8 space-y-4 border-t border-line pt-6 text-sm text-mist">
            <li className="flex items-start gap-3">
              <Globe2 size={18} className="mt-0.5 shrink-0 text-amber" />
              <span>
                <strong className="text-bone">Four-language bulletins:</strong>{" "}
                Written and spoken warnings with clear urgency and immediate steps.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Users size={18} className="mt-0.5 shrink-0 text-teal" />
              <span>
                <strong className="text-bone">Verified local volunteers:</strong>{" "}
                Matched by zone, vehicle capacity, and medical or mobility skills.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Bot size={18} className="mt-0.5 shrink-0 text-amber" />
              <span>
                <strong className="text-bone">Rescue robot telemetry:</strong>{" "}
                Operations digital twin tracks impassable streets and victim coordinates.
              </span>
            </li>
          </ul>
        </div>

        {/* Staggered 2.5D Multi-Language Alert Stack */}
        <motion.div
          style={reduced ? undefined : { y: layerFast }}
          className="lg:col-span-7 grid sm:grid-cols-2 gap-4"
        >
          {LANGUAGE_CARDS.map((card) => (
            <article
              key={card.lang}
              className="rounded-xl border border-line bg-panel p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                <span className="text-[13px] font-semibold text-amber">
                  {card.lang}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-teal">
                  <CheckCircle2 size={13} /> Voice ready
                </span>
              </div>
              <p
                dir={card.dir}
                lang={card.code}
                className="mt-3.5 text-base font-medium leading-relaxed text-bone"
              >
                {card.text}
              </p>
            </article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function SceneFinale({ mapTo, mapState }) {
  return (
    <section
      id="scene-action"
      className="relative overflow-hidden bg-[#081326] text-white py-24 sm:py-32 scroll-mt-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_100%,rgba(29,78,216,0.34)_0%,rgba(8,19,38,0.92)_68%,#081326_100%)]"
      />

      <div className="relative z-10 mx-auto max-w-4xl px-5 sm:px-8 text-center">
        <p className="text-[13px] font-semibold text-[#93c5fd] tabular-nums">
          05 / 05 · Ready across Africa
        </p>
        <h2 className="mt-4 font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.06] text-white">
          Every minute of warning is a life given time to move.
        </h2>
        <p className="mt-5 mx-auto max-w-2xl text-base sm:text-lg text-[#cbd5e1] leading-relaxed">
          Inspect live weather and seismic conditions across all 54 African
          nations, volunteer in your neighborhood, or request emergency
          assistance immediately.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link
            to={mapTo}
            state={mapState}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] px-6 py-3.5 text-sm font-semibold text-white transition-[background-color,transform] duration-150 ease-monjed active:scale-[0.98]"
          >
            Open Live Hazard Map <ArrowRight size={16} />
          </Link>

          <Link
            to="/help"
            className="inline-flex items-center gap-2.5 rounded-lg bg-red-600 hover:bg-red-700 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-red-600/25 transition-[background-color,transform] duration-150 ease-monjed active:scale-[0.98]"
          >
            <span
              className="relative flex h-3 w-3 items-center justify-center"
              aria-hidden="true"
            >
              <span className="sos-wave-outer absolute inline-flex h-full w-full rounded-full bg-white/80" />
              <span className="sos-wave-inner absolute inline-flex h-full w-full rounded-full bg-white/90" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
            Request Emergency Help
          </Link>

          <Link
            to="/volunteer"
            className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 hover:bg-white/12 px-5 py-3.5 text-sm font-semibold text-white transition-colors duration-150 ease-monjed"
          >
            Join as a Volunteer
          </Link>
        </div>

        <div className="mt-16 pt-8 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#9eb0c7]">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-white hover:underline"
          >
            <ArrowLeft size={14} /> Return to MONJED home
          </Link>
          <Link to="/contact" className="hover:text-white transition-colors">
            Partner or contact operations
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function AboutPage() {
  const { isSignedIn } = useAuth();
  const reduced = useReducedMotion();
  const [showChrome, setShowChrome] = useState(false);

  const mapTo = isSignedIn ? "/map" : "/login";
  const mapState = isSignedIn ? undefined : { from: "/map" };

  // Zero top chrome at p = 0; floating story bar reveals gently once the reader scrolls
  useEffect(() => {
    const onScroll = () => setShowChrome(window.scrollY > 48);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-night text-bone overflow-x-clip">
      <header
        aria-label="Story navigation"
        className={`fixed top-0 inset-x-0 z-40 border-b border-line bg-panel/95 backdrop-blur-md transition-[opacity,transform] duration-200 ease-monjed ${
          showChrome
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-full pointer-events-none"
        }`}
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0 text-bone" aria-label="MONJED home">
            <MonjedLogo size="sm" tone="inherit" />
          </Link>

          <nav className="hidden md:flex items-center gap-5 text-[13px] font-medium text-mist">
            {SCENES.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="hover:text-amber transition-colors duration-150 ease-monjed"
              >
                {s.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link
              to={mapTo}
              state={mapState}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-amber-bright transition-colors duration-150 ease-monjed"
            >
              Live Map <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <SceneCover reduced={Boolean(reduced)} />
        <SceneStations reduced={Boolean(reduced)} />
        <SceneEngines reduced={Boolean(reduced)} />
        <SceneResponse reduced={Boolean(reduced)} />
        <SceneFinale mapTo={mapTo} mapState={mapState} />
      </main>
    </div>
  );
}
