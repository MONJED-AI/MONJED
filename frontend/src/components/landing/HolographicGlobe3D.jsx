import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const AFRICA_SECTORS = [
  { code: "KE", name: "Kisumu, Kenya", lat: -0.09, lon: 34.77, coords: "00.09°S 34.77°E", level: "high", summary: "FLOOD 82 / QUAKE 17" },
  { code: "EG", name: "Cairo, Egypt", lat: 30.04, lon: 31.24, coords: "30.04°N 31.24°E", level: "medium", summary: "FLOOD 28 / QUAKE 44" },
  { code: "MA", name: "Al Haouz, Morocco", lat: 31.34, lon: -7.95, coords: "31.34°N 07.95°W", level: "medium", summary: "FLOOD 31 / QUAKE 58" },
  { code: "SO", name: "Beledweyne, Somalia", lat: 4.74, lon: 45.2, coords: "04.74°N 45.20°E", level: "high", summary: "FLOOD 76 / QUAKE 18" },
  { code: "MZ", name: "Beira, Mozambique", lat: -19.84, lon: 34.84, coords: "19.84°S 34.84°E", level: "high", summary: "FLOOD 74 / QUAKE 14" },
  { code: "NG", name: "Lokoja, Nigeria", lat: 7.8, lon: 6.74, coords: "07.80°N 06.74°E", level: "medium", summary: "FLOOD 49 / QUAKE 31" },
  { code: "ET", name: "Awash, Ethiopia", lat: 8.99, lon: 40.17, coords: "08.99°N 40.17°E", level: "medium", summary: "FLOOD 35 / QUAKE 52" },
  { code: "ZA", name: "Durban, South Africa", lat: -29.86, lon: 31.02, coords: "29.86°S 31.02°E", level: "low", summary: "FLOOD 19 / QUAKE 12" },
];

const PIN_COLOR = {
  high: 0xe54b32,
  medium: 0xd99b26,
  low: 0x2e8b6f,
};

function latLonToVec3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

// Simplified continental polygons (lon, lat) for crisp physical cartography
const LAND_POLYGONS = [
  // Africa mainland
  [
    [-17, 15], [-16, 21], [-13, 28], [-6, 36], [10, 37], [11, 33], [20, 32],
    [25, 32], [32, 31], [35, 24], [39, 18], [43, 12], [51, 11], [49, 5],
    [41, -2], [40, -10], [40, -16], [35, -24], [33, -27], [28, -33],
    [20, -35], [18, -33], [15, -26], [12, -17], [13, -10], [9, -2],
    [9, 4], [2, 6], [-5, 5], [-8, 5], [-13, 8], [-17, 12],
  ],
  // Madagascar
  [[49, -12], [50, -16], [47, -25], [44, -25], [44, -18], [47, -14]],
  // Arabian Peninsula & Levant
  [[34, 31], [36, 36], [42, 37], [48, 30], [56, 26], [60, 22], [54, 16], [44, 13], [40, 20], [35, 28]],
  // Europe & Mediterranean
  [[-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [14, 54], [24, 58], [32, 60], [42, 56], [42, 45], [30, 46], [26, 41], [22, 37], [16, 40], [12, 44], [5, 43], [0, 39], [-5, 36]],
  // South America (east coast context)
  [[-50, 1], [-35, -6], [-38, -14], [-41, -23], [-53, -34], [-65, -42], [-72, -52], [-75, -18], [-80, -2], [-74, 10], [-60, 8]],
  // Asia western/central context
  [[42, 45], [52, 55], [75, 62], [105, 58], [122, 40], [110, 20], [95, 16], [80, 8], [68, 23], [58, 25], [48, 30], [42, 37]],
];

// Major African & MENA topographic massifs [lon, lat, radiusDeg, height01]
const TOPOGRAPHIC_MASSIFS = [
  [-6, 31.5, 6.5, 0.92], // High Atlas (Morocco)
  [1, 35.0, 5.0, 0.72], // Tell Atlas (Algeria)
  [6.0, 23.0, 5.5, 0.65], // Hoggar Mountains
  [17.5, 21.0, 5.5, 0.75], // Tibesti Massif
  [38.5, 9.5, 7.5, 1.0], // Ethiopian Highlands
  [36.5, -1.5, 6.0, 0.88], // East African Rift / Kilimanjaro
  [29.5, -1.5, 4.5, 0.78], // Rwenzori / Virunga
  [34.5, -10.5, 5.5, 0.68], // Southern Highlands / Malawi Rift
  [28.5, -29.0, 6.0, 0.85], // Drakensberg Escarpment
  [16.0, -13.0, 5.0, 0.62], // Bié Plateau (Angola)
  [10.0, 5.5, 4.2, 0.66], // Cameroon Highlands
  [41.5, 21.0, 6.0, 0.76], // Hijaz / Asir Range (Arabia)
  [47.0, -19.0, 3.5, 0.62], // Madagascar Central Highlands
];

function createPhysicalEarthMaps() {
  const w = 1536;
  const h = 768;
  const toXY = (lon, lat) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];

  // --- 1. ALBEDO / COLOR MAP ---
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d");

  // Deep satin oceanic gradient (real orbital dark slate-blue, zero neon)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, "#101722");
  oceanGrad.addColorStop(0.5, "#0b111a");
  oceanGrad.addColorStop(1, "#101722");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cartographic graticule lines
  ctx.strokeStyle = "rgba(244, 243, 239, 0.05)";
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Equator hairline
  ctx.strokeStyle = "rgba(244, 243, 239, 0.1)";
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const tracePoly = (targetCtx, poly) => {
    targetCtx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const [x, y] = toXY(lon, lat);
      if (i === 0) targetCtx.moveTo(x, y);
      else targetCtx.lineTo(x, y);
    });
    targetCtx.closePath();
  };

  // Paint landmasses with organic biome gradients
  LAND_POLYGONS.forEach((poly, idx) => {
    tracePoly(ctx, poly);
    if (idx === 0 || idx === 1) {
      // Africa: Sahara warm stone-ochre -> Congo deep olive -> Southern highlands slate-stone
      const afGrad = ctx.createLinearGradient(w * 0.45, h * 0.28, w * 0.58, h * 0.72);
      afGrad.addColorStop(0, "#433b30"); // Sahara sandstone
      afGrad.addColorStop(0.32, "#39362d"); // Sahel ochre-umber
      afGrad.addColorStop(0.54, "#25302a"); // Equatorial / Congo basin
      afGrad.addColorStop(0.78, "#31332e"); // Savanna & Zambezi
      afGrad.addColorStop(1, "#393732"); // Southern escarpment
      ctx.fillStyle = afGrad;
      ctx.fill();

      // Clipped mountain relief highlights inside Africa
      ctx.save();
      ctx.clip();
      TOPOGRAPHIC_MASSIFS.forEach(([lon, lat, deg, height01]) => {
        const [mx, my] = toXY(lon, lat);
        const rPx = (deg / 360) * w;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, rPx);
        g.addColorStop(0, `rgba(148, 136, 118, ${0.42 * height01})`);
        g.addColorStop(0.55, `rgba(92, 86, 76, ${0.22 * height01})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(mx - rPx, my - rPx, rPx * 2, rPx * 2);
      });

      // Nile River & Great Rift Valley hydrography stroke
      const nilePts = [
        [31.2, 31.2], [31.2, 29.8], [32.7, 25.8], [32.9, 23.9],
        [32.5, 15.6], [31.6, 9.5], [32.5, 1.5], [33.2, -0.5],
      ];
      ctx.beginPath();
      nilePts.forEach(([lon, lat], i) => {
        const [nx, ny] = toXY(lon, lat);
        if (i === 0) ctx.moveTo(nx, ny);
        else ctx.lineTo(nx, ny);
      });
      ctx.strokeStyle = "rgba(18, 28, 38, 0.72)";
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();

      // Crisp coastline outline
      tracePoly(ctx, poly);
      ctx.strokeStyle = "rgba(244, 243, 239, 0.36)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = idx === 2 ? "#2d2a24" : "#1f242b";
      ctx.fill();
      ctx.strokeStyle = "rgba(244, 243, 239, 0.16)";
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  });

  // --- 2. TOPOGRAPHIC BUMP MAP (REAL 3D DIRECTIONAL RELIEF SHADING) ---
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");
  bCtx.fillStyle = "#080808"; // Sea level
  bCtx.fillRect(0, 0, w, h);

  // Raised continental shelf
  LAND_POLYGONS.forEach((poly, idx) => {
    tracePoly(bCtx, poly);
    bCtx.fillStyle = idx <= 2 ? "#4a4a4a" : "#343434";
    bCtx.fill();
    bCtx.strokeStyle = "#222222";
    bCtx.lineWidth = 4;
    bCtx.stroke();
  });

  // Mountain massifs & escarpments (smooth elevation domes)
  TOPOGRAPHIC_MASSIFS.forEach(([lon, lat, deg, height01]) => {
    const [mx, my] = toXY(lon, lat);
    const rPx = (deg / 360) * w;
    const peak = Math.round(135 + height01 * 120);
    const g = bCtx.createRadialGradient(mx, my, 0, mx, my, rPx);
    g.addColorStop(0, `rgb(${peak}, ${peak}, ${peak})`);
    g.addColorStop(0.5, `rgb(${Math.round(peak * 0.65)}, ${Math.round(peak * 0.65)}, ${Math.round(peak * 0.65)})`);
    g.addColorStop(1, "rgba(74, 74, 74, 0)");
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(mx, my, rPx, 0, Math.PI * 2);
    bCtx.fill();
  });

  // --- 3. ROUGHNESS MAP (SATIN OCEAN vs DRY MATTE CONTINENTS) ---
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");
  rCtx.fillStyle = "#7a7a7a"; // Ocean: subtle satin sheen (~0.48 roughness)
  rCtx.fillRect(0, 0, w, h);
  LAND_POLYGONS.forEach((poly) => {
    tracePoly(rCtx, poly);
    rCtx.fillStyle = "#ebebeb"; // Land: dry matte stone (~0.92 roughness)
    rCtx.fill();
  });

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { colorMap, bumpMap, roughnessMap };
}

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "KE",
  onSelectNode,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeCode, setActiveCode] = useState(selectedCode);
  // Centered squarely on Africa (lon ~22°E, lat ~4°N)
  const targetRotRef = useRef({ y: -1.96, x: 0.12 });
  const pauseAutoSecRef = useRef(0);
  const activeCodeRef = useRef(selectedCode);

  const activeNode =
    AFRICA_SECTORS.find((n) => n.code === activeCode) || AFRICA_SECTORS[0];

  function focusNode(node) {
    setActiveCode(node.code);
    activeCodeRef.current = node.code;
    onSelectNode?.(node);
    const lonRad = (node.lon * Math.PI) / 180;
    const latRad = (node.lat * Math.PI) / 180;
    targetRotRef.current = {
      y: -Math.PI / 2 - lonRad,
      x: Math.max(-0.55, Math.min(0.55, latRad * 0.6)),
    };
    // Hold steady on the selected station for 7 seconds before slow orbital drift resumes
    pauseAutoSecRef.current = 7;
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
    // Pin CSS dimensions strictly to the parent container so HiDPI backing-store
    // width never feeds back into CSS Grid track sizing (prevents ResizeObserver loops).
    dom.style.position = "absolute";
    dom.style.inset = "0";
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    dom.style.cursor = "grab";
    dom.style.touchAction = "pan-y";

    let lastW = Math.max(240, Math.round(container.clientWidth || 460));
    let lastH = Math.max(240, Math.round(container.clientHeight || 400));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(lastW, lastH, false);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(dom);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, lastW / lastH, 0.1, 100);
    camera.position.set(0, 0.14, 5.05);

    // Directional solar terminator lighting so topographic bumpMap reads cleanly
    const ambient = new THREE.AmbientLight(0xd8d5cc, 0.72);
    scene.add(ambient);
    const sunKey = new THREE.DirectionalLight(0xfff5e4, 2.5);
    sunKey.position.set(5.2, 2.4, 4.2);
    scene.add(sunKey);
    const rimLight = new THREE.DirectionalLight(0x9fb4cc, 0.85);
    rimLight.position.set(-5.0, -1.2, -3.2);
    scene.add(rimLight);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.78;
    const disposables = [];

    // 1. Physical Relief-Shaded Earth Sphere with Topographic Bump & Roughness Maps
    const { colorMap, bumpMap, roughnessMap } = createPhysicalEarthMaps();
    const earthGeo = new THREE.SphereGeometry(R, 72, 54);
    const earthMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.085,
      roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
    });
    globeGroup.add(new THREE.Mesh(earthGeo, earthMat));
    disposables.push(colorMap, bumpMap, roughnessMap, earthGeo, earthMat);

    // 2. Subtle Physical Atmospheric Horizon Rim
    const atmoGeo = new THREE.SphereGeometry(R * 1.032, 48, 48);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0xd6d3c9,
      transparent: true,
      opacity: 0.075,
      side: THREE.BackSide,
    });
    globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    // 3. Single Restrained Equatorial Orbital Track (1px hairline)
    const orbitGeo = new THREE.TorusGeometry(R * 1.24, 0.003, 8, 128);
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0xf4f3ef,
      transparent: true,
      opacity: 0.2,
    });
    const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
    orbitRing.rotation.x = 1.28;
    orbitRing.rotation.y = 0.22;
    scene.add(orbitRing);
    disposables.push(orbitGeo, orbitMat);

    const satGeo = new THREE.SphereGeometry(0.028, 10, 10);
    const satMat = new THREE.MeshBasicMaterial({ color: 0xf4f3ef });
    const satellite = new THREE.Mesh(satGeo, satMat);
    orbitRing.add(satellite);
    disposables.push(satGeo, satMat);

    // 4. Crisp Station Pins & Surface Ripples (all 8 corridors)
    const pulseRings = [];
    const pinPositions = {};
    const sharedRingGeo = new THREE.RingGeometry(0.038, 0.055, 24);
    disposables.push(sharedRingGeo);

    AFRICA_SECTORS.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lon, R * 1.008);
      pinPositions[node.code] = surface;
      const color = PIN_COLOR[node.level] || 0x2e8b6f;

      const dotGeo = new THREE.SphereGeometry(
        node.level === "high" ? 0.04 : 0.03,
        12,
        12
      );
      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotGeo, dotMat);

      if (node.level === "high") {
        const tip = surface.clone().normalize().multiplyScalar(R * 1.008 + 0.19);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([surface, tip]);
        const lineMat = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.9,
        });
        globeGroup.add(new THREE.Line(lineGeo, lineMat));
        disposables.push(lineGeo, lineMat);
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.005));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { code: node.code, phase: idx * 0.6, high: node.level === "high" };
      globeGroup.add(ring);
      pulseRings.push(ring);
      disposables.push(ringMat);
    });

    // 5. Restrained Regional Telemetry Arcs (3 primary corridors)
    const arcPairs = [
      ["KE", "EG"],
      ["KE", "MZ"],
      ["EG", "MA"],
    ];
    const movingPackets = [];
    const sharedPktGeo = new THREE.SphereGeometry(0.022, 8, 8);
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
        .multiplyScalar(R * 1.22);
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
      const arcMat = new THREE.LineBasicMaterial({
        color: 0xf4f3ef,
        transparent: true,
        opacity: 0.24,
      });
      globeGroup.add(new THREE.Line(arcGeo, arcMat));
      disposables.push(arcGeo, arcMat);

      const pkt = new THREE.Mesh(sharedPktGeo, sharedPktMat);
      globeGroup.add(pkt);
      movingPackets.push({ mesh: pkt, curve, speed: 0.18 + idx * 0.03, offset: idx * 0.31 });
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
        -0.65,
        Math.min(0.65, targetRotRef.current.x + dy * 0.0055)
      );
      if (reduced) renderFrame(0.016);
    }
    function onPointerUp() {
      if (!isDragging) return;
      isDragging = false;
      dom.style.cursor = "grab";
      pauseAutoSecRef.current = 3;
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
      if (pauseAutoSecRef.current > 0) {
        pauseAutoSecRef.current = Math.max(0, pauseAutoSecRef.current - dt);
      }
      if (!reduced && !isDragging && pauseAutoSecRef.current <= 0) {
        targetRotRef.current.y += 0.055 * dt;
      }
      const damp = 1 - Math.exp(-4.2 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;

      if (!reduced) {
        pulseRings.forEach((ring) => {
          const isSelected = ring.userData.code === activeCodeRef.current;
          const speed = isSelected ? 1.15 : ring.userData.high ? 0.95 : 0.65;
          const cycle = (elapsed * speed + ring.userData.phase) % 1;
          const maxScale = isSelected ? 2.6 : 1.85;
          const s = 0.85 + cycle * maxScale;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * (isSelected ? 0.92 : 0.58);
        });
        movingPackets.forEach((p) => {
          const u = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPoint(u, tmpVec);
          p.mesh.position.copy(tmpVec);
        });
        const satAngle = elapsed * 0.35;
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
      new Set(disposables).forEach((d) => d.dispose?.());
      scene.clear();
      renderer.dispose();
      dom.remove();
    };
  }, [reduced]);

  return (
    <div className="min-w-0 overflow-hidden border border-[#252a34] bg-[#0d1016]">
      {/* Restrained Instrument Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#252a34] px-4 py-2.5 font-mono text-[10px] tracking-[0.14em] text-[#a6adb8] uppercase">
        <span className="truncate">AFRICA RELIEF INSTRUMENT · REFERENCE CORRIDORS</span>
        <span className="shrink-0 text-[#d8d7d0]">DRAG TO INSPECT</span>
      </div>

      {/* Physical Relief Earth Canvas */}
      <div className="relative h-[340px] sm:h-[400px] w-full overflow-hidden bg-[#090b0f]">
        {webglFailed ? (
          <div className="flex h-full items-center justify-center p-6 font-mono text-xs text-[#a6adb8]">
            AFRICA TELEMETRY INSTRUMENT ACTIVE
          </div>
        ) : (
          <div
            ref={mountRef}
            className="relative h-full w-full overflow-hidden"
            aria-label="Interactive 3D Africa topographic relief globe"
          />
        )}

        {/* Crisp Editorial Coordinate Callout */}
        <div className="pointer-events-none absolute left-3.5 bottom-3.5 border border-[#2d3340] bg-[#0a0c10]/92 px-3.5 py-2.5">
          <p className="font-mono text-[10px] tracking-[0.12em] text-[#a6adb8]">
            {activeNode.coords} · SAMPLE SCENARIO
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#f4f3ef]">
            {activeNode.name}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[#e54b32]">
            {activeNode.summary}
          </p>
        </div>

        {/* Minimal Legend */}
        <div className="pointer-events-none absolute right-3.5 bottom-3.5 hidden sm:flex items-center gap-3 border border-[#2d3340] bg-[#0a0c10]/92 px-3 py-1.5 font-mono text-[9px] text-[#b4bbc6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#e54b32]" /> HIGH
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d99b26]" /> WATCH
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2e8b6f]" /> NOMINAL
          </span>
        </div>
      </div>

      {/* All 8 Plotted Reference Corridors Selectable */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#252a34] bg-[#252a34] gap-px">
        {AFRICA_SECTORS.map((node) => {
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
              <p className="font-mono text-[9px] tracking-[0.12em] uppercase flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      node.level === "high"
                        ? "#e54b32"
                        : node.level === "medium"
                          ? "#d99b26"
                          : "#2e8b6f",
                  }}
                />
                {node.code}
              </p>
              <p className="mt-0.5 text-xs font-medium truncate">
                {node.name.split(",")[0]}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
