import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Waves,
  Mountain,
  MapPin,
  ChevronDown,
  Loader2,
  RefreshCw,
} from "lucide-react";
import RiskBadge from "../components/ui/RiskBadge.jsx";
import FloodAssessPanel from "../components/FloodAssessPanel.jsx";
import RiskMap, { riskColor } from "../components/RiskMap.jsx";
import { ZONES, mapLevel } from "../data/zones.js";
import { COUNTRIES as FALLBACK_COUNTRIES } from "../data/mockRisk.js";
import {
  assessFloodRisk,
  assessEarthquakeRisk,
} from "../lib/api.js";
import { fetchLiveFeeds } from "../lib/liveFeeds.js";
import { useAuth } from "../lib/auth.jsx";

function fallbackCountry(zone) {
  const mock = FALLBACK_COUNTRIES.find((c) => c.code === zone.code) || {};
  return {
    ...zone,
    flood: mock.flood || "low",
    quake: mock.quake || "low",
    floodScore: mock.floodScore ?? 0,
    quakeScore: mock.quakeScore ?? 0,
    floodReasons: mock.floodReasons || ["Baseline estimate"],
    quakeReasons: mock.quakeReasons || ["Baseline estimate"],
    updated: mock.updated || null,
    source: "local",
  };
}

function emptyCountry(zone) {
  return {
    ...zone,
    flood: "low",
    quake: "low",
    floodScore: 0,
    quakeScore: 0,
    floodReasons: ["Loading…"],
    quakeReasons: ["Loading…"],
    updated: null,
    source: "pending",
  };
}

async function assessZone(zone) {
  const floodObs = zone.floodObs || {
    rainfall_1h_mm: 5,
    rainfall_24h_mm: 20,
    previous_rainfall_24h_mm: 15,
  };

  const quakeObs = zone.quakeObs || {
    magnitude: 3,
    depth_km: 20,
    distance_km: 150,
  };

  const zoneId = zone.zone_id || zone.code;
  const country = String(zone.name || "").trim();

  if (!zoneId || !country) {
    throw new Error(
      `Invalid zone configuration for ${zone.code || "unknown zone"}.`
    );
  }

  const [flood, quake] = await Promise.all([
    assessFloodRisk({
      zone_id: zoneId,
      country,
      rainfall_1h_mm: floodObs.rainfall_1h_mm,
      rainfall_24h_mm: floodObs.rainfall_24h_mm,
      previous_rainfall_24h_mm:
        floodObs.previous_rainfall_24h_mm ?? null,
      data_age_minutes: 30,
      latitude: zone.lat,
      longitude: zone.lng,
    }),

    assessEarthquakeRisk({
      zone_id: zoneId,
      country,
      magnitude: quakeObs.magnitude,
      depth_km: quakeObs.depth_km,
      distance_km: quakeObs.distance_km,
      data_age_minutes: 60,
      source_verified: true,
      latitude: zone.lat,
      longitude: zone.lng,
    }),
  ]);

  return {
    ...zone,

    flood: mapLevel(flood.risk_level),
    quake: mapLevel(quake.risk_level),

    floodScore: flood.risk_score,
    quakeScore: quake.risk_score,

    floodReasons: flood.reasons?.length
      ? flood.reasons
      : [`Engine level: ${flood.risk_level}`],

    quakeReasons: quake.reasons?.length
      ? quake.reasons
      : [`Engine level: ${quake.risk_level}`],

    floodApiLevel: flood.risk_level,
    quakeApiLevel: quake.risk_level,

    updated:
      flood.evaluated_at ||
      quake.evaluated_at ||
      new Date().toISOString(),

    source: "api",
  };
}

function countryForSession(session, countries) {
  if (!countries.length) return emptyCountry(ZONES[0]);
  const byCode = session?.countryCode
    ? countries.find((c) => c.code === session.countryCode)
    : null;
  if (byCode) return byCode;
  const byName = session?.country
    ? countries.find(
        (c) => c.name.toLowerCase() === String(session.country).toLowerCase()
      )
    : null;
  return byName || countries[0];
}

export default function MapPage() {
  const { session } = useAuth();
  const [countries, setCountries] = useState(() => ZONES.map(emptyCountry));
  const [loadState, setLoadState] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("All");
  const [riskFilter, setRiskFilter] = useState("all");
  const [selected, setSelected] = useState(() =>
    countryForSession(session, ZONES.map(emptyCountry))
  );
  const [metric, setMetric] = useState("flood");
  const [dataMode, setDataMode] = useState("live"); // "live" | "scenario"
  const [listOpen, setListOpen] = useState(false);
  const [focusedHome, setFocusedHome] = useState(true);

  const loadMapRisk = useCallback(async (forceRefresh = false, modeOverride = null) => {
  const activeMode = modeOverride || dataMode;
  setLoadState("loading");
  setLoadError("");

  if (activeMode === "live") {
    try {
      // Primary path: genuine real-time weather rainfall + seismic observations
      const liveData = await fetchLiveFeeds({ force: Boolean(forceRefresh) });
      if (Array.isArray(liveData?.zones) && liveData.zones.length > 0) {
        const liveByCode = new Map(
          liveData.zones.map((row) => [String(row.code || row.zone_id || "").toUpperCase(), row])
        );
        const mapped = ZONES.map((zone) => {
          const live = liveByCode.get(zone.code);
          if (!live) return fallbackCountry(zone);
          const floodReasons = [
            ...(Array.isArray(live.flood_reasons) ? live.flood_reasons : []),
            `Current 24h rainfall: ${live.rainfall_24h_mm} mm (1h: ${live.rainfall_1h_mm} mm)${
              live.temperature_c != null ? ` · ${live.temperature_c}°C` : ""
            }`,
          ];
          const quakeReasons = [
            ...(Array.isArray(live.earthquake_reasons) ? live.earthquake_reasons : []),
            ...(live.nearest_quake
              ? [
                  `Recent tremor: M${live.nearest_quake.magnitude} (${live.nearest_quake.distance_km} km away · ${live.nearest_quake.place})`,
                ]
              : ["No significant tremors recorded within 600 km in the last 7 days"]),
          ];
          return {
            ...zone,
            flood: mapLevel(live.flood_level),
            quake: mapLevel(live.earthquake_level),
            floodScore: live.flood_score ?? 0,
            quakeScore: live.earthquake_score ?? 0,
            rainfall24h: live.rainfall_24h_mm ?? 0,
            tempC: live.temperature_c ?? null,
            floodReasons,
            quakeReasons,
            floodApiLevel: live.flood_level,
            quakeApiLevel: live.earthquake_level,
            updated: live.updated_at || liveData.generated_at || new Date().toISOString(),
            source: "api",
          };
        });
        setCountries(mapped);
        setLoadState("ok");
        return;
      }
    } catch (liveErr) {
      console.warn("Live feed fetch failed, falling back to per-zone API:", liveErr);
    }
  }

  try {
    const results = await Promise.all(
      ZONES.map(async (zone) => {
        try {
          return await assessZone(zone);
        } catch (error) {
          console.error(
            `Risk assessment failed for ${zone.code}:`,
            error
          );

          return fallbackCountry(zone);
        }
      })
    );

    const liveCount = results.filter(
      (result) => result.source === "api"
    ).length;

    setCountries(results);

    if (liveCount > 0) {
      setLoadState("ok");

      if (liveCount < results.length) {
        setLoadError(
          `Live risk data loaded for ${liveCount} of ${results.length} zones. The remaining zones are showing sample data.`
        );
      }
    } else {
      setLoadState("local");
      setLoadError(
        "Live risk data is currently unavailable. The map is showing sample data."
      );
    }
  } catch (error) {
    setCountries(ZONES.map(fallbackCountry));
    setLoadState("local");

    setLoadError(
      error instanceof Error
        ? `Could not load live risk data: ${error.message}`
        : "Could not load live risk data. The map is showing sample data."
    );
  }
}, [dataMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMapRisk();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadMapRisk]);

  const homeCountry = useMemo(
    () => countryForSession(session, countries),
    [session, countries]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setSelected((prev) => {
        if (focusedHome || !prev) return homeCountry;
        return countries.find((c) => c.code === prev.code) || homeCountry;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [countries, homeCountry, focusedHome]);

  function selectCountry(c) {
    const matched = countries.find((item) => item.code === c.code) || c;
    setSelected(matched);
    setFocusedHome(matched.code === homeCountry.code);
  }

  const regions = useMemo(
    () => ["All", ...Array.from(new Set(ZONES.map((c) => c.region)))],
    []
  );

  const filtered = countries.filter((c) => {
    const q = query.toLowerCase();
    const matchesQ =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q);
    const matchesR = region === "All" || c.region === region;
    const matchesRisk =
      riskFilter === "all"
        ? true
        : riskFilter === "high"
          ? c.flood === "high" ||
            c.flood === "critical" ||
            c.quake === "high" ||
            c.quake === "critical"
          : riskFilter === "flood_watch"
            ? Number(c.floodScore || 0) >= 40
            : Number(c.quakeScore || 0) >= 40;
    return matchesQ && matchesR && matchesRisk;
  });

  const highCount = countries.filter((c) => {
    const level = c[metric];
    return level === "high" || level === "critical";
  }).length;

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-10">
      <p className="text-xs font-semibold text-amber">
        Regional Multi-Hazard Risk Map
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold">
        Conditions around {homeCountry.name}
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-slate leading-relaxed">
        Live weather and seismic levels stay separate for every country. Calm or
        dry weather naturally shows Low risk; switch to Hazard Drill Scenario to
        preview active storm and tremor alerts.
      </p>
      {focusedHome && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-teal/30 bg-teal/10 px-3 py-1.5 text-xs font-medium text-teal">
          <MapPin size={12} /> Showing your location first
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-line bg-panel p-0.5 text-[13px]">
          <button
            type="button"
            onClick={() => {
              setDataMode("live");
              void loadMapRisk(false, "live");
            }}
            className={`rounded-md px-3 py-1.5 font-semibold transition-colors duration-150 ease-monjed ${
              dataMode === "live"
                ? "bg-amber text-white"
                : "text-slate hover:text-bone"
            }`}
          >
            Live conditions
          </button>
          <button
            type="button"
            onClick={() => {
              setDataMode("scenario");
              void loadMapRisk(false, "scenario");
            }}
            className={`rounded-md px-3 py-1.5 font-semibold transition-colors duration-150 ease-monjed ${
              dataMode === "scenario"
                ? "bg-amber text-white"
                : "text-slate hover:text-bone"
            }`}
          >
            Hazard drill scenario
          </button>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums ${
            loadState === "ok"
              ? "border-teal/40 text-teal"
              : loadState === "local"
                ? "border-line text-mist"
                : "border-line text-slate"
          }`}
        >
          {loadState === "loading" ? (
            <Loader2 size={12} className="animate-spin" />
          ) : null}
          {loadState === "ok"
            ? `${dataMode === "live" ? "Live" : "Drill"} · ${highCount} high ${metric}`
            : loadState === "local"
              ? `Map ready · ${highCount} high ${metric}`
              : "Loading zones…"}
        </span>
        <button
          type="button"
          onClick={() => loadMapRisk(true)}
          disabled={loadState === "loading"}
          className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-medium text-slate hover:text-bone disabled:opacity-50 transition-colors duration-150 ease-monjed"
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
      {loadError && (
        <p className="mt-3 text-sm text-crimson border border-crimson/30 bg-crimson/10 rounded-md px-3 py-2">
          {loadError}
        </p>
      )}

      <div className="mt-6 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick risk filters">
          {[
            { id: "all", label: "All zones" },
            { id: "high", label: "High risk only" },
            { id: "flood_watch", label: "Flood watch (≥40)" },
            { id: "seismic_active", label: "Seismic active (≥40)" },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-pressed={riskFilter === chip.id}
              onClick={() => {
                setRiskFilter(chip.id);
                if (chip.id === "flood_watch") setMetric("flood");
                if (chip.id === "seismic_active") setMetric("quake");
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-monjed active:scale-95 ${
                riskFilter === chip.id
                  ? "border-amber bg-amber text-ink font-semibold"
                  : "border-line bg-panel/60 text-mist hover:border-amber/50"
              }`}
            >
              {chip.label}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate tabular-nums">
            {filtered.length} / {countries.length} zones matched
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Region quick filters">
          {regions.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={region === r}
              onClick={() => setRegion(r)}
              className={`rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ease-monjed ${
                region === r
                  ? "border-teal/60 bg-teal/15 text-teal font-semibold"
                  : "border-line bg-panel/40 text-slate hover:text-bone"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid lg:grid-cols-[1.4fr_1fr] gap-8">
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-panel/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <p className="text-[13px] font-semibold text-mist inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-amber" />
                {metric === "flood" ? "Flood risk map" : "Earthquake risk map"}
              </p>
              <div className="flex gap-1.5">
                {[
                  { key: "flood", label: "Flood", Icon: Waves },
                  { key: "quake", label: "Quake", Icon: Mountain },
                ].map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMetric(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors duration-150 ease-monjed ${
                      metric === key
                        ? "bg-amber text-ink border-amber"
                        : "bg-panel text-slate border-line hover:text-bone"
                    }`}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <RiskMap
              countries={filtered.length > 0 ? filtered : countries}
              selected={selected}
              onSelect={selectCountry}
              metric={metric}
            />

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate">
              {[
                { level: "high", label: "High · Take action" },
                { level: "medium", label: "Medium · Prepare" },
                { level: "low", label: "Low · Normal watch" },
              ].map((l) => (
                <span key={l.level} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full inline-block"
                    style={{ background: riskColor(l.level) }}
                  />
                  {l.label}
                </span>
              ))}
              <button
                type="button"
                onClick={() => selectCountry(homeCountry)}
                className="ml-auto font-medium text-amber hover:underline"
              >
                Back to {homeCountry.name}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-panel/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setListOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-raised/40 transition-colors duration-150 ease-monjed"
              aria-expanded={listOpen}
            >
              <div>
                <p className="text-[13px] font-semibold text-amber">
                  Explore other areas
                </p>
                <p className="mt-0.5 text-sm text-mist tabular-nums">
                  {selected.name} selected · {countries.length} zones
                </p>
              </div>
              <ChevronDown
                size={18}
                className={`text-slate shrink-0 transition-transform ${
                  listOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {listOpen && (
              <div className="border-t border-line px-3 pb-3 pt-2 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate"
                    />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter by name or code…"
                      className="w-full bg-panel border border-line rounded-md pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-amber"
                    />
                  </div>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-bone focus:outline-none focus:border-amber"
                  >
                    {regions.map((r) => (
                      <option key={r} value={r}>
                        {r === "All" ? "All regions" : r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-md border border-line divide-y divide-line">
                  {filtered.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-slate text-center">
                      No countries match that filter.
                    </p>
                  ) : (
                    filtered.map((c) => {
                      const on = selected.code === c.code;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => selectCountry(c)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                            on
                              ? "bg-amber/10"
                              : "bg-panel/30 hover:bg-raised/50"
                          }`}
                        >
                          <span className="text-xs font-medium text-slate w-7 shrink-0">
                            {c.code}
                          </span>
                          <span className="flex-1 font-medium truncate">
                            {c.name}
                            {c.code === homeCountry.code ? (
                              <span className="ml-2 text-xs font-medium text-teal">
                                Your area
                              </span>
                            ) : null}
                          </span>
                          {dataMode === "live" && c.tempC != null && (
                            <span className="hidden sm:inline text-xs text-slate tabular-nums">
                              {Math.round(c.tempC)}°C · {c.rainfall24h ?? 0} mm
                            </span>
                          )}
                          <RiskBadge level={c.floodApiLevel || c.flood} />
                          <RiskBadge level={c.quakeApiLevel || c.quake} />
                        </button>
                      );
                    })
                  )}
                </div>
                <p className="px-1 text-xs text-slate">
                  Flood and earthquake ratings from risk engine
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-line bg-panel/50 p-6">
            <p className="text-xs font-medium text-amber tabular-nums">
              {selected.code} ·{" "}
              {selected.updated
                ? new Date(selected.updated).toUTCString()
                : "Loading"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold">
              {selected.name}
            </h2>
            <div className="mt-6 space-y-5">
              <div>
                <div className="flex justify-between items-center">
                  <span className="text-[13px] font-semibold text-mist tabular-nums">
                    Flood · {selected.floodScore}/100
                  </span>
                  <RiskBadge level={selected.floodApiLevel || selected.flood} />
                </div>
                <ul className="mt-2 text-[13px] text-slate space-y-1">
                  {(selected.floodReasons || []).map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-line pt-4">
                <div className="flex justify-between items-center">
                  <span className="text-[13px] font-semibold text-mist tabular-nums">
                    Earthquake · {selected.quakeScore}/100
                  </span>
                  <RiskBadge level={selected.quakeApiLevel || selected.quake} />
                </div>
                <ul className="mt-2 text-[13px] text-slate space-y-1">
                  {(selected.quakeReasons || []).map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
            </div>
            <Link
              to="/help"
              state={{ zone_id: selected.code, country: selected.name }}
              className="mt-6 block text-center rounded-lg bg-amber text-ink font-semibold py-2.5 text-sm"
            >
              Request help in {selected.name}
            </Link>
          </div>
          <FloodAssessPanel
            defaultZoneId={selected.code}
            onSelectZone={selectCountry}
          />
        </div>
      </div>
    </div>
  );
}
