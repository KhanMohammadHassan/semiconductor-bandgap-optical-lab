# Milestone 5C Worker Report — Immersive Laboratory, Free Camera, Physical Props & Beginner UI (`M5C_WORKER_REPORT.md`)

**Task Identifier:** Milestone 5C — Immersive Laboratory, Free Camera (`OrbitControls`), 3D Evaluation Clipboard, Geometry Box, 3D Light Switch & Beginner UI Simplification  
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (Physics for Engineers, First Year Engineering, Xavier Institute of Engineering)  
**Workspace:** `<repo-root>`  
**Previous Milestone:** `M5B COMPLETE`  
**Status:** `M5C COMPLETE`

---

## 1. Protected Physics Core & Architecture Deviations

* **Preserved untouched:** [materials_db.py](../../materials_db.py), [physics_engine.py](../../physics_engine.py), [server.py](../../server.py), [static/api.js](../../static/api.js), [static/state.js](../../static/state.js), [static/controller.js](../../static/controller.js), and [static/scanner.js](../../static/scanner.js).
* **Deviations:** None to the protected backend or API contract. Note only that the supplied folder in the workspace is named `reference_assests/` (`xie_project_evaluation_sheet.png` and `rubrics glb 3d.glb`), and as directed, a dedicated low-poly A4 clipboard and sheet assembly was constructed rather than skinning the raw GLB (`~20k` triangles, position-only without UVs).

---

## 2. Four M5B Audit Defects Corrected (P0)

1. **Reduced Bloom & Emitter Brightness ([static/lab-scene.js](../../static/lab-scene.js), [static/textures.js](../../static/textures.js)):**
   * Adjusted `UnrealBloomPass` constructor arguments to `strength = 0.20`, `radius = 0.15`, `threshold = 1.35`.
   * Reduced beam shader `coreGain` (`incBeamMat: 1.04`, `transBeamMat: 0.96`), emitter face emissive (`1.48`), pilot jewel (`1.45`), overhead tungsten louver (`0.42`), ceramic `SiO2` holder (`0x8a93a2`, roughness `0.58`), brushed aluminium (`[132, 140, 152]`), and evaluation sheet paper reflectance (`0x76726a`, `roughness: 0.96`, `envMapIntensity: 0.0`).
   * Wavelength beam hues, wafer excitation aura, and detector aperture illumination bloom subtly without washing out white paper, ceramic docks, or metallic rails; `?nobloom=1` remains preserved.
2. **Back-Wall Plaque Text Fixed ([static/lab-scene.js](../../static/lab-scene.js), [static/textures.js](../../static/textures.js)):**
   * Expanded `facilitySignFrame` (`2.76 × 0.48`) and `facilitySignPlate` (`2.68 × 0.42`) using a `1024×176` `CanvasTexture` so the complete unclipped string **`XIE // OPTICAL RESEARCH FACILITY · BAND-GAP ABSORPTION BENCH`** renders cleanly inside its chamfered border.
3. **`OS-01` Secondary Axis Collision Removed ([static/renderers.js](../../static/renderers.js)):**
   * Removed the secondary `Energy (hc/λ)` reference-number row from the main spectrum canvas while keeping calibrated wavelength graduations (`200`–`2000 nm`), UV/Visible/Infrared headers, and full-precision `Eph` / `λc` inside `Details & Sources`.
4. **Audio Audibility & Master Limiter ([static/audio.js](../../static/audio.js)):**
   * Configured a protective `DynamicsCompressorNode` limiter (`threshold = -8 dB`, `knee = 5`, `ratio = 14`, `attack = 0.002 s`, `release = 0.11 s`) wired directly into `ctx.destination`.
   * Set master bus gain to **`0.42`** (within the `0.35–0.45` target) and raised cue synthesis envelopes (`0.20–0.48`) so MacBook Air speakers reproduce crisp latch, rail slide, lock thud, switch snap, relay clunk, lamp warm-up, wavelength detents, scanner ticks, and camera servo cues clearly without clipping. Zero autoplay and immediate mute cancellation (`setEnabled(false)`) preserved cleanly.

---

## 3. Physical Stage 3 Power Panel & 3-Stage Lamp Audio

* **Module:** [static/power-panel.js](../../static/power-panel.js), wired through [static/portal.js](../../static/portal.js), [static/portal.css](../../static/portal.css), and [static/index.html](../../static/index.html).
* **3D Assembly & Lifecycle:** Builds a brushed stainless-steel faceplate (`1024×576` anisotropic grain + engraved `LIGHT SOURCE // LS-01` banner + `ON`/`OFF` decals), four recessed corner hex bolts, industrial bat-handle toggle switch casting real directional shadows, and a recessed brass-bezel pilot glass dome enclosing a glowing coiled tungsten filament (`TubeGeometry` curve). Disposes its WebGL context immediately on `revealWorkbench()` / `returnToPortal()`, and switches cleanly to a styled metallic CSS 3D fallback (`#powerSwitchCssFallback`) when `?force2d=1` or WebGL is disabled.
* **Synchronized Warm-Up & Audio Sequence:**
  1. **0–80 ms:** Mechanical toggle flips `OFF -> ON` (`power-switch-snap` metallic spring snap).
  2. **~45–90 ms:** Solenoid relay clunk (`power-relay` low-frequency damped punch) and `LIGHT SOURCE: RELAY ENGAGED` status update.
  3. **~110–650 ms:** Tungsten filament glows thermally from deep red-amber to warm white while synthesized `100 Hz` + harmonic ballast warm-up swells and fades cleanly to silence (`LIGHT SOURCE: WARMING TUNGSTEN FILAMENT` -> `LIGHT SOURCE: ON — INITIALIZING OPTICAL BENCH` -> workbench reveal).

---

## 4. Camera Architecture (`FREE VIEW` & `SHEET VIEW`) & Constraints

* **Local Vendor Controls:** Vendored official Three.js `0.187.0` `OrbitControls.js` (`40,918` B) locally at `static/vendor/three/addons/controls/OrbitControls.js` under MIT license (`static/vendor/three/LICENSE`) mapped via local importmap; verified zero CDN dependencies.
* **Camera Modes (`BENCH VIEW`, `SPECIMEN VIEW`, `OPTICAL PATH VIEW`, `FREE VIEW`, `SHEET VIEW`):**
  * **Fixed Presets:** Selecting `BENCH`, `SPECIMEN`, or `OPTICAL PATH` immediately sets `controls.enabled = false` and smoothly interpolates `camPos` and `camTarget`.
  * **`FREE VIEW`:** Captures current camera position/target and enables damped `OrbitControls` (`enableDamping = true`, `dampingFactor = 0.075`, `minDistance = 0.65`, `maxDistance = 5.6`, `maxPolarAngle = 0.47 * Math.PI`, `minPolarAngle = 0.06 * Math.PI`).
  * **Room & Equipment Bounds (`clampFreeCameraBounds`):** Clamps `controls.target` (`x ∈ [-3.9, 3.9]`, `y ∈ [-0.22, 1.55]`, `z ∈ [-1.85, 1.55]`), keeps `camera.position` inside walls (`x ∈ [-5.35, 5.35]`, `z ∈ [-2.15, 5.85]`, `y ≤ 2.75`), above the epoxy desk (`minY = -0.05`) and breadboard deck (`minY = 0.24`), and enforces radial exclusion (`>= 0.54` units) around `SAMPLE CHAMBER // SC-01`.
  * **Raycaster Drag Safety:** Tracks pointer-down screen position and suppresses object-click selection whenever drag distance exceeds `5` CSS pixels (`pointerDragged`).
  * **`SHEET VIEW` & Restore:** Clicking the desk clipboard or `SHEET VIEW` saves `{ key, pos, target }` (including exact Free View pose), smoothly frames the A4 paper upright in 3D, surfaces `VIEW HIGH-RES SHEET` & `← BACK TO LAB` (`#sheetViewControls`) + high-res modal overlay (`#sheetModalOverlay`, `Escape` support), and `exitSheetView()` restores the prior preset or exact Free View coordinates cleanly.

---

## 5. Physical Desk Props, A4 Evaluation Sheet & Laboratory Details

1. **Source Texture Upscaling:** Upscaled `reference_assests/xie_project_evaluation_sheet.png` (`1040×1456`) via Pillow LANCZOS resampling onto an exact A4 proportion canvas at **`1536×2172`** saved locally as `static/assets/xie_project_evaluation_sheet_a4.png` (fitted `1536×2150`, offset `(0, 11)` — zero text/border cropping, zero aspect distortion).
2. **Preserved Original `10/10` Entries:** Confirmed visibly on both 3D `SHEET VIEW` and high-res modal: `Xavier Institute of Engineering`, `[Student Name — Original Local Copy]`, `Every second`, `5/5`, `3/3`, `2/2`, `10/10`, `[Faculty Signature — Original Local Copy]`, and `PO1–PO11`.
3. **3D Clipboard & A4 Sheet Mesh (`clipboardGroup` at foreground-right desk `x = 3.26, y = -0.34, z = 0.68`):** Dark brushed base board with chamfered edges, sprung steel top clip with cylindrical hinge pin + brass rivets placed clear of header logo, subtle backing paper slab, and `PlaneGeometry(0.42, 0.594, 14, 18)` (`504` triangles) with planar UVs and gentle bottom-right corner curl.
4. **Indian Engineering Student Geometry Box (`geometryBoxGroup` at foreground-left desk `x = -3.30, y = -0.34, z = 0.70`):** Brushed navy-slate metal tray (`#1e2c42`) with interior compartments, brass hinges, clickable hinged embossed lid (`MATHEMATICAL INSTRUMENTS // XIE FE-1BSC2L`), **15 cm stainless metric ruler** (`1024×160` etched mm scale), **45° translucent acrylic set square** (`ExtrudeGeometry` hollow triangle), **metallic engineering compass/divider**, and **hexagonal wooden pencil** with ferrule, eraser, cedar cone, and graphite point.
5. **Additional Laboratory Props (`Section 8`, completely clear of optical path):**
   * Laminated `FE LAB BENCH NOTES // FORMULAS` reference card next to geometry box.
   * Slotted anodized **M6 Allen-key rack** with 5 graduated hex keys (`(-2.72, -0.34, -0.18)`).
   * Dark-frame tinted **optical safety glasses** near `LAMP PSU // PS-24V`.
   * Back wall vertical electrical conduit + junction box, desk rear cable grommets, `CAUTION // OPTICAL PATH ENCLOSURE` safety sign, rear calibration fluid glass bottles (`amber`/`cobalt`), and `OPTICS WIPES // LENS CLEAN` dispenser box atop the rear cabinet.

---

## 6. Beginner-Friendly Main UI Refinement (`Section 12`)

* Replaced technical panel IDs on the 2D workbench with **`Energy Bands`** and **`Light Spectrum`** (retaining `SAMPLE CHAMBER // SC-01`, `WHITE LIGHT SOURCE // LS-01`, etc., engraved on 3D metal nameplates).
* Simplified specimen buttons (`Materials` / `Reference`) to compact two-line buttons (`Formula + eV`, `Direct` / `Indirect` / `Glass Reference`) without 2D serial codes.
* Simplified main readouts (`Band Gap: 2.42 eV`, `Cutoff: 512.3 nm`, `Photon Energy: 2.25 eV`) and removed four-decimal repetition and the canvas banner inside `Energy Bands`.
* Consolidated repeated status callouts into **one plain verdict + one-sentence beginner explanation** below the sliders (`ENOUGH ENERGY — ABSORPTION ALLOWED` / `NOT ENOUGH ENERGY — PASSES THROUGH`) while making `#beamPathBadge` show strictly wavelength + path (`550 nm · Reaches detector`).
* Relabeled the reference drawer **`Details & Sources`** and kept full 4-decimal calculation values (`Eg`, `λc`, `Eph`, `Δ = Eph - Eg`), visible eligibility, candidate matching, scientific assumptions, and source citations inside it.

---

## 7. Automated & Live Browser Verification Results

### 7.1 Unit Tests, JS Checks & Offline Audio Checks
* **`node --check static/*.js`:** Exited `0` across all frontend modules including `power-panel.js`, `lab-scene.js`, `audio.js`, `app.js`, and vendored `OrbitControls.js`.
* **`python3 -m unittest -v`:** **`32/32` OK in `0.535 s`**, verifying Python physics engine + local static serving of all M5C routes (`/power-panel.js`, `/vendor/three/addons/controls/OrbitControls.js`, `/assets/xie_project_evaluation_sheet_a4.png`) with zero `http://`/`https://` strings.
* **Mocked Web Audio Verification (`M5C_AUDIO_CHECK_OK`):** Verified zero context creation before user click, `masterGain: 0.42`, `DynamicsCompressorNode` (`threshold: -8 dB`, `ratio: 14`), 3-stage `playPowerSwitch()` delays (`45 ms`, `110 ms`), and immediate voice cancellation + context suspension on mute.

### 7.2 Live Browser Verification (`http://127.0.0.1:8000`) & Regression
Verified in live headless Chromium across three structured passes (`1366×768`, `1280×720`, `1920×1080`, `?nobloom=1`, `?force2d=1`):
* **Errors & Offline Network:** `0` `console.error`/`pageerror` events across all runs; `0` non-local HTTP requests (`41/41`–`50/50` local HTTP `200 OK`).
* **Camera, Props & UI Layout:** Confirmed Stage 3 3D power panel OFF -> warming -> activated flow, Stage 3 CSS fallback (`?force2d=1`), synced `AUDIO: ON` / `AUDIO: OFF` states, `BENCH`, `SPECIMEN`, `OPTICAL PATH`, `FREE VIEW` (orbit/pan/zoom + `>5px` drag click suppression), and `SHEET VIEW` (`BACK TO LAB` restore + modal `10/10` inspection), plus zero header clipping/overflow at `1280×720` (`header: 34 px`), `1366×768` (`header: 33.5 px`), and `1920×1080` (`header: 42.55 px`).
* **Scientific Regression (`6/6 PASS` matching backend):**
  * `CdS @ 420 nm`: `ENOUGH ENERGY — ABSORPTION ALLOWED` (`2.42 eV`, `512.3 nm`, `2.95 eV`)
  * `CdS @ 620 nm`: `NOT ENOUGH ENERGY — PASSES THROUGH` (`2.42 eV`, `512.3 nm`, `2.00 eV`)
  * `GaAs @ 550 nm`: `ENOUGH ENERGY — ABSORPTION ALLOWED` (`1.42 eV`, `873.1 nm`, `2.25 eV`)
  * `Si @ 550 nm`: `ENOUGH ENERGY — ABSORPTION ALLOWED` (`1.12 eV`, `1107.0 nm`, `2.25 eV`)
  * `SiO2 @ 550 nm`: `NOT ENOUGH ENERGY — PASSES THROUGH` (`9.00 eV`, `137.8 nm`, `2.25 eV`)
  * `Ge @ 200 nm`: `ENOUGH ENERGY — ABSORPTION ALLOWED` (`0.66 eV`, `1878.5 nm`, `6.20 eV`), with `Details & Sources` showing `Eg = 0.6600 eV`, `λc = 1878.5485 nm`, `Eph = 6.1992 eV (Δ = +5.5392 eV)`.
* **Performance & Process Hygiene:** Total low-poly bench + props frame smoothly without WebGL degradation; `server.py` daemon stopped cleanly (`pgrep -f "server.py"` returned `NO_STRAY_SERVER`).

### 7.3 Archived Screenshots ([screenshots/](../../screenshots/))
All 17 screenshots were visually inspected via `read_file` and archived locally:
* [m5c_01_darkroom_bench_simplified_ui.png](../../screenshots/m5c_01_darkroom_bench_simplified_ui.png) — Updated darkroom, complete plaque, reduced bloom & beginner UI (`1366×768`)
* [m5c_02_switch_off_3d.png](../../screenshots/m5c_02_switch_off_3d.png) — Physical Stage 3 `LIGHT SOURCE // LS-01` switch OFF with cast shadow
* [m5c_03_switch_warming_3d.png](../../screenshots/m5c_03_switch_warming_3d.png) — Physical 3D switch ON with warming coiled tungsten filament
* [m5c_04_switch_activated_3d.png](../../screenshots/m5c_04_switch_activated_3d.png) — Physical 3D switch activated (`INITIALIZING OPTICAL BENCH`)
* [m5c_05_geometry_box_closeup.png](../../screenshots/m5c_05_geometry_box_closeup.png) — `FREE VIEW` close-up of Geometry Box (lid, ruler, set square, compass, pencil, formula card, Allen keys, safety glasses)
* [m5c_06_clipboard_on_desk_3d.png](../../screenshots/m5c_06_clipboard_on_desk_3d.png) — 3D evaluation clipboard positioned on foreground-right desk (`FREE VIEW`)
* [m5c_07_sheet_view_3d.png](../../screenshots/m5c_07_sheet_view_3d.png) — 3D `SHEET VIEW` showing sharp, unwashed evaluation sheet & `10/10` marks
* [m5c_08_sheet_modal_10_10.png](../../screenshots/m5c_08_sheet_modal_10_10.png) — High-resolution 2D sheet viewer modal (`5/5`, `3/3`, `2/2`, `10/10`, `Every second`, `[Faculty Signature — Original Local Copy]`)
* [m5c_09_specimen_view.png](../../screenshots/m5c_09_specimen_view.png) — `SPECIMEN VIEW` framing `SAMPLE CHAMBER // SC-01`
* [m5c_10_optical_path_420nm.png](../../screenshots/m5c_10_optical_path_420nm.png) — `OPTICAL PATH VIEW` (`CdS` 420 nm violet absorbed + consolidated verdict)
* [m5c_11_workbench_audio_on.png](../../screenshots/m5c_11_workbench_audio_on.png) — Workbench with synchronized `AUDIO: ON`
* [m5c_12_workbench_audio_muted.png](../../screenshots/m5c_12_workbench_audio_muted.png) — Workbench with muted `AUDIO: OFF`
* [m5c_13_nobloom_comparison.png](../../screenshots/m5c_13_nobloom_comparison.png) — `?nobloom=1` comparison (`1366×768`)
* [m5c_14_viewport_1280x720.png](../../screenshots/m5c_14_viewport_1280x720.png) — Responsive desktop `1280×720`
* [m5c_15_viewport_1920x1080.png](../../screenshots/m5c_15_viewport_1920x1080.png) — Responsive Full HD `1920×1080`
* [m5c_16_force2d_switch_fallback.png](../../screenshots/m5c_16_force2d_switch_fallback.png) — `?force2d=1` Stage 3 CSS metallic switch fallback
* [m5c_17_force2d_workbench.png](../../screenshots/m5c_17_force2d_workbench.png) — `?force2d=1` Stage 4 2D workbench mode

## 8. Remaining Issues / Notes

* Headless browser tooling checks captured still PNG checkpoints at every interaction stage; no standalone `.mp4`/`.webm` video recorder binary was invoked during verification, though continuous `FREE VIEW` orbit/pan/zoom and animated Stage 3 warm-up frames were exercised directly live.
* Physical acoustic loudness on hardware speakers was verified programmatically via bus gain (`0.42`), limiter parameters (`-8 dB / 14:1`), and cue envelope math (`AUDIO_UNIT_CHECKS_OK`); subjective physical room loudness should be confirmed directly by the user on MacBook Air speakers.
