/**
 * Centralized Vanilla JS State Store (Milestone 4A)
 *
 * Canonical application state container with shallow-guarded snapshots and
 * subscriber notifications. Never duplicates physics calculations.
 */

function createInitialState() {
  return {
    stage: "portal",
    mode: "explore",

    inputs: {
      selectionType: "preset",
      materialId: "cds",
      bandGapEv: 2.42,
      wavelengthNm: 550,
    },

    materials: [],
    simulation: null,

    learning: {
      open: false,
      topicId: "explain_current",
      showFormula: false,
      highlightTarget: null,
    },

    presentation: {
      active: false,
      stepIndex: 0,
      totalSteps: 9,
      status: "idle",
      autoPlay: false,
      autoPlayPaused: false,
      manualInterrupted: false,
      runToken: 0,
      pendingLabel: null,
      highlightTarget: null,
      errorMessage: null,
    },

    scanner: {
      active: false,
      paused: false,
      completed: false,
      progress: 0,
      nearCutoff: false,
      currentStepWavelength: null,
    },

    audio: {
      enabled: true,
      unlocked: false,
    },

    ui: {
      drawerOpen: false,
      specimenInfoOpen: false,
      isDraggingSpectrum: false,
      connectionStatus: "loading",
      connectionText: "CONNECTING",
      error: null,
    },
  };
}

function freezeSnapshot(state) {
  Object.freeze(state.inputs);
  Object.freeze(state.learning);
  Object.freeze(state.presentation);
  Object.freeze(state.scanner);
  Object.freeze(state.audio);
  Object.freeze(state.ui);
  return Object.freeze(state);
}

const NESTED_KEYS = new Set([
  "inputs",
  "learning",
  "presentation",
  "scanner",
  "audio",
  "ui",
]);

export function createStore() {
  let currentState = freezeSnapshot(createInitialState());
  const listeners = new Set();

  function getState() {
    return currentState;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Store subscriber must be a function.");
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function setState(patch) {
    if (!patch || typeof patch !== "object") {
      return currentState;
    }

    const prevState = currentState;
    const next = {
      ...prevState,
      inputs: prevState.inputs,
      learning: prevState.learning,
      presentation: prevState.presentation,
      scanner: prevState.scanner,
      audio: prevState.audio,
      ui: prevState.ui,
    };

    for (const [key, value] of Object.entries(patch)) {
      if (NESTED_KEYS.has(key) && value && typeof value === "object") {
        next[key] = { ...prevState[key], ...value };
      } else {
        next[key] = value;
      }
    }

    currentState = freezeSnapshot(next);
    for (const listener of listeners) {
      listener(currentState, prevState);
    }
    return currentState;
  }

  function resetState() {
    const prevState = currentState;
    currentState = freezeSnapshot(createInitialState());
    for (const listener of listeners) {
      listener(currentState, prevState);
    }
    return currentState;
  }

  return {
    getState,
    subscribe,
    setState,
    resetState,
  };
}
