import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createTextureLibrary } from "/textures.js";
import { createWalkControls, shouldIgnoreWalkKeyEvent } from "/walk-controls.js";

const SPECIMEN_CODES = {
  sio2: "REF-SIO2-900",
  gan: "SP-GAN-344",
  cds: "SP-CDS-242",
  gap: "SP-GAP-226",
  gaas: "SP-GAAS-142",
  si: "SP-SI-112",
  ge: "SP-GE-066",
};

const BEAM_Y = 0.68;
const BEAM_Z = -0.18;
const SOURCE_X = -1.62;
const COLLIMATOR_X = -0.80;
const CHAMBER_X = 0.0;
const DETECTOR_X = 1.62;

const CAMERA_PRESETS = {
  bench: {
    pos: new THREE.Vector3(0.40, 2.34, 5.42),
    target: new THREE.Vector3(0.02, 0.56, -0.14),
    parallaxX: 0.16,
    parallaxY: 0.07,
  },
  specimen: {
    pos: new THREE.Vector3(0.58, 1.40, 2.26),
    target: new THREE.Vector3(0.02, 0.50, 0.22),
    parallaxX: 0.09,
    parallaxY: 0.04,
  },
  optical: {
    pos: new THREE.Vector3(-0.14, 1.94, 4.78),
    target: new THREE.Vector3(0.02, 0.52, -0.14),
    parallaxX: 0.12,
    parallaxY: 0.05,
  },
};

const EQUIPMENT_FOCUS_POSES = {
  ls01: {
    pos: new THREE.Vector3(-1.35, 1.38, 2.38),
    target: new THREE.Vector3(SOURCE_X + 0.08, BEAM_Y, BEAM_Z),
    parallaxX: 0.07,
    parallaxY: 0.03,
  },
  collimator: {
    pos: new THREE.Vector3(-0.62, 1.24, 1.85),
    target: new THREE.Vector3(COLLIMATOR_X, BEAM_Y, BEAM_Z),
    parallaxX: 0.06,
    parallaxY: 0.03,
  },
  sc01: {
    pos: new THREE.Vector3(0.46, 1.32, 2.08),
    target: new THREE.Vector3(CHAMBER_X, 0.56, BEAM_Z),
    parallaxX: 0.07,
    parallaxY: 0.03,
  },
  dt01: {
    pos: new THREE.Vector3(1.38, 1.36, 2.38),
    target: new THREE.Vector3(DETECTOR_X - 0.10, BEAM_Y, BEAM_Z),
    parallaxX: 0.07,
    parallaxY: 0.03,
  },
  specimen_rack: {
    pos: new THREE.Vector3(0.18, 1.35, 2.65),
    target: new THREE.Vector3(0.06, 0.16, 0.86),
    parallaxX: 0.08,
    parallaxY: 0.04,
  },
};

function wavelengthToRgb(nm) {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 380) {
    return { r: 0.58, g: 0.66, b: 0.88, invisible: "UV" };
  }
  if (nm > 750) {
    return { r: 0.72, g: 0.34, b: 0.38, invisible: "IR" };
  }
  if (nm >= 380 && nm < 440) {
    r = -(nm - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (nm >= 440 && nm < 490) {
    r = 0;
    g = (nm - 440) / (490 - 440);
    b = 1;
  } else if (nm >= 490 && nm < 510) {
    r = 0;
    g = 1;
    b = -(nm - 510) / (510 - 490);
  } else if (nm >= 510 && nm < 580) {
    r = (nm - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (nm >= 580 && nm < 645) {
    r = 1;
    g = -(nm - 645) / (645 - 580);
    b = 0;
  } else if (nm >= 645 && nm <= 750) {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (nm < 420) {
    factor = 0.45 + (0.55 * (nm - 380)) / (420 - 380);
  } else if (nm > 700) {
    factor = 0.45 + (0.55 * (750 - nm)) / (750 - 700);
  }

  return {
    r: Math.max(0.08, Math.pow(r * factor, 0.85)),
    g: Math.max(0.08, Math.pow(g * factor, 0.85)),
    b: Math.max(0.08, Math.pow(b * factor, 0.85)),
    invisible: null,
  };
}

function createOpticalBeamShaderMaterial({
  waveFreq = 26.0,
  waveSpeed = 5.4,
  coreGain = 1.48,
}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x45df8a) },
      uTime: { value: 0.0 },
      uWaveFreq: { value: waveFreq },
      uWaveSpeed: { value: waveSpeed },
      uCoreGain: { value: coreGain },
      uInvisibleMode: { value: 0.0 },
      uReducedMotion: { value: 0.0 },
      uOpacityScale: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uWaveFreq;
      uniform float uWaveSpeed;
      uniform float uCoreGain;
      uniform float uInvisibleMode;
      uniform float uReducedMotion;
      uniform float uOpacityScale;

      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        float ndotv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
        float core = pow(ndotv, 4.4);
        float scatter = pow(ndotv, 1.35) * 0.32;
        float endFade = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);

        float phaseTime = uTime * uWaveSpeed * (1.0 - uReducedMotion);
        float ripple = 0.86 + 0.14 * sin(vUv.y * uWaveFreq - phaseTime);

        float packets = mix(
          1.0,
          0.26 + 0.74 * smoothstep(0.08, 0.62, sin(vUv.y * (uWaveFreq * 1.15) - phaseTime * 0.75)),
          uInvisibleMode
        );
        float visAtten = mix(1.0, 0.44, uInvisibleMode);

        float intensity = (core * uCoreGain + scatter) * ripple * packets * endFade * visAtten * uOpacityScale;
        vec3 lit = uColor * intensity;
        float alpha = clamp((core * 0.92 + scatter * 0.55) * endFade * packets * visAtten * uOpacityScale, 0.0, 1.0);
        gl_FragColor = vec4(lit, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createWaferGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x45df8a) },
      uTime: { value: 0.0 },
      uReducedMotion: { value: 0.0 },
      uStrength: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uReducedMotion;
      uniform float uStrength;
      varying vec2 vUv;

      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float r = length(centered);
        if (r > 1.0) discard;

        float pulse = 0.90 + 0.10 * sin(uTime * 3.8 * (1.0 - uReducedMotion));
        float radial = exp(-r * r * 4.5);
        float ring = exp(-pow((r - 0.48) * 6.5, 2.0)) * 0.45;
        float val = (radial + ring) * (1.0 - smoothstep(0.72, 1.0, r)) * pulse * uStrength;
        gl_FragColor = vec4(uColor * (val * 1.4), clamp(val * 0.85, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createTyndallDustSystem({ beamStartX, beamEndMaxX }) {
  const count = 96;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  let s = 48151623;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    positions[i * 3] = beamStartX + rand() * (beamEndMaxX - beamStartX);
    positions[i * 3 + 1] = BEAM_Y + (rand() - 0.5) * 0.72;
    positions[i * 3 + 2] = BEAM_Z + (rand() - 0.5) * 0.72;
    seeds[i * 3] = rand() * Math.PI * 2;
    seeds[i * 3 + 1] = rand() * Math.PI * 2;
    seeds[i * 3 + 2] = 0.5 + rand() * 0.8;
    sizes[i] = 2.4 + rand() * 2.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uBeamColor: { value: new THREE.Color(0x45df8a) },
      uBeamEndX: { value: beamEndMaxX },
      uBeamY: { value: BEAM_Y },
      uBeamZ: { value: BEAM_Z },
      uReducedMotion: { value: 0.0 },
      uInvisibleMode: { value: 0.0 },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aSeed;
      attribute float aSize;

      uniform float uTime;
      uniform float uBeamEndX;
      uniform float uBeamY;
      uniform float uBeamZ;
      uniform float uReducedMotion;
      uniform float uPixelRatio;

      varying float vLit;

      void main() {
        float t = uTime * (1.0 - uReducedMotion);
        vec3 p = position;
        p.x += sin(t * 0.18 * aSeed.z + aSeed.x) * 0.06;
        p.y += cos(t * 0.22 * aSeed.z + aSeed.y) * 0.045;
        p.z += sin(t * 0.16 * aSeed.z + aSeed.x * 1.3) * 0.045;

        float dBeam = length(vec2(p.y - uBeamY, p.z - uBeamZ));
        float inX = step(p.x, uBeamEndX + 0.04);
        float proximity = (1.0 - smoothstep(0.03, 0.24, dBeam)) * inX;
        vLit = proximity;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (4.2 / max(1.0, -mvPos.z));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBeamColor;
      uniform float uInvisibleMode;
      varying float vLit;

      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r = length(c);
        if (r > 1.0) discard;
        float soft = exp(-r * r * 3.8);

        float beamFactor = mix(1.0, 0.38, uInvisibleMode) * vLit;
        float alpha = soft * (0.04 + 0.22 * beamFactor);
        vec3 col = mix(vec3(0.55, 0.62, 0.72), uBeamColor * 1.15, clamp(beamFactor * 1.2, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, mat };
}

export function isForce2dRequested() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("force2d") === "1";
  } catch (_) {
    return false;
  }
}

export function isBloomDisabled() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("nobloom") === "1";
  } catch (_) {
    return false;
  }
}

export function checkWebGLSupport() {
  if (isForce2dRequested()) {
    return { supported: false, reason: "2D fallback active (?force2d=1 parameter set)." };
  }
  try {
    const testCanvas = document.createElement("canvas");
    const gl =
      testCanvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("experimental-webgl");
    if (!gl) {
      return { supported: false, reason: "WebGL unavailable in this browser; 2D instrument active." };
    }
    return { supported: true, reason: null };
  } catch (err) {
    return {
      supported: false,
      reason: `WebGL check failed (${err?.message || "unknown error"}); 2D instrument active.`,
    };
  }
}

export function createLabScene({
  container,
  presets = [],
  onSelectMaterial,
  onCameraChange,
  onHoverTarget,
  onInteractProp,
  onInspectEquipment,
  onWalkStep,
  onWalkBump,
  onFallback,
}) {
  const support = checkWebGLSupport();
  if (!support.supported) {
    if (onFallback) onFallback(support.reason);
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch (err) {
    if (onFallback) {
      onFallback(`WebGL initialization failed (${err?.message || "context error"}); 2D instrument active.`);
    }
    return null;
  }

  const prefersReduced = () =>
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const ownedGeometries = [];
  const ownedMaterials = [];
  const trackGeo = (g) => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    ownedMaterials.push(m);
    return m;
  };

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const initW = Math.max(container.clientWidth || 720, 320);
  const initH = Math.max(container.clientHeight || 460, 240);
  renderer.setSize(initW, initH);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.10;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "lab-webgl-canvas";
  renderer.domElement.setAttribute("aria-label", "Interactive 3D Optical Laboratory Workbench");
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);
  scene.fog = new THREE.FogExp2(0x07090d, 0.036);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.62;
  roomEnv.dispose();
  pmrem.dispose();

  const texLib = createTextureLibrary(renderer);
  const matBreadboard = texLib.getMaterial("breadboard");
  const matAlum = texLib.getMaterial("brushedAluminium");
  const matGraphite = texLib.getMaterial("brushedGraphite");
  const matBlackAnodized = texLib.getMaterial("blackAnodized");
  const matSteel = texLib.getMaterial("machinedSteel");
  const matKnurl = texLib.getMaterial("knurledSteel");
  const matBrass = texLib.getMaterial("brassTrim");
  const matPolymer = texLib.getMaterial("technicalPolymer");
  const matCeramic = texLib.getMaterial("ceramicMount");
  const matGlass = texLib.getMaterial("smokedGlass");
  const matLens = texLib.getMaterial("collimatorLens");
  const matFloor = texLib.getMaterial("tiledLabFloor");
  const matWoodenBench = texLib.getMaterial("woodenBenchtop");
  const matWalnut = texLib.getMaterial("walnutWood");
  const matAcousticWall = texLib.getMaterial("acousticWall");
  const matDarkroomWall = texLib.getMaterial("darkroomWall");

  const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 48);
  let activePresetKey = "bench";
  const camPos = CAMERA_PRESETS.bench.pos.clone();
  const camTarget = CAMERA_PRESETS.bench.target.clone();
  const pointerNdc = new THREE.Vector2(0, 0);
  let pointerInside = false;

  camera.position.copy(camPos);
  camera.lookAt(camTarget);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.rotateSpeed = 0.72;
  controls.panSpeed = 0.65;
  controls.zoomSpeed = 0.85;
  controls.minDistance = 0.65;
  controls.maxDistance = 6.8;
  controls.maxPolarAngle = 0.48 * Math.PI;
  controls.minPolarAngle = 0.05 * Math.PI;
  controls.target.copy(camTarget);
  controls.enabled = false;
  controls.addEventListener("change", () => {
    dirty = true;
  });

  const walkControls = createWalkControls({
    camera,
    domElement: renderer.domElement,
    onMoveOrLook: () => {
      dirty = true;
    },
    onStep: onWalkStep,
    onCollisionBump: onWalkBump,
  });

  // Studio & Darkroom Lighting (2900K Tungsten Key + Industrial Blue Fill + Soft Room Wash)
  const hemiLight = new THREE.HemisphereLight(0x88a1bd, 0x0a0d12, 0.30);
  scene.add(hemiLight);

  const maxTexSize = renderer.capabilities?.maxTextureSize || 2048;
  const shadowMapSize = !prefersReduced() && maxTexSize >= 4096 ? 2048 : 1024;

  const keyLight = new THREE.DirectionalLight(0xffdcb0, 2.10);
  keyLight.position.set(-2.5, 4.3, 2.9);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 15;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 3.0;
  keyLight.shadow.camera.bottom = -3.0;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.radius = 2;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x5b89be, 1.15);
  fillLight.position.set(3.4, 2.6, -2.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xd9e3f0, 0.58);
  rimLight.position.set(0.1, 3.8, -3.5);
  scene.add(rimLight);

  // Subtle downward tungsten glow from ceiling luminaire onto apparatus & back acoustic wall
  const overheadSpot = new THREE.PointLight(0xffd29a, 1.30, 8.5, 1.7);
  overheadSpot.position.set(0.0, 1.88, -0.45);
  scene.add(overheadSpot);

  const wallWashLight = new THREE.PointLight(0xffe0ad, 0.82, 6.0, 1.9);
  wallWashLight.position.set(0.0, 1.88, -2.25);
  scene.add(wallWashLight);

  const lampPoint = new THREE.PointLight(0xffcf88, 1.00, 2.2, 2.0);
  lampPoint.position.set(SOURCE_X + 0.52, BEAM_Y, BEAM_Z);
  scene.add(lampPoint);

  // Subtle ceiling ambient fill in rear student lounge & Solvay portrait light (non-shadow-casting)
  const studentLoungeLight = new THREE.PointLight(0xd4e2f5, 1.10, 12.0, 1.4);
  studentLoungeLight.position.set(0.0, 2.55, 4.6);
  scene.add(studentLoungeLight);

  const portraitWashLight = new THREE.PointLight(0xffdfb0, 0.75, 5.2, 1.6);
  portraitWashLight.position.set(0.0, 2.25, 7.25);
  scene.add(portraitWashLight);

  // ── 0. ENCLOSED 360-DEGREE COLLEGE PHYSICS LABORATORY ──────────────
  const roomGroup = new THREE.Group();
  scene.add(roomGroup);

  const roomFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.2, 11.6)), matFloor);
  roomFloor.rotation.x = -Math.PI / 2;
  roomFloor.position.set(0, -2.20, 2.75);
  roomFloor.receiveShadow = true;
  roomGroup.add(roomFloor);

  // Warm Smoked Walnut / Oiled Teak Laboratory Benchtop (2048x1024 procedural wood)
  const deskTop = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(8.8, 0.16, 4.35, 3, 0.025)),
    matWoodenBench
  );
  deskTop.position.set(0, -0.42, -0.25);
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  roomGroup.add(deskTop);

  // Solid hardwood mitered desk edging strips
  const deskFrontEdge = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(8.84, 0.08, 0.04, 2, 0.008)),
    matWalnut
  );
  deskFrontEdge.position.set(0, -0.41, 1.93);
  roomGroup.add(deskFrontEdge);

  for (const xEdge of [-4.41, 4.41]) {
    const sideTrim = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.04, 0.08, 4.36, 2, 0.008)),
      matWalnut
    );
    sideTrim.position.set(xEdge, -0.41, -0.25);
    roomGroup.add(sideTrim);
  }

  // Heavy structural desk frame legs
  const legGeo = trackGeo(new RoundedBoxGeometry(0.18, 1.72, 0.18, 2, 0.015));
  for (const [lx, lz] of [
    [-3.95, 1.45],
    [3.95, 1.45],
    [-3.95, -2.05],
    [3.95, -2.05],
  ]) {
    const leg = new THREE.Mesh(legGeo, matBlackAnodized);
    leg.position.set(lx, -1.34, lz);
    roomGroup.add(leg);
  }

  // Enclosing Back Wall & Architectural Acoustic Slatted Center Bay
  const backWallBacking = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14.5, 6.2)), matDarkroomWall);
  backWallBacking.position.set(0, 0.85, -2.84);
  backWallBacking.receiveShadow = true;
  roomGroup.add(backWallBacking);

  const acousticPanel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.4, 4.4)), matAcousticWall);
  acousticPanel.position.set(0, 0.95, -2.79);
  acousticPanel.receiveShadow = true;
  roomGroup.add(acousticPanel);

  // Vertical anodized pilasters flanking the acoustic bay
  const pilasterGeo = trackGeo(new RoundedBoxGeometry(0.16, 4.6, 0.12, 2, 0.015));
  for (const px of [-4.26, 4.26]) {
    const pilaster = new THREE.Mesh(pilasterGeo, matBlackAnodized);
    pilaster.position.set(px, 0.95, -2.76);
    roomGroup.add(pilaster);
  }

  // Horizontal instrument dado trim + upper recessed valence cove
  const dadoRail = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(10.8, 0.08, 0.10, 2, 0.01)),
    matGraphite
  );
  dadoRail.position.set(0, -0.02, -2.74);
  roomGroup.add(dadoRail);

  const topValence = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(8.6, 0.12, 0.24, 2, 0.012)),
    matBlackAnodized
  );
  topValence.position.set(0, 2.28, -2.68);
  roomGroup.add(topValence);

  const wallCoveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd090,
      emissive: 0xd99b4e,
      emissiveIntensity: 0.52,
      roughness: 0.35,
    })
  );
  const wallCoveStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.8, 0.028, 0.04)),
    wallCoveMat
  );
  wallCoveStrip.position.set(0, 2.20, -2.66);
  roomGroup.add(wallCoveStrip);

  // Architectural Facility Identification Plaque on Back Wall (full unclipped XIE title)
  const facilitySignFrame = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(2.76, 0.48, 0.04, 2, 0.01)),
    matGraphite
  );
  facilitySignFrame.position.set(0.0, 1.56, -2.74);
  roomGroup.add(facilitySignFrame);

  const facilitySignPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.68, 0.42)),
    texLib.createNameplateMaterial({
      canvasWidth: 1024,
      canvasHeight: 176,
      code: "INSTRUMENT BAY 01 // 300 K REFERENCE DARKROOM",
      title: "XIE // OPTICAL RESEARCH FACILITY · BAND-GAP ABSORPTION BENCH",
      subtitle: "SEMICONDUCTOR LIGHT ABSORPTION & BAND-GAP WORKBENCH",
      accentHex: "#e2ad56",
    })
  );
  facilitySignPlate.position.set(0.0, 1.56, -2.716);
  roomGroup.add(facilitySignPlate);

  // Left, Right & Opposite South Wall Enclosures + Complete Ceiling + Wainscoting
  const sideWallGeo = trackGeo(new THREE.PlaneGeometry(11.4, 5.4));
  const leftWall = new THREE.Mesh(sideWallGeo, matDarkroomWall);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-6.4, 0.45, 2.75);
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, matDarkroomWall);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(6.4, 0.45, 2.75);
  roomGroup.add(rightWall);

  const southWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.2, 5.4)), matDarkroomWall);
  southWall.rotation.y = Math.PI;
  southWall.position.set(0, 0.45, 8.32);
  southWall.receiveShadow = true;
  roomGroup.add(southWall);

  // Perimeter wainscoting & lower dado rails along left, right, and opposite walls
  const wainscotMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.88, metalness: 0.14 })
  );
  const sideWainscotGeo = trackGeo(new THREE.BoxGeometry(0.04, 2.15, 11.2));
  for (const wx of [-6.38, 6.38]) {
    const ws = new THREE.Mesh(sideWainscotGeo, wainscotMat);
    ws.position.set(wx, -1.12, 2.75);
    roomGroup.add(ws);
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.07, 11.2)), matGraphite);
    rail.position.set(wx, -0.02, 2.75);
    roomGroup.add(rail);
  }
  const southWainscot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.8, 2.15, 0.04)), wainscotMat);
  southWainscot.position.set(0, -1.12, 8.30);
  roomGroup.add(southWainscot);
  const southDado = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.8, 0.07, 0.08)), matGraphite);
  southDado.position.set(0, -0.02, 8.28);
  roomGroup.add(southDado);

  const ceilingPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.2, 11.6)), matDarkroomWall);
  ceilingPlane.rotation.x = Math.PI / 2;
  ceilingPlane.position.set(0, 3.15, 2.75);
  roomGroup.add(ceilingPlane);

  // Rear lounge ceiling light panel (subtle architectural diffuser)
  const loungeFixBody = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(2.6, 0.08, 0.56, 2, 0.01)),
    matBlackAnodized
  );
  loungeFixBody.position.set(0, 3.09, 4.6);
  roomGroup.add(loungeFixBody);
  const loungeDiffuser = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.35, 0.42)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce7f5,
        emissive: 0xa8c2e0,
        emissiveIntensity: 0.48,
        roughness: 0.35,
      })
    )
  );
  loungeDiffuser.rotation.x = Math.PI / 2;
  loungeDiffuser.position.set(0, 3.045, 4.6);
  roomGroup.add(loungeDiffuser);

  // ── 0A. OPPOSITE WALL: 1927 FIFTH SOLVAY CONFERENCE PHOTOGRAPH ──────
  const paintingGroup = new THREE.Group();
  paintingGroup.position.set(0.0, 1.18, 8.23);
  paintingGroup.rotation.y = Math.PI;
  roomGroup.add(paintingGroup);

  const paintingMatteBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.22, 1.94, 0.03)),
    trackMat(new THREE.MeshLambertMaterial({ color: 0xdedad0 }))
  );
  paintingGroup.add(paintingMatteBoard);

  // Outer dark walnut molded frame bars
  const frameDepth = 0.095;
  const hMoldingGeo = trackGeo(new RoundedBoxGeometry(3.42, 0.11, frameDepth, 2, 0.012));
  const vMoldingGeo = trackGeo(new RoundedBoxGeometry(0.11, 2.12, frameDepth, 2, 0.012));
  for (const fy of [1.005, -1.005]) {
    const bar = new THREE.Mesh(hMoldingGeo, matWalnut);
    bar.position.set(0, fy, 0.02);
    bar.castShadow = true;
    paintingGroup.add(bar);
  }
  for (const fx of [-1.655, 1.655]) {
    const bar = new THREE.Mesh(vMoldingGeo, matWalnut);
    bar.position.set(fx, 0, 0.02);
    bar.castShadow = true;
    paintingGroup.add(bar);
  }

  // Inner brass picture-frame fillet trim
  const hBrassGeo = trackGeo(new THREE.BoxGeometry(2.94, 0.022, 0.025));
  const vBrassGeo = trackGeo(new THREE.BoxGeometry(0.022, 1.64, 0.025));
  for (const fy of [0.81, -0.81]) {
    const b = new THREE.Mesh(hBrassGeo, matBrass);
    b.position.set(0, fy, 0.022);
    paintingGroup.add(b);
  }
  for (const fx of [-1.45, 1.45]) {
    const b = new THREE.Mesh(vBrassGeo, matBrass);
    b.position.set(fx, 0, 0.022);
    paintingGroup.add(b);
  }

  // Colorized 1927 Fifth Solvay Conference print (1016:564 exact ratio -> 2.88 x 1.60, matte Lambert)
  const solvayPhotoMat = texLib.createSolvayPhotoMaterial(() => {
    dirty = true;
    renderFrameNow();
  });
  const solvayPrint = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.88, 1.60)),
    solvayPhotoMat
  );
  solvayPrint.position.set(0, 0, 0.019);
  paintingGroup.add(solvayPrint);

  // Overhead brass gallery picture light & warm glow hood
  const picArm = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 10)),
    matBrass
  );
  picArm.rotation.x = Math.PI / 2;
  picArm.position.set(0, 1.15, 0.14);
  paintingGroup.add(picArm);

  const picLampShade = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.10, 0.055, 0.09, 2, 0.01)),
    matBrass
  );
  picLampShade.position.set(0, 1.14, 0.28);
  paintingGroup.add(picLampShade);

  // Engraved brass caption plaque below frame
  const paintingPlaque = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.72, 0.20)),
    texLib.createNameplateMaterial({
      canvasWidth: 768,
      canvasHeight: 112,
      code: "HISTORICAL PHYSICS ARCHIVE // 1927",
      title: "FIFTH SOLVAY CONFERENCE · BRUSSELS, 1927",
      accentHex: "#e2ad56",
    })
  );
  paintingPlaque.position.set(0, -1.24, 0.015);
  paintingGroup.add(paintingPlaque);

  // ── 0C. LEFT WALL: ENTRANCE DOOR (FE-1BSC2L) & ANALOGUE LAB CLOCK ────
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-6.34, -2.20, 4.85);
  doorGroup.rotation.y = Math.PI / 2;
  roomGroup.add(doorGroup);

  const doorFrameTop = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(2.04, 0.12, 0.14, 2, 0.01)),
    matGraphite
  );
  doorFrameTop.position.set(0, 3.88, 0.02);
  doorGroup.add(doorFrameTop);

  const doorJambGeo = trackGeo(new RoundedBoxGeometry(0.11, 3.92, 0.14, 2, 0.01));
  for (const dx of [-0.96, 0.96]) {
    const jamb = new THREE.Mesh(doorJambGeo, matGraphite);
    jamb.position.set(dx, 1.96, 0.02);
    doorGroup.add(jamb);
  }

  const doorLeaf = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.80, 3.80, 0.07, 2, 0.008)),
    matWalnut
  );
  doorLeaf.position.set(0, 1.90, 0.01);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  doorGroup.add(doorLeaf);

  // Vertical frosted-glass vision window & dark steel bezel
  const visionBezel = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.42, 1.44, 0.09, 2, 0.006)),
    matBlackAnodized
  );
  visionBezel.position.set(0.42, 2.52, 0.01);
  doorGroup.add(visionBezel);

  const frostedGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7b93ab,
      roughness: 0.58,
      metalness: 0.04,
      transparent: true,
      opacity: 0.62,
      emissive: 0x203040,
      emissiveIntensity: 0.25,
    })
  );
  const visionGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 1.32, 0.095)),
    frostedGlassMat
  );
  visionGlass.position.set(0.42, 2.52, 0.01);
  doorGroup.add(visionGlass);

  // Steel kick-plate, lever handle, hinges, and door plaque
  const kickPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.70, 0.34, 0.08)), matSteel);
  kickPlate.position.set(0, 0.20, 0.01);
  doorGroup.add(kickPlate);

  const handlePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.32, 0.085)), matSteel);
  handlePlate.position.set(0.72, 1.72, 0.01);
  doorGroup.add(handlePlate);

  const handleLever = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.24, 0.04, 0.045, 2, 0.008)),
    matAlum
  );
  handleLever.position.set(0.62, 1.76, 0.075);
  doorGroup.add(handleLever);

  const hingeDoorGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10));
  for (const hy of [0.65, 1.95, 3.25]) {
    const h = new THREE.Mesh(hingeDoorGeo, matBrass);
    h.position.set(-0.89, hy, 0.055);
    doorGroup.add(h);
  }

  const doorPlaque = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.78, 0.20)),
    texLib.createNameplateMaterial({
      canvasWidth: 640,
      canvasHeight: 160,
      code: "PHYSICS LAB // FE-1BSC2L",
      title: "OPTICAL RESEARCH BAY",
      accentHex: "#7db2e8",
    })
  );
  doorPlaque.position.set(-0.22, 2.68, 0.048);
  doorGroup.add(doorPlaque);

  // Wall-mounted analogue lab clock on left wall
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-6.34, 2.15, 2.35);
  clockGroup.rotation.y = Math.PI / 2;
  roomGroup.add(clockGroup);

  const clockRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.36, 0.37, 0.07, 32)),
    matBlackAnodized
  );
  clockRim.rotation.x = Math.PI / 2;
  clockGroup.add(clockRim);

  const clockFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.325, 32)),
    texLib.createLabClockFaceMaterial()
  );
  clockFace.position.z = 0.038;
  clockGroup.add(clockFace);

  // ── 0D. RIGHT WALL: PHYSICS CHALKBOARD & 3x2 STUDENT BAG SHELF ─────
  const chalkGroup = new THREE.Group();
  chalkGroup.position.set(6.34, 1.05, 1.65);
  chalkGroup.rotation.y = -Math.PI / 2;
  roomGroup.add(chalkGroup);

  const chalkBackFrame = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(3.46, 1.78, 0.06, 2, 0.01)),
    matWalnut
  );
  chalkGroup.add(chalkBackFrame);

  const chalkSurface = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.26, 1.58)),
    texLib.createChalkboardMaterial()
  );
  chalkSurface.position.z = 0.032;
  chalkGroup.add(chalkSurface);

  const chalkLedge = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(3.42, 0.055, 0.14, 2, 0.008)),
    matWalnut
  );
  chalkLedge.position.set(0, -0.89, 0.08);
  chalkGroup.add(chalkLedge);

  const chalkStickGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8));
  const chalkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xe6eae5 }));
  for (const cx of [-0.42, -0.26]) {
    const stick = new THREE.Mesh(chalkStickGeo, chalkMat);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = cx * 0.6;
    stick.position.set(cx, -0.85, 0.10);
    chalkGroup.add(stick);
  }
  const boardEraser = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.22, 0.045, 0.09, 2, 0.006)),
    matGraphite
  );
  boardEraser.position.set(0.32, -0.84, 0.10);
  chalkGroup.add(boardEraser);

  // Student Bag Shelf: 3 columns x 2 rows = 6 cubbies against rear-right wall
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(5.76, -2.20, 5.65);
  shelfGroup.rotation.y = -Math.PI / 2;
  roomGroup.add(shelfGroup);

  const shelfW = 3.06;
  const shelfH = 2.16;
  const shelfD = 1.06;
  const shelfFrameMat = matWalnut;

  // Shelf planks: floor, middle tier, top tier
  const plankGeo = trackGeo(new RoundedBoxGeometry(shelfW, 0.075, shelfD, 2, 0.008));
  for (const py of [0.06, 1.08, shelfH]) {
    const p = new THREE.Mesh(plankGeo, shelfFrameMat);
    p.position.set(0, py, 0);
    p.castShadow = true;
    p.receiveShadow = true;
    shelfGroup.add(p);
  }
  // Vertical cubby dividers (outer ends + 2 interior dividers for 3 cols)
  const dividerGeo = trackGeo(new RoundedBoxGeometry(0.065, shelfH, shelfD - 0.02, 2, 0.008));
  for (const sx of [-1.49, -0.50, 0.50, 1.49]) {
    const div = new THREE.Mesh(dividerGeo, matGraphite);
    div.position.set(sx, shelfH / 2 + 0.02, 0);
    div.castShadow = true;
    div.receiveShadow = true;
    shelfGroup.add(div);
  }
  // Back panel
  const shelfBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(shelfW - 0.04, shelfH, 0.04)),
    matBlackAnodized
  );
  shelfBack.position.set(0, shelfH / 2 + 0.02, -shelfD / 2 + 0.025);
  shelfGroup.add(shelfBack);

  // Build 6 distinct student bags inside the 6 cubbies
  const bagConfigs = [
    // Bottom row (rowY = 0.10): cols -1.00, 0.0, +1.00
    { colX: -1.00, rowY: 0.10, color: 0x203556, accent: 0x45608a, style: "backpack", w: 0.52, h: 0.66, d: 0.34, rot: 0.08, prop: "notebook_blue" },
    { colX: 0.00, rowY: 0.10, color: 0x2c323b, accent: 0x677282, style: "backpack", w: 0.54, h: 0.64, d: 0.36, rot: -0.06, prop: "bottle_steel" },
    { colX: 1.00, rowY: 0.10, color: 0x3b4a33, accent: 0x768569, style: "satchel", w: 0.56, h: 0.56, d: 0.32, rot: 0.05, prop: null },
    // Top row (rowY = 1.12)
    { colX: -1.00, rowY: 1.12, color: 0x5c222a, accent: 0x8f454e, style: "backpack", w: 0.50, h: 0.68, d: 0.34, rot: -0.07, prop: null },
    { colX: 0.00, rowY: 1.12, color: 0x47505c, accent: 0x8893a1, style: "shoulder", w: 0.58, h: 0.46, d: 0.28, rot: 0.10, prop: "notebook_amber" },
    { colX: 1.00, rowY: 1.12, color: 0x8f7351, accent: 0x453524, style: "canvas", w: 0.50, h: 0.64, d: 0.32, rot: -0.09, prop: "bottle_cyan" },
  ];

  const strapGeo = trackGeo(new RoundedBoxGeometry(0.06, 0.46, 0.045, 2, 0.01));
  const grabHandleGeo = trackGeo(new THREE.TorusGeometry(0.065, 0.016, 6, 12, Math.PI));
  bagConfigs.forEach((cfg) => {
    const bag = new THREE.Group();
    bag.position.set(cfg.colX - 0.05, cfg.rowY, 0.04);
    bag.rotation.y = cfg.rot;
    shelfGroup.add(bag);

    const fabricMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.88, metalness: 0.04 })
    );
    const pocketMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.82, metalness: 0.08 })
    );

    const packBody = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(cfg.w, cfg.h, cfg.d, 3, 0.06)),
      fabricMat
    );
    packBody.position.y = cfg.h / 2;
    packBody.castShadow = true;
    bag.add(packBody);

    // Front pocket or flap detail depending on bag type
    const frontPocket = new THREE.Mesh(
      trackGeo(
        cfg.style === "shoulder" || cfg.style === "canvas"
          ? new RoundedBoxGeometry(cfg.w * 0.96, cfg.h * 0.46, cfg.d * 0.92, 2, 0.03)
          : new RoundedBoxGeometry(cfg.w * 0.74, cfg.h * 0.48, 0.12, 2, 0.025)
      ),
      pocketMat
    );
    frontPocket.position.set(
      0,
      cfg.style === "shoulder" || cfg.style === "canvas" ? cfg.h * 0.66 : cfg.h * 0.32,
      cfg.style === "shoulder" || cfg.style === "canvas" ? 0.04 : cfg.d * 0.48
    );
    bag.add(frontPocket);

    if (cfg.style === "canvas") {
      // Twin dark leather buckle straps
      for (const sx of [-0.13, 0.13]) {
        const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, cfg.h * 0.56, 0.02)), pocketMat);
        strap.position.set(sx, cfg.h * 0.46, cfg.d * 0.50);
        bag.add(strap);
      }
    } else {
      // Metallic zipper pull detail
      const zip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cfg.w * 0.58, 0.015, 0.015)), matSteel);
      zip.position.set(0, cfg.h * 0.50, cfg.d * 0.54);
      bag.add(zip);
    }

    // Twin padded back shoulder straps & top grab loop
    for (const sx of [-0.14, 0.14]) {
      const shStrap = new THREE.Mesh(strapGeo, fabricMat);
      shStrap.position.set(sx, cfg.h * 0.52, -cfg.d * 0.48);
      bag.add(shStrap);
    }
    const loop = new THREE.Mesh(grabHandleGeo, pocketMat);
    loop.position.set(0, cfg.h, 0);
    bag.add(loop);

    // Optional student items (notebook or bottle beside the bag inside the cubby)
    if (cfg.prop === "notebook_blue" || cfg.prop === "notebook_amber") {
      const coverMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: cfg.prop === "notebook_blue" ? 0x2b5082 : 0xb58636,
          roughness: 0.75,
        })
      );
      const book = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.14, 0.34, 0.28, 2, 0.008)), coverMat);
      book.position.set(0.32, 0.17, 0.02);
      book.rotation.z = 0.08;
      bag.add(book);
    } else if (cfg.prop === "bottle_steel" || cfg.prop === "bottle_cyan") {
      const bMat =
        cfg.prop === "bottle_steel"
          ? matSteel
          : trackMat(
              new THREE.MeshPhysicalMaterial({
                color: 0x3b8ea8,
                transparent: true,
                opacity: 0.78,
                roughness: 0.16,
              })
            );
      const bCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 12)), bMat);
      bCyl.position.set(0.34, 0.19, 0.04);
      bag.add(bCyl);
      const bCap = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12)),
        matBlackAnodized
      );
      bCap.position.set(0.34, 0.40, 0.04);
      bag.add(bCap);
    }
  });

  // ── 0E. THREE LABORATORY STOOLS (clear of bench & aisle) ─────────────
  const stoolGroups = [];
  const stoolSeatGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.30, 0.08, 20));
  const stoolRingGeo = trackGeo(new THREE.TorusGeometry(0.27, 0.018, 8, 20));
  const stoolLegGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 1.24, 10));
  for (const [sx, sz] of [
    [-2.55, 2.75],
    [2.45, 2.85],
    [4.75, 3.25],
  ]) {
    const stool = new THREE.Group();
    stool.position.set(sx, -2.20, sz);
    roomGroup.add(stool);
    stoolGroups.push(stool);

    const seat = new THREE.Mesh(stoolSeatGeo, matWalnut);
    seat.position.y = 1.24;
    seat.castShadow = true;
    seat.receiveShadow = true;
    stool.add(seat);

    const footRing = new THREE.Mesh(stoolRingGeo, matSteel);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.y = 0.42;
    stool.add(footRing);

    for (let li = 0; li < 4; li++) {
      const ang = (li / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(stoolLegGeo, matBlackAnodized);
      leg.position.set(Math.cos(ang) * 0.23, 0.61, Math.sin(ang) * 0.23);
      leg.rotation.z = Math.cos(ang) * 0.11;
      leg.rotation.x = -Math.sin(ang) * 0.11;
      stool.add(leg);
    }
  }

  // Suspended Overhead Tungsten Lamp Structure & Industrial Rails
  const overheadGroup = new THREE.Group();
  overheadGroup.position.set(0, 1.96, -0.52);
  roomGroup.add(overheadGroup);

  const ceilingRail = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(4.2, 0.06, 0.08, 2, 0.01)),
    matSteel
  );
  ceilingRail.position.set(0, 0.24, 0);
  overheadGroup.add(ceilingRail);

  const hangerGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 12));
  for (const hx of [-1.45, 1.45]) {
    const rod = new THREE.Mesh(hangerGeo, matSteel);
    rod.position.set(hx, 0.45, 0);
    overheadGroup.add(rod);
  }

  const luminaireBody = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(3.45, 0.12, 0.44, 3, 0.018)),
    matBlackAnodized
  );
  luminaireBody.castShadow = true;
  overheadGroup.add(luminaireBody);

  const louverDiffuserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c38d,
      emissive: 0xd9a152,
      emissiveIntensity: 0.42,
      roughness: 0.34,
    })
  );
  const louverGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.02, 0.26));
  for (const lx of [-1.05, 0.0, 1.05]) {
    const diffuser = new THREE.Mesh(louverGeo, louverDiffuserMat);
    diffuser.position.set(lx, -0.062, 0);
    overheadGroup.add(diffuser);
  }

  // Rear Desk Cable Tray
  const cableTray = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(6.8, 0.05, 0.26, 2, 0.008)),
    matGraphite
  );
  cableTray.position.set(0, -0.315, -2.02);
  cableTray.receiveShadow = true;
  roomGroup.add(cableTray);

  // Rear-Left Equipment: Regulated Analog DC Lamp PSU
  const psuGroup = new THREE.Group();
  psuGroup.position.set(-3.16, -0.09, -1.52);
  psuGroup.rotation.y = 0.24;
  roomGroup.add(psuGroup);

  const psuChassis = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.96, 0.50, 0.72, 3, 0.025)),
    matGraphite
  );
  psuChassis.castShadow = true;
  psuChassis.receiveShadow = true;
  psuGroup.add(psuChassis);

  const psuFace = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.90, 0.44, 0.03, 2, 0.008)),
    matBlackAnodized
  );
  psuFace.position.set(0, 0, 0.355);
  psuGroup.add(psuFace);

  const psuPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.76, 0.18)),
    texLib.createNameplateMaterial({
      code: "LAMP PSU // PS-24V",
      title: "REGULATED SUPPLY",
      subtitle: "TUNGSTEN BALLAST",
      accentHex: "#e6ab4e",
    })
  );
  psuPlate.position.set(-0.04, 0.10, 0.372);
  psuGroup.add(psuPlate);

  const dialGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 20));
  for (const dx of [-0.22, 0.06]) {
    const dial = new THREE.Mesh(dialGeo, matAlum);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, -0.09, 0.372);
    psuGroup.add(dial);
  }
  const psuKnob = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.045, 16)),
    matKnurl
  );
  psuKnob.rotation.x = Math.PI / 2;
  psuKnob.position.set(0.30, -0.09, 0.382);
  psuGroup.add(psuKnob);

  const psuLed = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.018, 10, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffc864, emissive: 0xffa638, emissiveIntensity: 1.5 }))
  );
  psuLed.position.set(0.36, 0.13, 0.374);
  psuGroup.add(psuLed);

  const psuCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.72, -0.22, -1.78),
    new THREE.Vector3(-2.45, -0.30, -1.96),
    new THREE.Vector3(-2.05, -0.28, -1.35),
    new THREE.Vector3(SOURCE_X - 0.32, BEAM_Y - 0.12, BEAM_Z - 0.10),
  ]);
  const psuCable = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(psuCableCurve, 26, 0.02, 8, false)),
    matPolymer
  );
  roomGroup.add(psuCable);

  // Rear-Right Equipment: Wafer Transit Case
  const caseGroup = new THREE.Group();
  caseGroup.position.set(3.22, -0.22, -1.48);
  caseGroup.rotation.y = -0.28;
  roomGroup.add(caseGroup);

  const caseBox = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.08, 0.24, 0.78, 3, 0.025)),
    matPolymer
  );
  caseBox.castShadow = true;
  caseBox.receiveShadow = true;
  caseGroup.add(caseBox);

  const caseLid = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.09, 0.06, 0.79, 2, 0.014)),
    matBlackAnodized
  );
  caseLid.position.y = 0.11;
  caseGroup.add(caseLid);

  for (const cx of [-0.32, 0.32]) {
    const clasp = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.11, 0.10, 0.04, 2, 0.008)),
      matSteel
    );
    clasp.position.set(cx, 0.05, 0.395);
    caseGroup.add(clasp);
  }

  const casePlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.56, 0.12)),
    texLib.createNameplateMaterial({ code: "CALIBRATION WAFER SET // M5", accentHex: "#7db2e8" })
  );
  casePlate.rotation.x = -Math.PI / 2;
  casePlate.position.set(0, 0.143, 0.06);
  caseGroup.add(casePlate);

  // Low laboratory cabinet against back right wall
  const rearCabinet = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(1.45, 0.72, 0.62, 3, 0.02)),
    matBlackAnodized
  );
  rearCabinet.position.set(3.45, 0.02, -2.36);
  rearCabinet.receiveShadow = true;
  roomGroup.add(rearCabinet);

  // ── 0B. LABORATORY PROPS: EVALUATION CLIPBOARD, GEOMETRY BOX & MICRO-DETAILS ──
  const DESK_TOP_Y = -0.34;
  const propsGroup = new THREE.Group();
  roomGroup.add(propsGroup);

  const registerPropLaterQueue = [];
  function queueInteractive(obj, meta) {
    registerPropLaterQueue.push([obj, meta]);
  }

  queueInteractive(paintingGroup, {
    type: "painting",
    preset: "painting",
    label: "FIFTH SOLVAY CONFERENCE · BRUSSELS, 1927 — Click for Painting View",
  });

  // 1) Physical 3D XIE Project Evaluation Sheet & Clipboard (Foreground-Right Desk)
  const clipboardGroup = new THREE.Group();
  clipboardGroup.position.set(3.26, DESK_TOP_Y, 0.68);
  clipboardGroup.rotation.y = -0.22;
  propsGroup.add(clipboardGroup);

  const clipBoardSlab = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.49, 0.020, 0.68, 3, 0.008)),
    matBlackAnodized
  );
  clipBoardSlab.position.y = 0.010;
  clipBoardSlab.castShadow = true;
  clipBoardSlab.receiveShadow = true;
  clipboardGroup.add(clipBoardSlab);

  // Brushed steel spring top clip assembly mounted clear of header logo
  const clipBasePlate = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.22, 0.014, 0.048, 2, 0.005)),
    matSteel
  );
  clipBasePlate.position.set(0, 0.025, -0.308);
  clipBasePlate.castShadow = true;
  clipboardGroup.add(clipBasePlate);

  const clipJaw = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.16, 0.009, 0.042, 2, 0.004)),
    matAlum
  );
  clipJaw.position.set(0, 0.032, -0.286);
  clipJaw.rotation.x = 0.14;
  clipboardGroup.add(clipJaw);

  const clipSpringPin = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.18, 12)),
    matSteel
  );
  clipSpringPin.rotation.z = Math.PI / 2;
  clipSpringPin.position.set(0, 0.036, -0.304);
  clipboardGroup.add(clipSpringPin);

  const rivetGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10));
  for (const rx of [-0.084, 0.084]) {
    const rivet = new THREE.Mesh(rivetGeo, matBrass);
    rivet.position.set(rx, 0.029, -0.308);
    clipboardGroup.add(rivet);
  }

  // Gentle-curl low-poly A4 sheet (PlaneGeometry(0.42, 0.594, 14, 18) = 504 tris, planar UVs preserved)
  const sheetGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.594, 14, 18));
  const posAttr = sheetGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const nx = Math.max(0, Math.min(1, (vx + 0.06) / 0.27));
    const ny = Math.max(0, Math.min(1, (-vy + 0.04) / 0.337));
    const cornerLift = 0.011 * Math.pow(nx, 2.2) * Math.pow(ny, 2.0);
    const gentleRipple = 0.0014 * Math.sin((vx / 0.21) * Math.PI) * (1.0 - (vy + 0.297) / 0.594);
    posAttr.setZ(i, cornerLift + gentleRipple);
  }
  sheetGeo.computeVertexNormals();

  const sheetBackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.9, metalness: 0.0 })
  );
  const sheetBacking = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.42, 0.594)),
    sheetBackMat
  );
  sheetBacking.rotation.x = -Math.PI / 2;
  sheetBacking.position.set(0, 0.021, 0.016);
  clipboardGroup.add(sheetBacking);

  const evalSheetMat = texLib.createEvaluationSheetMaterial(() => {
    dirty = true;
    renderFrameNow();
  });
  const sheetMesh = new THREE.Mesh(sheetGeo, evalSheetMat);
  sheetMesh.rotation.x = -Math.PI / 2;
  sheetMesh.position.set(0, 0.0235, 0.016);
  sheetMesh.receiveShadow = true;
  clipboardGroup.add(sheetMesh);
  clipboardGroup.updateMatrixWorld(true);

  queueInteractive(clipboardGroup, {
    type: "sheet",
    preset: "sheet",
    label: "XIE Project Evaluation Sheet (10/10) — Click to inspect closely",
  });

  // 2) Student Geometry Box & Engineering Drafting Tools (Foreground-Left Desk)
  const geometryBoxGroup = new THREE.Group();
  geometryBoxGroup.position.set(-3.30, DESK_TOP_Y, 0.70);
  geometryBoxGroup.rotation.y = 0.30;
  propsGroup.add(geometryBoxGroup);

  const navyTinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2c42,
      metalness: 0.78,
      roughness: 0.34,
    })
  );

  // Bottom tin & tray compartment
  const tinBase = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.84, 0.018, 0.44, 2, 0.006)),
    navyTinMat
  );
  tinBase.position.y = 0.009;
  tinBase.castShadow = true;
  tinBase.receiveShadow = true;
  geometryBoxGroup.add(tinBase);

  const tinWallFbGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.048, 0.014));
  for (const wz of [-0.213, 0.213]) {
    const w = new THREE.Mesh(tinWallFbGeo, navyTinMat);
    w.position.set(0, 0.033, wz);
    w.castShadow = true;
    geometryBoxGroup.add(w);
  }
  const tinWallLrGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.048, 0.42));
  for (const wx of [-0.413, 0.413]) {
    const w = new THREE.Mesh(tinWallLrGeo, navyTinMat);
    w.position.set(wx, 0.033, 0);
    w.castShadow = true;
    geometryBoxGroup.add(w);
  }

  const trayInsert = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.80, 0.022, 0.39)),
    matPolymer
  );
  trayInsert.position.set(0, 0.020, 0);
  trayInsert.receiveShadow = true;
  geometryBoxGroup.add(trayInsert);

  const dividerBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.014, 0.026, 0.37)),
    matGraphite
  );
  dividerBar.position.set(0.08, 0.033, 0);
  geometryBoxGroup.add(dividerBar);

  // Brass hinges along back edge
  const boxHingeGeo = trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.055, 10));
  for (const hx of [-0.24, 0.24]) {
    const hinge = new THREE.Mesh(boxHingeGeo, matBrass);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(hx, 0.056, -0.220);
    geometryBoxGroup.add(hinge);
  }

  // Hinged embossed tin lid (slightly open by default, interactive open/close on click)
  const boxLidPivot = new THREE.Group();
  boxLidPivot.position.set(0, 0.056, -0.218);
  geometryBoxGroup.add(boxLidPivot);

  const boxLidMesh = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.85, 0.018, 0.45, 2, 0.006)),
    navyTinMat
  );
  boxLidMesh.position.set(0, 0.009, 0.222);
  boxLidMesh.castShadow = true;
  boxLidPivot.add(boxLidMesh);

  const lidEmbossTop = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.81, 0.41)),
    texLib.createGeometryBoxLidMaterial()
  );
  lidEmbossTop.rotation.x = -Math.PI / 2;
  lidEmbossTop.position.set(0, 0.019, 0.222);
  boxLidPivot.add(lidEmbossTop);

  let boxLidOpen = true;
  let boxLidAngle = -0.68;
  boxLidPivot.rotation.x = boxLidAngle;

  // Tool 2a: 15 cm Steel Metric Ruler (engraved tick texture, angled neatly beside tin)
  const steelRuler = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.72, 0.008, 0.092)),
    texLib.createSteelRulerMaterial()
  );
  steelRuler.position.set(0.04, 0.010, 0.31);
  steelRuler.rotation.y = -0.14;
  steelRuler.castShadow = true;
  geometryBoxGroup.add(steelRuler);

  // Tool 2b: Translucent 45-degree Acrylic Set Square (extruded hollow right triangle)
  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0);
  triShape.lineTo(0.32, 0);
  triShape.lineTo(0, 0.32);
  triShape.closePath();
  const triHole = new THREE.Path();
  triHole.moveTo(0.062, 0.062);
  triHole.lineTo(0.195, 0.062);
  triHole.lineTo(0.062, 0.195);
  triHole.closePath();
  triShape.holes.push(triHole);

  const setSquareGeo = trackGeo(
    new THREE.ExtrudeGeometry(triShape, { depth: 0.010, bevelEnabled: false })
  );
  const acrylicMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xaad8e6,
      transparent: true,
      opacity: 0.50,
      roughness: 0.12,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );
  const setSquareMesh = new THREE.Mesh(setSquareGeo, acrylicMat);
  setSquareMesh.rotation.x = -Math.PI / 2;
  setSquareMesh.rotation.z = 0.26;
  setSquareMesh.position.set(-0.34, 0.036, 0.14);
  geometryBoxGroup.add(setSquareMesh);

  // Tool 2c: Metallic Engineering Compass / Divider resting inside right tray
  const compassGroup = new THREE.Group();
  compassGroup.position.set(0.24, 0.042, 0.01);
  compassGroup.rotation.set(Math.PI / 2, 0, -0.35);
  geometryBoxGroup.add(compassGroup);

  const compassKnob = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.046, 12)),
    matSteel
  );
  compassKnob.position.set(0, 0.15, 0);
  compassGroup.add(compassKnob);

  const compassHingeDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 14)),
    matAlum
  );
  compassHingeDisc.rotation.x = Math.PI / 2;
  compassHingeDisc.position.set(0, 0.12, 0);
  compassGroup.add(compassHingeDisc);

  const compassArmGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.004, 0.28, 10));
  const armLeft = new THREE.Mesh(compassArmGeo, matSteel);
  armLeft.position.set(-0.045, -0.01, 0);
  armLeft.rotation.z = -0.24;
  compassGroup.add(armLeft);

  const armRight = new THREE.Mesh(compassArmGeo, matSteel);
  armRight.position.set(0.045, -0.01, 0);
  armRight.rotation.z = 0.24;
  compassGroup.add(armRight);

  const leadTip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.010, 0.003, 0.055, 8)),
    matGraphite
  );
  leadTip.position.set(0.082, -0.14, 0);
  compassGroup.add(leadTip);

  // Tool 2d: Hexagonal Wooden Pencil with ferrule, eraser, and graphite point
  const pencilGroup = new THREE.Group();
  pencilGroup.position.set(-0.18, 0.044, 0.08);
  pencilGroup.rotation.y = 0.08;
  geometryBoxGroup.add(pencilGroup);

  const pencilPaintMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4962a, roughness: 0.42, metalness: 0.06 })
  );
  const cedarWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd6b084, roughness: 0.68, metalness: 0.0 })
  );
  const eraserMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc26d72, roughness: 0.72, metalness: 0.0 })
  );

  const pencilShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 6)),
    pencilPaintMat
  );
  pencilShaft.rotation.z = -Math.PI / 2;
  pencilGroup.add(pencilShaft);

  const pencilFerrule = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0135, 0.0135, 0.036, 10)),
    matAlum
  );
  pencilFerrule.rotation.z = -Math.PI / 2;
  pencilFerrule.position.set(-0.238, 0, 0);
  pencilGroup.add(pencilFerrule);

  const pencilEraser = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0125, 0.0125, 0.028, 10)),
    eraserMat
  );
  pencilEraser.rotation.z = -Math.PI / 2;
  pencilEraser.position.set(-0.270, 0, 0);
  pencilGroup.add(pencilEraser);

  const pencilCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.013, 0.052, 6)),
    cedarWoodMat
  );
  pencilCone.rotation.z = -Math.PI / 2;
  pencilCone.position.set(0.246, 0, 0);
  pencilGroup.add(pencilCone);

  const pencilLead = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.005, 0.018, 6)),
    matGraphite
  );
  pencilLead.rotation.z = -Math.PI / 2;
  pencilLead.position.set(0.274, 0, 0);
  pencilGroup.add(pencilLead);

  queueInteractive(geometryBoxGroup, {
    type: "prop",
    propId: "geometry_box",
    label: "FE Student Geometry Box (Rule, Set Square, Compass, Pencil) — Click to toggle lid",
  });

  // 3) Student Reference Formula Card resting near Geometry Box
  const formulaCard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.004, 0.24)),
    texLib.createFormulaCardMaterial()
  );
  formulaCard.position.set(-2.58, DESK_TOP_Y + 0.0025, 1.32);
  formulaCard.rotation.y = 0.20;
  formulaCard.receiveShadow = true;
  propsGroup.add(formulaCard);

  // 4) M6 Allen-Key Rack resting cleanly left of the optical breadboard
  const allenGroup = new THREE.Group();
  allenGroup.position.set(-2.72, DESK_TOP_Y, -0.18);
  allenGroup.rotation.y = 0.14;
  propsGroup.add(allenGroup);

  const allenBase = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.30, 0.06, 0.11, 2, 0.008)),
    matBlackAnodized
  );
  allenBase.position.y = 0.03;
  allenBase.castShadow = true;
  allenGroup.add(allenBase);

  for (let ki = 0; ki < 5; ki++) {
    const kx = -0.10 + ki * 0.05;
    const hLen = 0.11 + ki * 0.024;
    const rad = 0.0045 + ki * 0.0011;
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rad, rad, hLen, 6)),
      matSteel
    );
    shaft.position.set(kx, 0.05 + hLen / 2, 0);
    allenGroup.add(shaft);
    const arm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rad, rad, 0.045 + ki * 0.008, 6)),
      matSteel
    );
    arm.rotation.x = Math.PI / 2;
    arm.position.set(kx, 0.05 + hLen, 0.02 + ki * 0.004);
    allenGroup.add(arm);
  }

  // 5) Optical Safety Glasses resting next to LAMP PSU // PS-24V
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(-2.74, DESK_TOP_Y + 0.035, -0.92);
  glassesGroup.rotation.y = -0.45;
  propsGroup.add(glassesGroup);

  const lensTintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x90b4c8,
      transparent: true,
      opacity: 0.44,
      roughness: 0.08,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );
  const frameBridge = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.32, 0.014, 0.024, 2, 0.004)),
    matPolymer
  );
  frameBridge.position.set(0, 0.022, 0.09);
  glassesGroup.add(frameBridge);

  const eyeLensGeo = trackGeo(new RoundedBoxGeometry(0.135, 0.070, 0.008, 2, 0.003));
  for (const ex of [-0.082, 0.082]) {
    const l = new THREE.Mesh(eyeLensGeo, lensTintMat);
    l.position.set(ex, 0.00, 0.092);
    l.rotation.y = ex < 0 ? 0.14 : -0.14;
    glassesGroup.add(l);
  }
  const templeGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.016, 0.24));
  for (const tx of [-0.155, 0.155]) {
    const tArm = new THREE.Mesh(templeGeo, matPolymer);
    tArm.position.set(tx, 0.014, -0.028);
    glassesGroup.add(tArm);
  }

  // 6) Wall Electrical Conduit, Safety Plaque, Cable Grommets & Rear Reagent Shelf
  const wallConduit = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 2.85, 10)),
    matSteel
  );
  wallConduit.position.set(-3.76, 0.72, -2.72);
  propsGroup.add(wallConduit);

  const junctionBox = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.24, 0.30, 0.10, 2, 0.012)),
    matGraphite
  );
  junctionBox.position.set(-3.76, 0.18, -2.72);
  propsGroup.add(junctionBox);

  const safetySignPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.76, 0.22)),
    texLib.createNameplateMaterial({
      canvasWidth: 640,
      canvasHeight: 176,
      code: "CAUTION // OPTICAL PATH ENCLOSURE",
      title: "KEEP BEAM CORRIDOR CLEAR",
      subtitle: "CLASS 1 BROADBAND SOURCE",
      accentHex: "#e8a848",
    })
  );
  safetySignPlate.position.set(-2.98, 1.18, -2.74);
  propsGroup.add(safetySignPlate);

  // Desk grommets for cables entering tray
  const grommetGeo = trackGeo(new THREE.TorusGeometry(0.045, 0.010, 8, 16));
  for (const gx of [-2.45, 2.45]) {
    const grommet = new THREE.Mesh(grommetGeo, matPolymer);
    grommet.rotation.x = Math.PI / 2;
    grommet.position.set(gx, DESK_TOP_Y + 0.006, -1.96);
    propsGroup.add(grommet);
  }

  // Calibration bottles & Optical Lens Cleaning Kit neatly stacked on rear cabinet top (y = 0.38)
  const shelfY = 0.38;
  const amberGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x9c5518,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
    })
  );
  const cobaltGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x26548a,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
    })
  );
  const bottleBodyGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 14));
  const bottleCapGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 12));
  [
    { x: 2.98, z: -2.35, mat: amberGlassMat },
    { x: 3.16, z: -2.42, mat: cobaltGlassMat },
  ].forEach(({ x, z, mat }) => {
    const bBody = new THREE.Mesh(bottleBodyGeo, mat);
    bBody.position.set(x, shelfY + 0.11, z);
    bBody.castShadow = true;
    propsGroup.add(bBody);
    const bCap = new THREE.Mesh(bottleCapGeo, matPolymer);
    bCap.position.set(x, shelfY + 0.24, z);
    propsGroup.add(bCap);
  });

  const tissueBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.72, metalness: 0.02 })
  );
  const tissueBox = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.32, 0.11, 0.18, 2, 0.008)),
    tissueBoxMat
  );
  tissueBox.position.set(3.56, shelfY + 0.055, -2.36);
  tissueBox.castShadow = true;
  propsGroup.add(tissueBox);

  const tissueLabel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.24, 0.06)),
    texLib.createNameplateMaterial({
      canvasWidth: 512,
      code: "OPTICS WIPES // LENS CLEAN",
      dark: false,
      accentHex: "#315b8c",
    })
  );
  tissueLabel.position.set(3.56, shelfY + 0.055, -2.268);
  propsGroup.add(tissueLabel);

  const benchRoot = new THREE.Group();
  scene.add(benchRoot);

  // 4 Vibration-Isolation Legs resting directly on epoxy desk
  const footGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 20));
  const ringGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 20));
  for (const [fx, fz] of [
    [-2.05, -0.98],
    [2.05, -0.98],
    [-2.05, 0.98],
    [2.05, 0.98],
  ]) {
    const foot = new THREE.Mesh(footGeo, matPolymer);
    foot.position.set(fx, -0.23, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    benchRoot.add(foot);

    const ring = new THREE.Mesh(ringGeo, matSteel);
    ring.position.set(fx, -0.14, fz);
    benchRoot.add(ring);
  }

  // M6 Anodized Optical Breadboard
  const board = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(4.85, 0.16, 2.55, 3, 0.024)),
    matBreadboard
  );
  board.position.set(0, -0.04, 0);
  board.castShadow = true;
  board.receiveShadow = true;
  benchRoot.add(board);

  // Machined Aluminium Perimeter Rails
  const fbRailGeo = trackGeo(new RoundedBoxGeometry(4.91, 0.09, 0.055, 2, 0.012));
  for (const zPos of [-1.29, 1.29]) {
    const rail = new THREE.Mesh(fbRailGeo, matAlum);
    rail.position.set(0, -0.02, zPos);
    rail.castShadow = true;
    benchRoot.add(rail);
  }
  const lrRailGeo = trackGeo(new RoundedBoxGeometry(0.055, 0.09, 2.58, 2, 0.012));
  for (const xPos of [-2.44, 2.44]) {
    const rail = new THREE.Mesh(lrRailGeo, matAlum);
    rail.position.set(xPos, -0.02, 0);
    rail.castShadow = true;
    benchRoot.add(rail);
  }

  const benchPlaque = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.92, 0.085)),
    texLib.createNameplateMaterial({ code: "XIE OPTICS BENCH // M6-300K", accentHex: "#c99b52" })
  );
  benchPlaque.position.set(-1.35, -0.02, 1.32);
  benchRoot.add(benchPlaque);

  // Continuous Dovetail Optical Rail
  const trackBase = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(4.12, 0.06, 0.34, 2, 0.01)),
    matGraphite
  );
  trackBase.position.set(0, 0.07, BEAM_Z);
  trackBase.receiveShadow = true;
  trackBase.castShadow = true;
  benchRoot.add(trackBase);

  const railRodGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 4.08, 12));
  for (const zOff of [-0.11, 0.11]) {
    const rod = new THREE.Mesh(railRodGeo, matSteel);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 0.11, BEAM_Z + zOff);
    benchRoot.add(rod);
  }

  const boltCoords = [
    [-1.92, 0.105, BEAM_Z - 0.14],
    [-1.92, 0.105, BEAM_Z + 0.14],
    [-1.25, 0.105, BEAM_Z - 0.14],
    [-1.25, 0.105, BEAM_Z + 0.14],
    [-0.42, 0.105, BEAM_Z - 0.14],
    [-0.42, 0.105, BEAM_Z + 0.14],
    [0.42, 0.105, BEAM_Z - 0.14],
    [0.42, 0.105, BEAM_Z + 0.14],
    [1.25, 0.105, BEAM_Z - 0.14],
    [1.25, 0.105, BEAM_Z + 0.14],
    [1.92, 0.105, BEAM_Z - 0.14],
    [1.92, 0.105, BEAM_Z + 0.14],
    [-2.15, 0.048, -1.04],
    [2.15, 0.048, -1.04],
    [-2.15, 0.048, 1.04],
    [2.15, 0.048, 1.04],
  ];
  const boltInst = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 6)),
    matAlum,
    boltCoords.length
  );
  const dummy = new THREE.Object3D();
  boltCoords.forEach(([bx, by, bz], i) => {
    dummy.position.set(bx, by, bz);
    dummy.updateMatrix();
    boltInst.setMatrixAt(i, dummy.matrix);
  });
  benchRoot.add(boltInst);

  const shoeGeo = trackGeo(new RoundedBoxGeometry(0.28, 0.055, 0.36, 2, 0.01));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 18));
  const thumbGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 12));

  function addPostMount(xPos, zPos, postHeight) {
    const g = new THREE.Group();
    g.position.set(xPos, 0.10, zPos);

    const shoe = new THREE.Mesh(shoeGeo, matBlackAnodized);
    shoe.position.y = 0.027;
    shoe.castShadow = true;
    shoe.receiveShadow = true;
    g.add(shoe);

    const post = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.05, postHeight, 16)),
      matSteel
    );
    post.position.y = 0.055 + postHeight / 2;
    post.castShadow = true;
    g.add(post);

    const collar = new THREE.Mesh(collarGeo, matAlum);
    collar.position.y = 0.075;
    g.add(collar);

    const screw = new THREE.Mesh(thumbGeo, matKnurl);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(0, 0.075, 0.085);
    g.add(screw);

    benchRoot.add(g);
    return g;
  }

  const interactiveObjects = [];

  function registerInteractive(meshOrGroup, meta) {
    meshOrGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.labInteractive = meta;
        interactiveObjects.push(child);
      }
    });
  }

  for (const [obj, meta] of registerPropLaterQueue) {
    registerInteractive(obj, meta);
  }

  // Interactive 3D lab architecture & desk props for rich audio-tactile exploration
  registerInteractive(doorGroup, {
    type: "prop",
    propId: "door",
    label: "PHYSICS LAB // FE-1BSC2L Entrance Door — Click to knock",
  });
  registerInteractive(clockGroup, {
    type: "prop",
    propId: "clock",
    label: "Laboratory Analogue Wall Clock — Click to hear escapement tick",
  });
  registerInteractive(chalkGroup, {
    type: "prop",
    propId: "chalkboard",
    label: "Physics Chalkboard (Absorption Threshold Eqns) — Click to tap slate",
  });
  registerInteractive(shelfGroup, {
    type: "prop",
    propId: "bag_shelf",
    label: "3×2 Student Bag Cubby Shelf (Backpacks, Notebooks & Bottles) — Click to check bags",
  });
  stoolGroups.forEach((stool) => {
    registerInteractive(stool, {
      type: "prop",
      propId: "stool",
      label: "Laboratory Bench Stool — Click to tap wood seat",
    });
  });
  registerInteractive(psuGroup, {
    type: "prop",
    propId: "psu",
    label: "LAMP PSU // PS-24V Regulated Tungsten Supply — Click to check ballast",
  });
  registerInteractive(caseGroup, {
    type: "prop",
    propId: "cuvette_case",
    label: "Calibration Wafer Transit Case — Click to check clasp",
  });
  registerInteractive(allenGroup, {
    type: "prop",
    propId: "allen_keys",
    label: "M6 Allen-Key Rack — Click to chime hex keys",
  });
  registerInteractive(formulaCard, {
    type: "prop",
    propId: "formula_card",
    label: "Quick Reference Formula Card — Click to flick card",
  });
  registerInteractive(glassesGroup, {
    type: "prop",
    propId: "safety_glasses",
    label: "Optical Safety Glasses — Click to inspect",
  });

  // ── 1. WHITE LIGHT SOURCE // LS-01 ─────────────────────────────────
  addPostMount(SOURCE_X, BEAM_Z, 0.22);
  const lampGroup = new THREE.Group();
  lampGroup.position.set(SOURCE_X, BEAM_Y, BEAM_Z);
  benchRoot.add(lampGroup);

  const lampBody = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.74, 0.56, 0.58, 3, 0.04)),
    matGraphite
  );
  lampBody.castShadow = true;
  lampBody.receiveShadow = true;
  lampGroup.add(lampBody);

  const finGeo = trackGeo(new RoundedBoxGeometry(0.56, 0.044, 0.032, 2, 0.006));
  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(finGeo, matAlum);
    fin.position.set(-0.02, 0.295, i * 0.065);
    fin.castShadow = true;
    lampGroup.add(fin);
  }

  const barrelGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.18, 0.0),
        new THREE.Vector2(0.18, 0.06),
        new THREE.Vector2(0.15, 0.07),
        new THREE.Vector2(0.15, 0.16),
        new THREE.Vector2(0.165, 0.17),
        new THREE.Vector2(0.165, 0.22),
        new THREE.Vector2(0.125, 0.22),
        new THREE.Vector2(0.125, 0.10),
      ],
      28
    )
  );
  barrelGeo.rotateZ(-Math.PI / 2);
  const lampBarrel = new THREE.Mesh(barrelGeo, matAlum);
  lampBarrel.position.set(0.36, 0, 0);
  lampBarrel.castShadow = true;
  lampGroup.add(lampBarrel);

  const knurlRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.172, 0.172, 0.055, 28)),
    matKnurl
  );
  knurlRing.rotation.z = Math.PI / 2;
  knurlRing.position.set(0.49, 0, 0);
  lampGroup.add(knurlRing);

  const emitterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7dca6,
      emissive: 0xd99e4e,
      emissiveIntensity: 0.96,
      roughness: 0.38,
      metalness: 0.06,
    })
  );
  const emitterFace = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24)),
    emitterMat
  );
  emitterFace.rotation.z = Math.PI / 2;
  emitterFace.position.set(0.51, 0, 0);
  lampGroup.add(emitterFace);

  const pilotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc864,
      emissive: 0xffa638,
      emissiveIntensity: 1.45,
    })
  );
  const pilotJewel = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.025, 12, 12)), pilotMat);
  pilotJewel.position.set(-0.22, 0.16, 0.292);
  lampGroup.add(pilotJewel);

  const lampPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.56, 0.16)),
    texLib.createNameplateMaterial({
      code: "WHITE LIGHT SOURCE // LS-01",
      title: "BROADBAND EMITTER",
      subtitle: "200–2000 NM OUTPUT",
      accentHex: "#e6ab4e",
    })
  );
  lampPlate.position.set(0.02, -0.02, 0.292);
  lampGroup.add(lampPlate);

  registerInteractive(lampGroup, {
    type: "equipment",
    propId: "ls01",
    preset: "optical",
    label: "WHITE LIGHT SOURCE // LS-01 — Click to inspect Light Source",
  });

  // ── 2. COLLIMATING LENS ASSEMBLY ───────────────────────────────────
  const collimatorPost = addPostMount(COLLIMATOR_X, BEAM_Z, 0.26);
  const collimatorGroup = new THREE.Group();
  collimatorGroup.position.set(COLLIMATOR_X, BEAM_Y, BEAM_Z);
  benchRoot.add(collimatorGroup);

  const lensRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.21, 0.032, 14, 32)),
    matBlackAnodized
  );
  lensRim.rotation.y = Math.PI / 2;
  lensRim.castShadow = true;
  collimatorGroup.add(lensRim);

  const innerBrassRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.175, 0.012, 10, 28)),
    matBrass
  );
  innerBrassRing.rotation.y = Math.PI / 2;
  collimatorGroup.add(innerBrassRing);

  const lensGlass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.024, 28)),
    matLens
  );
  lensGlass.rotation.z = Math.PI / 2;
  collimatorGroup.add(lensGlass);

  registerInteractive(collimatorGroup, {
    type: "equipment",
    propId: "collimator",
    label: "COLLIMATING LENS — Click to inspect Collimating Lens",
  });
  registerInteractive(collimatorPost, {
    type: "equipment",
    propId: "collimator",
    label: "COLLIMATING LENS — Click to inspect Collimating Lens",
  });

  // ── 3. SPECIMEN CHAMBER // SC-01 ───────────────────────────────────
  const chamberGroup = new THREE.Group();
  chamberGroup.position.set(CHAMBER_X, 0.10, BEAM_Z);
  benchRoot.add(chamberGroup);

  const chamberPlinth = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.74, 0.14, 0.68, 3, 0.02)),
    matBlackAnodized
  );
  chamberPlinth.position.y = 0.07;
  chamberPlinth.castShadow = true;
  chamberPlinth.receiveShadow = true;
  chamberGroup.add(chamberPlinth);

  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 12));
  for (const [px, pz] of [
    [-0.29, -0.26],
    [0.29, -0.26],
    [-0.29, 0.26],
    [0.29, 0.26],
  ]) {
    const pillar = new THREE.Mesh(pillarGeo, matSteel);
    pillar.position.set(px, 0.48, pz);
    pillar.castShadow = true;
    chamberGroup.add(pillar);
  }

  const chamberTop = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.68, 0.07, 0.60, 3, 0.015)),
    matGraphite
  );
  chamberTop.position.y = 0.85;
  chamberTop.castShadow = true;
  chamberGroup.add(chamberTop);

  const rearGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.62, 0.018)), matGlass);
  rearGlass.position.set(0, 0.50, -0.26);
  chamberGroup.add(rearGlass);

  const lockKnob = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 20)),
    matKnurl
  );
  lockKnob.position.set(0, 0.92, 0);
  lockKnob.castShadow = true;
  chamberGroup.add(lockKnob);

  const chamberPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.54, 0.11)),
    texLib.createNameplateMaterial({ code: "SAMPLE CHAMBER // SC-01", accentHex: "#7db2e8" })
  );
  chamberPlate.position.set(0, 0.85, 0.302);
  chamberGroup.add(chamberPlate);

  const guideRailGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.90, 12));
  for (const gx of [-0.14, 0.14]) {
    const rod = new THREE.Mesh(guideRailGeo, matSteel);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(gx, 0.18, 0.43);
    chamberGroup.add(rod);
  }

  registerInteractive(chamberPlinth, {
    type: "equipment",
    propId: "sc01",
    preset: "specimen",
    label: "SAMPLE CHAMBER // SC-01 — Click to inspect Specimen Chamber",
  });
  registerInteractive(chamberTop, {
    type: "equipment",
    propId: "sc01",
    preset: "specimen",
    label: "SAMPLE CHAMBER // SC-01 — Click to inspect Specimen Chamber",
  });
  registerInteractive(rearGlass, {
    type: "equipment",
    propId: "sc01",
    preset: "specimen",
    label: "SAMPLE CHAMBER // SC-01 — Click to inspect Specimen Chamber",
  });
  registerInteractive(lockKnob, {
    type: "equipment",
    propId: "sc01",
    preset: "specimen",
    label: "SAMPLE CHAMBER // SC-01 — Click to inspect Specimen Chamber",
  });
  registerInteractive(chamberPlate, {
    type: "equipment",
    propId: "sc01",
    preset: "specimen",
    label: "SAMPLE CHAMBER // SC-01 — Click to inspect Specimen Chamber",
  });

  // ── 4. SPECIMEN RACK & 7 ANIMATED CARTRIDGES ───────────────────────
  const rackGroup = new THREE.Group();
  rackGroup.position.set(0.06, 0.08, 0.86);
  benchRoot.add(rackGroup);

  const rackBase = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(2.55, 0.08, 0.50, 3, 0.016)),
    matBlackAnodized
  );
  rackBase.castShadow = true;
  rackBase.receiveShadow = true;
  rackGroup.add(rackBase);

  const insulatorSubPlinth = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.36, 0.04, 0.44, 2, 0.01)),
    matCeramic
  );
  insulatorSubPlinth.position.set(1.04, 0.048, 0);
  insulatorSubPlinth.receiveShadow = true;
  rackGroup.add(insulatorSubPlinth);

  registerInteractive(rackGroup, {
    type: "equipment",
    propId: "specimen_rack",
    preset: "specimen",
    label: "SPECIMEN RACK — Click to inspect Rack (click a wafer to load)",
  });

  const defaultPresets = presets.length
    ? presets
    : [
        { id: "gan", formula: "GaN", band_gap_ev: 3.44, category: "Semiconductor" },
        { id: "cds", formula: "CdS", band_gap_ev: 2.42, category: "Semiconductor" },
        { id: "gap", formula: "GaP", band_gap_ev: 2.26, category: "Semiconductor" },
        { id: "gaas", formula: "GaAs", band_gap_ev: 1.42, category: "Semiconductor" },
        { id: "si", formula: "Si", band_gap_ev: 1.12, category: "Semiconductor" },
        { id: "ge", formula: "Ge", band_gap_ev: 0.66, category: "Semiconductor" },
        { id: "sio2", formula: "SiO2", band_gap_ev: 9.0, category: "Reference insulator" },
      ];

  const semiconductors = defaultPresets.filter((m) => m.id !== "sio2");
  const insulator = defaultPresets.find((m) => m.id === "sio2");
  const orderedPresets = insulator ? [...semiconductors, insulator] : [...semiconductors];

  const sledShoeGeo = trackGeo(new RoundedBoxGeometry(0.11, 0.06, 0.36, 2, 0.01));
  const sidePostGeo = trackGeo(new RoundedBoxGeometry(0.08, 0.28, 0.042, 2, 0.008));
  const topBridgeGeo = trackGeo(new RoundedBoxGeometry(0.08, 0.045, 0.34, 2, 0.008));
  const bezelRingGeo = trackGeo(new THREE.TorusGeometry(0.145, 0.014, 12, 32));
  const waferDiscGeo = trackGeo(new THREE.CylinderGeometry(0.136, 0.136, 0.026, 36));
  const tabPlateGeo = trackGeo(new THREE.PlaneGeometry(0.285, 0.112));
  const labelStandGeo = trackGeo(new RoundedBoxGeometry(0.295, 0.018, 0.118, 2, 0.004));
  const dockBayGeo = trackGeo(new RoundedBoxGeometry(0.26, 0.036, 0.38, 2, 0.006));
  const dockLedGeo = trackGeo(new THREE.SphereGeometry(0.016, 10, 10));

  const cartridges = new Map();
  const CHAMBER_HOLD_POS = new THREE.Vector3(CHAMBER_X, BEAM_Y, BEAM_Z);
  const CHAMBER_HOLD_ROT = new THREE.Euler(0, 0, 0);

  orderedPresets.forEach((mat, index) => {
    const isRef = mat.id === "sio2";
    const xDock = isRef ? 1.10 : -1.00 + index * 0.31;
    const code = SPECIMEN_CODES[mat.id] || mat.id.toUpperCase();
    const classBadge = isRef
      ? "GLASS REF"
      : (mat.band_gap_type || "Direct").toUpperCase();

    const dockBay = new THREE.Mesh(dockBayGeo, isRef ? matCeramic : matGraphite);
    dockBay.position.set(xDock, 0.125, 0.86);
    dockBay.receiveShadow = true;
    benchRoot.add(dockBay);

    const dockLedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4454,
        emissive: 0x000000,
        emissiveIntensity: 0,
      })
    );
    const dockLed = new THREE.Mesh(dockLedGeo, dockLedMat);
    dockLed.position.set(xDock, 0.148, 1.02);
    benchRoot.add(dockLed);

    // High-resolution angled brushed-metal nameplate (~35 degrees from horizontal toward bench viewer)
    const rackLabelHolder = new THREE.Group();
    rackLabelHolder.position.set(xDock, 0.138, 1.11);
    rackLabelHolder.rotation.x = 0.96; // Surface face tilted ~35 degrees up toward front camera
    benchRoot.add(rackLabelHolder);

    const labelBacking = new THREE.Mesh(labelStandGeo, isRef ? matSteel : matBlackAnodized);
    labelBacking.castShadow = true;
    rackLabelHolder.add(labelBacking);

    const rackLabelPlate = new THREE.Mesh(
      tabPlateGeo,
      texLib.createSpecimenRackPlaqueMaterial({
        formula: mat.formula,
        bandGapEv: mat.band_gap_ev,
        classification: classBadge,
        dark: !isRef,
        accentHex: isRef ? "#4a7eb8" : "#d99e44",
      })
    );
    rackLabelPlate.rotation.x = -Math.PI / 2;
    rackLabelPlate.position.y = 0.010;
    rackLabelHolder.add(rackLabelPlate);

    registerInteractive(dockBay, {
      type: "wafer",
      materialId: mat.id,
      label: `${code} · ${mat.formula} (${mat.band_gap_ev.toFixed(2)} eV) — Click to insert wafer`,
    });
    registerInteractive(rackLabelPlate, {
      type: "wafer",
      materialId: mat.id,
      label: `${code} · ${mat.formula} (${mat.band_gap_ev.toFixed(2)} eV) — Click to insert wafer`,
    });

    const cart = new THREE.Group();
    const rackPos = new THREE.Vector3(xDock, 0.25, 0.84);
    const rackRot = new THREE.Euler(0, Math.PI * 0.36, 0);

    const shoe = new THREE.Mesh(sledShoeGeo, isRef ? matCeramic : matAlum);
    shoe.position.y = -0.18;
    shoe.castShadow = true;
    cart.add(shoe);

    for (const pz of [-0.15, 0.15]) {
      const post = new THREE.Mesh(sidePostGeo, isRef ? matCeramic : matBlackAnodized);
      post.position.set(0, -0.02, pz);
      post.castShadow = true;
      cart.add(post);
    }

    const topBridge = new THREE.Mesh(topBridgeGeo, isRef ? matCeramic : matAlum);
    topBridge.position.set(0, 0.14, 0);
    topBridge.castShadow = true;
    cart.add(topBridge);

    const bezelRing = new THREE.Mesh(bezelRingGeo, isRef ? matSteel : matBrass);
    bezelRing.rotation.y = Math.PI / 2;
    cart.add(bezelRing);

    const waferMesh = new THREE.Mesh(waferDiscGeo, texLib.getWaferMaterial(mat.id));
    waferMesh.rotation.z = Math.PI / 2;
    waferMesh.castShadow = !isRef;
    cart.add(waferMesh);

    cart.position.copy(rackPos);
    cart.rotation.copy(rackRot);
    cart.scale.setScalar(0.66);
    benchRoot.add(cart);

    registerInteractive(cart, {
      type: "wafer",
      materialId: mat.id,
      label: `${code} · ${mat.formula} (${mat.band_gap_ev.toFixed(2)} eV) — Click to insert wafer`,
    });

    cartridges.set(mat.id, {
      id: mat.id,
      formula: mat.formula,
      code,
      group: cart,
      rackPos,
      rackRot,
      rackScale: 0.66,
      chamberScale: 1.15,
      dockLedMat,
      bezelRing,
      swapT: 0,
      targetT: 0,
    });
  });

  // Custom calibration holder (custom Eg mode)
  const customCart = new THREE.Group();
  const customShoe = new THREE.Mesh(sledShoeGeo, matGraphite);
  customShoe.position.y = -0.18;
  customCart.add(customShoe);
  for (const pz of [-0.15, 0.15]) {
    const post = new THREE.Mesh(sidePostGeo, matGraphite);
    post.position.set(0, -0.02, pz);
    customCart.add(post);
  }
  const customTop = new THREE.Mesh(topBridgeGeo, matSteel);
  customTop.position.set(0, 0.14, 0);
  customCart.add(customTop);
  const customBezel = new THREE.Mesh(bezelRingGeo, matSteel);
  customBezel.rotation.y = Math.PI / 2;
  customCart.add(customBezel);
  const customWafer = new THREE.Mesh(waferDiscGeo, texLib.getWaferMaterial("custom"));
  customWafer.rotation.z = Math.PI / 2;
  customCart.add(customWafer);
  customCart.position.copy(CHAMBER_HOLD_POS);
  customCart.scale.setScalar(1.15);
  customCart.visible = false;
  benchRoot.add(customCart);

  // ── 5. OPTICAL DETECTOR // DT-01 ───────────────────────────────────
  addPostMount(DETECTOR_X, BEAM_Z, 0.24);
  const detectorGroup = new THREE.Group();
  detectorGroup.position.set(DETECTOR_X, BEAM_Y, BEAM_Z);
  benchRoot.add(detectorGroup);

  const detBody = new THREE.Mesh(
    trackGeo(new RoundedBoxGeometry(0.68, 0.50, 0.54, 3, 0.036)),
    matGraphite
  );
  detBody.castShadow = true;
  detBody.receiveShadow = true;
  detectorGroup.add(detBody);

  const hoodGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.18, 0.0),
        new THREE.Vector2(0.18, 0.08),
        new THREE.Vector2(0.16, 0.09),
        new THREE.Vector2(0.16, 0.24),
        new THREE.Vector2(0.19, 0.26),
        new THREE.Vector2(0.19, 0.30),
        new THREE.Vector2(0.135, 0.30),
        new THREE.Vector2(0.135, 0.09),
      ],
      28
    )
  );
  hoodGeo.rotateZ(Math.PI / 2);
  const detHood = new THREE.Mesh(hoodGeo, matBlackAnodized);
  detHood.position.set(-0.33, 0, 0);
  detHood.castShadow = true;
  detectorGroup.add(detHood);

  const sensorFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2430,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.85,
    })
  );
  const sensorFace = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 24)),
    sensorFaceMat
  );
  sensorFace.rotation.z = Math.PI / 2;
  sensorFace.position.set(-0.42, 0, 0);
  detectorGroup.add(sensorFace);

  const detRimRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d5869,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.9,
    })
  );
  const detRimRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.142, 0.012, 10, 28)),
    detRimRingMat
  );
  detRimRing.rotation.y = Math.PI / 2;
  detRimRing.position.set(-0.62, 0, 0);
  detectorGroup.add(detRimRing);

  const detPoint = new THREE.PointLight(0x45df8a, 0.0, 1.3, 2.0);
  detPoint.position.set(-0.56, 0, 0);
  detectorGroup.add(detPoint);

  const detPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.54, 0.16)),
    texLib.createNameplateMaterial({
      code: "OPTICAL DETECTOR // DT-01",
      title: "OUTPUT RECEIVER",
      subtitle: "SCHEMATIC SENSOR",
      accentHex: "#6f9fd4",
    })
  );
  detPlate.position.set(0, -0.02, 0.272);
  detectorGroup.add(detPlate);

  // Armored signal cable routed onto breadboard edge & down into rear cable tray
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(DETECTOR_X + 0.32, BEAM_Y - 0.10, BEAM_Z + 0.06),
    new THREE.Vector3(DETECTOR_X + 0.56, 0.32, BEAM_Z + 0.22),
    new THREE.Vector3(DETECTOR_X + 0.68, 0.08, -0.82),
    new THREE.Vector3(DETECTOR_X + 0.92, -0.28, -1.96),
  ]);
  const cableMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(cableCurve, 26, 0.021, 8, false)),
    matPolymer
  );
  cableMesh.castShadow = true;
  benchRoot.add(cableMesh);

  registerInteractive(detectorGroup, {
    type: "equipment",
    propId: "dt01",
    preset: "optical",
    label: "OPTICAL DETECTOR // DT-01 — Click to inspect Optical Detector",
  });

  // ── 5B. WARM-AMBER EQUIPMENT INSPECTION RETICLE ─────────────────────
  const inspectHighlightGroup = new THREE.Group();
  inspectHighlightGroup.visible = false;
  benchRoot.add(inspectHighlightGroup);

  const inspectEdgesMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xf6b94d,
      transparent: true,
      opacity: 0.92,
    })
  );
  const inspectWireBox = new THREE.LineSegments(
    trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))),
    inspectEdgesMat
  );
  inspectHighlightGroup.add(inspectWireBox);

  const inspectFillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6b94d,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
  );
  const inspectFillBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1, 1, 1)), inspectFillMat);
  inspectHighlightGroup.add(inspectFillBox);

  const inspectLight = new THREE.PointLight(0xf6b94d, 0.85, 1.9, 1.8);
  inspectLight.position.set(0, 0.42, 0.18);
  inspectHighlightGroup.add(inspectLight);

  const EQUIPMENT_GROUPS = {
    ls01: lampGroup,
    collimator: collimatorGroup,
    sc01: chamberGroup,
    dt01: detectorGroup,
    specimen_rack: rackGroup,
  };
  let highlightedEquipmentId = null;
  let focusedEquipmentId = null;

  function setHighlightedEquipment(equipmentId) {
    const valid = equipmentId && EQUIPMENT_GROUPS[equipmentId] ? equipmentId : null;
    if (valid === highlightedEquipmentId) return;
    highlightedEquipmentId = valid;
    if (!valid) {
      inspectHighlightGroup.visible = false;
      dirty = true;
      if (prefersReduced()) renderFrameNow();
      return;
    }

    const targetObj = EQUIPMENT_GROUPS[valid];
    benchRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(targetObj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const invBench = new THREE.Matrix4().copy(benchRoot.matrixWorld).invert();
    center.applyMatrix4(invBench);

    const pad = 0.09;
    inspectWireBox.scale.set(size.x + pad, size.y + pad, size.z + pad);
    inspectFillBox.scale.set(size.x + pad, size.y + pad, size.z + pad);
    inspectHighlightGroup.position.copy(center);
    inspectHighlightGroup.visible = true;
    dirty = true;
    if (prefersReduced()) renderFrameNow();
  }

  // ── 6. CUSTOM GLSL VOLUMETRIC OPTICAL BEAM & EXCITATION GLOW ─────────
  const incStartX = SOURCE_X + 0.52;
  const incEndX = CHAMBER_X - 0.018;
  const incLen = incEndX - incStartX;
  const transStartX = CHAMBER_X + 0.018;
  const transEndX = DETECTOR_X - 0.42;
  const transLen = transEndX - transStartX;

  const incBeamMat = trackMat(
    createOpticalBeamShaderMaterial({ waveFreq: 26.0, waveSpeed: 5.5, coreGain: 1.04 })
  );
  const incBeamGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.076, incLen, 24, 1, true));
  incBeamGeo.rotateZ(-Math.PI / 2);
  const incBeamMesh = new THREE.Mesh(incBeamGeo, incBeamMat);
  incBeamMesh.position.set((incStartX + incEndX) / 2, BEAM_Y, BEAM_Z);
  benchRoot.add(incBeamMesh);

  const transBeamMat = trackMat(
    createOpticalBeamShaderMaterial({ waveFreq: 26.0, waveSpeed: 5.5, coreGain: 0.96 })
  );
  const transBeamGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, transLen, 24, 1, true));
  transBeamGeo.rotateZ(-Math.PI / 2);
  const transBeamMesh = new THREE.Mesh(transBeamGeo, transBeamMat);
  transBeamMesh.position.set((transStartX + transEndX) / 2, BEAM_Y, BEAM_Z);
  benchRoot.add(transBeamMesh);

  // Wafer front-face GLSL excitation halo when absorbed
  const absorbAuraMat = trackMat(createWaferGlowMaterial());
  const absorbAura = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.32)), absorbAuraMat);
  absorbAura.rotation.y = -Math.PI / 2;
  absorbAura.position.set(CHAMBER_X - 0.022, BEAM_Y, BEAM_Z);
  absorbAura.visible = false;
  benchRoot.add(absorbAura);

  const beamPoint = new THREE.PointLight(0x45df8a, 1.0, 1.55, 2.0);
  beamPoint.position.set(CHAMBER_X - 0.14, BEAM_Y, BEAM_Z);
  benchRoot.add(beamPoint);

  // Subtle Tyndall atmospheric dust motes along optical corridor
  const dust = createTyndallDustSystem({
    beamStartX: incStartX + 0.05,
    beamEndMaxX: transEndX - 0.05,
  });
  trackGeo(dust.geo);
  trackMat(dust.mat);
  dust.mat.uniforms.uPixelRatio.value = dpr;
  benchRoot.add(dust.points);

  // ── 7. OPTIONAL SELECTIVE POST-PROCESSING (UNREAL BLOOM) ─────────────
  let composer = null;
  let bloomPass = null;
  let useComposer = !isBloomDisabled();
  let composerErrorReason = useComposer ? null : "disabled via ?nobloom=1";

  if (useComposer) {
    try {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.20, 0.15, 1.35);
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    } catch (err) {
      useComposer = false;
      composer = null;
      composerErrorReason = err?.message || "EffectComposer initialization failed";
    }
  }

  // State tracking
  let currentMaterialId = "cds";
  let currentSelectionType = "preset";
  let currentAbsorbed = false;
  let currentInvisibleBand = null;
  let hoveredHit = null;
  let dirty = true;
  let isPaused = true;
  let isDisposed = false;
  let rafId = null;

  const raycaster = new THREE.Raycaster();
  const hoverNdc = new THREE.Vector2(-99, -99);

  function renderPipeline() {
    if (useComposer && composer) {
      try {
        composer.render();
        return;
      } catch (err) {
        useComposer = false;
        composerErrorReason = err?.message || "Composer render failure";
        try {
          composer.dispose();
        } catch (_) {
          // Ignore disposal failures on fallback
        }
        composer = null;
      }
    }
    renderer.render(scene, camera);
  }

  let savedReturnView = null;
  const freeWalkKeys = new Set();

  function getSheetViewPose() {
    clipboardGroup.updateMatrixWorld(true);
    const target = clipboardGroup.localToWorld(new THREE.Vector3(0, 0.025, 0.016));
    const pos = clipboardGroup.localToWorld(new THREE.Vector3(0, 0.84, 0.11));
    return { pos, target };
  }

  function getPaintingViewPose() {
    paintingGroup.updateMatrixWorld(true);
    const target = paintingGroup.localToWorld(new THREE.Vector3(0, -0.08, 0.02));
    const pos = paintingGroup.localToWorld(new THREE.Vector3(0, -0.02, 2.75));
    return { pos, target };
  }

  function clampFreeCameraBounds() {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -5.2, 5.2);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, -1.6, 2.0);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -2.1, 7.2);

    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -5.85, 5.85);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -2.35, 7.75);
    camera.position.y = Math.min(2.85, camera.position.y);

    const overBoard = Math.abs(camera.position.x) < 2.55 && camera.position.z > -1.35 && camera.position.z < 1.35;
    const overTable = Math.abs(camera.position.x) < 4.52 && camera.position.z > -2.48 && camera.position.z < 2.02;
    const minY = overBoard ? 0.24 : overTable ? -0.05 : -1.78;
    if (camera.position.y < minY) {
      camera.position.y = minY;
    }

    // Prevent clipping inside SAMPLE CHAMBER // SC-01
    const chamberCore = new THREE.Vector3(CHAMBER_X, BEAM_Y - 0.12, BEAM_Z);
    const dx = camera.position.x - chamberCore.x;
    const dy = camera.position.y - chamberCore.y;
    const dz = camera.position.z - chamberCore.z;
    const dist = Math.hypot(dx, dy, dz);
    const minChamberDist = 0.52;
    if (dist > 0.0001 && dist < minChamberDist) {
      const s = minChamberDist / dist;
      camera.position.set(
        chamberCore.x + dx * s,
        Math.max(minY, chamberCore.y + dy * s),
        chamberCore.z + dz * s
      );
    }
  }

  function captureReturnSnapshot() {
    if (activePresetKey === "student") {
      return { key: "student", walkPose: walkControls.getPose() };
    }
    return {
      key: activePresetKey,
      pos: camera.position.clone(),
      target: (activePresetKey === "free" ? controls.target : camTarget).clone(),
    };
  }

  function setCameraPreset(presetKey, { immediate = false, fromPresentation = false } = {}) {
    if (
      presetKey !== "free" &&
      presetKey !== "sheet" &&
      presetKey !== "student" &&
      presetKey !== "painting" &&
      !CAMERA_PRESETS[presetKey]
    ) {
      return;
    }

    focusedEquipmentId = null;

    if (
      (presetKey === "sheet" || presetKey === "painting") &&
      activePresetKey !== "sheet" &&
      activePresetKey !== "painting"
    ) {
      savedReturnView = captureReturnSnapshot();
    }

    const wasStudent = activePresetKey === "student";
    activePresetKey = presetKey;
    freeWalkKeys.clear();

    if (presetKey === "student") {
      controls.enabled = false;
      walkControls.setEnabled(true);
      if (!wasStudent) {
        walkControls.spawnDefault();
      }
      renderer.domElement.style.cursor = "grab";
    } else if (presetKey === "free") {
      walkControls.setEnabled(false);
      if (wasStudent) {
        const fwd = new THREE.Vector3(0, 0, -2.5).applyQuaternion(camera.quaternion);
        camTarget.copy(camera.position).add(fwd);
        camTarget.y = THREE.MathUtils.clamp(camTarget.y, -1.2, 1.8);
      }
      controls.target.copy(camTarget);
      controls.enabled = true;
      clampFreeCameraBounds();
      controls.update();
      renderer.domElement.style.cursor = "grab";
    } else {
      walkControls.setEnabled(false);
      controls.enabled = false;
      const pose =
        presetKey === "sheet"
          ? getSheetViewPose()
          : presetKey === "painting"
            ? getPaintingViewPose()
            : CAMERA_PRESETS[presetKey];
      if (immediate || prefersReduced()) {
        camPos.copy(pose.pos);
        camTarget.copy(pose.target);
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
      } else {
        camPos.copy(camera.position);
        camTarget.copy(controls.target.lengthSq() > 0 ? controls.target : camTarget);
      }
      renderer.domElement.style.cursor = "default";
    }

    dirty = true;
    if (onCameraChange) onCameraChange(presetKey, { fromPresentation });
    if (prefersReduced()) renderFrameNow();
  }

  function focusEquipment(equipmentId, { immediate = false } = {}) {
    const pose = EQUIPMENT_FOCUS_POSES[equipmentId];
    if (!pose) return;

    if (
      activePresetKey !== "sheet" &&
      activePresetKey !== "painting" &&
      activePresetKey !== "equipment_inspect"
    ) {
      savedReturnView = captureReturnSnapshot();
    }

    focusedEquipmentId = equipmentId;
    activePresetKey = "equipment_inspect";
    freeWalkKeys.clear();
    walkControls.setEnabled(false);
    controls.enabled = false;

    if (immediate || prefersReduced()) {
      camPos.copy(pose.pos);
      camTarget.copy(pose.target);
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
    } else {
      camPos.copy(camera.position);
      camTarget.copy(controls.target.lengthSq() > 0 ? controls.target : camTarget);
    }
    renderer.domElement.style.cursor = "default";
    setHighlightedEquipment(equipmentId);
    dirty = true;
    if (onCameraChange) onCameraChange("equipment_inspect");
    if (prefersReduced()) renderFrameNow();
  }

  function exitInspectView() {
    if (
      activePresetKey !== "sheet" &&
      activePresetKey !== "painting" &&
      activePresetKey !== "equipment_inspect"
    ) {
      setCameraPreset("bench");
      return;
    }
    focusedEquipmentId = null;
    setHighlightedEquipment(null);
    const prev = savedReturnView;
    savedReturnView = null;
    if (!prev) {
      setCameraPreset("bench");
      return;
    }
    if (prev.key === "student" && prev.walkPose) {
      activePresetKey = "student";
      controls.enabled = false;
      walkControls.setEnabled(true);
      walkControls.setPose(prev.walkPose);
      dirty = true;
      if (onCameraChange) onCameraChange("student");
      if (prefersReduced()) renderFrameNow();
    } else if (prev.key === "free") {
      activePresetKey = "free";
      walkControls.setEnabled(false);
      camera.position.copy(prev.pos);
      controls.target.copy(prev.target);
      controls.enabled = true;
      clampFreeCameraBounds();
      controls.update();
      dirty = true;
      if (onCameraChange) onCameraChange("free");
      if (prefersReduced()) renderFrameNow();
    } else {
      setCameraPreset(prev.key || "bench");
    }
  }

  function exitSheetView() {
    exitInspectView();
  }

  function setSimulationState(sim, inputs) {
    if (!sim || isDisposed) return;

    const selType = inputs?.selectionType || (sim.selected_material ? "preset" : "custom");
    const matId = selType === "preset" ? inputs?.materialId || sim.selected_material?.id : null;
    currentSelectionType = selType;
    currentMaterialId = matId;

    for (const [id, item] of cartridges.entries()) {
      const isSelected = selType === "preset" && id === matId;
      item.targetT = isSelected ? 1 : 0;
      if (isSelected) {
        item.dockLedMat.color.setHex(0xf3f6fa);
        item.dockLedMat.emissive.setHex(id === "sio2" ? 0x7db2e8 : 0xe6ab4e);
        item.dockLedMat.emissiveIntensity = 1.9;
      } else {
        item.dockLedMat.color.setHex(0x3b4454);
        item.dockLedMat.emissive.setHex(0x000000);
        item.dockLedMat.emissiveIntensity = 0;
      }
      if (prefersReduced()) {
        item.swapT = item.targetT;
        applyCartridgePose(item);
      }
    }
    customCart.visible = selType !== "preset";

    const wl = Number(sim.selected_wavelength_nm) || 550;
    const rgb = wavelengthToRgb(wl);
    const beamColor = new THREE.Color(rgb.r, rgb.g, rgb.b);
    currentInvisibleBand = rgb.invisible;
    currentAbsorbed = Boolean(sim.absorption_eligible);
    const invVal = currentInvisibleBand ? 1.0 : 0.0;

    incBeamMat.uniforms.uColor.value.copy(beamColor);
    incBeamMat.uniforms.uInvisibleMode.value = invVal;

    transBeamMesh.visible = !currentAbsorbed;
    transBeamMat.uniforms.uColor.value.copy(beamColor);
    transBeamMat.uniforms.uInvisibleMode.value = invVal;

    absorbAura.visible = currentAbsorbed;
    absorbAuraMat.uniforms.uColor.value.copy(beamColor);
    absorbAuraMat.uniforms.uStrength.value = currentInvisibleBand ? 0.45 : 0.80;

    beamPoint.color.copy(beamColor);
    beamPoint.intensity = currentInvisibleBand
      ? (currentAbsorbed ? 0.56 : 0.28)
      : (currentAbsorbed ? 1.25 : 0.70);

    dust.mat.uniforms.uBeamColor.value.copy(beamColor);
    dust.mat.uniforms.uBeamEndX.value = currentAbsorbed ? incEndX : transEndX;
    dust.mat.uniforms.uInvisibleMode.value = invVal;

    if (currentAbsorbed) {
      sensorFaceMat.emissive.setHex(0x000000);
      sensorFaceMat.emissiveIntensity = 0;
      detRimRingMat.emissive.setHex(0x000000);
      detRimRingMat.emissiveIntensity = 0;
      detPoint.intensity = 0;
    } else {
      sensorFaceMat.emissive.copy(beamColor);
      sensorFaceMat.emissiveIntensity = currentInvisibleBand ? 0.48 : 1.30;
      detRimRingMat.emissive.copy(beamColor);
      detRimRingMat.emissiveIntensity = currentInvisibleBand ? 0.40 : 0.98;
      detPoint.color.copy(beamColor);
      detPoint.intensity = currentInvisibleBand ? 0.35 : 0.95;
    }

    dirty = true;
    if (prefersReduced()) renderFrameNow();
  }

  function applyCartridgePose(item) {
    const t = item.swapT;
    const smooth = t * t * (3 - 2 * t);
    const liftArc = Math.sin(t * Math.PI) * 0.24;

    item.group.position.lerpVectors(item.rackPos, CHAMBER_HOLD_POS, smooth);
    item.group.position.y += liftArc;

    item.group.rotation.x = THREE.MathUtils.lerp(item.rackRot.x, CHAMBER_HOLD_ROT.x, smooth);
    item.group.rotation.y = THREE.MathUtils.lerp(item.rackRot.y, CHAMBER_HOLD_ROT.y, smooth);
    item.group.rotation.z = THREE.MathUtils.lerp(item.rackRot.z, CHAMBER_HOLD_ROT.z, smooth);

    const sc = THREE.MathUtils.lerp(item.rackScale, item.chamberScale, smooth);
    item.group.scale.setScalar(sc);
  }

  function pickAtClientPos(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    hoverNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    hoverNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(hoverNdc, camera);
    const hits = raycaster.intersectObjects(interactiveObjects, false);
    if (!hits.length) return null;
    return hits[0].object.userData.labInteractive || null;
  }

  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDragged = false;

  const handlePointerDown = (evt) => {
    pointerDownX = evt.clientX;
    pointerDownY = evt.clientY;
    pointerDragged = false;
  };

  const handlePointerMove = (evt) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      pointerNdc.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
    }
    if (evt.buttons > 0 && Math.hypot(evt.clientX - pointerDownX, evt.clientY - pointerDownY) > 5) {
      pointerDragged = true;
    }
    const hit = pickAtClientPos(evt.clientX, evt.clientY);
    const hitKey = hit ? `${hit.type}:${hit.materialId || hit.propId || hit.preset}` : null;
    const prevKey = hoveredHit
      ? `${hoveredHit.type}:${hoveredHit.materialId || hoveredHit.propId || hoveredHit.preset}`
      : null;
    if (hitKey !== prevKey) {
      hoveredHit = hit;
      renderer.domElement.style.cursor = hit
        ? "pointer"
        : activePresetKey === "free"
          ? "grab"
          : "default";
      if (onHoverTarget) onHoverTarget(hit, { isNewTarget: Boolean(hit) });
    }
    dirty = true;
  };

  const handlePointerLeave = () => {
    pointerInside = false;
    pointerNdc.set(0, 0);
    if (hoveredHit) {
      hoveredHit = null;
      renderer.domElement.style.cursor = activePresetKey === "free" ? "grab" : "default";
      if (onHoverTarget) onHoverTarget(null, { isNewTarget: false });
    }
    dirty = true;
  };

  const handleFreeKeyDown = (evt) => {
    if (activePresetKey !== "free" || shouldIgnoreWalkKeyEvent(evt)) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(evt.code)) {
      freeWalkKeys.add(evt.code);
    }
  };
  const handleFreeKeyUp = (evt) => {
    freeWalkKeys.delete(evt.code);
  };
  const handleFreeBlur = () => freeWalkKeys.clear();
  window.addEventListener("keydown", handleFreeKeyDown);
  window.addEventListener("keyup", handleFreeKeyUp);
  window.addEventListener("blur", handleFreeBlur);

  const handleClick = (evt) => {
    if (pointerDragged || Math.hypot(evt.clientX - pointerDownX, evt.clientY - pointerDownY) > 5) {
      return;
    }
    const hit = pickAtClientPos(evt.clientX, evt.clientY);
    if (!hit) return;
    if (hit.type === "wafer" && hit.materialId && onSelectMaterial) {
      onSelectMaterial(hit.materialId);
    } else if (hit.type === "sheet") {
      if (onInteractProp) onInteractProp({ ...hit, propId: "sheet" });
      setCameraPreset("sheet");
    } else if (hit.type === "painting") {
      if (onInteractProp) onInteractProp({ ...hit, propId: "painting" });
      setCameraPreset("painting");
    } else if (hit.type === "prop" && hit.propId === "geometry_box") {
      boxLidOpen = !boxLidOpen;
      if (onInteractProp) onInteractProp({ ...hit, boxLidOpen });
      dirty = true;
      if (prefersReduced()) renderFrameNow();
    } else if (hit.type === "prop" && hit.propId) {
      if (onInteractProp) onInteractProp(hit);
      dirty = true;
    } else if (hit.type === "equipment" && hit.propId) {
      focusEquipment(hit.propId);
      if (onInspectEquipment) {
        onInspectEquipment(hit);
      } else if (onInteractProp) {
        onInteractProp(hit);
      }
    }
  };

  const handleContextLost = (evt) => {
    evt.preventDefault();
    stopLoop();
    if (onFallback) {
      onFallback("WebGL context lost; switched cleanly to 2D instrument mode.");
    }
  };

  renderer.domElement.addEventListener("pointerdown", handlePointerDown);
  renderer.domElement.addEventListener("pointermove", handlePointerMove);
  renderer.domElement.addEventListener("pointerleave", handlePointerLeave);
  renderer.domElement.addEventListener("click", handleClick);
  renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

  function resize() {
    if (isDisposed) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) {
      composer.setSize(w, h);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
    if (bloomPass) {
      bloomPass.resolution.set(w, h);
    }
    dirty = true;
    renderFrameNow();
  }

  let resizeObserver = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);
  }

  const clock = new THREE.Clock();

  function stepAnimation(dt, elapsed) {
    let stillMoving = false;
    for (const item of cartridges.values()) {
      const diff = item.targetT - item.swapT;
      if (Math.abs(diff) > 0.002) {
        item.swapT += diff * Math.min(1, dt * 8.5);
        applyCartridgePose(item);
        stillMoving = true;
      } else if (item.swapT !== item.targetT) {
        item.swapT = item.targetT;
        applyCartridgePose(item);
      }
    }

    const targetBoxAngle = boxLidOpen ? -0.68 : -0.02;
    const lidDiff = targetBoxAngle - boxLidAngle;
    if (Math.abs(lidDiff) > 0.004) {
      boxLidAngle += lidDiff * Math.min(1, dt * (prefersReduced() ? 40 : 9));
      boxLidPivot.rotation.x = boxLidAngle;
      stillMoving = true;
    } else if (boxLidAngle !== targetBoxAngle) {
      boxLidAngle = targetBoxAngle;
      boxLidPivot.rotation.x = boxLidAngle;
    }

    if (activePresetKey === "student") {
      if (walkControls.update(dt)) {
        stillMoving = true;
      }
    } else if (activePresetKey === "free") {
      if (freeWalkKeys.size > 0) {
        const moveDist = dt * 3.0;
        const fwd = new THREE.Vector3();
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() > 0.0001) fwd.normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const delta = new THREE.Vector3();
        if (freeWalkKeys.has("KeyW")) delta.addScaledVector(fwd, moveDist);
        if (freeWalkKeys.has("KeyS")) delta.addScaledVector(fwd, -moveDist);
        if (freeWalkKeys.has("KeyD")) delta.addScaledVector(right, moveDist);
        if (freeWalkKeys.has("KeyA")) delta.addScaledVector(right, -moveDist);
        camera.position.add(delta);
        controls.target.add(delta);
        stillMoving = true;
      }
      controls.update();
      clampFreeCameraBounds();
      camPos.copy(camera.position);
      camTarget.copy(controls.target);
    } else {
      const isSheet = activePresetKey === "sheet";
      const isPainting = activePresetKey === "painting";
      const isEquip = activePresetKey === "equipment_inspect" && focusedEquipmentId;
      const preset = isSheet
        ? getSheetViewPose()
        : isPainting
          ? getPaintingViewPose()
          : isEquip
            ? EQUIPMENT_FOCUS_POSES[focusedEquipmentId] || CAMERA_PRESETS.bench
            : CAMERA_PRESETS[activePresetKey] || CAMERA_PRESETS.bench;
      const parallaxX = isSheet || isPainting ? 0.015 : preset.parallaxX || 0;
      const parallaxY = isSheet || isPainting ? 0.010 : preset.parallaxY || 0;
      const px = pointerInside && !prefersReduced() ? pointerNdc.x * parallaxX : 0;
      const py = pointerInside && !prefersReduced() ? -pointerNdc.y * parallaxY : 0;
      const desiredPos = new THREE.Vector3(preset.pos.x + px, preset.pos.y + py, preset.pos.z);

      if (camPos.distanceToSquared(desiredPos) > 0.00001) {
        camPos.lerp(desiredPos, Math.min(1, dt * 6.5));
        stillMoving = true;
      } else {
        camPos.copy(desiredPos);
      }
      if (camTarget.distanceToSquared(preset.target) > 0.00001) {
        camTarget.lerp(preset.target, Math.min(1, dt * 6.5));
        stillMoving = true;
      } else {
        camTarget.copy(preset.target);
      }
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      controls.target.copy(camTarget);
    }

    const reducedFlag = prefersReduced() ? 1.0 : 0.0;
    incBeamMat.uniforms.uTime.value = elapsed;
    incBeamMat.uniforms.uReducedMotion.value = reducedFlag;
    transBeamMat.uniforms.uTime.value = elapsed;
    transBeamMat.uniforms.uReducedMotion.value = reducedFlag;
    absorbAuraMat.uniforms.uTime.value = elapsed;
    absorbAuraMat.uniforms.uReducedMotion.value = reducedFlag;
    dust.mat.uniforms.uTime.value = elapsed;
    dust.mat.uniforms.uReducedMotion.value = reducedFlag;

    return stillMoving;
  }

  function renderFrameNow() {
    if (isDisposed || isPaused) return;
    stepAnimation(0.016, clock.getElapsedTime());
    renderPipeline();
  }

  function loop() {
    if (isDisposed || isPaused || document.hidden) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.getElapsedTime();
    const moving = stepAnimation(dt, elapsed);

    if (!prefersReduced() || dirty || moving) {
      renderPipeline();
      dirty = false;
    }

    if (prefersReduced() && !moving) {
      rafId = null;
      return;
    }
    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (isDisposed || isPaused || document.hidden || rafId !== null) return;
    clock.start();
    dirty = true;
    rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setPaused(paused) {
    isPaused = Boolean(paused);
    if (isPaused) {
      stopLoop();
    } else {
      resize();
      startLoop();
    }
  }

  const handleVisibility = () => {
    if (document.hidden) {
      stopLoop();
    } else if (!isPaused) {
      startLoop();
    }
  };
  document.addEventListener("visibilitychange", handleVisibility);

  function dispose() {
    if (isDisposed) return;
    isDisposed = true;
    stopLoop();
    document.removeEventListener("visibilitychange", handleVisibility);
    window.removeEventListener("keydown", handleFreeKeyDown);
    window.removeEventListener("keyup", handleFreeKeyUp);
    window.removeEventListener("blur", handleFreeBlur);
    renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
    renderer.domElement.removeEventListener("pointermove", handlePointerMove);
    renderer.domElement.removeEventListener("pointerleave", handlePointerLeave);
    renderer.domElement.removeEventListener("click", handleClick);
    renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
    walkControls.dispose();
    controls.dispose();
    if (resizeObserver) resizeObserver.disconnect();
    if (composer) {
      try {
        composer.dispose();
      } catch (_) {
        // Ignore
      }
      composer = null;
    }
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    texLib.dispose();
    envTarget.dispose();
    renderer.dispose();
  }

  function projectTarget(targetId) {
    if (isDisposed) return null;
    const vec = new THREE.Vector3();
    if (cartridges.has(targetId)) {
      cartridges.get(targetId).group.getWorldPosition(vec);
    } else if (targetId === "lamp") {
      lampGroup.getWorldPosition(vec);
    } else if (targetId === "detector") {
      detectorGroup.getWorldPosition(vec);
    } else if (targetId === "chamber") {
      chamberTop.getWorldPosition(vec);
    } else if (targetId === "clipboard") {
      sheetMesh.getWorldPosition(vec);
    } else if (targetId === "geometry_box") {
      geometryBoxGroup.getWorldPosition(vec);
    } else if (targetId === "painting") {
      solvayPrint.getWorldPosition(vec);
    } else if (targetId === "bag_shelf") {
      shelfGroup.getWorldPosition(vec);
    } else if (targetId === "chalkboard") {
      chalkSurface.getWorldPosition(vec);
    } else if (targetId === "door") {
      doorLeaf.getWorldPosition(vec);
    } else {
      return null;
    }
    vec.project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (vec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-vec.y * 0.5 + 0.5) * rect.height,
    };
  }

  return {
    setSimulationState,
    setCameraPreset,
    focusEquipment,
    setHighlightedEquipment,
    getHighlightedEquipment: () => highlightedEquipmentId,
    exitSheetView,
    exitInspectView,
    getCameraPreset: () => activePresetKey,
    getWalkPose: () => walkControls.getPose(),
    setWalkPose: (p) => walkControls.setPose(p),
    requestWalkPointerLock: () => walkControls.requestPointerLook(),
    releaseWalkPointerLock: () => walkControls.releasePointerLook(),
    isWalkPointerLocked: () => walkControls.isPointerLocked(),
    setPaused,
    resize,
    dispose,
    projectTarget,
    getSceneStats: () => ({
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      activeMaterialId: currentMaterialId,
      selectionType: currentSelectionType,
      absorbed: currentAbsorbed,
      invisibleBand: currentInvisibleBand,
      activePreset: activePresetKey,
      freeViewEnabled: activePresetKey === "free",
      studentPovEnabled: activePresetKey === "student",
      sheetViewActive: activePresetKey === "sheet",
      paintingViewActive: activePresetKey === "painting",
      postprocessingActive: Boolean(useComposer && composer),
      composerFallbackReason: composerErrorReason,
      bloomThreshold: bloomPass ? bloomPass.threshold : null,
      bloomStrength: bloomPass ? bloomPass.strength : null,
      bloomRadius: bloomPass ? bloomPass.radius : null,
      emitterIntensity: emitterMat.emissiveIntensity,
      lampPointIntensity: lampPoint.intensity,
      hasWoodenBenchtop: true,
      hasSolvayPainting: true,
      hasBagShelf: true,
      hasChalkboard: true,
      hasDoor: true,
      hasStools: true,
      hasGeometryBox: true,
      hasEvaluationClipboard: true,
      shadowMapSize,
    }),
  };
}
