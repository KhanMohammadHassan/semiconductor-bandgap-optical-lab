# Semiconductor Light Absorption & Band-Gap Simulator

**Course:** Physics for Engineers (FE-1BSC2L, First-Year Engineering), Xavier Institute of Engineering, Mumbai  
**Repository:** `KhanMohammadHassan/semiconductor-bandgap-optical-lab` *(Private Demonstration Repository)*

An **offline-first**, interactive **3D & 2D semiconductor optics workbench** powered by a Python standard-library physics engine ([`physics_engine.py`](physics_engine.py), [`materials_db.py`](materials_db.py)), a zero-build HTML5 Canvas + Three.js frontend ([`static/`](static/)), and verified local optical and atomic reference datasets ([`static/data/reference_spectra.json`](static/data/reference_spectra.json)).

![Guided Presentation Mode — Band-Gap Model](docs/showcase/01_band_gap_and_presentation.png)

---

## Project Objectives & Physics Concepts

Students can explore why some wavelengths are **energetically eligible** for band-to-band absorption while longer wavelengths pass through, using the authoritative **Idealized Band-Edge Absorption-Eligibility Model**:

$$E_{\mathrm{ph}} = \frac{1239.84}{\lambda}, \qquad \lambda_c = \frac{1239.84}{E_g}$$

* **Photon Energy vs. Band Gap:** When $E_{\mathrm{ph}} \ge E_g$ ($\lambda \le \lambda_c$), an incoming photon has enough energy to excite an electron across the band gap from the **Valence Band ($E_v$)** into the **Conduction Band ($E_c$)**.
* **Semiconductor Material Presets & Reference Insulator:** Compare `GaN` (`3.44 eV`, Direct), `CdS` (`2.42 eV`, Direct), `GaP` (`2.26 eV`, Indirect), `GaAs` (`1.42 eV`, Direct), `Si` (`1.12 eV`, Indirect), `Ge` (`0.66 eV`, Indirect), and `SiO2` (`9.00 eV`, **Glass Reference Insulator**), or test custom band gaps (`0.50–9.00 eV`).
* **Real Optical Attenuation vs. Idealized Threshold:** Compare the idealized model against published extinction-coefficient curves $k(\lambda)$ (`BAND-GAP MODEL` vs `PUBLISHED DATA`) and solar/atmospheric discrete atomic spectral lines (`ATOMIC vs SOLID`).

---

## Showcase

| 360° Physics Lab & Walk Mode | Silicon & Indirect-Gap Caveat |
| :---: | :---: |
| ![360° Lab Environment](docs/showcase/06_360_lab_environment.png) | ![Silicon Indirect Gap](docs/showcase/02_silicon_indirect_caveat.png) |

| Published Optical Data `k(λ)` | Atomic vs. Solid (`He I D3` Emission) | `?force2d=1` 2D Fallback |
| :---: | :---: | :---: |
| ![Published Data](docs/showcase/03_published_optical_data.png) | ![Atomic vs. Solid](docs/showcase/04_atomic_vs_solid_he_d3.png) | ![2D Fallback](docs/showcase/05_2d_fallback_mode.png) |

---

## Main Features

* **Cinematic Entry Sequence:** Harbour Gateway ASCII Portal -> Light Source `LS-01` relay power-on switch -> enclosed 3D Optical Research Lab.
* **Interactive 3D Laboratory Bench (Three.js):** Light source `LS-01`, collimator, specimen chamber `SC-01`, optical detector `DT-01`, interactive specimen wafer rack, 1927 Fifth Solvay Conference framed portrait, 360° `FREE VIEW` orbit/zoom, first-person `STUDENT POV` WASD locomotion with collision detection, `EXPAND LAB` mode, and offline procedural Web Audio.
* **Three Light Spectrum Views:**
  1. **BAND-GAP MODEL:** Live Python threshold model with optical wavelength scrubbing (`200–2000 nm`) and exact $\lambda_c$ boundary marker.
  2. **PUBLISHED DATA:** Real logarithmic extinction coefficients $k(\lambda)$ (`10⁻⁸` to `10¹`) from verified datasets, missing-data indicators, `CdS` thin-film context, and explicit `GaN` bulk-reference exclusion notice.
  3. **ATOMIC vs SOLID:** `380–750 nm` solar Fraunhofer absorption lines, atmospheric telluric bands ($\text{O}_2$, $\text{H}_2\text{O}$), and amber **`He I D3` (`587.562 nm`)** chromospheric **emission** marker contrasted below against solid-state band edges.
* **Unified Benchside Lab Guide & `PRESENT` (9-Step Guided Presentation):** Click 3D equipment, **Energy Bands**, **Light Spectrum**, **`WHY?`**, or **`PRESENT`** to step through the complete 9-step physics demonstration (with Step 5 controlled cutoff sweep around `512.33 nm`, optional `AUTO-PLAY`, and automatic `MANUAL PAUSE` / canonical `RESUME` on user exploration).
* **100% Offline & Zero External Runtime Dependencies:** Runs cleanly with zero internet access (`0` CDN requests) and includes `?force2d=1` Canvas 2D fallback for non-WebGL systems.

---

## Quick Start (macOS & Native Windows)

**Prerequisite:** **Python 3.12+** (uses Python standard library only — **no `pip install`, no Node.js, no Docker, no WSL needed**).

### macOS (Apple Silicon & Intel)

```bash
git clone https://github.com/KhanMohammadHassan/semiconductor-bandgap-optical-lab.git
cd semiconductor-bandgap-optical-lab
python3 --version
python3 server.py
```

* Optional Finder launcher: run `./start_mac.command` (or double-click in Finder; if downloaded as a ZIP, run `chmod +x start_mac.command` first).

### Windows 10 & Windows 11 (Native — No WSL Required)

```powershell
git clone https://github.com/KhanMohammadHassan/semiconductor-bandgap-optical-lab.git
cd semiconductor-bandgap-optical-lab
py -3 --version
py -3 server.py
```

* Optional batch launcher: double-click [`start_windows.bat`](start_windows.bat) (automatically prefers `py -3` to avoid the Windows Microsoft Store `python.exe` alias).

Open **`http://127.0.0.1:8000`** in Chrome, Edge, Safari, or Firefox. Press **`Ctrl+C`** in the terminal to stop the server cleanly.  
Append `?force2d=1` for 2D Canvas mode or `?nobloom=1` to disable 3D bloom post-processing.

See [`docs/INSTALLATION_AND_TROUBLESHOOTING.md`](docs/INSTALLATION_AND_TROUBLESHOOTING.md) for custom `--port` / `PORT`, offline verification, Gatekeeper/Store-alias fixes, and troubleshooting.

---

## Testing

```bash
# Python backend, physics, reference spectra & HTTP server tests (macOS/Linux & Windows)
python3 -m unittest -v    # Windows: py -3 -m unittest -v

# Developer JS syntax check & M6B logic/presentation tests (requires Node.js 24/26, CI/dev only)
node --test test_m6b_logic.mjs
```

Detailed test suites, integrity checks, and GitHub Actions CI details are in [`docs/TESTING.md`](docs/TESTING.md).

---

## Scientific Scope & Model Limitations

* Evaluates energetic absorption eligibility ($E_{\mathrm{ph}} \ge E_g$) only; it does **not** compute Beer–Lambert attenuation coefficients, sample thickness, reflectance, or measured absorption percentages (`100%` absorption is never claimed).
* Indirect-gap semiconductors (`GaP`, `Si`, `Ge`) require phonon assistance for momentum conservation, which this simplified threshold model does not compute.
* `SiO2` (`~9.00 eV`) is included strictly as a **glass reference insulator**, not a semiconductor, with its cutoff far in the deep UV (`~137.8 nm`).

---

## Directory Structure

* [`server.py`](server.py), [`physics_engine.py`](physics_engine.py), [`materials_db.py`](materials_db.py) — Python stdlib backend & physics engine
* [`static/`](static/) — Frontend UI, Three.js 3D lab, Canvas renderers, audio, Lab Guide, Guided Presentation, local vendor modules (`three`, `ascii-magic-art`), datasets, and visual assets
* [`start_mac.command`](start_mac.command) & [`start_windows.bat`](start_windows.bat) — Optional native OS launchers
* [`docs/`](docs/) — Showcase screenshots ([`docs/showcase/`](docs/showcase/)), setup/testing guides, milestone reports ([`docs/milestones/`](docs/milestones/)), and attribution checklist
* [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — Automated cross-OS (`Ubuntu`/`macOS`/`Windows`) CI verification

---

## Credits, Attributions & Licensing Status

* **Repository Visibility & Licensing:** Kept **PRIVATE** while pending four-contributor agreement and XIE academic ownership confirmation, and because [`static/assets/xie_project_evaluation_sheet_a4.png`](static/assets/xie_project_evaluation_sheet_a4.png) is the exact un-redacted presentation evaluation sheet. Do **not** switch repository visibility to public or add an unauthorized license without group sign-off.
* **Third-Party Licenses & Data Provenance:** Three.js (`0.187.0`, MIT), `ascii-magic-art` (MIT), `RefractiveIndex.INFO` optical constants (`CC0 1.0 Universal`), literature band-gap citations (`Ioffe NSM Archive`, `Sze & Ng`), solar/telluric/`He I D3` atomic references, and 1927 Fifth Solvay Conference photograph (`Benjamin Couprie`, public domain) are fully documented in [`docs/LICENSING_AND_ATTRIBUTIONS.md`](docs/LICENSING_AND_ATTRIBUTIONS.md).
