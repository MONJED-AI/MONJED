import { useEffect, useState } from "react";
import { API_BASE_URL } from "../../lib/api";
import { ZONES } from "../../data/zones";
import { COUNTRIES } from "../../data/mockRisk";

const baseline = ZONES.map((zone) => {
  const risk = COUNTRIES.find((item) => item.code === zone.code);
  return {
    ...zone,
    flood_score: risk?.floodScore ?? 0,
    flood_level: risk?.flood ?? "low",
    earthquake_score: risk?.quakeScore ?? 0,
    earthquake_level: risk?.quake ?? "low",
  };
});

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
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/dashboard/public-telemetry`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Telemetry unavailable");
        return response.json();
      })
      .then((payload) => {
        if (!Array.isArray(payload?.zones) || payload.zones.length === 0) return;
        const liveByZone = new Map(
          payload.zones.map((row) => [String(row.zone_id || "").toUpperCase(), row])
        );
        let matched = 0;
        const merged = baseline.map((base) => {
          const liveRow = liveByZone.get(base.zone_id);
          if (!liveRow) return base;
          matched += 1;
          return {
            ...base,
            flood_score:
              liveRow.flood_score != null ? liveRow.flood_score : base.flood_score,
            flood_level:
              liveRow.flood_score != null ? liveRow.flood_level : base.flood_level,
            earthquake_score:
              liveRow.earthquake_score != null
                ? liveRow.earthquake_score
                : base.earthquake_score,
            earthquake_level:
              liveRow.earthquake_score != null
                ? liveRow.earthquake_level
                : base.earthquake_level,
          };
        });
        if (matched > 0) {
          setZones(merged);
          setLive(true);
        }
      })
      .catch(() => {});
    return () => controller.abort();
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
        <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-bone">
          {live ? "LIVE TELEMETRY" : "BASELINE DEMO"}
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
              <span className="font-bold text-mist">{zone.code}</span>
              <span className={tone(zone.flood_level)}>
                FLD {Math.round(Number(zone.flood_score ?? 0))} ·{" "}
                {String(zone.flood_level || "low").toUpperCase()}
              </span>
              <span className="text-line">/</span>
              <span className={tone(zone.earthquake_level)}>
                QK {Math.round(Number(zone.earthquake_score ?? 0))} ·{" "}
                {String(zone.earthquake_level || "low").toUpperCase()}
              </span>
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
