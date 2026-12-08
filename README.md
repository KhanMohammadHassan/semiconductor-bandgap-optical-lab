# Semiconductor Light Absorption & Band-Gap Simulator

**Course:** Physics for Engineers (First-Year Engineering), Xavier Institute of Engineering, Mumbai  
**Project Name:** `semiconductor-bandgap-optical-lab`

An **offline-first**, interactive **3D & 2D optical physics laboratory** backed by a Python 3 standard-library physics engine ([`physics_engine.py`](physics_engine.py), [`materials_db.py`](materials_db.py)), a zero-build HTML5/Canvas/Three.js frontend ([`static/`](static/)), and verified local optical and atomic reference spectra ([`static/data/reference_spectra.json`](static/data/reference_spectra.json)).

![Guided Presentation Mode — Band-Gap Model](docs/showcase/01_band_gap_and_presentation.png)

---

## Showcase

| 360° Physics Lab & Walk Mode | Silicon & Indirect-Gap Caveat |
| :---: | :---: |
| ![360° Lab Environment](docs/showcase/06_360_lab_environment.png) | ![Silicon Indirect Gap](docs/showcase/02_silicon_indirect_caveat.png) |

| Published Optical Data `k(λ)` | Atomic vs. Solid (`He I D3` Emission) | `?force2d=1` 2D Fallback |
| :---: | :---: | :---: |
| ![Published Data](docs/showcase/03_published_optical_data.png) | ![Atomic vs. Solid](docs/showcase/04_atomic_vs_solid_he_d3.png) | ![2D Fallback](docs/showcase/05_2d_fallback_mode.png) |

---

## Key Features

* **Authoritative Python Physics Engine:** Computes photon energy ($E_{\mathrm{ph}} = 1239.84 / \lambda$), theoretical cutoff wavelength ($\lambda_c = 1239.84 / E_g$), energetic eligibility ($E_{\mathrm{ph}} \ge E_g$), and preset candidate identification across seven curated materials (`GaN`, `CdS`, `GaP`, `GaAs`, `Si`, `Ge`, plus `SiO2` glass reference insulator) and custom band gaps (`0.50–9.00 eV`).
* **Interactive 3D Optical Research Lab (Three.js):** Features broadband light source `LS-01`, collimator, specimen chamber `SC-01`, optical detector `DT-01`, interactive specimen wafer rack, 360° `FREE VIEW` orbit/zoom, first-person `WALK LAB` / `STUDENT POV` WASD locomotion, `EXPAND LAB` fullscreen mode, and offline procedural Web Audio.
* **Three Scientific Light Spectrum Views:**
  1. **BAND-GAP MODEL:** Live Python threshold model with optical spectrum coloring and exact $\lambda_c$ boundary marker.
  2. **PUBLISHED DATA:** Real logarithmic extinction-coefficient curves $k(\lambda)$ (`10⁻⁸` to `10¹`) from verified datasets, with explicit missing-data boundaries and `GaN` bulk-reference exclusion disclosure.
  3. **ATOMIC vs SOLID:** `380–750 nm` solar Fraunhofer absorption lines, atmospheric telluric bands, and amber `He I D3 (587.562 nm)` chromospheric emission contrasted below against solid-state band edges.
* **Unified Benchside Lab Guide & 9-Step Guided Presentation (`PRESENT`):** Interactive click-to-inspect for 3D equipment, Energy Bands, and Light Spectrum diagrams, beginner-friendly 3-layer explanations (`SHOW FORMULA` + live backend substitution + scientific caveats), and a presenter-paced 9-step demonstration (`Step 5` controlled cutoff sweep, optional `AUTO-PLAY`, automatic pause on manual exploration with canonical `RESUME`).
* **100% Offline & Zero External Dependencies:** Works cleanly with zero internet access (`0` external CDN requests) and includes `?force2d=1` Canvas 2D fallback for systems without WebGL.

---

## Quick Start (Offline & Cross-Platform)

* **Requirements:** **Python 3.9+** (uses Python standard library only — zero `pip install` needed).
* **No Node/npm needed to run the app:** Three.js `0.187.0`, `ascii-magic-art`, and `reference_spectra.json` are bundled locally under [`static/vendor/`](static/vendor/) and [`static/data/`](static/data/).

### macOS / Linux

```bash
python3 server.py
```

### Windows Native (Command Prompt or PowerShell — No WSL Required)

```powershell
py server.py
```

Open **`http://127.0.0.1:8000`** in Chrome, Edge, Firefox, or Safari. Press **`Ctrl+C`** in the terminal to stop the server cleanly.

### Options & Fallback Flags

* **Custom port:** `python3 server.py --port 8001` (or `py server.py --port 8001`, or `PORT=8001`). `server.py` binds strictly to loopback `127.0.0.1`.
* **Force 2D Canvas mode (no WebGL required):** `http://127.0.0.1:8000/?force2d=1`
* **Disable Three.js bloom post-processing:** `http://127.0.0.1:8000/?nobloom=1`

---

## Automated Tests (Developers)

Run the Python physics, reference-dataset, and local HTTP server test suites:

```bash
# macOS / Linux
python3 -m unittest -v

# Windows
py -m unittest -v
```

Run the frontend JavaScript syntax check and M6B Lab Guide / Guided Presentation logic tests (requires Node.js):

```bash
node --test test_m6b_logic.mjs
```

---

## Repository Layout

* [`server.py`](server.py) — Loopback-only HTTP server & `/api/*` JSON endpoints
* [`physics_engine.py`](physics_engine.py) & [`materials_db.py`](materials_db.py) — Band-edge eligibility calculations & approved reference materials
* [`static/`](static/) — Frontend UI, Three.js laboratory (`lab-scene.js`), Canvas renderers (`renderers.js`), audio (`audio.js`), Lab Guide (`assistant.js`, `explanations.js`), Guided Presentation (`presentation.js`), vendored libraries, and local datasets
* [`docs/showcase/`](docs/showcase/) — Curated visual showcase screenshots
* [`docs/milestones/`](docs/milestones/) — Development & technical audit reports (M1–M6D1)
* [`docs/LICENSING_AND_ATTRIBUTIONS.md`](docs/LICENSING_AND_ATTRIBUTIONS.md) — Contributor licensing checklist, third-party MIT notices, and scientific dataset attributions

---

## Scientific Scope & Model Boundaries

* Evaluates energetic absorption eligibility ($E_{\mathrm{ph}} \ge E_g$) only; it does **not** compute Beer–Lambert attenuation coefficients, sample thickness dependence, reflectance, or measured absorption percentages (`100%` absorption is never claimed).
* Indirect-gap presets (`GaP`, `Si`, `Ge`) explicitly disclose phonon-assisted momentum conservation.
* `SiO2` is explicitly separated as a reference insulator (~`9.00 eV`), not a semiconductor.

---

## Licensing & Attribution Notice

* **Root Repository License:** Pending written consent from all four student contributors and academic ownership confirmation (see [`docs/LICENSING_AND_ATTRIBUTIONS.md`](docs/LICENSING_AND_ATTRIBUTIONS.md)). **Do not redistribute as open-source licensed without all-contributor authorization.**
* **Bundled Software & Data Licenses:** Third-party MIT licenses ([Three.js](static/vendor/three/LICENSE), [ascii-magic-art](static/vendor/ascii-magic-art/LICENSE)) and **CC0 1.0 Universal** optical reference data attributions ([`static/data/reference_spectra.json`](static/data/reference_spectra.json)) remain preserved verbatim.
