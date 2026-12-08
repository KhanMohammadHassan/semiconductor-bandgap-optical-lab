# MILESTONE 6B-2 COMPLETION REPORT
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Milestone:** M6B-2 — Guided Presentation Engine (Nine-Step Interactive Physics Demonstration)  
**Status:** **`M6B2 COMPLETE`**

---

## 1. Initial Source Inspection & Exact API Behaviour

Before implementing M6B-2, all relevant modules (`api.js`, `state.js`, `controller.js`, `scanner.js`, `assistant.js`, `explanations.js`, `audio.js`, `lab-scene.js`, `renderers.js`, `app.js`, `walk-controls.js`, `index.html`, `style.css`, `lab-scene.css`) were inspected directly:

1. **`api.scheduleSimulation(requestBody, callbacks, immediate = false)` ([`static/api.js`](static/api.js#L49-L132)):**
   * Coalesces rapid calls at `30 ms` (`THROTTLE_INTERVAL_MS`), aborts prior in-flight `fetch("/api/simulate")` calls via `AbortController`, and assigns monotonic `requestId`.
   * **Silent-Abort Behaviour:** When a request is aborted (`err.name === "AbortError"`) or superseded (`requestId < _latestIssuedId`), `_flushPending()` returns silently **without calling `onSuccess` or `onError`**.
2. **`awaitScanStep()` & `cancelPendingScanStep()` ([`static/controller.js`](static/controller.js#L16-L228)):**
   * `awaitScanStep` wraps `api.scheduleSimulation(..., true)` in a `Promise` tracked by `pendingScanResolve`; `cancelPendingScanStep()` resolves `pendingScanResolve({ cancelled: true })` and nulls it.
3. **Manual Setters ([`static/controller.js`](static/controller.js#L99-L163)):**
   * `selectMaterial`, `setBandGap`, and `setWavelength` are synchronous (`return boolean`) and call `interruptActiveScan()`.
4. **`spectrumViewMode` & Equipment / Camera Controls:**
   * `spectrumViewMode` lives in [`static/app.js`](static/app.js#L389) (`setSpectrumViewMode`).
   * `labScene.setCameraPreset(presetKey, { immediate })`, `focusEquipment(id)`, and `setHighlightedEquipment(id)` live in [`static/lab-scene.js`](static/lab-scene.js).
5. **Lab Guide Mounting & `Escape` Priority:**
   * `#labGuideConsole` was previously mounted directly inside `.workbench-shell` (`top: 48px; right: 12px` in `mode-3d`), causing the M6B-1 `PUBLISHED DATA` and `EXPAND LAB` overlaps.
   * `Escape` unwinds modals, `EXPAND LAB`, Sheet/Painting inspect views, Lab Guide, and drawers in [`static/app.js`](static/app.js).

---

## 2. Promise-Settlement & Cancellable Scenario Architecture

* **Extended [`static/state.js`](static/state.js#L30-L42) `presentation` slice:**
  * Canonical fields only: `active`, `stepIndex`, `totalSteps: 9`, `status` (`idle` | `transitioning` | `ready` | `sweeping` | `paused_manual` | `paused`), `autoPlay: false`, `autoPlayPaused: false`, `manualInterrupted: false`, `runToken: 0`, `pendingLabel: null`, `highlightTarget: null`, `errorMessage: null`.
* **Extended [`static/controller.js`](static/controller.js):**
  * Added `applyScenario({ selectionType, materialId, bandGapEv, wavelengthNm, isCancelledFn })`, `awaitScenarioStep(wavelengthNm, isCancelledFn)`, `cancelPendingScenario()`, `interruptByUser(reason)`, and `setManualInteractionHandler(fn)`.
  * **Silent-Abort Guard:** Tracks `pendingScenarioResolve` independently of `pendingScanResolve`. Calling `cancelPendingScenario()` immediately resolves any pending scenario `Promise` with `{ cancelled: true }` even if `ApiClient` silently drops the aborted `fetch`.
  * **Single Atomic Scenario Update:** Resolves preset `band_gap_ev` from loaded `materials`, commits `mode: "presentation"` and `inputs` in one `store.setState` call, issues one `/api/simulate` request, checks `isCancelledFn()` before committing `simulation`, and never computes physics in JS.

---

## 3. Nine-Step Guided Presentation & Step 5 Sweep

Implemented in [`static/presentation.js`](static/presentation.js) (`PRESENTATION_STEPS`, `CUTOFF_SWEEP_WAVELENGTHS`, `createPresentationCoordinator`) and [`static/explanations.js`](static/explanations.js) (`buildPresentationExplanation`):

1. **Step 1 — Welcome & Optical Lab Overview:** `CdS`, `550 nm`, `BAND-GAP MODEL`, `BENCH VIEW`. Introduces energetic eligibility vs. measured absorption percentage.
2. **Step 2 — Understanding the Band Gap:** `CdS`, `550 nm`, `BAND-GAP MODEL`, `SPECIMEN VIEW`, highlights `sc01`.
3. **Step 3 — Enough Photon Energy (`420 nm`):** `CdS`, `420 nm`, `BAND-GAP MODEL`, `OPTICAL PATH VIEW`, highlights `dt01` (live `Eph`, never claims 100% absorption).
4. **Step 4 — Not Enough Photon Energy (`620 nm`):** `CdS`, `620 nm`, `BAND-GAP MODEL`, `OPTICAL PATH VIEW`, highlights `dt01` (below threshold, passes through).
5. **Step 5 — The Cutoff Wavelength:** `CdS`, `460 nm` initial, sequential sweep `[460, 480, 495, 505, 510, 512, 513, 515, 520, 535, 560] nm` awaiting each Python response (`560 ms` near `505–520 nm`, `280 ms` outside). `clearTimers()` tracks `sweepResolve` so cancelling (`Exit`, `Next`, `Previous`, `Pause`, manual interaction) resolves `waitDelay` immediately. Reduced motion (`prefers-reduced-motion: reduce`) skips intermediate frames and jumps to `512 nm`.
6. **Step 6 — Silicon — Smaller Band Gap:** `Si`, `550 nm`, `BAND-GAP MODEL`, `BENCH VIEW`, highlights `sc01`; displays mandatory indirect-gap phonon caveat.
7. **Step 7 — Fused Silica — Glass Reference:** `SiO2`, `550 nm`, `BAND-GAP MODEL`, `BENCH VIEW`, highlights `specimen_rack`; explicitly identifies `REFERENCE INSULATOR — NOT A SEMICONDUCTOR` and deep-UV cutoff outside `200–2000 nm`.
8. **Step 8 — Published Optical Data: `k(λ)`:** `GaAs`, `550 nm`, `PUBLISHED DATA`, `BENCH VIEW`; looks up live `k(λ)` from `reference_spectra.json` and preserves the `MBE-grown GaAs reference, x=0` disclosure.
9. **Step 9 — Atomic Lines vs. Solid Bands:** `CdS`, `588 nm`, `ATOMIC vs SOLID`, `BENCH VIEW`; distinguishes discrete atomic lines from continuous solid bands, identifies `He I D3` near `587.6 nm` as solar chromospheric emission, and summarizes eligibility-only scope.

---

## 4. Manual Interruption, Resume, Audio & Mode Arbitration

* **Manual Interruption & Resume:** Any manual wafer/material click, band-gap change, wavelength change/drag, `RUN SCAN`, camera preset change, `EXPAND LAB`, equipment inspect, or spectrum tab click while `presentation.active` is true calls `presentation.interruptByUser()`, increments `runToken`, cancels pending scenario/sweep/auto-play timers, sets `status: "paused_manual"` and `manualInterrupted: true`, and displays `"Paused for manual exploration — click Resume to return to Step N."` Clicking `RESUME` increments `runToken` and re-applies the canonical scenario (restarting Step 5's sweep cleanly if interrupted mid-sweep).
* **Audio Coalescing ([`static/audio.js`](static/audio.js)):** Added `playGuideStep(stepIndex)` respecting `isEnabled()`. Automated presentation transitions pass `{ fromPresentation: true }` to `setCameraPreset` / `setSpectrumViewMode` and suppress `playCameraMove` / `playEligibilityTransition` stacking.
* **Header & Conflict Arbitration ([`static/index.html`](static/index.html), [`static/app.js`](static/app.js)):** Added compact `PRESENT` button beside `Lab Guide` in a single-line `33 px` header (`<= 44 px`). `Start` exits `EXPAND LAB`, `SHEET VIEW`, `PAINTING VIEW`, `STUDENT POV`, and closes `Details & Sources` / `Specimen Info`. `Escape` follows the 6-tier unwind priority, and `← PORTAL` cancels all timers, sweeps, promises, and highlights.

---

## 5. M6B-1 Layout Corrections & Programmatic Occlusion Checks

* **Option A 3D Bottom-Left Dock ([`static/index.html`](static/index.html), [`static/style.css`](static/style.css), [`static/lab-scene.css`](static/lab-scene.css)):** Wrapped `#benchViewportBezel` + `#labGuideConsole` inside `.bench-viewport-slot`. In `mode-3d` (`>= 981 px`), `#labGuideConsole` is docked bottom-left (`left: 10px; bottom: 10px; width: min(460px, calc(100% - 20px)); max-height: min(215px, calc(100% - 54px))`, `232px` in presentation mode) with fixed header/transport bar and scrollable `.lab-guide-content`.
* **Narrow `980×720` Flow:** At `<= 980px`, `#labGuideConsole` uses `position: static; width: 100%; max-height: none;` directly below `#benchViewportBezel`, keeping `EXPAND LAB` and all controls unobstructed.
* **2D Fallback (`?force2d=1`):** `.bench-viewport-slot` uses `display: contents` and `.workbench-shell.mode-2d .lab-guide-console` stays safely positioned at `top: 74px; right: 12px; max-height: min(360px, calc(100vh - 295px))` with zero overlap against `.controls-panel` and `.spectrum-mode-group`.

---

## 6. Automated & Live Browser Verification

### Automated Suites (Post-Final Edit)
* **`node --check static/*.js`:** Exit `0` across all JS modules.
* **`node --test test_m6b_logic.mjs`:** **`13/13` passed** (`0` failed, `0` skipped, `245.95 ms`), including the mandatory silent-abort Promise-settlement regression test (`M6B-2 12–14`), rapid `Next`/`Previous` `runToken` cancellation, Step 5 sweep cancellation (`M6B-2 15`), manual interruption & canonical `Resume`, audio mute, and scientific guardrail checks (`M6B-2 17–20`).
* **`python3 -m unittest -v`:** **`37/37` passed** in `0.622s` (`OK`), including `/presentation.js` local no-CDN serving in [`test_server.py`](test_server.py).

### Live Chromium & `getBoundingClientRect()` Verification (`http://127.0.0.1:8023`)
* **Console / Page / Network Hygiene:** `0` console errors, `0` page errors, `0` failed requests (`50/50` HTTP `200` in 3D, `50/50` in `?force2d=1`), `0` external requests.
* **Bounding-Box Overlap Checks (`#labGuideConsole` vs `.spectrum-mode-group`, `PUBLISHED DATA` tab, `#expandLabBtn`, `.controls-panel`, `.band-panel`):**
  * **3D `1280×720`:** `#labGuideConsole (18, 237.89, 460x232)` — **0 overlaps**.
  * **3D `1366×768` (expanded `SHOW FORMULA`):** `#labGuideConsole (18, 285.89, 460x232)` — **0 overlaps**, `PUBLISHED DATA` tab unobstructed.
  * **3D `1920×1080`:** `#labGuideConsole (60, 598.77, 460x232)` — **0 overlaps**.
  * **3D `1024×768`:** `#labGuideConsole (18, 215.34, 460x232)` — **0 overlaps**.
  * **3D `980×720`:** `#labGuideConsole (10, 468.34, 960x278.56)` below `#benchViewportBezel (10, 102.34, 960x360)` — **0 overlaps** (`EXPAND LAB` unobstructed).
  * **`?force2d=1` (`1280×720` & `1366×768`):** `#labGuideConsole` — **0 overlaps** against `.controls-panel`, `.spectrum-mode-group`, and `PUBLISHED DATA` tab.

### Archived Screenshots (`screenshots/`)
* [`m6b2_01_step1_welcome.png`](../../local_private/screenshots_archive/m6b2_01_step1_welcome.png) — Step 1 (`CdS`, `550 nm`, `AUTO: OFF`)
* [`m6b2_02_step2_band_gap.png`](../../local_private/screenshots_archive/m6b2_02_step2_band_gap.png) — Step 2 (`SPECIMEN VIEW`, `SC-01` highlight)
* [`m6b2_03_step3_cds_420nm.png`](../../local_private/screenshots_archive/m6b2_03_step3_cds_420nm.png) — Step 3 (`CdS`, `420 nm`, allowed)
* [`m6b2_04_step4_cds_620nm.png`](../../local_private/screenshots_archive/m6b2_04_step4_cds_620nm.png) — Step 4 (`CdS`, `620 nm`, passes through)
* [`m6b2_05_step5_cutoff_sweep.png`](../../local_private/screenshots_archive/m6b2_05_step5_cutoff_sweep.png) — Step 5 (`CdS` cutoff sweep)
* [`m6b2_06_step6_silicon_indirect.png`](../../local_private/screenshots_archive/m6b2_06_step6_silicon_indirect.png) — Step 6 (`Si`, indirect-gap caveat)
* [`m6b2_07_step7_sio2_insulator.png`](../../local_private/screenshots_archive/m6b2_07_step7_sio2_insulator.png) — Step 7 (`SiO2` glass reference)
* [`m6b2_08_step8_gaas_published.png`](../../local_private/screenshots_archive/m6b2_08_step8_gaas_published.png) — Step 8 (`GaAs`, `PUBLISHED DATA`)
* [`m6b2_09_step9_atomic_he_d3.png`](../../local_private/screenshots_archive/m6b2_09_step9_atomic_he_d3.png) — Step 9 (`ATOMIC vs SOLID`, `He I D3`)
* [`m6b2_10_auto_off.png`](../../local_private/screenshots_archive/m6b2_10_auto_off.png) — `AUTO: OFF`
* [`m6b2_11_auto_on.png`](../../local_private/screenshots_archive/m6b2_11_auto_on.png) — `AUTO: ON` with active progress strip
* [`m6b2_12_manual_pause.png`](../../local_private/screenshots_archive/m6b2_12_manual_pause.png) — Manual exploration pause & `RESUME` prompt
* [`m6b2_13_force2d_step6.png`](../../local_private/screenshots_archive/m6b2_13_force2d_step6.png) — `?force2d=1` Step 6
* [`m6b2_14_formula_tabs_clear.png`](../../local_private/screenshots_archive/m6b2_14_formula_tabs_clear.png) — Expanded `HIDE FORMULA` at `1366×768` with `PUBLISHED DATA` clear
* [`m6b2_15_narrow_980x720.png`](../../local_private/screenshots_archive/m6b2_15_narrow_980x720.png) — `980×720` stacked layout with `EXPAND LAB` unobstructed

---

## 7. Modified & Protected Files

* **Created:** `static/presentation.js`, `M6B2_WORKER_REPORT.md`, `screenshots/m6b2_01..15_*.png`
* **Modified:** `static/state.js`, `static/controller.js`, `static/explanations.js`, `static/assistant.js`, `static/audio.js`, `static/lab-scene.js`, `static/app.js`, `static/index.html`, `static/style.css`, `static/lab-scene.css`, `test_m6b_logic.mjs`, `test_server.py`
* **Protected (Untouched):** `materials_db.py`, `physics_engine.py`, `server.py`, `static/api.js`, `static/data/reference_spectra.json`, `static/scanner.js`

---

## 8. Remaining Limitations

* In `?force2d=1` (`1280×720` and `1366×768`), `.workbench-shell.mode-2d .lab-guide-console` continues to dock over the upper-right area of `.band-panel` while keeping `.controls-panel`, `.spectrum-mode-group`, and all `Light Spectrum` tabs unobstructed.
