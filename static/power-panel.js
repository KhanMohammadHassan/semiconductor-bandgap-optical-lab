/**
 * Industrial 3D Light Source Power Panel (Milestone 5C)
 *
 * Lightweight, self-disposing Three.js Stage 3 switch assembly featuring:
 *   - Brushed stainless-steel machined faceplate with engraved LIGHT SOURCE // LS-01
 *   - Four recessed hex socket bolts
 *   - Physical metallic toggle lever with OFF/ON detents casting real shadow
 *   - Recessed glass pilot-lamp dome with curved tungsten filament glow
 * Automatically falls back to the layered CSS metallic switch panel when WebGL
 * is unavailable or ?force2d=1 is active, and disposes its WebGL context as soon
 * as Stage 4 reveals so only the main optical bench WebGL renderer runs in lab mode.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { checkWebGLSupport } from "/lab-scene.js";

function buildSteelFaceplateTexture() {
  const w = 1024;
  const h = 576;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#5c6674");
  grad.addColorStop(0.5, "#6b7584");
  grad.addColorStop(1, "#4b5461");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine directional horizontal steel grain
  let s = 13379;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1600; i++) {
    const y = rand() * h;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(255,255,255,${(0.02 + rand() * 0.045).toFixed(3)})`
      : `rgba(8,10,14,${(0.03 + rand() * 0.06).toFixed(3)})`;
    ctx.fillRect(0, y, w, 1 + (rand() > 0.75 ? 1 : 0));
  }

  // Engraved recessed instrument border
  ctx.strokeStyle = "#191e26";
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Dark anodized nameplate banner along upper steel face
  ctx.fillStyle = "#11161e";
  ctx.fillRect(108, 48, w - 216, 86);
  ctx.strokeStyle = "#3a4556";
  ctx.lineWidth = 3;
  ctx.strokeRect(108, 48, w - 216, 86);
  ctx.fillStyle = "#e6ab4e";
  ctx.fillRect(108, 48, 12, 86);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2b85c";
  ctx.font = '700 26px Menlo, Consolas, "DejaVu Sans Mono", monospace';
  ctx.fillText("LIGHT SOURCE // LS-01", 138, 79);
  ctx.fillStyle = "#aeb8c7";
  ctx.font = '600 18px Menlo, Consolas, "DejaVu Sans Mono", monospace';
  ctx.fillText("BROADBAND TUNGSTEN LAMP RELAY · 24V DC", 138, 113);

  // Switch zone engravings (left side centered at u ≈ 0.34)
  const swX = w * 0.34;
  ctx.textAlign = "center";
  ctx.fillStyle = "#0e1218";
  ctx.font = '800 32px Menlo, Consolas, "DejaVu Sans Mono", monospace';
  ctx.fillText("ON", swX, 186);
  ctx.fillText("OFF", swX, 464);

  // Pilot lamp label (right side centered at u ≈ 0.71)
  const pilotX = w * 0.71;
  ctx.fillStyle = "#151a22";
  ctx.font = '700 20px Menlo, Consolas, "DejaVu Sans Mono", monospace';
  ctx.fillText("FILAMENT PILOT", pilotX, 456);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPowerPanelController({ container, fallbackEl }) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let plateTex = null;
  let leverPivot = null;
  let filamentMat = null;
  let domeMat = null;
  let pilotLight = null;
  let ownedGeo = [];
  let ownedMat = [];
  let isPowered = false;
  let warmupProgress = 0; // 0 (off) -> 1 (warm tungsten glow)
  let leverProgress = 0; // 0 (OFF down) -> 1 (ON up)
  let activationStartedAt = 0;
  let isMounted = false;
  let useCssFallback = false;

  const prefersReduced = () =>
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function dispose() {
    isMounted = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (renderer) {
      for (const g of ownedGeo) g.dispose();
      for (const m of ownedMat) m.dispose();
      if (plateTex) plateTex.dispose();
      renderer.dispose();
    }
    ownedGeo = [];
    ownedMat = [];
    plateTex = null;
    renderer = null;
    scene = null;
    camera = null;
    leverPivot = null;
    filamentMat = null;
    domeMat = null;
    pilotLight = null;
  }

  function showFallbackMode() {
    useCssFallback = true;
    if (container) {
      container.innerHTML = "";
      container.classList.add("is-hidden");
    }
    if (fallbackEl) fallbackEl.classList.remove("is-hidden");
  }

  function applyVisualState() {
    if (useCssFallback) {
      if (fallbackEl) {
        fallbackEl.style.setProperty("--warmup", warmupProgress.toFixed(3));
        fallbackEl.classList.toggle("is-powered", isPowered);
      }
      return;
    }
    if (!renderer || !leverPivot) return;

    // OFF rests down toward viewer (-0.52 rad from forward normal), ON snaps up (+0.52 rad)
    const leverAngle = THREE.MathUtils.lerp(0.55, -0.52, leverProgress);
    leverPivot.rotation.x = leverAngle;

    // Warm tungsten filament color curve: dark coal -> deep cherry -> bright tungsten amber
    const w = warmupProgress;
    if (filamentMat && domeMat && pilotLight) {
      const col = new THREE.Color().setHSL(
        THREE.MathUtils.lerp(0.03, 0.095, w),
        THREE.MathUtils.lerp(0.85, 0.92, w),
        THREE.MathUtils.lerp(0.08, 0.62, w)
      );
      filamentMat.color.copy(col);
      filamentMat.emissive.copy(col);
      filamentMat.emissiveIntensity = w * 3.8;

      domeMat.emissive.setHSL(0.085, 0.95, 0.45);
      domeMat.emissiveIntensity = w * 0.65;
      pilotLight.intensity = w * 2.4;
    }

    renderer.render(scene, camera);
  }

  function tickAnimation(now) {
    if (!isMounted || useCssFallback) {
      rafId = null;
      return;
    }
    if (isPowered) {
      const elapsed = Math.max(0, now - activationStartedAt);
      const reduced = prefersReduced();
      // 0-80ms rapid mechanical switch travel
      leverProgress = reduced ? 1 : Math.min(1, elapsed / 78);
      // 180-620ms filament gradual thermal warm-up
      if (reduced) {
        warmupProgress = 1;
      } else if (elapsed < 160) {
        warmupProgress = 0.06 * (elapsed / 160);
      } else {
        const t = Math.min(1, (elapsed - 160) / 450);
        warmupProgress = 0.06 + 0.94 * (t * t * (3 - 2 * t));
      }
      applyVisualState();
      if (leverProgress < 1 || warmupProgress < 1) {
        rafId = window.requestAnimationFrame(tickAnimation);
        return;
      }
    } else {
      applyVisualState();
    }
    rafId = null;
  }

  function mount() {
    if (isMounted) return;
    isMounted = true;
    isPowered = false;
    leverProgress = 0;
    warmupProgress = 0;

    const support = checkWebGLSupport();
    if (!support.supported || !container) {
      showFallbackMode();
      applyVisualState();
      return;
    }

    try {
      const w = Math.max(320, container.clientWidth || 380);
      const h = Math.max(185, container.clientHeight || 214);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.className = "power-panel-canvas";

      container.innerHTML = "";
      container.classList.remove("is-hidden");
      container.appendChild(renderer.domElement);
      if (fallbackEl) fallbackEl.classList.add("is-hidden");
      useCssFallback = false;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x090b0f);

      camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 12);
      camera.position.set(0.08, -0.32, 3.18);
      camera.lookAt(0, -0.02, 0);

      const trackG = (g) => {
        ownedGeo.push(g);
        return g;
      };
      const trackM = (m) => {
        ownedMat.push(m);
        return m;
      };

      const hemi = new THREE.HemisphereLight(0xb2c3da, 0x12161d, 0.65);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xffe7c8, 2.4);
      key.position.set(-1.35, 1.55, 2.65);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 7.0;
      key.shadow.camera.left = -1.8;
      key.shadow.camera.right = 1.8;
      key.shadow.camera.top = 1.4;
      key.shadow.camera.bottom = -1.4;
      key.shadow.bias = -0.0005;
      scene.add(key);

      const rim = new THREE.DirectionalLight(0x7aa4d6, 0.85);
      rim.position.set(1.8, -0.8, 1.6);
      scene.add(rim);

      pilotLight = new THREE.PointLight(0xffa942, 0, 1.6, 1.8);
      pilotLight.position.set(0.54, -0.10, 0.24);
      scene.add(pilotLight);

      // Steel faceplate body + engraved map
      plateTex = buildSteelFaceplateTexture();
      const steelPlateMat = trackM(
        new THREE.MeshStandardMaterial({
          map: plateTex,
          metalness: 0.78,
          roughness: 0.34,
        })
      );
      const darkAnodized = trackM(
        new THREE.MeshStandardMaterial({ color: 0x191f28, metalness: 0.72, roughness: 0.38 })
      );
      const chromeMat = trackM(
        new THREE.MeshStandardMaterial({ color: 0xd0d8e2, metalness: 0.95, roughness: 0.14 })
      );
      const brassMat = trackM(
        new THREE.MeshStandardMaterial({ color: 0xc29b59, metalness: 0.88, roughness: 0.26 })
      );

      const housingBase = new THREE.Mesh(
        trackG(new RoundedBoxGeometry(2.44, 1.38, 0.14, 3, 0.02)),
        darkAnodized
      );
      housingBase.position.z = -0.08;
      scene.add(housingBase);

      const frontPlate = new THREE.Mesh(trackG(new THREE.PlaneGeometry(2.38, 1.32)), steelPlateMat);
      frontPlate.receiveShadow = true;
      frontPlate.position.z = -0.008;
      scene.add(frontPlate);

      // 4 Recessed Hex Corner Bolts
      const pocketGeo = trackG(new THREE.CylinderGeometry(0.068, 0.068, 0.015, 18));
      const boltHeadGeo = trackG(new THREE.CylinderGeometry(0.044, 0.044, 0.024, 6));
      for (const [bx, by] of [
        [-1.06, 0.52],
        [1.06, 0.52],
        [-1.06, -0.52],
        [1.06, -0.52],
      ]) {
        const pocket = new THREE.Mesh(pocketGeo, darkAnodized);
        pocket.rotation.x = Math.PI / 2;
        pocket.position.set(bx, by, -0.003);
        scene.add(pocket);

        const head = new THREE.Mesh(boltHeadGeo, chromeMat);
        head.rotation.x = Math.PI / 2;
        head.position.set(bx, by, 0.009);
        head.castShadow = true;
        scene.add(head);
      }

      // Toggle switch mounting collar + hex nut + industrial bat lever (x = -0.38, y = -0.10)
      const switchGroup = new THREE.Group();
      switchGroup.position.set(-0.38, -0.10, 0.0);
      scene.add(switchGroup);

      const switchRecess = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.19, 0.20, 0.03, 24)),
        darkAnodized
      );
      switchRecess.rotation.x = Math.PI / 2;
      switchRecess.receiveShadow = true;
      switchGroup.add(switchRecess);

      const hexNut = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.145, 0.145, 0.045, 6)),
        chromeMat
      );
      hexNut.rotation.x = Math.PI / 2;
      hexNut.position.z = 0.025;
      hexNut.castShadow = true;
      switchGroup.add(hexNut);

      const bushing = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.088, 0.092, 0.08, 20)),
        chromeMat
      );
      bushing.rotation.x = Math.PI / 2;
      bushing.position.z = 0.06;
      bushing.castShadow = true;
      switchGroup.add(bushing);

      leverPivot = new THREE.Group();
      leverPivot.position.set(0, 0, 0.075);
      switchGroup.add(leverPivot);

      const leverShaftGeo = trackG(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.032, 0.0),
            new THREE.Vector2(0.042, 0.12),
            new THREE.Vector2(0.062, 0.34),
            new THREE.Vector2(0.064, 0.40),
            new THREE.Vector2(0.042, 0.43),
            new THREE.Vector2(0.0, 0.44),
          ],
          24
        )
      );
      leverShaftGeo.rotateX(Math.PI / 2);
      const leverMesh = new THREE.Mesh(leverShaftGeo, chromeMat);
      leverMesh.castShadow = true;
      leverPivot.add(leverMesh);

      const leverCollar = new THREE.Mesh(
        trackG(new THREE.TorusGeometry(0.058, 0.012, 10, 20)),
        brassMat
      );
      leverCollar.position.z = 0.28;
      leverPivot.add(leverCollar);

      // Recessed Glass Pilot Lamp Housing & Curved Tungsten Filament (x = +0.51, y = -0.06)
      const pilotGroup = new THREE.Group();
      pilotGroup.position.set(0.51, -0.07, 0.0);
      scene.add(pilotGroup);

      const pilotBezel = new THREE.Mesh(
        trackG(new THREE.TorusGeometry(0.20, 0.036, 14, 32)),
        brassMat
      );
      pilotBezel.position.z = 0.02;
      pilotBezel.castShadow = true;
      pilotGroup.add(pilotBezel);

      const reflectorCup = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.16, 0.11, 0.04, 24)),
        darkAnodized
      );
      reflectorCup.rotation.x = Math.PI / 2;
      reflectorCup.position.z = 0.005;
      pilotGroup.add(reflectorCup);

      filamentMat = trackM(
        new THREE.MeshStandardMaterial({
          color: 0x3b1d12,
          emissive: 0x3b1d12,
          emissiveIntensity: 0,
          roughness: 0.3,
          metalness: 0.5,
        })
      );
      // Coiled tungsten filament curve inside housing
      const coilPts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const angle = t * Math.PI * 5.0;
        const rx = THREE.MathUtils.lerp(-0.085, 0.085, t);
        const ry = Math.sin(angle) * 0.032 + Math.sin(t * Math.PI) * 0.022;
        const rz = 0.045 + Math.cos(angle) * 0.020;
        coilPts.push(new THREE.Vector3(rx, ry, rz));
      }
      const filamentMesh = new THREE.Mesh(
        trackG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 42, 0.0085, 8, false)),
        filamentMat
      );
      pilotGroup.add(filamentMesh);

      domeMat = trackM(
        new THREE.MeshPhysicalMaterial({
          color: 0xd8cdb8,
          emissive: 0xffa638,
          emissiveIntensity: 0,
          transparent: true,
          opacity: 0.40,
          roughness: 0.08,
          clearcoat: 1.0,
          depthWrite: false,
        })
      );
      const dome = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(0.175, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        domeMat
      );
      dome.rotation.x = Math.PI / 2;
      dome.position.z = 0.015;
      pilotGroup.add(dome);

      applyVisualState();
    } catch (_) {
      dispose();
      isMounted = true;
      showFallbackMode();
      applyVisualState();
    }
  }

  function triggerPowerOn() {
    if (isPowered) return;
    isPowered = true;
    activationStartedAt = performance.now();
    applyVisualState();
    if (!useCssFallback && rafId === null) {
      rafId = window.requestAnimationFrame(tickAnimation);
    }
  }

  function resetOff() {
    isPowered = false;
    leverProgress = 0;
    warmupProgress = 0;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    applyVisualState();
  }

  return {
    mount,
    triggerPowerOn,
    resetOff,
    dispose,
    isPoweredOn: () => isPowered,
    isCssFallbackActive: () => useCssFallback,
  };
}
