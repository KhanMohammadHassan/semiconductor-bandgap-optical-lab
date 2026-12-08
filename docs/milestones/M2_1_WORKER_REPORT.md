# Milestone 2.1 Worker Report — Visual Refinement & Output Spectrum Correction (`M2_1_WORKER_REPORT.md`)

**Task Identifier:** Milestone 2.1 — Visual Refinement & Output Spectrum Correction  
**Objective:** Correct the lower spectral bar to render the **Idealized Output Spectrum** ($\lambda \le \lambda_c$ darkened/hatched as suppressed; $\lambda > \lambda_c$ bright as retained), redesign the layout to fit cleanly within a single `1366 × 768` viewport, replace the 9 telemetry boxes with a compact inline HUD + collapsible **Model & Sources** drawer, upgrade the preset selector to a tactile record-wall wafer shelf, and replace default browser sliders with custom monochrome precision sliders while keeping the Python physics engine and API architecture completely intact.  
**Workspace:** `<repo-root>`

---

## A. Files Modified & Created

| File | Change Summary |
| :--- | :--- |
| [static/renderers.js](../../static/renderers.js) | Corrected `SpectrumRenderer` to draw the **Idealized Output Spectrum** ($\lambda \le \lambda_c$ darkened + diagonally hatched; $\lambda > \lambda_c$ bright spectral colors) and tightened vertical bar coordinates (`bar1Y=36`, `barH=22`, `bar2Y=76`) for single-viewport fit. |
| [static/index.html](../../static/index.html) | Replaced the 9 telemetry cards with a compact inline HUD (`E_g`, `λ_c`, `E_ph`, and prominent eligibility status), added the collapsible **Model & Sources** drawer (`#modelSourcesDrawer`), and updated legend/disclosures for the Idealized Output Spectrum. |
| [static/style.css](../../static/style.css) | Implemented single-viewport `100vh` desktop grid (`min-width: 981px, min-height: 660px`), `position: absolute; inset: 0` canvas sizing to eliminate intrinsic canvas height inflation, tactile chamfered record-wall wafer shelf styling, custom monochrome precision range sliders, and **Model & Sources** drawer styling. |
| [static/app.js](../../static/app.js) | Wired the compact inline HUD, **Model & Sources** drawer open/close/Escape handling (`populateDrawer`), wafer-shelf `aria-pressed` state, and `--slider-progress` fill updates while preserving all `ApiClient` throttling, `AbortController`, and request-ID safeguards. |
| [M2_1_WORKER_REPORT.md](../../M2_1_WORKER_REPORT.md) | This factual Milestone 2.1 completion report. |

**Unchanged by design:** [materials_db.py](../../materials_db.py), [physics_engine.py](../../physics_engine.py), [server.py](../../server.py), [static/api.js](../../static/api.js), [test_physics.py](../../test_physics.py), and [test_server.py](../../test_server.py).

---

## B. Spectrum Rendering Correction (`Idealized Output Spectrum`)

In [static/renderers.js](../../static/renderers.js):
* **Backend authority preserved:** Python's `calculate_spectral_ranges()` outputs (`absorption_eligible_range_nm` for $\lambda \le \lambda_c$ and `transmitted_range_nm` for $\lambda > \lambda_c$) and `absorption_eligible` booleans were left completely unmodified.
* **Corrected visual mapping:**
  * `transmitted_range_nm` ($\lambda > \lambda_c$): Rendered in **bright spectral colors** (`specGrad`), representing below-gap wavelengths retained in the idealized output.
  * `absorption_eligible_range_nm` ($\lambda \le \lambda_c$): Rendered **darkened (`rgba(11, 14, 19, 0.86)` overlay) with diagonal hatching (`rgba(148, 163, 184, 0.24)`)** and labeled `Suppressed (λ ≤ λc)`, representing wavelengths eligible for band-to-band absorption.
* **Verified material cases:**
  * **Fused Silica ($\text{SiO}_2$, `9.00 eV`, $\lambda_c = 137.7602\text{ nm}$):** `absorption_eligible_range_nm` is `null`; the entire `200–2000 nm` output spectrum renders bright with left off-scale badge `◄ λc = 137.7602 nm (below 200 nm domain)`.
  * **CdS (`2.42 eV`, $\lambda_c = 512.3314\text{ nm}$):** `200–512.3314 nm` is darkened/hatched; longer visible and IR wavelengths remain bright.
  * **Silicon (`1.12 eV`, $\lambda_c = 1107.0018\text{ nm}$):** `200–1107.0018 nm` (entire visible + near-IR edge) is darkened/hatched; `1107.0018–2000 nm` remains bright.
  * **GaAs (`1.42 eV`, $\lambda_c = 873.1282\text{ nm}$):** `200–873.1282 nm` is darkened/hatched; `873.1282–2000 nm` remains bright.
* **Scientific qualification:** Legend clarifies `Suppressed (λ ≤ λc)` vs. `Retained (λ > λc)` and bottom note explicitly states: *"Simplified model: dark hatched region indicates absorption-eligible wavelengths (λ ≤ λc), not measured absorption percentage or intensity."*

---

## C. Layout Redesign & Before/After Dimensions at `1366 × 768`

### Root Cause of Earlier Overflow & Resolution
During M2 and early M2.1 passes, setting `canvas.height` in `setupCanvas()` caused the `<canvas>` intrinsic height attribute to inflate the CSS Grid row height, while the 9 telemetry cards increased `.controls-panel` height. Applying `position: absolute; inset: 0;` to canvases inside `.canvas-stage`, moving detailed metadata into **Model & Sources**, removing the redundant left panel header, and binding desktop `.app-shell` to `height: 100vh` (`min-width: 981px, min-height: 660px`) eliminated all vertical scrolling.

### Before / After Comparison at `1366 × 768` (100% zoom)

| Metric | M2 Baseline (`1366×768`) | M2.1 Final (`1366×768`) |
| :--- | :--- | :--- |
| Document `scrollHeight` | `968 px` (`+200 px` vertical scroll) | **`768 px`** (`0 px` vertical scroll) |
| Document `scrollWidth` | `1366 px` (`0 px` horizontal overflow) | **`1366 px`** (`0 px` horizontal overflow) |
| `.controls-panel` | `~660 px` tall (`45%` width) | **`382 × 530.16 px`** (`28.4%` width) |
| `.band-panel` | `~571 px` tall | **`959 × 530.16 px`** (`#bandCanvas`: `939 × 470.06 px`) |
| `.spectrum-panel` | Below fold (`y = 779 px`) | **Fully visible above fold (`y = 586.5 px`, `1346 × 176.5 px`)** |
| Visualization area share | Below fold | **`78.6%` of workbench panel area** (`745,992 / 948,513 px²`) |

### Multi-Viewport Verification Summary
* **`1366 × 768`:** `scrollHeight = 768 px`, `scrollWidth = 1366 px`, `0` scroll delta, `0` clipping, `0` overlaps.
* **`1920 × 1080`:** `scrollHeight = 1080 px`, `scrollWidth = 1920 px`, `0` scroll delta, `0` clipping, `0` overlaps.
* **`1280 × 720`:** `scrollHeight = 720 px`, `scrollWidth = 1280 px`, `0` scroll delta, `0` clipping, `0` overlaps.

---

## D. Material Shelf, Inline HUD, Model & Sources Drawer & Sliders

* **Tactile Wafer Shelf (Record-Wall Inspired):**
  * Semiconductors (`GaN`, `CdS`, `GaP`, `GaAs`, `Si`, `Ge`) arranged in a 3×2 shelf above a shelf rail, using chamfered top-right wafer geometry (`clip-path`), left spine indicator bar, formula, band-gap value, and gap type (`Direct` / `Indirect`).
  * **Reference Insulator (`SiO2`)** separated in its own dashed wafer slot below.
  * Selected wafers elevate visually (`translateY(-1px)`) with a crisp monochrome `#cfd8e4` border and spine bar.
* **Monochrome Precision Sliders:**
  * Native `<input type="range" class="precision-slider">` elements preserve keyboard/screen-reader accessibility and `:focus-visible` focus rings while rendering a graphite track (`#262c37`), light monochrome fill (`#9aa7b8` via `--slider-progress`), and machined rectangular thumb (`#e5ecf5`).
* **Compact Inline HUD:**
  * Displays one prominent status banner (`ALLOWED — ABSORPTION ELIGIBLE` / `BELOW GAP — NOT ALLOWED`) and a single 3-cell row (`E_g`, `λ_c`, `E_ph`). Verified 4-digit Silicon cutoff `1107.0018 nm` stays on one single line (`height = 13.86 px`).
* **Collapsible Model & Sources Drawer:**
  * Toggled via header button (`#modelSourcesToggle` with `aria-expanded`) and closed via `Close` button or `Escape`. Displays active material & crystal structure, signed margin $E_{\text{ph}} - E_g$, visible eligibility, candidate-match status, model limitations, indirect-gap phonon disclosure, and reference source URLs.

---

## E. Testing & Verification Results

1. **Python Unit, API & Static Suite (`python3 -m unittest -v`):**
   * **Executed:** `30` tests (`23` in `test_physics.py`, `7` in `test_server.py`)
   * **Result:** **`30 passed, 0 failed` (`OK` in 0.522s)**
2. **Live Multi-Viewport Browser Validation (`http://127.0.0.1:8000`):**
   * **Console errors:** `0` | **Network errors:** `0` (`20/20` requests HTTP `200`).
   * **Verified cases:** Default `CdS` (`2.42 eV`, `550 nm`), `SiO2` (`9.00 eV`), `Si` (`1.12 eV`), `GaAs` (`1.42 eV`), `Ge` (`0.66 eV`), custom slider (`2.00 eV`), and open/close of **Model & Sources** drawer.

---

## F. Genuine Screenshots (`screenshots/`)

1. **Default CdS state (`1366×768`):** [m2_1_01_cds_1366x768.png](../../screenshots/m2_1_01_cds_1366x768.png)
2. **Fused Silica output (`1366×768`):** [m2_1_02_sio2_1366x768.png](../../screenshots/m2_1_02_sio2_1366x768.png)
3. **Silicon output (`1366×768`):** [m2_1_03_si_1366x768.png](../../screenshots/m2_1_03_si_1366x768.png)
4. **GaAs output (`1366×768`):** [m2_1_04_gaas_1366x768.png](../../screenshots/m2_1_04_gaas_1366x768.png)
5. **Expanded Model & Sources drawer (`1366×768`):** [m2_1_05_model_sources_drawer_1366x768.png](../../screenshots/m2_1_05_model_sources_drawer_1366x768.png)
6. **1920×1080 layout (`CdS`):** [m2_1_06_cds_1920x1080.png](../../screenshots/m2_1_06_cds_1920x1080.png)
7. **1280×720 layout (`CdS`):** [m2_1_07_cds_1280x720.png](../../screenshots/m2_1_07_cds_1280x720.png)

---

## G. Remaining Visual Problems & Limitations

* **Cutoff label near `λ = 550 nm` marker:** When `CdS` (`λc = 512.33 nm`) and selected wavelength (`λ = 550.00 nm`) are close, `λc = 512.3314 nm` sits right-aligned immediately left/across the white `λ` crosshair (`m2_1_01_cds_1366x768.png`), remaining legible though visually adjacent.
* **Narrow mobile viewports (`< 980 px`):** Stacked responsive layout works without overlapping, though mobile phone widths were not separately screenshotted.
* **Next milestones not started (by design):** ASCII portal intro and `report_plots.py` remain excluded for later milestones.

---

## H. Completion Status

**`M2.1 COMPLETE`**
