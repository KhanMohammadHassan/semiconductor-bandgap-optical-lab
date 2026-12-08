/**
 * Sequential Automatic Wavelength Scanner (Milestone 4A)
 *
 * Sweeps 200 -> 2000 nm using 20 nm coarse steps and 5 nm fine steps inside
 * [cutoff - 40, cutoff + 40] nm (plus the exact Python cutoff wavelength when
 * within domain). Strictly awaits one Python API response before scheduling
 * the next step after an 85 ms (or 180 ms near cutoff) dwell interval.
 */

const MIN_SCAN_NM = 200;
const MAX_SCAN_NM = 2000;
const COARSE_STEP_NM = 20;
const FINE_STEP_NM = 5;
const CUTOFF_WINDOW_NM = 40;
const NORMAL_DWELL_MS = 85;
const CUTOFF_DWELL_MS = 180;
const DEFAULT_RESET_WAVELENGTH_NM = 550;

export function buildScanSequence(cutoffNm, minWl = MIN_SCAN_NM, maxWl = MAX_SCAN_NM) {
  const points = new Set();

  for (let w = minWl; w <= maxWl; w += COARSE_STEP_NM) {
    points.add(w);
  }
  points.add(maxWl);

  if (Number.isFinite(cutoffNm)) {
    const winStart = Math.max(minWl, Math.ceil((cutoffNm - CUTOFF_WINDOW_NM) / FINE_STEP_NM) * FINE_STEP_NM);
    const winEnd = Math.min(maxWl, Math.floor((cutoffNm + CUTOFF_WINDOW_NM) / FINE_STEP_NM) * FINE_STEP_NM);
    for (let w = winStart; w <= winEnd; w += FINE_STEP_NM) {
      points.add(w);
    }
    if (cutoffNm >= minWl && cutoffNm <= maxWl) {
      points.add(cutoffNm);
    }
  }

  return Array.from(points).sort((a, b) => a - b);
}

export function createScanner({ store, controller }) {
  let runToken = 0;
  let stepTimer = null;
  let sequence = [];
  let currentIndex = 0;
  let activeCutoffNm = null;

  function clearStepTimer() {
    if (stepTimer !== null) {
      window.clearTimeout(stepTimer);
      stepTimer = null;
    }
  }

  function waitDelay(ms, token) {
    return new Promise((resolve) => {
      clearStepTimer();
      stepTimer = window.setTimeout(() => {
        stepTimer = null;
        resolve(token === runToken);
      }, ms);
    });
  }

  function isWithinCutoffWindow(wl, cutoff) {
    return Number.isFinite(cutoff) && Math.abs(wl - cutoff) <= CUTOFF_WINDOW_NM;
  }

  async function executeLoop(token) {
    while (token === runToken && currentIndex < sequence.length) {
      const scanState = store.getState().scanner;
      if (!scanState.active || scanState.paused) {
        return;
      }

      const wl = sequence[currentIndex];
      const nearCutoff = isWithinCutoffWindow(wl, activeCutoffNm);

      store.setState({
        scanner: {
          nearCutoff,
          currentStepWavelength: wl,
          progress: sequence.length > 0 ? currentIndex / sequence.length : 0,
        },
      });

      const outcome = await controller.awaitScanStep(
        wl,
        () =>
          token !== runToken ||
          !store.getState().scanner.active ||
          store.getState().scanner.paused
      );

      if (outcome.cancelled || token !== runToken) {
        return;
      }

      // Refresh authoritative cutoff in case anything updated
      activeCutoffNm = outcome.data?.cutoff_wavelength_nm ?? activeCutoffNm;

      const completedCount = currentIndex + 1;
      const progress = sequence.length > 0 ? completedCount / sequence.length : 1;

      if (completedCount >= sequence.length) {
        store.setState({
          mode: "explore",
          scanner: {
            active: false,
            paused: false,
            completed: true,
            progress: 1,
            nearCutoff: false,
            currentStepWavelength: wl,
          },
        });
        return;
      }

      store.setState({
        scanner: {
          progress,
          nearCutoff: isWithinCutoffWindow(wl, activeCutoffNm),
          currentStepWavelength: wl,
        },
      });

      currentIndex += 1;
      const dwellMs = nearCutoff ? CUTOFF_DWELL_MS : NORMAL_DWELL_MS;
      const shouldContinue = await waitDelay(dwellMs, token);
      if (!shouldContinue) {
        return;
      }
    }
  }

  function runScan() {
    const state = store.getState();
    activeCutoffNm = state.simulation?.cutoff_wavelength_nm ?? null;
    sequence = buildScanSequence(activeCutoffNm);
    currentIndex = 0;

    runToken += 1;
    clearStepTimer();
    controller.cancelPendingScanStep();

    store.setState({
      mode: "scan",
      scanner: {
        active: true,
        paused: false,
        completed: false,
        progress: 0,
        nearCutoff: isWithinCutoffWindow(sequence[0], activeCutoffNm),
        currentStepWavelength: sequence[0],
      },
    });

    executeLoop(runToken);
  }

  function pauseScan() {
    const scanState = store.getState().scanner;
    if (!scanState.active || scanState.paused) return;

    runToken += 1;
    clearStepTimer();
    controller.cancelPendingScanStep();

    store.setState({
      scanner: {
        paused: true,
      },
    });
  }

  function resumeScan() {
    const scanState = store.getState().scanner;
    if (!scanState.active || !scanState.paused) return;

    if (currentIndex >= sequence.length) {
      runScan();
      return;
    }

    runToken += 1;
    clearStepTimer();

    store.setState({
      mode: "scan",
      scanner: {
        paused: false,
      },
    });

    executeLoop(runToken);
  }

  function togglePause() {
    const scanState = store.getState().scanner;
    if (!scanState.active) return;
    if (scanState.paused) {
      resumeScan();
    } else {
      pauseScan();
    }
  }

  function interrupt() {
    const scanState = store.getState().scanner;
    if (!scanState.active && !scanState.paused && !scanState.completed && !scanState.nearCutoff) {
      return;
    }
    runToken += 1;
    clearStepTimer();
    store.setState({
      mode: "explore",
      scanner: {
        active: false,
        paused: false,
        completed: false,
        progress: 0,
        nearCutoff: false,
        currentStepWavelength: null,
      },
    });
  }

  function resetScan() {
    runToken += 1;
    clearStepTimer();
    controller.cancelPendingScanStep();
    sequence = [];
    currentIndex = 0;

    store.setState({
      mode: "explore",
      scanner: {
        active: false,
        paused: false,
        completed: false,
        progress: 0,
        nearCutoff: false,
        currentStepWavelength: null,
      },
    });

    controller.setWavelength(DEFAULT_RESET_WAVELENGTH_NM, {
      immediate: true,
      fromScanner: true,
    });
  }

  controller.setInterruptHandler(interrupt);

  return {
    runScan,
    pauseScan,
    resumeScan,
    togglePause,
    resetScan,
    interrupt,
  };
}
