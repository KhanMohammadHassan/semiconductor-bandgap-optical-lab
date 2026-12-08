/**
 * Application Orchestrator (Milestone 4A)
 *
 * Thin wiring layer connecting DOM controls, centralized store (state.js),
 * command dispatcher (controller.js), sequential scanner (scanner.js),
 * direct spectrum pointer scrubbing, and Canvas renderers.
 * Zero physics equations live here.
 */

import { ApiClient } from "/api.js";
import { createStore } from "/state.js";
import { createController } from "/controller.js";
import { createScanner } from "/scanner.js";
import { BandDiagramRenderer, SpectrumRenderer } from "/renderers.js";
import { createPortalController } from "/portal.js";
import { createLabScene } from "/lab-scene.js";
import { createLabAudio } from "/audio.js";
import { createLabAssistant } from "/assistant.js";
import { createPresentationCoordinator } from "/presentation.js";

const REGION_LABELS = {
  ultraviolet: "Ultraviolet (< 380 nm)",
  visible: "Visible (380–750 nm)",
  infrared_swir: "Infrared / SWIR (> 750 nm)",
};

const SPECIMEN_CODES = {
  sio2: "REF-SIO2-900",
  gan: "SP-GAN-344",
  cds: "SP-CDS-242",
  gap: "SP-GAP-226",
  gaas: "SP-GAAS-142",
  si: "SP-SI-112",
  ge: "SP-GE-066",
};

const store = createStore();
const api = new ApiClient();
const controller = createController({ api, store });
const scanner = createScanner({ store, controller });
const audio = createLabAudio({ store });
const bandRenderer = new BandDiagramRenderer();
const spectrumRenderer = new SpectrumRenderer();

let workbenchActive = false;
let animRafId = null;
let animPhase = 0;
let lastFrameTime = performance.now();
let draggingPointerId = null;
let labScene = null;
let labSceneInitialized = false;
let fallbackModeActive = false;
let lastSettledSim = null;
let powerSwitchSoundFired = false;
let labExpanded = false;
let spectrumViewMode = "bandgap";
let referenceSpectraData = null;
let referenceSpectraLoading = false;
let bandHoverRegionId = null;
let spectrumHoverRegionId = null;
let lastGuideOpener = null;

const el = {
  opticalWorkbench: document.getElementById("opticalWorkbench"),
  labSceneStage: document.getElementById("labSceneStage"),
  fallbackStatusBanner: document.getElementById("fallbackStatusBanner"),
  fallbackStatusText: document.getElementById("fallbackStatusText"),
  cameraPresetGroup: document.getElementById("cameraPresetGroup"),
  portalAudioToggle: document.getElementById("portalAudioToggle"),
  airlockAudioToggle: document.getElementById("airlockAudioToggle"),
  workbenchAudioToggle: document.getElementById("workbenchAudioToggle"),
  beamPathBadge: document.getElementById("beamPathBadge"),
  expandLabBtn: document.getElementById("expandLabBtn"),
  sceneHoverPrompt: document.getElementById("sceneHoverPrompt"),
  sheetViewControls: document.getElementById("sheetViewControls"),
  sheetInspectBtn: document.getElementById("sheetInspectBtn"),
  sheetBackBtn: document.getElementById("sheetBackBtn"),
  paintingViewControls: document.getElementById("paintingViewControls"),
  paintingBackBtn: document.getElementById("paintingBackBtn"),
  expandHudStrip: document.getElementById("expandHudStrip"),
  expandHudHint: document.getElementById("expandHudHint"),
  lockMouseLookBtn: document.getElementById("lockMouseLookBtn"),
  exitExpandLabBtn: document.getElementById("exitExpandLabBtn"),
  sheetModalOverlay: document.getElementById("sheetModalOverlay"),
  sheetModalCloseBtn: document.getElementById("sheetModalCloseBtn"),
  connectionBadge: document.getElementById("connectionBadge"),
  connectionText: document.getElementById("connectionText"),
  modelSourcesToggle: document.getElementById("modelSourcesToggle"),
  modelSourcesDrawer: document.getElementById("modelSourcesDrawer"),
  drawerCloseBtn: document.getElementById("drawerCloseBtn"),
  drawerMaterial: document.getElementById("drawerMaterial"),
  drawerStructure: document.getElementById("drawerStructure"),
  drawerFullCut: document.getElementById("drawerFullCut"),
  drawerVisible: document.getElementById("drawerVisible"),
  drawerMargin: document.getElementById("drawerMargin"),
  drawerRegion: document.getElementById("drawerRegion"),
  drawerMatch: document.getElementById("drawerMatch"),
  drawerMaterialNotes: document.getElementById("drawerMaterialNotes"),
  drawerSourceRef: document.getElementById("drawerSourceRef"),
  drawerVerificationNote: document.getElementById("drawerVerificationNote"),
  drawerSourceUrls: document.getElementById("drawerSourceUrls"),
  errorBanner: document.getElementById("errorBanner"),
  errorTitle: document.getElementById("errorTitle"),
  errorMessage: document.getElementById("errorMessage"),
  retryButton: document.getElementById("retryButton"),
  semiconductorTray: document.getElementById("semiconductorTray"),
  insulatorTray: document.getElementById("insulatorTray"),
  specimenInfoBtn: document.getElementById("specimenInfoBtn"),
  specimenInfoCard: document.getElementById("specimenInfoCard"),
  specimenInfoCode: document.getElementById("specimenInfoCode"),
  specimenInfoClose: document.getElementById("specimenInfoClose"),
  specimenInfoBody: document.getElementById("specimenInfoBody"),
  modePill: document.getElementById("modePill"),
  bandGapSlider: document.getElementById("bandGapSlider"),
  bandGapInput: document.getElementById("bandGapInput"),
  wavelengthSlider: document.getElementById("wavelengthSlider"),
  wavelengthInput: document.getElementById("wavelengthInput"),
  spectralRegionLabel: document.getElementById("spectralRegionLabel"),
  eligibilityBanner: document.getElementById("eligibilityBanner"),
  eligibilityHeadline: document.getElementById("eligibilityHeadline"),
  eligibilityDetail: document.getElementById("eligibilityDetail"),
  hudEg: document.getElementById("hudEg"),
  hudCutoff: document.getElementById("hudCutoff"),
  hudEph: document.getElementById("hudEph"),
  bandTypeBadge: document.getElementById("bandTypeBadge"),
  gapPhysicsNote: document.getElementById("gapPhysicsNote"),
  bandCanvas: document.getElementById("bandCanvas"),
  spectrumCanvas: document.getElementById("spectrumCanvas"),
  spectrumModeGroup: document.getElementById("spectrumModeGroup"),
  spectrumLegend: document.getElementById("spectrumLegend"),
  spectrumDisclosureText: document.getElementById("spectrumDisclosureText"),
  whyHelperBtn: document.getElementById("whyHelperBtn"),
  presentModeBtn: document.getElementById("presentModeBtn"),
  labGuideToggleBtn: document.getElementById("labGuideToggleBtn"),
  labGuideConsole: document.getElementById("labGuideConsole"),
  labGuidePortrait: document.getElementById("labGuidePortrait"),
  labGuideLed: document.getElementById("labGuideLed"),
  labGuideKicker: document.getElementById("labGuideKicker"),
  labGuideTitle: document.getElementById("labGuideTitle"),
  labGuideBadge: document.getElementById("labGuideBadge"),
  labGuideCloseBtn: document.getElementById("labGuideCloseBtn"),
  labGuidePresentationBar: document.getElementById("labGuidePresentationBar"),
  labGuideStepCount: document.getElementById("labGuideStepCount"),
  labGuidePresStatus: document.getElementById("labGuidePresStatus"),
  presPrevBtn: document.getElementById("presPrevBtn"),
  presNextBtn: document.getElementById("presNextBtn"),
  presPauseResumeBtn: document.getElementById("presPauseResumeBtn"),
  presAutoPlayBtn: document.getElementById("presAutoPlayBtn"),
  presRestartBtn: document.getElementById("presRestartBtn"),
  presExitBtn: document.getElementById("presExitBtn"),
  labGuidePresProgressFill: document.getElementById("labGuidePresProgressFill"),
  labGuidePresNotice: document.getElementById("labGuidePresNotice"),
  labGuideTopics: document.getElementById("labGuideTopics"),
  labGuideBody: document.getElementById("labGuideBody"),
  labGuideFormulaToggle: document.getElementById("labGuideFormulaToggle"),
  labGuideFormulaBox: document.getElementById("labGuideFormulaBox"),
  labGuideEq1: document.getElementById("labGuideEq1"),
  labGuideEq2: document.getElementById("labGuideEq2"),
  labGuideFormulaDefs: document.getElementById("labGuideFormulaDefs"),
  labGuideFormulaSub: document.getElementById("labGuideFormulaSub"),
  labGuideCaveats: document.getElementById("labGuideCaveats"),
  scanRunBtn: document.getElementById("scanRunBtn"),
  scanPauseBtn: document.getElementById("scanPauseBtn"),
  scanResetBtn: document.getElementById("scanResetBtn"),
  scanProgressBar: document.getElementById("scanProgressBar"),
  scanStatusText: document.getElementById("scanStatusText"),
};

function updateSliderFill(sliderEl) {
  const min = Number.parseFloat(sliderEl.min);
  const max = Number.parseFloat(sliderEl.max);
  const val = Number.parseFloat(sliderEl.value);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || !Number.isFinite(val)) {
    return;
  }
  const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
  sliderEl.style.setProperty("--slider-progress", `${pct.toFixed(2)}%`);
}

function formatSignedEv(value) {
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(4)} eV`;
}

function renderWaferCartridges(materials) {
  el.semiconductorTray.innerHTML = "";
  el.insulatorTray.innerHTML = "";

  for (const mat of materials) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.materialId = mat.id;
    const isInsulator = mat.category === "Reference insulator";
    const code = SPECIMEN_CODES[mat.id] || mat.id.toUpperCase();
    btn.className = isInsulator ? "wafer-btn insulator-wafer" : "wafer-btn";
    btn.title = `${mat.formula} (${mat.band_gap_ev.toFixed(2)} eV) · ${
      isInsulator ? "Reference Insulator" : mat.band_gap_type
    } · ${code}`;

    btn.innerHTML = `
      <div class="wafer-head">
        <span class="wafer-formula">${mat.formula}</span>
        <span class="wafer-eg">${mat.band_gap_ev.toFixed(2)} eV</span>
      </div>
      <div class="wafer-meta-row">
        <span class="wafer-class">${isInsulator ? "Glass Reference" : mat.band_gap_type}</span>
      </div>
    `;

    btn.addEventListener("click", () => {
      controller.selectMaterial(mat.id);
    });

    if (isInsulator) {
      el.insulatorTray.appendChild(btn);
    } else {
      el.semiconductorTray.appendChild(btn);
    }
  }
}

function populateDrawer(sim) {
  const mat = sim.selected_material;
  const code = mat ? SPECIMEN_CODES[mat.id] || mat.id.toUpperCase() : "CUSTOM";
  el.drawerMaterial.textContent = mat ? `${mat.name} (${mat.formula}) · ${code}` : "Custom Band Gap";
  el.drawerStructure.textContent = mat
    ? `${mat.category} · ${mat.crystal_structure || "Unverified"} (${mat.band_gap_type})`
    : "Custom input (no preset crystal metadata)";
  if (el.drawerFullCut) {
    el.drawerFullCut.textContent = `Eg = ${sim.band_gap_ev.toFixed(4)} eV · λc = ${sim.cutoff_wavelength_nm.toFixed(4)} nm`;
  }
  el.drawerVisible.textContent = sim.visible_eligibility;
  el.drawerMargin.textContent = `${sim.photon_energy_ev.toFixed(4)} eV (Δ = ${formatSignedEv(sim.energy_difference_ev)})`;
  el.drawerRegion.textContent = REGION_LABELS[sim.spectral_region] || sim.spectral_region;

  const ident = sim.material_identification;
  if (ident.status === "matched" && ident.matched_material) {
    const m = ident.matched_material;
    el.drawerMatch.textContent = `Matched ${m.name} (${m.formula}, ${m.band_gap_ev.toFixed(2)} eV; Δ=${m.abs_difference_ev.toFixed(3)} eV)`;
  } else if (ident.status === "ambiguous") {
    const list = ident.candidates.map((c) => `${c.formula} (${c.band_gap_ev.toFixed(2)} eV)`).join(", ");
    el.drawerMatch.textContent = `Multiple candidate matches: ${list}`;
  } else {
    el.drawerMatch.textContent = "No candidate match within ±0.05 eV tolerance.";
  }

  el.drawerSourceUrls.innerHTML = "";
  const appendDrawerLink = (url) => {
    if (!url) return;
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = url;
    li.appendChild(a);
    el.drawerSourceUrls.appendChild(li);
  };

  const refMat = mat && referenceSpectraData?.materials ? referenceSpectraData.materials[mat.id] : null;
  const prov = referenceSpectraData?.database_provenance;

  if (mat) {
    let notesText = mat.notes;
    if (refMat) {
      notesText += ` Optical k(λ) dataset (${prov?.licence || "CC0 1.0"}): ${refMat.sample_description} Method: ${refMat.measurement_method}. ${refMat.data_quality_notes} (${referenceSpectraData?.shared_display?.alpha_relationship || "α = 4πk / λ"} relates k to α without implying transmission %.)`;
    }
    el.drawerMaterialNotes.textContent = notesText;
    el.drawerSourceRef.textContent = refMat
      ? `${mat.source_reference} | Optical k(λ): ${refMat.original_citation}`
      : mat.source_reference;
    el.drawerVerificationNote.textContent = refMat && prov
      ? `${mat.source_verification_status} Bundled offline from ${prov.repository} (${prov.commit_sha.slice(0, 12)}, ${prov.licence}). ${refMat.caveats}`
      : mat.source_verification_status;

    if (Array.isArray(mat.source_urls) && mat.source_urls.length > 0) {
      for (const url of mat.source_urls) appendDrawerLink(url);
    } else if (!refMat) {
      const li = document.createElement("li");
      li.textContent = "No external URL listed (textbook/literature reference only).";
      el.drawerSourceUrls.appendChild(li);
    }
    if (refMat) {
      appendDrawerLink(refMat.direct_source_url);
      appendDrawerLink(refMat.doi_url);
    }
  } else {
    el.drawerMaterialNotes.textContent =
      "Custom band-gap value supplied directly by the user. Candidate matching compares only against the seven ~300 K preset entries and does not uniquely identify a physical sample. No fabricated published k(λ) curve is plotted for custom values.";
    el.drawerSourceRef.textContent = "User-defined custom E_g parameter.";
    el.drawerVerificationNote.textContent =
      "Reference presets in the database use ~300 K values from Ioffe NSM Archive, CdS hexagonal Wurtzite literature, and Sze & Ng.";
  }

  const atomicProv = referenceSpectraData?.atomic_reference?.provenance;
  if (atomicProv) {
    for (const u of atomicProv.fraunhofer_sources || []) appendDrawerLink(u);
    appendDrawerLink(atomicProv.helium_source);
  }
}

function loadReferenceSpectra() {
  if (referenceSpectraData || referenceSpectraLoading) return;
  referenceSpectraLoading = true;
  fetch("/data/reference_spectra.json")
    .then((resp) => {
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp.json();
    })
    .then((json) => {
      referenceSpectraData = json;
      const state = store.getState();
      if (state.simulation) {
        populateDrawer(state.simulation);
        drawCurrentSpectrum(state.simulation, state);
      }
    })
    .catch((err) => {
      console.warn("[reference-spectra] local JSON load error:", err);
    })
    .finally(() => {
      referenceSpectraLoading = false;
    });
}

function renderSpectrumModeChrome(sim) {
  if (el.spectrumModeGroup) {
    const btns = el.spectrumModeGroup.querySelectorAll(".spectrum-mode-btn");
    for (const btn of btns) {
      const active = btn.dataset.spectrumMode === spectrumViewMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    }
  }

  if (el.spectrumLegend) {
    if (spectrumViewMode === "published") {
      el.spectrumLegend.innerHTML = `
        <span class="legend-item"><span class="swatch swatch-kcurve"></span>Published k(&lambda;)</span>
        <span class="legend-item"><span class="swatch swatch-nodata"></span>No data / k &le; 0</span>
        <span class="legend-item"><span class="swatch swatch-model-cutoff"></span>Model &lambda;<sub>c</sub></span>
        <span class="legend-item"><span class="swatch swatch-selected"></span>Selected</span>
      `;
    } else if (spectrumViewMode === "atomic") {
      el.spectrumLegend.innerHTML = `
        <span class="legend-item"><span class="swatch swatch-fraunhofer"></span>Solar atomic/ionic lines</span>
        <span class="legend-item"><span class="swatch swatch-telluric"></span>Earth atmospheric molecular absorption bands</span>
        <span class="legend-item"><span class="swatch swatch-helium"></span>He I D3 (emission)</span>
        <span class="legend-item"><span class="swatch swatch-selected"></span>Selected</span>
      `;
    } else {
      el.spectrumLegend.innerHTML = `
        <span class="legend-item"><span class="swatch swatch-suppressed"></span>Absorption-eligible (&lambda; &le; &lambda;<sub>c</sub>)</span>
        <span class="legend-item"><span class="swatch swatch-retained"></span>Below-gap / passes through (&lambda; &gt; &lambda;<sub>c</sub>)</span>
        <span class="legend-item"><span class="swatch swatch-cutoff"></span>Cutoff</span>
        <span class="legend-item"><span class="swatch swatch-selected"></span>Selected</span>
      `;
    }
  }

  if (el.spectrumDisclosureText) {
    if (spectrumViewMode === "published") {
      const matId = sim?.selected_material?.id || null;
      const isCustom = !sim || sim.mode === "custom" || !matId;
      const refMat = !isCustom ? referenceSpectraData?.materials?.[matId] : null;
      if (isCustom) {
        el.spectrumDisclosureText.textContent =
          "Custom band gap: no published dataset plotted. Higher k means stronger absorption; zero & non-positive values omitted from log axis.";
      } else if (refMat && !refMat.available) {
        el.spectrumDisclosureText.textContent =
          `${refMat.unavailable_headline} Higher k means stronger absorption within the material.`;
      } else if (refMat) {
        el.spectrumDisclosureText.textContent =
          `${refMat.compact_disclosure} Higher k means stronger absorption within the material. Source-reported zero and non-positive values are not plotted on the logarithmic axis.`;
      } else {
        el.spectrumDisclosureText.textContent =
          "Published k(λ) extinction coefficient (log scale). Higher k means stronger absorption within the material. Source-reported zero and non-positive values are not plotted on the logarithmic axis.";
      }
    } else if (spectrumViewMode === "atomic") {
      el.spectrumDisclosureText.textContent =
        "Isolated atoms have separate energy levels and produce narrow spectral lines. Solid crystals form continuous energy bands, producing a broad absorption-edge behaviour. The yellow He I D3 emission line was observed during the 1868 solar eclipse and helped lead to the discovery of helium in the Sun.";
    } else {
      el.spectrumDisclosureText.textContent =
        "Idealized threshold model. Absorption eligibility is not measured absorption intensity.";
    }
  }
}

function drawCurrentSpectrum(sim, state = store.getState()) {
  if (!sim) return;
  renderSpectrumModeChrome(sim);
  if (workbenchActive || fallbackModeActive) {
    spectrumRenderer.draw(el.spectrumCanvas, sim, {
      nearCutoff: state.scanner?.nearCutoff,
      isDragging: state.ui?.isDraggingSpectrum,
      viewMode: spectrumViewMode,
      referenceData: referenceSpectraData,
      hoverRegionId: spectrumHoverRegionId,
    });
  }
}

function setSpectrumViewMode(mode, { fromPresentation = false } = {}) {
  const next = ["bandgap", "published", "atomic"].includes(mode) ? mode : "bandgap";
  if (!fromPresentation && store.getState().presentation?.active) {
    presentation.interruptByUser();
  }
  if (next === spectrumViewMode) return;
  spectrumViewMode = next;
  spectrumHoverRegionId = null;
  if ((next === "published" || next === "atomic") && !referenceSpectraData) {
    loadReferenceSpectra();
  }
  const state = store.getState();
  if (state.simulation) {
    drawCurrentSpectrum(state.simulation, state);
    if (state.learning?.open || state.presentation?.active) {
      labAssistant.render(state, {
        spectrumViewMode,
        referenceData: referenceSpectraData,
      });
    }
  } else {
    renderSpectrumModeChrome(null);
  }
}

const labSceneBridge = {
  setCameraPreset: (key, opts) => labScene?.setCameraPreset?.(key, opts),
  setHighlightedEquipment: (id) => labScene?.setHighlightedEquipment?.(id),
};

const presentation = createPresentationCoordinator({
  store,
  controller,
  setSpectrumViewMode,
  labScene: labSceneBridge,
  audio,
  onPrepareStart: () => {
    closeSheetModal();
    setLabExpanded(false, { silent: true });
    if (labScene) {
      const preset = labScene.getCameraPreset?.();
      if (preset === "sheet" || preset === "painting") {
        labScene.exitInspectView?.();
      }
      if (preset === "student" || preset === "free") {
        labScene.setCameraPreset?.("bench", { immediate: true, fromPresentation: true });
      }
    }
    store.setState({ ui: { drawerOpen: false, specimenInfoOpen: false } });
  },
  onProgress: (pct) => {
    labAssistant?.setAutoPlayProgress?.(pct);
  },
});

controller.setManualInteractionHandler(() => {
  presentation.interruptByUser();
});

const labAssistant = createLabAssistant({
  elements: {
    presentBtn: el.presentModeBtn,
    toggleBtn: el.labGuideToggleBtn,
    whyBtn: el.whyHelperBtn,
    consoleEl: el.labGuideConsole,
    portrait: el.labGuidePortrait,
    led: el.labGuideLed,
    kicker: el.labGuideKicker,
    title: el.labGuideTitle,
    badge: el.labGuideBadge,
    closeBtn: el.labGuideCloseBtn,
    presBar: el.labGuidePresentationBar,
    stepCount: el.labGuideStepCount,
    presStatus: el.labGuidePresStatus,
    prevBtn: el.presPrevBtn,
    nextBtn: el.presNextBtn,
    pauseResumeBtn: el.presPauseResumeBtn,
    autoPlayBtn: el.presAutoPlayBtn,
    restartBtn: el.presRestartBtn,
    exitBtn: el.presExitBtn,
    progressFill: el.labGuidePresProgressFill,
    presNotice: el.labGuidePresNotice,
    topicsWrap: el.labGuideTopics,
    body: el.labGuideBody,
    formulaToggle: el.labGuideFormulaToggle,
    formulaBox: el.labGuideFormulaBox,
    formulaEq1: el.labGuideEq1,
    formulaEq2: el.labGuideEq2,
    formulaDefs: el.labGuideFormulaDefs,
    formulaSub: el.labGuideFormulaSub,
    caveatsWrap: el.labGuideCaveats,
  },
  store,
  controller,
  presentation,
  onPlayCue: (kind) => audio.playUiClick(kind),
  onAfterClose: ({ restoreFocus } = {}) => {
    labScene?.setHighlightedEquipment?.(null);
    if (restoreFocus && lastGuideOpener) {
      lastGuideOpener.focus();
    }
  },
});

function renderSpecimenInfo(state) {
  const sim = state.simulation;
  const mat =
    (state.inputs.selectionType === "preset" &&
      state.materials.find((m) => m.id === state.inputs.materialId)) ||
    sim?.selected_material;

  if (mat) {
    const code = SPECIMEN_CODES[mat.id] || mat.id.toUpperCase();
    el.specimenInfoCode.textContent = `${code} · ${mat.name} (${mat.formula})`;
    el.specimenInfoBody.textContent = `${mat.category} · ${mat.crystal_structure || "Unverified"} · ${mat.band_gap_type} · ${mat.notes}`;
  } else {
    el.specimenInfoCode.textContent = `CUSTOM · Eg = ${state.inputs.bandGapEv.toFixed(2)} eV`;
    el.specimenInfoBody.textContent =
      "Custom specimen band gap. Open Model & Sources for candidate-database matching.";
  }

  el.specimenInfoCard.classList.toggle("hidden", !state.ui.specimenInfoOpen);
  el.specimenInfoBtn.setAttribute("aria-expanded", String(state.ui.specimenInfoOpen));
}

function renderScannerControls(state) {
  const sc = state.scanner;
  el.scanProgressBar.style.width = `${Math.round((sc.progress || 0) * 100)}%`;

  if (sc.active && !sc.paused) {
    el.scanRunBtn.disabled = true;
    el.scanPauseBtn.disabled = false;
    el.scanPauseBtn.textContent = "PAUSE";
    const wlStr =
      sc.currentStepWavelength !== null ? `${sc.currentStepWavelength.toFixed(1)} nm` : "...";
    el.scanStatusText.textContent = sc.nearCutoff
      ? `NEAR CUTOFF · ${wlStr}`
      : `SCANNING · ${wlStr}`;
  } else if (sc.active && sc.paused) {
    el.scanRunBtn.disabled = true;
    el.scanPauseBtn.disabled = false;
    el.scanPauseBtn.textContent = "RESUME";
    const wlStr =
      sc.currentStepWavelength !== null ? `${sc.currentStepWavelength.toFixed(1)} nm` : "...";
    el.scanStatusText.textContent = `PAUSED · ${wlStr}`;
  } else if (sc.completed) {
    el.scanRunBtn.disabled = false;
    el.scanPauseBtn.disabled = true;
    el.scanPauseBtn.textContent = "PAUSE";
    el.scanStatusText.textContent = "SCAN COMPLETE (2000 NM)";
  } else {
    el.scanRunBtn.disabled = false;
    el.scanPauseBtn.disabled = true;
    el.scanPauseBtn.textContent = "PAUSE";
    el.scanStatusText.textContent = "READY (200–2000 NM)";
  }
}

function activateFallback2d(reason) {
  fallbackModeActive = true;
  labExpanded = false;
  el.opticalWorkbench.classList.remove("is-lab-expanded");
  el.expandHudStrip?.classList.add("hidden");
  if (labScene) {
    labScene.dispose();
    labScene = null;
  }
  el.opticalWorkbench.classList.remove("mode-3d");
  el.opticalWorkbench.classList.add("mode-2d");
  el.fallbackStatusText.textContent =
    reason || "2D Instrument Mode active — full scientific simulation remains operational.";
  el.fallbackStatusBanner.classList.remove("hidden");

  const state = store.getState();
  if (workbenchActive && state.simulation) {
    window.requestAnimationFrame(() => {
      bandRenderer.draw(el.bandCanvas, state.simulation, animPhase);
      drawCurrentSpectrum(state.simulation, state);
    });
  }
}

function defaultHoverPromptForPreset(presetKey) {
  if (presetKey === "free") {
    return "FREE VIEW: Drag to rotate 360° · Right-drag or WASD to pan · Scroll to zoom · Click Solvay portrait, wafer, or XIE sheet";
  }
  if (presetKey === "student") {
    return "STUDENT POV: WASD to walk around the lab · Drag inside viewport to look · Click any prop";
  }
  if (presetKey === "sheet") {
    return "Inspecting XIE Project Evaluation Sheet · Click BACK TO LAB or press ESC to return";
  }
  if (presetKey === "painting") {
    return "1927 Fifth Solvay Conference · Click BACK TO LAB or press ESC to return";
  }
  return "Click any wafer in the rack, the geometry box, the XIE sheet, Solvay portrait, or select STUDENT POV";
}

function updateExpandHudState() {
  const locked = Boolean(labScene?.isWalkPointerLocked?.());
  if (el.lockMouseLookBtn) {
    el.lockMouseLookBtn.textContent = locked ? "CURSOR LOCKED" : "LOCK MOUSE LOOK";
    el.lockMouseLookBtn.setAttribute("aria-pressed", String(locked));
  }
  if (el.expandHudHint) {
    el.expandHudHint.textContent = locked
      ? "CURSOR LOCKED · WASD: Walk · Move mouse to look around · ESC: Release Cursor"
      : "EXPANDED LAB · WASD: Walk · Drag or Lock Cursor: Look · ESC: Exit";
  }
}

function setLabExpanded(nextExpanded, { silent = false } = {}) {
  const target = Boolean(nextExpanded) && workbenchActive && !fallbackModeActive && Boolean(labScene);
  if (target === labExpanded) return;
  labExpanded = target;
  el.opticalWorkbench?.classList.toggle("is-lab-expanded", labExpanded);
  el.expandHudStrip?.classList.toggle("hidden", !labExpanded);
  if (el.expandLabBtn) {
    el.expandLabBtn.setAttribute("aria-pressed", String(labExpanded));
    el.expandLabBtn.textContent = labExpanded ? "EXIT LAB" : "EXPAND LAB";
  }

  if (labExpanded) {
    const currentPreset = labScene.getCameraPreset();
    if (currentPreset !== "free" && currentPreset !== "student") {
      labScene.setCameraPreset("student", { immediate: false });
    }
  } else {
    labScene?.releaseWalkPointerLock?.();
  }

  if (!silent && workbenchActive) {
    audio.playUiClick(labExpanded ? "expand" : "collapse");
  }

  updateExpandHudState();
  window.requestAnimationFrame(() => {
    labScene?.resize();
  });
}

function updateCameraPresetButtons(activeKey) {
  if (el.cameraPresetGroup) {
    const btns = el.cameraPresetGroup.querySelectorAll(".camera-preset-btn");
    for (const btn of btns) {
      const isActive = btn.dataset.camera === activeKey;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    }
  }
  if (el.sheetViewControls) {
    el.sheetViewControls.classList.toggle("hidden", activeKey !== "sheet");
  }
  if (el.paintingViewControls) {
    el.paintingViewControls.classList.toggle("hidden", activeKey !== "painting");
  }
  if (el.sceneHoverPrompt) {
    el.sceneHoverPrompt.textContent = defaultHoverPromptForPreset(activeKey);
    el.sceneHoverPrompt.classList.remove("is-active");
  }
}

function syncAudioToggleButtons(enabled) {
  const buttons = [el.portalAudioToggle, el.airlockAudioToggle, el.workbenchAudioToggle];
  for (const btn of buttons) {
    if (!btn) continue;
    btn.setAttribute("aria-pressed", String(enabled));
    const label = btn.querySelector(".audio-label");
    if (label) {
      label.textContent = enabled ? "AUDIO: ON" : "AUDIO: OFF";
    }
  }
}

function openSheetModal() {
  if (!el.sheetModalOverlay) return;
  controller.closeGuide();
  store.setState({ ui: { drawerOpen: false, specimenInfoOpen: false } });
  el.sheetModalOverlay.classList.remove("hidden");
  audio.playPaperHandle(true);
  el.sheetModalCloseBtn?.focus();
}

function closeSheetModal() {
  if (!el.sheetModalOverlay || el.sheetModalOverlay.classList.contains("hidden")) return;
  el.sheetModalOverlay.classList.add("hidden");
  if (workbenchActive) {
    audio.playPaperHandle(false);
  }
}

function ensureLabSceneInitialized(materials) {
  if (labSceneInitialized || fallbackModeActive) return;
  if (!materials || materials.length === 0) return;
  labSceneInitialized = true;

  labScene = createLabScene({
    container: el.labSceneStage,
    presets: materials,
    onSelectMaterial: (materialId) => {
      controller.selectMaterial(materialId);
    },
    onCameraChange: (presetKey, meta) => {
      updateCameraPresetButtons(presetKey);
      if (meta?.fromPresentation) {
        return;
      }
      if (store.getState().presentation?.active) {
        presentation.interruptByUser();
      }
      if (workbenchActive) {
        audio.playCameraMove(presetKey);
      }
    },
    onHoverTarget: (target) => {
      if (!el.sceneHoverPrompt) return;
      if (target && target.label) {
        el.sceneHoverPrompt.textContent = target.label;
        el.sceneHoverPrompt.classList.add("is-active");
      } else {
        const presetKey = labScene ? labScene.getCameraPreset() : "bench";
        el.sceneHoverPrompt.textContent = defaultHoverPromptForPreset(presetKey);
        el.sceneHoverPrompt.classList.remove("is-active");
      }
    },
    onInteractProp: (hit) => {
      if (!workbenchActive || !hit) return;
      if (hit.type === "sheet" || hit.type === "painting") {
        if (store.getState().presentation?.active) {
          presentation.exit({ closeGuide: true });
        } else {
          controller.closeGuide();
        }
        store.setState({ ui: { drawerOpen: false, specimenInfoOpen: false } });
      }
      audio.playPropInteract(hit.propId || hit.type, { boxLidOpen: hit.boxLidOpen });
    },
    onInspectEquipment: (hit) => {
      if (!workbenchActive || !hit?.propId) return;
      closeSheetModal();
      if (store.getState().presentation?.active) {
        presentation.interruptByUser();
      }
      lastGuideOpener = el.labGuideToggleBtn;
      audio.playInspectChime(true);
      controller.openGuide({ topicId: hit.propId, highlightTarget: hit.propId });
    },
    onWalkStep: (stepIndex) => {
      if (workbenchActive) {
        audio.playFootstep(stepIndex);
      }
    },
    onWalkBump: () => {
      if (workbenchActive) {
        audio.playCollisionBump();
      }
    },
    onFallback: (reason) => {
      activateFallback2d(reason);
    },
  });

  if (labScene) {
    labScene.setPaused(!workbenchActive);
    const state = store.getState();
    if (state.simulation) {
      labScene.setSimulationState(state.simulation, state.inputs);
    }
    updateCameraPresetButtons(labScene.getCameraPreset());
    const initStats = labScene.getSceneStats();
    console.info("[optical-workbench] scene ready", JSON.stringify(initStats));
  }
}

function renderFromState(state, prevState) {
  // 1. Rebuild wafer shelf when materials list first loads
  if (!prevState || state.materials !== prevState.materials) {
    renderWaferCartridges(state.materials);
    ensureLabSceneInitialized(state.materials);
  }

  // 2. Audio toggle state & connection banner
  syncAudioToggleButtons(Boolean(state.audio?.enabled));
  el.connectionBadge.className = `status-badge status-${state.ui.connectionStatus}`;
  el.connectionText.textContent = state.ui.connectionText;

  if (state.ui.error) {
    el.errorTitle.textContent = state.ui.error.title;
    el.errorMessage.textContent = state.ui.error.message;
    el.retryButton.classList.toggle("hidden", !state.ui.error.showRetry);
    el.errorBanner.classList.remove("hidden");
  } else {
    el.errorBanner.classList.add("hidden");
  }

  // 3. Drawer, specimen card & unified Lab Guide arbitration
  el.modelSourcesDrawer.classList.toggle("hidden", !state.ui.drawerOpen);
  el.modelSourcesToggle.setAttribute("aria-expanded", String(state.ui.drawerOpen));
  renderSpecimenInfo(state);
  labScene?.setHighlightedEquipment?.(
    state.presentation?.active
      ? state.presentation.highlightTarget || null
      : state.learning?.open
        ? state.learning.highlightTarget || null
        : null
  );
  labAssistant.render(state, {
    spectrumViewMode,
    referenceData: referenceSpectraData,
  });

  // 4. Sync wafer highlights & sliders/inputs cleanly
  const buttons = document.querySelectorAll(".wafer-btn");
  for (const btn of buttons) {
    const active =
      state.inputs.selectionType === "preset" &&
      btn.dataset.materialId === state.inputs.materialId;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  el.modePill.textContent =
    state.inputs.selectionType === "preset" ? "PRESET" : "CUSTOM";

  if (document.activeElement !== el.bandGapSlider) {
    const clampedEg = Math.max(0.5, Math.min(9.0, state.inputs.bandGapEv));
    el.bandGapSlider.value = clampedEg.toFixed(2);
    updateSliderFill(el.bandGapSlider);
  }
  if (document.activeElement !== el.bandGapInput) {
    el.bandGapInput.value = state.inputs.bandGapEv.toFixed(2);
  }

  if (document.activeElement !== el.wavelengthSlider) {
    const clampedWl = Math.max(200, Math.min(2000, state.inputs.wavelengthNm));
    el.wavelengthSlider.value = String(Math.round(clampedWl));
    updateSliderFill(el.wavelengthSlider);
  }
  if (document.activeElement !== el.wavelengthInput) {
    el.wavelengthInput.value =
      Number.isInteger(state.inputs.wavelengthNm)
        ? String(state.inputs.wavelengthNm)
        : state.inputs.wavelengthNm.toFixed(2);
  }
  el.spectrumCanvas.setAttribute("aria-valuenow", String(Math.round(state.inputs.wavelengthNm)));

  renderScannerControls(state);
  if (prevState?.scanner?.active && !state.scanner?.active && state.scanner?.completed) {
    audio.playScannerAction("complete");
  }

  // 5. Simulation readouts & canvases
  const sim = state.simulation;
  if (!sim) return;

  if (lastSettledSim !== sim) {
    const prevSim = lastSettledSim;
    lastSettledSim = sim;

    if (prevSim) {
      const prevMatId = prevSim.selected_material?.id || null;
      const nextMatId = sim.selected_material?.id || null;
      if (nextMatId && nextMatId !== prevMatId) {
        audio.playSpecimenSwap(sim.selected_material);
      }

      if (state.scanner?.active && sim.selected_wavelength_nm !== prevSim.selected_wavelength_nm) {
        audio.playScannerTick(Boolean(state.scanner?.nearCutoff));
      }

      if (sim.absorption_eligible !== prevSim.absorption_eligible && state.mode !== "presentation") {
        const isCrossing =
          nextMatId === prevMatId &&
          (sim.selected_wavelength_nm !== prevSim.selected_wavelength_nm ||
            sim.band_gap_ev !== prevSim.band_gap_ev);
        audio.playEligibilityTransition(sim.absorption_eligible, { isCrossing });
      }
    }
  }

  const allowed = sim.absorption_eligible;
  el.eligibilityBanner.className = `hud-status ${
    allowed ? "state-allowed" : "state-below"
  }`;
  el.eligibilityHeadline.textContent = allowed
    ? "ENOUGH ENERGY — ABSORPTION ALLOWED"
    : "NOT ENOUGH ENERGY — PASSES THROUGH";

  const wlRounded = Number.isInteger(sim.selected_wavelength_nm)
    ? `${sim.selected_wavelength_nm} nm`
    : `${sim.selected_wavelength_nm.toFixed(1)} nm`;
  const mat = sim.selected_material;
  const matTarget = mat ? `${mat.formula}'s ${sim.band_gap_ev.toFixed(2)} eV` : `your ${sim.band_gap_ev.toFixed(2)} eV`;
  if (el.eligibilityDetail) {
    const comp = allowed ? "above" : "below";
    el.eligibilityDetail.textContent = `This ${wlRounded} photon has ${sim.photon_energy_ev.toFixed(
      2
    )} eV of energy, ${comp} ${matTarget} band gap.`;
  }

  if (el.beamPathBadge) {
    const bandTag =
      sim.spectral_region === "ultraviolet"
        ? " (UV)"
        : sim.spectral_region === "infrared_swir"
          ? " (IR)"
          : "";
    el.beamPathBadge.textContent = `${wlRounded}${bandTag} · ${
      allowed ? "Absorbed at sample" : "Reaches detector"
    }`;
    el.beamPathBadge.classList.toggle("is-absorbed", allowed);
    el.beamPathBadge.classList.toggle("is-transmitted", !allowed);
  }

  el.hudEg.textContent = `${sim.band_gap_ev.toFixed(2)} eV`;
  el.hudCutoff.textContent = `${sim.cutoff_wavelength_nm.toFixed(1)} nm`;
  el.hudEph.textContent = `${sim.photon_energy_ev.toFixed(2)} eV`;
  el.spectralRegionLabel.textContent = REGION_LABELS[sim.spectral_region] || sim.spectral_region;

  if (labScene) {
    labScene.setSimulationState(sim, state.inputs);
  }

  if (mat) {
    if (mat.category === "Reference insulator") {
      el.bandTypeBadge.textContent = "GLASS REFERENCE";
      el.gapPhysicsNote.textContent =
        "Glass reference (SiO2): high band gap lets visible light pass through cleanly.";
    } else if (mat.band_gap_type === "Indirect") {
      el.bandTypeBadge.textContent = "INDIRECT GAP";
      el.gapPhysicsNote.textContent =
        "Indirect band gap: crystal vibration helps momentum transfer (not modeled here).";
    } else {
      el.bandTypeBadge.textContent = "DIRECT GAP";
      el.gapPhysicsNote.textContent =
        "Direct band gap: electrons jump upward when photon energy meets or exceeds band gap.";
    }
  } else {
    el.bandTypeBadge.textContent = "CUSTOM GAP";
    el.gapPhysicsNote.textContent =
      "Custom band-gap value compared against photon energy (details in Details & Sources).";
  }

  populateDrawer(sim);

  if (workbenchActive) {
    drawCurrentSpectrum(sim, state);
    bandRenderer.draw(el.bandCanvas, sim, animPhase, { hoverRegionId: bandHoverRegionId });
  }
}

function cssCoordsFromPointerEvent(canvas, evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: evt.clientX - rect.left,
    y: evt.clientY - rect.top,
  };
}

function bindSpectrumPointerInteraction() {
  const canvas = el.spectrumCanvas;
  let inspectDownX = 0;
  let inspectDownY = 0;
  let inspectDragged = false;

  canvas.addEventListener("pointerdown", (evt) => {
    if (evt.button !== 0) return;
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    if (spectrumRenderer.isPointInIncidentBar(x, y)) {
      inspectDragged = true;
      const wl = spectrumRenderer.wavelengthFromCssX(x);
      if (wl === null) return;

      draggingPointerId = evt.pointerId;
      if (typeof canvas.setPointerCapture === "function") {
        try {
          canvas.setPointerCapture(evt.pointerId);
        } catch (_) {
          // Ignore if pointer capture unavailable
        }
      }
      store.setState({ ui: { isDraggingSpectrum: true } });
      audio.playWavelengthDetent(wl);
      controller.setWavelength(wl, { immediate: true });
      return;
    }

    inspectDownX = x;
    inspectDownY = y;
    inspectDragged = false;
  });

  canvas.addEventListener("pointermove", (evt) => {
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    if (draggingPointerId === evt.pointerId) {
      const wl = spectrumRenderer.wavelengthFromCssX(x);
      if (wl !== null) {
        audio.playWavelengthDetent(wl);
        controller.setWavelength(wl, { immediate: false });
      }
      return;
    }

    if (evt.buttons > 0 && Math.hypot(x - inspectDownX, y - inspectDownY) > 5) {
      inspectDragged = true;
    }

    if (spectrumRenderer.isPointInIncidentBar(x, y)) {
      canvas.style.cursor = "ew-resize";
      if (spectrumHoverRegionId !== null) {
        spectrumHoverRegionId = null;
        const st = store.getState();
        if (st.simulation) drawCurrentSpectrum(st.simulation, st);
      }
      return;
    }

    const hit = spectrumRenderer.hitTest(x, y);
    const nextHoverId = hit ? hit.id : null;
    canvas.style.cursor = hit ? "pointer" : "default";
    if (nextHoverId !== spectrumHoverRegionId) {
      spectrumHoverRegionId = nextHoverId;
      const st = store.getState();
      if (st.simulation) drawCurrentSpectrum(st.simulation, st);
    }
  });

  canvas.addEventListener("pointerleave", () => {
    if (spectrumHoverRegionId !== null) {
      spectrumHoverRegionId = null;
      const st = store.getState();
      if (st.simulation) drawCurrentSpectrum(st.simulation, st);
    }
  });

  canvas.addEventListener("click", (evt) => {
    if (inspectDragged) return;
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    if (Math.hypot(x - inspectDownX, y - inspectDownY) > 5) return;
    if (spectrumRenderer.isPointInIncidentBar(x, y)) return;
    const hit = spectrumRenderer.hitTest(x, y);
    if (!hit) return;
    audio.playUiClick("open");
    lastGuideOpener = el.labGuideToggleBtn;
    controller.openGuide({ topicId: hit.id, highlightTarget: null });
  });

  const endDrag = (evt) => {
    if (draggingPointerId !== evt.pointerId) return;
    const { x } = cssCoordsFromPointerEvent(canvas, evt);
    const wl = spectrumRenderer.wavelengthFromCssX(x);
    draggingPointerId = null;
    if (typeof canvas.releasePointerCapture === "function") {
      try {
        canvas.releasePointerCapture(evt.pointerId);
      } catch (_) {
        // Ignore
      }
    }
    store.setState({ ui: { isDraggingSpectrum: false } });
    if (wl !== null) {
      controller.setWavelength(wl, { immediate: true });
    }
  };

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // Keyboard accessibility directly on the Incident Spectrum control
  canvas.addEventListener("keydown", (evt) => {
    const current = store.getState().inputs.wavelengthNm;
    const step = evt.shiftKey ? 20 : 5;
    let next = null;
    if (evt.key === "ArrowLeft" || evt.key === "ArrowDown") {
      next = Math.max(200, current - step);
    } else if (evt.key === "ArrowRight" || evt.key === "ArrowUp") {
      next = Math.min(2000, current + step);
    } else if (evt.key === "Home") {
      next = 200;
    } else if (evt.key === "End") {
      next = 2000;
    }
    if (next !== null) {
      evt.preventDefault();
      audio.playWavelengthDetent(Math.round(next));
      controller.setWavelength(Math.round(next), { immediate: true });
    }
  });
}

function bindBandDiagramInteraction() {
  const canvas = el.bandCanvas;
  if (!canvas) return;
  let downX = 0;
  let downY = 0;
  let dragged = false;

  canvas.addEventListener("pointerdown", (evt) => {
    if (evt.button !== 0) return;
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    downX = x;
    downY = y;
    dragged = false;
  });

  canvas.addEventListener("pointermove", (evt) => {
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    if (evt.buttons > 0 && Math.hypot(x - downX, y - downY) > 5) {
      dragged = true;
    }
    const hit = bandRenderer.hitTest(x, y);
    const nextHoverId = hit ? hit.id : null;
    canvas.style.cursor = hit ? "pointer" : "default";
    if (nextHoverId !== bandHoverRegionId) {
      bandHoverRegionId = nextHoverId;
      const sim = store.getState().simulation;
      if (sim) {
        bandRenderer.draw(el.bandCanvas, sim, animPhase, { hoverRegionId: bandHoverRegionId });
      }
    }
  });

  canvas.addEventListener("pointerleave", () => {
    canvas.style.cursor = "default";
    if (bandHoverRegionId !== null) {
      bandHoverRegionId = null;
      const sim = store.getState().simulation;
      if (sim) {
        bandRenderer.draw(el.bandCanvas, sim, animPhase, { hoverRegionId: null });
      }
    }
  });

  canvas.addEventListener("click", (evt) => {
    if (dragged) return;
    const { x, y } = cssCoordsFromPointerEvent(canvas, evt);
    if (Math.hypot(x - downX, y - downY) > 5) return;
    const hit = bandRenderer.hitTest(x, y);
    if (!hit) return;
    audio.playUiClick("open");
    lastGuideOpener = el.labGuideToggleBtn;
    controller.openGuide({ topicId: hit.id, highlightTarget: null });
  });
}

function bindEvents() {
  el.modelSourcesToggle.addEventListener("click", () => {
    const open = !store.getState().ui.drawerOpen;
    if (open) {
      if (store.getState().presentation?.active) {
        presentation.exit({ closeGuide: true });
      } else {
        controller.closeGuide();
      }
    }
    audio.playDrawerToggle(open);
    store.setState({ ui: { drawerOpen: open, specimenInfoOpen: false } });
  });

  el.drawerCloseBtn.addEventListener("click", () => {
    audio.playDrawerToggle(false);
    store.setState({ ui: { drawerOpen: false } });
  });

  el.specimenInfoBtn.addEventListener("click", () => {
    const open = !store.getState().ui.specimenInfoOpen;
    if (open) {
      if (store.getState().presentation?.active) {
        presentation.exit({ closeGuide: true });
      } else {
        controller.closeGuide();
      }
    }
    audio.playUiClick(open ? "open" : "close");
    store.setState({ ui: { specimenInfoOpen: open, drawerOpen: false } });
  });

  el.specimenInfoClose.addEventListener("click", () => {
    audio.playUiClick("close");
    store.setState({ ui: { specimenInfoOpen: false } });
  });

  if (el.whyHelperBtn) {
    el.whyHelperBtn.addEventListener("click", () => {
      const state = store.getState();
      if (state.presentation?.active) {
        presentation.exit({ closeGuide: false });
        lastGuideOpener = el.whyHelperBtn;
        audio.playUiClick("open");
        controller.openGuide({ topicId: "explain_current", highlightTarget: null });
        return;
      }
      const learning = state.learning;
      if (learning?.open && learning.topicId === "explain_current" && !learning.highlightTarget) {
        labAssistant.close({ restoreFocus: false });
      } else {
        lastGuideOpener = el.whyHelperBtn;
        audio.playUiClick("open");
        controller.openGuide({ topicId: "explain_current", highlightTarget: null });
      }
    });
  }

  if (el.spectrumModeGroup) {
    el.spectrumModeGroup.addEventListener("click", (evt) => {
      const btn = evt.target.closest(".spectrum-mode-btn");
      if (!btn) return;
      const mode = btn.dataset.spectrumMode;
      if (mode && (mode !== spectrumViewMode || store.getState().presentation?.active)) {
        audio.playUiClick("open");
        setSpectrumViewMode(mode);
      }
    });
  }

  document.addEventListener("keydown", (evt) => {
    const ui = store.getState().ui;
    if (evt.key === "Escape") {
      if (el.sheetModalOverlay && !el.sheetModalOverlay.classList.contains("hidden")) {
        closeSheetModal();
        return;
      }
      if (labExpanded) {
        setLabExpanded(false);
        return;
      }
      if (labScene && (labScene.getCameraPreset() === "sheet" || labScene.getCameraPreset() === "painting")) {
        const preset = labScene.getCameraPreset();
        if (preset === "sheet") audio.playPaperHandle(false);
        else audio.playInspectChime(false);
        labScene.exitInspectView?.();
        return;
      }
      if (store.getState().presentation?.active) {
        audio.playUiClick("close");
        presentation.exit({ closeGuide: true });
        el.presentModeBtn?.focus();
        return;
      }
      if (store.getState().learning?.open) {
        labAssistant.close({ restoreFocus: true });
      } else if (ui.drawerOpen) {
        audio.playDrawerToggle(false);
        store.setState({ ui: { drawerOpen: false } });
        el.modelSourcesToggle.focus();
      } else if (ui.specimenInfoOpen) {
        audio.playUiClick("close");
        store.setState({ ui: { specimenInfoOpen: false } });
        el.specimenInfoBtn.focus();
      }
    }
  });

  el.bandGapSlider.addEventListener("input", () => {
    const val = Number.parseFloat(el.bandGapSlider.value);
    if (!Number.isFinite(val)) return;
    el.bandGapInput.value = val.toFixed(2);
    updateSliderFill(el.bandGapSlider);
    audio.playBandGapDetent(val);
    controller.setBandGap(val, { immediate: false });
  });

  el.bandGapInput.addEventListener("input", () => {
    const raw = el.bandGapInput.value.trim();
    if (raw === "") return;
    const val = Number.parseFloat(raw);
    if (!Number.isFinite(val)) return;
    if (val >= 0.5 && val <= 9.0) {
      el.bandGapSlider.value = String(val);
      updateSliderFill(el.bandGapSlider);
      audio.playBandGapDetent(val);
    }
    controller.setBandGap(val, { immediate: false });
  });

  el.wavelengthSlider.addEventListener("input", () => {
    const val = Number.parseFloat(el.wavelengthSlider.value);
    if (!Number.isFinite(val)) return;
    el.wavelengthInput.value = String(val);
    updateSliderFill(el.wavelengthSlider);
    audio.playWavelengthDetent(val);
    controller.setWavelength(val, { immediate: false });
  });

  el.wavelengthInput.addEventListener("input", () => {
    const raw = el.wavelengthInput.value.trim();
    if (raw === "") return;
    const val = Number.parseFloat(raw);
    if (!Number.isFinite(val)) return;
    if (val >= 200 && val <= 2000) {
      el.wavelengthSlider.value = String(val);
      updateSliderFill(el.wavelengthSlider);
      audio.playWavelengthDetent(val);
    }
    controller.setWavelength(val, { immediate: false });
  });

  for (const toggleBtn of [el.portalAudioToggle, el.airlockAudioToggle, el.workbenchAudioToggle]) {
    if (!toggleBtn) continue;
    toggleBtn.addEventListener("click", () => {
      audio.toggleEnabled();
    });
  }

  if (el.sheetInspectBtn) {
    el.sheetInspectBtn.addEventListener("click", () => openSheetModal());
  }
  if (el.sheetBackBtn) {
    el.sheetBackBtn.addEventListener("click", () => {
      closeSheetModal();
      audio.playPaperHandle(false);
      labScene?.exitSheetView();
    });
  }
  if (el.sheetModalCloseBtn) {
    el.sheetModalCloseBtn.addEventListener("click", () => {
      closeSheetModal();
    });
  }
  if (el.sheetModalOverlay) {
    el.sheetModalOverlay.addEventListener("click", (evt) => {
      if (evt.target === el.sheetModalOverlay) {
        closeSheetModal();
      }
    });
  }
  if (el.paintingBackBtn) {
    el.paintingBackBtn.addEventListener("click", () => {
      audio.playInspectChime(false);
      labScene?.exitInspectView?.();
    });
  }
  if (el.expandLabBtn) {
    el.expandLabBtn.addEventListener("click", () => {
      if (!labExpanded && store.getState().presentation?.active) {
        presentation.interruptByUser();
      }
      setLabExpanded(!labExpanded);
    });
  }
  if (el.exitExpandLabBtn) {
    el.exitExpandLabBtn.addEventListener("click", () => {
      setLabExpanded(false);
    });
  }
  if (el.lockMouseLookBtn) {
    el.lockMouseLookBtn.addEventListener("click", () => {
      if (!labScene) return;
      if (labScene.getCameraPreset() !== "student") {
        labScene.setCameraPreset("student", { immediate: true });
      }
      audio.playUiClick("lock");
      labScene.requestWalkPointerLock?.();
      updateExpandHudState();
    });
  }
  document.addEventListener("pointerlockchange", updateExpandHudState);

  el.scanRunBtn.addEventListener("click", () => {
    if (store.getState().presentation?.active) {
      presentation.interruptByUser();
    }
    audio.playScannerAction("run");
    scanner.runScan();
  });

  el.scanPauseBtn.addEventListener("click", () => {
    const wasPaused = Boolean(store.getState().scanner?.paused);
    audio.playScannerAction(wasPaused ? "resume" : "pause");
    scanner.togglePause();
  });

  el.scanResetBtn.addEventListener("click", () => {
    audio.playScannerAction("reset");
    scanner.resetScan();
  });

  el.retryButton.addEventListener("click", () => {
    audio.playUiClick("error");
    controller.initialize();
  });

  if (el.cameraPresetGroup) {
    el.cameraPresetGroup.addEventListener("click", (evt) => {
      const btn = evt.target.closest(".camera-preset-btn");
      if (!btn || !labScene) return;
      const preset = btn.dataset.camera;
      if (preset) {
        if (preset === "sheet" || preset === "painting") {
          controller.closeGuide();
          store.setState({ ui: { drawerOpen: false, specimenInfoOpen: false } });
        }
        labScene.setCameraPreset(preset);
      }
    });
  }

  bindBandDiagramInteraction();
  bindSpectrumPointerInteraction();

  window.addEventListener("resize", () => {
    const state = store.getState();
    if (workbenchActive) {
      labScene?.resize();
      if (state.simulation) {
        bandRenderer.draw(el.bandCanvas, state.simulation, animPhase, { hoverRegionId: bandHoverRegionId });
        drawCurrentSpectrum(state.simulation, state);
      }
    }
  });
}

function startAnimationLoop() {
  if (animRafId !== null) return;
  lastFrameTime = performance.now();
  const tick = (now) => {
    if (!workbenchActive) {
      animRafId = null;
      return;
    }
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    animPhase = (animPhase + dt * 0.45) % 1;
    const sim = store.getState().simulation;
    if (sim) {
      bandRenderer.draw(el.bandCanvas, sim, animPhase, { hoverRegionId: bandHoverRegionId });
    }
    animRafId = window.requestAnimationFrame(tick);
  };
  animRafId = window.requestAnimationFrame(tick);
}

function stopAnimationLoop() {
  if (animRafId !== null) {
    window.cancelAnimationFrame(animRafId);
    animRafId = null;
  }
}

function setWorkbenchActive(active) {
  workbenchActive = Boolean(active);
  if (workbenchActive) {
    store.setState({ stage: "workbench" });
    labScene?.setPaused(false);
    if (!powerSwitchSoundFired) {
      audio.playLampStartup();
    }
    powerSwitchSoundFired = false;
    const state = store.getState();
    if (state.simulation) {
      labScene?.setSimulationState(state.simulation, state.inputs);
      drawCurrentSpectrum(state.simulation, state);
      bandRenderer.draw(el.bandCanvas, state.simulation, animPhase, { hoverRegionId: bandHoverRegionId });
    }
    startAnimationLoop();
  } else {
    scanner.interrupt();
    setLabExpanded(false, { silent: true });
    store.setState({ stage: "portal" });
    labScene?.setPaused(true);
    stopAnimationLoop();
  }
}

window.__opticalWorkbench = {
  is3dActive: () => Boolean(labScene),
  isFallbackActive: () => fallbackModeActive,
  isExpanded: () => labExpanded,
  setExpanded: (val) => setLabExpanded(val),
  project3dTarget: (id) => (labScene ? labScene.projectTarget(id) : null),
  getSceneStats: () => (labScene ? labScene.getSceneStats() : null),
  getCameraPreset: () => (labScene ? labScene.getCameraPreset() : null),
  setCameraPreset: (key, opts) => (labScene ? labScene.setCameraPreset(key, opts) : null),
  getWalkPose: () => (labScene ? labScene.getWalkPose() : null),
  setWalkPose: (pose) => (labScene ? labScene.setWalkPose(pose) : null),
  getAudioStatus: () => audio.getStatus(),
  getSpectrumViewMode: () => spectrumViewMode,
  setSpectrumViewMode: (m) => setSpectrumViewMode(m),
  isGuideOpen: () => Boolean(store.getState().learning?.open),
  getGuideState: () => store.getState().learning,
  openGuide: (opts) => controller.openGuide(opts),
  closeGuide: () => controller.closeGuide(),
  focusEquipment: (id, opts) => {
    if (!labScene) return false;
    labScene.focusEquipment(id, opts);
    controller.openGuide({ topicId: id, highlightTarget: id });
    return true;
  },
  isWhyOpen: () => Boolean(store.getState().learning?.open),
  setWhyOpen: (v) =>
    v ? controller.openGuide({ topicId: "explain_current" }) : controller.closeGuide(),
  startPresentation: () => presentation.start(),
  nextStep: () => presentation.next(),
  prevStep: () => presentation.previous(),
  pausePresentation: () => presentation.pause(),
  resumePresentation: () => presentation.resume(),
  restartPresentation: () => presentation.restart(),
  exitPresentation: () => presentation.exit({ closeGuide: true }),
  setAutoPlay: (v) => presentation.setAutoPlay(v),
  getPresentationState: () => store.getState().presentation,
};

store.subscribe(renderFromState);
bindEvents();
loadReferenceSpectra();
renderSpectrumModeChrome(store.getState().simulation);
syncAudioToggleButtons(Boolean(store.getState().audio?.enabled));
updateSliderFill(el.bandGapSlider);
updateSliderFill(el.wavelengthSlider);

createPortalController({
  onWorkbenchRevealed: () => setWorkbenchActive(true),
  onWorkbenchHidden: () => {
    powerSwitchSoundFired = false;
    closeSheetModal();
    presentation.exit({ closeGuide: true });
    scanner.interrupt?.();
    controller.cancelPendingScenario();
    setWorkbenchActive(false);
  },
  onGatewayZoom: () => audio.playPortalZoom(),
  onPowerActivated: () => {
    powerSwitchSoundFired = true;
    audio.playPowerSwitch();
  },
  onSkipToLab: () => audio.playUiClick("open"),
  onPortalReturn: () => audio.playPortalReturn(),
});

controller.initialize();
