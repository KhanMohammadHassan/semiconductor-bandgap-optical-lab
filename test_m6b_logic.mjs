/**
 * Focused Verification Suite for M6B-1:
 *   Unified Lab Guide, Beginner Explanations, Overlay Arbitration & Inspection Geometry
 *
 * Run via: node --test test_m6b_logic.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { createStore } from "./static/state.js";
import { createController } from "./static/controller.js";
import { GUIDE_TOPICS, buildExplanation, buildPresentationExplanation } from "./static/explanations.js";
import { createLabAssistant } from "./static/assistant.js";
import {
  PRESENTATION_STEPS,
  CUTOFF_SWEEP_WAVELENGTHS,
  createPresentationCoordinator,
} from "./static/presentation.js";
import { BandDiagramRenderer, SpectrumRenderer } from "./static/renderers.js";

const SAMPLE_MATERIALS = [
  { id: "gan", name: "Gallium Nitride", formula: "GaN", band_gap_ev: 3.44, band_gap_type: "Direct", category: "Semiconductor" },
  { id: "cds", name: "Cadmium Sulfide", formula: "CdS", band_gap_ev: 2.42, band_gap_type: "Direct", category: "Semiconductor" },
  { id: "gap", name: "Gallium Phosphide", formula: "GaP", band_gap_ev: 2.26, band_gap_type: "Indirect", category: "Semiconductor" },
  { id: "gaas", name: "Gallium Arsenide", formula: "GaAs", band_gap_ev: 1.42, band_gap_type: "Direct", category: "Semiconductor" },
  { id: "si", name: "Silicon", formula: "Si", band_gap_ev: 1.12, band_gap_type: "Indirect", category: "Semiconductor" },
  { id: "ge", name: "Germanium", formula: "Ge", band_gap_ev: 0.66, band_gap_type: "Indirect", category: "Semiconductor" },
  { id: "sio2", name: "Fused Silica", formula: "SiO2", band_gap_ev: 9.0, band_gap_type: "Insulator", category: "Reference insulator" },
];

function makeSim(matId, wlNm, customEg = null) {
  const mat = matId ? SAMPLE_MATERIALS.find((m) => m.id === matId) : null;
  const eg = mat ? mat.band_gap_ev : customEg;
  // Test fixture mirrors authoritative backend values without testing app math in production JS
  const eph = Number((1239.84 / wlNm).toFixed(4));
  const cut = Number((1239.84 / eg).toFixed(4));
  const eligible = eph >= eg;
  return {
    mode: mat ? "preset" : "custom",
    selected_material: mat,
    selected_wavelength_nm: wlNm,
    band_gap_ev: eg,
    photon_energy_ev: eph,
    cutoff_wavelength_nm: cut,
    absorption_eligible: eligible,
    energy_difference_ev: Number((eph - eg).toFixed(4)),
    spectral_region: wlNm < 380 ? "ultraviolet" : wlNm <= 750 ? "visible" : "infrared_swir",
    spectral_ranges: {
      plotting_domain_nm: [200, 2000],
      spectral_regions_nm: { ultraviolet: [200, 380], visible: [380, 750], infrared_swir: [750, 2000] },
      cutoff_position: cut < 200 ? "below_range" : cut > 2000 ? "above_range" : "within_range",
      absorption_eligible_range_nm: [200, Math.min(2000, cut)],
    },
  };
}

function makeFakeCanvas(width = 640, height = 260) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "10px monospace",
    textAlign: "left",
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    rect: noop,
    clip: noop,
    save: noop,
    restore: noop,
    stroke: noop,
    fill: noop,
    setLineDash: noop,
    setTransform: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    measureText: (t) => ({ width: String(t).length * 6.2 }),
    createLinearGradient: () => grad,
  };
  return {
    width,
    height,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    getContext: () => ctx,
  };
}

test("1 & 2. Every explanation uses live simulation state and never fabricates absorption percentages", () => {
  const allTopicIds = [
    ...GUIDE_TOPICS.map((t) => t.id),
    "ls01",
    "collimator",
    "sc01",
    "dt01",
    "specimen_rack",
    "electron_transition",
    "model_regions",
    "published_plot",
  ];

  const sims = [
    makeSim("cds", 420),
    makeSim("cds", 550),
    makeSim("si", 550),
    makeSim("sio2", 550),
    makeSim("gan", 550),
    makeSim(null, 550, 2.34),
  ];

  for (const sim of sims) {
    for (const id of allTopicIds) {
      for (const mode of ["bandgap", "published", "atomic"]) {
        const exp = buildExplanation(id, sim, { spectrumViewMode: mode });
        assert.ok(exp.title.length > 0);
        assert.ok(exp.plainEnglish.length > 20);
        const combined = [
          exp.title,
          exp.plainEnglish,
          exp.formula.substitution,
          ...exp.caveats,
        ].join(" ");
        assert.equal(/%/.test(combined), false, `Unexpected % character found in topic=${id}`);
      }
    }
  }

  // Live substitution must reflect current backend values dynamically
  const cds420 = buildExplanation("explain_current", makeSim("cds", 420));
  const cds550 = buildExplanation("explain_current", makeSim("cds", 550));
  assert.match(cds420.plainEnglish, /420 nm/);
  assert.match(cds420.plainEnglish, /allowed/i);
  assert.match(cds550.plainEnglish, /550 nm/);
  assert.match(cds550.plainEnglish, /passes through/i);
  assert.match(cds420.formula.substitution, /2\.9520 eV/);
  assert.match(cds550.formula.substitution, /2\.2543 eV/);
});

test("3. Indirect-gap caveats appear for GaP, Si, and Ge (and not for direct-gap presets)", () => {
  for (const indirectId of ["gap", "si", "ge"]) {
    const exp = buildExplanation("explain_current", makeSim(indirectId, 550));
    const joined = exp.caveats.join(" ").toLowerCase();
    assert.ok(joined.includes("phonon"), `${indirectId} should include phonon indirect-gap caveat`);
  }
  for (const directId of ["cds", "gaas", "gan"]) {
    const exp = buildExplanation("explain_current", makeSim(directId, 550));
    const joined = exp.caveats.join(" ").toLowerCase();
    assert.equal(joined.includes("phonon"), false, `${directId} should not claim indirect phonon assistance`);
  }
});

test("4. SiO2 is always described as an insulating glass reference", () => {
  const sio2Sim = makeSim("sio2", 550);
  for (const topic of ["explain_current", "sc01", "glass_vs_silicon", "band_gap"]) {
    const exp = buildExplanation(topic, sio2Sim);
    const fullText = `${exp.plainEnglish} ${exp.caveats.join(" ")}`.toLowerCase();
    assert.ok(fullText.includes("insulat") && fullText.includes("glass"), `Expected glass insulator note on ${topic}`);
  }
});

test("5. CdS thin-film and GaN exclusion caveats remain accurate in Published Data context", () => {
  const refJson = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "static/data/reference_spectra.json"), "utf-8")
  );
  const cdsExp = buildExplanation("explain_current", makeSim("cds", 550), {
    spectrumViewMode: "published",
    referenceData: refJson,
  });
  const ganExp = buildExplanation("explain_current", makeSim("gan", 550), {
    spectrumViewMode: "published",
    referenceData: refJson,
  });

  assert.match(cdsExp.caveats.join(" "), /RF-sputtered CdS thin film/i);
  assert.match(ganExp.caveats.join(" "), /epitaxial film/i);
  assert.match(ganExp.caveats.join(" "), /sub-gap/i);
});

test("6, 7, 10 & 11. Controller opens Guide on WHY?, swaps wafers cleanly, clears highlight on close, and arbitrates overlays", () => {
  const store = createStore();
  let lastPayload = null;
  const fakeApi = {
    checkHealth: async () => ({}),
    fetchMaterials: async () => SAMPLE_MATERIALS,
    scheduleSimulation: (payload, { onSuccess }) => {
      lastPayload = payload;
      onSuccess(makeSim(payload.material_id || null, payload.selected_wavelength_nm, payload.band_gap_ev));
    },
  };
  const controller = createController({ api: fakeApi, store });
  store.setState({ materials: SAMPLE_MATERIALS });
  controller.selectMaterial("cds");

  // Open Details & Sources first, then open Guide via WHY? -> Drawer must close
  store.setState({ ui: { drawerOpen: true, specimenInfoOpen: false } });
  controller.openGuide({ topicId: "explain_current", highlightTarget: null });

  let st = store.getState();
  assert.equal(st.learning.open, true);
  assert.equal(st.learning.topicId, "explain_current");
  assert.equal(st.learning.showFormula, false);
  assert.equal(st.ui.drawerOpen, false);
  assert.equal(st.ui.specimenInfoOpen, false);

  // Clicking equipment sets highlightTarget; selecting a wafer immediately swaps without breaking Guide
  controller.openGuide({ topicId: "sc01", highlightTarget: "sc01" });
  assert.equal(store.getState().learning.highlightTarget, "sc01");

  const ok = controller.selectMaterial("si");
  assert.equal(ok, true);
  assert.equal(lastPayload.material_id, "si");
  assert.equal(store.getState().inputs.materialId, "si");
  assert.equal(store.getState().learning.open, true);

  // Formula toggle flips showFormula state without physics recalculation
  controller.toggleGuideFormula();
  assert.equal(store.getState().learning.showFormula, true);

  // Closing the Guide clears highlightTarget
  controller.closeGuide();
  st = store.getState();
  assert.equal(st.learning.open, false);
  assert.equal(st.learning.highlightTarget, null);
});

test("8 & 9. Canvas hit-testing separates Spectrum wavelength bar dragging from deliberate inspect targets & Band regions", () => {
  globalThis.window = { devicePixelRatio: 1 };
  const sim = makeSim("cds", 550);

  const bandRenderer = new BandDiagramRenderer();
  const bandCanvas = makeFakeCanvas(620, 280);
  bandRenderer.draw(bandCanvas, sim, 0.25);
  const hitIds = bandRenderer.hitRegions.map((r) => r.id);
  assert.deepEqual(
    hitIds.sort(),
    ["band_gap", "conduction_band", "electron_transition", "incident_photon", "valence_band"].sort()
  );

  // Verify every registered Band Diagram rect is clickable
  for (const r of bandRenderer.hitRegions) {
    const cx = r.rect.x + r.rect.width / 2;
    const cy = r.rect.y + r.rect.height / 2;
    const hit = bandRenderer.hitTest(cx, cy);
    assert.equal(hit?.id, r.id);
  }

  const spectrumRenderer = new SpectrumRenderer();
  const specCanvas = makeFakeCanvas(640, 175);
  spectrumRenderer.draw(specCanvas, sim, { viewMode: "bandgap" });
  assert.ok(spectrumRenderer.barRect, "Incident drag barRect must remain populated");

  const incBar = spectrumRenderer.barRect;
  const barCenterX = incBar.x + incBar.width * 0.5;
  const barCenterY = incBar.y + incBar.height * 0.5;
  assert.equal(spectrumRenderer.isPointInIncidentBar(barCenterX, barCenterY), true);
  // Deliberate hit regions never cover the incident scrubbing bar
  const incOverlap = spectrumRenderer.hitTest(barCenterX, barCenterY);
  assert.equal(incOverlap, null);

  // Cutoff marker badge & model output regions remain clickable
  const cutoffHit = spectrumRenderer.hitRegions.find((r) => r.id === "cutoff_marker");
  assert.ok(cutoffHit, "Expected cutoff_marker inspectable region in bandgap mode");
  assert.equal(
    spectrumRenderer.hitTest(cutoffHit.rect.x + 4, cutoffHit.rect.y + 4)?.id,
    "cutoff_marker"
  );

  // Drag movement threshold protection is enforced in lab-scene.js and app.js (> 5px ignores click)
  const sceneSrc = fs.readFileSync(path.join(process.cwd(), "static/lab-scene.js"), "utf-8");
  assert.match(sceneSrc, /pointerDragged \|\| Math\.hypot\(evt\.clientX - pointerDownX, evt\.clientY - pointerDownY\) > 5/);
});

test("12. Keyboard topic navigation (ArrowRight/Home/End), single overlay DOM, and Escape structure", () => {
  const html = fs.readFileSync(path.join(process.cwd(), "static/index.html"), "utf-8");
  assert.equal(html.includes('id="whyHelperCard"'), false, "Separate #whyHelperCard must be removed in M6B-1");
  assert.equal(html.includes('id="labGuideConsole"'), true);
  assert.equal(html.includes('aria-live="polite"'), true);

  // Lightweight DOM stub for keyboard navigation inside assistant.js
  function makeBtn() {
    const classes = new Set();
    const attrs = {};
    const listeners = {};
    return {
      dataset: {},
      textContent: "",
      children: [],
      focused: false,
      classList: {
        toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      setAttribute: (k, v) => {
        attrs[k] = String(v);
      },
      getAttribute: (k) => attrs[k],
      addEventListener: (t, fn) => {
        (listeners[t] ||= []).push(fn);
      },
      dispatch: (t, evt = {}) => {
        for (const fn of listeners[t] || []) fn(evt);
      },
      closest: () => null,
      appendChild: function (child) {
        this.children.push(child);
      },
      focus: function () {
        this.focused = true;
      },
    };
  }

  let createdButtons = [];
  let topicsListeners = {};
  const topicsWrap = {
    innerHTML: "",
    appendChild: (b) => createdButtons.push(b),
    querySelectorAll: () => createdButtons,
    addEventListener: (t, fn) => {
      (topicsListeners[t] ||= []).push(fn);
    },
  };

  globalThis.document = {
    createElement: () => makeBtn(),
  };

  const store = createStore();
  const fakeApi = {
    checkHealth: async () => ({}),
    fetchMaterials: async () => SAMPLE_MATERIALS,
    scheduleSimulation: () => {},
  };
  const controller = createController({ api: fakeApi, store });
  const closeBtn = makeBtn();
  const toggleBtn = makeBtn();
  const whyBtn = makeBtn();
  const formulaToggle = makeBtn();
  const consoleEl = makeBtn();

  const assistant = createLabAssistant({
    elements: {
      toggleBtn,
      whyBtn,
      consoleEl,
      closeBtn,
      topicsWrap,
      formulaToggle,
      title: makeBtn(),
      badge: makeBtn(),
      body: makeBtn(),
      formulaBox: makeBtn(),
      formulaEq1: makeBtn(),
      formulaEq2: makeBtn(),
      formulaDefs: makeBtn(),
      formulaSub: makeBtn(),
      caveatsWrap: makeBtn(),
    },
    store,
    controller,
  });

  assert.equal(createdButtons.length, 8);
  // Keyboard navigation moves focus across topic pills cleanly
  const first = createdButtons[0];
  const evtRight = {
    key: "ArrowRight",
    target: { closest: () => first },
    preventDefault: () => {},
  };
  topicsListeners.keydown[0](evtRight);
  assert.equal(createdButtons[1].focused, true);

  const evtEnd = {
    key: "End",
    target: { closest: () => createdButtons[1] },
    preventDefault: () => {},
  };
  topicsListeners.keydown[0](evtEnd);
  assert.equal(createdButtons[7].focused, true);

  controller.openGuide({ topicId: "explain_current" });
  assistant.render(store.getState());
  assert.equal(consoleEl.classList.contains("hidden"), false);

  assistant.close({ restoreFocus: true });
  assert.equal(store.getState().learning.open, false);
});

// ─── M6B-2: Guided Presentation Engine Tests ─────────────────────────────────

function makePresentationHarness({ silentAbort = false, reducedMotion = true } = {}) {
  const store = createStore();
  store.setState({ materials: SAMPLE_MATERIALS });

  const calls = [];
  const pendingQueue = [];
  const spectrumCalls = [];
  const cameraCalls = [];
  const audioCues = [];
  let audioMuted = false;

  const fakeApi = {
    checkHealth: async () => ({}),
    fetchMaterials: async () => SAMPLE_MATERIALS,
    scheduleSimulation: (payload, callbacks) => {
      calls.push(payload);
      if (silentAbort) {
        // Deliberately never invoke onSuccess or onError (simulates frozen ApiClient AbortError drop)
        pendingQueue.push({ payload, callbacks });
        return;
      }
      const sim = makeSim(payload.material_id || null, payload.selected_wavelength_nm, payload.band_gap_ev || null);
      queueMicrotask(() => {
        callbacks.onSuccess(sim);
      });
    },
  };

  const controller = createController({ api: fakeApi, store });
  const presentation = createPresentationCoordinator({
    store,
    controller,
    setSpectrumViewMode: (mode, opts) => spectrumCalls.push({ mode, opts }),
    labScene: {
      setCameraPreset: (preset, opts) => cameraCalls.push({ preset, opts }),
      setHighlightedEquipment: () => {},
    },
    audio: {
      playGuideStep: (idx) => {
        if (!audioMuted) audioCues.push(idx);
      },
    },
    prefersReducedMotion: () => reducedMotion,
  });

  controller.setManualInteractionHandler(() => presentation.interruptByUser());

  return {
    store,
    controller,
    presentation,
    calls,
    pendingQueue,
    spectrumCalls,
    cameraCalls,
    audioCues,
    setMuted: (m) => {
      audioMuted = m;
    },
  };
}

test("M6B-2 1–3 & 9. Nine-step sequence order, valid materials/wavelengths, and Auto-Play OFF by default", async () => {
  assert.equal(PRESENTATION_STEPS.length, 9);
  assert.deepEqual(
    PRESENTATION_STEPS.map((s) => s.materialId),
    ["cds", "cds", "cds", "cds", "cds", "si", "sio2", "gaas", "cds"]
  );
  assert.deepEqual(
    PRESENTATION_STEPS.map((s) => s.wavelengthNm),
    [550, 550, 420, 620, 460, 550, 550, 550, 588]
  );
  assert.deepEqual(
    CUTOFF_SWEEP_WAVELENGTHS,
    [460, 480, 495, 505, 510, 512, 513, 515, 520, 535, 560]
  );

  const { store, presentation } = makePresentationHarness();
  assert.equal(store.getState().presentation.autoPlay, false);
  await presentation.start();
  const pres = store.getState().presentation;
  assert.equal(pres.active, true);
  assert.equal(pres.stepIndex, 0);
  assert.equal(pres.autoPlay, false);
  assert.equal(pres.status, "ready");
});

test("M6B-2 4–8. Start, Next, Previous, Restart, and Exit invalidate runToken", async () => {
  const { store, presentation, spectrumCalls, cameraCalls } = makePresentationHarness();

  await presentation.start();
  assert.equal(store.getState().presentation.stepIndex, 0);
  const t1 = store.getState().presentation.runToken;

  await presentation.next();
  assert.equal(store.getState().presentation.stepIndex, 1);
  assert.equal(cameraCalls.at(-1).preset, "specimen");

  await presentation.next();
  assert.equal(store.getState().presentation.stepIndex, 2);
  assert.equal(store.getState().inputs.wavelengthNm, 420);

  await presentation.previous();
  assert.equal(store.getState().presentation.stepIndex, 1);
  assert.equal(store.getState().inputs.wavelengthNm, 550);

  await presentation.restart();
  assert.equal(store.getState().presentation.stepIndex, 0);
  assert.equal(store.getState().presentation.autoPlay, false);
  assert.ok(store.getState().presentation.runToken > t1);

  const beforeExitToken = store.getState().presentation.runToken;
  presentation.exit({ closeGuide: true });
  assert.equal(store.getState().presentation.active, false);
  assert.equal(store.getState().mode, "explore");
  assert.ok(store.getState().presentation.runToken > beforeExitToken);
  assert.ok(spectrumCalls.length >= 4);
});

test("M6B-2 9–11 & 16. Pause, Resume canonical restore, manual interaction interruption, and audio mute", async () => {
  const { store, controller, presentation, audioCues, setMuted } = makePresentationHarness();

  await presentation.start();
  await presentation.goToStep(5); // Step 6: Silicon 550 nm
  assert.equal(store.getState().inputs.materialId, "si");

  // User manually explores Ge at 1500 nm while presentation is active
  controller.selectMaterial("ge");
  controller.setWavelength(1500, { immediate: true });
  const manualState = store.getState();
  assert.equal(manualState.presentation.status, "paused_manual");
  assert.equal(manualState.presentation.manualInterrupted, true);
  assert.equal(manualState.presentation.autoPlay, false);
  assert.equal(manualState.inputs.materialId, "ge");

  // Mute audio and Resume -> restores Step 6 (Si at 550 nm) without firing audio cue
  const cuesBeforeMute = audioCues.length;
  setMuted(true);
  await presentation.resume();
  const resumed = store.getState();
  assert.equal(resumed.presentation.manualInterrupted, false);
  assert.equal(resumed.presentation.status, "ready");
  assert.equal(resumed.inputs.materialId, "si");
  assert.equal(resumed.inputs.wavelengthNm, 550);
  assert.equal(audioCues.length, cuesBeforeMute);

  // Pause explicitly
  presentation.pause();
  assert.equal(store.getState().presentation.status, "paused");
  assert.equal(store.getState().presentation.autoPlayPaused, true);
});

test("M6B-2 12–14. Mandatory regression: silent-abort API drops still settle Promises & rapid Next/Prev keeps only latest runToken", async () => {
  const { store, controller, presentation, pendingQueue } = makePresentationHarness({ silentAbort: true });

  const p1 = presentation.start(); // Step 1, never gets callback
  const p2 = presentation.next(); // Preempts p1 silently
  const p3 = presentation.next(); // Preempts p2 silently

  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.cancelled, true);
  assert.equal(r2.cancelled, true);

  // Even if late callback arrives for p1/p2, stale token prevents state mutation
  const staleSim = makeSim("sio2", 999);
  pendingQueue[0].callbacks.onSuccess(staleSim);
  assert.notEqual(store.getState().simulation?.selected_wavelength_nm, 999);

  // Manual interruption during pending scenario settles p3 cleanly
  controller.setWavelength(700, { immediate: true });
  const r3 = await p3;
  assert.equal(r3.cancelled, true);
  assert.equal(store.getState().presentation.status, "paused_manual");
});

test("M6B-2 15. Step 5 cutoff sweep stops immediately on cancellation", async () => {
  const { store, presentation } = makePresentationHarness({ reducedMotion: false });
  await presentation.start();
  const sweepPromise = presentation.goToStep(4); // Step 5 (index 4) starts sweep

  // Cancel shortly after Step 5 begins
  await new Promise((r) => setTimeout(r, 30));
  presentation.exit({ closeGuide: true });
  const res = await sweepPromise;
  assert.equal(res.cancelled, true);
  assert.equal(store.getState().presentation.active, false);
});

test("M6B-2 17–20. Scientific narration guardrails: no 100% absorption, Si indirect caveat, SiO2 insulator, He I D3 emission", () => {
  const refData = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "static/data/reference_spectra.json"), "utf8")
  );

  for (const step of PRESENTATION_STEPS) {
    const sim = makeSim(step.materialId, step.wavelengthNm);
    const out = buildPresentationExplanation(step, sim, {
      spectrumViewMode: step.spectrumView,
      referenceData: refData,
    });
    assert.ok(out.plainEnglish.length > 20);
    assert.ok(!out.plainEnglish.includes("100%"), `Step ${step.number} must never claim 100% absorption`);
  }

  const siStep = PRESENTATION_STEPS[5];
  const siOut = buildPresentationExplanation(siStep, makeSim("si", 550), { referenceData: refData });
  assert.ok(siOut.caveats.some((c) => /indirect/i.test(c) && /phonon/i.test(c)));

  const sio2Step = PRESENTATION_STEPS[6];
  const sio2Out = buildPresentationExplanation(sio2Step, makeSim("sio2", 550), { referenceData: refData });
  assert.ok(/REFERENCE INSULATOR/i.test(sio2Out.plainEnglish));
  assert.ok(/NOT A SEMICONDUCTOR/i.test(sio2Out.plainEnglish));

  const gaasStep = PRESENTATION_STEPS[7];
  const gaasOut = buildPresentationExplanation(gaasStep, makeSim("gaas", 550), {
    spectrumViewMode: "published",
    referenceData: refData,
  });
  assert.ok(gaasOut.caveats.some((c) => c.includes("MBE-grown GaAs")));

  const step9 = PRESENTATION_STEPS[8];
  const step9Out = buildPresentationExplanation(step9, makeSim("cds", 588), {
    spectrumViewMode: "atomic",
    referenceData: refData,
  });
  assert.ok(step9Out.plainEnglish.includes("He I D3"));
  assert.ok(/emission/i.test(step9Out.plainEnglish));
});
