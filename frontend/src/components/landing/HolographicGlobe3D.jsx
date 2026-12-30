import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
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

const COUNTRY_BY_CODE = new Map(INITIAL_COUNTRIES.map((c) => [c.code, c]));

const REGION_FILTERS = [
  { id: "All", label: "All 54" },
  { id: "Alerts", label: "Alerts" },
  { id: "North Africa", label: "North" },
  { id: "East Africa", label: "East" },
  { id: "West Africa", label: "West" },
  { id: "Central Africa", label: "Central" },
  { id: "Southern Africa", label: "Southern" },
];

// Priority order for collision-free cartographic labeling at overview zoom (selected & alert nations always win)
const SHORT_COUNTRY_LABELS = {
  CD: "DR Congo",
  CF: "CAR",
  GQ: "Eq. Guinea",
  ST: "São Tomé",
  ZA: "South Africa",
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
  "CF", "SS", "GH", "SN", "GN", "CI", "UG", "GA", "CG", "TN",
]);

function computeFeatureCenter(geom) {
  const polys =
    geom?.type === "Polygon"
      ? [geom.coordinates]
      : geom?.type === "MultiPolygon"
        ? geom.coordinates
        : [];
  let bestRing = null;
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
      bestRing = { minLon, maxLon, minLat, maxLat, span };
    }
  }
  if (!bestRing) return null;
  return {
    lon: (bestRing.minLon + bestRing.maxLon) / 2,
    lat: (bestRing.minLat + bestRing.maxLat) / 2,
    span: bestRing.span,
  };
}

// Centered squarely on Africa with full unclipped 3D planetary halo
const AFRICA_CENTER_ROT = { y: -1.90, x: 0.01 };
const HERO_ZOOM = 6.85;
const CARD_ZOOM = 6.95;
const AUTO_REFRESH_MS = 90_000;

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

function pinHexForNode(node) {
  const lvl = severityLevel(node);
  if (lvl === "high") return 0xe11d48;
  if (lvl === "medium" || lvl === "watch") return 0xf59e0b;
  return 0x2dd4bf;
}

function pinCssForNode(node) {
  const lvl = severityLevel(node);
  if (lvl === "high") return "#e11d48";
  if (lvl === "medium" || lvl === "watch") return "#d97706";
  return "#0d9488";
}

function latLonToVec3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function vec3ToLatLon(vec) {
  const n = vec.clone().normalize();
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, n.y))) * (180 / Math.PI);
  const theta = Math.atan2(n.z, -n.x);
  let lon = theta * (180 / Math.PI) - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function findCountryAtLatLon(lat, lon, features) {
  if (Array.isArray(features)) {
    for (const feat of features) {
      const code = feat?.properties?.code;
      const geom = feat?.geometry;
      if (!code || !geom) continue;
      const polys =
        geom.type === "Polygon"
          ? [geom.coordinates]
          : geom.type === "MultiPolygon"
            ? geom.coordinates
            : [];
      for (const poly of polys) {
        if (poly.length > 0 && pointInRing(lon, lat, poly[0])) {
          const hit = COUNTRY_BY_CODE.get(code);
          if (hit) return hit;
        }
      }
    }
  }
  // Fallback nearest African nation within 4.5° (helpful for small island states)
  let best = null;
  let bestDist = 4.5 * 4.5;
  for (const node of INITIAL_COUNTRIES) {
    const dLat = node.lat - lat;
    const dLon = node.lng - lon;
    const d2 = dLat * dLat + dLon * dLon;
    if (d2 < bestDist) {
      bestDist = d2;
      best = node;
    }
  }
  return best;
}

function tracePolygonRings(ctx, geom, W, H) {
  const polys =
    geom.type === "Polygon"
      ? [geom.coordinates]
      : geom.type === "MultiPolygon"
        ? geom.coordinates
        : [];
  for (const poly of polys) {
    for (const ring of poly) {
      if (!ring.length) continue;
      for (let i = 0; i < ring.length; i++) {
        const x = ((ring[i][0] + 180) / 360) * W;
        const y = ((90 - ring[i][1]) / 180) * H;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
  }
}

function drawAfricaOverlayCanvas(canvas, features, {
  showLabels = true,
  activeCode = "EG",
  activeRegionFilter = "All",
  nightMode = false,
  sectors = INITIAL_COUNTRIES,
} = {}) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, W, H);

  // Subtle nautical latitude/longitude graticule (Equator + Prime Meridian + 20° grid)
  ctx.save();
  ctx.strokeStyle = nightMode
    ? "rgba(148, 197, 255, 0.14)"
    : "rgba(220, 238, 255, 0.14)";
  ctx.lineWidth = 1.1;
  for (let lat = -40; lat <= 40; lat += 20) {
    const y = ((90 - lat) / 180) * H;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let lon = -20; lon <= 60; lon += 20) {
    const x = ((lon + 180) / 360) * W;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.restore();

  if (!Array.isArray(features) || features.length === 0) return;

  const liveByCode = new Map(sectors.map((s) => [s.code, s]));

  // 1. Crisp individual country borders over pure photorealistic 3D satellite Earth (no regional splits)
  for (const feat of features) {
    const code = feat?.properties?.code;
    const country = liveByCode.get(code) || COUNTRY_BY_CODE.get(code);
    if (!country || !feat.geometry) continue;

    const lvl = severityLevel(country);
    const inFilter =
      activeRegionFilter === "All" ||
      (activeRegionFilter === "Alerts"
        ? lvl !== "low"
        : country.region === activeRegionFilter);

    ctx.save();
    ctx.beginPath();
    tracePolygonRings(ctx, feat.geometry, W, H);

    // Subtle live hazard highlight ONLY on countries with an active Warning / Advisory
    if (lvl === "high") {
      ctx.fillStyle = "rgba(225, 29, 72, 0.34)";
      ctx.fill("evenodd");
    } else if (lvl === "medium" || lvl === "watch") {
      ctx.fillStyle = "rgba(245, 158, 11, 0.24)";
      ctx.fill("evenodd");
    }

    // Dark subtle contrast halo behind border so borders stay legible on bright Sahara sand
    ctx.strokeStyle = "rgba(8, 18, 36, 0.55)";
    ctx.lineWidth = inFilter ? 3.0 : 1.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Crisp luminous white international border for each of the 54 African nations
    ctx.strokeStyle = inFilter
      ? nightMode
        ? "rgba(186, 224, 255, 0.78)"
        : "rgba(255, 255, 255, 0.78)"
      : "rgba(226, 238, 255, 0.25)";
    ctx.lineWidth = inFilter ? 1.5 : 0.9;
    ctx.stroke();
    ctx.restore();
  }

  // 2. Highlight the currently selected African country with a luminous cobalt-white outline
  for (const feat of features) {
    if (feat?.properties?.code !== activeCode || !feat.geometry) continue;
    ctx.save();
    ctx.beginPath();
    tracePolygonRings(ctx, feat.geometry, W, H);
    ctx.fillStyle = "rgba(59, 130, 246, 0.26)";
    ctx.fill("evenodd");
    ctx.shadowColor = "rgba(255, 255, 255, 0.95)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.2;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  // 3. Collision-free cartographic labels positioned at each country's true polygon center
  if (showLabels) {
    const centerByCode = new Map();
    for (const feat of features) {
      const code = feat?.properties?.code;
      if (!code || !feat.geometry) continue;
      const c = computeFeatureCenter(feat.geometry);
      if (!c) continue;
      const prev = centerByCode.get(code);
      if (!prev || c.span > prev.span) {
        centerByCode.set(code, c);
      }
    }

    const ordered = [...sectors].sort((a, b) => {
      if (a.code === activeCode) return -1;
      if (b.code === activeCode) return 1;
      const aAlert = isAlertCountry(a) ? 1 : 0;
      const bAlert = isAlertCountry(b) ? 1 : 0;
      if (aAlert !== bAlert) return bAlert - aAlert;
      const aPrio = LABEL_PRIORITY.has(a.code) ? 1 : 0;
      const bPrio = LABEL_PRIORITY.has(b.code) ? 1 : 0;
      if (aPrio !== bPrio) return bPrio - aPrio;
      const aSpan = centerByCode.get(a.code)?.span ?? 0;
      const bSpan = centerByCode.get(b.code)?.span ?? 0;
      return bSpan - aSpan;
    });

    const placed = [];
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const node of ordered) {
      const isSelected = node.code === activeCode;
      const lvl = severityLevel(node);
      const inFilter =
        activeRegionFilter === "All" ||
        (activeRegionFilter === "Alerts"
          ? lvl !== "low"
          : node.region === activeRegionFilter);

      if (!inFilter && !isSelected) continue;

      const center = centerByCode.get(node.code);
      const lon = center ? center.lon : node.lng;
      const lat = center ? center.lat : node.lat;
      const span = center?.span ?? 4;

      const labelText = SHORT_COUNTRY_LABELS[node.code] || node.name;
      const baseSize = span >= 80 ? 18 : span >= 28 ? 15 : span >= 8 ? 13 : 11;
      const fontSize = isSelected ? Math.max(baseSize + 3, 18) : baseSize;

      ctx.font = `${isSelected ? 700 : 600} ${fontSize}px "IBM Plex Sans", sans-serif`;
      const tw = ctx.measureText(labelText).width;
      const th = fontSize * 1.15;
      const x = ((lon + 180) / 360) * W;
      const y = ((90 - lat) / 180) * H;
      const box = {
        x1: x - tw / 2 - 4,
        x2: x + tw / 2 + 4,
        y1: y - th / 2 - 2,
        y2: y + th / 2 + 2,
      };

      // Prevent overlapping labels while ALWAYS displaying selected & active-region filtered countries
      const collides =
        !isSelected &&
        placed.some(
          (p) =>
            box.x1 < p.x2 &&
            box.x2 > p.x1 &&
            box.y1 < p.y2 &&
            box.y2 > p.y1
        );
      if (collides) continue;
      placed.push(box);

      ctx.lineWidth = isSelected ? 4.4 : 3.4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(6, 15, 30, 0.90)";
      ctx.strokeText(labelText, x, y);
      ctx.fillStyle = isSelected
        ? "#ffffff"
        : lvl === "high"
          ? "#fda4af"
          : lvl === "medium" || lvl === "watch"
            ? "#fde68a"
            : "rgba(244, 249, 255, 0.95)";
      ctx.fillText(labelText, x, y);
    }
    ctx.restore();
  }
}

// Soft oceanic cloud wisps that stay clear of central Africa
function createSubtleCloudTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const puffs = [
    [0.14, 0.26, 110, 26, 0.20],
    [0.28, 0.34, 95, 22, 0.16],
    [0.36, 0.72, 120, 26, 0.22],
    [0.72, 0.66, 115, 26, 0.20],
    [0.82, 0.32, 110, 24, 0.18],
    [0.18, 0.68, 125, 28, 0.20],
    [0.64, 0.18, 95, 20, 0.16],
    [0.44, 0.14, 90, 20, 0.15],
  ];

  puffs.forEach(([ux, uy, rx, ry, alpha]) => {
    const cx = ux * w;
    const cy = uy * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(245, 251, 255, ${alpha * 0.42})`);
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ATMO_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float rim = clamp(0.72 - dot(vNormal, vViewDir), 0.0, 1.0);
    float intensity = pow(rim, 2.8);
    gl_FragColor = vec4(0.32, 0.68, 1.0, intensity * 0.85);
  }
`;

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "EG",
  onSelectNode,
  heroLead = null,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [sectors, setSectors] = useState(INITIAL_COUNTRIES);
  const [regionFilter, setRegionFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showRegions, setShowRegions] = useState(true);
  const [liveMeta, setLiveMeta] = useState({
    status: "syncing",
    generatedAt: null,
    quakes7d: 0,
    quakes: [],
  });
  const [activeCode, setActiveCode] = useState(selectedCode);
  const [lightingMode, setLightingMode] = useState("day");
  const [utcClock, setUtcClock] = useState(() =>
    new Date().toISOString().slice(11, 19)
  );

  // Locked squarely on Africa with crisp close-up 3D relief
  const defaultZoom = heroLead ? HERO_ZOOM : CARD_ZOOM;
  const targetRotRef = useRef({ ...AFRICA_CENTER_ROT });
  const targetZoomRef = useRef(defaultZoom);
  const pauseAutoSecRef = useRef(0);
  const activeCodeRef = useRef(selectedCode);
  const lightingModeRef = useRef("day");
  const showRegionsRef = useRef(true);
  const regionFilterRef = useRef("All");
  const geoFeaturesRef = useRef(null);
  const overlayDirtyRef = useRef(true);
  const liveDataRef = useRef({ sectors: INITIAL_COUNTRIES, quakes: [] });
  const onSelectNodeRef = useRef(onSelectNode);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  const activeNode =
    sectors.find((n) => n.code === activeCode) || sectors[0];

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

  useEffect(() => {
    const id = setInterval(() => {
      setUtcClock(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Load crisp 50m local GeoJSON for all 54 African countries
  useEffect(() => {
    let active = true;
    fetch("/geo/africa-countries.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((fc) => {
        if (!active || !Array.isArray(fc?.features)) return;
        geoFeaturesRef.current = fc.features;
        overlayDirtyRef.current = true;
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
      liveDataRef.current = { sectors: merged, quakes };
      overlayDirtyRef.current = true;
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

  const focusNode = useCallback((node) => {
    setActiveCode(node.code);
    activeCodeRef.current = node.code;
    overlayDirtyRef.current = true;
    onSelectNodeRef.current?.(node);
    const lonRad = (node.lng * Math.PI) / 180;
    const latRad = (node.lat * Math.PI) / 180;
    targetRotRef.current = {
      y: Math.max(-2.6, Math.min(-1.2, -Math.PI / 2 - lonRad)),
      x: Math.max(-0.58, Math.min(0.58, latRad * 0.65)),
    };
    pauseAutoSecRef.current = 10;
  }, []);

  function selectRegionFilter(nextRegion) {
    setRegionFilter(nextRegion);
    regionFilterRef.current = nextRegion;
    overlayDirtyRef.current = true;
    const regionCenters = {
      "North Africa": { lat: 25, lng: 14 },
      "West Africa": { lat: 11, lng: -4 },
      "Central Africa": { lat: 0, lng: 19 },
      "East Africa": { lat: 3, lng: 37 },
      "Southern Africa": { lat: -22, lng: 24 },
    };
    const center = regionCenters[nextRegion];
    if (center) {
      targetRotRef.current = {
        y: -Math.PI / 2 - (center.lng * Math.PI) / 180,
        x: Math.max(-0.58, Math.min(0.58, (center.lat * Math.PI) / 180 * 0.65)),
      };
      pauseAutoSecRef.current = 10;
    } else if (nextRegion === "All") {
      targetRotRef.current = { ...AFRICA_CENTER_ROT };
    }
  }

  function adjustZoom(delta) {
    targetZoomRef.current = Math.max(3.65, Math.min(6.75, targetZoomRef.current + delta));
    pauseAutoSecRef.current = Math.max(pauseAutoSecRef.current, 6);
  }

  function resetView() {
    targetRotRef.current = { ...AFRICA_CENTER_ROT };
    targetZoomRef.current = defaultZoom;
    pauseAutoSecRef.current = 4;
  }

  function toggleLighting() {
    setLightingMode((prev) => {
      const next = prev === "day" ? "night" : "day";
      lightingModeRef.current = next;
      overlayDirtyRef.current = true;
      return next;
    });
  }

  function toggleRegions() {
    setShowRegions((prev) => {
      const next = !prev;
      showRegionsRef.current = next;
      overlayDirtyRef.current = true;
      return next;
    });
  }

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      const t = setTimeout(() => setWebglFailed(true), 0);
      return () => clearTimeout(t);
    }

    const dom = renderer.domElement;
    dom.style.position = "absolute";
    dom.style.inset = "0";
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    dom.style.cursor = "grab";
    dom.style.touchAction = "pan-y";

    let lastW = Math.max(240, Math.round(container.clientWidth || 620));
    let lastH = Math.max(240, Math.round(container.clientHeight || 470));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(lastW, lastH, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = "";
    container.appendChild(dom);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, lastW / lastH, 0.1, 120);
    camera.position.set(0, 0.02, targetZoomRef.current);

    const disposables = [];

    // Crisp three-point orbital daylight studio lighting for deep 3D relief
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.92);
    scene.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x162d4c, 0.72);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfffdf5, 2.55);
    sunLight.position.set(4.2, 2.6, 7.2);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rimLight.position.set(-6.5, -1.8, -4.2);
    scene.add(rimLight);

    const loader = new THREE.TextureLoader();
    const loadTex = (path, isColor = false) => {
      const tex = loader.load(path);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      disposables.push(tex);
      return tex;
    };

    const blueMarbleMap = loadTex("/textures/earth_blue_marble.jpg", true);
    const nightMap = loadTex("/textures/earth_night.jpg", true);
    const topologyMap = loadTex("/textures/earth_topology.png", false);
    const waterMap = loadTex("/textures/earth_water.png", false);
    const smoothCloudMap = createSubtleCloudTexture();
    disposables.push(smoothCloudMap);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.85;

    // 1. Photorealistic 3D Earth Sphere (NASA Blue Marble + real terrain relief + ocean specular)
    const earthGeo = new THREE.SphereGeometry(R, 128, 96);
    const earthMat = new THREE.MeshPhongMaterial({
      map: blueMarbleMap,
      bumpMap: topologyMap,
      bumpScale: 0.085,
      specularMap: waterMap,
      specular: new THREE.Color(0x6aa0e6),
      shininess: 28,
      emissive: new THREE.Color(0x091426),
      emissiveIntensity: 0.22,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // 2. High-Res 54-Country Africa Borders & Translucent Regional Overlay draped on 3D relief
    const overlayCanvas = document.createElement("canvas");
    overlayCanvas.width = 4096;
    overlayCanvas.height = 2048;
    const overlayTex = new THREE.CanvasTexture(overlayCanvas);
    overlayTex.colorSpace = THREE.SRGBColorSpace;
    overlayTex.anisotropy = 8;
    overlayTex.minFilter = THREE.LinearMipmapLinearFilter;
    overlayTex.magFilter = THREE.LinearFilter;
    disposables.push(overlayTex);

    const overlayGeo = new THREE.SphereGeometry(R * 1.0032, 128, 96);
    const overlayMat = new THREE.MeshPhongMaterial({
      map: overlayTex,
      bumpMap: topologyMap,
      bumpScale: 0.055,
      transparent: true,
      depthWrite: false,
      shininess: 8,
    });
    const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
    globeGroup.add(overlayMesh);
    disposables.push(overlayGeo, overlayMat);

    // 3. Soft Drifting Oceanic Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(R * 1.014, 88, 64);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: smoothCloudMap,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    // 4. Photorealistic Rayleigh Atmospheric Limb Glow
    const atmoGeo = new THREE.SphereGeometry(R * 1.068, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    // 5. Refined Live Country Pins for all 54 African nations
    const pulseRings = [];
    const pinMeshes = {};
    const sharedRingGeo = new THREE.RingGeometry(0.022, 0.036, 24);
    const sharedDotGeo = new THREE.SphereGeometry(0.0145, 10, 10);
    disposables.push(sharedRingGeo, sharedDotGeo);

    INITIAL_COUNTRIES.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lng, R * 1.010);
      const color = pinHexForNode(node);

      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(sharedDotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.003));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { code: node.code, phase: idx * 0.23, isAlert: false };
      globeGroup.add(ring);
      pulseRings.push(ring);
      pinMeshes[node.code] = { dotMat, ringMat, ring };
      disposables.push(ringMat);
    });

    // 6. Live Africa-Footprint Seismic Epicenter Rings
    const quakeGroup = new THREE.Group();
    globeGroup.add(quakeGroup);
    const quakeRings = [];
    let plottedQuakeKey = "";
    let appliedLightMode = "day";

    function syncLiveVisuals() {
      const { sectors: currentSectors, quakes } = liveDataRef.current;
      currentSectors.forEach((node) => {
        const entry = pinMeshes[node.code];
        if (!entry) return;
        const hex = pinHexForNode(node);
        entry.dotMat.color.setHex(hex);
        entry.ringMat.color.setHex(hex);
        entry.ring.userData.isAlert = isAlertCountry(node);
      });

      if (overlayDirtyRef.current && geoFeaturesRef.current) {
        overlayDirtyRef.current = false;
        drawAfricaOverlayCanvas(overlayCanvas, geoFeaturesRef.current, {
          showLabels: showRegionsRef.current,
          activeCode: activeCodeRef.current,
          activeRegionFilter: regionFilterRef.current,
          nightMode: lightingModeRef.current === "night",
          sectors: liveDataRef.current.sectors,
        });
        overlayTex.needsUpdate = true;
      }

      if (appliedLightMode !== lightingModeRef.current) {
        appliedLightMode = lightingModeRef.current;
        if (appliedLightMode === "night") {
          earthMat.map = nightMap;
          earthMat.emissiveMap = nightMap;
          earthMat.emissive.setHex(0xffffff);
          earthMat.emissiveIntensity = 0.95;
          sunLight.intensity = 0.45;
          ambientLight.intensity = 0.55;
          cloudMat.opacity = 0.12;
        } else {
          earthMat.map = blueMarbleMap;
          earthMat.emissiveMap = null;
          earthMat.emissive.setHex(0x091426);
          earthMat.emissiveIntensity = 0.22;
          sunLight.intensity = 2.55;
          ambientLight.intensity = 0.92;
          cloudMat.opacity = 0.34;
        }
        earthMat.needsUpdate = true;
      }

      const nextQuakeKey = quakes.map((q) => q.id).join(",");
      if (nextQuakeKey !== plottedQuakeKey) {
        plottedQuakeKey = nextQuakeKey;
        while (quakeGroup.children.length > 0) {
          const child = quakeGroup.children.pop();
          child.geometry?.dispose?.();
          child.material?.dispose?.();
        }
        quakeRings.length = 0;

        quakes.slice(0, 14).forEach((ev, idx) => {
          const pos = latLonToVec3(ev.lat, ev.lng, R * 1.015);
          const qColor = ev.magnitude >= 6.0 ? 0xe11d48 : 0xf59e0b;
          const qRingGeo = new THREE.RingGeometry(0.022, 0.036, 20);
          const qRingMat = new THREE.MeshBasicMaterial({
            color: qColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          });
          const qRing = new THREE.Mesh(qRingGeo, qRingMat);
          qRing.position.copy(pos);
          qRing.lookAt(pos.clone().multiplyScalar(2));
          qRing.userData = { phase: idx * 0.37, mag: ev.magnitude };
          quakeGroup.add(qRing);
          quakeRings.push(qRing);
        });
      }
    }

    // Interactive Drag (clamped around Africa) + Direct Click-to-Select Country Raycaster
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let movedDist = 0;
    let prevX = 0;
    let prevY = 0;

    function onPointerDown(e) {
      isDragging = true;
      movedDist = 0;
      pauseAutoSecRef.current = 60;
      dom.style.cursor = "grabbing";
      prevX = e.clientX;
      prevY = e.clientY;
    }

    function onPointerMove(e) {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      movedDist += Math.abs(dx) + Math.abs(dy);
      prevX = e.clientX;
      prevY = e.clientY;
      // Keep interactive rotation focused on Africa's hemisphere
      targetRotRef.current.y = Math.max(
        -2.65,
        Math.min(-1.18, targetRotRef.current.y + dx * 0.006)
      );
      targetRotRef.current.x = Math.max(
        -0.62,
        Math.min(0.62, targetRotRef.current.x + dy * 0.0055)
      );
      if (reduced) renderFrame(0.016);
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      isDragging = false;
      dom.style.cursor = "grab";
      pauseAutoSecRef.current = 5;

      // Clean click directly on any of the 54 African countries on the 3D globe
      if (movedDist < 6) {
        const rect = dom.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(earthMesh, false);
        if (hits.length > 0) {
          const localPt = globeGroup.worldToLocal(hits[0].point.clone());
          const { lat, lon } = vec3ToLatLon(localPt);
          const matched = findCountryAtLatLon(lat, lon, geoFeaturesRef.current);
          if (matched) {
            const liveMatched =
              liveDataRef.current.sectors.find((s) => s.code === matched.code) ||
              matched;
            focusNode(liveMatched);
          }
        }
      }
    }

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    let rafId = 0;
    let inViewport = true;
    let tabVisible = document.visibilityState === "visible";
    let elapsed = 0;
    let lastNow = 0;

    function shouldAnimate() {
      return inViewport && tabVisible && !reduced;
    }

    function renderFrame(dt) {
      elapsed += dt;
      syncLiveVisuals();

      if (pauseAutoSecRef.current > 0) {
        pauseAutoSecRef.current = Math.max(0, pauseAutoSecRef.current - dt);
      }

      // Gentle bounded 3D orbital sway locked on Africa (never spins away to Pacific)
      let desiredY = targetRotRef.current.y;
      let desiredX = targetRotRef.current.x;
      if (!reduced && !isDragging && pauseAutoSecRef.current <= 0) {
        desiredY = AFRICA_CENTER_ROT.y + Math.sin(elapsed * 0.28) * 0.14;
        desiredX = AFRICA_CENTER_ROT.x + Math.cos(elapsed * 0.22) * 0.045;
      }

      const damp = 1 - Math.exp(-4.5 * dt);
      globeGroup.rotation.y += (desiredY - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (desiredX - globeGroup.rotation.x) * damp;
      camera.position.z += (targetZoomRef.current - camera.position.z) * damp;

      if (!reduced) {
        cloudMesh.rotation.y += 0.008 * dt;

        pulseRings.forEach((ring) => {
          const isSelected = ring.userData.code === activeCodeRef.current;
          const isAlert = ring.userData.isAlert;
          if (!isSelected && !isAlert) {
            ring.material.opacity = 0;
            return;
          }
          const cycle = (elapsed * (isSelected ? 1.15 : 0.8) + ring.userData.phase) % 1;
          const s = isSelected ? 0.9 + cycle * 2.7 : 0.85 + cycle * 1.9;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * (isSelected ? 0.95 : 0.72);
        });

        quakeRings.forEach((qr) => {
          const cycle = (elapsed * 0.85 + qr.userData.phase) % 1;
          const s = 0.8 + cycle * (1.6 + Math.max(0, qr.userData.mag - 2) * 0.38);
          qr.scale.set(s, s, 1);
          qr.material.opacity = (1 - cycle) * 0.82;
        });
      }

      renderer.render(scene, camera);
    }

    function tick(now) {
      rafId = 0;
      if (!shouldAnimate()) return;
      const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0.016;
      lastNow = now;
      renderFrame(dt);
      rafId = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (rafId || !shouldAnimate()) return;
      lastNow = 0;
      rafId = requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (!rafId) return;
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        inViewport = entry.isIntersecting;
        if (inViewport && tabVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const onVisibility = () => {
      tabVisible = document.visibilityState === "visible";
      if (tabVisible && inViewport) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onContextLost = (e) => {
      e.preventDefault();
      stopLoop();
    };
    const onContextRestored = () => startLoop();
    dom.addEventListener("webglcontextlost", onContextLost);
    dom.addEventListener("webglcontextrestored", onContextRestored);

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW < 50 || nextH < 50 || (nextW === lastW && nextH === lastH)) {
        return;
      }
      lastW = nextW;
      lastH = nextH;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(nextW, nextH, false);
      if (reduced) renderFrame(0.016);
    });
    ro.observe(container);

    renderFrame(0.016);
    startLoop();

    return () => {
      stopLoop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("webglcontextlost", onContextLost);
      dom.removeEventListener("webglcontextrestored", onContextRestored);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      while (quakeGroup.children.length > 0) {
        const child = quakeGroup.children.pop();
        child.geometry?.dispose?.();
        child.material?.dispose?.();
      }
      new Set(disposables).forEach((d) => d.dispose?.());
      scene.clear();
      renderer.dispose();
      dom.remove();
    };
  }, [reduced, focusNode]);

  const isLive = liveMeta.status === "live";
  const topQuake = liveMeta.quakes[0] || null;
  const statusHeadline = isLive
    ? "Africa live monitor · 54 countries"
    : liveMeta.status === "syncing"
      ? "Syncing 54 countries"
      : "Regional monitor · Recent snapshot";

  const globeViewport = (
    <div
      className={
        heroLead
          ? "relative h-[380px] sm:h-[450px] lg:h-[510px] w-full overflow-hidden"
          : "relative h-[350px] sm:h-[400px] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_48%,#13284f_0%,#0b1831_58%,#060d1c_100%)]"
      }
    >
      {heroLead && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_52%_50%,rgba(26,70,196,0.16)_0%,rgba(26,70,196,0.05)_44%,transparent_70%)] dark:bg-[radial-gradient(circle_at_52%_50%,rgba(59,130,246,0.24)_0%,rgba(16,37,74,0.14)_46%,transparent_72%)]"
        />
      )}
      {webglFailed ? (
        <div className="flex h-full items-center justify-center p-6 text-sm text-slate">
          Regional monitoring active
        </div>
      ) : (
        <div
          ref={mountRef}
          className="relative h-full w-full overflow-hidden"
          aria-label="Interactive photorealistic 3D Earth focused on all 54 African countries"
        />
      )}

      {/* Top-Right Compact Controls */}
      <div className="absolute right-2 sm:right-3 top-2 sm:top-3 flex items-center overflow-hidden rounded-lg border border-line bg-panel/92 backdrop-blur-md divide-x divide-line text-[13px] font-medium text-bone shadow-sm">
        <button
          type="button"
          onClick={() => adjustZoom(-0.55)}
          aria-label="Zoom in"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(0.55)}
          aria-label="Zoom out"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          −
        </button>
        <button
          type="button"
          onClick={toggleRegions}
          className="px-3 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          {showRegions ? "Hide names" : "Show names"}
        </button>
        <button
          type="button"
          onClick={toggleLighting}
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
      <div className="pointer-events-none absolute left-2 sm:left-3 bottom-2 sm:bottom-3 max-w-[320px] rounded-xl border border-line bg-panel/95 backdrop-blur-md px-4 py-3 shadow-sm">
        <p className="text-[13px] text-slate tabular-nums">
          {activeNode.region} · {isLive ? "Live" : "Updating"}
        </p>
        <p className="mt-0.5 text-base font-bold text-bone">
          {activeNode.name}
          <span className="font-normal text-mist"> · {activeNode.city}</span>
        </p>
        <p className="mt-1 text-[13px] font-semibold text-amber tabular-nums">
          Flood {activeNode.flood_score} ({String(activeNode.flood_level).toLowerCase()}) · Seismic {activeNode.earthquake_score} ({String(activeNode.earthquake_level).toLowerCase()})
        </p>
        {activeNode.rainfall_24h_mm !== null && (
          <p className="mt-0.5 text-[13px] text-mist tabular-nums">
            24h rain {activeNode.rainfall_24h_mm} mm
            {activeNode.temperature_c !== null ? ` · ${activeNode.temperature_c}°C` : ""}
            {activeNode.wind_kmh !== null ? ` · ${activeNode.wind_kmh} km/h` : ""}
          </p>
        )}
        {activeNode.nearest_quake ? (
          <p className="mt-1 text-[13px] font-medium text-warn truncate tabular-nums">
            Nearby tremor: M{activeNode.nearest_quake.magnitude} · {activeNode.nearest_quake.distance_km} km away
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
        <div className="mx-auto max-w-7xl px-5 sm:px-8 pt-20 pb-3 sm:pt-24 lg:pt-24 lg:pb-4 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="min-w-0 lg:col-span-5">{heroLead}</div>
          <div className="min-w-0 lg:col-span-7">{globeViewport}</div>
        </div>
        {countryDock}
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
      {globeViewport}
      {countryDock}
    </div>
  );
}
