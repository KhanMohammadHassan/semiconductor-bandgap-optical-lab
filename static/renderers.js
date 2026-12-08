/**
 * HTML5 Canvas renderers for the Energy-Band Diagram and Stacked Spectra.
 *
 * Strictly consumes authoritative simulation JSON from the Python backend.
 * Zero physics equations are evaluated here.
 *
 * M4A updates:
 *   - Monochrome instrument frame & transition graphics (photon retains optical wavelength color)
 *   - Strict geometric clamping on Energy-Band Diagram for extreme cases (e.g. Ge 0.66 eV at 200 nm)
 *   - Collision-aware Spectrum cutoff/selected-wavelength/suppressed label placement
 *   - Cached barRect in CSS pixels for direct pointer interaction on Incident Spectrum
 */

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const targetW = Math.floor(width * dpr);
  const targetH = Math.floor(height * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function visibleWavelengthToRgb(wavelengthNm, visMin = 380, visMax = 750) {
  const w = Math.max(visMin, Math.min(visMax, wavelengthNm));
  let r = 0;
  let g = 0;
  let b = 0;

  if (w >= 380 && w < 440) {
    r = -(w - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (w >= 440 && w < 490) {
    r = 0;
    g = (w - 440) / (490 - 440);
    b = 1;
  } else if (w >= 490 && w < 510) {
    r = 0;
    g = 1;
    b = -(w - 510) / (510 - 490);
  } else if (w >= 510 && w < 580) {
    r = (w - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (w >= 580 && w < 645) {
    r = 1;
    g = -(w - 645) / (645 - 580);
    b = 0;
  } else if (w >= 645 && w <= 750) {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (w >= 380 && w < 420) {
    factor = 0.35 + (0.65 * (w - 380)) / (420 - 380);
  } else if (w > 700 && w <= 750) {
    factor = 0.35 + (0.65 * (750 - w)) / (750 - 700);
  }

  const to255 = (c) => Math.round(255 * Math.pow(Math.max(0, c * factor), 0.85));
  return `rgb(${to255(r)}, ${to255(g)}, ${to255(b)})`;
}

function photonVisualColor(sim) {
  if (!sim) {
    return "#cfd8e4";
  }
  const region = sim.spectral_region;
  if (region === "ultraviolet") {
    return "#a68cff";
  }
  if (region === "visible") {
    const visRange = sim.spectral_ranges?.spectral_regions_nm?.visible || [380, 750];
    return visibleWavelengthToRgb(sim.selected_wavelength_nm, visRange[0], visRange[1]);
  }
  return "#cf6355";
}

function drawArrowHead(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.45);
  ctx.lineTo(-size, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class BandDiagramRenderer {
  constructor() {
    this.hitRegions = [];
  }

  hitTest(cssX, cssY) {
    for (const region of this.hitRegions) {
      const { x, y, width, height } = region.rect;
      if (cssX >= x && cssX <= x + width && cssY >= y && cssY <= y + height) {
        return region;
      }
    }
    return null;
  }

  draw(canvas, sim, animPhase, options = {}) {
    const { ctx, width, height } = setupCanvas(canvas);
    this.hitRegions = [];
    ctx.fillStyle = "#0b0e13";
    ctx.fillRect(0, 0, width, height);

    if (!sim) {
      ctx.fillStyle = "#748091";
      ctx.font = "12px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText("AWAITING BACKEND PHYSICS DATA", width / 2, height / 2);
      return;
    }

    const compactW = width < 680;
    const padX = Math.max(18, width * 0.042);
    const slabLeft = Math.max(compactW ? 124 : 135, width * 0.25);
    const slabRight = Math.min(width - (compactW ? 92 : 96), width * (compactW ? 0.76 : 0.78));
    const slabWidth = Math.max(170, slabRight - slabLeft);
    const slabCenterX = slabLeft + slabWidth / 2;

    const topMargin = 20;
    const bottomMargin = 18;
    const diagramHeight = Math.max(170, height - topMargin - bottomMargin);

    // Visual band-gap spacing scaled smoothly from Eg (0.5..9.0 eV) solely for legibility
    const egNorm = Math.max(0, Math.min(1, (sim.band_gap_ev - 0.5) / 8.5));
    const gapHeight = Math.round(diagramHeight * (0.22 + egNorm * 0.34));
    const bandBlockHeight = Math.max(46, Math.floor((diagramHeight - gapHeight) / 2));

    const ecBottom = topMargin + bandBlockHeight;
    const evTop = ecBottom + gapHeight;
    const evBottom = evTop + bandBlockHeight;

    // 1. Monochrome Conduction Band region (Ec)
    const cbGrad = ctx.createLinearGradient(0, topMargin, 0, ecBottom);
    cbGrad.addColorStop(0, "rgba(210, 220, 232, 0.04)");
    cbGrad.addColorStop(1, "rgba(210, 220, 232, 0.16)");
    ctx.fillStyle = cbGrad;
    ctx.fillRect(slabLeft, topMargin, slabWidth, bandBlockHeight);

    ctx.strokeStyle = "#d5dde8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(slabLeft, ecBottom);
    ctx.lineTo(slabRight, ecBottom);
    ctx.stroke();

    // 2. Monochrome Valence Band region (Ev)
    const vbGrad = ctx.createLinearGradient(0, evTop, 0, evBottom);
    vbGrad.addColorStop(0, "rgba(148, 163, 184, 0.20)");
    vbGrad.addColorStop(1, "rgba(148, 163, 184, 0.04)");
    ctx.fillStyle = vbGrad;
    ctx.fillRect(slabLeft, evTop, slabWidth, bandBlockHeight);

    ctx.strokeStyle = "#8d99aa";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(slabLeft, evTop);
    ctx.lineTo(slabRight, evTop);
    ctx.stroke();

    // Vertical chamber slab boundaries
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(slabLeft, topMargin);
    ctx.lineTo(slabLeft, evBottom);
    ctx.moveTo(slabRight, topMargin);
    ctx.lineTo(slabRight, evBottom);
    ctx.stroke();
    ctx.setLineDash([]);

    // Band Labels
    ctx.textAlign = "left";
    ctx.fillStyle = "#dce3ec";
    ctx.font = "600 11.5px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Conduction Band", slabLeft + 10, topMargin + 16);
    ctx.fillStyle = "#e6edf6";
    ctx.font = "600 12px ui-monospace, Menlo, monospace";
    ctx.fillText("Ec", slabRight + 10, ecBottom + 4);

    ctx.fillStyle = "#b5c0cf";
    ctx.font = "600 11.5px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Valence Band (Occupied States)", slabLeft + 10, evBottom - 9);
    ctx.fillStyle = "#9aa6b8";
    ctx.font = "600 12px ui-monospace, Menlo, monospace";
    ctx.fillText("Ev", slabRight + 10, evTop + 4);

    // Band-Gap Bracket on right edge of slab
    const bracketX = slabRight - 14;
    ctx.strokeStyle = "#697587";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(bracketX, ecBottom + 4);
    ctx.lineTo(bracketX, evTop - 4);
    ctx.stroke();
    drawArrowHead(ctx, bracketX, ecBottom + 3, -Math.PI / 2, 6, "#697587");
    drawArrowHead(ctx, bracketX, evTop - 3, Math.PI / 2, 6, "#697587");

    const egText = `Eg = ${sim.band_gap_ev.toFixed(2)} eV`;
    ctx.font = "600 11px ui-monospace, Menlo, monospace";
    const egTextW = ctx.measureText(egText).width + 10;
    const egLabelY = Math.max(
      ecBottom + 14,
      Math.min(evTop - 10, ecBottom + Math.min(24, gapHeight * 0.28))
    );
    const egBoxLeft = bracketX - 8 - egTextW;
    const egBoxTop = egLabelY - 10;
    const egBoxBottom = egBoxTop + 15;
    ctx.fillStyle = "rgba(11, 14, 19, 0.92)";
    ctx.fillRect(egBoxLeft, egBoxTop, egTextW, 15);
    ctx.fillStyle = "#dbe3ee";
    ctx.textAlign = "right";
    ctx.fillText(egText, bracketX - 10, egLabelY + 1);

    // 3. Absorption Eligibility & Photon Animation
    const eligible = sim.absorption_eligible;

    // 4. Incident Photon & Transition / Transmission Visualization
    const pColor = photonVisualColor(sim);
    const waveY = (ecBottom + evTop) / 2;
    const t = animPhase % 1;

    if (eligible) {
      const arrowX = slabLeft + slabWidth * (slabWidth < 310 ? 0.20 : 0.29);
      const absorbX = Math.max(padX + 42, arrowX - 22);
      const startX = padX;
      const pulseX = Math.max(startX, Math.min(absorbX, startX + t * (absorbX - startX)));

      ctx.strokeStyle = pColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = startX; x <= absorbX; x += 2) {
        const y = waveY + Math.sin((x - startX) * 0.12 - animPhase * Math.PI * 4) * 5.5;
        if (x === startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      drawArrowHead(ctx, absorbX, waveY, 0, 7, pColor);

      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.arc(pulseX, waveY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e8edf4";
      ctx.font = "600 11px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`Eph = ${sim.photon_energy_ev.toFixed(2)} eV`, startX, Math.max(topMargin + 12, waveY - 15));
      ctx.fillStyle = "#94a3b8";
      ctx.font = "10.5px ui-monospace, Menlo, monospace";
      const wlFmt = Number.isInteger(sim.selected_wavelength_nm)
        ? sim.selected_wavelength_nm
        : sim.selected_wavelength_nm.toFixed(1);
      ctx.fillText(`λ = ${wlFmt} nm`, startX, Math.min(height - 10, waveY + 21));

      // Clamped upward electron transition arrow (Ev -> Ec)
      // Strictly clamped inside [topMargin + 26, ecBottom - 2] so extreme ratios
      // (such as Ge 0.66 eV at 200 nm, Eph = 6.1992 eV) never leave the canvas or hit labels.
      const ratio = Math.min(1.8, Math.max(1.0, sim.photon_energy_ev / sim.band_gap_ev));
      const minSafeTargetY = topMargin + 26;
      const maxSafeReach = Math.max(6, ecBottom - minSafeTargetY);
      const excessReach = Math.min(maxSafeReach, (ratio - 1.0) * (maxSafeReach * 0.95));
      const targetY = Math.max(minSafeTargetY, Math.min(ecBottom - 2, ecBottom - excessReach));
      const originY = Math.min(evBottom - 24, evTop + 9);

      // Valence vacancy hole ring
      ctx.strokeStyle = "#9aa6b8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(arrowX, originY, 5, 0, Math.PI * 2);
      ctx.stroke();

      // Upward transition shaft (monochrome luminous silver-white)
      ctx.strokeStyle = "#eef3fa";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(arrowX, originY - 5);
      ctx.lineTo(arrowX, Math.min(originY - 6, targetY + 4));
      ctx.stroke();
      drawArrowHead(ctx, arrowX, targetY, -Math.PI / 2, 8.5, "#eef3fa");

      // Animated excited electron ascending from Ev to targetY
      const electronY = Math.max(targetY, Math.min(originY, originY - t * (originY - targetY)));
      ctx.fillStyle = "#f1f5f9";
      ctx.beginPath();
      ctx.arc(arrowX, electronY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b0d10";
      ctx.font = "700 8px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText("e-", arrowX, electronY + 2.5);

      const excitedText = "e- excited";
      ctx.font = "600 10.5px ui-monospace, Menlo, monospace";
      const excitedW = ctx.measureText(excitedText).width + 8;
      const excitedX = arrowX + 10;
      let excitedLabelY = Math.max(ecBottom + 14, Math.min(evTop - 8, (ecBottom + evTop) / 2 + 4));

      const overlapsHoriz = excitedX + excitedW + 4 > egBoxLeft;
      const overlapsVert = excitedLabelY - 10 < egBoxBottom + 3 && excitedLabelY + 4 > egBoxTop - 2;
      if (overlapsHoriz && overlapsVert) {
        if (egBoxBottom + 13 <= evTop - 7) {
          excitedLabelY = egBoxBottom + 13;
        } else {
          // Place inside the conduction band beside the upper transition tip when vertical gap is tight
          excitedLabelY = Math.max(topMargin + 31, ecBottom - 8);
        }
      }

      ctx.fillStyle = "rgba(11, 14, 19, 0.88)";
      ctx.fillRect(excitedX - 3, excitedLabelY - 10, excitedW, 14);
      ctx.textAlign = "left";
      ctx.fillStyle = "#dce3ec";
      ctx.fillText(excitedText, excitedX, excitedLabelY);
    } else {
      // Below-gap photon passes straight through without modeled electron transition
      const startX = padX;
      const endX = width - padX;
      const pulseX = Math.max(startX, Math.min(endX, startX + t * (endX - startX)));

      ctx.strokeStyle = pColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      for (let x = startX; x <= endX; x += 2) {
        const y = waveY + Math.sin((x - startX) * 0.09 - animPhase * Math.PI * 4) * 5;
        if (x === startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowHead(ctx, endX, waveY, 0, 7, pColor);

      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.arc(pulseX, waveY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Static resting electron in valence band (no transition animated)
      ctx.fillStyle = "#8d99aa";
      ctx.beginPath();
      ctx.arc(slabCenterX, Math.min(evBottom - 24, evTop + 12), 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = "left";
      ctx.fillStyle = "#e8edf4";
      ctx.font = "600 11px ui-monospace, Menlo, monospace";
      ctx.fillText(`Eph = ${sim.photon_energy_ev.toFixed(2)} eV < Eg`, startX, Math.max(topMargin + 12, waveY - 15));

      const compact = width < 680;
      const gapCenterX = slabLeft + slabWidth * (compact ? 0.44 : 0.48);
      ctx.textAlign = "center";
      ctx.fillStyle = "#9aa6b8";
      ctx.font = compact
        ? "600 10px ui-monospace, Menlo, monospace"
        : "600 10.5px ui-monospace, Menlo, monospace";
      const transitionNote = compact
        ? "No band-to-band transition"
        : "No band-to-band transition (Eph < Eg)";
      ctx.fillText(transitionNote, gapCenterX, Math.min(evTop - 6, waveY + 21));

      ctx.textAlign = "right";
      ctx.fillStyle = "#8a97a8";
      ctx.font = compact
        ? "10px ui-monospace, Menlo, monospace"
        : "10.5px ui-monospace, Menlo, monospace";
      const passNote = compact ? "Passes through" : "Passes through unabsorbed";
      const passY = compact
        ? Math.max(topMargin + 12, waveY - 15)
        : Math.min(height - 10, waveY + 21);
      ctx.fillText(passNote, endX, passY);
    }

    // Register clickable/inspectable regions (priority: specific boxes first)
    const photonX = Math.max(6, padX - 8);
    const photonW = Math.max(70, slabLeft - photonX - 2);
    const gapH = Math.max(24, evTop - ecBottom);
    this.hitRegions = [
      {
        id: "band_gap",
        label: "Band Gap (Eg) — Click to inspect",
        rect: {
          x: Math.max(slabLeft + 8, egBoxLeft - 6),
          y: ecBottom + 2,
          width: Math.max(48, slabRight + 20 - Math.max(slabLeft + 8, egBoxLeft - 6)),
          height: Math.max(20, gapH - 4),
        },
      },
      {
        id: "electron_transition",
        label: "Electron Transition — Click to inspect",
        rect: {
          x: slabLeft + 4,
          y: ecBottom + 2,
          width: Math.max(60, egBoxLeft - slabLeft - 12),
          height: Math.max(20, gapH - 4),
        },
      },
      {
        id: "incident_photon",
        label: "Incident Photon (Eph) — Click to inspect",
        rect: {
          x: photonX,
          y: Math.max(4, waveY - 28),
          width: photonW,
          height: Math.min(height - 8, 56),
        },
      },
      {
        id: "conduction_band",
        label: "Conduction Band (Ec) — Click to inspect",
        rect: {
          x: slabLeft,
          y: topMargin,
          width: slabWidth,
          height: bandBlockHeight,
        },
      },
      {
        id: "valence_band",
        label: "Valence Band (Ev) — Click to inspect",
        rect: {
          x: slabLeft,
          y: evTop,
          width: slabWidth,
          height: bandBlockHeight,
        },
      },
    ];

    const hoverId = options.hoverRegionId || null;
    if (hoverId) {
      const target = this.hitRegions.find((r) => r.id === hoverId);
      if (target) {
        const { x, y, width: rw, height: rh } = target.rect;
        ctx.save();
        ctx.fillStyle = "rgba(214, 161, 79, 0.08)";
        ctx.fillRect(x, y, rw, rh);
        ctx.strokeStyle = "rgba(232, 178, 92, 0.72)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
        ctx.restore();
      }
    }
  }
}

export class SpectrumRenderer {
  constructor() {
    this.barRect = null;
    this.hitRegions = [];
    this.domain = [200, 2000];
    this._cachedSpecGrad = null;
    this._cachedGradKey = "";
    this._cachedVisGrad = null;
    this._cachedVisKey = "";
  }

  hitTest(cssX, cssY) {
    for (const region of this.hitRegions) {
      const { x, y, width, height } = region.rect;
      if (cssX >= x && cssX <= x + width && cssY >= y && cssY <= y + height) {
        return region;
      }
    }
    return null;
  }

  _wlToX(wl, minWl, maxWl, leftX, plotW) {
    const ratio = (wl - minWl) / (maxWl - minWl);
    return leftX + Math.max(0, Math.min(1, ratio)) * plotW;
  }

  wavelengthFromCssX(cssX) {
    if (!this.barRect || this.barRect.width <= 0) return null;
    const [minWl, maxWl] = this.domain;
    const raw = minWl + ((cssX - this.barRect.x) / this.barRect.width) * (maxWl - minWl);
    return Math.max(minWl, Math.min(maxWl, Math.round(raw)));
  }

  isPointInIncidentBar(cssX, cssY) {
    if (!this.barRect) return false;
    const { x, y, width, height } = this.barRect;
    return cssX >= x - 8 && cssX <= x + width + 8 && cssY >= y - 10 && cssY <= y + height + 10;
  }

  _getSpectrumGradient(ctx, leftX, plotW, minWl, maxWl, regions) {
    const key = `${leftX}:${plotW}:${minWl}:${maxWl}:${JSON.stringify(regions)}`;
    if (this._cachedSpecGrad && this._cachedGradKey === key) {
      return this._cachedSpecGrad;
    }

    const grad = ctx.createLinearGradient(leftX, 0, leftX + plotW, 0);
    const uv = regions?.ultraviolet;
    const vis = regions?.visible;
    const ir = regions?.infrared_swir;

    const stopFor = (wl) => Math.max(0, Math.min(1, (wl - minWl) / (maxWl - minWl)));

    if (uv) {
      grad.addColorStop(stopFor(uv[0]), "#281e45");
      grad.addColorStop(stopFor(uv[1]), "#4c2c85");
    }
    if (vis) {
      const [vMin, vMax] = vis;
      const steps = [380, 420, 460, 495, 530, 570, 600, 645, 700, 750];
      for (const s of steps) {
        if (s >= vMin && s <= vMax) {
          grad.addColorStop(stopFor(s), visibleWavelengthToRgb(s, vMin, vMax));
        }
      }
    }
    if (ir) {
      grad.addColorStop(stopFor(ir[0]), "#821818");
      grad.addColorStop(Math.min(1, stopFor(ir[0]) + 0.08), "#471b1e");
      grad.addColorStop(stopFor(ir[1]), "#1e171b");
    }
    this._cachedSpecGrad = grad;
    this._cachedGradKey = key;
    return grad;
  }

  _getVisibleGradient(ctx, leftX, plotW, vMin = 380, vMax = 750) {
    const key = `${leftX}:${plotW}:${vMin}:${vMax}`;
    if (this._cachedVisGrad && this._cachedVisKey === key) {
      return this._cachedVisGrad;
    }
    const grad = ctx.createLinearGradient(leftX, 0, leftX + plotW, 0);
    const count = 18;
    for (let i = 0; i <= count; i++) {
      const frac = i / count;
      const wl = vMin + frac * (vMax - vMin);
      grad.addColorStop(frac, visibleWavelengthToRgb(wl, vMin, vMax));
    }
    this._cachedVisGrad = grad;
    this._cachedVisKey = key;
    return grad;
  }

  _drawRegionHeaders(ctx, regions, minWl, maxWl, leftX, plotW, headerY, barTopY, barBottomY) {
    ctx.font = "600 9.5px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    if (regions.ultraviolet) {
      const x1 = this._wlToX(regions.ultraviolet[0], minWl, maxWl, leftX, plotW);
      const x2 = this._wlToX(regions.ultraviolet[1], minWl, maxWl, leftX, plotW);
      const uvW = x2 - x1;
      ctx.fillStyle = "#958aa8";
      ctx.fillText(uvW < 82 ? "UV" : "UV (200–380)", (x1 + x2) / 2, headerY);
      ctx.strokeStyle = "#262d39";
      ctx.beginPath();
      ctx.moveTo(x2, barTopY);
      ctx.lineTo(x2, barBottomY);
      ctx.stroke();
    }
    if (regions.visible) {
      const x1 = this._wlToX(regions.visible[0], minWl, maxWl, leftX, plotW);
      const x2 = this._wlToX(regions.visible[1], minWl, maxWl, leftX, plotW);
      const visW = x2 - x1;
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(visW < 142 ? "Visible" : "Visible (380–750 nm)", (x1 + x2) / 2, headerY);
      ctx.strokeStyle = "#262d39";
      ctx.beginPath();
      ctx.moveTo(x2, barTopY);
      ctx.lineTo(x2, barBottomY);
      ctx.stroke();
    }
    if (regions.infrared_swir) {
      const x1 = this._wlToX(regions.infrared_swir[0], minWl, maxWl, leftX, plotW);
      const x2 = this._wlToX(regions.infrared_swir[1], minWl, maxWl, leftX, plotW);
      const irW = x2 - x1;
      ctx.fillStyle = "#9e7c7c";
      ctx.fillText(irW < 200 ? "IR / SWIR" : "Infrared / SWIR (750–2000 nm)", (x1 + x2) / 2, headerY);
    }
  }

  _drawRuler(ctx, ticks, minWl, maxWl, leftX, plotW, baseLineY, axisY, wideUi) {
    ctx.strokeStyle = "#343e4e";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, baseLineY);
    ctx.lineTo(leftX + plotW, baseLineY);
    if (wideUi && maxWl - minWl > 600) {
      for (let minor = 300; minor < maxWl; minor += 100) {
        if (minor <= minWl) continue;
        const mx = this._wlToX(minor, minWl, maxWl, leftX, plotW);
        ctx.moveTo(mx, baseLineY);
        ctx.lineTo(mx, baseLineY + 3);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = "#5c687a";
    ctx.fillStyle = "#a4b0c0";
    ctx.font = "9.5px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";

    for (const tick of ticks) {
      if (tick < minWl || tick > maxWl) continue;
      const tx = this._wlToX(tick, minWl, maxWl, leftX, plotW);
      ctx.beginPath();
      ctx.moveTo(tx, baseLineY - 1);
      ctx.lineTo(tx, baseLineY + (wideUi ? 6 : 4));
      ctx.stroke();
      ctx.fillText(`${tick}`, tx, axisY);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = "#7d899b";
    ctx.fillText("Wavelength (nm)", leftX - 14, axisY);
  }

  _formatWl(wl) {
    return Number.isInteger(wl) ? `${wl} nm` : `${wl.toFixed(1)} nm`;
  }

  _formatK(k) {
    if (!Number.isFinite(k)) return "--";
    if (k === 0) return "0";
    if (Math.abs(k) >= 0.01 && Math.abs(k) < 100) return k.toFixed(3);
    return k.toExponential(2);
  }

  _findNearestPoint(wls, ks, targetWl) {
    let lo = 0;
    let hi = wls.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (wls[mid] < targetWl) lo = mid + 1;
      else hi = mid;
    }
    let idx = lo;
    if (lo > 0 && Math.abs(wls[lo - 1] - targetWl) < Math.abs(wls[lo] - targetWl)) {
      idx = lo - 1;
    }
    return { wl: wls[idx], k: ks[idx] };
  }

  draw(canvas, sim, options = {}) {
    const { ctx, width, height } = setupCanvas(canvas);
    this.hitRegions = [];
    ctx.fillStyle = "#0b0e13";
    ctx.fillRect(0, 0, width, height);

    if (!sim || !sim.spectral_ranges) {
      this.barRect = null;
      ctx.fillStyle = "#748091";
      ctx.font = "12px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText("AWAITING SPECTRAL CLASSIFICATION", width / 2, height / 2);
      return;
    }

    const viewMode = options.viewMode || "bandgap";
    if (viewMode === "published") {
      this._drawPublishedData(ctx, width, height, sim, options);
    } else if (viewMode === "atomic") {
      this._drawAtomicContrast(ctx, width, height, sim, options);
    } else {
      this._drawBandGapModel(ctx, width, height, sim, options);
    }

    const hoverId = options.hoverRegionId || null;
    if (hoverId) {
      const region = this.hitRegions.find((r) => r.id === hoverId);
      if (region) {
        const { x, y, width: rw, height: rh } = region.rect;
        ctx.save();
        ctx.strokeStyle = "rgba(232, 178, 92, 0.78)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
        ctx.restore();
      }
    }
  }

  _drawBandGapModel(ctx, width, height, sim, options) {
    const ranges = sim.spectral_ranges;
    const [minWl, maxWl] = ranges.plotting_domain_nm;
    this.domain = [minWl, maxWl];
    const regions = ranges.spectral_regions_nm;

    const wideUi = height >= 165;
    const compactX = width < 680;
    const leftX = compactX ? 128 : 162;
    const rightPad = compactX ? 18 : 30;
    const plotW = Math.max(220, width - leftX - rightPad);

    const barH = wideUi ? Math.round(Math.min(40, Math.max(26, height * 0.20))) : 20;
    const bar1Y = wideUi ? Math.round(Math.max(40, height * 0.22)) : 33;
    const barGap = wideUi ? Math.round(Math.max(24, Math.min(34, height * 0.14))) : 18;
    const bar2Y = bar1Y + barH + barGap;
    const headerY = wideUi ? 14 : 11;

    this.barRect = { x: leftX, y: bar1Y, width: plotW, height: barH };

    this._drawRegionHeaders(ctx, regions, minWl, maxWl, leftX, plotW, headerY, bar1Y - 3, bar2Y + barH + 4);

    // Row Labels
    ctx.textAlign = "right";
    ctx.fillStyle = "#e8edf4";
    ctx.font = "600 11px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Incident Spectrum", leftX - 12, bar1Y + barH * 0.44);
    ctx.fillStyle = "#748091";
    ctx.font = "9.5px ui-monospace, Menlo, monospace";
    ctx.fillText("Click / Drag Input", leftX - 12, bar1Y + barH * 0.44 + 12);

    ctx.fillStyle = "#e8edf4";
    ctx.font = "600 11px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Idealized Output", leftX - 12, bar2Y + barH * 0.44);
    ctx.fillStyle = "#8a96a8";
    ctx.font = "9.5px ui-monospace, Menlo, monospace";
    ctx.fillText("Threshold Model", leftX - 12, bar2Y + barH * 0.44 + 12);

    // Spectrum 1: Full Incident Broadband Spectrum
    const specGrad = this._getSpectrumGradient(ctx, leftX, plotW, minWl, maxWl, regions);
    ctx.fillStyle = specGrad;
    ctx.fillRect(leftX, bar1Y, plotW, barH);
    ctx.strokeStyle = options.isDragging ? "#d5dde8" : "#3a4454";
    ctx.lineWidth = options.isDragging ? 1.5 : 1;
    ctx.strokeRect(leftX, bar1Y, plotW, barH);

    // Spectrum 2: Non-destructive natural optical dimming (no harsh hatch deletion)
    ctx.fillStyle = specGrad;
    ctx.fillRect(leftX, bar2Y, plotW, barH);

    const eligibleRange = ranges.absorption_eligible_range_nm;
    const selX = this._wlToX(sim.selected_wavelength_nm, minWl, maxWl, leftX, plotW);
    const cutoffPos = ranges.cutoff_position;

    let eligibleSpan = null;
    if (eligibleRange) {
      const ex1 = this._wlToX(eligibleRange[0], minWl, maxWl, leftX, plotW);
      const ex2 = this._wlToX(eligibleRange[1], minWl, maxWl, leftX, plotW);
      const ew = Math.max(0, ex2 - ex1);
      if (ew > 0) {
        eligibleSpan = [ex1, ex2];
        const cx = cutoffPos === "within_range" ? this._wlToX(sim.cutoff_wavelength_nm, minWl, maxWl, leftX, plotW) : ex2;
        const softHalf = cutoffPos === "within_range" ? Math.min(12, Math.max(5, ew * 0.14)) : 0;

        ctx.save();
        ctx.beginPath();
        ctx.rect(leftX, bar2Y, plotW, barH);
        ctx.clip();

        // Preserve muted spectral colors underneath subtle threshold dimming veil
        const veilRight = Math.min(leftX + plotW, cx + softHalf);
        const veilGrad = ctx.createLinearGradient(ex1, 0, Math.max(ex1 + 1, veilRight), 0);
        const solidFrac = Math.max(0, Math.min(0.99, (Math.max(ex1, cx - softHalf) - ex1) / Math.max(1, veilRight - ex1)));
        veilGrad.addColorStop(0, "rgba(8, 11, 16, 0.72)");
        veilGrad.addColorStop(solidFrac, "rgba(8, 11, 16, 0.72)");
        if (softHalf > 0) {
          const midFrac = Math.min(0.995, (cx - ex1) / Math.max(1, veilRight - ex1));
          veilGrad.addColorStop(Math.max(solidFrac, midFrac), "rgba(8, 11, 16, 0.36)");
          veilGrad.addColorStop(1, "rgba(8, 11, 16, 0.0)");
        }
        ctx.fillStyle = veilGrad;
        ctx.fillRect(ex1, bar2Y, Math.max(0, veilRight - ex1), barH);
        ctx.restore();
      }
    }

    ctx.strokeStyle = "#3a4454";
    ctx.lineWidth = 1;
    ctx.strokeRect(leftX, bar2Y, plotW, barH);

    // Selected Incident Wavelength Crosshair
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(selX, bar1Y - 4);
    ctx.lineTo(selX, bar2Y + barH + 4);
    ctx.stroke();

    // Label inside clear portion of absorption-eligible region
    if (eligibleSpan) {
      const [sx1, sx2] = eligibleSpan;
      const totalW = sx2 - sx1;
      const supText = totalW < 185 ? "Eligible (λ ≤ λc)" : "Absorption-eligible (λ ≤ λc)";
      ctx.font = "600 9.5px ui-monospace, Menlo, monospace";
      const supW = ctx.measureText(supText).width + 12;

      if (totalW >= supW + 6) {
        let labelCenterX = (sx1 + sx2) / 2;
        if (selX > sx1 && selX < sx2) {
          const leftSub = selX - sx1;
          const rightSub = sx2 - selX;
          if (rightSub >= supW + 8 && rightSub >= leftSub) {
            labelCenterX = selX + rightSub / 2;
          } else if (leftSub >= supW + 8) {
            labelCenterX = sx1 + leftSub / 2;
          }
        }
        const pillX = Math.max(sx1 + 3, Math.min(sx2 - supW - 3, labelCenterX - supW / 2));
        ctx.fillStyle = "rgba(11, 14, 20, 0.84)";
        ctx.fillRect(pillX, bar2Y + 3, supW, barH - 6);
        ctx.fillStyle = "#b9c5d6";
        ctx.textAlign = "center";
        ctx.fillText(supText, pillX + supW / 2, bar2Y + barH * 0.5 + 3.5);
      }
    }

    // Selected Wavelength Pill
    const selLabel = `λ = ${this._formatWl(sim.selected_wavelength_nm)}`;
    ctx.font = "700 10px ui-monospace, Menlo, monospace";
    const selTextW = ctx.measureText(selLabel).width + 10;
    const selPillX = Math.max(leftX, Math.min(leftX + plotW - selTextW, selX - selTextW / 2));
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(selPillX, bar1Y - 17, selTextW, 13);
    ctx.fillStyle = "#0b0d10";
    ctx.textAlign = "center";
    ctx.fillText(selLabel, selPillX + selTextW / 2, bar1Y - 7.5);

    // Cutoff Indicator
    const cutoffStr = `λc = ${sim.cutoff_wavelength_nm.toFixed(1)} nm`;
    const highlightCutoff = Boolean(options.nearCutoff);
    const cutoffLineColor = highlightCutoff ? "#ffffff" : "#cfd8e4";
    ctx.font = "600 10px ui-monospace, Menlo, monospace";
    const cutoffW = ctx.measureText(cutoffStr).width + 10;

    if (cutoffPos === "within_range") {
      const cx = this._wlToX(sim.cutoff_wavelength_nm, minWl, maxWl, leftX, plotW);

      ctx.strokeStyle = cutoffLineColor;
      ctx.lineWidth = highlightCutoff ? 2.5 : 2;
      ctx.beginPath();
      ctx.moveTo(cx, bar2Y - 4);
      ctx.lineTo(cx, bar2Y + barH + 4);
      ctx.stroke();

      let placeLeft = cx > leftX + plotW - (cutoffW + 16);
      const selNearRight = selX >= cx - 6 && selX <= cx + cutoffW + 18;
      const selNearLeft = selX <= cx + 6 && selX >= cx - cutoffW - 18;

      if (!placeLeft && selNearRight && cx - cutoffW - 8 >= leftX) {
        placeLeft = true;
      } else if (placeLeft && selNearLeft && cx + cutoffW + 8 <= leftX + plotW) {
        placeLeft = false;
      }

      const rawPillX = placeLeft ? cx - cutoffW - 5 : cx + 5;
      const clampedPillX = Math.max(leftX, Math.min(leftX + plotW - cutoffW, rawPillX));

      ctx.fillStyle = highlightCutoff ? "rgba(36, 44, 56, 0.96)" : "rgba(13, 17, 23, 0.94)";
      ctx.fillRect(clampedPillX, bar2Y - 16, cutoffW, 13);
      if (highlightCutoff) {
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.strokeRect(clampedPillX, bar2Y - 16, cutoffW, 13);
      }
      ctx.fillStyle = highlightCutoff ? "#ffffff" : "#dce3ec";
      ctx.textAlign = "center";
      ctx.fillText(cutoffStr, clampedPillX + cutoffW / 2, bar2Y - 6.5);
    } else if (cutoffPos === "below_range") {
      const offStr = `◀ ${cutoffStr} (below ${minWl} nm)`;
      const offW = ctx.measureText(offStr).width + 10;
      ctx.fillStyle = "rgba(13, 17, 23, 0.94)";
      ctx.fillRect(leftX, bar2Y - 16, offW, 13);
      ctx.fillStyle = "#dce3ec";
      ctx.textAlign = "left";
      ctx.fillText(offStr, leftX + 4, bar2Y - 6.5);
    } else if (cutoffPos === "above_range") {
      const offStr = `${cutoffStr} (above ${maxWl} nm) ▶`;
      const offW = ctx.measureText(offStr).width + 10;
      ctx.fillStyle = "rgba(13, 17, 23, 0.94)";
      ctx.fillRect(leftX + plotW - offW, bar2Y - 16, offW, 13);
      ctx.fillStyle = "#dce3ec";
      ctx.textAlign = "right";
      ctx.fillText(offStr, leftX + plotW - 4, bar2Y - 6.5);
    }

    const ticks = [200, 380, 550, 750, 1100, 1500, 2000];
    this._drawRuler(ctx, ticks, minWl, maxWl, leftX, plotW, bar2Y + barH + 1, bar2Y + barH + (wideUi ? 17 : 13), wideUi);

    if (cutoffPos === "within_range") {
      const cx = this._wlToX(sim.cutoff_wavelength_nm, minWl, maxWl, leftX, plotW);
      let placeLeft = cx > leftX + plotW - (cutoffW + 16);
      const selNearRight = selX >= cx - 6 && selX <= cx + cutoffW + 18;
      const selNearLeft = selX <= cx + 6 && selX >= cx - cutoffW - 18;
      if (!placeLeft && selNearRight && cx - cutoffW - 8 >= leftX) placeLeft = true;
      else if (placeLeft && selNearLeft && cx + cutoffW + 8 <= leftX + plotW) placeLeft = false;
      const clampedPillX = Math.max(leftX, Math.min(leftX + plotW - cutoffW, placeLeft ? cx - cutoffW - 5 : cx + 5));

      this.hitRegions.push({
        id: "cutoff_marker",
        label: "Cutoff Wavelength (λc) — Click to inspect",
        rect: { x: clampedPillX - 2, y: bar2Y - 17, width: cutoffW + 4, height: 15 },
      });
      this.hitRegions.push({
        id: "cutoff_marker",
        label: "Cutoff Wavelength (λc) — Click to inspect",
        rect: { x: Math.max(leftX, cx - 9), y: bar2Y, width: 18, height: barH },
      });
    }
    this.hitRegions.push({
      id: "model_regions",
      label: "Band-Gap Model Output — Click to inspect",
      rect: { x: 8, y: bar2Y - 2, width: Math.max(80, leftX - 14), height: barH + 4 },
    });
    this.hitRegions.push({
      id: "model_regions",
      label: "Band-Gap Model Output — Click to inspect",
      rect: { x: leftX, y: bar2Y, width: plotW, height: barH },
    });
  }

  _drawPublishedData(ctx, width, height, sim, options) {
    const ranges = sim.spectral_ranges;
    const [minWl, maxWl] = ranges.plotting_domain_nm;
    this.domain = [minWl, maxWl];
    const regions = ranges.spectral_regions_nm;

    const wideUi = height >= 165;
    const compactX = width < 680;
    const leftX = compactX ? 116 : 132;
    const rightPad = compactX ? 18 : 26;
    const plotW = Math.max(220, width - leftX - rightPad);

    const headerY = 12;
    const barH = 10;
    const bar1Y = 21;
    const plotTop = bar1Y + barH + 17;
    const plotBottom = height - (wideUi ? 26 : 21);
    const plotH = Math.max(46, plotBottom - plotTop);

    // Keep upper incident rainbow interactive for consistent 200-2000 nm scrubbing
    this.barRect = { x: leftX, y: bar1Y, width: plotW, height: barH };

    // Top spectrum reference strip
    const specGrad = this._getSpectrumGradient(ctx, leftX, plotW, minWl, maxWl, regions);
    ctx.fillStyle = specGrad;
    ctx.fillRect(leftX, bar1Y, plotW, barH);
    ctx.strokeStyle = options.isDragging ? "#d5dde8" : "#3a4454";
    ctx.lineWidth = 1;
    ctx.strokeRect(leftX, bar1Y, plotW, barH);

    ctx.textAlign = "right";
    ctx.fillStyle = "#b8c4d4";
    ctx.font = "600 9px ui-monospace, Menlo, monospace";
    ctx.fillText("Incident (Drag)", leftX - 10, bar1Y + 8);

    // Y-axis header label (exact Section 7.2 terminology)
    ctx.textAlign = "left";
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 9.2px ui-monospace, Menlo, monospace";
    ctx.fillText("Extinction coefficient k (dimensionless, logarithmic scale)", leftX, headerY);

    // Shared logarithmic Y scale: 10^-8 to 10^1
    const refData = options.referenceData;
    const refMats = refData?.materials || {};
    const logRange = refData?.shared_display?.k_log_range || [1e-8, 10.0];
    const logMin = Math.log10(logRange[0]);
    const logMax = Math.log10(logRange[1]);
    const logToY = (logVal) => {
      const frac = (logVal - logMin) / (logMax - logMin);
      return plotBottom - Math.max(0, Math.min(1, frac)) * plotH;
    };

    // Plot box & horizontal log decades
    ctx.fillStyle = "#0e131a";
    ctx.fillRect(leftX, plotTop, plotW, plotH);

    const gridExps = [1, 0, -1, -2, -3, -4, -5, -6, -7, -8];
    const labeledExps = wideUi ? [1, -2, -5, -8] : [1, -3, -8];
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.textAlign = "right";
    for (const exp of gridExps) {
      const gy = logToY(exp);
      const isMajor = labeledExps.includes(exp);
      ctx.strokeStyle = isMajor ? "rgba(148, 163, 184, 0.22)" : "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX, gy);
      ctx.lineTo(leftX + plotW, gy);
      ctx.stroke();
      if (isMajor) {
        ctx.fillStyle = "#9aa7b8";
        const supMap = { 1: "10¹", "-2": "10⁻²", "-3": "10⁻³", "-5": "10⁻⁵", "-8": "10⁻⁸" };
        ctx.fillText(supMap[String(exp)] || `1e${exp}`, leftX - 7, gy + 3);
      }
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#6c798c";
    ctx.font = "8.5px ui-monospace, Menlo, monospace";
    ctx.fillText("Higher k →", leftX - 30, plotTop + 10);
    ctx.fillText("stronger", leftX - 30, plotTop + 20);

    const matId = sim.selected_material?.id || null;
    const isCustom = sim.mode === "custom" || !matId;
    const refMat = !isCustom ? refMats[matId] : null;
    const selX = this._wlToX(sim.selected_wavelength_nm, minWl, maxWl, leftX, plotW);

    // Draw Model λc dashed overlay first cleanly behind curve/crosshair/notices
    let mcBox = null;
    if (ranges.cutoff_position === "within_range") {
      const cx = this._wlToX(sim.cutoff_wavelength_nm, minWl, maxWl, leftX, plotW);
      ctx.save();
      ctx.strokeStyle = "rgba(207, 216, 228, 0.72)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, plotTop);
      ctx.lineTo(cx, plotBottom);
      ctx.stroke();
      ctx.restore();

      const mcLabel = `Model λc = ${sim.cutoff_wavelength_nm.toFixed(1)} nm`;
      ctx.font = "600 9px ui-monospace, Menlo, monospace";
      const mcW = ctx.measureText(mcLabel).width + 8;
      const mcX = Math.max(leftX + 2, Math.min(leftX + plotW - mcW - 2, cx + 4));
      mcBox = { left: mcX, right: mcX + mcW, text: mcLabel };
    }

    const drawModelCutoffBadge = () => {
      if (!mcBox) return;
      ctx.font = "600 9px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "rgba(11, 14, 20, 0.90)";
      ctx.fillRect(mcBox.left, plotTop + 2, mcBox.right - mcBox.left, 12);
      ctx.fillStyle = "#cfd8e4";
      ctx.textAlign = "left";
      ctx.fillText(mcBox.text, mcBox.left + 4, plotTop + 10.5);
    };

    const drawSelectedCrosshair = (endY = plotBottom + 2) => {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(selX, bar1Y - 2);
      ctx.lineTo(selX, endY);
      ctx.stroke();
    };

    const hasCurveData = Boolean(refData && !isCustom && refMat && refMat.available);

    if (!hasCurveData) {
      drawModelCutoffBadge();
      // Draw synchronized crosshair BEFORE the notice box (and keep plot outline clean)
      // so the white crosshair never slices over GaN or custom-band-gap notice cards.
      drawSelectedCrosshair(plotBottom + 2);
      ctx.strokeStyle = "#3a4454";
      ctx.lineWidth = 1;
      ctx.strokeRect(leftX, plotTop, plotW, plotH);

      const topClear = mcBox && plotH >= 88 ? 16 : 6;
      if (!refData) {
        this._drawNoticeBox(ctx, leftX, plotTop, plotW, plotH, "Loading local published reference dataset...", "", false, topClear);
      } else if (isCustom) {
        this._drawNoticeBox(
          ctx,
          leftX,
          plotTop,
          plotW,
          plotH,
          `Custom Band Gap (Eg = ${sim.band_gap_ev.toFixed(2)} eV) — No published curve available`,
          "Reference k(λ) curves exist only for verified preset materials; Band-Gap Model applies to custom Eg.",
          false,
          topClear
        );
      } else {
        this._drawNoticeBox(
          ctx,
          leftX,
          plotTop,
          plotW,
          plotH,
          refMat?.unavailable_headline || "No suitable clean bulk reference dataset selected for GaN.",
          refMat?.unavailable_reason ||
            "The available reference is a model-fitted epitaxial film dataset with significant sub-gap values. To avoid presenting it as representative bulk absorption, this material is shown using the Band-Gap Model instead.",
          true,
          topClear
        );
      }
    } else {
      const [validMin, validMax] = refMat.valid_wavelength_range_nm;

      // Missing data shaded zones outside published wavelength range (zero extrapolation)
      if (validMin > minWl) {
        const rx = this._wlToX(Math.min(maxWl, validMin), minWl, maxWl, leftX, plotW);
        this._drawMissingDataZone(ctx, leftX, plotTop, rx - leftX, plotH);
      }
      if (validMax < maxWl) {
        const lx = this._wlToX(Math.max(minWl, validMax), minWl, maxWl, leftX, plotW);
        this._drawMissingDataZone(ctx, lx, plotTop, leftX + plotW - lx, plotH);
      }

      // Plot actual positive k points clipped cleanly to [plotTop, plotBottom], breaking on k <= 0
      const wls = refMat.wavelength_nm;
      const ks = refMat.k;
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftX, plotTop, plotW, plotH);
      ctx.clip();

      ctx.strokeStyle = "#67b4ff";
      ctx.lineWidth = 2;
      let segStarted = false;
      let prevPt = null;
      let clippedBelowFloor = false;
      const sparseDots = [];

      const finishStroke = () => {
        if (segStarted) {
          ctx.stroke();
          segStarted = false;
        }
      };

      for (let i = 0; i < wls.length; i++) {
        const wl = wls[i];
        const k = ks[i];
        // Strictly ignore outside-published-domain and check plotting window boundaries cleanly
        if (wl < minWl - 15 || wl > maxWl + 15) {
          finishStroke();
          prevPt = null;
          continue;
        }
        if (!Number.isFinite(k) || k <= 0) {
          finishStroke();
          prevPt = null;
          continue;
        }

        const logK = Math.log10(k);
        const x = this._wlToX(wl, minWl, maxWl, leftX, plotW);
        if (logK < logMin) {
          clippedBelowFloor = true;
          if (prevPt && prevPt.logK >= logMin && segStarted) {
            const t = (logMin - prevPt.logK) / (logK - prevPt.logK);
            const crossX = prevPt.x + t * (x - prevPt.x);
            ctx.lineTo(crossX, plotBottom);
          }
          finishStroke();
          prevPt = { x, logK };
          continue;
        }

        const y = logToY(Math.min(logMax, logK));
        if (!segStarted) {
          ctx.beginPath();
          if (prevPt && prevPt.logK < logMin) {
            const t = (logMin - prevPt.logK) / (logK - prevPt.logK);
            const crossX = prevPt.x + t * (x - prevPt.x);
            ctx.moveTo(crossX, plotBottom);
            ctx.lineTo(x, y);
          } else {
            ctx.moveTo(x, y);
          }
          segStarted = true;
        } else {
          ctx.lineTo(x, y);
        }
        if (wls.length <= 80 && wl >= minWl && wl <= maxWl) {
          sparseDots.push([x, y]);
        }
        prevPt = { x, logK };
      }
      finishStroke();

      if (sparseDots.length > 0) {
        ctx.fillStyle = "#b7dcff";
        for (const [dx, dy] of sparseDots) {
          ctx.beginPath();
          ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Plot outline & vertical crosshair BEFORE foreground pills/footnotes
      ctx.strokeStyle = "#3a4454";
      ctx.lineWidth = 1;
      ctx.strokeRect(leftX, plotTop, plotW, plotH);

      drawSelectedCrosshair(plotBottom + 2);
      drawModelCutoffBadge();

      // Floor disclosure with dark pill backing above plotBottom so grid/curve/crosshair never bisect it
      if (refMat.zero_count > 0 || refMat.negative_count > 0 || clippedBelowFloor) {
        ctx.font = "8.5px ui-monospace, Menlo, monospace";
        const floorText =
          clippedBelowFloor && refMat.zero_count === 0
            ? "k > 0 continues below 10⁻⁸ floor"
            : "k ≤ 0 entries omitted from log axis";
        const ftW = ctx.measureText(floorText).width + 10;
        const ftH = 12;
        const ftX = leftX + plotW - ftW - 3;
        const ftY = plotBottom - ftH - 2;
        ctx.fillStyle = "rgba(11, 14, 20, 0.92)";
        ctx.fillRect(ftX, ftY, ftW, ftH);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(ftX, ftY, ftW, ftH);
        ctx.fillStyle = "#9db0c7";
        ctx.textAlign = "right";
        ctx.fillText(floorText, leftX + plotW - 8, ftY + 9);
      }

      // Live value badge & curve marker dot drawn on top of crosshair
      const selWl = sim.selected_wavelength_nm;
      let valStr = `λ = ${this._formatWl(selWl)} · No published data`;
      let markerDot = null;
      if (selWl >= validMin && selWl <= validMax) {
        const nearest = this._findNearestPoint(wls, ks, selWl);
        if (nearest.k === 0) {
          valStr = `λ = ${this._formatWl(selWl)} · k = 0 (source zero)`;
        } else if (nearest.k < 0) {
          valStr = `λ = ${this._formatWl(selWl)} · k < 0 (non-positive source)`;
        } else {
          valStr = `λ = ${this._formatWl(selWl)} · k = ${this._formatK(nearest.k)}`;
          const logK = Math.log10(nearest.k);
          if (logK >= logMin && logK <= logMax) {
            markerDot = { x: this._wlToX(nearest.wl, minWl, maxWl, leftX, plotW), y: logToY(logK) };
          }
        }
      }

      if (markerDot) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(markerDot.x, markerDot.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = "700 9.5px ui-monospace, Menlo, monospace";
      const valW = ctx.measureText(valStr).width + 10;
      const valX = leftX + plotW - valW - 4;
      const overlapsMc = mcBox && valX < mcBox.right + 8 && leftX + plotW - 4 > mcBox.left;
      const valTop = overlapsMc ? plotTop + 16 : plotTop + 2;
      ctx.fillStyle = "rgba(11, 14, 20, 0.92)";
      ctx.fillRect(valX, valTop, valW, 13);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
      ctx.lineWidth = 1;
      ctx.strokeRect(valX, valTop, valW, 13);
      ctx.fillStyle = "#eef3fa";
      ctx.textAlign = "right";
      ctx.fillText(valStr, leftX + plotW - 8, valTop + 9.5);
    }

    const ticks = [200, 380, 550, 750, 1100, 1500, 2000];
    this._drawRuler(ctx, ticks, minWl, maxWl, leftX, plotW, plotBottom + 1, plotBottom + (wideUi ? 16 : 12), wideUi);

    if (mcBox) {
      this.hitRegions.push({
        id: "cutoff_marker",
        label: "Model Cutoff Wavelength (λc) — Click to inspect",
        rect: { x: mcBox.left - 2, y: plotTop + 1, width: mcBox.right - mcBox.left + 4, height: 14 },
      });
    }
    this.hitRegions.push({
      id: "published_plot",
      label: "Published k(λ) Data — Click to inspect",
      rect: { x: leftX, y: 2, width: Math.min(plotW, 340), height: 14 },
    });
    this.hitRegions.push({
      id: "published_plot",
      label: "Published k(λ) Data — Click to inspect",
      rect: { x: leftX, y: plotTop, width: plotW, height: plotH },
    });
  }

  _drawMissingDataZone(ctx, x, y, w, h) {
    if (w < 4) return;
    ctx.save();
    ctx.fillStyle = "rgba(148, 163, 184, 0.09)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
    ctx.setLineDash([]);
    ctx.fillStyle = "#95a3b8";
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    if (w >= 175) {
      ctx.fillText("No published data in this wavelength range", x + w / 2, y + h / 2 + 3);
    } else if (w >= 76) {
      ctx.fillText("No published data", x + w / 2, y + h / 2 + 3);
    }
    ctx.restore();
  }

  _drawNoticeBox(ctx, leftX, plotTop, plotW, plotH, headline, body, isWarning = false, topInset = 8) {
    const padX = 16;
    const padY = topInset > 10 ? 6 : 10;
    const boxX = leftX + padX;
    const maxBoxH = Math.max(44, plotH - topInset - 6);
    const boxH = Math.min(maxBoxH, Math.max(52, plotH - padY * 2));
    const boxY = plotTop + Math.max(topInset, Math.floor((plotH + topInset - boxH) / 2));
    const boxW = Math.max(120, plotW - padX * 2);

    ctx.fillStyle = isWarning ? "#201810" : "#0f141c";
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = isWarning ? "#d6a14f" : "#4b5a70";
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.textAlign = "left";
    ctx.fillStyle = isWarning ? "#fae4b8" : "#e2e9f2";
    ctx.font = "700 10.5px ui-monospace, Menlo, monospace";
    ctx.fillText(headline, boxX + 12, boxY + 18, boxW - 24);

    if (body) {
      ctx.fillStyle = "#b8c4d4";
      ctx.font = "10px -apple-system, BlinkMacSystemFont, sans-serif";
      const words = body.split(" ");
      let line = "";
      let ly = boxY + 34;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > boxW - 24) {
          ctx.fillText(line, boxX + 12, ly);
          line = word;
          ly += 13;
          if (ly > boxY + boxH - 6) break;
        } else {
          line = test;
        }
      }
      if (line && ly <= boxY + boxH - 6) {
        ctx.fillText(line, boxX + 12, ly);
      }
    }
  }

  _drawAtomicContrast(ctx, width, height, sim, options) {
    const minWl = 380;
    const maxWl = 750;
    this.domain = [minWl, maxWl];

    const wideUi = height >= 160;
    const compactX = width < 680;
    const leftX = compactX ? 124 : 144;
    const rightPad = compactX ? 12 : 18;
    const plotW = Math.max(220, width - leftX - rightPad);

    const atomicH = wideUi
      ? Math.round(Math.min(46, Math.max(30, height * 0.23)))
      : Math.round(Math.min(32, Math.max(20, height * 0.20)));
    const atomicY = wideUi ? 42 : 39;
    const solidH = wideUi ? 22 : Math.round(Math.min(18, Math.max(14, height * 0.13)));
    const solidY = atomicY + atomicH + (wideUi ? 22 : 18);

    // Clicking or dragging along the visible atomic spectrum updates wavelength within 380-750 nm
    this.barRect = { x: leftX, y: atomicY, width: plotW, height: atomicH };

    const visGrad = this._getVisibleGradient(ctx, leftX, plotW, minWl, maxWl);

    const selWl = sim.selected_wavelength_nm;
    const wlInVisible = selWl >= minWl && selWl <= maxWl;

    // Top Header / Status Bar (y = 2..14, cleanly clear of He I D3 below y >= 15)
    const fullHeader = "Visible Reference (380–750 nm)";
    const shortHeader = "Visible (380–750 nm)";
    ctx.font = "600 9.5px ui-monospace, Menlo, monospace";
    const fullHeadW = ctx.measureText(fullHeader).width;
    const shortHeadW = ctx.measureText(shortHeader).width;

    if (wlInVisible) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(fullHeader, leftX, 11.5);
    } else {
      const outMsg = "Selected wavelength is outside the visible reference range.";
      const compactOutMsg = `Outside 380–750 nm range (${this._formatWl(selWl)})`;
      ctx.font = "600 8px ui-monospace, Menlo, monospace";
      const omW = ctx.measureText(outMsg).width + 10;
      const cmW = ctx.measureText(compactOutMsg).width + 10;

      let leftHeaderText = fullHeader;
      let bannerText = outMsg;
      let bannerW = omW;

      if (plotW >= fullHeadW + omW + 14) {
        leftHeaderText = fullHeader;
      } else if (plotW >= shortHeadW + omW + 10) {
        leftHeaderText = shortHeader;
      } else if (plotW >= shortHeadW + cmW + 10) {
        leftHeaderText = shortHeader;
        bannerText = compactOutMsg;
        bannerW = cmW;
      } else {
        leftHeaderText = "380–750 nm";
        bannerText = compactOutMsg;
        bannerW = Math.min(plotW - 74, cmW);
      }

      ctx.font = "600 9.5px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(leftHeaderText, leftX, 11.5);

      const bannerX = leftX + plotW - bannerW;
      ctx.fillStyle = "rgba(26, 22, 14, 0.94)";
      ctx.fillRect(bannerX, 2, bannerW, 12);
      ctx.strokeStyle = "#8f6f36";
      ctx.lineWidth = 1;
      ctx.strokeRect(bannerX, 2, bannerW, 12);
      ctx.font = "600 8px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "#f6dfb2";
      ctx.textAlign = "right";
      ctx.fillText(bannerText, leftX + plotW - 5, 10.5);
    }

    // Top row label: Solar / atomic reference
    ctx.textAlign = "right";
    ctx.fillStyle = "#e8edf4";
    ctx.font = "600 10.5px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Solar / atomic", leftX - 12, atomicY + atomicH * 0.44);
    ctx.fillStyle = "#8d99aa";
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.fillText("Narrow lines", leftX - 12, atomicY + atomicH * 0.44 + 11);

    // Bottom row label: Bulk semiconductor crystal
    ctx.fillStyle = "#e8edf4";
    ctx.font = "600 10.5px -apple-system, BlinkMacSystemFont, sans-serif";
    const matFormula = sim.selected_material ? sim.selected_material.formula : "Custom Eg";
    ctx.fillText(`Solid (${matFormula})`, leftX - 10, solidY + solidH * 0.44);
    ctx.fillStyle = "#8d99aa";
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.fillText("Band edge", leftX - 10, solidY + solidH * 0.44 + 11);

    // 1. Draw Continuous Visible Rainbow for Solar / Atomic strip
    ctx.fillStyle = visGrad;
    ctx.fillRect(leftX, atomicY, plotW, atomicH);

    const atomic = options.referenceData?.atomic_reference;
    const telluricBands = atomic?.telluric_bands || [
      { label: "O2 gamma", range_nm: [626.0, 632.0] },
      { label: "O2 B", range_nm: [686.0, 695.0] },
      { label: "H2O", range_nm: [715.0, 735.0] },
    ];
    const fraunhoferLines = atomic?.fraunhofer_lines || [
      { label: "K", species: "Ca II", wavelength_nm: 393.366 },
      { label: "H", species: "Ca II", wavelength_nm: 396.847 },
      { label: "F", species: "H beta", wavelength_nm: 486.134 },
      { label: "b2", species: "Mg I", wavelength_nm: 517.270 },
      { label: "b1", species: "Mg I", wavelength_nm: 518.362 },
      { label: "D2", species: "Na I", wavelength_nm: 588.995 },
      { label: "D1", species: "Na I", wavelength_nm: 589.592 },
      { label: "C", species: "H alpha", wavelength_nm: 656.281 },
    ];
    const heD3 = atomic?.helium_d3 || {
      label: "He I D3 — 1868 solar discovery",
      wavelength_nm: 587.562,
    };

    // 1a. Earth Atmospheric Telluric Bands (broader shaded regions inside 380-750 nm)
    let o2GammaBox = null;
    for (const band of telluricBands) {
      const [b1, b2] = band.range_nm;
      if (b2 < minWl || b1 > maxWl) continue;
      const x1 = this._wlToX(Math.max(minWl, b1), minWl, maxWl, leftX, plotW);
      const x2 = this._wlToX(Math.min(maxWl, b2), minWl, maxWl, leftX, plotW);
      const bw = Math.max(4, x2 - x1);
      ctx.fillStyle = "rgba(8, 11, 16, 0.56)";
      ctx.fillRect(x1, atomicY, bw, atomicH);
      ctx.strokeStyle = "rgba(180, 194, 212, 0.45)";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x1, atomicY + 0.5, bw, atomicH - 1);

      const bandLabel = band.label.replace("gamma", "γ");
      ctx.fillStyle = "#b8c4d6";
      ctx.font = "8.5px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText(bandLabel, x1 + bw / 2, atomicY - 2);
      if (band.label.includes("gamma")) {
        const lw = ctx.measureText(bandLabel).width;
        o2GammaBox = { left: x1 + bw / 2 - lw / 2, right: x1 + bw / 2 + lw / 2 };
      }
    }

    // 1b. Curated Narrow Dark Solar Fraunhofer Atomic/Ionic Lines
    ctx.strokeStyle = "#040608";
    for (const line of fraunhoferLines) {
      if (line.wavelength_nm < minWl || line.wavelength_nm > maxWl) continue;
      const lx = this._wlToX(line.wavelength_nm, minWl, maxWl, leftX, plotW);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, atomicY);
      ctx.lineTo(lx, atomicY + atomicH);
      ctx.stroke();
    }

    // Clean collision-free labels for Fraunhofer pairs + C + F lines (lower tier baseline: atomicY - 2)
    ctx.font = "600 8.5px ui-monospace, Menlo, monospace";
    ctx.fillStyle = "#dce4ef";
    ctx.textAlign = "center";
    const drawLineLabel = (wl, txt, yOff) => {
      const lx = this._wlToX(wl, minWl, maxWl, leftX, plotW);
      ctx.fillText(txt, lx, yOff);
      return { lx, w: ctx.measureText(txt).width };
    };
    drawLineLabel(395.1, "K,H (Ca II)", atomicY - 2);
    const fLabelInfo = drawLineLabel(486.134, "F (Hβ)", atomicY - 2);
    drawLineLabel(517.8, "b₂,b₁ (Mg I)", atomicY + atomicH + 10);
    drawLineLabel(589.3, "D₂,D₁ (Na I)", atomicY + atomicH + 10);
    drawLineLabel(656.281, "C (Hα)", atomicY + atomicH + 10);

    // 1c. Separate Chromospheric Emission Marker: He I D3 at 587.562 nm
    // Placed in upper sub-row (atomicY - 24 .. atomicY - 12.5) AND horizontally clear of O2 gamma / F (Hβ)
    const heX = this._wlToX(heD3.wavelength_nm, minWl, maxWl, leftX, plotW);
    const pillH = 11.5;
    const pillTop = atomicY - 24;
    const pillBottom = pillTop + pillH;
    ctx.save();
    ctx.strokeStyle = "#f6b94d";
    ctx.lineWidth = 2.1;
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(heX, pillBottom);
    ctx.lineTo(heX, atomicY + atomicH + 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Amber diamond crest clearly separated below pillBottom and above atomicY
    const dY = atomicY - 6;
    ctx.fillStyle = "#f6b94d";
    ctx.strokeStyle = "#fff1cc";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(heX, dY - 3.2);
    ctx.lineTo(heX + 3.2, dY);
    ctx.lineTo(heX, dY + 3.2);
    ctx.lineTo(heX - 3.2, dY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const heTag = "He I D3 (587.6 · emission)";
    ctx.font = "700 8.2px ui-monospace, Menlo, monospace";
    const heTagW = ctx.measureText(heTag).width + 8;
    const minFromF = fLabelInfo.lx + fLabelInfo.w / 2 + 6;
    const maxBeforeO2 = o2GammaBox ? o2GammaBox.left - heTagW - 6 : leftX + plotW - heTagW;
    let hePillX = heX - heTagW / 2;
    if (maxBeforeO2 >= minFromF) {
      hePillX = Math.max(minFromF, Math.min(maxBeforeO2, hePillX));
    } else if (o2GammaBox) {
      hePillX = Math.min(o2GammaBox.left - heTagW - 4, hePillX);
    }
    hePillX = Math.max(leftX, Math.min(leftX + plotW - heTagW, hePillX));

    ctx.fillStyle = "rgba(28, 21, 10, 0.94)";
    ctx.fillRect(hePillX, pillTop, heTagW, pillH);
    ctx.strokeStyle = "#d69a38";
    ctx.strokeRect(hePillX, pillTop, heTagW, pillH);
    ctx.fillStyle = "#ffe2a6";
    ctx.textAlign = "center";
    ctx.fillText(heTag, hePillX + heTagW / 2, pillTop + 8.5);
    ctx.restore();

    ctx.strokeStyle = "#3a4454";
    ctx.lineWidth = 1;
    ctx.strokeRect(leftX, atomicY, plotW, atomicH);

    // 2. Lower Comparison Bar: Bulk Semiconductor Continuous Band-Edge (cropped to 380-750 nm)
    ctx.fillStyle = visGrad;
    ctx.fillRect(leftX, solidY, plotW, solidH);

    const cutoffNm = sim.cutoff_wavelength_nm;
    const visEligibleEnd = Math.max(minWl, Math.min(maxWl, cutoffNm));
    if (cutoffNm >= minWl) {
      const endX = this._wlToX(visEligibleEnd, minWl, maxWl, leftX, plotW);
      ctx.fillStyle = "rgba(8, 11, 16, 0.72)";
      ctx.fillRect(leftX, solidY, Math.max(0, endX - leftX), solidH);
    }
    if (cutoffNm >= minWl && cutoffNm <= maxWl) {
      const cx = this._wlToX(cutoffNm, minWl, maxWl, leftX, plotW);
      ctx.strokeStyle = "#cfd8e4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, solidY - 2);
      ctx.lineTo(cx, solidY + solidH + 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#3a4454";
    ctx.lineWidth = 1;
    ctx.strokeRect(leftX, solidY, plotW, solidH);

    // 3. Synchronized Selected Wavelength drawn BEFORE lower pill so badge never slices text
    let inRangeSelX = null;
    if (wlInVisible) {
      const selX = this._wlToX(selWl, minWl, maxWl, leftX, plotW);
      inRangeSelX = selX;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(selX, atomicY - 3);
      ctx.lineTo(selX, solidY + solidH + 3);
      ctx.stroke();

      const selTag = `λ = ${this._formatWl(selWl)}`;
      ctx.font = "700 9.5px ui-monospace, Menlo, monospace";
      const stW = ctx.measureText(selTag).width + 8;
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(leftX + plotW - stW, 2, stW, 12.5);
      ctx.fillStyle = "#0b0d10";
      ctx.textAlign = "center";
      ctx.fillText(selTag, leftX + plotW - stW / 2, 11);
    }

    ctx.font = "600 9px ui-monospace, Menlo, monospace";
    const solidMsg =
      cutoffNm < minWl
        ? `Transparent across visible (${cutoffNm.toFixed(1)} nm < 380 nm)`
        : cutoffNm > maxWl
          ? `All visible eligible (λc = ${cutoffNm.toFixed(1)} nm > 750 nm)`
          : `Continuous band edge at λc = ${cutoffNm.toFixed(1)} nm`;
    const solidMsgW = ctx.measureText(solidMsg).width + 12;
    let solidPillCenterX = leftX + plotW / 2;
    if (inRangeSelX !== null) {
      const leftSpace = inRangeSelX - leftX;
      const rightSpace = leftX + plotW - inRangeSelX;
      if (rightSpace >= solidMsgW + 8 && (rightSpace >= leftSpace || leftSpace < solidMsgW + 8)) {
        solidPillCenterX = inRangeSelX + rightSpace / 2;
      } else if (leftSpace >= solidMsgW + 8) {
        solidPillCenterX = leftX + leftSpace / 2;
      }
    }
    const solidPillX = Math.max(leftX + 3, Math.min(leftX + plotW - solidMsgW - 3, solidPillCenterX - solidMsgW / 2));
    ctx.fillStyle = "rgba(11, 14, 20, 0.86)";
    ctx.fillRect(solidPillX, solidY + 3, solidMsgW, solidH - 6);
    ctx.fillStyle = "#dce5f2";
    ctx.textAlign = "center";
    ctx.fillText(solidMsg, solidPillX + solidMsgW / 2, solidY + solidH * 0.5 + 3);

    const visTicks = [380, 450, 500, 550, 600, 650, 700, 750];
    this._drawRuler(ctx, visTicks, minWl, maxWl, leftX, plotW, solidY + solidH + 1, solidY + solidH + (wideUi ? 15 : 11), wideUi);

    this.hitRegions.push({
      id: "atomic_vs_solid",
      label: "He I D3 / Atomic vs. Solid — Click to inspect",
      rect: { x: hePillX - 2, y: pillTop - 2, width: heTagW + 4, height: pillH + 4 },
    });
    this.hitRegions.push({
      id: "atomic_vs_solid",
      label: "Atomic vs. Solid Comparison — Click to inspect",
      rect: { x: 8, y: solidY - 4, width: Math.max(80, leftX - 14), height: solidH + 8 },
    });
    this.hitRegions.push({
      id: "atomic_vs_solid",
      label: "Solid Band-Edge Comparison — Click to inspect",
      rect: { x: leftX, y: solidY, width: plotW, height: solidH },
    });
  }
}
