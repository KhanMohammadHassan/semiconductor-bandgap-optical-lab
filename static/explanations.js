/**
 * Local Deterministic Lab Guide Knowledge Base (M6B-1)
 *
 * Formats authoritative simulation state from physics_engine.py into three progressive layers:
 *   1. Plain English (default beginner explanation, 2–3 short sentences)
 *   2. Show Formula (collapsed by default; explains existing equations + backend substitution)
 *   3. Scientific Caveats (shown strictly when relevant; reuses M6A verified disclosures)
 *
 * IMPORTANT: Never computes photon energy, cutoff wavelength, or absorption eligibility in JS.
 * Only formats and explains existing backend response fields.
 */

export const GUIDE_TOPICS = Object.freeze([
  Object.freeze({ id: "band_gap", label: "Band Gap" }),
  Object.freeze({ id: "photon_energy", label: "Photon Energy" }),
  Object.freeze({ id: "cutoff_wavelength", label: "Cutoff Wavelength" }),
  Object.freeze({ id: "valence_band", label: "Valence Band" }),
  Object.freeze({ id: "conduction_band", label: "Conduction Band" }),
  Object.freeze({ id: "glass_vs_silicon", label: "Glass vs. Silicon" }),
  Object.freeze({ id: "atomic_vs_solid", label: "Atomic vs. Solid" }),
  Object.freeze({ id: "explain_current", label: "Explain Current State" }),
]);

const TOPIC_ALIAS = Object.freeze({
  band_gap: "band_gap",
  photon_energy: "photon_energy",
  incident_photon: "photon_energy",
  cutoff_wavelength: "cutoff_wavelength",
  cutoff_marker: "cutoff_wavelength",
  valence_band: "valence_band",
  conduction_band: "conduction_band",
  glass_vs_silicon: "glass_vs_silicon",
  atomic_vs_solid: "atomic_vs_solid",
  explain_current: "explain_current",
  electron_transition: "electron_transition",
  model_regions: "model_regions",
  published_plot: "published_plot",
  ls01: "ls01",
  collimator: "collimator",
  sc01: "sc01",
  dt01: "dt01",
  specimen_rack: "specimen_rack",
});

function formatWl(wl) {
  if (!Number.isFinite(wl)) return "-- nm";
  return Number.isInteger(wl) ? `${wl} nm` : `${wl.toFixed(1)} nm`;
}

function getMaterialLabel(sim) {
  const mat = sim?.selected_material;
  if (!mat) {
    const eg = Number.isFinite(sim?.band_gap_ev) ? sim.band_gap_ev.toFixed(2) : "--";
    return `Custom Band Gap (${eg} eV)`;
  }
  return `${mat.name} (${mat.formula})`;
}

function collectRelevantCaveats(sim, canonicalId, { spectrumViewMode = "bandgap", referenceData = null } = {}) {
  const caveats = [];
  const mat = sim?.selected_material || null;
  const matId = mat?.id || null;

  if (mat && mat.band_gap_type === "Indirect") {
    caveats.push(
      "Indirect band gap (" +
        mat.formula +
        "): real indirect-gap transitions require crystal lattice vibration (phonon assistance) to conserve momentum. The simplified threshold model checks only photon energy."
    );
  }

  if (matId === "sio2" || canonicalId === "glass_vs_silicon") {
    caveats.push(
      "SiO2 is an insulating glass reference (~9.00 eV band gap), not a semiconductor, which is why visible light passes cleanly through it."
    );
  }

  const inPublished = spectrumViewMode === "published" || canonicalId === "published_plot";
  if (inPublished && matId === "cds") {
    const cdsDisclosure =
      referenceData?.materials?.cds?.compact_disclosure ||
      "Published reference: RF-sputtered CdS thin film (Treharne et al., 2011).";
    caveats.push(
      `${cdsDisclosure} It represents a polycrystalline thin film on soda-lime glass rather than a bulk single-crystal wafer.`
    );
  }

  if (inPublished && matId === "gan") {
    const ganReason =
      referenceData?.materials?.gan?.unavailable_reason ||
      "No suitable clean bulk reference dataset was selected for GaN because the available Kawashima MDF epitaxial film dataset reports significant visible sub-gap values.";
    caveats.push(ganReason);
  }

  if (canonicalId === "atomic_vs_solid" || spectrumViewMode === "atomic") {
    caveats.push(
      "Atomic vs. Solid compares discrete narrow solar Fraunhofer and Earth atmospheric lines (plus the 587.562 nm He I D3 chromospheric emission line) against continuous semiconductor band-edge behaviour over 380–750 nm."
    );
  }

  if (
    canonicalId === "explain_current" ||
    canonicalId === "model_regions" ||
    canonicalId === "electron_transition" ||
    canonicalId === "sc01"
  ) {
    caveats.push(
      "Idealized threshold model: evaluates energetic eligibility (Eph >= Eg) only. It does not calculate reflectance, sample thickness, Beer–Lambert attenuation, or measured absorption intensity."
    );
  }

  return caveats;
}

function buildFormulaBlock(sim) {
  const definitions = [
    "Eph: photon energy in eV",
    "Wavelength: wavelength of incident light in nm",
    "Eg: band-gap energy in eV",
    "Cutoff wavelength: threshold wavelength in nm",
  ];

  if (!sim || !Number.isFinite(sim.photon_energy_ev) || !Number.isFinite(sim.cutoff_wavelength_nm)) {
    return {
      equations: [
        "Eph = 1239.84 / wavelength (nm)",
        "Cutoff wavelength = 1239.84 / Eg",
      ],
      definitions,
      substitution: "Waiting for authoritative Python simulation values.",
    };
  }

  const wlStr = formatWl(sim.selected_wavelength_nm);
  const eph4 = sim.photon_energy_ev.toFixed(4);
  const eg2 = sim.band_gap_ev.toFixed(2);
  const cut2 = sim.cutoff_wavelength_nm.toFixed(2);
  const sign = sim.absorption_eligible ? ">=" : "<";
  const outcome = sim.absorption_eligible
    ? "threshold met (transition allowed)"
    : "below threshold (passes through)";

  return {
    equations: [
      "Eph = 1239.84 / wavelength (nm)",
      "Cutoff wavelength = 1239.84 / Eg",
    ],
    definitions,
    substitution:
      `At ${wlStr} and Eg = ${eg2} eV: Eph = ${eph4} eV and Cutoff wavelength = ${cut2} nm. Since ${eph4} eV ${sign} ${eg2} eV: ${outcome}.`,
  };
}

export function buildExplanation(topicOrTargetId, sim, context = {}) {
  const canonicalId = TOPIC_ALIAS[topicOrTargetId] || "explain_current";
  const mat = sim?.selected_material || null;
  const matName = getMaterialLabel(sim);
  const wlStr = sim ? formatWl(sim.selected_wavelength_nm) : "-- nm";
  const ephStr = sim ? `${sim.photon_energy_ev.toFixed(2)} eV` : "-- eV";
  const egStr = sim ? `${sim.band_gap_ev.toFixed(2)} eV` : "-- eV";
  const cutStr = sim ? `${sim.cutoff_wavelength_nm.toFixed(1)} nm` : "-- nm";
  const eligible = Boolean(sim?.absorption_eligible);

  let title = "Explain Current State";
  let badge = "SIMULATION GUIDE";
  let targetKind = "topic";
  let plainEnglish = "";

  switch (canonicalId) {
    case "band_gap": {
      title = "Band Gap (Eg)";
      badge = "CORE CONCEPT";
      plainEnglish =
        `The band gap is the minimum energy difference between the valence band and conduction band. In our model, a photon must provide at least this much energy for the transition to be energetically allowed. Right now, ${matName} has Eg = ${egStr}.`;
      break;
    }

    case "photon_energy": {
      title = "Incident Photon Energy (Eph)";
      badge = "CORE CONCEPT";
      plainEnglish =
        `Light carries energy in small packets called photons. Shorter wavelengths have higher photon energy, while longer wavelengths have lower photon energy. Your ${wlStr} beam carries Eph = ${ephStr}.`;
      break;
    }

    case "cutoff_wavelength": {
      title = "Cutoff Wavelength (λc)";
      badge = "THRESHOLD";
      plainEnglish =
        `The cutoff wavelength is the longest wavelength whose photons still carry at least ${egStr} for ${matName}. For this band gap, the cutoff sits at ${cutStr}: wavelengths at or below ${cutStr} meet the energy threshold, while longer wavelengths fall short.`;
      break;
    }

    case "valence_band": {
      title = "Valence Band (Ev)";
      badge = "ENERGY DIAGRAM";
      plainEnglish =
        "The valence band holds electrons that are tightly bound inside the crystal's atomic bonds. When an incoming photon supplies enough energy to reach or exceed the band gap, an electron can leave this lower band and move up into the conduction band.";
      break;
    }

    case "conduction_band": {
      title = "Conduction Band (Ec)";
      badge = "ENERGY DIAGRAM";
      plainEnglish =
        "The conduction band lies above the forbidden energy gap and holds excited electrons free to move through the crystal. Notice there are no allowed electronic states inside the gap between Ev and Ec.";
      break;
    }

    case "glass_vs_silicon": {
      title = "Glass vs. Silicon";
      badge = "MATERIAL CONTRAST";
      plainEnglish =
        "Fused silica glass (SiO2) has an insulating 9.00 eV band gap, so its cutoff lies far in the vacuum ultraviolet (~137.8 nm) and visible light passes right through. Silicon has a 1.12 eV band gap (~1107.0 nm cutoff), so visible photons easily cross its threshold and trigger absorption eligibility.";
      break;
    }

    case "atomic_vs_solid": {
      title = "Atomic Lines vs. Solid Band Edge";
      badge = "SPECTRUM COMPARISON";
      plainEnglish =
        "Isolated atoms have discrete, sharp energy levels, so gases absorb or emit light at narrow isolated wavelengths (seen in dark solar Fraunhofer lines and the yellow He I D3 chromospheric emission line). In a solid crystal, billions of atoms merge into continuous energy bands, creating a broad absorption threshold instead of single lines.";
      break;
    }

    case "electron_transition": {
      title = eligible ? "Electron Transition (Allowed)" : "Electron Transition (Below Threshold)";
      badge = "ENERGY DIAGRAM";
      plainEnglish = eligible
        ? `Because Eph (${ephStr}) meets or exceeds ${matName}'s ${egStr} band gap, the arrow shows an electron promoted from the valence band into the conduction band.`
        : `Because Eph (${ephStr}) is smaller than ${matName}'s ${egStr} band gap, no band-to-band transition occurs and the photon wave passes straight through.`;
      break;
    }

    case "model_regions": {
      title = "Absorption-Eligible vs. Below-Gap Regions";
      badge = "LIGHT SPECTRUM";
      plainEnglish =
        `The darkened region to the left of ${cutStr} marks wavelengths where photon energy reaches or exceeds ${egStr} (absorption-eligible). The bright region at wavelengths longer than ${cutStr} passes through below the band-gap threshold.`;
      break;
    }

    case "published_plot": {
      title = "Published Extinction Coefficient k(λ)";
      badge = "REFERENCE DATA";
      if (!mat) {
        plainEnglish =
          "Published k(λ) curves show laboratory optical measurements for the verified preset materials on a logarithmic scale (higher k means stronger internal absorption). Switch from a Custom Band Gap to a material wafer to inspect its published curve.";
      } else if (mat.id === "gan") {
        plainEnglish =
          "Higher k means stronger optical absorption inside the material. For GaN, no published curve is plotted here because the audited literature dataset is an epitaxial-film fit containing substantial sub-gap values.";
      } else {
        plainEnglish =
          `This logarithmic plot shows verified published extinction coefficients k(λ) for ${mat.formula}. Higher k indicates stronger absorption inside the material, while source-reported zero and negative entries are omitted cleanly from the log axis.`;
      }
      break;
    }

    case "ls01": {
      title = "Light Source (LS-01)";
      badge = "3D APPARATUS";
      targetKind = "equipment";
      plainEnglish =
        `The Broadband Light Source (LS-01) produces the incident light beam used in the experiment across 200–2000 nm. It is currently tuned to ${wlStr}, supplying photons with ${ephStr} of energy.`;
      break;
    }

    case "collimator": {
      title = "Collimating Lens";
      badge = "3D APPARATUS";
      targetKind = "equipment";
      plainEnglish =
        "The Collimating Lens sits directly downstream of the emitter barrel and helps direct the light into a more parallel optical beam so it strikes the specimen chamber cleanly.";
      break;
    }

    case "sc01": {
      title = "Specimen Chamber (SC-01)";
      badge = "3D APPARATUS";
      targetKind = "equipment";
      plainEnglish =
        `The Specimen Chamber (SC-01) holds the selected semiconductor sample (${matName}) directly in the beam path. ${
          eligible
            ? `At ${wlStr}, incident photons have enough energy to meet the ${egStr} threshold here.`
            : `At ${wlStr}, incident photons fall below ${egStr} and continue past the sample.`
        }`;
      break;
    }

    case "dt01": {
      title = "Optical Detector (DT-01)";
      badge = "3D APPARATUS";
      targetKind = "equipment";
      plainEnglish =
        `The Optical Detector (DT-01) represents the receiving instrument at the output end of the optical rail. ${
          eligible
            ? "Because the photon meets the band-gap threshold in the sample, the simplified model marks the output beam as blocked from reaching the receiver."
            : "Because the photon passes through below threshold, the transmitted beam illuminates the detector lens."
        }`;
      break;
    }

    case "specimen_rack": {
      title = "Specimen Rack";
      badge = "3D APPARATUS";
      targetKind = "equipment";
      plainEnglish =
        "The Specimen Rack stores the calibrated semiconductor cartridges (GaN, CdS, GaP, GaAs, Si, Ge) alongside the SiO2 glass reference wafer. Clicking any cartridge immediately swaps that material into the Specimen Chamber.";
      break;
    }

    case "explain_current":
    default: {
      title = eligible ? "Current Result: Energetically Allowed" : "Current Result: Passes Through";
      badge = mat ? `${mat.formula} · ${wlStr}` : `CUSTOM · ${wlStr}`;
      plainEnglish = eligible
        ? `Your selected ${wlStr} photon has ${ephStr} of energy, which meets ${matName}'s ${egStr} band-gap threshold (cutoff ${cutStr}). The simplified model therefore marks the transition as energetically allowed.`
        : `Your selected ${wlStr} photon carries ${ephStr}, which is below ${matName}'s ${egStr} band-gap threshold (cutoff ${cutStr}). The simplified model therefore indicates that it passes through without a band-to-band transition.`;
      break;
    }
  }

  return {
    id: canonicalId,
    title,
    badge,
    targetKind,
    plainEnglish,
    formula: buildFormulaBlock(sim),
    caveats: collectRelevantCaveats(sim, canonicalId, context),
  };
}

function lookupPublishedK(referenceData, materialId, wavelengthNm) {
  const matRef = referenceData?.materials?.[materialId];
  if (!matRef || !matRef.available || !Array.isArray(matRef.wavelength_nm) || !Array.isArray(matRef.k)) {
    return null;
  }
  const wls = matRef.wavelength_nm;
  const ks = matRef.k;
  if (wls.length === 0 || !Number.isFinite(wavelengthNm)) return null;

  let bestIdx = 0;
  let bestDiff = Math.abs(wls[0] - wavelengthNm);
  for (let i = 1; i < wls.length; i += 1) {
    const diff = Math.abs(wls[i] - wavelengthNm);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return {
    wavelengthNm: wls[bestIdx],
    k: ks[bestIdx],
    disclosure: matRef.compact_disclosure || "",
  };
}

export function buildPresentationExplanation(step, sim, context = {}) {
  const mat = sim?.selected_material || null;
  const matName = getMaterialLabel(sim);
  const wlStr = sim ? formatWl(sim.selected_wavelength_nm) : "-- nm";
  const ephStr = sim && Number.isFinite(sim.photon_energy_ev) ? `${sim.photon_energy_ev.toFixed(2)} eV` : "-- eV";
  const egStr = sim && Number.isFinite(sim.band_gap_ev) ? `${sim.band_gap_ev.toFixed(2)} eV` : "-- eV";
  const cutStr = sim && Number.isFinite(sim.cutoff_wavelength_nm) ? `${sim.cutoff_wavelength_nm.toFixed(1)} nm` : "-- nm";
  const eligible = Boolean(sim?.absorption_eligible);

  const stepId = step?.id || "welcome_overview";
  const stepContext = {
    ...context,
    spectrumViewMode: step?.spectrumView || context.spectrumViewMode || "bandgap",
  };
  const caveats = collectRelevantCaveats(sim, stepId, stepContext);
  let plainEnglish = "";

  switch (stepId) {
    case "welcome_overview":
      plainEnglish =
        `Welcome to our optical research laboratory. We send light through ${matName} (Eg = ${egStr}) at ${wlStr} (Eph = ${ephStr}) and check whether each photon meets the band-gap energy threshold. This idealized model evaluates energetic eligibility only, not measured absorption percentage.`;
      break;

    case "band_gap_concept":
      plainEnglish =
        `The valence band holds bound electron states where transitions begin, while the conduction band holds higher-energy states above the gap. The energy difference between them is the band gap: ${matName} has Eg = ${egStr}, giving a theoretical cutoff of ${cutStr}.`;
      break;

    case "enough_photon_energy":
      plainEnglish =
        `Shorter wavelengths carry more photon energy. At ${wlStr}, each photon carries Eph = ${ephStr}, which meets ${matName}'s ${egStr} band gap — so the simplified model marks the band-to-band transition as energetically allowed.`;
      break;

    case "not_enough_photon_energy":
      plainEnglish =
        `Longer wavelengths carry less photon energy. At ${wlStr}, each photon carries Eph = ${ephStr}, which is below ${matName}'s ${egStr} band gap — so the simplified model shows it passing through without a band-to-band transition.`;
      break;

    case "cutoff_wavelength_sweep":
      plainEnglish =
        `The cutoff wavelength separates wavelengths meeting the photon-energy threshold from those that fall short: for ${matName} (Eg = ${egStr}), Python sets the cutoff at ${cutStr}. Currently at ${wlStr} (Eph = ${ephStr}), the photon is ${
          eligible ? "at or below λc (energetically eligible)" : "above λc (below threshold)"
        }.`;
      break;

    case "silicon_indirect_gap":
      plainEnglish =
        `Silicon has a smaller band gap (${egStr}) than CdS, shifting its theoretical cutoff into the infrared at ${cutStr}. At ${wlStr}, Eph = ${ephStr} meets this simplified energy threshold.`;
      if (!caveats.some((c) => c.toLowerCase().includes("indirect"))) {
        caveats.unshift(
          "Silicon is an indirect-gap semiconductor. Real band-to-band transitions also require phonon assistance, which our simplified energy-threshold model does not simulate."
        );
      }
      break;

    case "fused_silica_insulator":
      plainEnglish =
        `Fused silica (SiO2) is a REFERENCE INSULATOR — NOT A SEMICONDUCTOR, with Eg = ${egStr} and a deep-ultraviolet cutoff (${cutStr}) outside the 200–2000 nm display range. Visible photons like ${wlStr} (${ephStr}) fall far short of ${egStr}, illustrating why light passes cleanly through glass.`;
      break;

    case "published_optical_data": {
      const refK = lookupPublishedK(context.referenceData, sim?.selected_material?.id || "gaas", sim?.selected_wavelength_nm);
      const kText =
        refK && Number.isFinite(refK.k)
          ? ` Near ${formatWl(refK.wavelengthNm)}, the published curve reports k = ${refK.k.toExponential(2)}.`
          : "";
      const disc = refK?.disclosure || "MBE-grown GaAs reference, x=0 in the Papatryfonos alloy study.";
      plainEnglish =
        `Published optical data provides measured extinction coefficient k(λ) behaviour for real reference materials (${matName}, model λc = ${cutStr}). Higher positive k generally indicates stronger absorption within the material.${kText} This curve comes from published optical reference data, not a measurement made by our simulator.`;
      if (disc && !caveats.includes(disc)) {
        caveats.unshift(disc);
      }
      break;
    }

    case "atomic_vs_solid_summary":
      plainEnglish =
        `Isolated atoms have separate energy levels, producing sharp spectral lines, whereas solid crystals merge into continuous bands with broad absorption edges (at ${wlStr}, ${matName} gives Eph = ${ephStr} vs Eg = ${egStr}). The yellow He I D3 feature near 587.6 nm was observed as solar chromospheric emission during the 1868 eclipse — not a dark Fraunhofer absorption line. Overall, our Band-Gap Model checks energetic eligibility, not measured absorption percentages.`;
      break;

    default:
      plainEnglish = buildExplanation("explain_current", sim, stepContext).plainEnglish;
      break;
  }

  return {
    id: stepId,
    title: step?.title || "Guided Presentation",
    badge: step?.badge || "PRESENTATION",
    targetKind: "presentation",
    plainEnglish,
    formula: buildFormulaBlock(sim),
    caveats,
  };
}
