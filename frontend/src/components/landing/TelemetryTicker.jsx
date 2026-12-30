import { useEffect, useRef, useState } from "react";
import { fetchLiveFeeds, subscribeLiveFeeds } from "../../lib/liveFeeds.js";
import { ZONES } from "../../data/zones";
import { useLanguage } from "../../lib/i18n.jsx";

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
  const { t } = useLanguage();
  const [zones, setZones] = useState(baseline);
  const [feedState, setFeedState] = useState("loading");
  const [quakes7d, setQuakes7d] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(true);
  const wrapRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let active = true;

    const applyPayload = (payload) => {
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
      setFeedState(
        payload.source === "live_scientific_feeds" ? "connected" : "snapshot"
      );
    };

    const unsubscribe = subscribeLiveFeeds(applyPayload);
    fetchLiveFeeds()
      .then(applyPayload)
      .catch(() => {
        if (active) setFeedState("snapshot");
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const paused = userPaused || hovered || !inView;
  const items = [...zones, ...zones];
  const statusLabel =
    feedState === "connected"
      ? t.ticker.statusLive(zones.length, quakes7d)
      : feedState === "loading"
        ? t.ticker.statusLoading
        : t.ticker.statusSnapshot(zones.length);

  return (
    <div
      ref={wrapRef}
      className="ticker-wrap flex h-12 min-w-0 items-center overflow-hidden border-y border-line bg-panel text-[13px] text-bone [contain:layout_paint]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
    >
      <div className="z-10 flex h-full shrink-0 items-center gap-2 border-e border-line bg-panel px-4 sm:px-5">
        <span
          className={`h-2 w-2 rounded-full ${
            feedState === "connected" ? "bg-teal" : "bg-warn"
          }`}
          aria-hidden="true"
        />
        <span className="text-[13px] font-medium text-bone whitespace-nowrap tabular-nums">
          {statusLabel}
        </span>
      </div>
      <div dir="ltr" className="min-w-0 flex-1 overflow-hidden">
        <div
          className={`flex w-max items-center animate-ticker will-change-transform ${paused ? "ticker-paused" : ""}`}
          style={{ animationDuration: `${Math.max(120, zones.length * 5)}s` }}
        >
          {items.map((zone, index) => (
            <div
              key={`${zone.zone_id}-${index}`}
              aria-hidden={index >= zones.length}
              className="flex shrink-0 items-center gap-2.5 px-5 text-[13px] tabular-nums"
            >
              <span className="font-semibold text-bone">{zone.name}</span>
              <span className={`font-medium ${tone(zone.flood_level)}`}>
                {t.ticker.flood} {Math.round(Number(zone.flood_score ?? 0))}
                {zone.rainfall_24h_mm !== null ? ` (${zone.rainfall_24h_mm} mm)` : ""}
              </span>
              <span className="text-line">/</span>
              <span className={`font-medium ${tone(zone.earthquake_level)}`}>
                {t.ticker.seismic} {Math.round(Number(zone.earthquake_score ?? 0))}
              </span>
              {zone.temperature_c !== null && (
                <span className="text-slate">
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
        aria-label={userPaused ? "Play regional conditions ticker" : "Pause regional conditions ticker"}
        className="z-10 h-full shrink-0 border-s border-line bg-panel px-4 text-[13px] font-medium text-slate hover:text-bone transition-colors duration-150 ease-monjed"
      >
        {userPaused ? t.ticker.resume : t.ticker.pause}
      </button>
    </div>
  );
}
