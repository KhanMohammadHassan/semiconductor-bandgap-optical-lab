# MILESTONE 6A.1 COMPLETION REPORT
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Milestone:** M6A.1 — Final Visual Polish & Responsive Corrections  
**Status:** **`M6A.1 COMPLETE`**

---

## Summary of Changes

All four post-audit visual and responsive corrections were implemented strictly within front-end rendering and CSS layout files while preserving all Python physics equations, material datasets, UI labels, state management, and offline behavior:

* **Modified Files (M6A.1):**
  * [`static/renderers.js`](static/renderers.js) (`_drawPublishedData`, `_drawNoticeBox`, `_drawAtomicContrast`)
  * [`static/style.css`](static/style.css) (`.workbench-shell.mode-2d .why-helper-card` and `@media (max-width: 980px)` stacking)
  * [`static/lab-scene.css`](static/lab-scene.css) (`.workbench-shell.mode-2d` compact spacing and `@media (max-height: 755px) and (min-width: 981px)` headroom rules)
* **Unmodified Protected & Scientific Files:** `materials_db.py`, `physics_engine.py`, `server.py`, `static/api.js`, `static/controller.js`, `static/scanner.js`, `static/state.js`, and `static/data/reference_spectra.json` (`221,734` bytes) remain unchanged.

---

## The Four Corrections

### 1. Published Data Crosshair Draw Order (`GaN` & Custom Band Gap Notices)
* **Root Cause:** In `_drawPublishedData`, `_drawNoticeBox(...)` ran before the synchronized selected-wavelength crosshair `selX`, causing the bright vertical white crosshair line to slice vertically over the `GaN` unavailability card and the `Custom Band Gap (Eg = ...)` notice card.
* **Fix ([`static/renderers.js`](static/renderers.js#L892-L950), [`_drawNoticeBox`](static/renderers.js#L1141)):** Introduced `hasCurveData` and `drawSelectedCrosshair(...)` so when no reference curve is plotted (`!refData`, `isCustom`, or `!refMat.available` for `GaN`), the white crosshair still spans the top `Incident (Drag)` strip and grid background **before** `_drawNoticeBox(...)` paints an opaque `#201810` / `#0f141c` notice card cleanly on top (with `topInset` keeping `"Model λc = ..."` unclipped above the card when vertical plot height allows). When `hasCurveData` is true, `drawSelectedCrosshair(...)` runs cleanly behind the live `"λ = ... · k = ..."` badge, `"Model λc"` badge, and bottom-right footnote pill.

### 2. Dark Backing on Bottom-Right Logarithmic Graph Footnotes
* **Root Cause:** The bottom-right logarithmic disclosures (`"k > 0 continues below 10⁻⁸ floor"` on `Si` and `"k ≤ 0 entries omitted from log axis"` on `Ge`, `GaP`, `CdS`, `SiO2`) were drawn directly over plot curves, grid lines, dashed `Model λc` guides, and missing-data zone borders.
* **Fix ([`static/renderers.js`](static/renderers.js#L1052-L1074)):** Rendered the footnote inside a measured dark pill (`rgba(11, 14, 20, 0.92)` fill, `1px` `rgba(148, 163, 184, 0.28)` stroke, text `#9db0c7`) drawn *after* curves, missing-data zones, dashed cutoffs, and `selX`, ensuring clean contrast on every preset dataset.

### 3. `Atomic vs. Solid` `He I D3` / `O2 γ` Collision & Out-of-Range Banner Layout
* **Root Cause:**
  1. `He I D3 (587.6 · emission)` (`587.562 nm`) shared the same vertical band above the solar strip as `O2 γ` (`626–632 nm`) and `F (Hβ)`, causing the right corner of the amber pill to collide with `O2 γ`.
  2. When selected wavelength lay outside `380–750 nm` (e.g., `1100 nm`), `"Selected wavelength is outside the visible reference range."` overlapped `"Visible Reference (380–750 nm)"` on compact desktop widths (`1280×720`, `1366×768`) and grazed the top of the `He I D3` badge.
* **Fix ([`static/renderers.js`](static/renderers.js#L1184-L1488)):**
  * Separated top header/status row (`y = 2..14`) cleanly above `atomicY` (`42` tall / `39` compact) with responsive width branching (`"Visible Reference (380–750 nm)"` / `"Visible (380–750 nm)"` vs amber pill `"Selected wavelength is outside the visible reference range."` / `"Outside 380–750 nm range (...)"`) so left title, amber banner, and `He I D3` remain vertically and horizontally disjoint.
  * Elevated `He I D3 (587.6 · emission)` pill into an upper sub-row (`atomicY - 24` .. `atomicY - 12.5`) above a standalone amber diamond (`dY = atomicY - 6`), horizontally clamped between `F (Hβ)` right edge (`minFromF`) and `O2 γ` left edge (`maxBeforeO2`), while placing `O2 γ`, `O2 B`, `H2O`, `K,H`, and `F` cleanly in the lower sub-row (`atomicY - 2`).
  * Adjusted `leftX` (`144` / `124` compact) and `"Continuous band edge"` font size (`8.5px`) so the left `"C"` never clips at the canvas border.

### 4. `?force2d=1` (`mode-2d`) `WHY?` Helper Positioning & Scrollbar Removal
* **Root Cause:** `.workbench-shell.mode-2d .why-helper-card` inherited `.specimen-info-card`'s `top: 8px` rule inside `.controls-panel`, covering the **Materials** section, while `.controls-panel` (`overflow-y: auto`) also overflowed slightly vertically at `1280×720` (`?force2d=1`), showing a native scrollbar.
* **Fix ([`static/style.css`](static/style.css#L541-L572), [`static/style.css`](static/style.css#L1395-L1402), [`static/lab-scene.css`](static/lab-scene.css#L101-L246)):**
  * Compacted `mode-2d` `.controls-panel` padding/gaps, formatted `SiO2` (`Reference`) cleanly onto a single horizontal row, set `overflow: visible`, and added targeted `@media (max-height: 755px) and (min-width: 981px)` headroom rules so all controls + HUD + `#whyHelperCard` fit cleanly at `1280×720` with zero scrollbars.
  * Positioned `.workbench-shell.mode-2d .why-helper-card` in the dedicated empty lower slot of `.controls-panel` (`bottom: 6px; left: 6px; right: 6px; width: auto;` on desktop `>= 981px`; `position: static; order: 10;` in stacked `<= 980px` layout), completely below the HUD metrics so neither **Materials**, sliders, HUD metrics, nor **Energy Bands** labels (`"Valence Band (Occupied States)"`) are covered.

---

## Automated & Browser Verification Results

### JavaScript Syntax & Python Unit Tests
Executed directly after all final code edits:
```text
for f in static/*.js; do node --check "$f" || exit 1; done && python3 -m unittest -v
-> node --check: exit code 0
-> python3 -m unittest -v: Ran 37 tests in 0.557s — OK
```
*(All `test_physics.py`, `test_reference_data.py`, and `test_server.py` cases passed with `0` failures and `0` skipped.)*

### Offline & Multi-Mode Browser Verification (`http://127.0.0.1:8019`)
Tested in live headless Chromium across:
* **3D WebGL Workbench (`/`):** `BAND-GAP MODEL`, `PUBLISHED DATA`, and `ATOMIC vs SOLID`; all 7 preset materials (`GaN`, `CdS`, `GaP`, `GaAs`, `Si`, `Ge`, `SiO2`) plus custom `2.34 eV`.
* **2D Fallback Workbench (`/?force2d=1`):** `ATOMIC vs SOLID` (`CdS @ 550 nm`), `PUBLISHED DATA` (`Si @ 550 nm` with amber indirect caveat), and `WHY?` helper open.
* **Telemetry:** `0` console errors, `0` page errors, `0` external requests, `0` failed asset/API requests across all runs.

### Responsive & Bounding-Box Measurements (`?force2d=1` with `WHY?` Open)

| Viewport | Scenario | `#whyHelperCard` Clearance Below `.hud-panel` | Overlaps (`Materials` / `.band-panel`) | Scrollbars (`Controls` / Page Horiz.) |
|---|---|---|---|---|
| `1280 × 720` | `CdS @ 550 nm` (`ATOMIC vs SOLID`) | `+31.94 px` (`whyTop=447.31`, `hudBottom=415.38`) | None (`false` / `false`) | None (`false` / `false`) |
| `1280 × 720` | `Si @ 550 nm` (`PUBLISHED DATA`, indirect caveat) | `+17.98 px` (`whyTop=433.36`, `hudBottom=415.38`) | None (`false` / `false`) | None (`false` / `false`) |
| `1366 × 768` | `Si @ 550 nm` (`PUBLISHED DATA`, indirect caveat) | `+2.30 px` (`whyTop=444.34`, `hudBottom=442.03`) | None (`false` / `false`) | None (`false` / `false`) |
| `1024 × 768` | `Si @ 550 nm` (`PUBLISHED DATA`, indirect caveat) | `+2.30 px` (`whyTop=444.34`, `hudBottom=442.03`) | None (`false` / `false`) | None (`false` / `false`) |
| `980 × 720` | `Si @ 550 nm` (1-col stacked `position: static`) | `+3.00 px` (`whyTop=452.16`, `hudBottom=449.16`) | None (`false` / `false`) | Page vertical scroll only (`false` horiz.) |

---

## Before / After Screenshots

Archived side-by-side inside [`screenshots/`](../../local_private/screenshots_archive/):

| Correction | Verification Case | Before M6A.1 | After M6A.1 |
|---|---|---|---|
| **#1 Crosshair Draw Order** | `GaN` Unavailable (`550 nm`, `PUBLISHED DATA`) | [`m6a_09_published_gan_unavailable.png`](../../local_private/screenshots_archive/m6a_09_published_gan_unavailable.png) | [`m6a1_01_gan_crosshair_after.png`](../../local_private/screenshots_archive/m6a1_01_gan_crosshair_after.png) |
| **#1 Crosshair Draw Order** | Custom `Eg = 2.34 eV` (`PUBLISHED DATA`) | [`m6a_17_published_custom_gap_234ev.png`](../../local_private/screenshots_archive/m6a_17_published_custom_gap_234ev.png) | [`m6a1_02_custom_crosshair_after.png`](../../local_private/screenshots_archive/m6a1_02_custom_crosshair_after.png) |
| **#2 Log Footnote Backing** | `Ge` (`550 nm`, `k ≤ 0` footnote over dashed cutoff) | [`m6a_06_published_ge.png`](../../local_private/screenshots_archive/m6a_06_published_ge.png) | [`m6a1_03_ge_footnote_after.png`](../../local_private/screenshots_archive/m6a1_03_ge_footnote_after.png) |
| **#2 Log Footnote Backing** | `SiO2` (`550 nm`, `k ≤ 0` footnote over IR feature) | [`m6a_10_published_sio2.png`](../../local_private/screenshots_archive/m6a_10_published_sio2.png) | [`m6a1_04_sio2_footnote_after.png`](../../local_private/screenshots_archive/m6a1_04_sio2_footnote_after.png) |
| **#2 Log Footnote Backing** | `Si` (`550 nm`, `< 10⁻⁸` floor footnote) | [`m6a_05_published_si.png`](../../local_private/screenshots_archive/m6a_05_published_si.png) | [`m6a1_05_si_footnote_after.png`](../../local_private/screenshots_archive/m6a1_05_si_footnote_after.png) |
| **#3 `Atomic vs. Solid` Labels** | `CdS @ 550 nm` (`1366×768`: `He I D3` vs `O2 γ`) | [`m6a_11_atomic_vs_solid.png`](../../local_private/screenshots_archive/m6a_11_atomic_vs_solid.png) | [`m6a1_06_atomic_550_1366x768_after.png`](../../local_private/screenshots_archive/m6a1_06_atomic_550_1366x768_after.png) |
| **#3 `Atomic vs. Solid` Labels** | `CdS @ 550 nm` (`1280×720`) | — | [`m6a1_07_atomic_550_1280x720_after.png`](../../local_private/screenshots_archive/m6a1_07_atomic_550_1280x720_after.png) |
| **#3 Out-of-Range Banner** | `CdS @ 1100 nm` (`1366×768` & `1280×720`) | [`m6a_13_atomic_outside_range_1100nm.png`](../../local_private/screenshots_archive/m6a_13_atomic_outside_range_1100nm.png) | [`m6a1_08_atomic_1100_1366x768_after.png`](../../local_private/screenshots_archive/m6a1_08_atomic_1100_1366x768_after.png), [`m6a1_09_atomic_1100_1280x720_after.png`](../../local_private/screenshots_archive/m6a1_09_atomic_1100_1280x720_after.png) |
| **#3 `Atomic vs. Solid` Labels** | `CdS @ 588 nm` (`1920×1080`) | [`m6a_12_atomic_he_d3_1920x1080.png`](../../local_private/screenshots_archive/m6a_12_atomic_he_d3_1920x1080.png) | [`m6a1_10_atomic_588_1920x1080_after.png`](../../local_private/screenshots_archive/m6a1_10_atomic_588_1920x1080_after.png) |
| **#4 `?force2d=1` `WHY?` Pos.** | `1280×720` (`CdS @ 550 nm` & `Si @ 550 nm`) | [`m6a_18_force2d_mode.png`](../../local_private/screenshots_archive/m6a_18_force2d_mode.png) | [`m6a1_11_force2d_why_cds_1280x720_after.png`](../../local_private/screenshots_archive/m6a1_11_force2d_why_cds_1280x720_after.png), [`m6a1_12_force2d_why_si_1280x720_after.png`](../../local_private/screenshots_archive/m6a1_12_force2d_why_si_1280x720_after.png) |
| **#4 `?force2d=1` `WHY?` Pos.** | `1366×768`, `1024×768`, `980×720` (`Si @ 550 nm`) | — | [`m6a1_13_force2d_why_si_1366x768_after.png`](../../local_private/screenshots_archive/m6a1_13_force2d_why_si_1366x768_after.png), [`m6a1_14_force2d_why_si_1024x768_after.png`](../../local_private/screenshots_archive/m6a1_14_force2d_why_si_1024x768_after.png), [`m6a1_15_force2d_why_si_980x720_after.png`](../../local_private/screenshots_archive/m6a1_15_force2d_why_si_980x720_after.png) |
