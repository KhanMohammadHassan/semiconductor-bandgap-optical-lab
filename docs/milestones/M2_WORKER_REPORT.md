# Milestone 2 Worker Report — Interactive Optical Workbench (`M2_WORKER_REPORT.md`)

**Task Identifier:** Milestone 2 — Interactive Optical Workbench  
**Objective:** Apply approved pre-Milestone-2 scientific/metadata refinements to Milestone 1, implement a local `ThreadingHTTPServer` backend (`server.py`), and deliver a dark-instrument HTML5/CSS3/Canvas interactive optical workbench (`static/`) connected exclusively to the authoritative Python physics engine.  
**Workspace:** `<repo-root>`

---

## A. Workspace Inspection

Before implementing Milestone 2, the existing Milestone 1 workspace was inspected:

* **Existing files:** [materials_db.py](../../materials_db.py), [physics_engine.py](../../physics_engine.py), [test_physics.py](../../test_physics.py), [M1_WORKER_REPORT.md](../../M1_WORKER_REPORT.md), and [project_context_handoff_package.md](../../project_context_handoff_package.md).
* **Python environment:** `Python 3.9.6` active via `python3` (`<local-user-path>`), using Python standard library only.
* **Milestone 1 baseline:** All 21 existing unit tests passed prior to Milestone 2 changes.

---

## B. Changes to Milestone 1

### 1. Material Metadata & Source URLs ([materials_db.py](../../materials_db.py))
* Preserved all seven approved ~300 K band-gap reference values unchanged (`sio2`: `9.00 eV`, `gan`: `3.44 eV`, `cds`: `2.42 eV`, `gap`: `2.26 eV`, `gaas`: `1.42 eV`, `si`: `1.12 eV`, `ge`: `0.66 eV`).
* Completed `crystal_structure` across all seven entries:
  * `sio2`: `Amorphous`
  * `gan`: `Hexagonal Wurtzite`
  * `cds`: `Hexagonal Wurtzite`
  * `gap`: `Cubic Zinc Blende`
  * `gaas`: `Cubic Zinc Blende`
  * `si`: `Diamond Cubic`
  * `ge`: `Diamond Cubic`
* Added `source_urls: Tuple[str, ...]` to `MaterialPreset` (serialized as a JSON list in `to_dict()`):
  * `sio2`: `()` (retained Sze & Ng and amorphous $\text{SiO}_2$ bibliography without inventing any URL).
  * `gan`: `https://www.ioffe.ru/SVA/NSM/Semicond/GaN/bandstr.html`
  * `cds`: `https://www.mdpi.com/2673-6497/6/4/61`
  * `gap`: `https://www.ioffe.ru/SVA/NSM/Semicond/GaP/basic.html`, `https://www.ioffe.ru/SVA/NSM/Semicond/GaP/bandstr.html`
  * `gaas`: `https://www.ioffe.ru/SVA/NSM/Semicond/GaAs/basic.html`, `https://www.ioffe.ru/SVA/NSM/Semicond/GaAs/bandstr.html`
  * `si`: `https://www.ioffe.ru/SVA/NSM/Semicond/Si/basic.html`, `https://www.ioffe.ru/SVA/NSM/Semicond/Si/bandstr.html`
  * `ge`: `https://www.ioffe.ru/SVA/NSM/Semicond/Ge/basic.html`, `https://www.ioffe.ru/SVA/NSM/Semicond/Ge/bandstr.html`
* Updated `source_verification_status` to note that crystal structures and URLs were supplied by the technical audit as selected project reference values (not universal constants) and were not fetched locally.

### 2. Spectral-Region Helper & Custom Domain Clipping ([physics_engine.py](../../physics_engine.py))
* Added `classify_spectral_region(wavelength_nm: float) -> str` using `_validate_positive_finite`:
  * `< 380.0 nm` $\to$ `"ultraviolet"`
  * `380.0 <= wavelength <= 750.0 nm` $\to$ `"visible"`
  * `> 750.0 nm` $\to$ `"infrared_swir"`
* Added `"spectral_region"` to `evaluate_photon()` and top-level `simulate_system()`.
* Added `_clip_interval()` in `calculate_spectral_ranges()` so `spectral_regions_nm` clips `ultraviolet`, `visible`, and `infrared_swir` against the caller's `[min_wavelength_nm, max_wavelength_nm]` domain and returns `None` when there is no positive-width intersection.
* Verified `energy_difference_ev = photon_ev - band_gap` remains signed and default `match_display_precision=False` remains strict.

### 3. Additional Unit Tests ([test_physics.py](../../test_physics.py))
* Updated `TestMaterialDatabase` to verify all seven `crystal_structure` values and `source_urls` lists.
* Added `test_spectral_region_classification_and_boundaries` and `test_custom_plotting_domain_clips_spectral_regions` (`400–600`, `300–1000`, `380–750` nm) plus signed `energy_difference_ev` assertions and invalid-input checks on `classify_spectral_region`.

---

## C. Backend Implementation ([server.py](../../server.py))

* **Architecture:** Python standard-library `http.server.ThreadingHTTPServer` bound strictly to `127.0.0.1` (default port `8000`, configurable via `--port` or `PORT`), with daemon worker threads, clean `Ctrl+C` (`KeyboardInterrupt`) shutdown, and explicit `EADDRINUSE` error guidance.
* **API Endpoints:**
  * `GET /api/health` $\to$ `200` `{"ok": true, "service": "semiconductor-optical-lab", "milestone": 2}`
  * `GET /api/materials` $\to$ `200` returning all seven presets via `list_materials()` and `to_dict()`.
  * `POST /api/simulate` $\to$ `200` supporting both preset (`material_id` + `selected_wavelength_nm`) and custom (`band_gap_ev` + `selected_wavelength_nm`) payloads, rejecting contradictory `material_id` + `band_gap_ev` pairs with `400`. Delegates exclusively to `get_material()` and `simulate_system()`.
* **Error Handling & Static Security:**
  * Structured JSON errors (`{"ok": false, "error": {"type": "...", "message": "..."}}`) for `400` (bad JSON, non-standard `NaN`/`Infinity`, missing/invalid/contradictory fields), `404` (unknown material or route), `405` (unsupported HTTP method with `Allow` header), and `500` (safe generic error without Python traceback leakage).
  * `resolve_static_file()` normalizes paths against `static/` via `Path.resolve().relative_to()`, rejecting traversal (`..`, backslashes, null bytes).

---

## D. Frontend Implementation (`static/`)

* **Files created:** [index.html](../../static/index.html), [style.css](../../static/style.css), [api.js](../../static/api.js), [renderers.js](../../static/renderers.js), [app.js](../../static/app.js).
* **Visual & Structural Layout:**
  * Dark graphite/obsidian precision-instrument aesthetic (`#0b0d10` / `#12161c`), monospaced tabular numeric readouts, zero emoji icons, zero tabs, zero external CDNs or fonts.
  * **Header:** Title, subtitle (*Semiconductor Light Absorption & Band-Gap Simulator*), and live backend status pill (`LOCAL ENGINE ONLINE` / `SIMULATING…` / `LOCAL ENGINE DISCONNECTED`).
  * **Upper-Left (`Instrument Controls` & Readouts):**
    * *Material / Band Gap ($E_g$):* 6 semiconductor wafer tiles (`GaN`, `CdS`, `GaP`, `GaAs`, `Si`, `Ge`) separated from the dashed `SiO2` Reference Insulator tile, plus custom $E_g$ slider/numeric input (`0.50–9.00 eV`, step `0.01 eV`).
    * *Incident Wavelength ($\lambda$):* Interactive slider (`200–2000 nm`, step `1 nm`) and numeric input, displaying backend-supplied $E_{\text{ph}}$ and `spectral_region`.
    * *Scientific Results:* Prominent transition-eligibility banner (`BAND-TO-BAND TRANSITION ENERGETICALLY ALLOWED` vs. `BELOW-GAP PHOTON — TRANSITION NOT ALLOWED`), 4-decimal cutoff $\lambda_c$, signed `Margin (E_ph - E_g)`, visible eligibility, and passive candidate identification (`Candidate match within the preset reference database: ...`).
  * **Upper-Right (`Energy-Band Diagram`, `#bandCanvas`):**
    * DPR-scaled HTML5 Canvas drawing $E_c$, $E_v$, $E_g$ bracket, incident photon wavepacket colored by backend `spectral_region`, upward $E_v \to E_c$ electron transition arrow when `absorption_eligible` is `true`, and straight-through unabsorbed trajectory (with static valence electron) when `false`.
    * Displays indirect-gap phonon-assistance disclosure for `GaP`, `Si`, `Ge` and reference-insulator disclosure for `SiO2`.
  * **Lower Full-Width (`Stacked Spectra`, `#spectrumCanvas`):**
    * Aligned **Incident Spectrum** (`200–2000 nm` split into UV, Visible rainbow, and IR/SWIR) directly above **Band-to-Band Absorption Eligibility** (spectral colors for $\lambda \le \lambda_c$, muted neutral slate for below-gap $\lambda > \lambda_c$).
    * Aligned selected-wavelength crosshair (`λ = ... nm`), vertical cutoff line (`λc = ... nm` to 4 decimal places), left/right off-scale indicators (e.g. `◀ λc = 137.7602 nm (below 200 nm domain)` for $\text{SiO}_2$), and mandatory scientific scope disclosures beneath the chart.

---

## E. Physics Integration

* All control interactions flow through `ApiClient.scheduleSimulation()` in [api.js](../../static/api.js) to `POST /api/simulate`, backed by [physics_engine.py](../../physics_engine.py).
* `ApiClient` enforces ~30 ms request throttling, `AbortController` cancellation of superseded in-flight fetches, and monotonically increasing `requestId` checks so stale responses cannot overwrite newer slider positions.
* **Zero physics equations exist in JavaScript:** Photon energy, cutoff wavelength, signed energy margin, `spectral_region`, `absorption_eligible`, spectral intervals, visible eligibility, and candidate matches are read exclusively from Python JSON responses. If the backend is unreachable, the UI displays `LOCAL ENGINE DISCONNECTED` rather than falling back to client-side calculations.

---

## F. Testing

### 1. Python Unit, API & Static-Asset Suite (`test_physics.py` + `test_server.py`)
* **Command:** `python3 -m unittest -v`
* **Tests executed:** 30 (`23` in `test_physics.py`, `7` in `test_server.py`)
* **Result:** **30 passed, 0 failed (`OK`)**
* **API & Static Coverage ([test_server.py](../../test_server.py)):**
  * `GET /api/health` and `GET /api/materials` (7 presets, updated crystal structures and `source_urls`).
  * `POST /api/simulate` for presets (`sio2`, `gan`, `cds`, `gaas`, `si`, `ge`), exact cutoff boundary, and custom $E_g$ (`2.34 eV` $\to$ `no_match`).
  * Error handling: malformed JSON (`400`), non-standard `NaN` (`400`), missing fields (`400`), unknown `material_id` (`404`), contradictory `material_id` + `band_gap_ev` (`400`), zero/negative physics inputs (`400`), unknown `/api/*` routes (`404`), wrong HTTP methods (`405`), and `/../physics_engine.py` path traversal (`404`).
  * Static serving (`/`, `/style.css`, `/api.js`, `/renderers.js`, `/app.js`) verified returning `200` with expected MIME types and zero `http://` or `https://` URLs.

### 2. Live Browser Integration Verification (`http://127.0.0.1:8000` at `1366×768`)
Verified via live browser automation against running `python3 server.py`:
* **Console errors:** `0` | **Network errors:** `0` | **Horizontal overflow:** `0 px` (`scrollWidth == 1366 px`).
* **Verified states & boundary cases:**
  * Initial CdS (`2.42 eV`, `550 nm`): $\lambda_c = 512.3314\text{ nm}$, $E_{\text{ph}} = 2.2543\text{ eV}$, Margin `-0.1657 eV`, `Partial visible range eligible`, below-gap state.
  * CdS at `620 nm`: $E_{\text{ph}} = 1.9997\text{ eV}$, Margin `-0.4203 eV`, below-gap photon passing straight through.
  * CdS at `420 nm`: $E_{\text{ph}} = 2.9519\text{ eV}$, Margin `+0.5319 eV`, upward electron transition animated.
  * GaAs (`1.42 eV`, `550 nm`): $\lambda_c = 873.1282\text{ nm}$, Margin `+0.8343 eV`, `Entire visible range eligible`.
  * Fused Silica (`9.00 eV`, `550 nm`): $\lambda_c = 137.7602\text{ nm}$, Margin `-6.7458 eV`, `No visible wavelengths eligible`, `REFERENCE INSULATOR`, left-edge off-scale spectrum indicator (`◀ λc = 137.7602 nm (below 200 nm domain)`).
  * Custom `2.34 eV` at `450 nm`: Mode `CUSTOM`, $\lambda_c = 529.8470\text{ nm}$, Margin `+0.4152 eV`, `No candidate match within ±0.05 eV tolerance.`
  * Rapid `#wavelengthSlider` sequence (`300 -> 450 -> 900 -> 1400 -> 680 nm`): Settled cleanly at `680.00 nm` ($E_{\text{ph}} = 1.8233\text{ eV}$, Margin `-0.5167 eV`) with zero stale overwrite.

---

## G. Visual Verification

Genuine `1366×768` screenshots captured from the live running application and saved in `screenshots/`:

1. **Initial application (CdS at 550 nm):** [01_initial_cds_550nm.png](../../screenshots/01_initial_cds_550nm.png) (lower spectrum view: [01b_initial_cds_spectrum.png](../../screenshots/01b_initial_cds_spectrum.png))
2. **CdS selection / below-gap photon (620 nm):** [02_cds_below_gap_620nm.png](../../screenshots/02_cds_below_gap_620nm.png)
3. **CdS absorption-eligible photon (420 nm):** [03_cds_eligible_420nm.png](../../screenshots/03_cds_eligible_420nm.png)
4. **GaAs selection (550 nm):** [04_gaas_550nm.png](../../screenshots/04_gaas_550nm.png)
5. **Fused Silica ($\text{SiO}_2$) selection with off-scale spectrum indicator:** [05_fused_silica_sio2_550nm.png](../../screenshots/05_fused_silica_sio2_550nm.png)
6. **Custom band-gap interaction (2.34 eV at 450 nm):** [06_custom_band_gap_2_34ev.png](../../screenshots/06_custom_band_gap_2_34ev.png)
7. **Rapid slider check settled at 680 nm (including lower spectrum bar):** [07_rapid_slider_settled_680nm.png](../../screenshots/07_rapid_slider_settled_680nm.png)

---

## H. Offline Verification

* **Static & local runtime checks performed:** Verified via `test_static_frontend_assets_served_locally_without_cdn` that `index.html`, `style.css`, `api.js`, `renderers.js`, and `app.js` contain zero `http://` or `https://` links (no external CDNs, remote fonts, or external APIs), and `server.py` binds exclusively to loopback `127.0.0.1`.
* **Unperformed check (stated explicitly):** The application was **not** tested with the macOS system network interface physically disconnected / Wi-Fi turned off.

---

## I. Issues and Deviations

1. **Vertical scrolling at `1366×768`:** At `1366×768`, `document.documentElement.scrollHeight` is `968 px` (`~200 px` taller than `768 px`). The header, Instrument Controls, Energy-Band Diagram, and Spectral panel header fit above the fold, while `#spectrumCanvas` (`y = 779–929 px`) and bottom disclosures require ~200 px of vertical scroll on `1366×768` screens (fitting without scroll at `1920×1080`).
2. **Material notes line clamping:** On the upper-left card, `.meta-note` uses a 2-line CSS clamp to preserve compact vertical height; full notes remain available in `/api/materials` and `materials_db.py`.
3. **Browser input stepping artifact during automated test:** In automated typing/step tests on `#wavelengthInput` (`step="0.01"`), a couple of automated browser steps entered `420.01` / `550.01` instead of `.00`, which the backend evaluated accurately (`420.01 nm -> 2.9519 eV`).
4. **Deviations from Milestone 2 specification:** None. All scope exclusions (Section 17) were strictly respected.

---

## J. Completion Status

**`M2 COMPLETE`**
