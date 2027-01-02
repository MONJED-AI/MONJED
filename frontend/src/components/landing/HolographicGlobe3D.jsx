import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { fetchLiveFeeds } from "../../lib/liveFeeds.js";
import { ZONES } from "../../data/zones.js";
import { useLanguage } from "../../lib/i18n.jsx";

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
const AUTO_REFRESH_MS = 30_000;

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

// Explicit cartographic label anchors (lon, lat) for tight coastal, enclave,
// and island states so all 54 African nations remain visible and readable at 1x zoom.
const CUSTOM_LABEL_ANCHORS = {
  CV: [-21.0, 18.2],
  SN: [-18.8, 15.2],
  GM: [-20.4, 13.0],
  GW: [-20.2, 10.6],
  GN: [-10.8, 10.8],
  SL: [-18.2, 7.6],
  LR: [-15.0, 4.6],
  CI: [-6.0, 7.6],
  BF: [-1.8, 12.6],
  GH: [-2.4, 2.6],
  TG: [1.2, 0.4],
  BJ: [2.8, 9.6],
  CM: [12.4, 5.4],
  GQ: [4.8, 2.5],
  ST: [3.2, -1.2],
  GA: [7.2, -3.5],
  CG: [15.4, -0.8],
  ER: [42.8, 16.6],
  DJ: [46.8, 12.8],
  UG: [32.4, 1.5],
  RW: [25.8, -1.8],
  BI: [26.2, -4.6],
  SC: [53.2, -2.8],
  KM: [43.8, -10.0],
  MU: [53.5, -22.2],
  BW: [24.0, -22.5],
  NA: [17.2, -19.8],
  ZW: [30.2, -19.2],
  MW: [34.4, -13.0],
  SZ: [35.4, -26.8],
  LS: [32.6, -31.8],
  ZA: [23.2, -30.5],
  TN: [10.4, 34.4],
  MA: [-6.8, 32.0],
};

// Tiny island states that benefit from a subtle territory ring at continental scale
const ISLAND_HALO_CODES = new Set(["CV", "ST", "KM", "SC", "MU"]);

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

function pinPaletteForNode(node) {
  const lvl = severityLevel(node);
  if (lvl === "high") {
    return {
      core: "#ef4444",
      ring: "#fb7185",
      highlight: "#ffe4e6",
      glowId: "stationGlowHigh",
      level: "high",
    };
  }
  if (lvl === "medium" || lvl === "watch") {
    return {
      core: "#f59e0b",
      ring: "#fbbf24",
      highlight: "#fef3c7",
      glowId: "stationGlowWarn",
      level: "medium",
    };
  }
  return {
    core: "#10b981",
    ring: "#34d399",
    highlight: "#d1fae5",
    glowId: "stationGlowNormal",
    level: "low",
  };
}

function pinCssForNode(node) {
  return pinPaletteForNode(node).core;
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

/**
 * Isolated 1-second live UTC + sync-age indicator so ticking every second
 * never forces a re-render of the 54-country SVG map or scrollable dock.
 */
const LiveStatusClock = memo(function LiveStatusClock({
  isLive,
  lastSyncedAt,
  alertCount,
  mapLabels,
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const utc = new Date(now).toISOString().slice(11, 19);
  const ageSec = lastSyncedAt
    ? Math.max(0, Math.floor((now - lastSyncedAt) / 1000))
    : null;
  return (
    <span className="text-[13px] text-slate tabular-nums">
      {utc} UTC · {alertCount} {mapLabels.activeSuffix}
      {isLive && ageSec !== null ? ` · ${mapLabels.syncedAgo(ageSec)}` : ""}
    </span>
  );
});

const LiveFreshnessLabel = memo(function LiveFreshnessLabel({
  status,
  lastSyncedAt,
  mapLabels,
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (status !== "live") return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status]);

  if (status !== "live") {
    return status === "syncing"
      ? mapLabels.syncingShort
      : mapLabels.snapshotShort;
  }
  const ageSec = lastSyncedAt
    ? Math.max(0, Math.floor((now - lastSyncedAt) / 1000))
    : 0;
  return ageSec <= 2 ? mapLabels.liveJustSynced : mapLabels.liveAgo(ageSec);
});

const CountryDockGrid = memo(function CountryDockGrid({
  visibleCountries,
  activeCode,
  regionFilter,
  heroLead,
  onSelect,
  emptyNormalText,
  emptySearchText,
}) {
  if (visibleCountries.length === 0) {
    return (
      <div className="py-4 text-center text-sm text-slate">
        {regionFilter === "Alerts" ? emptyNormalText : emptySearchText}
      </div>
    );
  }

  return (
    <div
      className={
        heroLead
          ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5"
          : "grid grid-cols-2 sm:grid-cols-3 gap-1.5"
      }
    >
      {visibleCountries.map((node) => {
        const active = node.code === activeCode;
        const badgeText = node.nearest_quake
          ? `M${node.nearest_quake.magnitude}`
          : node.temperature_c !== null
            ? `${Math.round(node.temperature_c)}°C`
            : "";
        return (
          <button
            key={node.code}
            type="button"
            onClick={() => onSelect(node)}
            aria-pressed={active}
            className={`min-w-0 rounded-lg border px-2.5 py-2 text-left ${
              active
                ? "border-amber/60 bg-amber/12 text-bone"
                : "border-transparent bg-panel/70 text-mist hover:border-line hover:bg-raised/70 hover:text-bone"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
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
  );
});

function createGlowSprite(innerColor, midColor) {
  const size = 64;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const gctx = off.getContext("2d");
  if (!gctx) return off;
  const half = size / 2;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return off;
}

/**
 * Dedicated HiDPI Canvas overlay for all 54 animated station beacons and live
 * USGS seismic shockwaves. Keeping all 60fps animations on this tiny canvas
 * allows Chromium to cache the 2K satellite + 108 GeoJSON path SVG as a 100%
 * frozen GPU texture (0ms re-rasterization per frame -> silky smooth scrolling).
 */
const LiveBeaconCanvas = memo(function LiveBeaconCanvas({
  sectors,
  quakes,
  activeCode,
  hoveredCode,
  regionFilter,
  view,
  reduced,
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    sectors,
    quakes,
    activeCode,
    hoveredCode,
    regionFilter,
    view,
    reduced,
  });

  useEffect(() => {
    stateRef.current = {
      sectors,
      quakes,
      activeCode,
      hoveredCode,
      regionFilter,
      view,
      reduced,
    };
  }, [sectors, quakes, activeCode, hoveredCode, regionFilter, view, reduced]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return undefined;

    const sprites = {
      low: createGlowSprite("rgba(52, 211, 153, 0.92)", "rgba(16, 185, 129, 0.42)"),
      medium: createGlowSprite("rgba(253, 230, 138, 0.96)", "rgba(245, 158, 11, 0.5)"),
      high: createGlowSprite("rgba(253, 164, 175, 0.98)", "rgba(239, 68, 68, 0.58)"),
    };

    let cssW = 0;
    let cssH = 0;
    let dpr = 1;
    let isVisible = true;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(cssW * dpr);
      const ph = Math.round(cssH * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
    };

    const drawFrame = (ts) => {
      const {
        sectors: curSectors,
        quakes: curQuakes,
        activeCode: curActive,
        hoveredCode: curHover,
        regionFilter: curFilter,
        view: curView,
        reduced: isReduced,
      } = stateRef.current;

      if (cssW <= 1 || cssH <= 1) resize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Exact xMidYMid meet mapping matching the static SVG underneath
      const scale = Math.min(cssW / curView.w, cssH / curView.h);
      const offsetX = (cssW - curView.w * scale) / 2;
      const offsetY = (cssH - curView.h * scale) / 2;
      const screenUnit = (curView.w / MAP_W) * scale;
      const tSec = ts * 0.001;

      // 1. Draw all 54 live station beacons
      for (let idx = 0; idx < curSectors.length; idx += 1) {
        const node = curSectors[idx];
        const mx = projX(node.lng);
        const my = projY(node.lat);
        const px = offsetX + (mx - curView.x) * scale;
        const py = offsetY + (my - curView.y) * scale;
        if (px < -32 || px > cssW + 32 || py < -32 || py > cssH + 32) continue;

        const pal = pinPaletteForNode(node);
        const isSelected = node.code === curActive;
        const isHovered = node.code === curHover;
        const alert = isAlertCountry(node);
        const inFilter =
          curFilter === "All" ||
          (curFilter === "Alerts" ? alert : node.region === curFilter);
        const urgent = alert || isSelected || isHovered;
        const baseAlpha = inFilter || isSelected || isHovered ? 1 : 0.34;

        const baseDot = isSelected || isHovered
          ? 6.6
          : pal.level === "high"
            ? 6.2
            : pal.level === "medium"
              ? 5.5
              : 4.8;
        const rDot = baseDot * screenUnit;
        const rGlow =
          (isSelected || isHovered
            ? 18
            : pal.level === "high"
              ? 17
              : pal.level === "medium"
                ? 15
                : 12.5) * screenUnit;

        const phaseOffset = (idx * 0.41) % 3.4;

        // Ambient breathing glow sprite (ultra-fast drawImage)
        const glowPulse = isReduced
          ? 0.8
          : 0.56 + 0.38 * (0.5 + 0.5 * Math.sin(((tSec + phaseOffset) / 3.4) * Math.PI * 2));
        ctx.globalAlpha = baseAlpha * glowPulse;
        const sprite = sprites[pal.level] || sprites.low;
        ctx.drawImage(sprite, px - rGlow, py - rGlow, rGlow * 2, rGlow * 2);

        // Smooth staggered sonar wave on ALL 54 stations
        if (!isReduced && (inFilter || isSelected || isHovered)) {
          const period = urgent ? 2.1 : 3.4;
          const rawP = ((tSec + phaseOffset) % period) / period;
          // Cubic ease-out matching cubic-bezier(0.16, 1, 0.3, 1)
          const eased = 1 - Math.pow(1 - rawP, 3);
          const maxScale = urgent ? 3.8 : 3.3;
          const rWave = rDot * (1 + (maxScale - 1) * eased);
          const alphaWave = (urgent ? 0.92 : 0.78) * Math.pow(1 - rawP, 1.35);

          ctx.globalAlpha = baseAlpha * alphaWave;
          ctx.beginPath();
          ctx.arc(px, py, rWave, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? "#ffffff" : pal.ring;
          ctx.lineWidth = urgent ? 1.9 : 1.45;
          ctx.stroke();

          // Secondary harmonic wave for active Alerts / Selected / Hovered
          if (urgent) {
            const rawP2 = ((tSec + phaseOffset + period * 0.5) % period) / period;
            const eased2 = 1 - Math.pow(1 - rawP2, 3);
            const rWave2 = rDot * (1 + (maxScale * 1.08 - 1) * eased2);
            const alphaWave2 = 0.82 * Math.pow(1 - rawP2, 1.35);
            ctx.globalAlpha = baseAlpha * alphaWave2;
            ctx.beginPath();
            ctx.arc(px, py, rWave2, 0, Math.PI * 2);
            ctx.strokeStyle = pal.ring;
            ctx.lineWidth = 1.55;
            ctx.stroke();
          }
        }

        // Crisp dashed white targeting lock ring on selected/hovered station
        if (isSelected || isHovered) {
          ctx.globalAlpha = 0.95;
          ctx.save();
          ctx.setLineDash([3.5, 2.2]);
          ctx.beginPath();
          ctx.arc(px, py, rDot + 3.2 * screenUnit, 0, Math.PI * 2);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }

        // Solid vivid core station dot + crisp white rim
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.arc(px, py, rDot, 0, Math.PI * 2);
        ctx.fillStyle = pal.core;
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = isSelected || isHovered ? 1.8 : 1.35;
        ctx.stroke();

        // Specular highlight dot
        ctx.globalAlpha = baseAlpha * 0.92;
        ctx.beginPath();
        ctx.arc(
          px - rDot * 0.22,
          py - rDot * 0.22,
          rDot * 0.36,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = pal.highlight;
        ctx.fill();
      }

      // 2. Draw live USGS seismic epicenter shockwaves
      const maxQuakes = Math.min(14, curQuakes.length);
      for (let i = 0; i < maxQuakes; i += 1) {
        const ev = curQuakes[i];
        const px = offsetX + (projX(ev.lng) - curView.x) * scale;
        const py = offsetY + (projY(ev.lat) - curView.y) * scale;
        if (px < -40 || px > cssW + 40 || py < -40 || py > cssH + 40) continue;

        const qColor = ev.magnitude >= 5.5 ? "#ef4444" : "#f59e0b";
        const baseR = (5.5 + Math.max(0, ev.magnitude - 2) * 1.5) * screenUnit;

        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(px, py, baseR, 0, Math.PI * 2);
        ctx.strokeStyle = qColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        if (!isReduced) {
          const p = ((tSec + ((i * 0.53) % 2.4)) % 2.4) / 2.4;
          const eased = 1 - Math.pow(1 - p, 3);
          ctx.globalAlpha = 0.88 * (1 - p);
          ctx.beginPath();
          ctx.arc(px, py, baseR * (0.75 + 1.4 * eased), 0, Math.PI * 2);
          ctx.strokeStyle = qColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(px, py, 2.5 * screenUnit, 0, Math.PI * 2);
        ctx.fillStyle = qColor;
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    };

    const tick = (ts) => {
      drawFrame(ts);
      if (!stateRef.current.reduced && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (rafId) return;
      if (stateRef.current.reduced) {
        drawFrame(performance.now());
      } else if (isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    startLoop();

    const ro = new ResizeObserver(() => {
      resize();
      if (!rafId) drawFrame(performance.now());
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    const onVis = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    const onRedraw = () => {
      if (!rafId) drawFrame(performance.now());
    };
    document.addEventListener("visibilitychange", onVis);
    canvas.addEventListener("monjed-redraw", onRedraw);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("monjed-redraw", onRedraw);
    };
  }, []);

  // Re-draw immediately when state changes in reduced-motion mode
  useEffect(() => {
    if (!reduced || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.dispatchEvent(new Event("monjed-redraw"));
  }, [reduced, sectors, quakes, activeCode, hoveredCode, regionFilter, view]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full block"
    />
  );
});

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "EG",
  onSelectNode,
  heroLead = null,
}) {
  const { t } = useLanguage();
  const mapLabels = t.map;
  const [sectors, setSectors] = useState(INITIAL_COUNTRIES);
  const [geoPolygons, setGeoPolygons] = useState([]);
  const [regionFilter, setRegionFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [lightingMode, setLightingMode] = useState("day");
  const [activeCode, setActiveCode] = useState(selectedCode);
  const [hoveredCode, setHoveredCode] = useState(null);
  const [liveMeta, setLiveMeta] = useState({
    status: "syncing",
    generatedAt: null,
    quakes7d: 0,
    quakes: [],
  });
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncPulse, setSyncPulse] = useState(false);
  const syncTimerRef = useRef(null);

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
      setLastSyncedAt(Date.now());
      setSyncPulse(true);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => setSyncPulse(false), 1200);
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
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncLiveFeeds(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      document.removeEventListener("visibilitychange", handleVisibility);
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

  // Collision-free crisp SVG vector labels ensuring ALL 54 African countries stay visible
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
      return (centerMap.get(b.code)?.span ?? 0) - (centerMap.get(a.code)?.span ?? 0);
    });

    const boxes = [];
    const result = [];
    const invZoom = 1 / zoomRatio;

    const overlapsAny = (candidate) =>
      boxes.some(
        (p) =>
          candidate.x1 < p.x2 &&
          candidate.x2 > p.x1 &&
          candidate.y1 < p.y2 &&
          candidate.y2 > p.y1
      );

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
      const pinX = projX(node.lng);
      const pinY = projY(node.lat);
      const polyX = center ? center.x : pinX;
      const polyY = center ? center.y : pinY;
      const span = center?.span ?? 4;

      const text = SHORT_LABELS[node.code] || node.name;
      const basePx = span >= 80 ? 11.5 : span >= 28 ? 10.0 : span >= 8 ? 8.8 : 8.0;
      const fontSize =
        (isSelected || isHovered ? Math.max(basePx + 1.5, 11.5) : basePx) *
        invZoom;
      const estW = text.length * fontSize * 0.54;
      const estH = fontSize * 1.1;

      const custom = CUSTOM_LABEL_ANCHORS[node.code];
      let x = custom ? projX(custom[0]) : polyX;
      let y = custom ? projY(custom[1]) : polyY;

      if (!custom && Math.hypot(x - pinX, y - pinY) < 18 * invZoom) {
        y = pinY - (pinY > 36 ? 15.5 : -15.5) * invZoom;
      }

      const clampX = (val) =>
        Math.max(estW / 2 + 6 * invZoom, Math.min(MAP_W - estW / 2 - 6 * invZoom, val));
      const clampY = (val) =>
        Math.max(estH / 2 + 6 * invZoom, Math.min(MAP_H - estH / 2 - 6 * invZoom, val));

      x = clampX(x);
      y = clampY(y);

      const makeBox = (cx, cy) => ({
        x1: cx - estW / 2 - 2.5 * invZoom,
        x2: cx + estW / 2 + 2.5 * invZoom,
        y1: cy - estH / 2 - 1.5 * invZoom,
        y2: cy + estH / 2 + 1.5 * invZoom,
      });

      let box = makeBox(x, y);

      // Spiral nudge so NO country is ever hidden due to collision
      if (!isSelected && !isHovered && overlapsAny(box)) {
        let resolved = false;
        for (const dist of [8, 14, 20, 26, 32]) {
          const r = dist * invZoom;
          for (let deg = 0; deg < 360; deg += 30) {
            const rad = (deg * Math.PI) / 180;
            const nx = clampX(x + Math.cos(rad) * r);
            const ny = clampY(y + Math.sin(rad) * r);
            const nbox = makeBox(nx, ny);
            if (!overlapsAny(nbox)) {
              x = nx;
              y = ny;
              box = nbox;
              resolved = true;
              break;
            }
          }
          if (resolved) break;
        }
      }

      boxes.push(box);

      // Draw a subtle cartographic leader line only for offset coastal/island/enclave labels
      const distFromPoly = Math.hypot(x - polyX, y - polyY);
      const showLeader =
        Boolean(custom) && span < 28 && distFromPoly > 16 * invZoom;

      result.push({
        code: node.code,
        text,
        x,
        y,
        anchorX: pinX,
        anchorY: pinY,
        showLeader,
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
    ? mapLabels.liveMonitor
    : liveMeta.status === "syncing"
      ? mapLabels.syncing
      : mapLabels.snapshotMonitor;

  const regionLabelMap = {
    All: mapLabels.all54,
    Alerts: mapLabels.alerts,
    "North Africa": mapLabels.north,
    "East Africa": mapLabels.east,
    "West Africa": mapLabels.west,
    "Central Africa": mapLabels.central,
    "Southern Africa": mapLabels.southern,
  };

  const africaViewport = (
    <div
      className={
        heroLead
          ? "w-full max-w-[560px] mx-auto lg:ms-auto lg:me-0 overflow-hidden rounded-2xl border border-line/80 bg-panel shadow-lg"
          : "w-full overflow-hidden bg-panel"
      }
    >
      <div
        dir="ltr"
        className="relative w-full aspect-[840/770] overflow-hidden bg-[#072642] [contain:layout_paint]"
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

        {/* 4. Static invisible hit targets + island halos for all 54 station pins */}
        <g>
          {sectors.map((node) => (
            <g key={`hit-${node.code}`}>
              {ISLAND_HALO_CODES.has(node.code) && (
                <circle
                  cx={projX(node.lng)}
                  cy={projY(node.lat)}
                  r={11 / zoomRatio}
                  fill="rgba(255, 255, 255, 0.06)"
                  stroke={
                    node.code === activeCode
                      ? "#ffffff"
                      : "rgba(255, 255, 255, 0.45)"
                  }
                  strokeWidth={1.1 / zoomRatio}
                  strokeDasharray={`${2.5 / zoomRatio} ${2 / zoomRatio}`}
                  pointerEvents="none"
                />
              )}
              <circle
                cx={projX(node.lng)}
                cy={projY(node.lat)}
                r={(ISLAND_HALO_CODES.has(node.code) ? 12 : 9.5) / zoomRatio}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredCode(node.code)}
                onMouseLeave={() =>
                  setHoveredCode((prev) => (prev === node.code ? null : prev))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragRef.current.moved > 6) return;
                  focusNode(node);
                }}
              >
                <title>{`${node.name} (${node.city}) · Flood ${node.flood_score} · Seismic ${node.earthquake_score}`}</title>
              </circle>
            </g>
          ))}
        </g>

        {/* 5. Razor-Sharp Native SVG Vector Country Labels (all 54 African countries) */}
        <g pointerEvents="none">
          {placedLabels.map((lbl) => (
            <g key={`lbl-${lbl.code}`}>
              {lbl.showLeader && (
                <line
                  x1={lbl.anchorX}
                  y1={lbl.anchorY}
                  x2={lbl.x}
                  y2={lbl.y}
                  stroke={
                    lbl.isSelected || lbl.isHovered
                      ? "rgba(255, 255, 255, 0.92)"
                      : "rgba(226, 238, 255, 0.55)"
                  }
                  strokeWidth={(lbl.isSelected || lbl.isHovered ? 1.25 : 0.85) / zoomRatio}
                  strokeLinecap="round"
                />
              )}
              <text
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
                strokeWidth={3.0 / zoomRatio}
                strokeLinejoin="round"
                style={{ paintOrder: "stroke fill" }}
              >
                {lbl.text}
              </text>
            </g>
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

      {/* Isolated 0.2ms HiDPI Canvas Overlay for all 54 animated station beacons */}
      <LiveBeaconCanvas
        sectors={sectors}
        quakes={liveMeta.quakes}
        activeCode={activeCode}
        hoveredCode={hoveredCode}
        regionFilter={regionFilter}
        view={view}
        reduced={reduced}
      />

      {/* Top-Right Crisp Map Controls */}
      <div className="absolute right-3 top-3 flex items-center overflow-hidden rounded-lg border border-line bg-panel/95 divide-x divide-line text-[13px] font-medium text-bone shadow-sm">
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
          {showLabels ? mapLabels.hideNames : mapLabels.showNames}
        </button>
        <button
          type="button"
          onClick={() => setLightingMode((m) => (m === "day" ? "night" : "day"))}
          className="px-3 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          {lightingMode === "day" ? mapLabels.night : mapLabels.day}
        </button>
        <button
          type="button"
          onClick={resetView}
          className="px-3 py-1.5 text-slate hover:bg-raised hover:text-bone transition-colors duration-150 ease-monjed"
        >
          {mapLabels.reset}
        </button>
      </div>
      </div>

      {/* Integrated Live Country Readout & Legend Footer — locked height for 0px layout shift */}
      <div className="border-t border-line/80 bg-panel px-4 py-3 h-[96px] flex flex-col justify-between overflow-hidden">
        {/* Row 1: Country + City (left) & Status Legend (right) — never wraps */}
        <div className="flex items-center justify-between gap-2 min-w-0 h-6">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
              {isLive && !reduced && (
                <span
                  className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-75"
                  style={{ backgroundColor: pinCssForNode(displayNode) }}
                />
              )}
              <span
                className="relative inline-flex h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: pinCssForNode(displayNode) }}
              />
            </span>
            <p className="truncate text-[13px] text-slate tabular-nums">
              <span className="font-bold text-bone text-sm">{displayNode.name}</span>
              <span className="text-mist"> · {displayNode.city}</span>
              <span className="hidden sm:inline text-slate">
                {" "}· {displayNode.region}
              </span>
            </p>
          </div>

          <div className="hidden sm:flex shrink-0 items-center gap-2.5 rounded-md border border-line/80 bg-raised/60 px-2.5 py-0.5 text-[11px] font-medium text-mist">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#ef4444]" /> {mapLabels.warning}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> {mapLabels.advisory}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#10b981]" /> {mapLabels.normal}
            </span>
          </div>
        </div>

        {/* Row 2: Hazard Scores + Weather — single truncated line */}
        <p className="h-5 truncate text-[13px] tabular-nums leading-5">
          <span className="font-semibold text-amber">
            {mapLabels.flood} {displayNode.flood_score} ({String(displayNode.flood_level).toLowerCase()}) · {mapLabels.seismic} {displayNode.earthquake_score} ({String(displayNode.earthquake_level).toLowerCase()})
          </span>
          {displayNode.rainfall_24h_mm !== null && (
            <span className="text-mist">
              {" "}· {mapLabels.rain24h} {displayNode.rainfall_24h_mm} mm
              {displayNode.temperature_c !== null ? ` · ${displayNode.temperature_c}°C` : ""}
              {displayNode.wind_kmh !== null ? ` · ${displayNode.wind_kmh} km/h` : ""}
            </span>
          )}
        </p>

        {/* Row 3: Tremor readout & live sync status — always rendered at fixed height */}
        <div className="flex items-center justify-between gap-2 h-4 text-xs tabular-nums">
          <p
            className={`truncate ${
              displayNode.nearest_quake ? "font-medium text-warn" : "text-slate"
            }`}
          >
            {displayNode.nearest_quake
              ? `${mapLabels.nearbyTremor}: M${displayNode.nearest_quake.magnitude} · ${displayNode.nearest_quake.distance_km} ${mapLabels.kmAway}`
              : topQuake
                ? `${mapLabels.recentTremor}: M${topQuake.magnitude} · ${topQuake.place}`
                : "\u00A0"}
          </p>
          <span className="shrink-0 text-slate">
            <LiveFreshnessLabel
              status={liveMeta.status}
              lastSyncedAt={lastSyncedAt}
              mapLabels={mapLabels}
            />
          </span>
        </div>
      </div>
    </div>
  );

  const countryDock = (
    <div
      className={
        heroLead
          ? "border-t border-line/80 bg-panel"
          : "border-t border-line bg-panel"
      }
    >
      <div className={heroLead ? "mx-auto max-w-7xl px-5 sm:px-8" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-bone">
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                {isLive && !reduced && (
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full bg-[#10b981] animate-ping ${
                      syncPulse ? "opacity-95" : "opacity-65"
                    }`}
                  />
                )}
                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                    isLive ? "bg-[#10b981]" : "bg-[#f59e0b]"
                  }`}
                />
              </span>
              {statusHeadline}
            </span>
            <LiveStatusClock
              isLive={isLive}
              lastSyncedAt={lastSyncedAt}
              alertCount={alertCount}
              mapLabels={mapLabels}
            />
            <button
              type="button"
              onClick={() => void syncLiveFeeds(true)}
              disabled={refreshing}
              aria-label={mapLabels.refreshAria}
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
                const baseLabel = regionLabelMap[f.id] || f.label;
                const label =
                  f.id === "Alerts" ? `${baseLabel} (${alertCount})` : baseLabel;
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

            <div className="relative w-full sm:w-44">
              <Search
                size={14}
                className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-slate"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={mapLabels.findCountry}
                aria-label={mapLabels.findCountry}
                className="w-full rounded-lg border border-line bg-panel ps-8 pe-2.5 py-1.5 text-[13px] text-bone placeholder:text-slate focus:border-amber focus:outline-none"
              />
            </div>

            {visibleCountries.length > 18 && (
              <button
                type="button"
                onClick={() => setDockExpanded((v) => !v)}
                className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-[13px] font-medium text-mist hover:bg-raised hover:text-bone whitespace-nowrap"
              >
                {dockExpanded
                  ? mapLabels.compact
                  : mapLabels.showAll(visibleCountries.length)}
              </button>
            )}
          </div>
        </div>

        {/* All 54 African Countries — Dedicated GPU-composited scroll layer */}
        <div
          className={`monjed-scroll border-t border-line/80 pb-3 pt-2 pe-1 [contain:layout_paint] ${
            dockExpanded
              ? "max-h-none overflow-visible"
              : "max-h-[192px] overflow-y-auto overscroll-contain"
          }`}
        >
          <CountryDockGrid
            visibleCountries={visibleCountries}
            activeCode={activeNode.code}
            regionFilter={regionFilter}
            heroLead={heroLead}
            onSelect={focusNode}
            emptyNormalText={mapLabels.allNormal}
            emptySearchText={mapLabels.noMatch}
          />
        </div>
      </div>
    </div>
  );

  if (heroLead) {
    return (
      <div className="w-full">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-20 pb-4 sm:pt-24 lg:pt-24 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="min-w-0 lg:col-span-6">{heroLead}</div>
          <div className="min-w-0 lg:col-span-6">{africaViewport}</div>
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
