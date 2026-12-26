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
          payload.zones.map((row) => [String(row.code || row.zone_id || "").toUpperCase(), row])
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
      className="ticker-wrap flex h-11 min-w-0 items-center overflow-hidden border-y border-line bg-panel/90 text-xs text-bone"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
    >
      <div className="z-10 flex h-full shrink-0 items-center gap-2 border-r border-line bg-panel px-3 sm:px-4">
        <span
          className={`h-1.5 w-1.5 rounded-full ${live ? "bg-teal animate-pulse" : "bg-amber"}`}
        />
        <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-bone uppercase">
          {live ? `LIVE · USGS (${quakes7d}) + OPEN-METEO` : "SYNCING LIVE FEEDS"}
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
              className="flex shrink-0 items-center gap-3 px-5 font-mono text-[10px] tracking-wide"
            >
              <span className="font-bold text-bone">{zone.code}</span>
              <span className={tone(zone.flood_level)}>
                FLD {Math.round(Number(zone.flood_score ?? 0))}
                {zone.rainfall_24h_mm !== null ? ` (${zone.rainfall_24h_mm}mm)` : ""}
              </span>
              <span className="text-line">/</span>
              <span className={tone(zone.earthquake_level)}>
                QK {Math.round(Number(zone.earthquake_score ?? 0))} ·{" "}
                {String(zone.earthquake_level || "low").toUpperCase()}
              </span>
              {zone.temperature_c !== null && (
                <span className="text-slate">{Math.round(zone.temperature_c)}°C</span>
              )}
              <span className="text-line">•</span>
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setUserPaused((value) => !value)}
        aria-label={userPaused ? "Play telemetry ticker" : "Pause telemetry ticker"}
        className="z-10 h-full shrink-0 border-l border-line bg-panel px-3 font-mono text-[10px] text-mist hover:text-bone focus-visible:outline focus-visible:outline-amber"
      >
        {userPaused ? "PLAY" : "PAUSE"}
      </button>
    </div>
  );
}
