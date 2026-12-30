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

const REGION_FILTERS = [
  { id: "All", label: "All 54" },
  { id: "Alerts", label: "Alerts" },
  { id: "North Africa", label: "North" },
  { id: "East Africa", label: "East" },
  { id: "West Africa", label: "West" },
  { id: "Central Africa", label: "Central" },
  { id: "Southern Africa", label: "Southern" },
];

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
  return 0x10b981;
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

// Smooth, artifact-free procedural cloud wisps
function createSmoothCloudTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const puffs = [
    [0.12, 0.25, 110, 26, 0.22],
    [0.24, 0.30, 95, 22, 0.20],
    [0.42, 0.56, 85, 20, 0.18],
    [0.54, 0.62, 75, 18, 0.16],
    [0.64, 0.68, 120, 28, 0.23],
    [0.72, 0.42, 105, 24, 0.18],
    [0.84, 0.30, 115, 26, 0.20],
    [0.34, 0.72, 130, 28, 0.22],
    [0.48, 0.22, 95, 22, 0.16],
    [0.61, 0.26, 90, 20, 0.15],
    [0.18, 0.66, 120, 26, 0.20],
    [0.78, 0.74, 135, 30, 0.23],
  ];

  puffs.forEach(([ux, uy, rx, ry, alpha]) => {
    const cx = ux * w;
    const cy = uy * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(248, 252, 255, ${alpha * 0.45})`);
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
    float rim = clamp(0.74 - dot(vNormal, vViewDir), 0.0, 1.0);
    float intensity = pow(rim, 3.0);
    gl_FragColor = vec4(0.36, 0.70, 1.0, intensity * 0.82);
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

  // Full unclipped Earth centered squarely on Africa
  const targetRotRef = useRef({ y: -1.98, x: 0.08 });
  const targetZoomRef = useRef(heroLead ? 6.6 : 6.55);
  const pauseAutoSecRef = useRef(0);
  const activeCodeRef = useRef(selectedCode);
  const lightingModeRef = useRef("day");
  const liveDataRef = useRef({ sectors: INITIAL_COUNTRIES, quakes: [] });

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
    // Keep active alert countries cleanly surfaced first when viewing All/Alerts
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

  // Fetch immediately on mount + auto-refresh every 90s for real moment-by-moment updates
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

  function focusNode(node) {
    setActiveCode(node.code);
    activeCodeRef.current = node.code;
    onSelectNode?.(node);
    const lonRad = (node.lng * Math.PI) / 180;
    const latRad = (node.lat * Math.PI) / 180;
    targetRotRef.current = {
      y: -Math.PI / 2 - lonRad,
      x: Math.max(-0.62, Math.min(0.62, latRad * 0.62)),
    };
    pauseAutoSecRef.current = 8;
  }

  function adjustZoom(delta) {
    targetZoomRef.current = Math.max(4.35, Math.min(7.4, targetZoomRef.current + delta));
    pauseAutoSecRef.current = Math.max(pauseAutoSecRef.current, 5);
  }

  function resetView() {
    targetRotRef.current = { y: -1.98, x: 0.08 };
    targetZoomRef.current = heroLead ? 6.6 : 6.55;
    pauseAutoSecRef.current = 4;
  }

  function toggleLighting() {
    setLightingMode((prev) => {
      const next = prev === "day" ? "night" : "day";
      lightingModeRef.current = next;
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

    let lastW = Math.max(240, Math.round(container.clientWidth || 560));
    let lastH = Math.max(240, Math.round(container.clientHeight || 370));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(lastW, lastH, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = "";
    container.appendChild(dom);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, lastW / lastH, 0.1, 120);
    camera.position.set(0, 0.04, targetZoomRef.current);

    const disposables = [];

    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e3a5f, 0.65);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
    sunLight.position.set(4.5, 2.8, 7.5);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.8);
    rimLight.position.set(-6.0, -1.5, -4.5);
    scene.add(rimLight);

    // Subtle starfield
    const starCount = 280;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = ((i * 73.13) % 1000) / 1000;
      const v = ((i * 197.71) % 1000) / 1000;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 20 + (i % 9);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2ecff,
      size: 0.055,
      transparent: true,
      opacity: 0.34,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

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
    const smoothCloudMap = createSmoothCloudTexture();
    disposables.push(smoothCloudMap);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.78;

    const earthGeo = new THREE.SphereGeometry(R, 128, 96);
    const earthMat = new THREE.MeshPhongMaterial({
      map: blueMarbleMap,
      bumpMap: topologyMap,
      bumpScale: 0.055,
      specularMap: waterMap,
      specular: new THREE.Color(0x5b8fd6),
      shininess: 22,
      emissive: new THREE.Color(0x0b1628),
      emissiveIntensity: 0.25,
    });
    globeGroup.add(new THREE.Mesh(earthGeo, earthMat));
    disposables.push(earthGeo, earthMat);

    const cloudGeo = new THREE.SphereGeometry(R * 1.012, 88, 64);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: smoothCloudMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    const atmoGeo = new THREE.SphereGeometry(R * 1.072, 64, 64);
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

    // Plot all 54 African countries cleanly; pulse rings ONLY on selected + active Warning/Advisory pins
    const pulseRings = [];
    const pinMeshes = {};
    const sharedRingGeo = new THREE.RingGeometry(0.028, 0.044, 24);
    const sharedDotGeo = new THREE.SphereGeometry(0.022, 10, 10);
    disposables.push(sharedRingGeo, sharedDotGeo);

    INITIAL_COUNTRIES.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lng, R * 1.016);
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

    // Dynamic seismic epicenters matched to the Warning (M>=6) / Advisory (M<6) scale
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

      if (appliedLightMode !== lightingModeRef.current) {
        appliedLightMode = lightingModeRef.current;
        if (appliedLightMode === "night") {
          earthMat.map = nightMap;
          earthMat.emissiveMap = nightMap;
          earthMat.emissive.setHex(0xffffff);
          earthMat.emissiveIntensity = 0.95;
          sunLight.intensity = 0.45;
          ambientLight.intensity = 0.55;
          cloudMat.opacity = 0.14;
        } else {
          earthMat.map = blueMarbleMap;
          earthMat.emissiveMap = null;
          earthMat.emissive.setHex(0x0b1628);
          earthMat.emissiveIntensity = 0.25;
          sunLight.intensity = 2.35;
          ambientLight.intensity = 0.85;
          cloudMat.opacity = 0.62;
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
          const pos = latLonToVec3(ev.lat, ev.lng, R * 1.02);
          // Match exact legend: Warning (red) ONLY for major M>=6.0, Advisory (amber) for M<6.0
          const qColor = ev.magnitude >= 6.0 ? 0xe11d48 : 0xf59e0b;
          const qRingGeo = new THREE.RingGeometry(0.024, 0.04, 20);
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

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;

    function onPointerDown(e) {
      isDragging = true;
      pauseAutoSecRef.current = 60;
      dom.style.cursor = "grabbing";
      prevX = e.clientX;
      prevY = e.clientY;
    }
    function onPointerMove(e) {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotRef.current.y += dx * 0.0065;
      targetRotRef.current.x = Math.max(
        -0.75,
        Math.min(0.75, targetRotRef.current.x + dy * 0.0055)
      );
      if (reduced) renderFrame(0.016);
    }
    function onPointerUp() {
      if (!isDragging) return;
      isDragging = false;
      dom.style.cursor = "grab";
      pauseAutoSecRef.current = 4;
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
      if (!reduced && !isDragging && pauseAutoSecRef.current <= 0) {
        targetRotRef.current.y += 0.034 * dt;
      }

      const damp = 1 - Math.exp(-4.5 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;
      camera.position.z += (targetZoomRef.current - camera.position.z) * damp;

      if (!reduced) {
        cloudMesh.rotation.y += 0.012 * dt;

        pulseRings.forEach((ring) => {
          const isSelected = ring.userData.code === activeCodeRef.current;
          const isAlert = ring.userData.isAlert;
          if (!isSelected && !isAlert) {
            ring.material.opacity = 0;
            return;
          }
          const cycle = (elapsed * (isSelected ? 1.15 : 0.8) + ring.userData.phase) % 1;
          const s = isSelected ? 0.9 + cycle * 2.9 : 0.85 + cycle * 2.0;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * (isSelected ? 0.95 : 0.72);
        });

        quakeRings.forEach((qr) => {
          const cycle = (elapsed * 0.85 + qr.userData.phase) % 1;
          const s = 0.8 + cycle * (1.7 + Math.max(0, qr.userData.mag - 2) * 0.4);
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
  }, [reduced]);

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
          ? "relative h-[360px] sm:h-[430px] lg:h-[470px] w-full overflow-hidden"
          : "relative h-[330px] sm:h-[370px] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_48%,#13284f_0%,#0b1831_58%,#060d1c_100%)]"
      }
    >
      {heroLead && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_52%_50%,rgba(29,78,216,0.16)_0%,rgba(29,78,216,0.05)_44%,transparent_70%)] dark:bg-[radial-gradient(circle_at_52%_50%,rgba(59,130,246,0.24)_0%,rgba(16,37,74,0.14)_46%,transparent_72%)]"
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
          aria-label="Interactive 3D Earth showing live weather and seismic monitoring across all 54 African countries"
        />
      )}

      {/* Top-Right Compact Controls */}
      <div className="absolute right-2 sm:right-3 top-2 sm:top-3 flex items-center overflow-hidden rounded-lg border border-line bg-panel/92 backdrop-blur-md divide-x divide-line text-[13px] font-medium text-bone shadow-sm">
        <button
          type="button"
          onClick={() => adjustZoom(-0.7)}
          aria-label="Zoom in"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(0.7)}
          aria-label="Zoom out"
          className="px-2.5 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          −
        </button>
        <button
          type="button"
          onClick={toggleLighting}
          className="px-3 py-1.5 hover:bg-raised transition-colors duration-150 ease-monjed"
        >
          {lightingMode === "day" ? "Night view" : "Day view"}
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
          {activeNode.coords} · {isLive ? "Live" : "Updating"}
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
          ? "border-t border-line/80 bg-panel/80 backdrop-blur-md"
          : "border-t border-line bg-panel"
      }
    >
      <div className={heroLead ? "mx-auto max-w-7xl px-5 sm:px-8" : ""}>
        {/* Status + Region Filter Bar + Instant Search */}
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
                    onClick={() => setRegionFilter(f.id)}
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
