import * as THREE from "three";

/**
 * Procedural PBR Texture & Material Factory for the 3D Optical Laboratory.
 *
 * Generates reusable local CanvasTextures once per scene instance so equipment
 * housings, M6 breadboards, knurled actuators, engraved nameplates, and the
 * seven specimen wafers read with believable metallic/optical materiality and
 * zero external image dependencies.
 */

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(canvas, { repeatX = 1, repeatY = 1, srgb = false, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTextureLibrary(renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const ownedTextures = [];
  const ownedMaterials = [];
  const cachedMaterials = new Map();

  function trackTexture(tex) {
    ownedTextures.push(tex);
    return tex;
  }

  function trackMaterial(mat) {
    ownedMaterials.push(mat);
    return mat;
  }

  function buildBrushedCanvases({
    size = 1024,
    baseRgb = [184, 194, 206],
    streakVariance = 16,
    roughBase = 76,
    roughVariance = 24,
    seed = 101,
    vertical = false,
    microScratches = 14,
  }) {
    const rand = seededRand(seed);
    const colorCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const bumpCanvas = makeCanvas(size, size);

    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");

    cCtx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
    cCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
    rCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "rgb(128, 128, 128)";
    bCtx.fillRect(0, 0, size, size);

    const lines = Math.round((size / 512) * 3200);
    for (let i = 0; i < lines; i++) {
      const pos = rand() * size;
      const start = rand() * size;
      const len = 80 + rand() * (size * 0.68);
      const thick = rand() < 0.78 ? 1 : 1.5;
      const delta = (rand() - 0.5) * 2 * streakVariance;

      const r = clampByte(baseRgb[0] + delta);
      const g = clampByte(baseRgb[1] + delta);
      const b = clampByte(baseRgb[2] + delta);
      const alpha = 0.08 + rand() * 0.16;

      cCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      const rVal = clampByte(roughBase - delta * (roughVariance / Math.max(1, streakVariance)));
      rCtx.fillStyle = `rgba(${rVal}, ${rVal}, ${rVal}, 0.25)`;
      const bVal = clampByte(128 + delta * 1.4);
      bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.24)`;

      const drawSeg = (ctx, x0, y0, w0, h0) => {
        ctx.fillRect(x0, y0, w0, h0);
        if (!vertical && x0 + w0 > size) {
          ctx.fillRect(x0 - size, y0, w0, h0);
        } else if (vertical && y0 + h0 > size) {
          ctx.fillRect(x0, y0 - size, w0, h0);
        }
      };

      if (vertical) {
        drawSeg(cCtx, pos, start, thick, len);
        drawSeg(rCtx, pos, start, thick, len);
        drawSeg(bCtx, pos, start, thick, len);
      } else {
        drawSeg(cCtx, start, pos, len, thick);
        drawSeg(rCtx, start, pos, len, thick);
        drawSeg(bCtx, start, pos, len, thick);
      }
    }

    // Subtle manufactured micro-scratches / toolpath marks (clean, non-dirty)
    for (let s = 0; s < microScratches; s++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const angle = (rand() - 0.5) * 0.35 + (vertical ? Math.PI / 2 : 0);
      const len = 45 + rand() * 140;
      const ex = sx + Math.cos(angle) * len;
      const ey = sy + Math.sin(angle) * len;
      const bright = rand() > 0.45 ? 16 : -14;

      cCtx.strokeStyle = `rgba(${clampByte(baseRgb[0] + bright)}, ${clampByte(baseRgb[1] + bright)}, ${clampByte(baseRgb[2] + bright)}, 0.12)`;
      cCtx.lineWidth = 0.85;
      cCtx.beginPath();
      cCtx.moveTo(sx, sy);
      cCtx.lineTo(ex, ey);
      cCtx.stroke();

      rCtx.strokeStyle = `rgba(${clampByte(roughBase - 18)}, ${clampByte(roughBase - 18)}, ${clampByte(roughBase - 18)}, 0.22)`;
      rCtx.lineWidth = 0.85;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);
      rCtx.lineTo(ex, ey);
      rCtx.stroke();
    }

    return { colorCanvas, roughCanvas, bumpCanvas };
  }

  function buildBreadboardMaps(repeatX = 14, repeatY = 8) {
    const size = 1024;
    const scale = 4;
    const rand = seededRand(404);
    const colorCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const bumpCanvas = makeCanvas(size, size);

    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");

    // Matte black anodized micro-blasted base
    cCtx.fillStyle = "#191e25";
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "rgb(118, 118, 118)";
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "rgb(140, 140, 140)";
    bCtx.fillRect(0, 0, size, size);

    // Subtle bead-blasted machining anisotropy
    for (let i = 0; i < 6400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const shade = 23 + Math.floor(rand() * 14);
      cCtx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, 0.20)`;
      cCtx.fillRect(x, y, 4 + rand() * 24, 1.5);

      const rShade = 102 + Math.floor(rand() * 30);
      rCtx.fillStyle = `rgba(${rShade}, ${rShade}, ${rShade}, 0.16)`;
      rCtx.fillRect(x, y, 4 + rand() * 18, 1.5);
    }

    // Subtle M6 grid hairline etching
    cCtx.strokeStyle = "rgba(62, 74, 90, 0.16)";
    cCtx.lineWidth = 2;
    for (const p of [64 * scale, 192 * scale]) {
      cCtx.beginPath();
      cCtx.moveTo(p, 0);
      cCtx.lineTo(p, size);
      cCtx.moveTo(0, p);
      cCtx.lineTo(size, p);
      cCtx.stroke();
    }

    // 2x2 countersunk M6 tapped bores per tile (1024px high resolution)
    const centers = [
      [64 * scale, 64 * scale],
      [192 * scale, 64 * scale],
      [64 * scale, 192 * scale],
      [192 * scale, 192 * scale],
    ];
    for (const [cx, cy] of centers) {
      const outerR = 22 * scale;
      const innerR = 12 * scale;

      // Machined countersunk bevel ring + slight anodized lip wear
      const bevelGrad = cCtx.createRadialGradient(cx, cy, innerR * 0.9, cx, cy, outerR);
      bevelGrad.addColorStop(0.0, "#0b0e12");
      bevelGrad.addColorStop(0.55, "#3a4554");
      bevelGrad.addColorStop(0.82, "#28303c");
      bevelGrad.addColorStop(1.0, "#191e25");
      cCtx.fillStyle = bevelGrad;
      cCtx.beginPath();
      cCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
      cCtx.fill();

      // Inner dark threaded bore
      cCtx.fillStyle = "#06080b";
      cCtx.beginPath();
      cCtx.arc(cx, cy, innerR, 0, Math.PI * 2);
      cCtx.fill();

      // Inner metallic helical thread glint rings
      cCtx.strokeStyle = "rgba(122, 138, 160, 0.34)";
      cCtx.lineWidth = 2.4;
      for (const rThread of [innerR * 0.82, innerR * 0.62]) {
        cCtx.beginPath();
        cCtx.arc(cx, cy, rThread, 0.25, Math.PI * 1.45);
        cCtx.stroke();
      }

      // Roughness: shinier chamfer ring, deep matte bore
      rCtx.fillStyle = "rgb(62, 62, 62)";
      rCtx.beginPath();
      rCtx.arc(cx, cy, outerR * 0.95, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.fillStyle = "rgb(225, 225, 225)";
      rCtx.beginPath();
      rCtx.arc(cx, cy, innerR, 0, Math.PI * 2);
      rCtx.fill();

      // Bump indentation
      const bGrad = bCtx.createRadialGradient(cx, cy, innerR * 0.7, cx, cy, outerR);
      bGrad.addColorStop(0.0, "rgb(14, 14, 14)");
      bGrad.addColorStop(0.6, "rgb(56, 56, 56)");
      bGrad.addColorStop(0.9, "rgb(122, 122, 122)");
      bGrad.addColorStop(1.0, "rgb(140, 140, 140)");
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
      bCtx.fill();
    }

    const map = trackTexture(configureTexture(colorCanvas, { repeatX, repeatY, srgb: true, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX, repeatY, anisotropy: maxAniso }));
    const bumpMap = trackTexture(configureTexture(bumpCanvas, { repeatX, repeatY, anisotropy: maxAniso }));

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap,
        bumpMap,
        bumpScale: 0.018,
        roughness: 0.92,
        metalness: 0.82,
      })
    );
  }

  function buildEpoxyDeskMaterial() {
    const size = 1024;
    const rand = seededRand(909);
    const colorCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");

    cCtx.fillStyle = "#11151b";
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "rgb(124, 124, 124)";
    rCtx.fillRect(0, 0, size, size);

    // Subtle epoxy bench surface mottling + clean working-area polish gradient
    for (let i = 0; i < 5200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const shade = 15 + Math.floor(rand() * 9);
      cCtx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 8}, 0.16)`;
      cCtx.fillRect(x, y, 4 + rand() * 20, 2 + rand() * 8);

      const rVal = 110 + Math.floor(rand() * 28);
      rCtx.fillStyle = `rgba(${rVal}, ${rVal}, ${rVal}, 0.18)`;
      rCtx.fillRect(x, y, 4 + rand() * 18, 4 + rand() * 16);
    }

    // Subtle central breadboard contact-wear polish zone
    const wearGrad = rCtx.createRadialGradient(size * 0.5, size * 0.5, 40, size * 0.5, size * 0.5, size * 0.36);
    wearGrad.addColorStop(0.0, "rgba(86, 86, 86, 0.38)");
    wearGrad.addColorStop(1.0, "rgba(124, 124, 124, 0.0)");
    rCtx.fillStyle = wearGrad;
    rCtx.fillRect(0, 0, size, size);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }));
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap,
        roughness: 0.72,
        metalness: 0.16,
      })
    );
  }

  function buildWoodenBenchMaterial(w = 2048, h = 1024, repeatX = 1, repeatY = 1, seed = 909) {
    const rand = seededRand(seed);
    const colorCanvas = makeCanvas(w, h);
    const roughCanvas = makeCanvas(w, h);
    const bumpCanvas = makeCanvas(w, h);
    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");

    // Dark smoked walnut / oiled teak base tones
    const planks = 6;
    const plankH = h / planks;

    for (let p = 0; p < planks; p++) {
      const py = p * plankH;
      const baseShift = (rand() - 0.5) * 14;
      const baseR = clampByte(66 + baseShift);
      const baseG = clampByte(42 + baseShift * 0.68);
      const baseB = clampByte(27 + baseShift * 0.45);

      cCtx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      cCtx.fillRect(0, py, w, plankH);

      rCtx.fillStyle = `rgb(${clampByte(174 + (rand() - 0.5) * 18)}, 174, 174)`;
      rCtx.fillRect(0, py, w, plankH);

      bCtx.fillStyle = "rgb(132, 132, 132)";
      bCtx.fillRect(0, py, w, plankH);

      // Cathedral heartwood grain ellipses + directional longitudinal timber fibers
      const knotX = w * (0.18 + rand() * 0.64);
      const knotY = py + plankH * (0.3 + rand() * 0.4);
      const phaseOffset = rand() * Math.PI * 2;
      const freq = 0.012 + rand() * 0.008;

      for (let ry = 0; ry < plankH; ry += 2) {
        const yy = py + ry;
        const distK = Math.abs(yy - knotY) / (plankH * 0.5);
        const grainWave = Math.sin(ry * 0.22 + phaseOffset) + 0.5 * Math.sin(ry * 0.09);
        const ringTone = Math.sin(distK * 14.0 + Math.sin(knotX * freq) * 1.6);
        const delta = grainWave * 7.5 + ringTone * 5.0;

        cCtx.fillStyle = `rgba(${clampByte(baseR + delta)}, ${clampByte(baseG + delta * 0.72)}, ${clampByte(
          baseB + delta * 0.48
        )}, 0.42)`;
        cCtx.fillRect(0, yy, w, 2);
      }

      // Fine curved cathedral arches and longitudinal wood vessel pores
      const fiberCount = Math.floor((w * plankH) / 950);
      for (let i = 0; i < fiberCount; i++) {
        const fx = rand() * w;
        const fy = py + 3 + rand() * (plankH - 6);
        const fLen = 35 + rand() * 140;
        const arch = (rand() - 0.5) * 8;
        const dark = rand() > 0.35;

        cCtx.strokeStyle = dark ? "rgba(28, 17, 10, 0.22)" : "rgba(116, 78, 50, 0.14)";
        cCtx.lineWidth = 0.8 + rand() * 1.4;
        cCtx.beginPath();
        cCtx.moveTo(fx, fy);
        cCtx.quadraticCurveTo(fx + fLen * 0.5, fy + arch, fx + fLen, fy);
        cCtx.stroke();

        rCtx.strokeStyle = dark ? "rgba(212, 212, 212, 0.25)" : "rgba(154, 154, 154, 0.16)";
        rCtx.lineWidth = 1.1;
        rCtx.beginPath();
        rCtx.moveTo(fx, fy);
        rCtx.lineTo(fx + fLen * 0.8, fy);
        rCtx.stroke();

        bCtx.strokeStyle = dark ? "rgba(92, 92, 92, 0.28)" : "rgba(150, 150, 150, 0.16)";
        bCtx.lineWidth = 1.0;
        bCtx.beginPath();
        bCtx.moveTo(fx, fy);
        bCtx.lineTo(fx + fLen * 0.8, fy);
        bCtx.stroke();
      }

      // Plank butt joint seam & horizontal tongue-groove seam
      cCtx.fillStyle = "rgba(18, 11, 7, 0.78)";
      cCtx.fillRect(0, py, w, 3);
      rCtx.fillStyle = "rgb(230, 230, 230)";
      rCtx.fillRect(0, py, w, 3);
      bCtx.fillStyle = "rgb(45, 45, 45)";
      bCtx.fillRect(0, py, w, 3);

      const buttX = ((p * 0.37 + 0.22) % 0.82 + 0.08) * w;
      cCtx.fillStyle = "rgba(20, 12, 7, 0.55)";
      cCtx.fillRect(buttX, py, 2, plankH);
      bCtx.fillStyle = "rgb(60, 60, 60)";
      bCtx.fillRect(buttX, py, 2, plankH);
    }

    const map = trackTexture(configureTexture(colorCanvas, { repeatX, repeatY, srgb: true, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX, repeatY, anisotropy: maxAniso }));
    const bumpMap = trackTexture(configureTexture(bumpCanvas, { repeatX, repeatY, anisotropy: maxAniso }));

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap,
        bumpMap,
        bumpScale: 0.007,
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.24,
      })
    );
  }

  function buildTiledFloorMaterial(repeatX = 6, repeatY = 5) {
    const size = 1024;
    const rand = seededRand(515);
    const colorCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");

    cCtx.fillStyle = "#12161d";
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "rgb(212, 212, 212)";
    rCtx.fillRect(0, 0, size, size);

    const grid = 4;
    const tile = size / grid;
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const shade = 18 + Math.floor((rand() - 0.5) * 6);
        cCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
        cCtx.fillRect(gx * tile + 4, gy * tile + 4, tile - 8, tile - 8);

        const r = 192 + Math.floor(rand() * 24);
        rCtx.fillStyle = `rgb(${r}, ${r}, ${r})`;
        rCtx.fillRect(gx * tile + 4, gy * tile + 4, tile - 8, tile - 8);
      }
    }

    // Subtle terrazzo speckles
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 24 + Math.floor(rand() * 18);
      cCtx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 8}, 0.22)`;
      cCtx.fillRect(x, y, 2, 2);
    }

    const map = trackTexture(configureTexture(colorCanvas, { repeatX, repeatY, srgb: true, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX, repeatY, anisotropy: maxAniso }));
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap,
        roughness: 0.86,
        metalness: 0.06,
        envMapIntensity: 0.18,
      })
    );
  }

  function buildAcousticWallMaterial(repeatX = 5, repeatY = 2) {
    const size = 1024;
    const rand = seededRand(606);
    const colorCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const bumpCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");

    cCtx.fillStyle = "#0a0c10";
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "rgb(218, 218, 218)";
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "rgb(42, 42, 42)";
    bCtx.fillRect(0, 0, size, size);

    // 16 architectural vertical acoustic slats per tile
    const slatCount = 16;
    const pitch = size / slatCount;
    const slatW = pitch * 0.62;
    for (let i = 0; i < slatCount; i++) {
      const x = i * pitch + pitch * 0.19;
      cCtx.fillStyle = "#171c24";
      cCtx.fillRect(x, 0, slatW, size);

      // Subtle vertical bevel highlight on left edge of slat
      cCtx.fillStyle = "rgba(80, 92, 110, 0.22)";
      cCtx.fillRect(x, 0, 3, size);

      rCtx.fillStyle = "rgb(142, 142, 142)";
      rCtx.fillRect(x, 0, slatW, size);

      bCtx.fillStyle = "rgb(205, 205, 205)";
      bCtx.fillRect(x, 0, slatW, size);

      for (let g = 0; g < 120; g++) {
        const yy = rand() * size;
        const delta = Math.floor((rand() - 0.5) * 10);
        cCtx.fillStyle = `rgba(${23 + delta}, ${28 + delta}, ${36 + delta}, 0.25)`;
        cCtx.fillRect(x + 2, yy, slatW - 4, 8 + rand() * 32);
      }
    }

    const map = trackTexture(configureTexture(colorCanvas, { repeatX, repeatY, srgb: true, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX, repeatY, anisotropy: maxAniso }));
    const bumpMap = trackTexture(configureTexture(bumpCanvas, { repeatX, repeatY, anisotropy: maxAniso }));

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap,
        bumpMap,
        bumpScale: 0.045,
        roughness: 0.88,
        metalness: 0.14,
      })
    );
  }

  function buildKnurledMaterial(baseHex = 0x525d6d, repeatX = 6, repeatY = 2) {
    const size = 256;
    const bumpCanvas = makeCanvas(size, size);
    const roughCanvas = makeCanvas(size, size);
    const bCtx = bumpCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");

    bCtx.fillStyle = "rgb(110, 110, 110)";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "rgb(92, 92, 92)";
    rCtx.fillRect(0, 0, size, size);

    const step = 16;
    bCtx.strokeStyle = "rgb(215, 215, 215)";
    bCtx.lineWidth = 3;
    rCtx.strokeStyle = "rgb(54, 54, 54)";
    rCtx.lineWidth = 3;

    for (let i = -size; i < size * 2; i += step) {
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i + size, size);
      bCtx.moveTo(i + size, 0);
      bCtx.lineTo(i, size);
      bCtx.stroke();

      rCtx.beginPath();
      rCtx.moveTo(i, 0);
      rCtx.lineTo(i + size, size);
      rCtx.moveTo(i + size, 0);
      rCtx.lineTo(i, size);
      rCtx.stroke();
    }

    const bumpMap = trackTexture(configureTexture(bumpCanvas, { repeatX, repeatY, anisotropy: maxAniso }));
    const roughnessMap = trackTexture(configureTexture(roughCanvas, { repeatX, repeatY, anisotropy: maxAniso }));

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        color: baseHex,
        bumpMap,
        bumpScale: 0.015,
        roughnessMap,
        roughness: 0.85,
        metalness: 0.88,
      })
    );
  }

  function buildPolymerMaterial(baseRgb = [22, 26, 33], repeat = 4) {
    const size = 256;
    const rand = seededRand(808);
    const colorCanvas = makeCanvas(size, size);
    const bumpCanvas = makeCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");

    cCtx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "rgb(128, 128, 128)";
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const d = (rand() - 0.5) * 10;
      cCtx.fillStyle = `rgba(${clampByte(baseRgb[0] + d)}, ${clampByte(baseRgb[1] + d)}, ${clampByte(baseRgb[2] + d)}, 0.35)`;
      cCtx.fillRect(x, y, 2, 2);
      const bv = clampByte(128 + d * 2.4);
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    const map = trackTexture(configureTexture(colorCanvas, { repeatX: repeat, repeatY: repeat, srgb: true, anisotropy: maxAniso }));
    const bumpMap = trackTexture(configureTexture(bumpCanvas, { repeatX: repeat, repeatY: repeat, anisotropy: maxAniso }));

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.004,
        roughness: 0.78,
        metalness: 0.08,
      })
    );
  }

  function getMaterial(key) {
    if (cachedMaterials.has(key)) {
      return cachedMaterials.get(key);
    }

    let mat;
    switch (key) {
      case "breadboard":
        mat = buildBreadboardMaps(14, 8);
        break;

      case "brushedAluminium": {
        const { colorCanvas, roughCanvas, bumpCanvas } = buildBrushedCanvases({
          baseRgb: [132, 140, 152],
          streakVariance: 14,
          roughBase: 92,
          roughVariance: 22,
          seed: 101,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 2, repeatY: 2, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpMap: trackTexture(configureTexture(bumpCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpScale: 0.004,
            roughness: 0.90,
            metalness: 0.84,
          })
        );
        break;
      }

      case "brushedGraphite": {
        const { colorCanvas, roughCanvas, bumpCanvas } = buildBrushedCanvases({
          baseRgb: [56, 64, 76],
          streakVariance: 9,
          roughBase: 92,
          roughVariance: 22,
          seed: 202,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 2, repeatY: 2, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpMap: trackTexture(configureTexture(bumpCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpScale: 0.0035,
            roughness: 0.88,
            metalness: 0.84,
          })
        );
        break;
      }

      case "blackAnodized": {
        const { colorCanvas, roughCanvas, bumpCanvas } = buildBrushedCanvases({
          baseRgb: [28, 33, 41],
          streakVariance: 6,
          roughBase: 112,
          roughVariance: 18,
          seed: 303,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 2, repeatY: 2, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpMap: trackTexture(configureTexture(bumpCanvas, { repeatX: 2, repeatY: 2, anisotropy: maxAniso })),
            bumpScale: 0.003,
            roughness: 0.90,
            metalness: 0.78,
          })
        );
        break;
      }

      case "machinedSteel": {
        const { colorCanvas, roughCanvas, bumpCanvas } = buildBrushedCanvases({
          baseRgb: [132, 142, 156],
          streakVariance: 14,
          roughBase: 64,
          roughVariance: 18,
          seed: 505,
          vertical: true,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 2, repeatY: 1, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 2, repeatY: 1, anisotropy: maxAniso })),
            bumpMap: trackTexture(configureTexture(bumpCanvas, { repeatX: 2, repeatY: 1, anisotropy: maxAniso })),
            bumpScale: 0.003,
            roughness: 0.82,
            metalness: 0.93,
          })
        );
        break;
      }

      case "brassTrim":
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            color: 0xc29b59,
            metalness: 0.88,
            roughness: 0.28,
          })
        );
        break;

      case "knurledSteel":
        mat = buildKnurledMaterial(0x6c7788, 5, 2);
        break;

      case "technicalPolymer":
        mat = buildPolymerMaterial([21, 25, 31], 3);
        break;

      case "ceramicMount":
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            color: 0x8a93a2,
            roughness: 0.58,
            metalness: 0.04,
          })
        );
        break;

      case "smokedGlass":
        mat = trackMaterial(
          new THREE.MeshPhysicalMaterial({
            color: 0x1b2634,
            metalness: 0.06,
            roughness: 0.07,
            transparent: true,
            opacity: 0.34,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            reflectivity: 0.92,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        break;

      case "collimatorLens":
        mat = trackMaterial(
          new THREE.MeshPhysicalMaterial({
            color: 0xbdd8f0,
            metalness: 0.02,
            roughness: 0.04,
            transparent: true,
            opacity: 0.42,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            reflectivity: 0.96,
            depthWrite: false,
          })
        );
        break;

      case "epoxyDesk":
        mat = buildEpoxyDeskMaterial();
        break;

      case "woodenBenchtop":
        mat = buildWoodenBenchMaterial(2048, 1024, 1, 1, 909);
        break;

      case "walnutWood":
        mat = buildWoodenBenchMaterial(512, 256, 1, 1, 444);
        break;

      case "tiledLabFloor":
        mat = buildTiledFloorMaterial(6, 5);
        break;

      case "acousticWall":
        mat = buildAcousticWallMaterial(6, 2);
        break;

      case "darkroomWall": {
        const { colorCanvas, roughCanvas } = buildBrushedCanvases({
          size: 512,
          baseRgb: [16, 20, 26],
          streakVariance: 4,
          roughBase: 198,
          roughVariance: 18,
          seed: 717,
          vertical: true,
          microScratches: 0,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 3, repeatY: 2, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 3, repeatY: 2, anisotropy: maxAniso })),
            roughness: 0.94,
            metalness: 0.10,
          })
        );
        break;
      }

      case "labFloor": {
        const { colorCanvas, roughCanvas } = buildBrushedCanvases({
          size: 512,
          baseRgb: [11, 14, 19],
          streakVariance: 4,
          roughBase: 196,
          roughVariance: 24,
          seed: 707,
          microScratches: 0,
        });
        mat = trackMaterial(
          new THREE.MeshStandardMaterial({
            map: trackTexture(configureTexture(colorCanvas, { repeatX: 6, repeatY: 6, srgb: true, anisotropy: maxAniso })),
            roughnessMap: trackTexture(configureTexture(roughCanvas, { repeatX: 6, repeatY: 6, anisotropy: maxAniso })),
            roughness: 0.92,
            metalness: 0.15,
          })
        );
        break;
      }

      default:
        throw new Error(`Unknown procedural material key: ${key}`);
    }

    cachedMaterials.set(key, mat);
    return mat;
  }

  function createNameplateMaterial({
    code = "INSTRUMENT",
    title = "",
    subtitle = "",
    dark = true,
    accentHex = "#e2ad56",
    canvasWidth = 512,
    canvasHeight = 0,
  }) {
    const w = canvasWidth;
    const h = canvasHeight || (subtitle ? 160 : 128);
    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = dark ? "#141820" : "#cad2dc";
    ctx.fillRect(0, 0, w, h);

    // Fine brushed sheen on nameplate
    const rand = seededRand(code.length * 97 + title.length * 31);
    for (let i = 0; i < 420; i++) {
      const y = rand() * h;
      const lum = dark ? 26 + Math.floor(rand() * 14) : 185 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 7}, 0.22)`;
      ctx.fillRect(0, y, w, 1);
    }

    // Outer engraved chamfer border
    ctx.strokeStyle = dark ? "#4a5669" : "#5e6a7c";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Accent bar on left
    ctx.fillStyle = accentHex;
    ctx.fillRect(18, 20, 8, h - 40);

    // Corner micro-rivets
    const rivets = [
      [22, 20],
      [w - 22, 20],
      [22, h - 20],
      [w - 22, h - 20],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = dark ? "#5b6779" : "#444d5c";
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    if (title) {
      const maxTextW = w - 68;
      ctx.fillStyle = accentHex;
      ctx.font = '700 22px Menlo, Consolas, "DejaVu Sans Mono", monospace';
      ctx.fillText(code, 40, h * 0.28, maxTextW);

      ctx.fillStyle = dark ? "#edf2f8" : "#12161c";
      const titlePx = w >= 900 ? 27 : 31;
      ctx.font = `700 ${titlePx}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(title, 40, subtitle ? h * 0.56 : h * 0.66, maxTextW);

      if (subtitle) {
        ctx.fillStyle = dark ? "#9aa7b8" : "#3a4452";
        ctx.font = '600 19px Menlo, Consolas, "DejaVu Sans Mono", monospace';
        ctx.fillText(subtitle, 40, h * 0.82, maxTextW);
      }
    } else {
      ctx.fillStyle = dark ? "#e9eff7" : "#11151b";
      ctx.font = '700 26px Menlo, Consolas, "DejaVu Sans Mono", monospace';
      ctx.fillText(code, 40, h * 0.50, w - 68);
    }

    const tex = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.72,
      })
    );
  }

  function getWaferMaterial(materialId) {
    const key = `wafer:${materialId}`;
    if (cachedMaterials.has(key)) {
      return cachedMaterials.get(key);
    }

    let mat;
    switch (materialId) {
      case "sio2":
        mat = new THREE.MeshPhysicalMaterial({
          color: 0xd4eaf7,
          metalness: 0.02,
          roughness: 0.08,
          transparent: true,
          opacity: 0.42,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 0.95,
          depthWrite: false,
        });
        break;
      case "gan":
        mat = new THREE.MeshPhysicalMaterial({
          color: 0xe3ddc2,
          metalness: 0.14,
          roughness: 0.12,
          transparent: true,
          opacity: 0.86,
          clearcoat: 0.92,
          clearcoatRoughness: 0.06,
        });
        break;
      case "cds":
        mat = new THREE.MeshPhysicalMaterial({
          color: 0xe5a224,
          metalness: 0.16,
          roughness: 0.18,
          clearcoat: 0.85,
          clearcoatRoughness: 0.10,
        });
        break;
      case "gap":
        mat = new THREE.MeshPhysicalMaterial({
          color: 0xd16124,
          metalness: 0.18,
          roughness: 0.16,
          clearcoat: 0.88,
          clearcoatRoughness: 0.09,
        });
        break;
      case "gaas":
        mat = new THREE.MeshStandardMaterial({
          color: 0x3b4252,
          metalness: 0.92,
          roughness: 0.12,
        });
        break;
      case "si":
        mat = new THREE.MeshStandardMaterial({
          color: 0x7c8ea6,
          metalness: 0.96,
          roughness: 0.08,
        });
        break;
      case "ge":
        mat = new THREE.MeshStandardMaterial({
          color: 0x565c68,
          metalness: 0.95,
          roughness: 0.11,
        });
        break;
      default:
        mat = new THREE.MeshStandardMaterial({
          color: 0x8b95a3,
          metalness: 0.82,
          roughness: 0.22,
        });
        break;
    }

    trackMaterial(mat);
    cachedMaterials.set(key, mat);
    return mat;
  }

  function dispose() {
    for (const mat of ownedMaterials) {
      mat.dispose();
    }
    for (const tex of ownedTextures) {
      tex.dispose();
    }
    cachedMaterials.clear();
    ownedMaterials.length = 0;
    ownedTextures.length = 0;
  }

  function createSteelRulerMaterial() {
    const canvas = makeCanvas(1024, 160);
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, "#adb7c4");
    grad.addColorStop(0.5, "#cfd6df");
    grad.addColorStop(1, "#9aa5b3");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 160);

    const rand = seededRand(912);
    for (let i = 0; i < 260; i++) {
      const y = rand() * 160;
      ctx.fillStyle = `rgba(255,255,255,${(0.05 + rand() * 0.08).toFixed(3)})`;
      ctx.fillRect(0, y, 1024, 1);
    }

    ctx.strokeStyle = "#1c232d";
    ctx.fillStyle = "#161c24";
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 1016, 152);

    const marginX = 48;
    const usableW = 1024 - marginX * 2;
    const totalMm = 150;
    ctx.font = '700 18px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.textAlign = "center";

    for (let mm = 0; mm <= totalMm; mm++) {
      const x = marginX + (mm / totalMm) * usableW;
      const isCm = mm % 10 === 0;
      const isHalf = mm % 5 === 0 && !isCm;
      const tickLen = isCm ? 46 : isHalf ? 32 : 18;
      ctx.beginPath();
      ctx.lineWidth = isCm ? 3 : 1.5;
      ctx.moveTo(x, 6);
      ctx.lineTo(x, 6 + tickLen);
      ctx.stroke();

      if (isCm) {
        ctx.fillText(String(mm / 10), x, 72);
      }
    }

    ctx.textAlign = "left";
    ctx.font = '700 17px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillStyle = "#242c37";
    ctx.fillText("STAINLESS STEEL // 15 CM", 48, 128);
    ctx.textAlign = "right";
    ctx.fillText("XIE FE-LAB", 1024 - 48, 128);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        metalness: 0.84,
        roughness: 0.34,
      })
    );
  }

  function createGeometryBoxLidMaterial() {
    const canvas = makeCanvas(640, 384);
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 640, 384);
    grad.addColorStop(0, "#1c2a3e");
    grad.addColorStop(0.55, "#23334b");
    grad.addColorStop(1, "#162030");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 384);

    // Subtle embossed perimeter step
    ctx.strokeStyle = "#5b718f";
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 22, 596, 340);
    ctx.strokeStyle = "#0e1520";
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, 580, 324);

    // Classic mathematical instruments stripe badge
    ctx.fillStyle = "#c8a35a";
    ctx.fillRect(68, 118, 504, 4);
    ctx.fillRect(68, 258, 504, 3);

    ctx.textAlign = "center";
    ctx.fillStyle = "#dce5f0";
    ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText("MATHEMATICAL INSTRUMENTS", 320, 174);

    ctx.fillStyle = "#e0b363";
    ctx.font = '700 18px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText("PRECISION ENGINEERING BOX // FE-1BSC2L", 320, 218);

    ctx.fillStyle = "#8ea0b8";
    ctx.font = '600 14px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText("RULE · 45° SET SQUARE · DIVIDER COMPASS", 320, 305);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        metalness: 0.72,
        roughness: 0.36,
      })
    );
  }

  function createFormulaCardMaterial() {
    const canvas = makeCanvas(512, 340);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ebe6d9";
    ctx.fillRect(0, 0, 512, 340);

    // Subtle lined engineering pad grid lines
    ctx.strokeStyle = "rgba(95, 122, 156, 0.18)";
    ctx.lineWidth = 1;
    for (let y = 52; y < 320; y += 34) {
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(490, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "#364152";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 320);

    ctx.fillStyle = "#182336";
    ctx.fillRect(10, 10, 492, 42);
    ctx.fillStyle = "#f2ebe0";
    ctx.font = '700 17px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText("FE LAB BENCH NOTES // FORMULAS", 26, 36);

    ctx.fillStyle = "#1e2633";
    ctx.font = '700 22px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText("Eph = hc / λ = 1239.84 / λ (eV)", 28, 108);
    ctx.fillText("λc  = hc / Eg = 1239.84 / Eg (nm)", 28, 152);
    ctx.fillStyle = "#8a2924";
    ctx.font = '700 20px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText("Absorption Check: Eph >= Eg", 28, 206);
    ctx.fillStyle = "#374457";
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("CdS 2.42 eV -> λc ≈ 512.3 nm (Green)", 28, 256);
    ctx.fillText("Keep optics & workspace aligned cleanly.", 28, 294);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        color: 0xb0aba1,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.05,
      })
    );
  }

  function createEvaluationSheetMaterial(onLoaded) {
    const loader = new THREE.TextureLoader();
    const tex = loader.load("/assets/xie_project_evaluation_sheet_a4.png", () => {
      if (typeof onLoaded === "function") onLoaded();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    trackTexture(tex);

    return trackMaterial(
      new THREE.MeshLambertMaterial({
        map: tex,
        color: 0xd8d4cc,
      })
    );
  }

  function createSpecimenRackPlaqueMaterial({
    formula = "CdS",
    bandGapEv = 2.42,
    classification = "DIRECT",
    dark = true,
    accentHex = "#e2ad56",
  }) {
    const w = 512;
    const h = 192;
    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = dark ? "#141921" : "#c8d0da";
    ctx.fillRect(0, 0, w, h);

    const rand = seededRand(formula.charCodeAt(0) * 53 + Math.round(bandGapEv * 100));
    for (let i = 0; i < 420; i++) {
      const y = rand() * h;
      const lum = dark ? 24 + Math.floor(rand() * 14) : 178 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 7}, 0.24)`;
      ctx.fillRect(0, y, w, 1);
    }

    // Engraved perimeter frame & accent rail
    ctx.strokeStyle = dark ? "#556377" : "#4b5566";
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = accentHex;
    ctx.fillRect(16, 18, 11, h - 36);

    // Top-right corner mounting rivets
    for (const [rx, ry] of [
      [w - 22, 22],
      [w - 22, h - 22],
    ]) {
      ctx.fillStyle = dark ? "#728196" : "#454e5d";
      ctx.beginPath();
      ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    // Row 1: Material Formula (big crisp readable symbol)
    ctx.fillStyle = dark ? "#f4f7fb" : "#0e1319";
    ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(formula, 42, 62);

    // Row 2: Band Gap eV value
    ctx.fillStyle = dark ? accentHex : "#1b365d";
    ctx.font = '700 38px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText(`${bandGapEv.toFixed(2)} eV`, 42, 118);

    // Row 3: Classification badge bar
    ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(18,24,33,0.10)";
    ctx.fillRect(42, 144, 240, 32);
    ctx.fillStyle = dark ? "#d8e1ed" : "#151b23";
    ctx.font = '700 22px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    ctx.fillText(classification, 52, 160);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;

    return trackMaterial(
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.44,
        metalness: 0.70,
        envMapIntensity: 0.55,
      })
    );
  }

  function createSolvayPhotoMaterial(onLoaded) {
    const loader = new THREE.TextureLoader();
    const tex = loader.load("/assets/solvay_1927.jpg", () => {
      if (typeof onLoaded === "function") onLoaded();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    trackTexture(tex);

    return trackMaterial(
      new THREE.MeshLambertMaterial({
        map: tex,
        color: 0xf0ede6,
      })
    );
  }

  function createChalkboardMaterial() {
    const w = 1024;
    const h = 512;
    const rand = seededRand(1927);
    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext("2d");

    // Matte slate-green chalkboard with subtle chalk dust wash
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#15251f");
    bg.addColorStop(0.5, "#192b24");
    bg.addColorStop(1, "#12211b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 3600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const alpha = (0.012 + rand() * 0.028).toFixed(3);
      ctx.fillStyle = `rgba(218, 228, 222, ${alpha})`;
      ctx.fillRect(x, y, 8 + rand() * 44, 3 + rand() * 14);
    }

    // Chalk title
    ctx.fillStyle = "rgba(235, 240, 232, 0.88)";
    ctx.font = '700 28px "Marker Felt", "Comic Sans MS", -apple-system, sans-serif';
    ctx.fillText("SEMICONDUCTOR ABSORPTION THRESHOLD", 48, 56);
    ctx.strokeStyle = "rgba(230, 236, 228, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(48, 72);
    ctx.lineTo(590, 74);
    ctx.stroke();

    // Left diagram: Conduction Band Ec & Valence Band Ev
    const bx1 = 150;
    const bx2 = 500;
    const ecY = 175;
    const evY = 365;

    ctx.strokeStyle = "rgba(240, 244, 236, 0.86)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx1, ecY);
    ctx.lineTo(bx2, ecY);
    ctx.moveTo(bx1, evY);
    ctx.lineTo(bx2, evY);
    ctx.stroke();

    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = "rgba(205, 220, 210, 0.45)";
    ctx.beginPath();
    ctx.moveTo(bx1, ecY - 62);
    ctx.lineTo(bx2, ecY - 62);
    ctx.moveTo(bx1, evY + 62);
    ctx.lineTo(bx2, evY + 62);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(236, 242, 235, 0.90)";
    ctx.font = '700 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("Conduction Band", bx1 + 14, ecY - 24);
    ctx.fillText("Valence Band", bx1 + 14, evY + 34);

    ctx.font = '700 28px Menlo, monospace';
    ctx.fillText("Ec", bx2 + 16, ecY + 8);
    ctx.fillText("Ev", bx2 + 16, evY + 8);

    // Eg double arrow
    const gx = bx2 - 54;
    ctx.strokeStyle = "rgba(244, 218, 138, 0.88)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, ecY + 10);
    ctx.lineTo(gx, evY - 10);
    ctx.stroke();
    ctx.fillStyle = "rgba(244, 218, 138, 0.92)";
    ctx.font = '700 28px Menlo, monospace';
    ctx.fillText("Eg", gx - 54, (ecY + evY) / 2 + 8);

    // Photon wavy arrow + upward transition arrow
    ctx.strokeStyle = "rgba(162, 224, 255, 0.88)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 60; x <= 250; x += 4) {
      const y = (ecY + evY) / 2 + Math.sin((x - 60) * 0.14) * 11;
      if (x === 60) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const ax = 278;
    ctx.strokeStyle = "rgba(245, 248, 240, 0.92)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax, evY - 8);
    ctx.lineTo(ax, ecY + 12);
    ctx.moveTo(ax - 11, ecY + 26);
    ctx.lineTo(ax, ecY + 10);
    ctx.lineTo(ax + 11, ecY + 26);
    ctx.stroke();

    // Right column chalk equations (strictly professor-approved scope only)
    ctx.fillStyle = "rgba(238, 243, 236, 0.90)";
    ctx.font = '700 30px Menlo, Consolas, monospace';
    ctx.fillText("Eph = 1239.84 / λ", 605, 196);
    ctx.fillText("λc  = 1239.84 / Eg", 605, 266);

    ctx.fillStyle = "rgba(244, 218, 138, 0.92)";
    ctx.font = '700 25px Menlo, Consolas, monospace';
    ctx.fillText("Eligible: Eph >= Eg", 605, 346);
    ctx.fillStyle = "rgba(205, 220, 212, 0.78)";
    ctx.font = '600 20px -apple-system, sans-serif';
    ctx.fillText("(λ in nm · Eg, Eph in eV)", 605, 392);

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    return trackMaterial(new THREE.MeshLambertMaterial({ map }));
  }

  function createLabClockFaceMaterial() {
    const size = 512;
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext("2d");
    const c = size / 2;

    ctx.fillStyle = "#ebe7dc";
    ctx.beginPath();
    ctx.arc(c, c, c - 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#222934";
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let m = 0; m < 60; m++) {
      const ang = (m / 60) * Math.PI * 2 - Math.PI / 2;
      const major = m % 5 === 0;
      const rOuter = c - 26;
      const rInner = major ? c - 54 : c - 38;
      ctx.strokeStyle = major ? "#161b22" : "#5d6675";
      ctx.lineWidth = major ? 6 : 2.5;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(ang) * rInner, c + Math.sin(ang) * rInner);
      ctx.lineTo(c + Math.cos(ang) * rOuter, c + Math.sin(ang) * rOuter);
      ctx.stroke();
    }

    ctx.fillStyle = "#161b22";
    ctx.font = '700 32px -apple-system, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("12", c, 94);
    ctx.fillText("3", size - 92, c);
    ctx.fillText("6", c, size - 92);
    ctx.fillText("9", 92, c);

    ctx.fillStyle = "#4d5869";
    ctx.font = '700 18px Menlo, monospace';
    ctx.fillText("XIE LAB // 300 K", c, 168);

    // Crisp decorative hands set at 10:10
    ctx.lineCap = "round";
    ctx.strokeStyle = "#161b22";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c - 78, c - 46);
    ctx.stroke();

    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + 112, c - 64);
    ctx.stroke();

    ctx.strokeStyle = "#b03a2e";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(c, c + 24);
    ctx.lineTo(c + 34, c - 138);
    ctx.stroke();

    ctx.fillStyle = "#161b22";
    ctx.beginPath();
    ctx.arc(c, c, 12, 0, Math.PI * 2);
    ctx.fill();

    const map = trackTexture(configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }));
    return trackMaterial(new THREE.MeshLambertMaterial({ map }));
  }

  return {
    getMaterial,
    getWaferMaterial,
    createNameplateMaterial,
    createSpecimenRackPlaqueMaterial,
    createSteelRulerMaterial,
    createGeometryBoxLidMaterial,
    createFormulaCardMaterial,
    createEvaluationSheetMaterial,
    createSolvayPhotoMaterial,
    createChalkboardMaterial,
    createLabClockFaceMaterial,
    dispose,
  };
}
