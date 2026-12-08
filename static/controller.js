/**
 * Central Command Dispatcher (Milestone 4A)
 *
 * Routes every material, band-gap, wavelength, and scanner simulation change
 * through one authoritative path backed by ApiClient + Python physics_engine.
 */

export function createController({ api, store }) {
  let interruptHandler = null;
  let manualInteractionHandler = null;
  let pendingScanResolve = null;
  let pendingScenarioResolve = null;

  function setInterruptHandler(fn) {
    interruptHandler = typeof fn === "function" ? fn : null;
  }

  function setManualInteractionHandler(fn) {
    manualInteractionHandler = typeof fn === "function" ? fn : null;
  }

  function cancelPendingScanStep() {
    if (pendingScanResolve) {
      const resolve = pendingScanResolve;
      pendingScanResolve = null;
      resolve({ cancelled: true });
    }
  }

  function cancelPendingScenario() {
    if (pendingScenarioResolve) {
      const resolve = pendingScenarioResolve;
      pendingScenarioResolve = null;
      resolve({ cancelled: true });
    }
  }

  function interruptByUser(reason = "manual") {
    cancelPendingScenario();
    if (manualInteractionHandler) {
      manualInteractionHandler(reason);
    }
  }

  function interruptActiveScan() {
    cancelPendingScanStep();
    if (interruptHandler) {
      interruptHandler();
    }
  }

  function buildSimulationPayload(inputs) {
    if (inputs.selectionType === "preset" && inputs.materialId) {
      return {
        material_id: inputs.materialId,
        selected_wavelength_nm: inputs.wavelengthNm,
      };
    }
    return {
      band_gap_ev: inputs.bandGapEv,
      selected_wavelength_nm: inputs.wavelengthNm,
    };
  }

  function dispatchSimulation(payload, { immediate = false } = {}) {
    const current = store.getState();
    if (!current.simulation) {
      store.setState({
        ui: { connectionStatus: "loading", connectionText: "SIMULATING" },
      });
    }

    api.scheduleSimulation(
      payload,
      {
        onStart: () => {},
        onSuccess: (data) => {
          store.setState({
            simulation: data,
            ui: {
              connectionStatus: "online",
              connectionText: "LOCAL ENGINE ONLINE",
              error: null,
            },
          });
        },
        onError: (err) => {
          if (err.isValidation) {
            store.setState({
              ui: {
                connectionStatus: "online",
                connectionText: "LOCAL ENGINE ONLINE",
                error: {
                  title: "VALIDATION ERROR",
                  message: err.message,
                  showRetry: false,
                },
              },
            });
          } else {
            store.setState({
              ui: {
                connectionStatus: "offline",
                connectionText: "LOCAL ENGINE DISCONNECTED",
                error: {
                  title: "LOCAL ENGINE DISCONNECTED",
                  message:
                    "Unable to reach the Python physics server at /api/simulate. Verify server.py is running.",
                  showRetry: true,
                },
              },
            });
          }
        },
      },
      immediate
    );
  }

  function selectMaterial(materialId, { fromScanner = false, fromPresentation = false } = {}) {
    const state = store.getState();
    const mat = state.materials.find((item) => item.id === materialId);
    if (!mat) return false;

    if (!fromScanner) {
      interruptActiveScan();
    }
    if (!fromScanner && !fromPresentation) {
      interruptByUser("material");
    }

    const nextInputs = {
      selectionType: "preset",
      materialId: mat.id,
      bandGapEv: mat.band_gap_ev,
      wavelengthNm: state.inputs.wavelengthNm,
    };
    store.setState({
      mode: fromScanner || fromPresentation ? state.mode : "explore",
      inputs: nextInputs,
    });
    dispatchSimulation(buildSimulationPayload(nextInputs), { immediate: true });
    return true;
  }

  function setBandGap(bandGapEv, { immediate = false, fromPresentation = false } = {}) {
    const numeric = Number(bandGapEv);
    if (!Number.isFinite(numeric) || numeric <= 0) return false;

    interruptActiveScan();
    if (!fromPresentation) {
      interruptByUser("band_gap");
    }

    const state = store.getState();
    const nextInputs = {
      selectionType: "custom",
      materialId: null,
      bandGapEv: numeric,
      wavelengthNm: state.inputs.wavelengthNm,
    };
    store.setState({
      mode: fromPresentation ? state.mode : "explore",
      inputs: nextInputs,
      ui: { specimenInfoOpen: false },
    });
    dispatchSimulation(buildSimulationPayload(nextInputs), { immediate });
    return true;
  }

  function setWavelength(wavelengthNm, { immediate = false, fromScanner = false, fromPresentation = false } = {}) {
    const numeric = Number(wavelengthNm);
    if (!Number.isFinite(numeric) || numeric <= 0) return false;

    if (!fromScanner) {
      interruptActiveScan();
    }
    if (!fromScanner && !fromPresentation) {
      interruptByUser("wavelength");
    }

    const state = store.getState();
    const nextInputs = {
      ...state.inputs,
      wavelengthNm: numeric,
    };
    store.setState({
      mode: fromScanner || fromPresentation ? state.mode : "explore",
      inputs: nextInputs,
    });
    dispatchSimulation(buildSimulationPayload(nextInputs), { immediate });
    return true;
  }

  function applyScenario({
    selectionType = "preset",
    materialId = null,
    bandGapEv = null,
    wavelengthNm = 550,
    isCancelledFn = null,
  } = {}) {
    const wlNumeric = Number(wavelengthNm);
    if (!Number.isFinite(wlNumeric) || wlNumeric <= 0) {
      return Promise.resolve({ cancelled: true, error: new Error("Invalid scenario wavelength.") });
    }

    const state = store.getState();
    let nextInputs = null;

    if (selectionType === "preset" && materialId) {
      const mat = state.materials.find((item) => item.id === materialId);
      if (!mat) {
        return Promise.resolve({ cancelled: true, error: new Error(`Unknown preset material: ${materialId}`) });
      }
      nextInputs = {
        selectionType: "preset",
        materialId: mat.id,
        bandGapEv: mat.band_gap_ev,
        wavelengthNm: wlNumeric,
      };
    } else {
      const egNumeric = Number(bandGapEv);
      if (!Number.isFinite(egNumeric) || egNumeric <= 0) {
        return Promise.resolve({ cancelled: true, error: new Error("Invalid scenario band gap.") });
      }
      nextInputs = {
        selectionType: "custom",
        materialId: null,
        bandGapEv: egNumeric,
        wavelengthNm: wlNumeric,
      };
    }

    interruptActiveScan();
    cancelPendingScenario();

    store.setState({
      mode: "presentation",
      inputs: nextInputs,
    });

    const payload = buildSimulationPayload(nextInputs);

    return new Promise((resolve) => {
      pendingScenarioResolve = resolve;
      api.scheduleSimulation(
        payload,
        {
          onSuccess: (data) => {
            if (pendingScenarioResolve === resolve) {
              pendingScenarioResolve = null;
            }
            if (isCancelledFn && isCancelledFn()) {
              resolve({ cancelled: true });
              return;
            }
            store.setState({
              simulation: data,
              ui: {
                connectionStatus: "online",
                connectionText: "LOCAL ENGINE ONLINE",
                error: null,
              },
            });
            resolve({ cancelled: false, data });
          },
          onError: (err) => {
            if (pendingScenarioResolve === resolve) {
              pendingScenarioResolve = null;
            }
            if (isCancelledFn && isCancelledFn()) {
              resolve({ cancelled: true });
              return;
            }
            store.setState({
              ui: {
                connectionStatus: err?.isValidation ? "online" : "offline",
                connectionText: err?.isValidation
                  ? "LOCAL ENGINE ONLINE"
                  : "LOCAL ENGINE DISCONNECTED",
                error: {
                  title: err?.isValidation ? "VALIDATION ERROR" : "LOCAL ENGINE DISCONNECTED",
                  message: err?.message || "Simulation request failed.",
                  showRetry: !err?.isValidation,
                },
              },
            });
            resolve({ cancelled: false, error: err || new Error("Simulation request failed.") });
          },
        },
        true
      );
    });
  }

  function awaitScenarioStep(wavelengthNm, isCancelledFn) {
    const state = store.getState();
    return applyScenario({
      selectionType: state.inputs.selectionType,
      materialId: state.inputs.materialId,
      bandGapEv: state.inputs.bandGapEv,
      wavelengthNm,
      isCancelledFn,
    });
  }

  function awaitScanStep(wavelengthNm, isCancelledFn) {
    const numeric = Number(wavelengthNm);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return Promise.resolve({ cancelled: true });
    }

    cancelPendingScanStep();

    const state = store.getState();
    const nextInputs = {
      ...state.inputs,
      wavelengthNm: numeric,
    };
    store.setState({ inputs: nextInputs });

    const payload = buildSimulationPayload(nextInputs);

    return new Promise((resolve) => {
      pendingScanResolve = resolve;
      api.scheduleSimulation(
        payload,
        {
          onSuccess: (data) => {
            if (pendingScanResolve === resolve) {
              pendingScanResolve = null;
            }
            if (isCancelledFn && isCancelledFn()) {
              resolve({ cancelled: true });
              return;
            }
            store.setState({
              simulation: data,
              ui: {
                connectionStatus: "online",
                connectionText: "LOCAL ENGINE ONLINE",
                error: null,
              },
            });
            resolve({ cancelled: false, data });
          },
          onError: (err) => {
            if (pendingScanResolve === resolve) {
              pendingScanResolve = null;
            }
            store.setState({
              ui: {
                connectionStatus: err.isValidation ? "online" : "offline",
                connectionText: err.isValidation
                  ? "LOCAL ENGINE ONLINE"
                  : "LOCAL ENGINE DISCONNECTED",
                error: {
                  title: err.isValidation ? "VALIDATION ERROR" : "LOCAL ENGINE DISCONNECTED",
                  message: err.message || "Simulation request failed.",
                  showRetry: !err.isValidation,
                },
              },
            });
            resolve({ cancelled: true, error: err });
          },
        },
        true
      );
    });
  }

  async function initialize() {
    store.setState({
      ui: {
        connectionStatus: "loading",
        connectionText: "CONNECTING",
        error: null,
      },
    });
    try {
      await api.checkHealth();
      const materials = await api.fetchMaterials();
      store.setState({ materials });

      const currentId = store.getState().inputs.materialId;
      if (materials.some((m) => m.id === currentId)) {
        selectMaterial(currentId, { fromScanner: true });
      } else if (materials.length > 0) {
        selectMaterial(materials[0].id, { fromScanner: true });
      }
    } catch (err) {
      store.setState({
        ui: {
          connectionStatus: "offline",
          connectionText: "LOCAL ENGINE DISCONNECTED",
          error: {
            title: "LOCAL ENGINE DISCONNECTED",
            message: err?.message || "Could not connect to Python backend.",
            showRetry: true,
          },
        },
      });
    }
  }

  function openGuide({ topicId = "explain_current", showFormula, highlightTarget } = {}) {
    const prev = store.getState().learning || {};
    const nextTopic = typeof topicId === "string" && topicId ? topicId : prev.topicId || "explain_current";
    const nextFormula = typeof showFormula === "boolean" ? showFormula : Boolean(prev.showFormula);
    const nextHighlight = highlightTarget !== undefined ? highlightTarget : null;

    store.setState({
      learning: {
        open: true,
        topicId: nextTopic,
        showFormula: nextFormula,
        highlightTarget: nextHighlight,
      },
      ui: {
        drawerOpen: false,
        specimenInfoOpen: false,
      },
    });
  }

  function closeGuide() {
    const prev = store.getState().learning;
    if (!prev?.open && !prev?.highlightTarget) return;
    store.setState({
      learning: {
        open: false,
        highlightTarget: null,
      },
    });
  }

  function setGuideTopic(topicId, { highlightTarget } = {}) {
    if (typeof topicId !== "string" || !topicId) return;
    const prev = store.getState().learning || {};
    store.setState({
      learning: {
        open: true,
        topicId,
        highlightTarget: highlightTarget !== undefined ? highlightTarget : prev.highlightTarget ?? null,
      },
      ui: {
        drawerOpen: false,
        specimenInfoOpen: false,
      },
    });
  }

  function toggleGuideFormula(explicit) {
    const prev = store.getState().learning || {};
    const next = typeof explicit === "boolean" ? explicit : !prev.showFormula;
    store.setState({
      learning: {
        showFormula: next,
      },
    });
  }

  return {
    initialize,
    selectMaterial,
    setBandGap,
    setWavelength,
    awaitScanStep,
    cancelPendingScanStep,
    applyScenario,
    awaitScenarioStep,
    cancelPendingScenario,
    interruptByUser,
    setInterruptHandler,
    setManualInteractionHandler,
    openGuide,
    closeGuide,
    setGuideTopic,
    toggleGuideFormula,
  };
}
