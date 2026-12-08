# Testing & Verification Guide

All physics calculations, reference datasets, HTTP endpoints, offline asset routes, and presentation logic can be verified locally or in CI.

---

## 1. Python Backend, Physics, Reference Data & Server Tests

Uses Python's built-in `unittest` module only (zero external packages). Tested across **Python 3.12, 3.13, 3.14, and 3.15** on Ubuntu, macOS, and Windows in GitHub Actions (and locally on macOS Python `3.13.18` / `3.9.6`).

```bash
# macOS / Linux
python3 -m unittest -v

# Windows
py -3 -m unittest -v
```

### Included Python Suites
* [`test_physics.py`](../test_physics.py) — Band-gap constants (`hc = 1239.84 eV·nm`), photon energy, cutoff rounding, eligibility rules, visible classifications, domain clipping, and candidate matching across all 7 approved materials (`GaN`, `CdS`, `GaP`, `GaAs`, `Si`, `Ge`, `SiO2`).
* [`test_reference_data.py`](../test_reference_data.py) — Integrity of [`static/data/reference_spectra.json`](../static/data/reference_spectra.json) (`CC0 1.0`, sorted positive `k(λ)` arrays, exact endpoint preservation, `GaN` bulk exclusion metadata, Fraunhofer lines, telluric bands, and `He I D3` chromospheric emission).
* [`test_server.py`](../test_server.py) — Loopback `ThreadHTTPServer` (`/api/health`, `/api/materials`, `/api/simulate`), input validation (`400`/`404`/`405`), path-traversal protection, zero-CDN local serving of every CSS/JS/Three.js/`ascii-magic-art`/image/data route.

---

## 2. Developer JavaScript Tooling Tests (CI / Developer Only)

End users **do not** need Node.js to run the simulator. Developers and CI use **Node.js 24 & 26** to validate JS syntax and frontend state/presentation logic:

```bash
# Recursive deterministic syntax check (every non-vendor .js/.mjs file)
node --check static/app.js
# Or via find (POSIX):
find . -maxdepth 4 \( -path ./static/vendor -o -path ./local_private -o -path ./.git \) -prune -o \( -name "*.js" -o -name "*.mjs" \) -print0 | xargs -0 -n1 node --check

# Run M6B Lab Guide & Guided Presentation unit/regression tests
node --test test_m6b_logic.mjs
```

---

## 3. GitHub Actions CI Matrix (`.github/workflows/ci.yml`)

The maintained workflow [`ci.yml`](../.github/workflows/ci.yml) runs automatically on pushes and pull requests to `main`:
1. **`python-matrix`:** `ubuntu-latest`, `macos-latest`, `windows-latest` × Python `3.12`, `3.13`, `3.14`, `3.15`.
2. **`javascript-tooling`:** `ubuntu-latest` × Node.js `24`, `26` (recursive `node --check` + `node --test test_m6b_logic.mjs`).
3. **`integrity-and-fresh-checkout`:**
   * Verifies every asset referenced by `static/index.html`, importmap, and `static/textures.js` exists with exact filename case.
   * Scans tracked files for unintended `/Users/`, `C:\Users\`, secrets, and external CDN URLs.
   * Confirms `local_private/` is never tracked in Git.
   * Tests **both** a clean `git clone` and a GitHub-style `git archive --format=zip` extraction, launching `server.py` from **outside** each extracted directory on a collision-safe ephemeral port, verifying `/`, `/api/health`, `/api/materials`, `POST /api/simulate`, `/data/reference_spectra.json`, `/assets/xie_project_evaluation_sheet_a4.png`, `/assets/solvay_1927.jpg`, and `/vendor/three/three.module.js`, followed by graceful `SIGINT` shutdown and port release.

---

## 4. Physical Browser & Platform Limitations

* Automated CI verifies Linux, macOS, and Windows Python execution, server endpoints, static serving, and offline integrity.
* **WebGL 3D & Web Audio playback** are verified in live headless Chromium on macOS (`1366×768`, `1280×720`, `1920×1080`, `1024×768`, `980×720`, plus `?force2d=1`). Physical Windows 10/11 browser rendering (GPU drivers + Edge/Chrome) and physical multi-speaker audio listening should be sanity-checked directly on the demonstration laptop before live presentation.
