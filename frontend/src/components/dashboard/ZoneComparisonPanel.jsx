import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ZONES } from "../../data/zones";
import { COUNTRIES } from "../../data/mockRisk";
import RiskBadge from "../ui/RiskBadge";

const baselineFor = (zone) => {
  const item = COUNTRIES.find((country) => country.code === zone.code);
  return { flood_score: item?.floodScore ?? 0, flood_level: item?.flood ?? "low", earthquake_score: item?.quakeScore ?? 0, earthquake_level: item?.quake ?? "low" };
};
const levelFor = (score) => score >= 70 ? "high" : score >= 40 ? "medium" : "low";
const seriesFor = (score, seed) => Array.from({ length: 12 }, (_, index) => Math.max(0, Math.min(100, score + Math.sin(index * 0.72 + seed) * 8 + Math.cos(index * 0.39 + seed) * 4)));
const pathFor = (values) => values.map((value, index) => `${index === 0 ? "M" : "L"}${(index / (values.length - 1)) * 100},${38 - value * 0.32}`).join(" ");

function ZoneCard({ zone, index }) {
  const baseline = baselineFor(zone);
  const floodSeries = seriesFor(baseline.flood_score, index + 1);
  const quakeSeries = seriesFor(baseline.earthquake_score, index + 4);
  const metrics = [
    { key: "Flood", score: baseline.flood_score, level: baseline.flood_level, series: floodSeries, color: "#3B82F6" },
    { key: "Earthquake", score: baseline.earthquake_score, level: baseline.earthquake_level, series: quakeSeries, color: "#F59E0B" },
  ];
  return <article className="rounded-xl border border-line bg-raised p-4 sm:p-5"><header className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-semibold text-bone">{zone.name}</h3><p className="mt-1 font-mono text-[10px] tracking-widest text-muted">{zone.zone_id} · {zone.region}</p></div><span className="rounded border border-line px-2 py-1 font-mono text-[10px] text-mist">ZONE {index + 1}</span></header><div className="mt-5 grid gap-4 sm:grid-cols-2">{metrics.map((metric) => <section key={metric.key} className="rounded-lg border border-line/70 bg-panel p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-mist">{metric.key}</p><RiskBadge level={metric.level || levelFor(metric.score)} /></div><div className="mt-3 flex items-end justify-between"><p className="font-mono text-3xl font-bold tabular-nums text-bone">{metric.score}<span className="ml-1 text-xs font-normal text-muted">/ 100</span></p><span className="font-mono text-[9px] text-muted">INDEPENDENT SCORE</span></div><svg viewBox="0 0 100 42" role="img" aria-label={`${metric.key} trend for ${zone.name}`} className="mt-3 h-12 w-full overflow-visible"><path d={pathFor(metric.series)} fill="none" stroke={metric.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="1" /><motion.path d={pathFor(metric.series)} fill="none" stroke={metric.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength="1" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: index * 0.12, ease: [0.22, 1, 0.36, 1] }} /></svg></section>)}</div></article>;
}

export default function ZoneComparisonPanel() {
  const [firstId, setFirstId] = useState("KE");
  const [secondId, setSecondId] = useState("MA");
  const first = ZONES.find((zone) => zone.zone_id === firstId) || ZONES[0];
  const second = ZONES.find((zone) => zone.zone_id === secondId && zone.zone_id !== first.zone_id) || ZONES.find((zone) => zone.zone_id !== first.zone_id) || ZONES[1];
  const deltas = useMemo(() => {
    const a = baselineFor(first);
    const b = baselineFor(second);
    return { flood: b.flood_score - a.flood_score, earthquake: b.earthquake_score - a.earthquake_score };
  }, [first, second]);

  return <section className="space-y-5 rounded-2xl border border-line bg-panel p-4 sm:p-6" aria-labelledby="zone-comparison-title"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-mono text-[10px] tracking-[0.16em] text-amber">RISK COMPARISON</p><h2 id="zone-comparison-title" className="mt-2 text-xl font-semibold text-bone">Unblended Zone Comparator</h2><p className="mt-1 text-sm text-muted">Flood and earthquake scores remain separate signals.</p></div><div className="flex flex-wrap gap-2"><label className="sr-only" htmlFor="zone-compare-a">First zone</label><select id="zone-compare-a" value={first.zone_id} onChange={(event) => setFirstId(event.target.value)} className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-bone">{ZONES.map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.name}</option>)}</select><span className="self-center font-mono text-xs text-muted">VS</span><label className="sr-only" htmlFor="zone-compare-b">Second zone</label><select id="zone-compare-b" value={second.zone_id} onChange={(event) => setSecondId(event.target.value)} className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-bone">{ZONES.map((zone) => <option key={zone.zone_id} value={zone.zone_id} disabled={zone.zone_id === first.zone_id}>{zone.name}</option>)}</select></div></header>
    <div className="grid gap-3 lg:grid-cols-2"><ZoneCard zone={first} index={0} /><ZoneCard zone={second} index={1} /></div>
    <div className="grid gap-3 rounded-xl border border-line bg-night p-4 sm:grid-cols-2"><div><p className="font-mono text-[10px] tracking-widest text-muted">FLOOD DELTA · {second.code} − {first.code}</p><p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${deltas.flood > 0 ? "text-crimson" : deltas.flood < 0 ? "text-teal" : "text-mist"}`}>{deltas.flood > 0 ? "+" : ""}{deltas.flood}</p></div><div><p className="font-mono text-[10px] tracking-widest text-muted">EARTHQUAKE DELTA · {second.code} − {first.code}</p><p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${deltas.earthquake > 0 ? "text-crimson" : deltas.earthquake < 0 ? "text-teal" : "text-mist"}`}>{deltas.earthquake > 0 ? "+" : ""}{deltas.earthquake}</p></div></div>
  </section>;
}
