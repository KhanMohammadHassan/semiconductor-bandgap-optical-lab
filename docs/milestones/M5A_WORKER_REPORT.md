# Milestone 5A Worker Report — Physical 3D Optical Laboratory (`M5A_WORKER_REPORT.md`)

**Task Identifier:** Milestone 5A — Physical 3D Optical Laboratory (Visual Reset, Three.js Integration & Scientific Workbench Preservation)  
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (Physics for Engineers, First Year Engineering, Xavier Institute of Engineering)  
**Workspace:** `<repo-root>`  
**Previous Milestone:** `M4A COMPLETE`

---

## 1. Workspace Inspection

Inspected the restored M4A project baseline and external visual design review notes prior to implementation:
* **Protected backend & core state modules (preserved untouched):**
  * [materials_db.py](../../materials_db.py)
  * [physics_engine.py](../../physics_engine.py)
  * [server.py](../../server.py)
  * [static/api.js](../../static/api.js)
  * [static/state.js](../../static/state.js)
  * [static/controller.js](../../static/controller.js)
  * [static/scanner.js](../../static/scanner.js)
* **Frontend & test files modified or added:**
  * New: [static/textures.js](../../static/textures.js), [static/lab-scene.js](../../static/lab-scene.js), [static/lab-scene.css](../../static/lab-scene.css), [static/lab-scene-prototype.html](../../static/lab-scene-prototype.html), and self-hosted Three.js modules under `static/vendor/three/`.
  * Updated: [static/index.html](../../static/index.html), [static/style.css](../../static/style.css), [static/app.js](../../static/app.js), [static/renderers.js](../../static/renderers.js), [static/portal.js](../../static/portal.js), [static/portal.css](../../static/portal.css), [test_server.py](../../test_server.py).
* **Baseline unit tests:** `python3 -m unittest -v` passed `31/31` before M5A edits.
* **Environment:** `Python 3.9.6`, `Pillow`, `Node v26.13.1`, `npm 11.20.0`.

---

## 2. Three.js Version & Vendor Structure

Obtained pinned Three.js **`0.187.0`** (`REVISION = '187'`) via `npm pack three@0.187.0` and vendored the exact runtime ES modules needed offline under `static/vendor/three/`:

```text
static/vendor/three/
├── three.module.js                           (658,900 B)
├── three.core.js                             (1,474,799 B; imported by ./three.core.js in three.module.js)
├── LICENSE                                   (1,081 B; MIT License)
└── addons/
    ├── environments/
    │   └── RoomEnvironment.js                (4,960 B; imports 'three')
    └── geometries/
        └── RoundedBoxGeometry.js             (6,470 B; imports 'three')
```

Notice that in Three.js `0.187.0`, `three.module.js` imports `'./three.core.js'`, and `RoomEnvironment.js` / `RoundedBoxGeometry.js` import bare `'three'`. A local `<script type="importmap">` in both [static/lab-scene-prototype.html](../../static/lab-scene-prototype.html) and [static/index.html](../../static/index.html) maps:
* `"three": "/vendor/three/three.module.js"`
* `"three/addons/": "/vendor/three/addons/"`

Runtime requires zero Node.js processes and zero CDN/external network access (`python3 server.py` only).

---

## 3. Licence Information

* **Three.js (`0.187.0`):** MIT License (`Copyright © 2010-2026 three.js authors`), preserved verbatim at [static/vendor/three/LICENSE](../../static/vendor/three/LICENSE) and served locally at `/vendor/three/LICENSE`.
* **`ascii-magic-art`:** MIT License preserved verbatim at [static/vendor/ascii-magic-art/LICENSE](../../static/vendor/ascii-magic-art/LICENSE).

---

## 4. Standalone Prototype & Visual Gate Screenshots

Before modifying the main application, [static/lab-scene-prototype.html](../../static/lab-scene-prototype.html) was built and verified in headless Chromium at `1366×768` (`0` console errors, `6` local HTTP `200` requests, `0` external requests):

* [screenshots/m5a_proto_01_cds_420nm_absorbed.png](../../screenshots/m5a_proto_01_cds_420nm_absorbed.png) — `420 nm · CdS (SP-CDS-242 · 2.42 eV)`: blue beam strikes wafer and terminates with absorption glow; downstream optical path dark.
* [screenshots/m5a_proto_03_cds_620nm_transmitted.png](../../screenshots/m5a_proto_03_cds_620nm_transmitted.png) — `620 nm · CdS (SP-CDS-242 · 2.42 eV)`: orange beam passes through wafer into `OPTICAL DETECTOR // DT-01`.
* [screenshots/m5a_proto_02_sio2_550nm_transmitted.png](../../screenshots/m5a_proto_02_sio2_550nm_transmitted.png) — `550 nm · Fused Silica (REF-SIO2-900 · 9.00 eV)`: green beam transmits cleanly through transparent silica wafer into detector.

**Refinements carried from prototype visual audit into `lab-scene.js`:**
1. Replaced the prototype's solid opaque sample block with an **open circular aperture carrier frame** + brass/steel bezel ring so the circular crystal face (`CdS`, `Si`, `SiO2`, etc.) remains directly visible inside `SAMPLE CHAMBER // SC-01`.
2. Implemented true **rack-to-chamber mechanical wafer swapping** where the active cartridge vacates its illuminated foreground dock bay and slides along dual steel guide rods into the chamber.
3. Pulled `bench` and `optical` camera positions slightly back so the entire breadboard and engraved `XIE OPTICS BENCH // M6-300K` front nameplate stay unclipped.

---

## 5. Final Scene Architecture

[static/lab-scene.js](../../static/lab-scene.js) owns all Three.js rendering, camera presets, lighting, optical beam updates, Raycaster interaction, resize handling, and cleanup independently of physics math:
* Receives authoritative simulation payloads strictly via `setSimulationState(sim, inputs)` from [static/app.js](../../static/app.js).
* Zero physics calculations (`Eph`, `λc`, eligibility) occur in 3D scene code.
* Exports `createLabScene(...)`, `checkWebGLSupport()`, and `isForce2dRequested()`.

---

## 6. 3D Objects Implemented

1. **M6 Anodized Optical Breadboard (`4.85 × 0.16 × 2.55` units):** Beveled anodized slab (`RoundedBoxGeometry`), brushed aluminium perimeter T-rails, 4 vibration-isolation elastomer/steel legs over a matte laboratory table deck, front `XIE OPTICS BENCH // M6-300K` plaque, and 16 instanced hex socket-head cap bolts fastening the rail and mounts.
2. **Dovetail Optical Track:** Continuous brushed-graphite track with twin machined-steel guide rods linking the Light Source, Collimator, Specimen Chamber, and Detector.
3. **`WHITE LIGHT SOURCE // LS-01`:** Post-mounted beveled graphite chassis with 7 milled brushed-aluminium heat-sink fins, lathe-turned multi-stepped aluminium emitter barrel (`LatheGeometry`), knurled focusing collar, glowing tungsten emitter window, amber pilot jewel, and engraved nameplate.
4. **Collimating Aperture / Focusing Lens:** Machined ring mount on a collared optical post holding a clear refractive optical lens and brass inner retaining ring along the beam axis.
5. **`SAMPLE CHAMBER // SC-01`:** Chamfered black-anodized plinth, 4 corner machined steel pillars, smoked-glass rear protective shroud, knurled top locking micrometer knob, engraved nameplate, and twin steel guide rods extending forward to the sample rack.
6. **Seven Interactive Physical Specimen Cartridges + Custom Holder:**
   * Six semiconductors (`SP-GAN-344`, `SP-CDS-242`, `SP-GAP-226`, `SP-GAAS-142`, `SP-SI-112`, `SP-GE-066`) docked along a brushed-anodized front tray, each with a distinct circular crystal finish, open-aperture copper retaining ring, engraved formula/eV dock nameplate, and active dock status LED.
   * Separated reference insulator (`REF-SIO2-900` — Fused Silica) mounted on an elevated white alumina ceramic isolation dock with translucent icy quartz optical disc.
   * Dedicated charcoal-steel `Custom Calibration` cartridge rendered only in custom `Eg` mode.
7. **`OPTICAL DETECTOR // DT-01`:** Stepped lathe-turned collection hood (`LatheGeometry`), graphite spectrometer chassis, schematic aperture target face & illuminated rim ring (responsive only to non-absorbed transmitted beam arrival — zero fabricated intensity or `%` readouts), engraved nameplate, and swept armored cable (`TubeGeometry` along `CatmullRomCurve3`).
8. **Dynamic Optical Beam Assembly:** Inner high-clarity optical core cylinder + soft additive outer halo envelope + subtle traveling pulse rings + wafer front-face excitation aura ring when `absorption_eligible === true`.

---

## 7. Lighting & Material Strategy

* **Image-Based Lighting (IBL):** Self-hosted `RoomEnvironment` baked once through `THREE.PMREMGenerator` (`scene.environmentIntensity = 0.68`) for realistic specular falloff across brushed aluminium, machined steel, wafers, and smoked glass.
* **Direct Lights:**
  * Warm tungsten `2900 K` directional key light (`0xffdcb0`, intensity `2.55`) casting `1024×1024` `PCFSoftShadowMap` shadows.
  * Muted industrial blue fill light (`0x5b89be`, intensity `1.18`).
  * Subtle rear cool-silver rim light (`0xd9e3f0`, intensity `0.65`) and neutral-cool hemisphere bounce (`0x88a1bd` / `0x0b0e14`, intensity `0.34`).
  * Local `PointLight` spill at emitter nozzle (`0xffcf88`) and wafer impact zone (`beamPoint`, color-synced to wavelength).
* **Rendering Pipeline:** `ACESFilmicToneMapping` (`exposure: 1.12`), `SRGBColorSpace`, dark studio `FogExp2(0x090c11, 0.044)`.

---

## 8. Procedural Textures ([static/textures.js](../../static/textures.js))

All surface maps are generated once locally on HTML5 offscreen canvases (`CanvasTexture`) with anisotropy enabled and tracked for clean `.dispose()`:
* **M6 Optical Breadboard:** Tiled (`14×8`) bead-blasted dark anodized aluminium color, roughness, and bump maps with countersunk chamfer rings and internal M6 helical bore detail.
* **Brushed Aluminium, Brushed Graphite, & Machined Steel:** Directional seeded hairline albedo, roughness, and bump maps.
* **Knurled Steel & Technical Polymer:** Diamond cross-knurl bump/roughness maps for micrometer actuators and micro-stippled polymer for vibration-isolation legs/cables.
* **Engraved Hardware Nameplates:** Crisp monochrome/amber metallic plaques generated per assembly and cartridge (`createNameplateMaterial`).
* **7 Distinct Wafer Finishes:** Translucent clear quartz (`sio2`), sapphire-pale epi (`gan`), cadmium yellow-amber crystal (`cds`), translucent orange-amber (`gap`), mirror gunmetal (`gaas`), mirror steel-blue (`si`), and deep charcoal-silver (`ge`).

---

## 9. Camera & Interaction Design

* **Three Smoothly Damped Camera Presets:**
  * `BENCH VIEW` (`bench`): Three-quarter overview showing breadboard, lamp, collimator, chamber, 7-wafer magazine, beam, and detector.
  * `SPECIMEN VIEW` (`specimen`): Close-up framing of `SAMPLE CHAMBER // SC-01`, open wafer window, twin guide rails, and front wafer rack.
  * `OPTICAL PATH VIEW` (`optical`): Slightly elevated broadside composition highlighting full emitter-to-detector optical beam alignment.
* **Restrained Pointer Parallax:** Subtle camera offset (`±0.15` X, `±0.07` Y) when hovering over `#labSceneStage`; suppressed automatically under `prefers-reduced-motion: reduce`.
* **Three.js `Raycaster`:** Hovering highlights equipment/wafers in `#sceneHoverPrompt`; clicking any 3D specimen cartridge or dock bay invokes `controller.selectMaterial(materialId)` through [static/app.js](../../static/app.js); clicking the lamp, chamber, or detector smoothly selects the corresponding camera view (`optical` or `specimen`).
* **Accessible HTML Mirrors:** All 7 wafers, sliders, numeric inputs, scanner buttons, drawer, and camera preset buttons remain keyboard- and button-operable in HTML.

---

## 10. HTML/Canvas Integration ([static/index.html](../../static/index.html), [static/lab-scene.css](../../static/lab-scene.css), [static/style.css](../../static/style.css), [static/renderers.js](../../static/renderers.js))

* **3D Layout (`mode-3d`):**
  * Left column hosts the recessed 3D Optical Workbench Viewport (`#benchViewportBezel`) directly above the compact gunmetal Front Console Control Apron (`controls-panel`) housing the 6+1 horizontal cartridge selector keys, side-by-side `Band Gap (Eg)` & `Wavelength Vernier (λ)` tracks, and inline outcome strip.
  * Right column hosts the vertical Dual-Analyzer Instrument Rack:
    * Upper recessed window: **`ENERGY BAND ANALYZER // EB-01`** (`#bandCanvas`).
    * Lower recessed window: **`OPTICAL SPECTRUM ANALYZER // OS-01`** (`#spectrumCanvas` + 1-line `AUTO SCANNER`).
* **Vernier Tick Calibration Fix:** Replaced equal-flex spacing on `.vernier-ticks` in [static/style.css](../../static/style.css) with proportional track ratios (`200`, `380` `10%`, `550` `19.44%`, `750` `30.56%`, `1100` `50%`, `1500` `72.22%`, `2000`) aligned to slider thumb travel.
* **Narrow-Canvas Legibility Fix ([static/renderers.js](../../static/renderers.js)):** Added width-aware compact layout rules for `EB-01` (`arrowX` left shift when absorbed, separated `"No band-to-band transition"` & `"Passes through"` when below gap) and `OS-01` (`UV` / `Visible` / `IR / SWIR` top labels) so zero canvas labels overlap inside `586 px` bezels.
* **Beginner-Friendly Primary Outcome Text:** Updated primary status banner copy to `"ENOUGH ENERGY — ABSORPTION ALLOWED"` and `"NOT ENOUGH ENERGY — PASSES THROUGH"`, while keeping full scientific disclaimers in `Model & Sources` and canvas footers.

---

## 11. ASCII Portal Colour Treatment & Stage 3 Switch ([static/portal.js](../../static/portal.js), [static/portal.css](../../static/portal.css))

* **Harbour Gateway Mumbai Colour Grading:** Instead of disabling `mono: true` blindly or modifying vendored `ascii-magic-art` files, [static/portal.js](../../static/portal.js) builds a shallow colour-graded module wrapper (`buildGradedPieceModule`) mapping the native `meta.palette` through `gradeLabHex()` into **warm tungsten amber**, **muted harbour slate blue**, and **cool brushed silver** over `#07090c`, while calling `play(asciiPre, gradedMod, { still: reduced, look: { look: "ascii", mono: false, gamma: 0.74, lift: true } })`.
* **Preserved Mechanics:** Full gateway zoom transition, Mac/non-Mac scroll accumulation, `Enter`/`Space`, `Skip to Lab`, `← PORTAL`, cleanup `stopAscii`, and reduced-motion static support remain intact.
* **Stage 3 Warm-Metal Power Switch ([static/portal.css](../../static/portal.css)):** Brushed dark gunmetal chassis with restrained warm-amber illumination (`#f2bc66` lever and amber pilot indicator dot) when powered ON.

---

## 12. WebGL Fallback Verification (`?force2d=1`)

* `checkWebGLSupport()` checks both `?force2d=1` and disposable `<canvas>` WebGL2/WebGL1 context acquisition; `createLabScene()` also wraps `WebGLRenderer` creation in `try / catch` and handles `webglcontextlost`.
* When WebGL is disabled or forced (`http://127.0.0.1:8000/?force2d=1`), [static/app.js](../../static/app.js) switches `#opticalWorkbench` from `.mode-3d` to `.mode-2d`, reveals `#fallbackStatusBanner` (`"2D fallback active (?force2d=1 parameter set)."`), hides `#benchViewportBezel` and camera buttons, and dissolves `.bench-column`/`.analyzer-column` wrappers via `display: contents` so the complete M4A 2D workbench renders cleanly with `112 px` `.spectrum-stage` and zero overflow/clipping at `1366×768`.

---

## 13. Offline Verification

* **HTTP/Browser Network Audit:** Verified `50/50` requests (`?force2d=1` session) and `26/26` requests (initial 3D load) all resolved `200 OK` exclusively from `http://127.0.0.1:8000` with **`0` external network requests**, zero CDN scripts/styles, and zero remote fonts or textures.
* **Server Static Test Audit:** `test_static_frontend_assets_served_locally_without_cdn` and `test_vendored_three_assets_served_locally` assert HTTP `200`, valid MIME types, and absence of `http://` / `https://` strings across all first-party HTML, CSS, and JS files.
* **OS-Level Wi-Fi-Off Limitation:** Hardware Wi-Fi interface toggling was not performed from automated tests; offline readiness was verified strictly via local browser network audit (`127.0.0.1:8000`) and automated string/origin checks.

---

## 14. Tests, Scientific Checks & Multi-Viewport Results

### A. Automated Test Suite (`python3 -m unittest -v`)
Executed after final edits (`Ran 32 tests in 0.533s` -> **`OK`**):
* `test_physics.py`: `23/23` OK (physical constants, band gaps, cutoff edge cases, off-scale ranges, candidate matching, invalid inputs).
* `test_server.py`: `9/9` OK (`/api/health`, `/api/materials`, `/api/simulate` validation & error codes, local serving of all M5A HTML/CSS/JS modules including `lab-scene-prototype.html`, `textures.js`, `lab-scene.js`, `lab-scene.css`, `ascii-magic-art`, and `vendor/three/*`).
* JS syntax validation: `node --check` passed cleanly on `textures.js`, `lab-scene.js`, `portal.js`, `renderers.js`, and `app.js`.

### B. Live Browser Scientific & Interactive Verification (`1366×768`, `0` Console Errors)
* **CdS (`2.42 eV`) at `550 nm`:** `"NOT ENOUGH ENERGY — PASSES THROUGH"`, `λc = 512.3314 nm`, `Eph = 2.2543 eV` (beam passes to detector).
* **CdS at `420 nm`:** `"ENOUGH ENERGY — ABSORPTION ALLOWED"`, `beam` stops at wafer (`VISIBLE BEAM · 420 nm · ABSORBED AT SAMPLE`).
* **CdS at `620 nm`:** `"NOT ENOUGH ENERGY — PASSES THROUGH"`, `Eph = 1.9997 eV`, verified in `OPTICAL PATH VIEW`.
* **3D Raycaster Click -> Silicon (`si` at `(384, 364)`):** Wafer slides into chamber (`550 nm`), `"ENOUGH ENERGY — ABSORPTION ALLOWED"`, `λc = 1107.0018 nm`.
* **3D Raycaster Click -> Fused Silica (`sio2` at `(520, 375)`):** `"NOT ENOUGH ENERGY — PASSES THROUGH"`, `λc = 137.7602 nm`, `Eph = 2.2543 eV`.
* **GaAs (`1.42 eV`) at `550 nm`:** `"ENOUGH ENERGY — ABSORPTION ALLOWED"`, `λc = 873.1282 nm`.
* **Ge (`0.66 eV`) at `200 nm`:** `"ENOUGH ENERGY — ABSORPTION ALLOWED"`, `Eph = 6.1992 eV`.
* **Preserved Interactions:** Spectrum click/drag scrubbing, Sequential Auto Scanner (`RUN SCAN` -> `PAUSE` -> `RESET`), Specimen `(i)` card without layout shift, `Model & Sources` drawer, `← PORTAL` / `SKIP TO LAB` navigation.

### C. Multi-Viewport Layout Measurements (`scrollMovedX = 0`, `scrollMovedY = 0` at all 3)
* **`1366×768` (Primary):** `#opticalWorkbench = 1366×768`; `.bench-viewport-bezel = 757.5×490.4`; `.controls-panel = 757.5×217.0`; `.band-panel = 586.5×377.3`; `.spectrum-panel = 586.5×330.2`.
* **`1280×720` (Compact):** `#opticalWorkbench = 1280×720`; `.bench-viewport-bezel = 709.0×438.9`; `.controls-panel = 709.0×220.5`; `.band-panel = 549.0×351.6`; `.spectrum-panel = 549.0×307.8`.
* **`1920×1080` (Wide):** `#opticalWorkbench = 1840×1080` (centered); `.bench-viewport-bezel = 1021.3×789.4`; `.controls-panel = 1021.3×223.0`; `.band-panel = 790.7×540.2`; `.spectrum-panel = 790.7×472.3`.
* **`?force2d=1` (`1366×768`):** `#opticalWorkbench = 1366×768`; `.band-panel = 953×488.3`; `.spectrum-panel = 1346×195.1` (`bottom = 764.0 <= 768`); `.spectrum-stage = 1328×112` (unclipped ticks `200..2000`).

### D. Final Saved M5A Screenshot Inventory (`screenshots/`)
1. Full laboratory bench (`CdS`, `550 nm`): [screenshots/m5a_01_full_bench_cds_550nm.png](../../screenshots/m5a_01_full_bench_cds_550nm.png)
2. Close-up of Specimen Chamber (`SPECIMEN VIEW`): [screenshots/m5a_02_closeup_specimen_chamber.png](../../screenshots/m5a_02_closeup_specimen_chamber.png)
3. Close-up of Light Source (`WHITE LIGHT SOURCE // LS-01`): [screenshots/m5a_03_closeup_light_source.png](../../screenshots/m5a_03_closeup_light_source.png)
4. Optical path and detector (`OPTICAL PATH VIEW`, `620 nm`): [screenshots/m5a_04_optical_path_and_detector.png](../../screenshots/m5a_04_optical_path_and_detector.png)
5. Recessed energy-band display (`EB-01`): [screenshots/m5a_05_recessed_energy_band_display.png](../../screenshots/m5a_05_recessed_energy_band_display.png)
6. Recessed spectrum display (`OS-01`): [screenshots/m5a_06_recessed_spectrum_display.png](../../screenshots/m5a_06_recessed_spectrum_display.png)
7. Selected semiconductor (`Si` via 3D Raycaster): [screenshots/m5a_07_selected_semiconductor_si.png](../../screenshots/m5a_07_selected_semiconductor_si.png)
8. Fused silica reference (`SiO2` via 3D Raycaster): [screenshots/m5a_08_fused_silica_reference.png](../../screenshots/m5a_08_fused_silica_reference.png)
9. Colorized ASCII portal (`harbour-gateway-mumbai`) & Stage 3 warm-amber switch: [screenshots/m5a_09_colorized_ascii_portal.png](../../screenshots/m5a_09_colorized_ascii_portal.png), [screenshots/m5a_09b_stage3_amber_switch_on.png](../../screenshots/m5a_09b_stage3_amber_switch_on.png)
10. WebGL 2D fallback (`?force2d=1`): [screenshots/m5a_10_webgl_fallback_2d.png](../../screenshots/m5a_10_webgl_fallback_2d.png)

---

## 15. Performance Observations

* Single consolidated WebGL + Canvas animation loop via `setPaused(!workbenchActive)`, `document.hidden` visibility handling, and `prefers-reduced-motion: reduce` static rendering.
* Device pixel ratio capped at `Math.min(window.devicePixelRatio || 1, 2)`.
* One `1024×1024` `PCFSoftShadowMap` directional shadow caster; M6 bolts rendered via a single `InstancedMesh` (`16` instances); all PBR `CanvasTexture`s generated once at startup and reused.
* Total triangle budget kept lean (low-segment beveled boxes, single lathe profiles for lamp barrel & detector hood, single instanced bolt draw call). *(Note: exact runtime `renderer.info.render.triangles` counter was not directly queryable from inside the isolated `webview_browser` harness due to no guest-JS eval, though geometry counts remain static and compact.)*

---

## 16. Remaining Issues

* **Physical Wi-Fi-off manual test:** Confirmed zero external requests via local browser network monitoring; physical OS Wi-Fi toggle demo check remains recommended prior to college viva presentation.
* **Inspection hook cleanup note:** Read-only diagnostic helper `window.__opticalWorkbench` remains cleanly non-intrusive on `window` (hidden from UI chrome and not executing physics).
* **Standalone prototype file retention:** [static/lab-scene-prototype.html](../../static/lab-scene-prototype.html) was intentionally preserved inside `static/` and included in `test_server.py` checks so reviewers can inspect Stage 1 visual gate directly if desired.

---

## 17. Deviations

1. **Test file extension (`test_server.py`):** Added `test_vendored_three_assets_served_locally` and registered M5A static routes inside [test_server.py](../../test_server.py) to cover the newly vendored Three.js and M5A assets.
2. **Narrow-canvas label compaction (`static/renderers.js`):** Adjusted text placement and compact phrasing on `BandDiagramRenderer` / `SpectrumRenderer` at `< 680 px` widths so both 2D displays fit side-by-side beside the 3D optical bench at `1280×720` and `1366×768` with zero label overlap.

---

## 18. Milestone Status

`M5A COMPLETE`
