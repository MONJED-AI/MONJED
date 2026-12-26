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

// Accurate simplified landmass polygons (lon, lat) for crisp physical cartography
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

function createPhysicalEarthTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Matte deep charcoal-slate ocean
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, "#10141c");
  oceanGrad.addColorStop(0.5, "#0b0e14");
  oceanGrad.addColorStop(1, "#10141c");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Ultra-subtle cartographic graticule lines (5% white)
  ctx.strokeStyle = "rgba(244, 243, 239, 0.055)";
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

  // Equator subtle accent line
  ctx.strokeStyle = "rgba(244, 243, 239, 0.12)";
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const toXY = (lon, lat) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];

  // Landmasses — matte stone-graphite with subtle Sahara / East African Rift warm relief
  LAND_POLYGONS.forEach((poly, idx) => {
    ctx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const [x, y] = toXY(lon, lat);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();

    if (idx === 0 || idx === 1) {
      // Africa highlighted with warm muted stone-slate relief
      const afGrad = ctx.createLinearGradient(w * 0.45, h * 0.28, w * 0.62, h * 0.7);
      afGrad.addColorStop(0, "#2f2c27");
      afGrad.addColorStop(0.45, "#262a2e");
      afGrad.addColorStop(1, "#21262b");
      ctx.fillStyle = afGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(244, 243, 239, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = "#181c22";
      ctx.fill();
      ctx.strokeStyle = "rgba(244, 243, 239, 0.14)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  });

  // Subtle topographic dot grid inside Africa for cartographic precision
  ctx.fillStyle = "rgba(244, 243, 239, 0.12)";
  for (let lat = -32; lat <= 34; lat += 4) {
    for (let lon = -14; lon <= 48; lon += 4) {
      const [x, y] = toXY(lon, lat);
      const pixel = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      if (pixel[0] > 30) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "KE",
  onSelectNode,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeCode, setActiveCode] = useState(selectedCode);
  // Start centered squarely on Africa (lon ~22°E, lat ~4°N)
  const targetRotRef = useRef({ y: -1.96, x: 0.12 });

  const activeNode =
    AFRICA_SECTORS.find((n) => n.code === activeCode) || AFRICA_SECTORS[0];

  function focusNode(node) {
    setActiveCode(node.code);
    onSelectNode?.(node);
    const lonRad = (node.lon * Math.PI) / 180;
    const latRad = (node.lat * Math.PI) / 180;
    targetRotRef.current = {
      y: -Math.PI / 2 - lonRad,
      x: Math.max(-0.55, Math.min(0.55, latRad * 0.6)),
    };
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

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.18, 5.1);

    // Studio key + subtle cool-warm planetary terminator lighting (no neon blue flood)
    const ambient = new THREE.AmbientLight(0xd8d5cc, 0.85);
    scene.add(ambient);
    const sunKey = new THREE.DirectionalLight(0xfff7ed, 2.0);
    sunKey.position.set(5, 2.5, 4.5);
    scene.add(sunKey);
    const rimLight = new THREE.DirectionalLight(0x94a3b8, 0.7);
    rimLight.position.set(-5, -1, -3);
    scene.add(rimLight);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.78;
    const disposables = [];

    // 1. Matte Physical Relief-Shaded Earth Sphere (ZERO wireframe!)
    const earthTexture = createPhysicalEarthTexture();
    const earthGeo = new THREE.SphereGeometry(R, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTexture,
      roughness: 0.78,
      metalness: 0.12,
    });
    globeGroup.add(new THREE.Mesh(earthGeo, earthMat));
    disposables.push(earthTexture, earthGeo, earthMat);

    // 2. Subtle Physical Atmospheric Horizon Rim (soft warm-white Rayleigh scattering)
    const atmoGeo = new THREE.SphereGeometry(R * 1.035, 48, 48);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0xd6d3c9,
      transparent: true,
      opacity: 0.06,
      side: THREE.BackSide,
    });
    globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    // 3. Single Restrained Equatorial Orbital Track (1px hairline)
    const orbitGeo = new THREE.TorusGeometry(R * 1.24, 0.003, 8, 128);
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0xf4f3ef,
      transparent: true,
      opacity: 0.18,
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

    // 4. Sparse, Crisp Telemetry Pins & Minimal Surface Ripples
    const pulseRings = [];
    const pinPositions = {};
    const sharedRingGeo = new THREE.RingGeometry(0.036, 0.052, 24);
    disposables.push(sharedRingGeo);

    AFRICA_SECTORS.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lon, R * 1.006);
      pinPositions[node.code] = surface;
      const color = PIN_COLOR[node.level] || 0x2e8b6f;

      const dotGeo = new THREE.SphereGeometry(
        node.level === "high" ? 0.038 : 0.028,
        12,
        12
      );
      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotGeo, dotMat);

      // Subtle vertical stem only on high-risk stations
      if (node.level === "high") {
        const tip = surface.clone().normalize().multiplyScalar(R * 1.006 + 0.18);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([surface, tip]);
        const lineMat = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.85,
        });
        globeGroup.add(new THREE.Line(lineGeo, lineMat));
        disposables.push(lineGeo, lineMat);
      }

      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.004));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { phase: idx * 0.6, high: node.level === "high" };
      globeGroup.add(ring);
      pulseRings.push(ring);
      disposables.push(ringMat);
    });

    // 5. Restrained Regional Telemetry Arcs (3 key corridors)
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
        .multiplyScalar(R * 1.22);
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
      const arcMat = new THREE.LineBasicMaterial({
        color: 0xf4f3ef,
        transparent: true,
        opacity: 0.22,
      });
      globeGroup.add(new THREE.Line(arcGeo, arcMat));
      disposables.push(arcGeo, arcMat);

      const pkt = new THREE.Mesh(sharedPktGeo, sharedPktMat);
      globeGroup.add(pkt);
      movingPackets.push({ mesh: pkt, curve, speed: 0.18 + idx * 0.03, offset: idx * 0.31 });
    });

    // Pointer interaction
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let userInteracting = false;
    let resumeTimer = 0;

    function onPointerDown(e) {
      isDragging = true;
      userInteracting = true;
      clearTimeout(resumeTimer);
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
      isDragging = false;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        userInteracting = false;
      }, 2400);
    }

    const dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.style.touchAction = "pan-y";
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
      if (!reduced && !userInteracting) {
        targetRotRef.current.y += 0.065 * dt;
      }
      const damp = 1 - Math.exp(-3.5 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;

      if (!reduced) {
        pulseRings.forEach((ring) => {
          const cycle = (elapsed * (ring.userData.high ? 1.0 : 0.65) + ring.userData.phase) % 1;
          const s = 0.85 + cycle * 1.9;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * 0.62;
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
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(rect.width, rect.height, false);
      if (reduced) renderFrame(0.016);
    });
    ro.observe(container);

    renderFrame(0.016);
    startLoop();

    return () => {
      stopLoop();
      clearTimeout(resumeTimer);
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
    <div className="border border-[#252a34] bg-[#0d1016]">
      {/* Restrained Instrument Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#252a34] px-4 py-2.5 font-mono text-[10px] tracking-[0.14em] text-[#8a909b] uppercase">
        <span>AFRICA COVERAGE INSTRUMENT · 3D RELIEF</span>
        <span className="text-[#c7c6c0]">DRAG TO INSPECT</span>
      </div>

      {/* Physical Earth Canvas */}
      <div className="relative h-[360px] sm:h-[420px] w-full bg-[#090b0f]">
        {webglFailed ? (
          <div className="flex h-full items-center justify-center p-6 font-mono text-xs text-[#8a909b]">
            AFRICA TELEMETRY INSTRUMENT ACTIVE
          </div>
        ) : (
          <div
            ref={mountRef}
            className="h-full w-full"
            aria-label="Interactive 3D Africa early-warning globe"
          />
        )}

        {/* Crisp Editorial Coordinate Callout */}
        <div className="pointer-events-none absolute left-4 bottom-4 border border-[#252a34] bg-[#0a0c10]/90 px-3.5 py-2.5">
          <p className="font-mono text-[10px] tracking-[0.12em] text-[#8a909b]">
            {activeNode.coords}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#f4f3ef]">
            {activeNode.name}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[#e54b32]">
            {activeNode.summary}
          </p>
        </div>

        {/* Minimal Legend */}
        <div className="pointer-events-none absolute right-4 bottom-4 hidden sm:flex items-center gap-3 border border-[#252a34] bg-[#0a0c10]/90 px-3 py-1.5 font-mono text-[9px] text-[#8a909b]">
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

      {/* Station Selector Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#252a34] divide-x divide-y sm:divide-y-0 divide-[#252a34]">
        {AFRICA_SECTORS.slice(0, 4).map((node) => {
          const active = node.code === activeNode.code;
          return (
            <button
              key={node.code}
              type="button"
              onClick={() => focusNode(node)}
              className={`px-3 py-2.5 text-left transition-colors ${
                active
                  ? "bg-[#181c23] text-[#f4f3ef]"
                  : "bg-[#0d1016] text-[#8a909b] hover:bg-[#141820] hover:text-[#f4f3ef]"
              }`}
            >
              <p className="font-mono text-[9px] tracking-[0.12em] uppercase flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 rounded-full"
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
