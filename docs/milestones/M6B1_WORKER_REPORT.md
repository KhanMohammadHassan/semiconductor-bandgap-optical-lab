# MILESTONE 6B-1 COMPLETION REPORT
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Milestone:** M6B-1 — Unified Lab Guide, Beginner Explanations & Interactive Inspection  
**Status:** **`M6B-1 COMPLETE`**

---

## 1. Mission & Protected Scope

M6B-1 replaces the standalone `WHY?` helper popup with a unified **Benchside Lab Guide** (`#labGuideConsole`), a deterministic local explanation engine (`static/explanations.js`), 3D equipment click-to-inspect framing with an amber highlight reticle, and 2D diagram region click-to-inspect in both **Energy Bands** and **Light Spectrum**, while preserving existing simulation controls, audio mute controls, portals, sheet/painting inspection views, and offline execution.

* **Explicitly Deferred (Not Implemented):** Guided Presentation Mode (`M6B-2`), automatic narration sequences, external AI APIs/chatbots, TTS, Matplotlib graphs, and new physics equations remain untouched/unimplemented per scope.
* **Protected Files Verified Unmodified:**
  * [`materials_db.py`](materials_db.py) (`10,469` bytes)
  * [`physics_engine.py`](physics_engine.py) (`14,783` bytes)
  * [`server.py`](server.py) (`17,688` bytes)
  * [`static/api.js`](static/api.js) (`4,030` bytes)
  * [`static/data/reference_spectra.json`](static/data/reference_spectra.json) (`221,734` bytes)
  * [`static/scanner.js`](static/scanner.js) (`6,443` bytes)

---

## 2. Modified & Created Files

### Created
* [`static/explanations.js`](static/explanations.js) — `GUIDE_TOPICS` ([L13](static/explanations.js#L13)) and deterministic `buildExplanation(topicOrTargetId, sim, context)` ([L154](static/explanations.js#L154)). Consumes only backend `sim` fields plus `spectrumViewMode` and `referenceData`, never computing physics or fabricating absorption percentages. Covers 8 guide topics (`band_gap`, `photon_energy`, `cutoff_wavelength`, `valence_band`, `conduction_band`, `glass_vs_silicon`, `atomic_vs_solid`, `explain_current`), 5 3D equipment targets (`ls01`, `collimator`, `sc01`, `dt01`, `specimen_rack`), 5 Energy Bands targets (`conduction_band`, `valence_band`, `band_gap`, `incident_photon`, `electron_transition`), and 4 Light Spectrum targets (`cutoff_marker`, `model_regions`, `published_plot`, `atomic_vs_solid`), with collapsible Layer 2 equation/variable substitutions and conditional Layer 3 caveats (`GaP`/`Si`/`Ge` indirect phonon caveat, `SiO2` glass insulator caveat, `CdS` thin-film caveat, `GaN` MDF exclusion caveat, and `Atomic vs. Solid` reference notes).
* [`static/assistant.js`](static/assistant.js) — `createLabAssistant` ([L24](static/assistant.js#L24)) managing the single `#labGuideConsole` dark-metal benchside intercom DOM, compact animated 4-line ASCII optical-technician portrait (disabled under `prefers-reduced-motion: reduce`), `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End` keyboard topic navigation, `aria-live="polite"`, Layer 2 `SHOW FORMULA` / `HIDE FORMULA` toggle, Layer 3 caveats, and muted-safe audio hooks (`onPlayCue`). Uses a relative `./explanations.js` import so browser ESM and Node tests resolve identically offline.
* [`test_m6b_logic.mjs`](test_m6b_logic.mjs) — 7 Node test cases covering deterministic explanations, caveat accuracy (`GaP`/`Si`/`Ge`, `SiO2`, `CdS`, `GaN`), controller actions, overlay arbitration, canvas hit-testing, and keyboard/DOM interactions.

### Modified
* [`static/state.js`](static/state.js#L82) — Replaced reserved `learning` fields in `createStore()` with `{ open: false, topicId: "explain_current", showFormula: false, highlightTarget: null }`.
* [`static/controller.js`](static/controller.js#L264-L332) — Added `openGuide`, `closeGuide`, `setGuideTopic`, and `toggleGuideFormula` actions keeping simulation dispatch consistent and clearing conflicting `ui.drawerOpen` / `ui.specimenInfoOpen` overlays.
* [`static/lab-scene.js`](static/lab-scene.js#L50) — Added `EQUIPMENT_FOCUS_POSES`, `focusEquipment` ([L2895](static/lab-scene.js#L2895)), reversible warm-amber `EdgesGeometry` + fill + `PointLight` reticle via `setHighlightedEquipment` ([L2630](static/lab-scene.js#L2630)), `onInspectEquipment`, and interactive registrations for `ls01`, `collimator` (group + post), `sc01` (chamber plinth/top/rear glass/lock knob/chamber plate), `dt01`, and `specimen_rack` (`rackGroup`), while keeping `cartridges`/`dockBay`/`rackLabelPlate` wafer swaps (`hit.type === "wafer"`) immediate and preserving the `> 5px` pointer-drag guard in `FREE VIEW`.
* [`static/renderers.js`](static/renderers.js#L110) — Added `hitRegions`, `hitTest(cssX, cssY)` ([L110](static/renderers.js#L110), [L482](static/renderers.js#L482)), and restrained amber dashed hover highlight to `BandDiagramRenderer` (`conduction_band`, `valence_band`, `band_gap`, `incident_photon`, `electron_transition`) and `SpectrumRenderer` (`cutoff_marker`, `model_regions`, `published_plot`, `atomic_vs_solid`), strictly excluding `this.barRect` wavelength scrubbing strip from inspect hit tests.
* [`static/index.html`](static/index.html), [`static/style.css`](static/style.css), [`static/lab-scene.css`](static/lab-scene.css) — Removed the old `#whyHelperCard` DOM and CSS rules, added `#labGuideToggleBtn` (`Lab Guide`) in the workbench header, and added unified `#labGuideConsole` overlay positioning (`top: 48px; right: 12px` in `mode-3d`; `top: 74px; right: 12px` in `mode-2d`; `position: fixed; top: 56px; left: 12px; right: 12px` at `<= 980px`).
* [`static/app.js`](static/app.js) — Removed legacy `renderWhyHelper`/`setWhyHelperOpen`, wired `#whyHelperBtn` and `#labGuideToggleBtn` to `#labGuideConsole`, added `bindBandDiagramInteraction` ([L1010](static/app.js#L1010)) with `> 5px` drag guard and `bindSpectrumPointerInteraction` ([L879](static/app.js#L879)) excluding `isPointInIncidentBar` scrubbing, wired `onInspectEquipment` ([L660-L670](static/app.js#L660-L670)), refreshed the guide live on wafer swap or spectrum tab switch, enforced overlay mutual exclusion (`Details & Sources`, `Specimen Info`, `Sheet View`, `Painting View`, `Sheet Modal`), cleared highlights on close ([L435](static/app.js#L435), [L724](static/app.js#L724)), and wired `Escape` closing priority ([L1281](static/app.js#L1281)).
* [`test_server.py`](test_server.py) — Added `/explanations.js` and `/assistant.js` to `test_static_frontend_assets_served_locally_without_cdn`.

---

## 3. Architecture & Interaction Behavior

1. **Unified Single-Overlay Arbitration:** Both the header `Lab Guide` toggle (`#labGuideToggleBtn`) and the eligibility banner `WHY?` trigger (`#whyHelperBtn`) open the single `#labGuideConsole` panel rather than two competing popups. Opening `#labGuideConsole` closes conflicting drawers/modals (`Details & Sources`, `Specimen Info`, `Sheet View`, `Painting View`, `Sheet Modal`), and opening any of those panels closes `#labGuideConsole`. Pressing `Escape` closes active modals/panels cleanly and clears `highlightTarget`.
2. **Three-Layer Pedagogical Output:**
   * **Layer 1 (Plain Summary):** Beginner-friendly summary grounded in the live `sim` payload (selected material, photon energy, band gap, cutoff, and detector status).
   * **Layer 2 (Collapsible Formula Breakdown):** Toggled via `SHOW FORMULA` / `HIDE FORMULA`; displays `E_ph = 1239.84 / lambda` and `lambda_c = 1239.84 / E_g` with current live numbers substituted directly from backend state.
   * **Layer 3 (Scientific Caveats):** Conditional disclosures for indirect-gap presets (`GaP`, `Si`, `Ge`), insulating glass reference (`SiO2`), thin-film/non-bulk caveats (`CdS`), MDF exclusion (`GaN`), and `Atomic vs. Solid` reference mode.
3. **Interactive 3D & 2D Inspection Without Disrupting Controls:**
   * Clicking `ls01`, `collimator`, `sc01`, `dt01`, or `specimen_rack` in the 3D scene frames the station via `focusEquipment(id)`, highlights it with the reversible warm-amber `inspectHighlightGroup` reticle, and opens `#labGuideConsole` on the station's explanation. Camera orbit drags (`> 5px`) never trigger accidental inspection, and wafer cartridge/rack-slot clicks continue to swap materials immediately.
   * Clicking **Energy Bands** regions (`conduction_band`, `valence_band`, `band_gap`, `incident_photon`, `electron_transition`) or **Light Spectrum** inspectable zones (`cutoff_marker`, `model_regions`, `published_plot`, `atomic_vs_solid`) opens the matching explanation, while pointer drags inside `this.barRect` continue to scrub wavelength uninterrupted.
4. **Audio Mute Respect:** All inspect/toggle cues go through `static/audio.js` checks (`if (!isEnabled()) return;`), keeping muted mode silent.

---

## 4. Automated Test Results

All checks were re-executed after the final code edit and passed with zero failures or skipped tests:

* **JavaScript Syntax Check (`node --check`):**
  ```sh
  for f in static/*.js; do node --check "$f" || exit 1; done
  ```
  * **Result:** Exit code `0` across all `static/*.js` modules.
* **M6B-1 Logic & Interaction Tests (`node --test test_m6b_logic.mjs`):**
  * **Result:** **`7/7` passed** (`0` failed, `0` skipped, `117.15 ms`), verifying:
    1. Live simulation state binding & zero fabricated absorption percentages (`test 1`).
    2. Indirect-gap caveats for `GaP`, `Si`, `Ge` only (`test 2`).
    3. `SiO2` insulating glass reference caveat (`test 3`).
    4. `CdS` thin-film and `GaN` exclusion caveats in `Published Data` context (`test 4`).
    5. Controller `openGuide`, `closeGuide`, `setGuideTopic`, `toggleGuideFormula`, wafer swaps, highlight clear, and overlay arbitration (`test 5`).
    6. Canvas hit-testing separating Spectrum `barRect` scrubbing from inspect regions & Energy Bands regions (`test 6`).
    7. Keyboard topic navigation (`ArrowRight`/`Home`/`End`), single overlay DOM, and `Escape` structure (`test 7`).
* **Python Backend, Physics, Reference Data & Offline Asset Tests (`python3 -m unittest -v`):**
  * **Result:** **`37/37` passed** in `0.548s` (`OK`), including `test_static_frontend_assets_served_locally_without_cdn` returning HTTP `200` for `/explanations.js` and `/assistant.js`.

---

## 5. Browser, Offline & Responsive Verification

Audited in live headless Chromium against `http://127.0.0.1:8022` in both 3D WebGL (`/?cb=m6b1`) and `?force2d=1` (`/?force2d=1&cb=m6b1`):

* **Network & Runtime Hygiene:** `0` console errors, `0` page errors, `0` external CDN requests; completed requests all returned HTTP `200` (only intentionally superseded `/api/simulate` calls during rapid interaction tests and mid-transition portal script requests during `SKIP TO LAB` were aborted by the browser).
* **Observed Viewport Telemetry:**
  * **3D `1280x720`:** `bodyBox 1280x720`, `guideBox (832.80, 48, 435.20x244.75)`, `stageBox (16, 51.5, 693.05x420.39)`, `controlsBox (8, 484.89, 709.05x230.11)`, `0` horizontal/vertical overflow.
  * **3D `1366x768` (formula expanded):** Clean 3D viewport and controls, internal `#labGuideConsole` scroll active cleanly. *(See Known Layout Notes below for `PUBLISHED DATA` tab occlusion when expanded at this height.)*
  * **3D `1920x1080`:** `bodyBox 1920x1080`, `guideBox (1350, 48, 438x244.75)`, `0` horizontal/vertical overflow.
  * **3D `1024x768`:** `bodyBox 1009x803.88`, `guideBox (648.84, 48, 348.16x284.09)`, `0` horizontal overflow (stacked vertical scroll expected below `1280px`).
  * **3D `980x720`:** `bodyBox 965x941.06`, `guideBox (12, 56, 941x182.68)`, `0` horizontal overflow. *(See Known Layout Notes below.)*
  * **`?force2d=1` `1280x720`:** `bodyBox 1280x720`, `guideBox (832.80, 74, 435.20x244.75)`, zero overlap with `.controls-panel` (`10, 68.89, 388x456.77`) or `Light Spectrum` (`10, 530.66, 1260x185.34`), `0` overflow.
  * **`?force2d=1` `1366x768` (`SHOW FORMULA` + `Si` caveats):** `bodyBox 1366x768`, `guideBox (916, 74, 438x440.60)`, `0` overflow.
  * **`?force2d=1` `1920x1080`:** `bodyBox 1920x1080`, `guideBox (1350, 74, 438x440.60)`, `0` overflow.
  * **`?force2d=1` `1024x768`:** `bodyBox 1024x768`, `guideBox (663.84, 74, 348.16x479.95)`, `0` overflow.
  * **`?force2d=1` `980x720`:** `bodyBox 965x910.20`, `guideBox (12, 56, 941x305.41)`, `0` horizontal overflow; `Escape` closed the Lab Guide cleanly.

### Archived Visual Evidence (`screenshots/`)
* [`m6b1_01_3d_guide_formula_1366x768.png`](../../local_private/screenshots_archive/m6b1_01_3d_guide_formula_1366x768.png) — 3D `1366x768` with Lab Guide open and Layer 2 formula expanded
* [`m6b1_02_3d_band_inspect_1366x768.png`](../../local_private/screenshots_archive/m6b1_02_3d_band_inspect_1366x768.png) — 3D `1366x768` inspecting Energy Bands diagram target
* [`m6b1_03_3d_equip_ls01_1366x768.png`](../../local_private/screenshots_archive/m6b1_03_3d_equip_ls01_1366x768.png) — 3D `1366x768` inspecting `LS-01` light source with amber reticle
* [`m6b1_04_3d_guide_1280x720.png`](../../local_private/screenshots_archive/m6b1_04_3d_guide_1280x720.png) — 3D `1280x720` Lab Guide layout check
* [`m6b1_05_3d_guide_1920x1080.png`](../../local_private/screenshots_archive/m6b1_05_3d_guide_1920x1080.png) — 3D `1920x1080` Lab Guide layout check
* [`m6b1_06_2d_guide_1280x720.png`](../../local_private/screenshots_archive/m6b1_06_2d_guide_1280x720.png) — `?force2d=1` `1280x720` zero-overlap placement
* [`m6b1_07_2d_guide_formula_1366x768.png`](../../local_private/screenshots_archive/m6b1_07_2d_guide_formula_1366x768.png) — `?force2d=1` `1366x768` expanded `SHOW FORMULA` + `Si` caveats
* [`m6b1_08_2d_guide_980x720.png`](../../local_private/screenshots_archive/m6b1_08_2d_guide_980x720.png) — `?force2d=1` `980x720` compact responsive overlay

---

## 6. Preserved Simulation Guarantees

* `WHY?` button and header `Lab Guide` button open the exact same `#labGuideConsole` overlay (`aria-live="polite"`), automatically switching/updating content on specimen swaps and Light Spectrum tab changes (`Band-Gap Model`, `Published Data`, `Atomic vs. Solid`).
* Direct click-to-swap on 3D wafer cartridges/rack slots, spectrum `Incident (Drag)` bar scrubbing, audio mute silencing, `?force2d=1` 2D fallback, `Details & Sources`, `Specimen Info`, `Sheet View`, and `Painting View` remain intact.

---

## 7. Known Layout Notes & Limitations

* **3D `1366x768` Formula Expansion Overlap:** Because `#labGuideConsole` is positioned at `top: 48px; right: 12px` over the upper-right scientific column, expanding `SHOW FORMULA` plus long material caveats at `1366x768` extends the overlay downward across the `PUBLISHED DATA` tab button in Light Spectrum until the formula section is collapsed or the Guide is closed (`Escape` / close button). Internal Guide scrolling (`overflow-y: auto`) keeps controls and 3D optics unobstructed.
* **3D `980x720` Mobile/Narrow Overlay:** At `<= 980px`, `#labGuideConsole` switches to fixed top-docked mode (`top: 56px; left: 12px; right: 12px`), overlapping the top bar of `#labSceneStage` (including the `EXPAND LAB` control) while leaving the central optical bench beam and controls visible below.
