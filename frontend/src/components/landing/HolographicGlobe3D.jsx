import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { fetchLiveFeeds } from "../../lib/liveFeeds.js";
import { ZONES } from "../../data/zones.js";

const INITIAL_COUNTRIES = ZONES.map((z) => ({
  ...z,
  flood_score: 0,
  flood_level: "low",
  earthquake_score: 0,
  earthquake_level: "low",
  rainfall_24h_mm: null,
  temperature_c: null,
  wind_kmh: null,
  nearest_quake: null,
}));

const REGION_FILTERS = [
  { id: "All", label: "All 54" },
  { id: "Alerts", label: "Alerts" },
  { id: "North Africa", label: "North" },
  { id: "East Africa", label: "East" },
  { id: "West Africa", label: "West" },
  { id: "Central Africa", label: "Central" },
  { id: "Southern Africa", label: "Southern" },
];

// Exact equirectangular WGS84 projection matching africa_satellite_day/night.jpg (2048x1877)
const LON_MIN = -26;
const LON_MAX = 58;
const LAT_MIN = -38;
const LAT_MAX = 39;
const MAP_W = (LON_MAX - LON_MIN) * 10; // 840
const MAP_H = (LAT_MAX - LAT_MIN) * 10; // 770
const AUTO_REFRESH_MS = 90_000;

const SHORT_LABELS = {
  CD: "DR Congo",
  CG: "Congo",
  CF: "CAR",
  GQ: "Eq. Guinea",
  ST: "São Tomé",
  SS: "S. Sudan",
  CI: "Côte d'Ivoire",
  GW: "Guinea-Bissau",
  BF: "Burkina Faso",
  SL: "Sierra Leone",
  CV: "Cabo Verde",
};

const LABEL_PRIORITY = new Set([
  "EG", "DZ", "LY", "MA", "MR", "ML", "NE", "TD", "SD", "ET", "SO", "KE",
  "TZ", "CD", "AO", "NA", "BW", "ZA", "MZ", "ZM", "ZW", "MG", "NG", "CM",
  "CF", "SS", "GH", "SN", "GN", "CI", "UG", "GA", "CG", "TN", "BJ", "MW",
]);

function projX(lon) {
  return (lon - LON_MIN) * 10;
}

function projY(lat) {
  return (LAT_MAX - lat) * 10;
}

function severityLevel(node) {
  const f = String(node.flood_level || "low").toLowerCase();
  const q = String(node.earthquake_level || "low").toLowerCase();
  if (f === "critical" || f === "high" || q === "critical" || q === "high") return "high";
  if (f === "moderate" || f === "medium" || q === "moderate" || q === "medium") return "medium";
  if ((node.rainfall_24h_mm ?? 0) >= 15 || node.nearest_quake) return "watch";
  return "low";
}

function isAlertCountry(node) {
  return severityLevel(node) !== "low";
}

function pinCssForNode(node) {
  const lvl = severityLevel(node);
  if (lvl === "high") return "#e11d48";
  if (lvl === "medium" || lvl === "watch") return "#d97706";
  return "#0d9488";
}

function geomToSvgPath(geom) {
  const polys =
    geom?.type === "Polygon"
      ? [geom.coordinates]
      : geom?.type === "MultiPolygon"
        ? geom.coordinates
        : [];
  const parts = [];
  for (const poly of polys) {
    for (const ring of poly) {
      if (!ring || ring.length < 2) continue;
      let seg = "";
      for (let i = 0; i < ring.length; i++) {
        const x = projX(ring[i][0]).toFixed(1);
        const y = projY(ring[i][1]).toFixed(1);
        seg += i === 0 ? `M${x},${y}` : `L${x},${y}`;
      }
      parts.push(`${seg}Z`);
    }
  }
  return parts.join(" ");
}

function computePolygonCenter(geom) {
  const polys =
    geom?.type === "Polygon"
      ? [geom.coordinates]
      : geom?.type === "MultiPolygon"
        ? geom.coordinates
        : [];
  let best = null;
  let bestSpan = -1;
  for (const poly of polys) {
    const ring = poly?.[0];
    if (!ring || ring.length < 3) continue;
    let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    const span = (maxLon - minLon) * (maxLat - minLat);
    if (span > bestSpan) {
      bestSpan = span;
      best = {
        x: projX((minLon + maxLon) / 2),
        y: projY((minLat + maxLat) / 2),
        span,
      };
    }
  }
  return best;
}

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "EG",
  onSelectNode,
  heroLead = null,
}) {
  const [sectors, setSectors] = useState(INITIAL_COUNTRIES);
  const [geoPolygons, setGeoPolygons] = useState([]);
  const [regionFilter, setRegionFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [lightingMode, setLightingMode] = useState("day");
  const [activeCode, setActiveCode] = useState(selectedCode);
  const [hoveredCode, setHoveredCode] = useState(null);
  const [liveMeta, setLiveMeta] = useState({
    status: "syncing",
    generatedAt: null,
    quakes7d: 0,
    quakes: [],
  });
  const [utcClock, setUtcClock] = useState(() =>
    new Date().toISOString().slice(11, 19)
  );

  // Smooth interactive pan & zoom viewport in SVG map coordinates
  const [view, setView] = useState({ x: 0, y: 0, w: MAP_W, h: MAP_H });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: 0 });
  const svgRef = useRef(null);
  const onSelectNodeRef = useRef(onSelectNode);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  const sectorByCode = useMemo(
    () => new Map(sectors.map((s) => [s.code, s])),
    [sectors]
  );

  const activeNode =
    sectorByCode.get(activeCode) || sectors[0];
  const hoveredNode = hoveredCode ? sectorByCode.get(hoveredCode) : null;
  const displayNode = hoveredNode || activeNode;

  const alertCount = useMemo(
    () => sectors.filter(isAlertCountry).length,
    [sectors]
  );

  const visibleCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = sectors;
    if (regionFilter === "Alerts") {
      list = list.filter(isAlertCountry);
    } else if (regionFilter !== "All") {
      list = list.filter((c) => c.region === regionFilter);
    }
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      );
    }
    if (regionFilter === "Alerts") {
      return [...list].sort(
        (a, b) =>
          Math.max(b.flood_score || 0, b.earthquake_score || 0) -
          Math.max(a.flood_score || 0, a.earthquake_score || 0)
      );
    }
    return list;
  }, [sectors, regionFilter, searchQuery]);

  // Load crisp 50m local GeoJSON for all 54 African countries
  useEffect(() => {
    let active = true;
    fetch("/geo/africa-countries.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((fc) => {
        if (!active || !Array.isArray(fc?.features)) return;
        const grouped = new Map();
        for (const feat of fc.features) {
          const code = feat?.properties?.code;
          if (!code || !feat.geometry) continue;
          const d = geomToSvgPath(feat.geometry);
          if (!d) continue;
          const center = computePolygonCenter(feat.geometry);
          const prev = grouped.get(code);
          if (!prev) {
            grouped.set(code, {
              code,
              d,
              center,
            });
          } else {
            prev.d = `${prev.d} ${d}`;
            if (center && (!prev.center || center.span > prev.center.span)) {
              prev.center = center;
            }
          }
        }
        setGeoPolygons([...grouped.values()]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setUtcClock(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const syncLiveFeeds = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const data = await fetchLiveFeeds({ force });
      if (!Array.isArray(data?.zones)) return;
      const byCode = new Map(data.zones.map((z) => [z.code, z]));
      const merged = INITIAL_COUNTRIES.map((base) => {
        const live = byCode.get(base.code);
        if (!live) return base;
        return {
          ...base,
          ...live,
          name: live.name || base.name,
          city: (live.city || base.city).split(",")[0].trim(),
          coords: live.coords || base.coords,
        };
      });
      const quakes = Array.isArray(data.recent_earthquakes)
        ? data.recent_earthquakes
        : [];
      setSectors(merged);
      setLiveMeta({
        status:
          data.source === "live_scientific_feeds" ? "live" : "degraded",
        generatedAt: data.generated_at || null,
        quakes7d: data.feeds?.seismic?.events_7d ?? quakes.length,
        quakes,
      });
    } catch {
      setLiveMeta((prev) =>
        prev.status === "live" ? prev : { ...prev, status: "offline" }
      );
    } finally {
      if (force) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void syncLiveFeeds(false);
    }, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncLiveFeeds(true);
      }
    }, AUTO_REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [syncLiveFeeds]);

  const clampView = useCallback((x, y, w) => {
    const cw = Math.max(MAP_W * 0.28, Math.min(MAP_W, w));
    const ch = (cw / MAP_W) * MAP_H;
    const cx = Math.max(0, Math.min(MAP_W - cw, x));
    const cy = Math.max(0, Math.min(MAP_H - ch, y));
    return { x: cx, y: cy, w: cw, h: ch };
  }, []);

  const focusNode = useCallback(
    (node) => {
      setActiveCode(node.code);
      onSelectNodeRef.current?.(node);
    },
    []
  );

  function selectRegionFilter(nextRegion) {
    setRegionFilter(nextRegion);
    const regionBoxes = {
      "North Africa": { x: 80, y: 10, w: 560, h: 513 },
      "West Africa": { x: 10, y: 165, w: 460, h: 422 },
      "Central Africa": { x: 250, y: 210, w: 420, h: 385 },
      "East Africa": { x: 380, y: 185, w: 450, h: 412 },
      "Southern Africa": { x: 280, y: 390, w: 470, h: 430 },
    };
    const box = regionBoxes[nextRegion];
    if (box) {
      setView(clampView(box.x, box.y, box.w));
    } else if (nextRegion === "All") {
      setView({ x: 0, y: 0, w: MAP_W, h: MAP_H });
    }
  }

  function adjustZoom(factor) {
    setView((v) => {
      const nextW = v.w * factor;
      const nextH = (nextW / MAP_W) * MAP_H;
      const dx = (v.w - nextW) / 2;
      const dy = (v.h - nextH) / 2;
      return clampView(v.x + dx, v.y + dy, nextW);
    });
  }

  function resetView() {
    setView({ x: 0, y: 0, w: MAP_W, h: MAP_H });
  }

  function onPointerDown(e) {
    if (view.w >= MAP_W - 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: view.x,
      origY: view.y,
      moved: 0,
    };
  }

  function onPointerMove(e) {
    if (!dragRef.current.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dxPx = e.clientX - dragRef.current.startX;
    const dyPx = e.clientY - dragRef.current.startY;
    dragRef.current.moved = Math.hypot(dxPx, dyPx);
    const scaleX = view.w / Math.max(1, rect.width);
    const scaleY = view.h / Math.max(1, rect.height);
    setView((v) =>
      clampView(
        dragRef.current.origX - dxPx * scaleX,
        dragRef.current.origY - dyPx * scaleY,
        v.w
      )
    );
  }

  function onPointerUp() {
    dragRef.current.active = false;
  }

  const zoomRatio = MAP_W / view.w;

  // Collision-free crisp SVG vector labels centered inside each country's polygon
  const placedLabels = useMemo(() => {
    if (!showLabels || geoPolygons.length === 0) return [];
    const centerMap = new Map(geoPolygons.map((p) => [p.code, p.center]));
    const ordered = [...sectors].sort((a, b) => {
      if (a.code === activeCode) return -1;
      if (b.code === activeCode) return 1;
      if (a.code === hoveredCode) return -1;
      if (b.code === hoveredCode) return 1;
      const aAlert = isAlertCountry(a) ? 1 : 0;
      const bAlert = isAlertCountry(b) ? 1 : 0;
      if (aAlert !== bAlert) return bAlert - aAlert;
      const aPrio = LABEL_PRIORITY.has(a.code) ? 1 : 0;
      const bPrio = LABEL_PRIORITY.has(b.code) ? 1 : 0;
      if (aPrio !== bPrio) return bPrio - aPrio;
      return (centerMap.get(b.code)?.span ?? 0) - (centerMap.get(a.code)?.span ?? 0);
    });

    const boxes = [];
    const result = [];
    const invZoom = 1 / zoomRatio;

    for (const node of ordered) {
      const isSelected = node.code === activeCode;
      const isHovered = node.code === hoveredCode;
      const lvl = severityLevel(node);
      const inFilter =
        regionFilter === "All" ||
        (regionFilter === "Alerts"
          ? lvl !== "low"
          : node.region === regionFilter);

      if (!inFilter && !isSelected && !isHovered) continue;

      const center = centerMap.get(node.code);
      const x = center ? center.x : projX(node.lng);
      const y = center ? center.y : projY(node.lat);
      const span = center?.span ?? 4;

      const text = SHORT_LABELS[node.code] || node.name;
      const basePx = span >= 80 ? 13.5 : span >= 28 ? 11.5 : span >= 8 ? 10 : 9;
      const fontSize = (isSelected || isHovered ? Math.max(basePx + 1.5, 13) : basePx) * invZoom;
      const estW = text.length * fontSize * 0.56;
      const estH = fontSize * 1.12;

      const box = {
        x1: x - estW / 2 - 4 * invZoom,
        x2: x + estW / 2 + 4 * invZoom,
        y1: y - estH / 2 - 2.5 * invZoom,
        y2: y + estH / 2 + 2.5 * invZoom,
      };

      const collides =
        !isSelected &&
        !isHovered &&
        boxes.some(
          (p) =>
            box.x1 < p.x2 &&
            box.x2 > p.x1 &&
            box.y1 < p.y2 &&
            box.y2 > p.y1
        );
      if (collides) continue;
      boxes.push(box);
      result.push({
        code: node.code,
        text,
        x,
        y,
        fontSize,
        isSelected,
        isHovered,
        lvl,
      });
    }
    return result;
  }, [showLabels, geoPolygons, sectors, activeCode, hoveredCode, regionFilter, zoomRatio]);

  const isLive = liveMeta.status === "live";
  const topQuake = liveMeta.quakes[0] || null;
  const statusHeadline = isLive
    ? "Africa live monitor · 54 countries"
    : liveMeta.status === "syncing"
      ? "Syncing 54 countries"
      : "Regional monitor · Recent snapshot";

  const africaViewport = (
    <div
      className={
        heroLead
          ? "relative h-[420px] sm:h-[490px] lg:h-[535px] w-full overflow-hidden rounded-2xl border border-line/80 bg-[#072642] shadow-lg"
          : "relative h-[380px] sm:h-[430px] w-full overflow-hidden bg-[#072642]"
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      style={{ cursor: view.w < MAP_W - 1 ? "grab" : "default" }}
    >
      {/* Razor-Sharp 2K Satellite Africa + Infinite-Resolution SVG 54-Country Vectors */}
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full block select-none"
        role="img"
        aria-label="Interactive high-resolution satellite map of Africa showing all 54 countries"
      >
        <defs>
          <radialGradient id="africaVignette" cx="50%" cy="50%" r="65%">
            <stop offset="68%" stopColor="#041224" stopOpacity="0" />
            <stop offset="100%" stopColor="#041224" stopOpacity="0.45" />
          </radialGradient>
        </defs>

        {/* 1. True 2K Photorealistic Africa Satellite Relief (Day or Night) */}
        <image
          href={
            lightingMode === "night"
              ? "/textures/africa_satellite_night.jpg"
              : "/textures/africa_satellite_day.jpg"
          }
          x="0"
          y="0"
          width={MAP_W}
          height={MAP_H}
          preserveAspectRatio="none"
        />

        {/* 2. Subtle Latitude/Longitude Graticule */}
        <g stroke="rgba(220,238,255,0.12)" strokeWidth={0.8 / zoomRatio}>
          {[-30, -20, -10, 0, 10, 20, 30].map((lat) => (
            <line
              key={`lat-${lat}`}
              x1={0}
              x2={MAP_W}
              y1={projY(lat)}
              y2={projY(lat)}
            />
          ))}
          {[-20, -10, 0, 10, 20, 30, 40, 50].map((lon) => (
            <line
              key={`lon-${lon}`}
              x1={projX(lon)}
              x2={projX(lon)}
              y1={0}
              y2={MAP_H}
            />
          ))}
        </g>

        {/* 3. Crisp Vector Polygons & Borders for ALL 54 African Countries */}
        <g>
          {geoPolygons.map((poly) => {
            const node = sectorByCode.get(poly.code);
            if (!node) return null;
            const isSelected = poly.code === activeCode;
            const isHovered = poly.code === hoveredCode;
            const lvl = severityLevel(node);
            const inFilter =
              regionFilter === "All" ||
              (regionFilter === "Alerts"
                ? lvl !== "low"
                : node.region === regionFilter);

            let fill = "rgba(255,255,255,0.001)";
            if (isSelected) fill = "rgba(37, 99, 235, 0.28)";
            else if (isHovered) fill = "rgba(255, 255, 255, 0.16)";
            else if (lvl === "high") fill = "rgba(225, 29, 72, 0.34)";
            else if (lvl === "medium" || lvl === "watch") fill = "rgba(245, 158, 11, 0.24)";
            else if (!inFilter) fill = "rgba(7, 18, 34, 0.38)";

            return (
              <g key={poly.code}>
                {/* Subtle dark contrast halo underneath bright Sahara sand */}
                <path
                  d={poly.d}
                  fill="none"
                  stroke="rgba(6, 16, 32, 0.55)"
                  strokeWidth={isSelected ? 3.2 : 2.0}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                {/* Interactive crisp country polygon */}
                <path
                  d={poly.d}
                  fill={fill}
                  stroke={
                    isSelected
                      ? "#ffffff"
                      : isHovered
                        ? "rgba(255,255,255,0.95)"
                        : inFilter
                          ? "rgba(255,255,255,0.72)"
                          : "rgba(220,235,250,0.22)"
                  }
                  strokeWidth={isSelected ? 2.2 : isHovered ? 1.6 : 1.05}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="cursor-pointer transition-[fill,stroke] duration-150"
                  onMouseEnter={() => setHoveredCode(poly.code)}
                  onMouseLeave={() => setHoveredCode((prev) => (prev === poly.code ? null : prev))}
                  onClick={() => {
                    if (dragRef.current.moved > 6) return;
                    focusNode(node);
                  }}
                >
                  <title>{`${node.name} (${node.city})`}</title>
                </path>
              </g>
            );
          })}
        </g>

        {/* 4. Live Monitoring Station Dots & Active Alert / Seismic Pulse Rings */}
        <g pointerEvents="none">
          {sectors.map((node) => {
            const cx = projX(node.lng);
            const cy = projY(node.lat);
            const color = pinCssForNode(node);
            const isSelected = node.code === activeCode;
            const alert = isAlertCountry(node);
            const rDot = (isSelected ? 4.2 : alert ? 3.4 : 2.3) / zoomRatio;
            return (
              <g key={`pin-${node.code}`}>
                {(isSelected || alert) && !reduced && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={10 / zoomRatio}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.6 / zoomRatio}
                    opacity="0.75"
                  >
                    <animate
                      attributeName="r"
                      from={4 / zoomRatio}
                      to={16 / zoomRatio}
                      dur="2s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from="0.85"
                      to="0"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={rDot}
                  fill={color}
                  stroke="#ffffff"
                  strokeWidth={0.9 / zoomRatio}
                />
              </g>
            );
          })}

          {liveMeta.quakes.slice(0, 14).map((ev) => {
            const cx = projX(ev.lng);
            const cy = projY(ev.lat);
            const qColor = ev.magnitude >= 6.0 ? "#e11d48" : "#f59e0b";
            return (
              <circle
                key={ev.id}
                cx={cx}
                cy={cy}
                r={(5 + Math.max(0, ev.magnitude - 2) * 1.4) / zoomRatio}
                fill="none"
                stroke={qColor}
                strokeWidth={1.6 / zoomRatio}
                opacity="0.85"
              />
            );
          })}
        </g>

        {/* 5. Razor-Sharp Native SVG Vector Country Labels */}
        <g pointerEvents="none">
          {placedLabels.map((lbl) => (
            <text
              key={`lbl-${lbl.code}`}
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={lbl.fontSize}
              fontWeight={lbl.isSelected || lbl.isHovered ? 700 : 600}
              fontFamily="var(--font-sans)"
              fill={
                lbl.isSelected || lbl.isHovered
                  ? "#ffffff"
                  : lbl.lvl === "high"
                    ? "#fecdd3"
                    : lbl.lvl === "medium" || lbl.lvl === "watch"
                      ? "#fde68a"
                      : "rgba(248, 251, 255, 0.96)"
              }
              stroke="rgba(5, 14, 28, 0.92)"
              strokeWidth={3.2 / zoomRatio}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke fill" }}
            >
              {lbl.text}
            </text>
          ))}
        </g>

        {/* Subtle edge vignette */}
        <rect
          x="0"
          y="0"
          width={MAP_W}
          height={MAP_H}
          fill="url(#africaVignette)"
          pointerEvents="none"
        />
      </svg>

      {/* Top-Right Crisp Map Controls */}
      <div className="absolute right-3 top-3 flex items-center overflow-hidden rounded-lg border border-line bg-panel/92 backdrop-blur-md divide-x divide-line text-[13px] font-medium text-bone shadow-sm">
        <button
          type="button"
          onClick={() => adjustZoom(0.75)}
          aria-label="Zoom in"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(1.33)}
          aria-label="Zoom out"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="px-3 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          {showLabels ? "Hide names" : "Show names"}
        </button>
        <button
          type="button"
          onClick={() => setLightingMode((m) => (m === "day" ? "night" : "day"))}
          className="px-3 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          {lightingMode === "day" ? "Night" : "Day"}
        </button>
        <button
          type="button"
          onClick={resetView}
          className="px-3 py-1.5 text-slate hover:bg-raised hover:text-bone transition-colors duration-150 ease-monjed"
        >
          Reset
        </button>
      </div>

      {/* Bottom-Left Live Country Readout */}
      <div className="pointer-events-none absolute left-3 bottom-3 max-w-[300px] rounded-xl border border-line bg-panel/94 backdrop-blur-md px-4 py-3 shadow-sm">
        <p className="text-[13px] text-slate tabular-nums">
          {displayNode.region} · {isLive ? "Live" : "Updating"}
        </p>
        <p className="mt-0.5 text-base font-bold text-bone">
          {displayNode.name}
          <span className="font-normal text-mist"> · {displayNode.city}</span>
        </p>
        <p className="mt-1 text-[13px] font-semibold text-amber tabular-nums">
          Flood {displayNode.flood_score} ({String(displayNode.flood_level).toLowerCase()}) · Seismic {displayNode.earthquake_score} ({String(displayNode.earthquake_level).toLowerCase()})
        </p>
        {displayNode.rainfall_24h_mm !== null && (
          <p className="mt-0.5 text-[13px] text-mist tabular-nums">
            24h rain {displayNode.rainfall_24h_mm} mm
            {displayNode.temperature_c !== null ? ` · ${displayNode.temperature_c}°C` : ""}
            {displayNode.wind_kmh !== null ? ` · ${displayNode.wind_kmh} km/h` : ""}
          </p>
        )}
        {displayNode.nearest_quake ? (
          <p className="mt-1 text-[13px] font-medium text-warn truncate tabular-nums">
            Nearby tremor: M{displayNode.nearest_quake.magnitude} · {displayNode.nearest_quake.distance_km} km away
          </p>
        ) : topQuake ? (
          <p className="mt-1 text-[13px] text-slate truncate tabular-nums">
            Recent tremor: M{topQuake.magnitude} · {topQuake.place}
          </p>
        ) : null}
      </div>

      {/* Bottom-Right Legend */}
      <div className="pointer-events-none absolute right-3 bottom-3 hidden sm:flex items-center gap-3.5 rounded-lg border border-line bg-panel/92 backdrop-blur-md px-3.5 py-2 text-[13px] font-medium text-mist">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e11d48]" /> Warning
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" /> Advisory
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0d9488]" /> Normal
        </span>
      </div>
    </div>
  );

  const countryDock = (
    <div
      className={
        heroLead
          ? "border-t border-line/80 bg-panel/85 backdrop-blur-md"
          : "border-t border-line bg-panel"
      }
    >
      <div className={heroLead ? "mx-auto max-w-7xl px-5 sm:px-8" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-bone">
              <span
                className={`h-2 w-2 rounded-full ${isLive ? "bg-teal" : "bg-warn"}`}
              />
              {statusHeadline}
            </span>
            <span className="text-[13px] text-slate tabular-nums">
              {utcClock} UTC · {alertCount} active
            </span>
            <button
              type="button"
              onClick={() => void syncLiveFeeds(true)}
              disabled={refreshing}
              aria-label="Refresh live data"
              className="rounded-md p-1.5 text-slate hover:bg-raised hover:text-bone disabled:opacity-50 transition-colors duration-150 ease-monjed"
            >
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="African region filters"
              className="inline-flex flex-wrap items-center rounded-lg border border-line bg-raised/70 p-0.5 gap-0.5"
            >
              {REGION_FILTERS.map((f) => {
                const on = regionFilter === f.id;
                const label =
                  f.id === "Alerts" ? `Alerts (${alertCount})` : f.label;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => selectRegionFilter(f.id)}
                    className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition-[background-color,color] duration-150 ease-monjed ${
                      on
                        ? f.id === "Alerts"
                          ? "bg-warn text-white font-semibold"
                          : "bg-panel text-bone font-semibold shadow-xs"
                        : "text-slate hover:text-bone"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-48">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find country…"
                aria-label="Search African countries"
                className="w-full rounded-lg border border-line bg-panel pl-8 pr-2.5 py-1.5 text-[13px] text-bone placeholder:text-slate focus:border-amber focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* All 54 African Countries — Full Names */}
        <div className="max-h-[144px] overflow-y-auto border-t border-line/80 pb-3 pt-2">
          {visibleCountries.length === 0 ? (
            <div className="py-4 text-center text-sm text-slate">
              {regionFilter === "Alerts"
                ? "All 54 African countries are currently at normal conditions."
                : "No matching country found."}
            </div>
          ) : (
            <div
              className={
                heroLead
                  ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5"
                  : "grid grid-cols-2 sm:grid-cols-3 gap-1.5"
              }
            >
              {visibleCountries.map((node) => {
                const active = node.code === activeNode.code;
                const badgeText = node.nearest_quake
                  ? `M${node.nearest_quake.magnitude}`
                  : node.temperature_c !== null
                    ? `${Math.round(node.temperature_c)}°C`
                    : "";
                return (
                  <button
                    key={node.code}
                    type="button"
                    onClick={() => focusNode(node)}
                    aria-pressed={active}
                    className={`min-w-0 rounded-lg border px-2.5 py-2 text-left transition-[background-color,border-color,color] duration-150 ease-monjed ${
                      active
                        ? "border-amber/60 bg-amber/10 text-bone"
                        : "border-transparent bg-panel/60 text-mist hover:border-line hover:bg-raised/70 hover:text-bone"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: pinCssForNode(node) }}
                        />
                        <span className="text-[13px] font-semibold text-bone truncate">
                          {node.name}
                        </span>
                      </span>
                      {badgeText && (
                        <span
                          className={`shrink-0 text-[13px] tabular-nums ${
                            node.nearest_quake ? "text-warn font-semibold" : "text-slate"
                          }`}
                        >
                          {badgeText}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (heroLead) {
    return (
      <div className="w-full">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-20 pb-4 sm:pt-24 lg:pt-24 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="min-w-0 lg:col-span-5">{heroLead}</div>
          <div className="min-w-0 lg:col-span-7">{africaViewport}</div>
        </div>
        {countryDock}
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
      {africaViewport}
      {countryDock}
    </div>
  );
}
