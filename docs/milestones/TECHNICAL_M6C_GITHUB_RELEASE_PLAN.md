# TECHNICAL M6C GITHUB RELEASE PLAN
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Milestone:** M6C — Repository Cleanup, Release Preparation & GitHub Publication  
**Role:** Technical Reviewer (Planning Review Only — No Files Modified or Published)  
**Prerequisite:** M6B-2 must be completed and independently verified before executing this plan.  
**Date:** 2026-12-08

---

## 1. Publication Strategy: Public vs. Private

### Recommendation: **Public Repository (MIT License)**
* **Why Public is Best:**
  * Allows the professor to inspect code, run tests, and review scientific attributions with zero GitHub account/permission friction.
  * Lets fellow First-Year Engineering students and open-source learners clone, run offline, and study the Three.js + Python standard-library architecture.
  * Cleanly supports a versioned GitHub Release (`v1.0.0`) with curated screenshots and reproducible offline setup.
* **Privacy Precondition:** Because the repository will be public, all student-identifying data in [`static/assets/xie_project_evaluation_sheet_a4.png`](static/assets/xie_project_evaluation_sheet_a4.png) and all local machine paths (`file://<local-user-path>`) in [`README.md`](README.md) and milestone reports **must** be sanitized prior to the initial public commit.
* **Repository Metadata Proposal:**
  * **Name:** `semiconductor-bandgap-optical-lab`
  * **Description:** `Offline-first 3D optical workbench & band-gap absorption simulator built with Python standard library, HTML5 Canvas, Three.js, and verified optical/atomic reference data.`
  * **Topics:** `semiconductor-physics`, `band-gap`, `optics-simulator`, `threejs`, `python`, `physics-education`, `offline-first`

---

## 2. Proposed Repository Structure

```text
semiconductor-bandgap-optical-lab/
├── LICENSE                         # Root MIT License (to be created)
├── README.md                       # Rewritten public README (relative links, screenshots, macOS & Windows)
├── .gitignore                      # Excludes __pycache__/, .DS_Store, *.pyc, .pytest_cache/, temp artifacts
├── materials_db.py                 # Frozen physics material constants (7 approved materials)
├── physics_engine.py               # Frozen idealized band-edge absorption-eligibility engine
├── server.py                       # Frozen stdlib HTTP + JSON API server (127.0.0.1)
├── test_physics.py                 # Python physics engine & material tests
├── test_reference_data.py          # Published optical & atomic reference dataset tests
├── test_server.py                  # HTTP API, validation & offline static asset tests
├── test_m6b_logic.mjs              # Node ESM tests for Lab Guide & Guided Presentation logic
├── static/
│   ├── index.html
│   ├── style.css
│   ├── portal.css
│   ├── lab-scene.css
│   ├── api.js                      # Frozen API client
│   ├── state.js
│   ├── controller.js
│   ├── scanner.js                  # Frozen wavelength scanner
│   ├── renderers.js
│   ├── portal.js
│   ├── power-panel.js
│   ├── textures.js
│   ├── lab-scene.js
│   ├── walk-controls.js
│   ├── audio.js
│   ├── explanations.js
│   ├── assistant.js
│   ├── presentation.js             # Added in M6B-2
│   ├── app.js
│   ├── assets/
│   │   ├── solvay_1927.jpg         # Archival 1927 Solvay Conference photo (public domain)
│   │   └── xie_project_evaluation_sheet_a4.png  # Privacy-safe demo sheet (retaining 10/10 marks)
│   ├── data/
│   │   └── reference_spectra.json  # Frozen verified optical & atomic reference dataset
│   └── vendor/
│       ├── three/                  # Three.js 0.187.0 + LICENSE (MIT)
│       └── ascii-magic-art/        # ascii-magic-art + LICENSE (MIT)
└── docs/
    ├── SCIENTIFIC_REFERENCES.md    # Dataset attributions, caveats & physics model boundaries
    ├── ARCHITECTURE.md             # High-level Python/JS/Three.js/2D-fallback overview
    ├── screenshots/                # Curated 6–8 showcase PNGs for README
    └── milestones/                 # Archived M1..M6B2 worker & audit reports (sanitized)
```

---

## 3. Repository Cleanup Checklist (Reference-Verified)

Do **not** delete any file without verifying all code and test references first:

1. **Preserve Runtime-Required Files:**
   * Keep `materials_db.py`, `physics_engine.py`, `server.py`, `static/` (all JS/CSS/HTML), `static/data/reference_spectra.json`, `static/vendor/three/*`, `static/vendor/ascii-magic-art/*`, `static/assets/solvay_1927.jpg`, and `static/assets/xie_project_evaluation_sheet_a4.png`.
   * Keep `test_physics.py`, `test_reference_data.py`, `test_server.py`, `test_m6b_logic.mjs`.
2. **Audit & Handle Unused / Development-Only Files:**
   * `reference_assests/` (`rubrics glb 3d.glb`, `salvay_1927.png`, `xie_project_evaluation_sheet.png`): Verify with `grep` that zero runtime code references `reference_assests/` (`textures.js` loads `/assets/solvay_1927.jpg` and `/assets/xie_project_evaluation_sheet_a4.png`). **Remove `reference_assests/`** (~1.9 MB unused scratch originals, plus prevents leaking the unredacted `xie_project_evaluation_sheet.png`).
   * `static/lab-scene-prototype.html`: Currently referenced in [`test_server.py:220`](test_server.py#L220) (`("/lab-scene-prototype.html", "text/html")`). Either **remove `static/lab-scene-prototype.html` and its route entry in `test_server.py`** during M6C cleanup, or keep it explicitly documented if desired. *(Recommendation: remove the early prototype HTML and update `test_server.py` so `static/` contains only production assets.)*
   * `screenshots/` (`141` development screenshots): Move **6–8 curated showcase PNGs** (Workbench 3D, Equipment Inspect / Lab Guide, Guided Presentation, Published `k(λ)` Data, Atomic vs. Solid `He I D3`, `?force2d=1` 2D fallback) into `docs/screenshots/`, and remove the remaining 130+ intermediate milestone screenshots from Git history.
   * `M1_WORKER_REPORT.md` .. `M6B2_WORKER_REPORT.md`, `M6A_WORKER_REPORT.txt`, `project_context_handoff_package.md`: Move milestone reports into `docs/milestones/` (converting `M6A_WORKER_REPORT.txt` -> `M6A_WORKER_REPORT.md` or keeping as archive). Remove `Ui inspiraton.txt` and `project_context_handoff_package.md` if purely internal prompt scaffolding, or archive in `docs/milestones/` after path sanitization.
   * OS/Python clutter: Remove `.DS_Store` and `__pycache__/` before committing.
3. **Create `.gitignore`:**
   ```gitignore
   __pycache__/
   *.py[cod]
   .DS_Store
   .pytest_cache/
   .venv/
   node_modules/
   *.log
   ```

---

## 4. Privacy & Licensing Audit

### Privacy Audit Findings (Current Workspace)
1. **Local Machine Paths Found:**
   * [`README.md:6`](README.md#L6) and several milestone reports (`M1`–`M5A`, `M6A`) contain `../../...` links.
   * **Action:** Rewrite `README.md` to use relative GitHub links (e.g., `[physics_engine.py](physics_engine.py)`), and run a repo-wide regex replace/check so `/Users/` does not appear in any tracked file.
   * **Source Code Check:** Verified `0` occurrences of `/Users/`, API keys, tokens, or passwords in `*.py`, `*.js`, `*.mjs`, `*.html`, and `*.css`.
2. **Student-Identifying Evaluation Sheet Asset:**
   * [`static/assets/xie_project_evaluation_sheet_a4.png`](static/assets/xie_project_evaluation_sheet_a4.png) (and unreferenced `reference_assests/xie_project_evaluation_sheet.png`) contains real student-identifying information.
   * **Action:** Replace `static/assets/xie_project_evaluation_sheet_a4.png` with a **privacy-safe demonstration A4 sheet** (placeholder student names/roll numbers such as `Student A / Roll No. DEMO-01`, generic XIE Physics Demo header) while **preserving the humorous `10/10` pre-filled marks**. Re-verify in 3D Sheet View (`clipboard` click) that the texture maps cleanly.
3. **Showcase Screenshots:**
   * Re-capture or inspect all `docs/screenshots/*.png` after replacing `xie_project_evaluation_sheet_a4.png` so no screenshot exposes personal data or local paths.

### Licensing & Attribution Audit
1. **Missing Root `LICENSE`:** No `LICENSE` file currently exists in the repository root.
   * **Action:** Add root `LICENSE` (**MIT License**) matching the permissive vendored dependencies.
2. **Vendored Third-Party Licenses (Must Preserve Verbatim):**
   * **Three.js `0.187.0`:** MIT License (`Copyright © 2010-2026 three.js authors`) at [`static/vendor/three/LICENSE`](static/vendor/three/LICENSE).
   * **`ascii-magic-art`:** MIT License (`Copyright (c) 2026 ASCII Magic`) at [`static/vendor/ascii-magic-art/LICENSE`](static/vendor/ascii-magic-art/LICENSE).
3. **Archival & Scientific Dataset Attributions (`docs/SCIENTIFIC_REFERENCES.md`):**
   * **1927 Fifth Solvay Conference Photograph (`static/assets/solvay_1927.jpg`):** Public domain archival photograph (Benjamin Couprie, 1927); cite provenance in `README.md` / `docs/SCIENTIFIC_REFERENCES.md`.
   * **Published Optical & Atomic Reference Data (`static/data/reference_spectra.json`):** Document exact citations already embedded in dataset metadata (e.g., Green 2008 / Schinke et al. for `Si`, Aspnes/Palik/Green/Treharne for `CdS` thin film, `GaP`, `Ge`, `GaAs`, `SiO2`; `GaN` Kawashima MDF exclusion rationale; solar Fraunhofer, telluric `O2`/`H2O`, and `He I D3 587.562 nm` chromospheric emission attribution).

---

## 5. `README.md` Outline

1. **Title & Badges / Summary:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Physics for Engineers), with 1–2 curated hero screenshots (3D Lab + Multi-View Spectrum / Lab Guide).
2. **Key Features:**
   * Idealized Band-Edge Absorption-Eligibility Model (`Eph = 1239.84 / λ`, `λc = 1239.84 / Eg`) powered by Python backend.
   * Interactive Three.js Optical Workbench (7 specimens, `LS-01` warm-up switch, wafer swapping, `FREE VIEW` & `WALK LAB`).
   * Three Scientific Spectrum Views (`Band-Gap Model`, `Published Data k(λ)`, `Atomic vs. Solid`).
   * Unified Benchside Lab Guide & 9-Step Guided Presentation Mode.
   * 100% Offline-First + `?force2d=1` Canvas 2D Fallback.
3. **Quick Start (macOS, Linux & Native Windows):**
   * `python3 server.py` (macOS/Linux) and `py server.py` (Windows — no WSL required), `http://127.0.0.1:8000`, `--port` / `PORT`, `?force2d=1`, `?nobloom=1`.
4. **Running Tests:** `python3 -m unittest -v` / `py -m unittest -v` and `node --test test_m6b_logic.mjs`.
5. **Project Architecture & Scientific Scope:** Concise table of Python engine, frontend modules, and explicit model boundaries (threshold eligibility only, no Beer–Lambert or `%` absorption claims, indirect-gap caveats, no Matplotlib).
6. **References, Attributions & License:** Links to `docs/SCIENTIFIC_REFERENCES.md`, vendored MIT licenses, and root `LICENSE`.

---

## 6. Release Process (`v1.0.0`)

1. **Prerequisite Gate:** Confirm M6B-2 is marked `COMPLETE` and verified.
2. **Cleanup & Sanitization:** Apply `.gitignore`, root `LICENSE`, `docs/` reorganization, privacy-safe `xie_project_evaluation_sheet_a4.png`, and `README.md` rewrite (strictly zero edits to `materials_db.py`, `physics_engine.py`, `server.py`, `static/api.js`, `static/data/reference_spectra.json`, `static/scanner.js`).
3. **Pre-Commit Verification:** Run full test & privacy checks (Section 7).
4. **Fresh-Clone Simulation:** Initialize clean Git repo / tag `v1.0.0`, clone into a separate temporary directory, and test launch + tests from the fresh clone with network disabled/offline.
5. **GitHub Publication & Release:**
   * Push `main` branch and tag `v1.0.0`.
   * Create GitHub Release `v1.0.0` with release notes summarizing M1–M6B-2 features, offline instructions, and SHA/test verification summary.

---

## 7. Complete Release Verification Plan

Before pushing to GitHub, verify **every** item below passes cleanly:
1. **Python Suite:** `python3 -m unittest -v` — all tests pass (`test_physics.py`, `test_reference_data.py`, `test_server.py`).
2. **Node Logic Suite:** `node --test test_m6b_logic.mjs` — all M6B-1 + M6B-2 tests pass.
3. **JS Syntax Check:** `for f in static/*.js; do node --check "$f" || exit 1; done` — exit `0`.
4. **Fresh Git Clone Test:** `git clone <local-bare-or-repo> /tmp/clean-verify` -> run `python3 -m unittest -v` and `node --test test_m6b_logic.mjs` inside the fresh clone to prove no required file or asset was excluded by `.gitignore` or cleanup.
5. **Offline & Browser Verification (3D & `?force2d=1`):** Start `python3 server.py --port 8025` from the fresh clone, verify HTTP `200` on all assets, `0` external requests, `0` console/page errors, and confirm the privacy-safe `xie_project_evaluation_sheet_a4.png` renders cleanly in 3D Sheet View.
6. **Platform Launch Check:** Confirm documented macOS (`python3 server.py`) and native Windows (`py server.py`) commands and `127.0.0.1` port flags match `server.py` CLI behavior.
7. **Final Secret & Privacy Scan:** `grep -rnE "(/Users/|sk-|AIza|ghp_|password|secret)" .` returns zero matches across tracked files, and `git status` confirms no `.DS_Store` or `__pycache__` is tracked.
