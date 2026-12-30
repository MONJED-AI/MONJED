import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ZONES } from "../../data/zones";
import { COUNTRIES } from "../../data/mockRisk";
import RiskBadge from "../ui/RiskBadge";

const baselineFor = (zone) => {
  const item = COUNTRIES.find((country) => country.code === zone.code);
  return {
    flood_score: item?.floodScore ?? 0,
    flood_level: item?.flood ?? "low",
    earthquake_score: item?.quakeScore ?? 0,
    earthquake_level: item?.quake ?? "low",
  };
};
const levelFor = (score) =>
  score >= 70 ? "high" : score >= 40 ? "medium" : "low";
const seriesFor = (score, seed) =>
  Array.from({ length: 12 }, (_, index) =>
    Math.max(
      0,
      Math.min(
        100,
        score +
          Math.sin(index * 0.72 + seed) * 8 +
          Math.cos(index * 0.39 + seed) * 4
      )
    )
  );
const pathFor = (values) =>
  values
    .map(
      (value, index) =>
        `${index === 0 ? "M" : "L"}${(index / (values.length - 1)) * 100},${38 - value * 0.32}`
    )
    .join(" ");

function ZoneColumn({ zone, index }) {
  const baseline = baselineFor(zone);
  const floodSeries = seriesFor(baseline.flood_score, index + 1);
  const quakeSeries = seriesFor(baseline.earthquake_score, index + 4);
  const metrics = [
    {
      key: "Flood risk",
      score: baseline.flood_score,
      level: baseline.flood_level,
      series: floodSeries,
      color: "#1d4ed8",
    },
    {
      key: "Earthquake risk",
      score: baseline.earthquake_score,
      level: baseline.earthquake_level,
      series: quakeSeries,
      color: "#b91c3c",
    },
  ];

  return (
    <article className="py-5 lg:py-2 lg:first:pr-8 lg:last:pl-8">
      <header className="flex items-baseline justify-between gap-3 pb-4 border-b border-line">
        <div>
          <h3 className="font-display text-lg font-bold text-bone">
            {zone.name}
          </h3>
          <p className="mt-0.5 text-[13px] text-slate">{zone.region}</p>
        </div>
        <span className="text-[13px] font-medium text-slate tabular-nums">
          Zone {index + 1}
        </span>
      </header>

      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        {metrics.map((metric) => {
          const lastVal = metric.series[metric.series.length - 1];
          const endY = 38 - lastVal * 0.32;
          return (
            <div key={metric.key}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-mist">
                  {metric.key}
                </p>
                <RiskBadge level={metric.level || levelFor(metric.score)} />
              </div>

              <p className="mt-2 font-display text-3xl font-bold tabular-nums text-bone">
                {metric.score}
                <span className="ml-1 text-[13px] font-normal text-slate">
                  / 100
                </span>
              </p>

              <svg
                viewBox="0 0 116 44"
                role="img"
                aria-label={`${metric.key} trend for ${zone.name}`}
                className="mt-3 h-12 w-full overflow-visible"
              >
                <line
                  x1="0"
                  x2="100"
                  y1="38"
                  y2="38"
                  stroke="currentColor"
                  className="text-line"
                  strokeWidth="1"
                />
                <motion.path
                  d={pathFor(metric.series)}
                  fill="none"
                  stroke={metric.color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{
                    duration: 0.7,
                    delay: index * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
                <circle cx="100" cy={endY} r="3" fill={metric.color} />
                <text
                  x="106"
                  y={endY + 3.5}
                  fill={metric.color}
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    fontFamily: "var(--font-sans)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {Math.round(metric.score)}
                </text>
              </svg>
            </div>
          );
        })}
      </div>
    </article>
  );
}

export default function ZoneComparisonPanel() {
  const [firstId, setFirstId] = useState("KE");
  const [secondId, setSecondId] = useState("MA");
  const first = ZONES.find((zone) => zone.zone_id === firstId) || ZONES[0];
  const second =
    ZONES.find(
      (zone) => zone.zone_id === secondId && zone.zone_id !== first.zone_id
    ) ||
    ZONES.find((zone) => zone.zone_id !== first.zone_id) ||
    ZONES[1];

  const deltas = useMemo(() => {
    const a = baselineFor(first);
    const b = baselineFor(second);
    return {
      flood: b.flood_score - a.flood_score,
      earthquake: b.earthquake_score - a.earthquake_score,
    };
  }, [first, second]);

  return (
    <div className="space-y-6" aria-labelledby="zone-comparison-title">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="zone-comparison-title"
            className="font-display text-xl sm:text-2xl font-bold text-bone"
          >
            Compare two countries side by side
          </h2>
          <p className="mt-1 text-sm text-slate">
            Flood and earthquake scores stay independent for every country.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="zone-compare-a">
            First country
          </label>
          <select
            id="zone-compare-a"
            value={first.zone_id}
            onChange={(event) => setFirstId(event.target.value)}
            className="rounded-lg border border-line bg-panel px-3 py-2 text-sm text-bone focus:border-amber focus:outline-none"
          >
            {ZONES.map((zone) => (
              <option key={zone.zone_id} value={zone.zone_id}>
                {zone.name}
              </option>
            ))}
          </select>
          <span className="text-[13px] font-medium text-slate px-1">vs</span>
          <label className="sr-only" htmlFor="zone-compare-b">
            Second country
          </label>
          <select
            id="zone-compare-b"
            value={second.zone_id}
            onChange={(event) => setSecondId(event.target.value)}
            className="rounded-lg border border-line bg-panel px-3 py-2 text-sm text-bone focus:border-amber focus:outline-none"
          >
            {ZONES.map((zone) => (
              <option
                key={zone.zone_id}
                value={zone.zone_id}
                disabled={zone.zone_id === first.zone_id}
              >
                {zone.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="grid divide-y lg:divide-y-0 lg:divide-x divide-line lg:grid-cols-2">
        <ZoneColumn zone={first} index={0} />
        <ZoneColumn zone={second} index={1} />
      </div>

      <dl className="grid gap-6 border-t border-line pt-5 sm:grid-cols-2">
        <div>
          <dt className="text-[13px] font-medium text-slate">
            Flood difference ({second.name} minus {first.name})
          </dt>
          <dd
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              deltas.flood > 0
                ? "text-crimson"
                : deltas.flood < 0
                  ? "text-teal"
                  : "text-mist"
            }`}
          >
            {deltas.flood > 0 ? "+" : ""}
            {deltas.flood}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] font-medium text-slate">
            Earthquake difference ({second.name} minus {first.name})
          </dt>
          <dd
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              deltas.earthquake > 0
                ? "text-crimson"
                : deltas.earthquake < 0
                  ? "text-teal"
                  : "text-mist"
            }`}
          >
            {deltas.earthquake > 0 ? "+" : ""}
            {deltas.earthquake}
          </dd>
        </div>
      </dl>
    </div>
  );
}
