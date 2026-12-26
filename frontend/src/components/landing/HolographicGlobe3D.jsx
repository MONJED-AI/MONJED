import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Radio, ShieldCheck, Globe2, Sparkles } from "lucide-react";

const AFRICA_NODES = [
  { code: "KE", name: "Kenya", lat: -1.29, lon: 36.82, level: "high", hazard: "FLOOD 82" },
  { code: "SO", name: "Somalia", lat: 5.15, lon: 46.2, level: "high", hazard: "FLOOD 76" },
  { code: "MZ", name: "Mozambique", lat: -18.67, lon: 35.53, level: "high", hazard: "FLOOD 74" },
  { code: "MA", name: "Morocco", lat: 31.79, lon: -7.09, level: "medium", hazard: "QUAKE 58" },
  { code: "EG", name: "Egypt", lat: 26.82, lon: 30.8, level: "medium", hazard: "QUAKE 44" },
  { code: "ET", name: "Ethiopia", lat: 9.15, lon: 40.49, level: "medium", hazard: "QUAKE 52" },
  { code: "NG", name: "Nigeria", lat: 9.08, lon: 8.68, level: "medium", hazard: "FLOOD 49" },
  { code: "SD", name: "Sudan", lat: 12.86, lon: 30.22, level: "medium", hazard: "FLOOD 61" },
  { code: "GH", name: "Ghana", lat: 7.95, lon: -1.02, level: "low", hazard: "LOW 28" },
  { code: "TZ", name: "Tanzania", lat: -6.37, lon: 34.89, level: "low", hazard: "LOW 32" },
  { code: "CD", name: "DR Congo", lat: -4.04, lon: 21.76, level: "low", hazard: "LOW 36" },
  { code: "ZA", name: "South Africa", lat: -30.56, lon: 22.94, level: "low", hazard: "LOW 19" },
];

const LEVEL_HEX = {
  high: 0xf43f5e,
  medium: 0xf59e0b,
  low: 0x2dd4bf,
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

// Rough Africa + Mediterranean landmass polygon check for high-contrast holographic continent points
function isAfricaOrNeighborLand(lat, lon) {
  // Africa main continent envelope
  if (lat >= -35 && lat <= 37 && lon >= -18 && lon <= 52) {
    if (lat > 14 && lon < -17) return false;
    if (lat < 5 && lon < 8) return false;
    if (lat < -10 && lon > 41 && !(lat > -26 && lat < -12 && lon > 43 && lon < 50)) return false;
    if (lat > 12 && lon > 43 && lat < 30 && lon < 52) return lat > 15 && lon > 38;
    if (lat < -20 && lon < 13) return false;
    if (lat > 20 && lon < -13 && lat < 30) return lon > -17;
    if (lat > 5 && lat < 15 && lon > -17 && lon < 51) return true;
    if (lat >= -10 && lat <= 5 && lon >= 9 && lon <= 42) return true;
    if (lat >= -26 && lat < -10 && lon >= 12 && lon <= 41) return true;
    if (lat >= -35 && lat < -26 && lon >= 16 && lon <= 33) return true;
    if (lat > 15 && lat <= 36 && lon >= -12 && lon <= 36) return true;
  }
  // Arabian Peninsula / Southern Europe context dots
  if (lat >= 13 && lat <= 33 && lon >= 36 && lon <= 59) return true;
  if (lat >= 36 && lat <= 46 && lon >= -9 && lon <= 32) return true;
  return false;
}

export default function HolographicGlobe3D({
  reduced = false,
  selectedCode = "KE",
  onSelectNode,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeCode, setActiveCode] = useState(selectedCode);
  const targetRotRef = useRef({ y: -1.95, x: 0.14 });

  const activeNode =
    AFRICA_NODES.find((n) => n.code === activeCode) || AFRICA_NODES[0];

  function focusNode(node) {
    setActiveCode(node.code);
    onSelectNode?.(node);
    const lonRad = (node.lon * Math.PI) / 180;
    const latRad = (node.lat * Math.PI) / 180;
    targetRotRef.current = {
      y: -Math.PI / 2 - lonRad,
      x: Math.max(-0.55, Math.min(0.55, latRad * 0.65)),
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

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 5.25);

    const ambient = new THREE.AmbientLight(0x93c5fd, 1.2);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.2);
    keyLight.position.set(4, 3, 5);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x2dd4bf, 1.8, 16);
    rimLight.position.set(-4, -2, 3);
    scene.add(rimLight);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.y = targetRotRef.current.y;
    globeGroup.rotation.x = targetRotRef.current.x;
    scene.add(globeGroup);

    const R = 1.72;
    const disposables = [];

    // 1. Dark Obsidian Core Sphere
    const coreGeo = new THREE.SphereGeometry(R * 0.985, 48, 48);
    const coreMat = new THREE.MeshPhongMaterial({
      color: 0x071226,
      emissive: 0x0a1c3d,
      emissiveIntensity: 0.7,
      shininess: 35,
      transparent: true,
      opacity: 0.94,
    });
    globeGroup.add(new THREE.Mesh(coreGeo, coreMat));
    disposables.push(coreGeo, coreMat);

    // 2. Holographic Latitude/Longitude Wireframe Shell
    const wireGeo = new THREE.SphereGeometry(R * 1.002, 28, 20);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    globeGroup.add(new THREE.Mesh(wireGeo, wireMat));
    disposables.push(wireGeo, wireMat);

    // 3. Atmospheric Rim Glow Halo
    const haloGeo = new THREE.SphereGeometry(R * 1.08, 40, 40);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide,
    });
    globeGroup.add(new THREE.Mesh(haloGeo, haloMat));
    disposables.push(haloGeo, haloMat);

    // 4. Glowing Continent & Global Dot-Matrix Point Cloud (Africa highlighted bright cyan/blue)
    const landPositions = [];
    const landColors = [];
    const oceanPositions = [];
    const cAfrica = new THREE.Color(0x38bdf8);
    const cEdge = new THREE.Color(0x2dd4bf);
    for (let lat = -76; lat <= 76; lat += 3.2) {
      const stepLon = Math.max(3.2, 3.2 / Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
      for (let lon = -180; lon < 180; lon += stepLon) {
        const pt = latLonToVec3(lat, lon, R * 1.008);
        if (isAfricaOrNeighborLand(lat, lon)) {
          landPositions.push(pt.x, pt.y, pt.z);
          const mix = lat < 0 ? cEdge : cAfrica;
          landColors.push(mix.r, mix.g, mix.b);
        } else {
          oceanPositions.push(pt.x, pt.y, pt.z);
        }
      }
    }

    const landGeo = new THREE.BufferGeometry();
    landGeo.setAttribute("position", new THREE.Float32BufferAttribute(landPositions, 3));
    landGeo.setAttribute("color", new THREE.Float32BufferAttribute(landColors, 3));
    const landMat = new THREE.PointsMaterial({
      size: 0.042,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
    });
    globeGroup.add(new THREE.Points(landGeo, landMat));
    disposables.push(landGeo, landMat);

    const oceanGeo = new THREE.BufferGeometry();
    oceanGeo.setAttribute("position", new THREE.Float32BufferAttribute(oceanPositions, 3));
    const oceanMat = new THREE.PointsMaterial({
      size: 0.02,
      color: 0x1e3a8a,
      transparent: true,
      opacity: 0.38,
    });
    globeGroup.add(new THREE.Points(oceanGeo, oceanMat));
    disposables.push(oceanGeo, oceanMat);

    // 5. 3D Threat Beacons & Vertical Telemetry Pillars at Real African Coordinates
    const pulseRings = [];
    const beaconPositions = {};
    AFRICA_NODES.forEach((node, idx) => {
      const surface = latLonToVec3(node.lat, node.lon, R * 1.012);
      beaconPositions[node.code] = surface;
      const color = LEVEL_HEX[node.level] || 0x2dd4bf;

      const dotGeo = new THREE.SphereGeometry(node.level === "high" ? 0.048 : 0.034, 12, 12);
      const dotMat = new THREE.MeshBasicMaterial({ color });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(surface);
      globeGroup.add(dot);
      disposables.push(dotGeo, dotMat);

      // Vertical holographic spike
      const pillarH = node.level === "high" ? 0.34 : node.level === "medium" ? 0.2 : 0.12;
      const tip = surface.clone().normalize().multiplyScalar(R * 1.012 + pillarH);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([surface, tip]);
      const lineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      });
      globeGroup.add(new THREE.Line(lineGeo, lineMat));
      disposables.push(lineGeo, lineMat);

      // Expanding surface radar ring
      const ringGeo = new THREE.RingGeometry(0.045, 0.068, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(surface.clone().multiplyScalar(1.006));
      ring.lookAt(surface.clone().multiplyScalar(2));
      ring.userData = { phase: idx * 0.55, high: node.level === "high" };
      globeGroup.add(ring);
      pulseRings.push(ring);
      disposables.push(ringGeo, ringMat);
    });

    // 6. Animated 3D Curved LoRa / Satellite Signal Arcs between Regional Hubs
    const arcPairs = [
      ["KE", "EG", 0x38bdf8],
      ["KE", "SO", 0xf43f5e],
      ["KE", "MZ", 0xf43f5e],
      ["EG", "MA", 0xf59e0b],
      ["NG", "KE", 0x2dd4bf],
      ["ZA", "MZ", 0x2dd4bf],
      ["ET", "SD", 0x38bdf8],
    ];
    const movingPackets = [];
    arcPairs.forEach(([fromCode, toCode, hex], idx) => {
      const pA = beaconPositions[fromCode];
      const pB = beaconPositions[toCode];
      if (!pA || !pB) return;
      const mid = pA
        .clone()
        .add(pB)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(R * 1.32);
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const pts = curve.getPoints(36);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const arcMat = new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.42,
      });
      globeGroup.add(new THREE.Line(arcGeo, arcMat));
      disposables.push(arcGeo, arcMat);

      const pktGeo = new THREE.SphereGeometry(0.026, 8, 8);
      const pktMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const pkt = new THREE.Mesh(pktGeo, pktMat);
      globeGroup.add(pkt);
      movingPackets.push({ mesh: pkt, curve, speed: 0.24 + idx * 0.03, offset: idx * 0.17 });
      disposables.push(pktGeo, pktMat);
    });

    // 7. Three Tilted Orbital Satellite Rings + Orbiting Satellites
    const orbitGroup = new THREE.Group();
    scene.add(orbitGroup);
    const orbitSpecs = [
      { radius: R * 1.28, rx: 0.52, rz: 0.28, color: 0x38bdf8, opacity: 0.3 },
      { radius: R * 1.42, rx: -0.68, rz: -0.42, color: 0x2dd4bf, opacity: 0.22 },
      { radius: R * 1.56, rx: 1.15, rz: 0.18, color: 0x60a5fa, opacity: 0.15 },
    ];
    const satellites = [];
    orbitSpecs.forEach((spec, idx) => {
      const torusGeo = new THREE.TorusGeometry(spec.radius, 0.0055, 8, 96);
      const torusMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
      });
      const ring = new THREE.Mesh(torusGeo, torusMat);
      ring.rotation.x = spec.rx;
      ring.rotation.z = spec.rz;
      orbitGroup.add(ring);
      disposables.push(torusGeo, torusMat);

      const satGeo = new THREE.OctahedronGeometry(0.042, 0);
      const satMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const sat = new THREE.Mesh(satGeo, satMat);
      ring.add(sat);
      satellites.push({ mesh: sat, radius: spec.radius, speed: 0.45 + idx * 0.18, phase: idx * 2.1 });
      disposables.push(satGeo, satMat);
    });

    // 8. Interactive Pointer Drag / Spin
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
      targetRotRef.current.y += dx * 0.007;
      targetRotRef.current.x = Math.max(
        -0.75,
        Math.min(0.75, targetRotRef.current.x + dy * 0.006)
      );
      if (reduced) renderFrame(0.016);
    }
    function onPointerUp() {
      isDragging = false;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        userInteracting = false;
      }, 2200);
    }

    const dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.style.touchAction = "pan-y";
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    // 9. ResizeObserver + True rAF Pause/Resume when offscreen or hidden (0fps idle GPU)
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
        targetRotRef.current.y += 0.11 * dt;
      }
      const damp = 1 - Math.exp(-3.6 * dt);
      globeGroup.rotation.y += (targetRotRef.current.y - globeGroup.rotation.y) * damp;
      globeGroup.rotation.x += (targetRotRef.current.x - globeGroup.rotation.x) * damp;

      if (!reduced) {
        pulseRings.forEach((ring) => {
          const cycle = (elapsed * (ring.userData.high ? 1.3 : 0.85) + ring.userData.phase) % 1;
          const s = 0.8 + cycle * 2.1;
          ring.scale.set(s, s, 1);
          ring.material.opacity = (1 - cycle) * 0.78;
        });

        movingPackets.forEach((p) => {
          const u = (elapsed * p.speed + p.offset) % 1;
          p.curve.getPoint(u, tmpVec);
          p.mesh.position.copy(tmpVec);
        });

        satellites.forEach((s) => {
          const angle = elapsed * s.speed + s.phase;
          s.mesh.position.set(
            Math.cos(angle) * s.radius,
            Math.sin(angle) * s.radius,
            0
          );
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
    <div className="relative rounded-2xl border border-white/15 bg-[#060d1f]/80 backdrop-blur-xl shadow-2xl shadow-blue-950/50 overflow-hidden">
      {/* Top HUD Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 font-mono text-[10px] tracking-[0.14em] text-white/70">
        <span className="inline-flex items-center gap-1.5">
          <Globe2 size={13} className="text-sky-400" />
          3D GEOSPATIAL COMMAND GLOBE
        </span>
        <span className="inline-flex items-center gap-1.5 text-teal-300">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-pulse" />
          DRAG TO ORBIT
        </span>
      </div>

      {/* 3D Canvas Viewport */}
      <div className="relative h-[340px] sm:h-[400px] w-full">
        {webglFailed ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white/70">
            <Radio size={36} className="text-sky-400 animate-pulse" />
            <p className="mt-3 font-mono text-xs uppercase tracking-widest">
              AFRICA MULTI-HAZARD MESH ACTIVE
            </p>
          </div>
        ) : (
          <div ref={mountRef} className="h-full w-full" aria-label="Interactive 3D Africa hazard command globe" />
        )}

        {/* Floating Active Node Telemetry HUD */}
        <div className="pointer-events-none absolute left-3 bottom-3 rounded-xl border border-white/15 bg-[#050b18]/85 backdrop-blur-md px-3.5 py-2.5 text-left">
          <p className="font-mono text-[9px] tracking-[0.14em] text-sky-300 uppercase inline-flex items-center gap-1">
            <Sparkles size={10} /> LOCKED SECTOR · {activeNode.code}
          </p>
          <p className="mt-0.5 font-display text-sm font-bold text-white">
            {activeNode.name}
          </p>
          <p className="font-mono text-[10px] text-white/70">
            {activeNode.hazard} · AES-256-CTR MESH
          </p>
        </div>

        {/* Security Watermark Badge */}
        <div className="pointer-events-none absolute right-3 bottom-3 hidden sm:flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/10 px-2.5 py-1 font-mono text-[9px] text-teal-300">
          <ShieldCheck size={11} /> ZERO-TRUST LORA LINK
        </div>
      </div>

      {/* Quick Sector Focus Pills */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 bg-[#050b18]/80 px-3.5 py-2.5">
        {AFRICA_NODES.slice(0, 8).map((node) => {
          const active = node.code === activeNode.code;
          return (
            <button
              key={node.code}
              type="button"
              onClick={() => focusNode(node)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] transition-all ${
                active
                  ? "border-sky-400 bg-sky-500/20 text-white font-semibold"
                  : "border-white/10 bg-white/5 text-white/65 hover:border-white/25 hover:text-white"
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor:
                    node.level === "high"
                      ? "#f43f5e"
                      : node.level === "medium"
                        ? "#f59e0b"
                        : "#2dd4bf",
                }}
              />
              {node.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
