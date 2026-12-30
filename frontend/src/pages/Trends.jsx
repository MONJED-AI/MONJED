import { useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Waves,
  Mountain,
  Droplets,
  Split,
  TrendingUp,
  ArrowRight,
  Activity,
} from "lucide-react";
import RiskBadge from "../components/ui/RiskBadge.jsx";
import ExportReportMenu from "../components/ui/ExportReportMenu.jsx";
import ZoneComparisonPanel from "../components/dashboard/ZoneComparisonPanel.jsx";
import { KENYA_TRENDS } from "../data/mockRisk.js";
import { dashboardRisks } from "../lib/api.js";
import {
  exportToCSV,
  exportToJSON,
  printOperationsReport,
} from "../lib/exportReport.js";

function levelFromScore(score) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

const HOVER_COLOR = "#0f766e";
const SAMPLE_BANNER =
  "Showing sample trends. Connect the database or run the pipeline for live /dashboard/risks snapshots.";

function buildTrendsFromSnapshots(snapshots) {
  if (!Array.isArray(snapshots) || snapshots.length === 0) return [];

  const byDay = new Map();

  for (const snap of snapshots) {
    const raw =
      snap?.created_at || snap?.evaluated_at || snap?.timestamp || null;
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    const key = d.toISOString().slice(0, 10);
    if (!byDay.has(key)) {
      byDay.set(key, {
        day: key,
        label: d.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        floodScore: 0,
        quakeScore: 0,
        rainfall: 0,
        _hasFlood: false,
        _hasQuake: false,
      });
    }
    const row = byDay.get(key);
    const score = Number(snap.risk_score);
    if (!Number.isFinite(score)) continue;
    const hazard = String(snap.hazard || "").toLowerCase();
    if (hazard.includes("flood")) {
      row.floodScore = Math.max(row.floodScore, score);
      row._hasFlood = true;
      const rain =
        snap.rainfall_24h_mm ??
        snap.rainfall ??
        snap.inputs?.rainfall_24h_mm;
      if (rain != null && Number.isFinite(Number(rain))) {
        row.rainfall = Math.max(row.rainfall, Number(rain));
      }
    } else if (hazard.includes("earthquake") || hazard.includes("quake")) {
      row.quakeScore = Math.max(row.quakeScore, score);
      row._hasQuake = true;
    }
  }

  let series = [...byDay.values()]
    .map((entry) => {
      const rest = { ...entry };
      delete rest._hasFlood;
      delete rest._hasQuake;
      return rest;
    })
    .sort((a, b) => String(a.day).localeCompare(String(b.day)));

  if (series.length < 2) {
    const floods = snapshots
      .filter((s) => String(s.hazard || "").toLowerCase().includes("flood"))
      .slice(0, 30)
      .reverse();
    const quakes = snapshots
      .filter((s) => {
        const h = String(s.hazard || "").toLowerCase();
        return h.includes("earthquake") || h.includes("quake");
      })
      .slice(0, 30)
      .reverse();
    const n = Math.max(floods.length, quakes.length, 1);
    series = Array.from({ length: n }, (_, i) => {
      const f = floods[i];
      const q = quakes[i];
      const raw = f?.created_at || q?.created_at || null;
      const d = raw ? new Date(raw) : new Date();
      return {
        day: i + 1,
        label: Number.isNaN(d.getTime())
          ? `#${i + 1}`
          : d.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            }),
        floodScore: Number(f?.risk_score) || 0,
        quakeScore: Number(q?.risk_score) || 0,
        rainfall: Number(f?.rainfall_24h_mm ?? f?.rainfall) || 0,
      };
    });
  }

  return series;
}

function ScoreSummary({ score, label, color, Icon }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, score) / 100) * c;
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-20 w-20 shrink-0">
        <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            className="text-line"
          />
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-300 ease-monjed"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Icon size={13} style={{ color }} strokeWidth={1.9} />
          <span className="mt-0.5 font-display text-lg font-bold tabular-nums text-bone">
            {Math.round(score)}
          </span>
        </div>
      </div>
      <div>
        <p className="text-[13px] font-medium text-slate">{label}</p>
        <div className="mt-1.5">
          <RiskBadge level={levelFromScore(score)} />
        </div>
      </div>
    </div>
  );
}

/**
 * Subtractive SVG chart: no enclosing card, direct end-of-line labels,
 * hairline reference grid, and IBM Plex Sans tabular numerals.
 */
function SubtractiveChart({
  series,
  lines,
  yMax,
  yTicks,
  selectedDay,
  onSelect,
  height = 248,
  showThresholds = false,
  unit = "",
}) {
  const uid = useId().replace(/:/g, "");
  const [hoverIdx, setHoverIdx] = useState(null);
  const W = 720;
  const H = height;
  const pad = { t: 18, r: 96, b: 32, l: 38 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const n = series.length;
  const xAt = (i) => pad.l + (i / Math.max(1, n - 1)) * innerW;
  const yAt = (v) => pad.t + innerH - (v / yMax) * innerH;
  const selectedIdx = series.findIndex((d) => d.day === selectedDay);
  const colW = innerW / Math.max(1, n);

  function pathFor(key) {
    return series
      .map((d, i) => `${i === 0 ? "M" : "L"} ${xAt(i)} ${yAt(d[key])}`)
      .join(" ");
  }

  function areaFor(key) {
    const line = pathFor(key);
    return `${line} L ${xAt(n - 1)} ${yAt(0)} L ${xAt(0)} ${yAt(0)} Z`;
  }

  const labelIdx = [
    0,
    Math.floor((n - 1) / 3),
    Math.floor(((n - 1) * 2) / 3),
    n - 1,
  ].filter((i, idx, arr) => i >= 0 && i < n && arr.indexOf(i) === idx);

  const activeIdx = hoverIdx != null ? hoverIdx : selectedIdx >= 0 ? selectedIdx : n - 1;
  const activePoint = series[activeIdx];
  const lastPoint = series[n - 1];

  // Prevent overlapping direct labels on the right edge
  const endLabels = lines
    .map((line) => {
      const val = Number(lastPoint?.[line.key] ?? 0);
      return {
        ...line,
        val,
        rawY: yAt(val),
      };
    })
    .sort((a, b) => a.rawY - b.rawY);

  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].rawY - endLabels[i - 1].rawY < 18) {
      endLabels[i].rawY = endLabels[i - 1].rawY + 18;
    }
  }

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img">
        <defs>
          {lines.map((line) => (
            <linearGradient
              key={`g-${line.key}`}
              id={`${uid}-${line.key}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={line.color} stopOpacity="0.16" />
              <stop offset="100%" stopColor={line.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>

        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={yAt(tick)}
              y2={yAt(tick)}
              stroke="currentColor"
              className="text-line"
              strokeOpacity="0.6"
              strokeWidth="1"
            />
            <text
              x={pad.l - 8}
              y={yAt(tick) + 4}
              textAnchor="end"
              className="fill-slate"
              style={{
                fontSize: 12,
                fontFamily: "var(--font-sans)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {tick}
            </text>
          </g>
        ))}

        {showThresholds &&
          [
            { v: 40, label: "Medium" },
            { v: 70, label: "High" },
          ].map((t) => (
            <g key={t.v}>
              <line
                x1={pad.l}
                x2={W - pad.r}
                y1={yAt(t.v)}
                y2={yAt(t.v)}
                stroke="currentColor"
                className="text-muted"
                strokeOpacity="0.65"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              <text
                x={pad.l + 4}
                y={yAt(t.v) - 4}
                textAnchor="start"
                className="fill-muted"
                style={{ fontSize: 11, fontFamily: "var(--font-sans)" }}
              >
                {t.label}
              </text>
            </g>
          ))}

        {activeIdx >= 0 && (
          <line
            x1={xAt(activeIdx)}
            x2={xAt(activeIdx)}
            y1={pad.t}
            y2={pad.t + innerH}
            stroke={hoverIdx != null ? HOVER_COLOR : "currentColor"}
            className={hoverIdx != null ? "" : "text-line"}
            strokeOpacity="0.7"
            strokeWidth="1.25"
            strokeDasharray="2 3"
          />
        )}

        {lines.map((line) => (
          <g key={line.key}>
            <path d={areaFor(line.key)} fill={`url(#${uid}-${line.key})`} />
            <path
              d={pathFor(line.key)}
              fill="none"
              stroke={line.color}
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        ))}

        {/* Direct end-of-line value labels */}
        {endLabels.map((lbl) => (
          <text
            key={`lbl-${lbl.key}`}
            x={W - pad.r + 10}
            y={lbl.rawY + 4}
            textAnchor="start"
            fill={lbl.color}
            style={{
              fontSize: 12,
              fontWeight: 600,
              fontFamily: "var(--font-sans)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {lbl.name} {Math.round(lbl.val)}
            {unit}
          </text>
        ))}

        {labelIdx.map((i) => (
          <text
            key={`${series[i].day}-${i}`}
            x={xAt(i)}
            y={H - 8}
            textAnchor="middle"
            className="fill-slate"
            style={{
              fontSize: 12,
              fontFamily: "var(--font-sans)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {series[i].label}
          </text>
        ))}

        {series.map((d, i) => (
          <rect
            key={`${d.day}-${i}`}
            x={xAt(i) - colW / 2}
            y={pad.t}
            width={colW}
            height={innerH}
            fill="transparent"
            className="cursor-pointer"
            onClick={() => onSelect(d.day)}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <title>
              {d.label}
              {lines
                .map((l) => ` · ${l.name} ${Number(d[l.key]).toFixed(1)}${unit}`)
                .join("")}
            </title>
          </rect>
        ))}

        {activeIdx >= 0 &&
          activePoint &&
          lines.map((line) => (
            <circle
              key={`pt-${line.key}`}
              cx={xAt(activeIdx)}
              cy={yAt(activePoint[line.key])}
              r="4.5"
              fill={line.color}
              stroke="var(--color-night)"
              strokeWidth="2"
            />
          ))}
      </svg>
    </div>
  );
}

export default function TrendsPage() {
  const [series, setSeries] = useState(KENYA_TRENDS);
  const [usingSample, setUsingSample] = useState(true);
  const [selectedDay, setSelectedDay] = useState(
    KENYA_TRENDS[KENYA_TRENDS.length - 1].day
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const snaps = await dashboardRisks({ limit: 100 });
        if (cancelled) return;
        const live = buildTrendsFromSnapshots(snaps);
        if (live.length > 0) {
          setSeries(live);
          setUsingSample(false);
          setSelectedDay(live[live.length - 1].day);
        } else {
          setSeries(KENYA_TRENDS);
          setUsingSample(true);
          setSelectedDay(KENYA_TRENDS[KENYA_TRENDS.length - 1].day);
        }
      } catch {
        if (cancelled) return;
        setSeries(KENYA_TRENDS);
        setUsingSample(true);
        setSelectedDay(KENYA_TRENDS[KENYA_TRENDS.length - 1].day);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = useMemo(
    () => series.find((d) => d.day === selectedDay) ?? series.at(-1),
    [selectedDay, series]
  );

  const first = series[0];
  const last = series[series.length - 1];
  const rainValues = series.map((d) => Number(d.rainfall) || 0);
  const maxRainRaw = Math.max(1, ...rainValues);
  const maxRain = Math.ceil(maxRainRaw / 5) * 5 || 5;

  const crossedMedium = series.find((d) => d.floodScore >= 40);
  const crossedHigh = series.find((d) => d.floodScore >= 70);
  const floodDelta = (last?.floodScore || 0) - (first?.floodScore || 0);
  const rainDelta = (last?.rainfall || 0) - (first?.rainfall || 0);
  const quakeDelta = (last?.quakeScore || 0) - (first?.quakeScore || 0);
  const avgFlood =
    series.reduce((s, d) => s + d.floodScore, 0) / Math.max(1, series.length);
  const daysHigh = series.filter((d) => d.floodScore >= 70).length;
  const windowLabel = usingSample
    ? "30-day window"
    : `${series.length} live snapshot${series.length === 1 ? "" : "s"}`;

  const moments = [
    crossedMedium && {
      day: crossedMedium.label,
      t: "Flood crossed medium",
      d: `Score ${Math.round(crossedMedium.floodScore)} with rainfall at ${crossedMedium.rainfall} mm.`,
    },
    crossedHigh && {
      day: crossedHigh.label,
      t: "Flood crossed high",
      d: `Engine reached ${Math.round(crossedHigh.floodScore)}. Earthquake stayed on its own axis.`,
    },
    last && {
      day: last.label,
      t: usingSample ? "Today: still two separate axes" : "Latest snapshot",
      d: `Flood ${Math.round(last.floodScore)} · Earthquake ${Math.round(last.quakeScore)}. Never blended.`,
    },
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-8 pb-16">
      {usingSample && (
        <p className="mb-6 border-l-2 border-amber pl-3.5 py-1 text-sm text-mist">
          {SAMPLE_BANNER}
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-line">
        <div className="max-w-2xl">
          <p className="text-[13px] font-medium text-amber">
            Kenya · {windowLabel}
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold leading-tight text-bone">
            Hazard trends on separate axes
          </h1>
          <p className="mt-2.5 text-base text-slate leading-relaxed">
            Flood climbs with rainfall across the window while earthquake stays
            independent. Click any point on either chart to inspect that day.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ExportReportMenu
            label="Export trends"
            onExportCSV={() => {
              const dateTag = new Date().toISOString().slice(0, 10);
              exportToCSV(
                `monjed-trends-${dateTag}.csv`,
                [
                  { key: "label", label: "Day" },
                  { key: "floodScore", label: "Flood Score" },
                  { key: "quakeScore", label: "Earthquake Score" },
                  { key: "rainfall", label: "Rainfall (mm)" },
                ],
                series
              );
            }}
            onExportJSON={() => {
              const dateTag = new Date().toISOString().slice(0, 10);
              exportToJSON(`monjed-trends-${dateTag}.json`, {
                source: usingSample ? "sample" : "live",
                series,
              });
            }}
            onPrint={() => printOperationsReport("Hazard-Trends")}
          />
          <Link
            to="/map"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-4 py-2 text-sm font-semibold text-bone hover:border-amber transition-colors duration-150 ease-monjed"
          >
            Open risk map <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {/* Selected Day Readout: Subtractive Open Layout */}
      <section className="py-8 border-b border-line">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <p className="text-[13px] font-medium text-slate">Selected day</p>
            <h2 className="mt-0.5 font-display text-2xl font-bold text-bone">
              {selected?.label}
            </h2>
          </div>
          <p className="inline-flex items-center gap-1.5 text-[13px] text-slate">
            <Split size={14} className="text-amber" />
            Scores never averaged
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-center">
          <div className="grid sm:grid-cols-2 gap-6">
            <ScoreSummary
              score={selected?.floodScore || 0}
              label="Flood score"
              color="#1d4ed8"
              Icon={Waves}
            />
            <ScoreSummary
              score={selected?.quakeScore || 0}
              label="Earthquake score"
              color="#b91c3c"
              Icon={Mountain}
            />
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t md:border-t-0 md:border-l border-line pt-5 md:pt-0 md:pl-8">
            <div>
              <dt className="text-[13px] text-slate">Rainfall</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-bone">
                {selected?.rainfall ?? 0}
                <span className="text-sm font-normal text-slate ml-1">mm</span>
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-slate">Flood change</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-amber inline-flex items-center gap-1">
                <TrendingUp size={15} /> {floodDelta >= 0 ? "+" : ""}
                {floodDelta.toFixed(0)}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-slate">Rain change</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-teal">
                {rainDelta >= 0 ? "+" : ""}
                {rainDelta.toFixed(1)} mm
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-slate">Quake change</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-crimson">
                {quakeDelta >= 0 ? "+" : ""}
                {quakeDelta.toFixed(1)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Primary Charts: Full-Breath Subtractive Visuals (No Enclosing Boxes) */}
      <section className="py-10 grid lg:grid-cols-2 gap-10 lg:gap-12 border-b border-line">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h2 className="font-display text-lg font-bold text-bone">
              Hazard risk scores (0 to 100)
            </h2>
            <span className="text-[13px] text-slate">
              Direct end labels · Click day to inspect
            </span>
          </div>
          <SubtractiveChart
            series={series}
            yMax={100}
            yTicks={[0, 50, 100]}
            selectedDay={selectedDay}
            onSelect={setSelectedDay}
            showThresholds
            height={244}
            lines={[
              { key: "floodScore", name: "Flood", color: "#1d4ed8" },
              { key: "quakeScore", name: "Quake", color: "#b91c3c" },
            ]}
          />
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h2 className="font-display text-lg font-bold text-bone inline-flex items-center gap-2">
              <Droplets size={16} className="text-teal" />
              Daily rainfall (mm)
            </h2>
            <span className="text-[13px] text-slate tabular-nums">
              Peak {Math.max(...rainValues).toFixed(1)} mm
            </span>
          </div>
          <SubtractiveChart
            series={series}
            yMax={maxRain}
            yTicks={[0, maxRain / 2, maxRain].map((v) => Number(v.toFixed(0)))}
            selectedDay={selectedDay}
            onSelect={setSelectedDay}
            height={244}
            unit=" mm"
            lines={[{ key: "rainfall", name: "Rain", color: "#0f766e" }]}
          />
        </div>
      </section>

      {/* Subtractive Zone Comparison */}
      <section className="py-10 border-b border-line">
        <ZoneComparisonPanel />
      </section>

      {/* Analytical Readout & Milestones */}
      <section className="pt-10 grid lg:grid-cols-2 gap-10 lg:gap-12">
        <div>
          <h2 className="font-display text-xl font-bold text-bone inline-flex items-center gap-2">
            <Activity size={17} className="text-amber" />
            What the window shows
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-mist leading-relaxed">
            <li className="flex gap-2.5">
              <span className="text-amber font-bold" aria-hidden="true">•</span>
              <span>
                Average flood score across the window:{" "}
                <strong className="text-bone tabular-nums">
                  {avgFlood.toFixed(0)}
                </strong>
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="text-amber font-bold" aria-hidden="true">•</span>
              <span>
                Days at high flood risk (70 or above):{" "}
                <strong className="text-bone tabular-nums">{daysHigh}</strong> of{" "}
                <span className="tabular-nums">{series.length}</span>
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="text-amber font-bold" aria-hidden="true">•</span>
              <span>
                Earthquake stays on its own axis, confirming the engines never
                dilute each other.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="text-amber font-bold" aria-hidden="true">•</span>
              <span>
                Rainfall change of{" "}
                <strong className="text-bone tabular-nums">
                  {rainDelta >= 0 ? "+" : ""}
                  {rainDelta.toFixed(1)} mm
                </strong>{" "}
                tracks the flood climb independently from seismic activity.
              </span>
            </li>
          </ul>
          <p className="mt-5 text-[13px] text-slate leading-relaxed">
            {usingSample
              ? "Sample 30-day Kenya series shown until database snapshots are recorded. Live flood scoring is available on the risk map."
              : "Series built directly from risk snapshots via GET /dashboard/risks."}
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-bold text-bone">
            Threshold milestones
          </h2>
          <div className="mt-5 space-y-5">
            {moments.map((m, i) => (
              <div
                key={m.t}
                className="border-l-2 border-line pl-4 hover:border-amber transition-colors duration-150 ease-monjed"
              >
                <p className="text-[13px] font-medium text-slate tabular-nums">
                  {String(i + 1).padStart(2, "0")} · {m.day}
                </p>
                <h3 className="mt-0.5 font-display text-base font-bold text-bone">
                  {m.t}
                </h3>
                <p className="mt-1 text-sm text-mist leading-relaxed">{m.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
