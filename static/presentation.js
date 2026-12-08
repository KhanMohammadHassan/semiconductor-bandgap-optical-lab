/**
 * Nine-Step Guided Presentation Engine (Milestone 6B-2)
 *
 * Coordinates presenter-paced and optional Auto-Play guided demonstrations
 * using the centralized store, cancellable controller scenarios, and
 * monotonic run tokens. Never computes physics locally.
 */

export const CUTOFF_SWEEP_WAVELENGTHS = Object.freeze([
  460, 480, 495, 505, 510, 512, 513, 515, 520, 535, 560,
]);

export const PRESENTATION_STEPS = Object.freeze([
  Object.freeze({
    id: "welcome_overview",
    number: 1,
    title: "Welcome & Optical Lab Overview",
    badge: "STEP 01 / 09",
    materialId: "cds",
    wavelengthNm: 550,
    spectrumView: "bandgap",
    cameraPreset: "bench",
    highlightTarget: null,
    focusLabel: "LS-01 -> Specimen Chamber -> DT-01",
  }),
  Object.freeze({
    id: "band_gap_concept",
    number: 2,
    title: "Understanding the Band Gap",
    badge: "STEP 02 / 09",
    materialId: "cds",
    wavelengthNm: 550,
    spectrumView: "bandgap",
    cameraPreset: "specimen",
    highlightTarget: "sc01",
    focusLabel: "Valence Band, Conduction Band & Eg",
  }),
  Object.freeze({
    id: "enough_photon_energy",
    number: 3,
    title: "Enough Photon Energy (420 nm)",
    badge: "STEP 03 / 09",
    materialId: "cds",
    wavelengthNm: 420,
    spectrumView: "bandgap",
    cameraPreset: "optical",
    highlightTarget: "dt01",
    focusLabel: "Violet Beam & Allowed Transition",
  }),
  Object.freeze({
    id: "not_enough_photon_energy",
    number: 4,
    title: "Not Enough Photon Energy (620 nm)",
    badge: "STEP 04 / 09",
    materialId: "cds",
    wavelengthNm: 620,
    spectrumView: "bandgap",
    cameraPreset: "optical",
    highlightTarget: "dt01",
    focusLabel: "Transmitted Beam & Detector",
  }),
  Object.freeze({
    id: "cutoff_wavelength_sweep",
    number: 5,
    title: "The Cutoff Wavelength",
    badge: "STEP 05 / 09",
    materialId: "cds",
    wavelengthNm: 460,
    sweepWavelengths: CUTOFF_SWEEP_WAVELENGTHS,
    spectrumView: "bandgap",
    cameraPreset: "bench",
    highlightTarget: null,
    focusLabel: "Controlled Sweep Around ~512.3 nm",
  }),
  Object.freeze({
    id: "silicon_indirect_gap",
    number: 6,
    title: "Silicon — Smaller Band Gap",
    badge: "STEP 06 / 09",
    materialId: "si",
    wavelengthNm: 550,
    spectrumView: "bandgap",
    cameraPreset: "bench",
    highlightTarget: "sc01",
    focusLabel: "Silicon Wafer & Indirect-Gap Caveat",
  }),
  Object.freeze({
    id: "fused_silica_insulator",
    number: 7,
    title: "Fused Silica — Glass Reference",
    badge: "STEP 07 / 09",
    materialId: "sio2",
    wavelengthNm: 550,
    spectrumView: "bandgap",
    cameraPreset: "bench",
    highlightTarget: "specimen_rack",
    focusLabel: "Reference Insulator (Not a Semiconductor)",
  }),
  Object.freeze({
    id: "published_optical_data",
    number: 8,
    title: "Published Optical Data: k(λ)",
    badge: "STEP 08 / 09",
    materialId: "gaas",
    wavelengthNm: 550,
    spectrumView: "published",
    cameraPreset: "bench",
    highlightTarget: null,
    focusLabel: "MBE GaAs k(λ) Curve & Model λc",
  }),
  Object.freeze({
    id: "atomic_vs_solid_summary",
    number: 9,
    title: "Atomic Lines vs. Solid Bands",
    badge: "STEP 09 / 09",
    materialId: "cds",
    wavelengthNm: 588,
    spectrumView: "atomic",
    cameraPreset: "bench",
    highlightTarget: null,
    focusLabel: "Fraunhofer, He I D3 Emission & Summary",
  }),
]);

const AUTOPLAY_DWELL_MS = 9000;
const AUTOPLAY_TICK_MS = 100;
const SWEEP_FAST_DWELL_MS = 280;
const SWEEP_NEAR_CUTOFF_DWELL_MS = 560;

export function createPresentationCoordinator({
  store,
  controller,
  setSpectrumViewMode,
  labScene = null,
  audio = null,
  onPrepareStart = null,
  onBeforeExit = null,
  onProgress = null,
  prefersReducedMotion = null,
} = {}) {
  let sweepTimer = null;
  let sweepResolve = null;
  let autoPlayTimer = null;
  let autoPlayProgressTimer = null;
  let autoPlayStartedAt = 0;

  function isReducedMotion() {
    if (typeof prefersReducedMotion === "function") {
      return Boolean(prefersReducedMotion());
    }
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function clearTimers() {
    if (sweepTimer !== null) {
      clearTimeout(sweepTimer);
      sweepTimer = null;
    }
    if (sweepResolve !== null) {
      const resolve = sweepResolve;
      sweepResolve = null;
      resolve(false);
    }
    if (autoPlayTimer !== null) {
      clearTimeout(autoPlayTimer);
      autoPlayTimer = null;
    }
    if (autoPlayProgressTimer !== null) {
      clearInterval(autoPlayProgressTimer);
      autoPlayProgressTimer = null;
    }
    if (onProgress) onProgress(0);
  }

  function waitDelay(ms, token) {
    return new Promise((resolve) => {
      if (sweepTimer !== null) {
        clearTimeout(sweepTimer);
        sweepTimer = null;
      }
      if (sweepResolve !== null) {
        const prev = sweepResolve;
        sweepResolve = null;
        prev(false);
      }
      sweepResolve = resolve;
      sweepTimer = setTimeout(() => {
        sweepTimer = null;
        if (sweepResolve === resolve) {
          sweepResolve = null;
        }
        const pres = store.getState().presentation;
        resolve(Boolean(pres?.active) && pres.runToken === token);
      }, ms);
    });
  }

  function nextRunToken() {
    return (store.getState().presentation?.runToken || 0) + 1;
  }

  function isTokenValid(token) {
    const pres = store.getState().presentation;
    return Boolean(pres?.active) && pres.runToken === token;
  }

  function scheduleAutoPlay(token) {
    clearTimers();
    const pres = store.getState().presentation;
    if (
      !pres?.active ||
      !pres.autoPlay ||
      pres.autoPlayPaused ||
      pres.manualInterrupted ||
      pres.stepIndex >= PRESENTATION_STEPS.length - 1 ||
      pres.runToken !== token
    ) {
      return;
    }

    autoPlayStartedAt = Date.now();
    if (onProgress) onProgress(0);

    autoPlayProgressTimer = setInterval(() => {
      if (!isTokenValid(token)) {
        clearTimers();
        return;
      }
      const elapsed = Date.now() - autoPlayStartedAt;
      const pct = Math.max(0, Math.min(100, (elapsed / AUTOPLAY_DWELL_MS) * 100));
      if (onProgress) onProgress(pct);
    }, AUTOPLAY_TICK_MS);

    autoPlayTimer = setTimeout(() => {
      clearTimers();
      if (!isTokenValid(token)) return;
      const cur = store.getState().presentation;
      if (!cur.autoPlay || cur.autoPlayPaused || cur.manualInterrupted) return;
      if (cur.stepIndex < PRESENTATION_STEPS.length - 1) {
        goToStep(cur.stepIndex + 1);
      }
    }, AUTOPLAY_DWELL_MS);
  }

  async function runCutoffSweep(step, token) {
    const list = step.sweepWavelengths || [];
    if (list.length <= 1) return true;

    const samples = isReducedMotion() ? [512] : list.slice(1);
    store.setState({
      presentation: {
        status: "sweeping",
        pendingLabel: "Cutoff sweep (~512.3 nm)",
      },
    });

    for (const wl of samples) {
      if (!isTokenValid(token)) return false;
      const nearCutoff = wl >= 505 && wl <= 520;
      const dwellMs = nearCutoff ? SWEEP_NEAR_CUTOFF_DWELL_MS : SWEEP_FAST_DWELL_MS;

      const cont = await waitDelay(dwellMs, token);
      if (!cont || !isTokenValid(token)) return false;

      const outcome = await controller.awaitScenarioStep(wl, () => !isTokenValid(token));
      if (outcome.cancelled || !isTokenValid(token)) return false;
      if (outcome.error) {
        store.setState({
          presentation: {
            status: "paused",
            pendingLabel: null,
            errorMessage: outcome.error.message || "Cutoff sweep request failed.",
          },
        });
        return false;
      }
    }

    return isTokenValid(token);
  }

  async function applyStep(stepIndex, token) {
    const clamped = Math.max(0, Math.min(PRESENTATION_STEPS.length - 1, stepIndex));
    const step = PRESENTATION_STEPS[clamped];

    store.setState({
      presentation: {
        active: true,
        stepIndex: clamped,
        totalSteps: PRESENTATION_STEPS.length,
        status: "transitioning",
        manualInterrupted: false,
        autoPlayPaused: false,
        pendingLabel: step.title,
        highlightTarget: step.highlightTarget || null,
        errorMessage: null,
      },
      learning: {
        open: true,
        topicId: step.id,
        highlightTarget: step.highlightTarget || null,
      },
      ui: {
        drawerOpen: false,
        specimenInfoOpen: false,
      },
    });

    const outcome = await controller.applyScenario({
      selectionType: "preset",
      materialId: step.materialId,
      wavelengthNm: step.wavelengthNm,
      isCancelledFn: () => !isTokenValid(token),
    });

    if (outcome.cancelled || !isTokenValid(token)) {
      return { cancelled: true };
    }

    if (outcome.error) {
      store.setState({
        presentation: {
          status: "paused",
          pendingLabel: null,
          errorMessage: outcome.error.message || "Unable to load step scenario.",
        },
      });
      return { cancelled: false, error: outcome.error };
    }

    if (setSpectrumViewMode) {
      setSpectrumViewMode(step.spectrumView, { fromPresentation: true });
    }
    if (labScene?.setCameraPreset) {
      labScene.setCameraPreset(step.cameraPreset, { immediate: isReducedMotion(), fromPresentation: true });
    }
    if (labScene?.setHighlightedEquipment) {
      labScene.setHighlightedEquipment(step.highlightTarget || null);
    }
    if (audio?.playGuideStep) {
      audio.playGuideStep(clamped);
    }

    if (Array.isArray(step.sweepWavelengths) && step.sweepWavelengths.length > 1) {
      const ok = await runCutoffSweep(step, token);
      if (!ok) {
        return { cancelled: !isTokenValid(token) };
      }
    }

    if (!isTokenValid(token)) {
      return { cancelled: true };
    }

    store.setState({
      presentation: {
        status: "ready",
        pendingLabel: null,
        errorMessage: null,
      },
    });

    if (store.getState().presentation.autoPlay) {
      scheduleAutoPlay(token);
    }

    return { cancelled: false, data: outcome.data };
  }

  function start() {
    clearTimers();
    controller.cancelPendingScenario();
    if (onPrepareStart) onPrepareStart();

    const token = nextRunToken();
    store.setState({
      presentation: {
        active: true,
        stepIndex: 0,
        totalSteps: PRESENTATION_STEPS.length,
        status: "transitioning",
        autoPlay: false,
        autoPlayPaused: false,
        manualInterrupted: false,
        runToken: token,
        pendingLabel: PRESENTATION_STEPS[0].title,
        highlightTarget: PRESENTATION_STEPS[0].highlightTarget || null,
        errorMessage: null,
      },
    });

    return applyStep(0, token);
  }

  function goToStep(index) {
    const pres = store.getState().presentation;
    if (!pres?.active) return Promise.resolve({ cancelled: true });

    clearTimers();
    controller.cancelPendingScenario();

    const clamped = Math.max(0, Math.min(PRESENTATION_STEPS.length - 1, index));
    const token = nextRunToken();
    store.setState({
      presentation: {
        runToken: token,
        stepIndex: clamped,
        manualInterrupted: false,
        autoPlayPaused: false,
      },
    });

    return applyStep(clamped, token);
  }

  function next() {
    const pres = store.getState().presentation;
    if (!pres?.active) return Promise.resolve({ cancelled: true });
    if (pres.stepIndex >= PRESENTATION_STEPS.length - 1) {
      return Promise.resolve({ cancelled: false });
    }
    return goToStep(pres.stepIndex + 1);
  }

  function previous() {
    const pres = store.getState().presentation;
    if (!pres?.active) return Promise.resolve({ cancelled: true });
    if (pres.stepIndex <= 0) {
      return Promise.resolve({ cancelled: false });
    }
    return goToStep(pres.stepIndex - 1);
  }

  function restart() {
    clearTimers();
    controller.cancelPendingScenario();
    const token = nextRunToken();
    store.setState({
      presentation: {
        active: true,
        stepIndex: 0,
        totalSteps: PRESENTATION_STEPS.length,
        status: "transitioning",
        autoPlay: false,
        autoPlayPaused: false,
        manualInterrupted: false,
        runToken: token,
        pendingLabel: PRESENTATION_STEPS[0].title,
        highlightTarget: PRESENTATION_STEPS[0].highlightTarget || null,
        errorMessage: null,
      },
    });
    return applyStep(0, token);
  }

  function pause() {
    const pres = store.getState().presentation;
    if (!pres?.active) return;
    clearTimers();
    controller.cancelPendingScenario();
    const token = nextRunToken();
    store.setState({
      presentation: {
        runToken: token,
        status: "paused",
        autoPlayPaused: true,
        pendingLabel: null,
      },
    });
  }

  function resume() {
    const pres = store.getState().presentation;
    if (!pres?.active) return Promise.resolve({ cancelled: true });
    clearTimers();
    controller.cancelPendingScenario();
    const token = nextRunToken();
    store.setState({
      presentation: {
        runToken: token,
        status: "transitioning",
        autoPlayPaused: false,
        manualInterrupted: false,
      },
    });
    return applyStep(pres.stepIndex, token);
  }

  function setAutoPlay(enabled) {
    const pres = store.getState().presentation;
    if (!pres?.active) return;
    const nextVal = typeof enabled === "boolean" ? enabled : !pres.autoPlay;

    if (!nextVal) {
      clearTimers();
      store.setState({
        presentation: {
          autoPlay: false,
          autoPlayPaused: false,
        },
      });
      return;
    }

    store.setState({
      presentation: {
        autoPlay: true,
        autoPlayPaused: false,
      },
    });

    if (pres.status === "paused" || pres.status === "paused_manual" || pres.manualInterrupted) {
      resume();
    } else if (pres.status === "ready") {
      scheduleAutoPlay(pres.runToken);
    }
  }

  function interruptByUser() {
    const pres = store.getState().presentation;
    if (!pres?.active) return;
    clearTimers();
    controller.cancelPendingScenario();
    const token = nextRunToken();
    store.setState({
      presentation: {
        runToken: token,
        status: "paused_manual",
        autoPlay: false,
        autoPlayPaused: true,
        manualInterrupted: true,
        pendingLabel: null,
      },
    });
  }

  function exit({ closeGuide = true } = {}) {
    const pres = store.getState().presentation;
    clearTimers();
    controller.cancelPendingScenario();

    const token = nextRunToken();
    if (!pres?.active && store.getState().mode !== "presentation") {
      return;
    }

    if (onBeforeExit) onBeforeExit();
    if (labScene?.setHighlightedEquipment) {
      labScene.setHighlightedEquipment(null);
    }

    store.setState({
      mode: "explore",
      presentation: {
        active: false,
        stepIndex: 0,
        totalSteps: PRESENTATION_STEPS.length,
        status: "idle",
        autoPlay: false,
        autoPlayPaused: false,
        manualInterrupted: false,
        runToken: token,
        pendingLabel: null,
        highlightTarget: null,
        errorMessage: null,
      },
      learning: closeGuide
        ? { open: false, topicId: "explain_current", highlightTarget: null }
        : { topicId: "explain_current", highlightTarget: null },
    });
  }

  return {
    start,
    next,
    previous,
    goToStep,
    restart,
    pause,
    resume,
    setAutoPlay,
    interruptByUser,
    exit,
    getSteps: () => PRESENTATION_STEPS,
  };
}
