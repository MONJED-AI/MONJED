import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { fetchLiveFeeds } from "../../lib/liveFeeds.js";

const INITIAL_SECTORS = [
  { code: "KE", city: "Kisumu, Kenya", lat: -0.09, lng: 34.77, coords: "00.09°S 34.77°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "EG", city: "Cairo, Egypt", lat: 30.04, lng: 31.24, coords: "30.04°N 31.24°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "MA", city: "Al Haouz, Morocco", lat: 31.34, lng: -7.95, coords: "31.34°N 07.95°W", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "SO", city: "Beledweyne, Somalia", lat: 4.74, lng: 45.2, coords: "04.74°N 45.20°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "MZ", city: "Beira, Mozambique", lat: -19.84, lng: 34.84, coords: "19.84°S 34.84°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "NG", city: "Lokoja, Nigeria", lat: 7.8, lng: 6.74, coords: "07.80°N 06.74°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "ET", city: "Awash, Ethiopia", lat: 8.99, lng: 40.17, coords: "08.99°N 40.17°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
  { code: "ZA", city: "Durban, South Africa", lat: -29.86, lng: 31.02, coords: "29.86°S 31.02°E", flood_score: 0, flood_level: "low", earthquake_score: 0, earthquake_level: "low", rainfall_24h_mm: null, temperature_c: null, wind_kmh: null, nearest_quake: null },
];

const FEATURED_CODES = INITIAL_SECTORS.map((s) => s.code);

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
  if (lvl === "high") return 0xe54b32;
  if (lvl === "medium" || lvl === "watch") return 0xd99b26;
  return 0x2e8b6f;
}

function pinCssForNode(node) {
  const lvl = severityLevel(node);
  if (lvl === "high") return "#e54b32";
  if (lvl === "medium" || lvl === "watch") return "#d99b26";
  return "#2e8b6f";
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

const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uSpecularMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDir);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;
    float specMask = texture2D(uSpecularMap, vUv).r;
    vec3 topoNormal = texture2D(uNormalMap, vUv).rgb * 2.0 - 1.0;

    // Subtle topographic relief lighting from NASA normal map
    float topoBoost = clamp(0.86 + topoNormal.g * 0.24 + topoNormal.r * 0.14, 0.72, 1.18);

    float sunDot = dot(N, L);
    float dayFactor = smoothstep(-0.18, 0.24, sunDot);
    float diffuse = clamp(sunDot * 1.15 + 0.14, 0.0, 1.0);

    // Photorealistic sunlit continents & ocean
    vec3 dayColor = dayTex * topoBoost * (0.24 + 0.94 * diffuse);

    // Subtle ocean solar reflection glint
    vec3 R = reflect(-L, N);
    float spec = pow(max(dot(R, V), 0.0), 26.0) * specMask * 0.38 * dayFactor;
    dayColor += vec3(0.95, 0.93, 0.88) * spec;

    // Warm golden scattering along the orbital day/night terminator
    float terminator = exp(-pow((sunDot + 0.02) * 5.0, 2.0));
    vec3 twilight = vec3(0.46, 0.17, 0.06) * terminator * 0.65;

    // Night hemisphere: real NASA Black Marble city lights + subtle earthshine
    vec3 nightLit = nightTex * 1.55 + dayTex * 0.045;

    vec3 surface = mix(nightLit, dayColor, dayFactor) + twilight;

    // Physical Rayleigh atmospheric horizon rim (ISS orbit perspective)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    vec3 atmoColor = vec3(0.32, 0.56, 0.88) * fresnel * (0.18 + 0.52 * dayFactor);

    gl_FragColor = vec4(surface + atmoColor, 1.0);
  }
`;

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
    float intensity = pow(clamp(0.68 - dot(vNormal, vViewDir), 0.0, 1.0), 3.6);
    gl_FragColor = vec4(0.36, 0.60, 0.92, intensity * 0.55);
  }
`;

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "KE",
  onSelectNode,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [sectors, setSectors] = useState(INITIAL_SECTORS);
  const [liveMeta, setLiveMeta] = useState({
    status: "syncing",
    generatedAt: null,
    quakes7d: 0,
    quakes: [],
  });
  const [activeCode, setActiveCode] = useState(selectedCode);
  const [lightingMode, setLightingMode] = useState("orbital"); // "orbital" | "night"
  const [utcClock, setUtcClock] = useState(() =>
    new Date().toISOString().slice(11, 19)
  );

  // Camera & orbital refs
  const targetRotRef = useRef({ y: -2.02, x: 0.12 }); // Centered on Africa
  const targetZoomRef = useRef(4.85);
  const pauseAutoSecRef = useRef(0);
  const activeCodeRef = useRef(selectedCode);
  const lightingModeRef = useRef("orbital");
  const liveDataRef = useRef({ sectors: INITIAL_SECTORS, quakes: [] });

  const activeNode =
    sectors.find((n) => n.code === activeCode) || sectors[0];

  // Real-time ticking UTC operations clock
  useEffect(() => {
    const id = setInterval(() => {
      setUtcClock(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Fetch genuine live Open-Meteo + USGS feeds
  useEffect(() => {
    let active = true;
    fetchLiveFeeds()
      .then((data) => {
        if (!active || !Array.isArray(data?.zones)) return;
        const byCode = new Map(data.zones.map((z) => [z.code, z]));
        const merged = FEATURED_CODES.map((code) => {
          const live = byCode.get(code);
          const fallback = INITIAL_SECTORS.find((s) => s.code === code);
          if (!live) return fallback;
          return {
            ...fallback,
            ...live,
            city: live.city || fallback.city,
            coords: live.coords || fallback.coords,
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
    targetZoomRef.current = Math.max(3.35, Math.min(5.6, targetZoomRef.current + delta));
    pauseAutoSecRef.current = Math.max(pauseAutoSecRef.current, 5);
  }

  function resetView() {
    targetRotRef.current = { y: -2.02, x: 0.12 };
    targetZoomRef.current = 4.85;
    pauseAutoSecRef.current = 4;
  }

  function toggleLighting() {
    setLightingMode((prev) => {
      const next = prev === "orbital" ? "night" : "orbital";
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
    // Pin CSS strictly to parent bounds to prevent HiDPI ResizeObserver growth loops
    dom.style.position = "absolute";
    dom.style.inset = "0";
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    dom.style.cursor = "grab";
    dom.style.touchAction = "pan-y";

    let lastW = Math.max(240, Math.round(container.clientWidth || 540));
    let lastH = Math.max(240, Math.round(container.clientHeight || 420));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(lastW, lastH, false);
    renderer.setClearColor(0x05070b, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(dom);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, lastW / lastH, 0.1, 120);
    camera.position.set(0, 0.1, targetZoomRef.current);

    const disposables = [];

    // 1. Subtle Deep-Space Starfield (deterministic, understated)
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = ((i * 73.13) % 1000) / 1000;
      const v = ((i * 197.71) % 1000) / 1000;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 18 + (i % 9);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xd8dce6,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

    // 2. Load Self-Hosted NASA Satellite Textures
    const loader = new THREE.TextureLoader();
    const loadTex = (path, isColor = false) => {
      const tex = loader.load(path);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      disposables.push(tex);
      return tex;
    };

    const dayMap = loadTex("/textures/earth_day.jpg", true);
    const nightMap = loadTex("/textures/earth_night.jpg", true);
    const normalMap = loadTex("/textures/earth_normal.jpg", false);
    const specularMap = loadTex("/textures/earth_specular.jpg", false);
    const cloudsMap = loadTex("/textures/earth_clouds.png", true);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.76;

    // 3. Photorealistic NASA Earth Sphere with Custom Day/Night Terminator Shader
    const orbitalSun = new THREE.Vector3(0.82, 0.28, 0.62).normalize();
    const nightSun = new THREE.Vector3(-0.72, 0.18, -0.68).normalize();
    const currentSun = orbitalSun.clone();

    const earthGeo = new THREE.SphereGeometry(R, 96, 72);
    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: {
        uDayMap: { value: dayMap },
        uNightMap: { value: nightMap },
        uNormalMap: { value: normalMap },
        uSpecularMap: { value: specularMap },
        uSunDir: { value: currentSun },
      },
    });
    globeGroup.add(new THREE.Mesh(earthGeo, earthMat));
    disposables.push(earthGeo, earthMat);

    // 4. Live Drifting 3D NASA Cloud Deck
    const cloudGeo = new THREE.SphereGeometry(R * 1.012, 72, 54);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudsMap,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    // 5. Physical Rayleigh Atmospheric Horizon Halo
    const atmoGeo = new THREE.SphereGeometry(R * 1.065, 64, 64);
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

    // 6. Subtle Hairline Orbital Track + Earth Observation Satellite
    const orbitGeo = new THREE.TorusGeometry(R * 1.24, 0.0028, 8, 128);
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0xf4f3ef,
      transparent: true,
      opacity: 0.16,
    });
    const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
    orbitRing.rotation.x = 1.26;
    orbitRing.rotation.y = 0.24;
    scene.add(orbitRing);
    disposables.push(orbitGeo, orbitMat);

    const satGeo = new THREE.SphereGeometry(0.028, 10, 10);
    const satMat = new THREE.MeshBasicMaterial({ color: 0xf4f3ef });
    const satellite = new THREE.Mesh(satGeo, satMat);
    orbitRing.add(satellite);
    disposables.push(satGeo, satMat);

    // 7. Monitored Corridor Beacons (updated dynamically when live feeds arrive)
    const pulseRings = [];
    const pinMeshes = {};
    const pinPositions = {};
    const sharedRingGeo = new THREE.RingGeometry(0.036, 0.052, 24);
    disposables.push(sharedRingGeo);

    INITIAL_SECTORS.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lng, R * 1.016);
      pinPositions[node.code] = surface;
      const color = pinHexForNode(node);

      const dotGeo = new THREE.SphereGeometry(0.032, 12, 12);
      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotGeo, dotMat);

      const tip = surface.clone().normalize().multiplyScalar(R * 1.016 + 0.13);
      const stemGeo = new THREE.BufferGeometry().setFromPoints([surface, tip]);
      const stemMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      });
      globeGroup.add(new THREE.Line(stemGeo, stemMat));
      disposables.push(stemGeo, stemMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.003));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { code: node.code, phase: idx * 0.55 };
      globeGroup.add(ring);
      pulseRings.push(ring);
      pinMeshes[node.code] = { dotMat, stemMat, ringMat };
      disposables.push(ringMat);
    });

    // Dynamic group for LIVE USGS earthquake epicenters
    const quakeGroup = new THREE.Group();
    globeGroup.add(quakeGroup);
    const quakeRings = [];
    let plottedQuakeCount = -1;

    function syncLiveVisuals() {
      const { sectors: currentSectors, quakes } = liveDataRef.current;
      currentSectors.forEach((node) => {
        const mats = pinMeshes[node.code];
        if (!mats) return;
        const hex = pinHexForNode(node);
        mats.dotMat.color.setHex(hex);
        mats.stemMat.color.setHex(hex);
        mats.ringMat.color.setHex(hex);
      });

      if (quakes.length !== plottedQuakeCount) {
        plottedQuakeCount = quakes.length;
        while (quakeGroup.children.length > 0) {
          const child = quakeGroup.children.pop();
          child.geometry?.dispose?.();
          child.material?.dispose?.();
        }
        quakeRings.length = 0;

        quakes.slice(0, 18).forEach((ev, idx) => {
          const pos = latLonToVec3(ev.lat, ev.lng, R * 1.018);
          const qColor = ev.magnitude >= 4.5 ? 0xe54b32 : 0xd99b26;
          const qRingGeo = new THREE.RingGeometry(0.025, 0.044, 20);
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

    // 8. Regional Corridor Telemetry Arcs (3 key links)
    const arcPairs = [
      ["KE", "EG"],
      ["KE", "MZ"],
      ["EG", "MA"],
    ];
    const movingPackets = [];
    const sharedPktGeo = new THREE.SphereGeometry(0.02, 8, 8);
    const sharedPktMat = new THREE.MeshBasicMaterial({ color: 0xf4f3ef });
    disposables.push(sharedPktGeo, sharedPktMat);

    arcPairs.forEach(([fromCode, toCode], idx) => {
      const pA = pinPositions[fromCode];
      const pB = pinPositions[toCode];
      if (!pA || !pB) return;
      const mid = pA
        .clone()
        .add(pB)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(R * 1.24);
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
      const arcMat = new THREE.LineBasicMaterial({
        color: 0xf4f3ef,
        transparent: true,
        opacity: 0.22,
      });
      globeGroup.add(new THREE.Line(arcGeo, arcMat));
      disposables.push(arcGeo, arcMat);

      const pkt = new THREE.Mesh(sharedPktGeo, sharedPktMat);
      globeGroup.add(pkt);
      movingPackets.push({ mesh: pkt, curve, speed: 0.17 + idx * 0.03, offset: idx * 0.31 });
    });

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

    // True rAF pause/resume for 60fps active / 0fps offscreen
    let rafId = 0;
    let inViewport = true;
    let tabVisible = document.visibilityState === "visible";
    let elapsed = 0;
    let lastNow = 0;
    const tmpVec = new THREE.Vector3();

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
        targetRotRef.current.y += 0.042 * dt;
      }

      const damp = 1 - Math.exp(-4.5 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;
      camera.position.z += (targetZoomRef.current - camera.position.z) * damp;

      // Smoothly transition sun angle between Orbital Daylight and Night Ops Black Marble
      const goalSun = lightingModeRef.current === "night" ? nightSun : orbitalSun;
      currentSun.lerp(goalSun, damp).normalize();
      cloudMat.opacity = lightingModeRef.current === "night" ? 0.14 : 0.42;

      if (!reduced) {
        cloudMesh.rotation.y += 0.014 * dt;

        pulseRings.forEach((ring) => {
          const isSelected = ring.userData.code === activeCodeRef.current;
          const cycle = (elapsed * (isSelected ? 1.1 : 0.72) + ring.userData.phase) % 1;
          const s = 0.85 + cycle * (isSelected ? 2.8 : 1.75);
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * (isSelected ? 0.95 : 0.55);
        });

        quakeRings.forEach((qr) => {
          const cycle = (elapsed * 0.85 + qr.userData.phase) % 1;
          const s = 0.8 + cycle * (1.8 + Math.max(0, qr.userData.mag - 2) * 0.45);
          qr.scale.set(s, s, 1);
          qr.material.opacity = (1 - cycle) * 0.85;
        });

        movingPackets.forEach((p) => {
          const u = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPoint(u, tmpVec);
          p.mesh.position.copy(tmpVec);
        });

        const satAngle = elapsed * 0.34;
        satellite.position.set(
          Math.cos(satAngle) * R * 1.24,
          Math.sin(satAngle) * R * 1.24,
          0
        );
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
    <div className="min-w-0 overflow-hidden border border-[#252a34] bg-[#0b0e13]">
      {/* Operations-Room Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252a34] px-3.5 py-2.5 font-mono text-[10px] tracking-[0.12em] uppercase">
        <span className="inline-flex items-center gap-2 text-[#e6e5df]">
          <span
            className={`h-2 w-2 rounded-full ${
              isLive ? "bg-[#2e8b6f] animate-pulse" : "bg-[#d99b26]"
            }`}
          />
          {isLive
            ? "LIVE ORBITAL OPS · OPEN-METEO + USGS"
            : liveMeta.status === "syncing"
              ? "SYNCING OPEN-METEO + USGS…"
              : "ORBITAL INSTRUMENT · OFFLINE CACHE"}
        </span>
        <span className="text-[#a6adb8] tabular-nums">
          {utcClock} UTC · {liveMeta.quakes7d} USGS (7D)
        </span>
      </div>

      {/* Photorealistic 3D Earth Viewport */}
      <div className="relative h-[370px] sm:h-[430px] w-full overflow-hidden bg-[#05070b]">
        {webglFailed ? (
          <div className="flex h-full items-center justify-center p-6 font-mono text-xs text-[#a6adb8]">
            LIVE ORBITAL TELEMETRY ACTIVE
          </div>
        ) : (
          <div
            ref={mountRef}
            className="relative h-full w-full overflow-hidden"
            aria-label="Interactive photorealistic 3D operations-room Earth globe with live USGS earthquakes and Open-Meteo weather"
          />
        )}

        {/* Top-Right Compact Ops Camera Controls */}
        <div className="absolute right-3 top-3 flex items-center border border-[#2d3340] bg-[#0a0c10]/90 divide-x divide-[#2d3340] font-mono text-[10px]">
          <button
            type="button"
            onClick={() => adjustZoom(-0.55)}
            aria-label="Zoom in Earth globe"
            className="px-2.5 py-1.5 text-[#d8d7d0] hover:bg-[#1a1f28] hover:text-white transition-colors"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.55)}
            aria-label="Zoom out Earth globe"
            className="px-2.5 py-1.5 text-[#d8d7d0] hover:bg-[#1a1f28] hover:text-white transition-colors"
          >
            −
          </button>
          <button
            type="button"
            onClick={toggleLighting}
            className="px-2.5 py-1.5 text-[#d8d7d0] hover:bg-[#1a1f28] hover:text-white transition-colors uppercase"
          >
            {lightingMode === "orbital" ? "Night Ops" : "Daylight"}
          </button>
          <button
            type="button"
            onClick={resetView}
            className="px-2.5 py-1.5 text-[#a6adb8] hover:bg-[#1a1f28] hover:text-white transition-colors uppercase"
          >
            Reset
          </button>
        </div>

        {/* Bottom-Left Live Station Telemetry Readout */}
        <div className="pointer-events-none absolute left-3 bottom-3 max-w-[270px] border border-[#2d3340] bg-[#0a0c10]/92 px-3.5 py-2.5">
          <p className="font-mono text-[9px] tracking-[0.12em] text-[#a6adb8] uppercase">
            {activeNode.coords} · {isLive ? "LIVE FEED" : "SYNCING"}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#f4f3ef]">
            {activeNode.city}
          </p>
          <p className="mt-1 font-mono text-[10px] text-[#e54b32]">
            FLOOD {activeNode.flood_score} ({String(activeNode.flood_level).toUpperCase()}) · QUAKE {activeNode.earthquake_score} ({String(activeNode.earthquake_level).toUpperCase()})
          </p>
          {activeNode.rainfall_24h_mm !== null && (
            <p className="mt-1 font-mono text-[10px] text-[#d0cfc9] tabular-nums">
              RAIN 24H: {activeNode.rainfall_24h_mm} mm
              {activeNode.temperature_c !== null ? ` · ${activeNode.temperature_c}°C` : ""}
              {activeNode.wind_kmh !== null ? ` · ${activeNode.wind_kmh} km/h` : ""}
            </p>
          )}
          {activeNode.nearest_quake ? (
            <p className="mt-1 font-mono text-[9px] text-[#d99b26] truncate">
              USGS M{activeNode.nearest_quake.magnitude} · {activeNode.nearest_quake.distance_km} km away
            </p>
          ) : topQuake ? (
            <p className="mt-1 font-mono text-[9px] text-[#a6adb8] truncate">
              REGIONAL USGS: M{topQuake.magnitude} · {topQuake.place}
            </p>
          ) : null}
        </div>

        {/* Bottom-Right Minimal Operations Legend */}
        <div className="pointer-events-none absolute right-3 bottom-3 hidden sm:flex items-center gap-3 border border-[#2d3340] bg-[#0a0c10]/92 px-3 py-1.5 font-mono text-[9px] text-[#b4bbc6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#e54b32]" /> ALERT / M4.5+
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d99b26]" /> WATCH / QUAKE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2e8b6f]" /> NOMINAL
          </span>
        </div>
      </div>

      {/* All 8 Live Monitored Corridors */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#252a34] bg-[#252a34] gap-px">
        {sectors.map((node) => {
          const active = node.code === activeNode.code;
          return (
            <button
              key={node.code}
              type="button"
              onClick={() => focusNode(node)}
              aria-pressed={active}
              className={`min-w-0 px-3 py-2 text-left transition-colors ${
                active
                  ? "bg-[#1a1f28] text-[#f4f3ef]"
                  : "bg-[#0d1016] text-[#a6adb8] hover:bg-[#141820] hover:text-[#f4f3ef]"
              }`}
            >
              <div className="flex items-center justify-between gap-1 font-mono text-[9px] tracking-[0.1em] uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: pinCssForNode(node) }}
                  />
                  {node.code}
                </span>
                {node.temperature_c !== null && (
                  <span className="text-[#8e96a3] tabular-nums">
                    {Math.round(node.temperature_c)}°C
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-medium truncate">
                {node.city.split(",")[0]}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
