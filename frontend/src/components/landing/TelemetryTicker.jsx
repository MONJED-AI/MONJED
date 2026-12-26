import { useEffect, useState } from "react";
import { fetchLiveFeeds } from "../../lib/liveFeeds.js";
import { ZONES } from "../../data/zones";

const baseline = ZONES.map((zone) => ({
  ...zone,
  flood_score: 0,
  flood_level: "low",
  earthquake_score: 0,
  earthquake_level: "low",
  rainfall_24h_mm: null,
  temperature_c: null,
}));

const tone = (level) =>
  ({
    high: "text-crimson",
    critical: "text-crimson",
    medium: "text-warn",
    moderate: "text-warn",
    low: "text-teal",
  })[String(level || "low").toLowerCase()] || "text-teal";

export default function TelemetryTicker() {
  const [zones, setZones] = useState(baseline);
  const [live, setLive] = useState(false);
  const [quakes7d, setQuakes7d] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLiveFeeds()
      .then((payload) => {
        if (!active || !Array.isArray(payload?.zones) || payload.zones.length === 0) {
          return;
        }
        const liveByZone = new Map(
          payload.zones.map((row) => [
            String(row.code || row.zone_id || "").toUpperCase(),
            row,
          ])
        );
        const merged = baseline.map((base) => {
          const liveRow = liveByZone.get(base.code);
          if (!liveRow) return base;
          return {
            ...base,
            flood_score: liveRow.flood_score ?? 0,
            flood_level: liveRow.flood_level || "low",
            earthquake_score: liveRow.earthquake_score ?? 0,
            earthquake_level: liveRow.earthquake_level || "low",
            rainfall_24h_mm: liveRow.rainfall_24h_mm ?? null,
            temperature_c: liveRow.temperature_c ?? null,
          };
        });
        setZones(merged);
        setQuakes7d(payload.feeds?.seismic?.events_7d ?? 0);
        setLive(payload.source === "live_scientific_feeds");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const paused = userPaused || hovered;
  const items = [...zones, ...zones];
  return (
    <div
      className="ticker-wrap flex h-11 min-w-0 items-center overflow-hidden border-b border-line bg-panel text-xs text-bone"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
    >
      <div className="z-10 flex h-full shrink-0 items-center gap-2 border-r border-line bg-panel px-3.5 sm:px-5">
        <span
          className={`h-2 w-2 rounded-full ${live ? "bg-teal animate-pulse" : "bg-warn"}`}
        />
        <span className="text-[11px] font-semibold text-bone whitespace-nowrap">
          {live
            ? `Live Conditions · ${quakes7d} recent tremors`
            : "Updating live conditions"}
        </span>
      </div>
      <div className="min-w-0 flex-1 overflow-hidden">
        <div
          className={`flex w-max items-center animate-ticker ${paused ? "ticker-paused" : ""}`}
        >
          {items.map((zone, index) => (
            <div
              key={`${zone.zone_id}-${index}`}
              aria-hidden={index >= zones.length}
              className="flex shrink-0 items-center gap-2.5 px-5 text-[11px] tabular-nums"
            >
              <span className="font-semibold text-bone">{zone.name}</span>
              <span className={`font-mono ${tone(zone.flood_level)}`}>
                Flood {Math.round(Number(zone.flood_score ?? 0))}
                {zone.rainfall_24h_mm !== null ? ` (${zone.rainfall_24h_mm} mm)` : ""}
              </span>
              <span className="text-line">/</span>
              <span className={`font-mono ${tone(zone.earthquake_level)}`}>
                Seismic {Math.round(Number(zone.earthquake_score ?? 0))}
              </span>
              {zone.temperature_c !== null && (
                <span className="font-mono text-slate">
                  {Math.round(zone.temperature_c)}°C
                </span>
              )}
              <span className="text-line">·</span>
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setUserPaused((value) => !value)}
        aria-label={userPaused ? "Play live conditions ticker" : "Pause live conditions ticker"}
        className="z-10 h-full shrink-0 border-l border-line bg-panel px-3.5 text-[11px] font-medium text-slate hover:text-bone transition-colors"
      >
        {userPaused ? "Play" : "Pause"}
      </button>
    </div>
  );
}
