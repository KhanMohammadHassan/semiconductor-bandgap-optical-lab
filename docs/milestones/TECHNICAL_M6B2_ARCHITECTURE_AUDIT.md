# TECHNICAL M6B-2 ARCHITECTURE AUDIT
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Baseline Audited:** M6B-1 (`M6B1_WORKER_REPORT.md`)  
**Target Milestone:** M6B-2 — Guided Presentation Mode  
**Role:** Technical Reviewer (Architecture Audit — No Implementation Code Written)  
**Date:** 2026-12-08

---

## 1. Overall Verdict

### **`PASS WITH REVISIONS`**

The M6B-1 baseline and existing M4A/M5A/M6A infrastructure already contain strong primitives for M6B-2:
* [`static/api.js`](static/api.js) already implements `AbortController` cancellation and monotonically increasing `requestId` gating (`_latestIssuedId`, `_latestAppliedId`).
* [`static/scanner.js`](static/scanner.js) provides a proven `runToken` + cancellable-Promise pattern (`awaitScanStep`, `waitDelay`) for controlled wavelength sweeps.
* [`static/state.js`](static/state.js#L30-L36) already reserves a `presentation` slice in the store.
* [`static/lab-scene.js`](static/lab-scene.js) and [`static/app.js`](static/app.js) already expose `setCameraPreset`, `focusEquipment`, `setHighlightedEquipment`, and `setSpectrumViewMode`.

However, **four architectural revisions and two M6B-1 layout fixes are required** before Antigravity implementation begins:
1. **`controller.js` `selectMaterial` / `setWavelength` are fire-and-forget:** They return `boolean`, not a `Promise`, and `ApiClient.scheduleSimulation` silently drops aborted/superseded requests without invoking `onSuccess` or `onError`. M6B-2 cannot safely `await` a scenario unless a dedicated Promise-returning `applyScenario()` (or `awaitSimulation()`) is added with explicit cancellation/abort resolution.
2. **`state.js` `presentation` slice is incomplete:** Currently `{ active: false, paused: false, stepIndex: 0, totalSteps: 8, highlightTarget: null }`. It must be updated to `totalSteps: 9` and extended with `autoplay: false`, `runToken: 0`, `pending: false`, and `interruptedByUser: false` (or `manualOverride: true`).
3. **M6B-1 `#labGuideConsole` layout collisions:** At `1366×768` (3D mode, `SHOW FORMULA` expanded), `#labGuideConsole` occludes the `PUBLISHED DATA` tab in Light Spectrum; at `980×720`, it occludes `EXPAND LAB`. Adding presentation transport controls (`Previous`, `Next`, `Auto-Play`, `Restart`, `Exit`) to `#labGuideConsole` will worsen vertical height unless fixed first.
4. **Audio double-triggering:** Calling `selectMaterial` + `setCameraPreset` + step narration cue together will fire `playSpecimenSwap`, `playCameraMove`, and `playUiClick` simultaneously unless presentation-driven transitions suppress redundant UI/camera chimes or route through a single restrained step cue.

---

## 2. Review of Existing Controller / State / API Architecture

### `static/api.js` (Frozen)
* `ApiClient.scheduleSimulation(requestBody, callbacks, immediate)` (L49–L132) coalesces rapid calls at `30 ms` (`THROTTLE_INTERVAL_MS = 30`), aborts any in-flight `fetch("/api/simulate")` via `this._activeController.abort()`, and assigns a monotonic `requestId = this._nextRequestId++`.
* **Critical subtlety:** When a request is aborted (`err.name === "AbortError"`, L124) or superseded (`requestId < this._latestIssuedId`, L106), `_flushPending()` returns **without calling `onSuccess` or `onError`**.
* **Implication for M6B-2:** Any `Promise` wrapper around `api.scheduleSimulation` **cannot** rely solely on `onSuccess`/`onError` to settle — if a newer call supersedes it (e.g. rapid `Next` click or manual slider drag), the previous Promise would hang forever unless `onStart` / token comparison / explicit `cancelPendingScenario()` settles it as `{ cancelled: true }`.

### `static/controller.js`
* `selectMaterial(materialId, { fromScanner = false })` (L99), `setBandGap(bandGapEv)` (L122), and `setWavelength(wavelengthNm, { immediate, fromScanner })` (L144) all call `dispatchSimulation(...)` (L44) and return synchronously (`true`/`false`).
* When `!fromScanner`, they call `interruptActiveScan()`, set `mode: "explore"`, and dispatch immediately (`selectMaterial`) or throttled (`setWavelength`).
* **`awaitScanStep(wavelengthNm, isCancelledFn)` (L165–L228)** shows the exact pattern already used by `scanner.js`: it stores `pendingScanResolve`, calls `api.scheduleSimulation(..., true)`, resolves `{ cancelled: true }` if `cancelPendingScanStep()` is called or `isCancelledFn()` returns `true`, and otherwise updates `store.setState({ simulation: data })` and resolves `{ cancelled: false, data }`.
* **Gap:** `awaitScanStep` only changes `wavelengthNm` (not `materialId` or `selectionType`) and binds `pendingScanResolve` specifically to the scanner. M6B-2 needs an analogous `applySimulationState({ selectionType, materialId, bandGapEv, wavelengthNm }, isCancelledFn)` or `awaitScenarioSimulation(...)` in `controller.js` so presentation and scanner do not collide on `pendingScanResolve`.

### `static/state.js`
* `createInitialState()` (L8–L61) freezes top-level state and nested slices (`inputs`, `learning`, `presentation`, `scanner`, `audio`, `ui`).
* Current `presentation` slice (L30–L36):
  ```js
  presentation: {
    active: false,
    paused: false,
    stepIndex: 0,
    totalSteps: 8,
    highlightTarget: null,
  }
  ```
* `totalSteps` is stale (`8` instead of `9`), and there is no `autoplay`, `runToken`, `pending`, or `interruptedByUser` tracking.

---

## 3. Recommended Presentation State Machine

Extend `store.getState().presentation` in `static/state.js` to:

```js
presentation: {
  active: false,
  paused: false,
  autoplay: false,          // Always false by default (presenter-paced)
  stepIndex: 0,             // 0..8 for the 9 locked steps
  totalSteps: 9,
  runToken: 0,              // Monotonic token incremented on Start/Step/Pause/Restart/Exit/ManualInterrupt
  pending: false,           // True while awaiting /api/simulate or controlled cutoff sweep
  interruptedByUser: false, // True if manual interaction paused/broke auto-progression
  highlightTarget: null,    // Optional equipment/diagram target id for current step
}
```

### State Transitions
| Action | Resulting State | Side Effects |
| :--- | :--- | :--- |
| `startPresentation()` | `active: true, paused: false, autoplay: false, stepIndex: 0, runToken: +1, interruptedByUser: false` | Interrupts active `scanner`, closes conflicting overlays (`Details & Sources`, `Specimen Info`, Sheet/Painting modals), opens `#labGuideConsole`, runs `applyScenario(0, token)`. |
| `nextStep()` / `prevStep()` | `stepIndex: clamp(stepIndex ± 1, 0, 8), runToken: +1, interruptedByUser: false` | Cancels any in-flight `applyScenario` / cutoff sweep / auto-play timer; runs `applyScenario(nextIndex, token)`. |
| `restartPresentation()` | `active: true, paused: false, stepIndex: 0, runToken: +1, interruptedByUser: false` | Cancels active sweep/timer/pending request; runs `applyScenario(0, token)`. (Preserves or resets `autoplay` to `false` — recommend resetting `autoplay: false` on Restart for predictable presenter control.) |
| `pausePresentation()` | `paused: true, runToken: +1, pending: false` | Cancels in-flight auto-play timer and cutoff sweep; leaves current simulator state and `#labGuideConsole` visible. |
| `resumePresentation()` | `paused: false, runToken: +1, interruptedByUser: false` | Re-applies `applyScenario(stepIndex, token)` to restore the current step's authoritative material, wavelength, spectrum view, and camera preset cleanly before continuing (critical if the user explored manually while paused). |
| `toggleAutoplay(explicit)` | `autoplay: !autoplay` (or explicit boolean); if turned `true` while `paused: true`, unpauses and schedules next step after dwell | Never auto-starts on its own; clears auto-play timer immediately when toggled `false`. |
| `interruptByUser(reason)` | If `active && !paused`: sets `paused: true, autoplay: false, interruptedByUser: true, runToken: +1, pending: false` (if already paused, increments `runToken` & sets `interruptedByUser: true`) | Immediately cancels pending `applyScenario` Promise, cutoff sweep, and auto-play timer so user's manual change is **never** overwritten by an in-flight scenario `/api/simulate` response. |
| `exitPresentation()` | `active: false, paused: false, autoplay: false, stepIndex: 0, runToken: +1, pending: false, interruptedByUser: false, highlightTarget: null` | Cancels pending scenario/sweep/timers, clears 3D `setHighlightedEquipment(null)`, optionally keeps `#labGuideConsole` closed (or returns to Explore mode). |

**Rapid `Next`/`Previous` handling:** Every click increments `runToken` before calling `applyScenario()`. Any older pending `Promise` sees `token !== store.getState().presentation.runToken` (or `controller.cancelPendingScenario()`), resolves `{ cancelled: true }`, and **never** commits `simulation`, narration text, camera preset, or auto-play timers.

---

## 4. Recommended Cancellable Asynchronous Scenario Mechanism (`applyScenario()`)

Create a dedicated presentation coordinator module (e.g., `static/presentation.js`, mirroring `static/scanner.js`) plus a single `awaitScenarioStep(inputs, isCancelledFn)` helper on `controller.js`:

1. **Before dispatching:**
   * Increment `runToken` in `presentation` state and capture `const token = store.getState().presentation.runToken`.
   * Call `controller.cancelPendingScenario()` (resolves any prior pending scenario Promise with `{ cancelled: true }`).
   * Clear any active `autoplayTimer` and any active Step 5 cutoff-sweep `sweepTimer`.
   * Set `presentation: { pending: true }`.
2. **Apply inputs & wait for authoritative Python `/api/simulate`:**
   * Update `store.setState({ mode: "presentation", inputs: nextInputs })` (where `nextInputs` sets `selectionType: "preset"`, `materialId`, `bandGapEv`, `wavelengthNm`).
   * Call `const outcome = await controller.awaitScenarioStep(nextInputs, () => token !== store.getState().presentation.runToken || !store.getState().presentation.active)`.
   * Inside `controller.awaitScenarioStep`:
     * Uses `api.scheduleSimulation(payload, callbacks, true)` (`immediate = true`).
     * Tracks `pendingScenarioResolve` independently of `pendingScanResolve`.
     * Only writes `store.setState({ simulation: data })` if `!isCancelledFn()`. If `isCancelledFn()` is true on `onSuccess`, resolves `{ cancelled: true }` without mutating `store.simulation`.
3. **Commit view & narration ONLY after authoritative response:**
   * If `outcome.cancelled || token !== store.getState().presentation.runToken`, return immediately.
   * Switch spectrum view (`setSpectrumViewMode(step.spectrumView)`), camera (`labScene?.setCameraPreset(step.cameraPreset)` or `focusEquipment(step.focusEquipment)`), equipment highlight (`labScene?.setHighlightedEquipment(step.highlightTarget)`), and render `#labGuideConsole` narration from `outcome.data` (authoritative Python numbers).
   * Set `presentation: { pending: false }`.
4. **Step 5 controlled sweep (only when `token` stays valid):**
   * Step 5 first applies `CdS` at `470 nm` (or `480 nm`), awaits Python `/api/simulate`, then steps through a short, finite sequence across `~512.3 nm` (e.g., `[470, 495, 512.3, 535, 560] nm` with `~650 ms` dwell) using the exact same `awaitScenarioStep` + `waitDelay(ms, token)` guard.
   * Any `Next`, `Previous`, `Pause`, `Restart`, `Exit`, or manual user interaction increments `runToken` and cancels both the timer and `pendingScenarioResolve` immediately.
5. **Auto-Play scheduling (initially OFF):**
   * Only if `state.presentation.active && !state.presentation.paused && state.presentation.autoplay && stepIndex < 8` after `applyScenario` (and Step 5 sweep if applicable) finishes cleanly with `token === currentToken`, schedule `autoplayTimer` (e.g., `6500 ms` reading dwell).
   * **Never** use a rigid timer that overrides `pending: true` or fires when `paused` or `autoplay === false`.

---

## 5. Exact Nine-Step Implementation Mapping to Existing Functions

All 9 locked steps map directly to existing functions in `controller.js`, `app.js`, and `lab-scene.js` — **no new camera system or physics logic is required**:

| Step | Concept & Target State | Authoritative Inputs (`applyScenario`) | Spectrum View (`setSpectrumViewMode`) | Camera / Highlight (`lab-scene.js`) | Required Scientific Disclosures |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Welcome & Optical Lab Overview** | `cds`, `550 nm` (initial bench state) | `"bandgap"` | `setCameraPreset("bench")`, `highlightTarget: null` | Introduces `LS-01`, collimator, `SC-01`, `DT-01`, and wafer rack; idealized threshold overview. |
| **2** | **Understanding the Band Gap (`CdS`)** | `cds` (`Eg = 2.42 eV`), `550 nm` | `"bandgap"` | `setCameraPreset("specimen")`, `setHighlightedEquipment("sc01")` | Explains valence/conduction gap; `CdS` thin-film context (`cutoff_wavelength_nm` from backend). |
| **3** | **Enough Photon Energy: `420 nm`** | `cds`, `420 nm` (`Eph > 2.42 eV`) | `"bandgap"` | `setCameraPreset("optical")`, `setHighlightedEquipment("dt01")` | Uses backend `photon_energy_ev` (`~2.95 eV`); eligible for absorption (`Eph >= Eg`), never claims `100%` absorption. |
| **4** | **Not Enough Photon Energy: `620 nm`** | `cds`, `620 nm` (`Eph < 2.42 eV`) | `"bandgap"` | `setCameraPreset("optical")`, `setHighlightedEquipment("dt01")` | Uses backend `photon_energy_ev` (`~2.00 eV`); below threshold (`Eph < Eg`), passes through. |
| **5** | **Cutoff Wavelength (`~512.3 nm`) Controlled Sweep** | `cds` sweep `[470 -> 495 -> 512.3 -> 535 -> 560] nm` | `"bandgap"` | `setCameraPreset("specimen")`, `highlightTarget: null` | Explains `λc = 1239.84 / Eg` (`512.33 nm` from backend); demonstrates transition at threshold. |
| **6** | **Silicon: Smaller Band Gap & Indirect-Gap Caveat** | `si` (`Eg = 1.12 eV`), `850 nm` | `"bandgap"` | `setCameraPreset("specimen")`, `setHighlightedEquipment("sc01")` | Uses backend `cutoff_wavelength_nm` (`1107.00 nm`); **must display Indirect-Gap phonon caveat** for `Si`. |
| **7** | **Fused Silica: Glass Reference Insulator** | `sio2` (`Eg = 9.00 eV`), `550 nm` | `"bandgap"` | `setCameraPreset("bench")`, `setHighlightedEquipment("specimen_rack")` | **Must distinguish `SiO2` as insulating glass reference**, not a semiconductor. |
| **8** | **Published Optical Reference Data: `k(λ)`** | `si` (or `cds`), `550 nm` | `"published"` | `setCameraPreset("bench")`, `highlightTarget: null` | Explains real extinction coefficient `k(λ)` vs idealized threshold; preserves `CdS` thin-film & `GaN` exclusion disclosures. |
| **9** | **Atomic vs. Solid & Final Summary** | `si`, `587.6 nm` (or `550 nm`) | `"atomic"` | `setCameraPreset("bench")`, `highlightTarget: null` | Contrasts continuous solid-state bands vs discrete solar Fraunhofer/telluric lines; **identifies `He I D3 (587.562 nm)` as chromospheric emission**, not dark absorption. |

---

## 6. Manual Interaction and Cancellation Behaviour

When `store.getState().presentation.active` is `true`, any user-initiated action must:
1. **Call `presentation.interruptByUser(reason)` first** (before or inside the handler):
   * Triggers on:
     * Material preset button click or 3D wafer cartridge/rack click (`selectMaterial` when not `fromPresentation`).
     * Band-gap slider/input (`setBandGap`).
     * Wavelength slider/input or Light Spectrum `Incident (Drag)` bar scrub (`setWavelength` when not `fromPresentation`).
     * Camera preset button click (`BENCH`, `SPECIMEN`, `OPTICAL`, `FREE VIEW`, `WALK LAB`) or `EXPAND LAB`.
     * Spectrum view tab click (`Band-Gap Model`, `Published Data`, `Atomic vs. Solid`) if manually clicked during presentation.
2. **Immediate effects of `interruptByUser`:**
   * Increments `runToken`, cancels any pending `applyScenario` `/api/simulate` Promise, cancels Step 5 sweep timers, and cancels any `autoplayTimer`.
   * Sets `presentation: { paused: true, autoplay: false, interruptedByUser: true, pending: false }`.
   * Displays a subtle status pill in `#labGuideConsole` (e.g., `"PAUSED — MANUAL CONTROL"` with `RESUME STEP` button).
   * **Does NOT revert** the user's manual selection — the user's new wavelength/material/camera executes normally.
3. **What `Resume` does after manual exploration:**
   * Clicking `RESUME` sets `paused: false, interruptedByUser: false`, increments `runToken`, and **re-applies `applyScenario(currentStepIndex, token)`** so the simulator, spectrum view, and camera cleanly re-sync to the interrupted step before continuing.

---

## 7. M6B-1 Layout Corrections (Required Before M6B-2)

**Why zero page overflow is insufficient:** `overflow: hidden` on `.app-shell` at `>= 981px` (`static/style.css:59-60`) and `position: absolute` / `position: fixed` on `#labGuideConsole` mean `#labGuideConsole` can sit directly over interactive controls (`PUBLISHED DATA` tab, `EXPAND LAB` button) while `document.documentElement.scrollHeight === window.innerHeight` reports zero page overflow.

### Defect 1: `1366×768` 3D Mode — `#labGuideConsole` overlaps `PUBLISHED DATA` tab
* **Root Cause (`static/style.css:548-566`):** `.lab-guide-console` is `position: absolute; top: 48px; right: 12px; max-height: calc(100vh - 64px);` over the right analyzer column. When `SHOW FORMULA` and caveats expand, it grows downward into the **Light Spectrum** header/tabs (`PUBLISHED DATA`, `ATOMIC VS. SOLID`).
* **Recommended Strategy:**
  * Constrain `.workbench-shell.mode-3d .lab-guide-console` `max-height` to stay strictly above `.spectrum-panel` (or dock it inside the upper-right analyzer band region with `max-height: min(44vh, 340px)` on `<= 820px` viewports, with internal `overflow-y: auto` on `.lab-guide-body-scroll` so the header/transport bar stays pinned and scrollable content never spills over `.spectrum-panel` tabs).
  * Alternatively/additionally, align `#labGuideConsole` to `right: 12px; top: 48px;` with a compact presentation transport strip (`max-height` capped using `clamp(240px, 40vh, 360px)` at `720–820px` viewport heights) and verify `getBoundingClientRect()` intersection against `.spectrum-mode-btn` and `.band-panel` canvas labels in automated browser tests.

### Defect 2: `<= 980px` (`980×720`) — Fixed Lab Guide overlaps `EXPAND LAB`
* **Root Cause (`static/style.css:1647-1656`):** At `max-width: 980px`, `.lab-guide-console` switches to `position: fixed; top: 56px; left: 12px; right: 12px; z-index: 45;`, floating directly over the top edge of `#labSceneStage` where `EXPAND LAB` and the camera preset bar live.
* **Recommended Strategy:**
  * In `@media (max-width: 980px)`, render `.lab-guide-console` **in-flow** (e.g., `position: relative; top: auto; left: auto; right: auto; width: 100%; max-height: 290px; order: 0;` right below `.instrument-header` and above `.workbench-grid`, or `bottom: 8px` sheet docked at the bottom edge with `max-height: 36vh`). In-flow placement directly below `.instrument-header` guarantees **zero** occlusion of `EXPAND LAB`, camera presets, **Energy Bands**, and **Light Spectrum** at `980×720`.

### Required Visual Evidence Missing from M6B-1 Audit
* Bounding-box intersection assertions (`rectA` vs `rectB`) between `#labGuideConsole` and:
  1. `.spectrum-mode-btn` (`Band-Gap Model`, `Published Data`, `Atomic vs. Solid`),
  2. `#expandLabBtn` (`EXPAND LAB`) and `.camera-preset-group`,
  3. `#bandCanvas` / `#spectrumCanvas`, and
  4. `.controls-panel` (in both 3D and `?force2d=1`).
* Additional screenshot at `1366×768` 3D with `SHOW FORMULA` + `Si` indirect caveat + Presentation controls all visible simultaneously, showing `PUBLISHED DATA` tab completely unobstructed.

---

## 8. File-by-File Change Recommendations

| File | Action | Scope & Responsibilities |
| :--- | :--- | :--- |
| [`static/state.js`](static/state.js) | Modify | Update `presentation` initial state (`totalSteps: 9`, `autoplay: false`, `runToken: 0`, `pending: false`, `interruptedByUser: false`). |
| [`static/controller.js`](static/controller.js) | Modify | Add `awaitScenarioStep(inputs, isCancelledFn)` and `cancelPendingScenario()` (independent of `pendingScanResolve`). Keep `selectMaterial`/`setBandGap`/`setWavelength` calling `interruptActiveScan()` and invoking optional presentation interruption callback when `!fromPresentation`. |
| [`static/presentation.js`](static/presentation.js) | **Create** | Define the 9-step `PRESENTATION_STEPS` table and `createPresentationCoordinator({ store, controller, setSpectrumViewMode, labScene, audio, onStepApplied })` implementing `start`, `next`, `previous`, `pause`, `resume`, `restart`, `exit`, `setAutoplay`, `interruptByUser`, and Step 5 cancellable sweep. |
| [`static/explanations.js`](static/explanations.js) | Modify | Add a `buildPresentationStepContent(step, sim, context)` helper (or extend `buildExplanation`) reusing Layer 1/2/3 formatting, `SHOW FORMULA`, and scientific caveats without duplicating physics. |
| [`static/assistant.js`](static/assistant.js) | Modify | Render a compact presentation transport bar (`Start`/`Previous`/`Next`/`Pause`/`Resume`/`Restart`/`Exit` + `AUTO-PLAY: OFF/ON` toggle + `Step X / 9` indicator + manual-pause notice) inside the existing `#labGuideConsole` when `state.presentation.active` is true, while preserving normal topic/inspection mode when inactive. |
| [`static/audio.js`](static/audio.js) | Modify | Add one restrained `playPresentationStep(stepIndex)` chime (respecting `isEnabled()`) and allow `app.js` / `presentation.js` to suppress redundant `playSpecimenSwap` / `playCameraMove` overlap during automated step transitions. |
| [`static/index.html`](static/index.html) | Modify | Add a `Guided Tour` / `Presentation` launch button in the header (or inside `#labGuideConsole` header) and transport container inside `#labGuideConsole` (no second assistant/popup). |
| [`static/style.css`](static/style.css) & [`static/lab-scene.css`](static/lab-scene.css) | Modify | Fix the `1366×768` and `980×720` `#labGuideConsole` occlusion defects; style the compact presentation transport bar inside `#labGuideConsole`. |
| [`static/app.js`](static/app.js) | Modify | Wire `createPresentationCoordinator`, route manual user interactions (`selectMaterial`, `setBandGap`, `setWavelength`, spectrum drag, camera preset clicks, wafer clicks) to `presentation.interruptByUser()`, wire `Escape` to exit/close cleanly, and keep single-cue audio discipline. |
| `test_m6b_logic.mjs` & [`test_server.py`](test_server.py) | Modify | Add Node unit tests for all 12 presentation behaviors and add `/presentation.js` to `test_server.py` static asset checks. |

**Frozen Files (Strictly Untouched):** `materials_db.py`, `physics_engine.py`, `server.py`, `static/api.js`, `static/data/reference_spectra.json`, `static/scanner.js`.

---

## 9. Testing and Screenshot Verification Matrix

### Automated Logic Tests (`test_m6b_logic.mjs` + `test_server.py`)
Must explicitly cover all 12 required behaviors:
1. `Start`, `Next`, `Previous`, and `Restart` step progression (`0..8`) and boundary clamping.
2. `Pause` and `Resume` (verifying `Resume` re-syncs the interrupted step via `applyScenario`).
3. `Auto-Play` disabled (`false`) by default on `Start` and `Restart`.
4. `Auto-Play` immediately pauses (`paused: true, autoplay: false, interruptedByUser: true`) on manual wavelength, band-gap, material, wafer, spectrum-drag, or camera change.
5. Rapid repeated `Next` / `Previous` clicks increment `runToken` and cancel superseded `awaitScenarioStep` Promises.
6. Cancellation of an in-progress Step 5 cutoff sweep (`[470..560] nm`) on `Next`, `Previous`, `Pause`, `Restart`, `Exit`, or manual drag.
7. `Exit` during an in-flight `/api/simulate` request prevents late response from mutating `simulation`, `presentation`, or `#labGuideConsole`.
8. Zero stale narration after step change (narration text always matches the resolved step's `sim` payload).
9. Exact material (`cds`, `si`, `sio2`) and wavelength (`550`, `420`, `620`, sweep `~512.3`, `850`, `587.6`) verified across all 9 steps.
10. Audio mute (`audio.enabled === false`) produces zero cues during presentation transitions.
11. Camera presets, 3D equipment inspection, and wafer swaps remain functional during and after presentation.
12. `?force2d=1` compatibility (`applyScenario` completes cleanly without `labScene`).

### Browser & Screenshot Matrix
Verify in live headless Chromium (offline, `0` console errors, `0` page errors, `0` external requests) with programmatic bounding-box overlap checks (`#labGuideConsole` vs `.spectrum-mode-btn`, `#expandLabBtn`, `.controls-panel`, `#bandCanvas`, `#spectrumCanvas`):
* **Desktop 3D:** `1280×720`, `1366×768` (with `SHOW FORMULA` + `Si` indirect caveat + presentation controls expanded), `1920×1080`, `1024×768`.
* **Narrow / Stacked:** `980×720` (confirming `EXPAND LAB` and camera presets are unobstructed).
* **2D Fallback (`?force2d=1`):** `1280×720`, `1366×768`, `980×720`.
* **Capture screenshots** of Steps 1, 3, 5 (mid-sweep/cutoff), 6 (`Si` indirect caveat), 7 (`SiO2` glass reference), 8 (`Published Data`), 9 (`Atomic vs. Solid` + `He I D3`), manual-pause state, and `?force2d=1`.

---

## 10. Risks, Unresolved Questions & Implementation Boundaries

* **Risk — Step 5 Cutoff Sweep vs. User Drag:** If the user grabs the spectrum `Incident (Drag)` bar during Step 5's sweep, `pointerdown` must call `presentation.interruptByUser()` *before* `controller.setWavelength()` so the sweep timer does not fire one more step after `pointerdown`.
* **Risk — Audio Overlap on Step Transition:** In `app.js`, `store.subscribe` or UI handlers must not trigger `playSpecimenSwap` + `playCameraMove` + `playPresentationStep` on the same tick. Recommend gating automated presentation transitions with a single `audio.playPresentationStep(stepIndex)` cue.
* **Unresolved Question for Strategy LLM:** On `Exit` from Presentation Mode, should `#labGuideConsole` close completely (returning cleanly to Explore mode) or remain open in Explore mode on the current topic? *(Recommendation: close `#labGuideConsole` and clear `highlightTarget` on `Exit`, while leaving the simulator on the current material/wavelength so the user can keep exploring.)*
* **Hard Boundaries:** No changes to frozen backend/API/scanner/dataset files; no Matplotlib; no measured absorption `%` claims; offline-only execution preserved.
