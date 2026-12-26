import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fetchLiveFeeds } from "../../lib/liveFeeds.js";

const INITIAL_COUNTRIES = [
  { code: "EG", name: "Egypt", city: "Cairo", region: "North Africa", lat: 30.04, lng: 31.24, coords: "30.04°N 31.24°E" },
  { code: "KE", name: "Kenya", city: "Kisumu", region: "East Africa", lat: -0.09, lng: 34.77, coords: "00.09°S 34.77°E" },
  { code: "MA", name: "Morocco", city: "Al Haouz", region: "North Africa", lat: 31.34, lng: -7.95, coords: "31.34°N 07.95°W" },
  { code: "SO", name: "Somalia", city: "Beledweyne", region: "East Africa", lat: 4.74, lng: 45.2, coords: "04.74°N 45.20°E" },
  { code: "MZ", name: "Mozambique", city: "Beira", region: "Southern Africa", lat: -19.84, lng: 34.84, coords: "19.84°S 34.84°E" },
  { code: "NG", name: "Nigeria", city: "Lokoja", region: "West Africa", lat: 7.8, lng: 6.74, coords: "07.80°N 06.74°E" },
  { code: "ET", name: "Ethiopia", city: "Awash", region: "East Africa", lat: 8.99, lng: 40.17, coords: "08.99°N 40.17°E" },
  { code: "ZA", name: "South Africa", city: "Durban", region: "Southern Africa", lat: -29.86, lng: 31.02, coords: "29.86°S 31.02°E" },
  { code: "SD", name: "Sudan", city: "Khartoum", region: "East Africa", lat: 15.5, lng: 32.56, coords: "15.50°N 32.56°E" },
  { code: "LY", name: "Libya", city: "Derna", region: "North Africa", lat: 32.76, lng: 22.64, coords: "32.76°N 22.64°E" },
  { code: "DZ", name: "Algeria", city: "Algiers", region: "North Africa", lat: 36.75, lng: 3.06, coords: "36.75°N 03.06°E" },
  { code: "CD", name: "DR Congo", city: "Goma", region: "Central Africa", lat: -1.66, lng: 29.22, coords: "01.66°S 29.22°E" },
  { code: "TZ", name: "Tanzania", city: "Dar es Salaam", region: "East Africa", lat: -6.79, lng: 39.21, coords: "06.79°S 39.21°E" },
  { code: "UG", name: "Uganda", city: "Kasese", region: "East Africa", lat: 0.18, lng: 30.08, coords: "00.18°N 30.08°E" },
  { code: "MG", name: "Madagascar", city: "Toamasina", region: "Southern Africa", lat: -18.14, lng: 49.4, coords: "18.14°S 49.40°E" },
  { code: "MW", name: "Malawi", city: "Blantyre", region: "Southern Africa", lat: -15.79, lng: 35.01, coords: "15.79°S 35.01°E" },
  { code: "GH", name: "Ghana", city: "Accra", region: "West Africa", lat: 5.6, lng: -0.19, coords: "05.60°N 00.19°W" },
  { code: "CM", name: "Cameroon", city: "Douala", region: "Central Africa", lat: 4.05, lng: 9.77, coords: "04.05°N 09.77°E" },
  { code: "TD", name: "Chad", city: "N'Djamena", region: "Central Africa", lat: 12.13, lng: 15.05, coords: "12.13°N 15.05°E" },
  { code: "SS", name: "South Sudan", city: "Bor", region: "East Africa", lat: 6.21, lng: 31.56, coords: "06.21°N 31.56°E" },
].map((c) => ({
  ...c,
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
  { id: "All", label: "All 20" },
  { id: "North Africa", label: "North" },
  { id: "East Africa", label: "East" },
  { id: "West & Central", label: "West & Central" },
  { id: "Southern Africa", label: "Southern" },
];

function severityLevel(node) {
  const f = String(node.flood_level || "low").toLowerCase();
  const q = String(node.earthquake_level || "low").toLowerCase();
  if (f === "critical" || f === "high" || q === "critical" || q === "high") return "high";
  if (f === "moderate" || f === "medium" || q === "moderate" || q === "medium") return "medium";
  if ((node.rainfall_24h_mm ?? 0) >= 15 || node.nearest_quake) return "watch";
  return "low";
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

// Smooth, artifact-free procedural cloud wisps (soft radial feathers, zero 1-bit PNG blocks)
function createSmoothCloudTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  // Subtle deterministic weather bands along trade-wind and mid-latitude belts
  const puffs = [
    [0.12, 0.25, 110, 26, 0.24],
    [0.24, 0.30, 95, 22, 0.22],
    [0.42, 0.56, 85, 20, 0.20],
    [0.54, 0.62, 75, 18, 0.18],
    [0.64, 0.68, 120, 28, 0.25],
    [0.72, 0.42, 105, 24, 0.20],
    [0.84, 0.30, 115, 26, 0.22],
    [0.34, 0.72, 130, 28, 0.24],
    [0.48, 0.22, 95, 22, 0.18],
    [0.61, 0.26, 90, 20, 0.17],
    [0.18, 0.66, 120, 26, 0.22],
    [0.78, 0.74, 135, 30, 0.25],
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
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [sectors, setSectors] = useState(INITIAL_COUNTRIES);
  const [regionFilter, setRegionFilter] = useState("All");
  const [liveMeta, setLiveMeta] = useState({
    status: "syncing",
    generatedAt: null,
    quakes7d: 0,
    quakes: [],
  });
  const [activeCode, setActiveCode] = useState(selectedCode);
  const [lightingMode, setLightingMode] = useState("day"); // "day" | "night"
  const [utcClock, setUtcClock] = useState(() =>
    new Date().toISOString().slice(11, 19)
  );

  // Full unclipped Earth centered squarely on Africa (lon ~22°E, lat ~4°N)
  const targetRotRef = useRef({ y: -1.98, x: 0.1 });
  const targetZoomRef = useRef(6.55);
  const pauseAutoSecRef = useRef(0);
  const activeCodeRef = useRef(selectedCode);
  const lightingModeRef = useRef("day");
  const liveDataRef = useRef({ sectors: INITIAL_COUNTRIES, quakes: [] });

  const activeNode =
    sectors.find((n) => n.code === activeCode) || sectors[0];

  const visibleCountries = useMemo(() => {
    if (regionFilter === "All") return sectors;
    if (regionFilter === "West & Central") {
      return sectors.filter(
        (c) => c.region === "West Africa" || c.region === "Central Africa"
      );
    }
    return sectors.filter((c) => c.region === regionFilter);
  }, [sectors, regionFilter]);

  useEffect(() => {
    const id = setInterval(() => {
      setUtcClock(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Fetch genuine live weather & seismic telemetry for all 20 African countries
  useEffect(() => {
    let active = true;
    fetchLiveFeeds()
      .then((data) => {
        if (!active || !Array.isArray(data?.zones)) return;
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
      })
      .catch(() => {
        if (!active) return;
        setLiveMeta((prev) => ({ ...prev, status: "offline" }));
      });
    return () => {
      active = false;
    };
  }, []);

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
    targetRotRef.current = { y: -1.98, x: 0.1 };
    targetZoomRef.current = 6.55;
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
    let lastH = Math.max(240, Math.round(container.clientHeight || 420));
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

    // Physically balanced studio orbital lighting (crisp, bright, luminous)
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

    // Subtle deep-space stars
    const starCount = 300;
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
      opacity: 0.36,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

    // Load ultra-clean NASA Blue Marble + lossless topology bump + water specular + night lights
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

    // 1. Photorealistic NASA Blue Marble Sphere (clean MeshPhongMaterial, zero artifacts)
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
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // 2. Silky Smooth Drifting 3D Cloud Wisps
    const cloudGeo = new THREE.SphereGeometry(R * 1.012, 88, 64);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: smoothCloudMap,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    // 3. Natural Sky-Blue Fresnel Atmospheric Halo (completely visible around full sphere)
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

    // 4. All 20 African Country Pins (live color-coded)
    const pulseRings = [];
    const pinMeshes = {};
    const sharedRingGeo = new THREE.RingGeometry(0.032, 0.048, 24);
    disposables.push(sharedRingGeo);

    INITIAL_COUNTRIES.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lng, R * 1.016);
      const color = pinHexForNode(node);

      const dotGeo = new THREE.SphereGeometry(0.028, 12, 12);
      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotGeo, dotMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.003));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { code: node.code, phase: idx * 0.33 };
      globeGroup.add(ring);
      pulseRings.push(ring);
      pinMeshes[node.code] = { dotMat, ringMat };
      disposables.push(ringMat);
    });

    // Dynamic group for real recent seismic epicenters
    const quakeGroup = new THREE.Group();
    globeGroup.add(quakeGroup);
    const quakeRings = [];
    let plottedQuakeCount = -1;
    let appliedLightMode = "day";

    function syncLiveVisuals() {
      const { sectors: currentSectors, quakes } = liveDataRef.current;
      currentSectors.forEach((node) => {
        const mats = pinMeshes[node.code];
        if (!mats) return;
        const hex = pinHexForNode(node);
        mats.dotMat.color.setHex(hex);
        mats.ringMat.color.setHex(hex);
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
          cloudMat.opacity = 0.65;
        }
        earthMat.needsUpdate = true;
      }

      if (quakes.length !== plottedQuakeCount) {
        plottedQuakeCount = quakes.length;
        while (quakeGroup.children.length > 0) {
          const child = quakeGroup.children.pop();
          child.geometry?.dispose?.();
          child.material?.dispose?.();
        }
        quakeRings.length = 0;

        quakes.slice(0, 18).forEach((ev, idx) => {
          const pos = latLonToVec3(ev.lat, ev.lng, R * 1.02);
          const qColor = ev.magnitude >= 4.5 ? 0xe11d48 : 0xf59e0b;
          const qRingGeo = new THREE.RingGeometry(0.024, 0.042, 20);
          const qRingMat = new THREE.MeshBasicMaterial({
            color: qColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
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

    // Pointer drag interaction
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
        targetRotRef.current.y += 0.036 * dt;
      }

      const damp = 1 - Math.exp(-4.5 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;
      camera.position.z += (targetZoomRef.current - camera.position.z) * damp;

      if (!reduced) {
        cloudMesh.rotation.y += 0.012 * dt;

        pulseRings.forEach((ring) => {
          const isSelected = ring.userData.code === activeCodeRef.current;
          const cycle = (elapsed * (isSelected ? 1.15 : 0.65) + ring.userData.phase) % 1;
          const s = isSelected ? 0.9 + cycle * 2.9 : 0.8 + cycle * 1.45;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * (isSelected ? 0.95 : 0.45);
        });

        quakeRings.forEach((qr) => {
          const cycle = (elapsed * 0.85 + qr.userData.phase) % 1;
          const s = 0.8 + cycle * (1.8 + Math.max(0, qr.userData.mag - 2) * 0.45);
          qr.scale.set(s, s, 1);
          qr.material.opacity = (1 - cycle) * 0.88;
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

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
      {/* Clean Monitor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-bone">
          <span
            className={`h-2 w-2 rounded-full ${
              isLive ? "bg-teal animate-pulse" : "bg-warn"
            }`}
          />
          {isLive
            ? "Live Regional Monitor · 20 African Countries"
            : liveMeta.status === "syncing"
              ? "Updating live conditions…"
              : "Regional Monitor · Recent Snapshot"}
        </span>
        <span className="font-mono text-[11px] text-slate tabular-nums">
          {utcClock} UTC · {liveMeta.quakes7d} tremors (7d)
        </span>
      </div>

      {/* Smooth Photorealistic Full-Sphere 3D Earth */}
      <div className="relative h-[380px] sm:h-[430px] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_48%,#13284f_0%,#0b1831_58%,#060d1c_100%)]">
        {webglFailed ? (
          <div className="flex h-full items-center justify-center p-6 text-xs text-slate-300">
            Regional monitoring active
          </div>
        ) : (
          <div
            ref={mountRef}
            className="relative h-full w-full overflow-hidden"
            aria-label="Interactive 3D Earth showing live weather and seismic monitoring across 20 African countries"
          />
        )}

        {/* Top-Right Compact Controls */}
        <div className="absolute right-3 top-3 flex items-center overflow-hidden rounded-lg border border-white/20 bg-slate-950/75 backdrop-blur-sm divide-x divide-white/15 text-[11px] font-medium text-white">
          <button
            type="button"
            onClick={() => adjustZoom(-0.7)}
            aria-label="Zoom in"
            className="px-2.5 py-1.5 hover:bg-white/15 transition-colors"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.7)}
            aria-label="Zoom out"
            className="px-2.5 py-1.5 hover:bg-white/15 transition-colors"
          >
            −
          </button>
          <button
            type="button"
            onClick={toggleLighting}
            className="px-2.5 py-1.5 hover:bg-white/15 transition-colors"
          >
            {lightingMode === "day" ? "Night View" : "Day View"}
          </button>
          <button
            type="button"
            onClick={resetView}
            className="px-2.5 py-1.5 text-slate-200 hover:bg-white/15 hover:text-white transition-colors"
          >
            Reset
          </button>
        </div>

        {/* Bottom-Left Live Country Readout (Full Country Name) */}
        <div className="pointer-events-none absolute left-3 bottom-3 max-w-[285px] rounded-lg border border-line bg-panel/95 backdrop-blur-sm px-3.5 py-2.5 shadow-sm">
          <p className="font-mono text-[10px] text-slate tabular-nums">
            {activeNode.coords} · {isLive ? "Live station" : "Updating"}
          </p>
          <p className="mt-0.5 text-sm font-bold text-bone">
            {activeNode.name}
            <span className="font-normal text-mist"> · {activeNode.city}</span>
          </p>
          <p className="mt-1 font-mono text-[11px] font-medium text-amber tabular-nums">
            Flood {activeNode.flood_score} ({String(activeNode.flood_level).toLowerCase()}) · Seismic {activeNode.earthquake_score} ({String(activeNode.earthquake_level).toLowerCase()})
          </p>
          {activeNode.rainfall_24h_mm !== null && (
            <p className="mt-1 font-mono text-[11px] text-mist tabular-nums">
              24h rain: {activeNode.rainfall_24h_mm} mm
              {activeNode.temperature_c !== null ? ` · ${activeNode.temperature_c}°C` : ""}
              {activeNode.wind_kmh !== null ? ` · ${activeNode.wind_kmh} km/h` : ""}
            </p>
          )}
          {activeNode.nearest_quake ? (
            <p className="mt-1 text-[11px] font-medium text-warn truncate">
              Nearby tremor: M{activeNode.nearest_quake.magnitude} · {activeNode.nearest_quake.distance_km} km away
            </p>
          ) : topQuake ? (
            <p className="mt-1 text-[11px] text-slate truncate">
              Regional tremor: M{topQuake.magnitude} · {topQuake.place}
            </p>
          ) : null}
        </div>

        {/* Bottom-Right Legend */}
        <div className="pointer-events-none absolute right-3 bottom-3 hidden sm:flex items-center gap-3 rounded-lg border border-line bg-panel/95 backdrop-blur-sm px-3 py-1.5 text-[10px] font-medium text-mist">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e11d48]" /> Warning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#d97706]" /> Advisory
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Normal
          </span>
        </div>
      </div>

      {/* Regional Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-night/60 px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {REGION_FILTERS.map((f) => {
            const on = regionFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setRegionFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  on
                    ? "bg-amber text-white"
                    : "text-slate hover:bg-raised hover:text-bone"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-slate">
          Select a country to inspect
        </span>
      </div>

      {/* Expanded 20 High-Risk African Countries Selector (Full Names, ZERO 2-letter IDs) */}
      <div className="max-h-[196px] overflow-y-auto border-t border-line bg-line">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-px">
          {visibleCountries.map((node) => {
            const active = node.code === activeNode.code;
            return (
              <button
                key={node.code}
                type="button"
                onClick={() => focusNode(node)}
                aria-pressed={active}
                className={`min-w-0 px-3 py-2.5 text-left transition-colors ${
                  active
                    ? "bg-raised text-bone"
                    : "bg-panel text-mist hover:bg-raised/60 hover:text-bone"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: pinCssForNode(node) }}
                    />
                    <span className="text-xs font-semibold text-bone truncate">
                      {node.name}
                    </span>
                  </span>
                  {node.temperature_c !== null && (
                    <span className="shrink-0 font-mono text-[10px] text-slate tabular-nums">
                      {Math.round(node.temperature_c)}°C
                    </span>
                  )}
                </div>
                <p className="mt-0.5 pl-3.5 text-[11px] text-slate truncate">
                  {node.city}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
