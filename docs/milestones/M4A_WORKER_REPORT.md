# Milestone 4A Worker Report — Interactive Instrument Foundation (`M4A_WORKER_REPORT.md`)

**Task Identifier:** Milestone 4A — Interactive Instrument Foundation  
**Objective:** Fix the remaining P0 defects, introduce centralized vanilla JS state (`state.js`) and command dispatch (`controller.js`), upgrade the controls to a monochrome scientific instrument aesthetic, implement direct spectrum click/drag scrubbing, and implement a sequential automatic wavelength scanner (`scanner.js`) while preserving the existing backend, physics engine, and M3 portal.  
**Workspace:** `<repo-root>`

---

## 1. Workspace Inspection

Before implementing M4A, all existing modules were inspected:
* Backend & database: [materials_db.py](../../materials_db.py), [physics_engine.py](../../physics_engine.py), [server.py](../../server.py), [test_physics.py](../../test_physics.py), [test_server.py](../../test_server.py).
* Frontend & portal: [static/index.html](../../static/index.html), [static/style.css](../../static/style.css), [static/portal.css](../../static/portal.css), [static/portal.js](../../static/portal.js), [static/api.js](../../static/api.js), [static/renderers.js](../../static/renderers.js), [static/app.js](../../static/app.js).
* Docs & reports: [README.md](../../README.md), [M2_1_WORKER_REPORT.md](../../M2_1_WORKER_REPORT.md), [M3_WORKER_REPORT.md](../../M3_WORKER_REPORT.md).
* Baseline test suite passed (`31/31` tests OK) with no running background server.

**Protected files preserved untouched:** `materials_db.py`, `physics_engine.py`, `server.py`, and `static/api.js`.

---

## 2. Existing Defects Discovered

1. **Spectrum-label collision (`static/renderers.js`):** When $\lambda$ and $\lambda_c$ were close (e.g., `CdS` $\lambda_c = 512.3314\text{ nm}$ near $\lambda = 550.00\text{ nm}$), the $\lambda_c$ text crossed the white $\lambda$ crosshair line; when $\lambda < \lambda_c$ (e.g., `GaAs` at `550 nm`), the vertical $\lambda$ line sliced directly through the centered `"Suppressed (λ ≤ λc)"` label.
2. **Energy-diagram extreme ratio clamping (`static/renderers.js`):** With `Ge` (`0.66 eV`) at `200 nm` ($E_{\text{ph}} \approx 6.1992\text{ eV}$, ratio $\approx 9.39$), arrow and label vertical bounds needed explicit safe-zone clamping against `topMargin + 26` and `evBottom - 24` to stay clear of `"Conduction Band"` / `"Valence Band (Occupied States)"`.
3. **macOS Natural Scrolling direction (`static/portal.js`):** On macOS with factory-default Natural Scrolling enabled (`defaults read NSGlobalDomain com.apple.swipescrolldirection` unset $\implies$ Natural Scrolling ON), a physical two-finger upward trackpad swipe emits `wheel.deltaY > 0`, which the prior `evt.deltaY < 0` check ignored.

---

## 3. Defects Corrected

1. **Collision-aware spectrum labels ([static/renderers.js](../../static/renderers.js)):**
   * The white selected-wavelength crosshair is drawn before text pills so pills cleanly mask behind opaque dark backing rectangles.
   * For `within_range` cutoffs, $\lambda_c$ checks proximity to `selX` and flips left/right into clear space with a dark backing pill.
   * `"Suppressed (λ ≤ λc)"` measures the left and right sub-intervals around `selX` and renders in the wider non-overlapping sub-span.
   * Off-scale cutoffs (`below_range` and `above_range`) render inside dark backing pills at the left/right edges.
2. **Germanium energy-diagram clamping ([static/renderers.js](../../static/renderers.js)):**
   * Clamped `targetY` strictly to `[topMargin + 26, ecBottom - 2]` and `originY` to `Math.min(evBottom - 24, evTop + 9)`, while clamping `excitedLabelY`, `Eph`, `λ`, and `Eg` labels inside `[padX, width - padX]` and `[topMargin + 12, height - 10]`.
   * Numerical readouts (`Eph = 6.1992 eV`, `Eg = 0.66 eV`, `λc = 1878.5485 nm`) remain exact and undistorted.
3. **macOS Natural Scrolling handling ([static/portal.js](../../static/portal.js)):**
   * Detects Mac platforms (`/Mac|iPhone|iPad|iPod/i`) and expects `deltaY > 0` for a physical two-finger upward trackpad swipe (and `deltaY < 0` on non-Mac platforms), requiring an accumulated delta `>= 18 px` within `260 ms` and resetting the accumulator on opposite-direction scrolls so downward gestures never trigger entry.
   * *Hardware uncertainty note:* Physical MacBook trackpad hardware could not be swiped directly inside headless browser automation; automated browser `wheel` dispatch verified `deltaY: +120` enters and `deltaY: -120` does not enter, while click (`ENTER LAB` / artwork) and keyboard (`Enter` / `Space`) remain reliable alternatives.

---

## 4. State Architecture ([static/state.js](../../static/state.js))

Implemented a lightweight zero-framework vanilla JS store (`createStore()`) holding canonical state:
* `stage`, `mode`, `inputs` (`selectionType`, `materialId`, `bandGapEv`, `wavelengthNm`), `materials`, `simulation`, `learning`, `presentation`, `scanner`, `audio`, and `ui`.
* Exposes `getState()`, `subscribe(listener)` (returning `unsubscribe`), `setState(patch)` (shallow-merging top-level and nested sections without deep-cloning `materials`/`simulation`, freezing snapshots to block accidental mutation), and `resetState()`.

---

## 5. Command Dispatcher Design ([static/controller.js](../../static/controller.js))

Implemented `createController({ api, store })` routing all scientific state transitions through `ApiClient` (preserving its 30 ms throttle, `AbortController`, and monotonic request IDs unchanged in [static/api.js](../../static/api.js)):
* `initialize()`: checks `/api/health`, loads `/api/materials`, selects `cds`.
* `selectMaterial(materialId)` / `setBandGap(bandGapEv)` / `setWavelength(wavelengthNm)`: validate input, interrupt any active scan (`interruptActiveScan()`), commit updated `inputs`, request `/api/simulate`, and commit the authoritative Python `simulation` response.
* `awaitScanStep(wavelengthNm, isCancelledFn)`: wraps `api.scheduleSimulation(..., immediate=true)` in a cancellable Promise so `scanner.js` awaits one response at a time without creating a competing `fetch` stack.

---

## 6. Control Redesign ([static/index.html](../../static/index.html), [static/style.css](../../static/style.css), [static/portal.css](../../static/portal.css))

* **Strict Monochrome Instrument Palette:** Replaced colored green/amber/cyan UI accents across header status badges, error banners, HUD status pill, Stage 3 switch, and energy-band diagram edges/transition arrow with obsidian, graphite, charcoal, dark slate, neutral grey, and off-white (`#eef3fa` / `#dce3ec`). Only the optical photon wave and incident/output spectra retain wavelength colors.
* **Laboratory Annotations & Reticles:** Added `XIE // OPTICAL RESEARCH FACILITY · 300K REFERENCE`, `INSTRUMENT SP-01`, `SPECIMEN CHAMBER // SEMICONDUCTORS`, `REFERENCE INSULATOR SLOT`, `OPTICAL BENCH // Energy-Band Diagram`, `SPECTRAL RANGE 200–2000 NM`, and machined 6 px corner reticles.
* **Specimen Cartridges:** Added engraved IDs (`SP-GAN-344`, `SP-CDS-242`, `SP-GAP-226`, `SP-GAAS-142`, `SP-SI-112`, `SP-GE-066`, `REF-SIO2-900`), mechanical slot insertion (`translateX(2px)` + locked edge highlight), and active specimen `(i)` info popover (`#specimenInfoBtn` / `#specimenInfoCard`).
* **Wavelength Vernier Track:** Calibrated tick labels (`200`, `380`, `550`, `750`, `1100`, `1500`, `2000`) directly beneath the monochrome slider, synchronized with numeric input, spectrum pointer input, and scanner.
* **ASCII Mechanical Light-Source Switch:** Monochrome Stage 3 switch (`role="switch"`, `aria-checked`) flipping `[ OFF | === ]` $\to$ `[ === | ON  ]` with zero emerald/colored indicators.

---

## 7. Spectrum Click/Drag Implementation ([static/renderers.js](../../static/renderers.js), [static/app.js](../../static/app.js))

* During every `SpectrumRenderer.draw()`, `barRect = { x: leftX, y: bar1Y, width: plotW, height: barH }` is cached in CSS pixels.
* Pointer interaction uses `pointerdown`, `pointermove`, `pointerup`, `pointercancel` with `setPointerCapture()`, converting `evt.clientX - canvas.getBoundingClientRect().left` (CSS pixels, never double-scaled by DPR) to $\lambda = \text{clamp}(\text{round}(200 + \frac{x - x_{\text{left}}}{w} \times 1800), 200, 2000)$ and dispatching `controller.setWavelength(lambda)`.
* Supports click, left-to-right / right-to-left scrub, clamping beyond left/right boundaries (`200` / `2000` nm), and keyboard accessibility on focused `#spectrumCanvas` (`ArrowLeft`/`ArrowRight` `±5 nm`, `Shift` `±20 nm`, `Home`/`End`).

---

## 8. Scanner Algorithm & API Request Cadence ([static/scanner.js](../../static/scanner.js))

* `buildScanSequence(cutoffNm)` builds an ascending sequence over `[200, 2000]` nm using `20 nm` coarse increments, `5 nm` fine increments inside `[cutoffNm - 40, cutoffNm + 40]`, and includes the exact Python `cutoffNm` when within `[200, 2000]`.
* Sequential loop awaits `controller.awaitScanStep(wl)` (1 in-flight `/api/simulate` request at a time), updates `progress` and `nearCutoff` (highlighting the $\lambda_c$ pill on the spectrum), dwells `85 ms` normally or `180 ms` inside `|λ - λc| <= 40 nm`, and stops cleanly at `2000 nm` (`SCAN COMPLETE (2000 NM)`).
* Integrated as a compact 1-line `.scanner-strip` (`RUN SCAN`, `PAUSE`/`RESUME`, `RESET`, monochrome progress bar, status readout) inside `.spectrum-panel`.

---

## 9. Cancellation & Manual Interruption Behaviour

* `runToken` increments and `clearStepTimer()` / `controller.cancelPendingScanStep()` run on `pauseScan()`, `resetScan()`, `interrupt()`, and `Return to Portal`.
* Any manual `selectMaterial()`, `setBandGap()`, or `setWavelength()` (from slider, numeric input, or spectrum click/drag) invokes `scanner.interrupt()`, returning `mode` to `"explore"` and preventing any pending scanner step from overriding the user's new input.

---

## 10. Tests Executed & Actual Results

1. **Python Unit, API & Static/Vendor Suite (`python3 -m unittest -v`):**
   * **Executed:** `31` tests (`23` in `test_physics.py`, `8` in `test_server.py` covering `/state.js`, `/controller.js`, `/scanner.js`, and all vendored `ascii-magic-art` assets).
   * **Result:** **`31 passed, 0 failed` (`OK` in 0.525s)**.
2. **Node JS Unit Checks (`state.js` & `buildScanSequence`):**
   * Verified `createStore()` frozen snapshots, subscription notifications, nested input patching, `resetState()`, and `buildScanSequence()` coarse/fine/exact-cutoff generation for `CdS` (`512.3314 nm`) and off-scale `SiO2` (`137.7602 nm`): **Passed**.
3. **Live Browser Verification (`http://127.0.0.1:8000`):**
   * **Console errors:** `0` | **HTTP 4xx/5xx errors:** `0` (`1` expected `net::ERR_ABORTED` from `AbortController` during rapid mouse drag; `0` aborted/overlapping requests during scans).
   * **Portal regression:** Negative Mac wheel (`deltaY: -120`) did not enter; positive Mac wheel (`deltaY: +120`), `ENTER LAB`, artwork click, keyboard `Enter`, `SKIP TO LAB`, and `← PORTAL` all worked cleanly. Monochrome Stage 3 switch OFF/ON verified.
   * **Extreme & collision cases:** Verified `CdS 550 nm`, `GaAs 550 nm`, `Si 1107 nm`, `SiO2 200 nm`, and `Ge 0.66 eV at 200 nm` (`Eph = 6.1992 eV`) with clean clamping and zero label overlaps.
   * **Direct spectrum:** Verified clicks near `200`, `550`, `750`, `1500` nm, bidirectional drags, clamping beyond bounds (`200` / `2000` nm), and keyboard arrow steps (`200 -> 205 -> 210 -> 205 nm`).
   * **Scanner:** Verified `RUN SCAN`, `NEAR CUTOFF` slowdown/highlight, `PAUSE` (held steady at `490 nm`), `RESUME`, manual `GaAs` click interruption, manual wavelength slider interruption, `RESET` (returned to `550 nm`), and full `SiO2` completion (`SCAN COMPLETE (2000 NM)`).

---

## 11. Viewport Measurements (Active Workbench)

| Viewport | `htmlBox` | `#opticalWorkbench` | `#bandCanvas` | `#spectrumCanvas` | Footer Bottom | Overflow / Scroll |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`1280 × 720`** | `1280 × 720` | `1280 × 720` | `847 × 411.63` | `1240 × 108` | `707.32 <= 720` | `0` vertical / `0` horizontal |
| **`1366 × 768`** | `1366 × 768` | `1366 × 768` | `933 × 459.63` | `1326 × 108` | `755.32 <= 768` | `0` vertical / `0` horizontal |
| **`1920 × 1080`** | `1920 × 1080` | `1680 × 1080` | `1243 × 753.63` | `1636 × 110` | `1064.32 <= 1080` | `0` vertical / `0` horizontal |

---

## 12. Screenshots (`screenshots/`, `1366 × 768`)

1. **Stage 3 monochrome ASCII power switch OFF:** [m4a_01_stage3_ascii_switch_off.png](../../screenshots/m4a_01_stage3_ascii_switch_off.png)
2. **CdS 550 nm monochrome workbench:** [m4a_02_cds_550nm_monochrome.png](../../screenshots/m4a_02_cds_550nm_monochrome.png)
3. **Specimen info open (`SP-CDS-242`):** [m4a_03_specimen_info_cds.png](../../screenshots/m4a_03_specimen_info_cds.png)
4. **GaAs 550 nm label collision fix:** [m4a_04_gaas_550nm_no_collision.png](../../screenshots/m4a_04_gaas_550nm_no_collision.png)
5. **Ge 0.66 eV at 200 nm extreme clamping:** [m4a_05_ge_200nm_clamped.png](../../screenshots/m4a_05_ge_200nm_clamped.png)
6. **After direct spectrum drag & boundary clamp (`200 nm`):** [m4a_06_spectrum_drag_clamped.png](../../screenshots/m4a_06_spectrum_drag_clamped.png)
7. **Scanner mid-scan near cutoff (`485.0 nm`):** [m4a_07_scanner_near_cutoff.png](../../screenshots/m4a_07_scanner_near_cutoff.png)
8. **Completed scan (`SiO2`, `SCAN COMPLETE (2000 NM)`):** [m4a_08_scanner_complete_sio2.png](../../screenshots/m4a_08_scanner_complete_sio2.png)

---

## 13. Remaining Issues

* **Physical MacBook trackpad hardware test:** Headless browser `mouse.wheel` dispatch verified the `deltaY > 0` / `< 0` branch on Mac, while a live physical two-finger trackpad swipe by a human operator on the demo laptop has not been executed in this automated session. Also, if a MacBook user explicitly turns *off* System Settings $\to$ Trackpad $\to$ Natural Scrolling or uses a traditional Windows-direction external mouse wheel on macOS, clicking `ENTER LAB` / artwork or pressing `Enter`/`Space` remains immediately available.
* **Excluded future milestones:** Lab Assistant character/3-layer dialogue, Guided Presentation Mode, procedural audio, and `report_plots.py` remain excluded until M4B/M4C.

---

## 14. Deviations from Specification

None. All M4A requirements were implemented and M4B/M4C features were excluded per Section 12.

---

## 15. Final Status

**`M4A COMPLETE`**
