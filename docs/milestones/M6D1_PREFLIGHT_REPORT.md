# M6D-1 PREFLIGHT & RUNTIME PORTABILITY REPORT
**Project:** Semiconductor Light Absorption & Band-Gap Simulator (XIE Optical Research Facility)  
**Milestone:** M6D-1 — Read-Only Preflight & Runtime Portability Verification  
**Date:** 2026-12-08  
**Mode:** Strictly Read-Only Investigation (Zero existing files modified, deleted, or published)

---

## 1. Executive Summary

The simulator's runtime architecture is **portable, stdlib-only, and working-directory independent**:
* `server.py` resolves `static/` via `Path(__file__).resolve().parent`, binds strictly to `127.0.0.1`, uses zero third-party `pip` packages, and serves all frontend modules, Three.js `0.187.0`, `ascii-magic-art`, and `reference_spectra.json` locally with zero external runtime network calls.
* All **37 Python tests** passed identically on both **Python 3.9.6** and **Python 3.13.18**, and all **16 JS/MJS files** passed `node --check` plus **13/13** `node --test test_m6b_logic.mjs` on **Node v26.13.1**.
* Launching `server.py` from outside the repository (`<local-desktop>`) succeeded cleanly across static assets, images, `reference_spectra.json`, and `POST /api/simulate`, and `SIGINT` shut down with exit code `0`, zero tracebacks, and immediate server re-bind (`SO_REUSEADDR`).

**Blockers before Public GitHub Release (M6C / M6D-2 / M6D-3):**
1. The workspace is **not yet a Git repository** and lacks `.gitignore` and root `LICENSE`.
2. [`static/assets/xie_project_evaluation_sheet_a4.png`](static/assets/xie_project_evaluation_sheet_a4.png) and `reference_assests/xie_project_evaluation_sheet.png` have not yet been anonymized for public GitHub publication.
3. [`README.md`](README.md) and 10 historical markdown reports contain `../../` absolute developer paths.
4. Target interpreters **Python 3.12, 3.14, 3.15** and **Node 24 LTS**, as well as **Windows** and **Ubuntu** execution, are not present in this local macOS environment and remain **unverified** until M6D-3 CI / target-machine testing.

---

## 2. Workspace and Git Integrity

| Finding | Location | Observed Behavior & Evidence | Severity | Code Change Needed? |
| :--- | :--- | :--- | :--- | :--- |
| **No `.git` repository initialized** | Project root `<repo-root>` | `git status --short`, `git branch --show-current`, and `git rev-parse HEAD` all returned `fatal: not a git repository (or any of the parent directories): .git`. | **HIGH** | Yes (in M6C/M6D-2: `git init` after cleanup) |
| **Project root inventory** | `<repo-root>` | Contains `server.py`, `physics_engine.py`, `materials_db.py`, `static/`, `test_physics.py`, `test_reference_data.py`, `test_server.py`, `test_m6b_logic.mjs`, `README.md`, `M1`–`M6B2` worker reports, `TECHNICAL_M6B2_ARCHITECTURE_AUDIT.md`, `TECHNICAL_M6C_GITHUB_RELEASE_PLAN.md`, `Ui inspiraton.txt`, `project_context_handoff_package.md`, `reference_assests/`, `screenshots/` (156 PNGs), `__pycache__/`, `.DS_Store`. | **VERIFIED PASS** | Cleanup deferred to M6C/M6D-2 |

---

## 3. Actual Server Architecture

| Finding | File & Location | Observed Behavior & Evidence | Severity | Code Change Needed? |
| :--- | :--- | :--- | :--- | :--- |
| **Working-directory-independent static path** | [`server.py:25-26`](server.py#L25-L26), [`resolve_static_file`](server.py#L235-L253) | `BASE_DIR = Path(__file__).resolve().parent`, `STATIC_DIR = (BASE_DIR / "static").resolve()`. Blocks `\x00`, `\\`, and path traversal via `candidate.relative_to(root_resolved)`. Zero `os.getcwd()` calls. | **VERIFIED PASS** | No |
| **Loopback binding & port CLI/env** | [`server.py:23-24`](server.py#L23-L24), [`create_server`](server.py#L448-L459), [`parse_args`](server.py#L462-L473), [`main`](server.py#L476-L509) | Strictly binds `127.0.0.1` (`create_server` raises `ValueError` otherwise). Default port `8000`; supports `--port` and `PORT` env var. Rejects `port < 1 or port > 65535` (CLI exits `1` on `--port 0`). No auto-browser launch (`webbrowser` not imported). | **VERIFIED PASS** | No |
| **Unvalidated non-numeric `PORT` env var** | [`server.py:470`](server.py#L470) | `default=int(os.environ.get("PORT", DEFAULT_PORT))` raises an uncaught `ValueError` traceback if `PORT` is set to a non-integer string in the shell. | **LOW** | Optional minimal diff (if Strategy approves) |
| **Port conflict (`OSError` / `EADDRINUSE`)** | [`server.py:486-497`](server.py#L486-L497) | Catches `OSError`; checks `exc.errno in (errno.EADDRINUSE, 48, 98)`. Tested live on macOS: returned exit code `1` with clean `Error: Port 64422 on 127.0.0.1 is already in use.` | **VERIFIED PASS** | Optional Windows `winerror == 10048` guard (see Section 13) |
| **Graceful `SIGINT` shutdown & port release** | [`server.py:502-509`](server.py#L502-L509) | Catches `KeyboardInterrupt`, prints `Shutting down local server...`, runs `server.shutdown()` and `server.server_close()` in `finally`, returns `0`. Verified live: `SIGINT rc: 0`, zero traceback, immediate server re-bind succeeded (`SO_REUSEADDR`). | **VERIFIED PASS** | No |
| **`.jpg` MIME reliance on OS `mimetypes`** | [`server.py:29-37`](server.py#L29-L37), [`_serve_static`](server.py#L306-L310) | `MIME_OVERRIDES` maps `.html`, `.css`, `.js`, `.json`, `.svg`, `.png`, `.ico`, but omits `.jpg`/`.jpeg` (used by `/assets/solvay_1927.jpg`). Works on macOS (`image/jpeg`), relies on `mimetypes.guess_type()` on minimal/Windows systems. | **LOW** | Optional minimal diff (add `".jpg": "image/jpeg"`) |

---

## 4. Python Compatibility Results

| Target Version | Status in Environment | Test Command & Exact Result | Severity | Code Change Needed? |
| :--- | :--- | :--- | :--- | :--- |
| **Python 3.9.6** (active `python3`) | Installed (`<local-user-path>`) | `python3 -m unittest -v` -> **`Ran 37 tests in 1.560s — OK`** (`0` failures, `0` warnings). | **VERIFIED PASS** | No |
| **Python 3.12** | **Not installed** (`python3.12 not found`) | **Unverified locally.** Must be verified in M6D-3 GitHub Actions matrix. | **MEDIUM** | No |
| **Python 3.13 (3.13.18)** | Installed (`<local-user-path>`) | `python -m unittest -v` -> **`Ran 37 tests in 0.602s — OK`** (`0` failures, `0` warnings). | **VERIFIED PASS** | No |
| **Python 3.14** | **Not installed** (`python3.14 not found`) | **Unverified locally.** Must be verified in M6D-3 GitHub Actions matrix. | **MEDIUM** | No |
| **Python 3.15** | **Not installed** (`python3.15 not found`) | **Unverified locally.** Must be verified in M6D-3 GitHub Actions matrix. | **MEDIUM** | No |

---

## 5. Node.js Compatibility Results

| Target / Check | Status in Environment | Command & Exact Result | Severity | Code Change Needed? |
| :--- | :--- | :--- | :--- | :--- |
| **Node.js 24 LTS** | **Not installed** | **Unverified locally.** Must be verified in M6D-3 CI. | **MEDIUM** | No |
| **Node.js 26 (`v26.13.1`)** | Installed (`/opt/homebrew/bin/node`) | Recursive `find` + `node --check` passed **16/16** non-vendor JS/MJS files (`exit 0`); `node --test test_m6b_logic.mjs` passed **`13/13`** (`247.97 ms`, `0` failed, `0` skipped). | **VERIFIED PASS** | No |
| **`test_walk_controls.mjs`** | **Absent** | Not present in repository (`ls -la *.mjs` lists only `test_m6b_logic.mjs`). | **LOW** | No (only run tests present in repo) |

---

## 6. Runtime Dependency Inventory

* **Backend (`server.py`, `physics_engine.py`, `materials_db.py`):** 100% Python standard library (`argparse`, `dataclasses`, `errno`, `http`, `http.server`, `json`, `math`, `mimetypes`, `os`, `pathlib`, `sys`, `typing`, `urllib.parse`). **Zero external `pip` packages.**
* **Frontend (`static/index.html`, `static/*.js`):** Zero build tools, zero npm runtime dependency. Bundled locally:
  * Three.js `0.187.0` + addons/shaders under `static/vendor/three/` (mapped via `<script type="importmap">` in [`static/index.html:7-14`](static/index.html#L7-L14)).
  * `ascii-magic-art` under `static/vendor/ascii-magic-art/`.
  * Verified optical/atomic dataset [`static/data/reference_spectra.json`](static/data/reference_spectra.json) (`221,734` bytes).
  * Procedural Web Audio (`static/audio.js`) and procedural PBR textures (`static/textures.js`).

---

## 7. Static Asset and Path Audit

| Audit Check | Location | Observed Behavior & Evidence | Severity | Code Change Needed? |
| :--- | :--- | :--- | :--- | :--- |
| **Image & data path case sensitivity** | [`static/textures.js:1201,1297`](static/textures.js#L1201), [`static/index.html:387`](static/index.html#L387) | `/assets/xie_project_evaluation_sheet_a4.png` (`506,649` B) and `/assets/solvay_1927.jpg` (`329,821` B) match exact lowercase filenames in `static/assets/`. | **VERIFIED PASS** | No |
| **Runtime machine-path scan** | All `*.py`, `*.js`, `*.mjs`, `*.html`, `*.css` (excl. `static/vendor`) | `0` matches for user home directories or `file://<local-user>/` links in runtime code. | **VERIFIED PASS** | No |
| **Documentation machine-path scan** | `README.md`, `M1`–`M5D1` worker reports, `TECHNICAL_M6C_GITHUB_RELEASE_PLAN.md` | `README.md` (7 lines) and `M1`–`M5D1` reports contain `../../` links. | **BLOCKER** (for M6C public release) | Yes (in M6C/M6D-2) |

---

## 8. Offline Compatibility

* **Runtime Network Scan:** Non-test `https?://` scan across `*.py`, `*.js`, `*.mjs`, `*.html`, `*.css` returned only:
  * `server.py:499` (`http://127.0.0.1:<port>` loopback print).
  * `materials_db.py:77,105,132-133,161-162,188-189,217-218` (static reference citation URLs rendered as text/links inside the `Details & Sources` drawer — never fetched at runtime).
* **Zero CDN / font / remote media fetches:** [`static/index.html`](static/index.html) and [`static/style.css`](static/style.css) use system font stacks and local `/vendor/` + `/assets/` + `/data/` routes. **VERIFIED PASS.**

---

## 9. Working-Directory Independence

* **Test Performed:** Launched `<local-user-path> "<repo-root>/server.py" --port 64422` with `cwd="<local-desktop>"`.
* **Evidence (`exit 0` HTTP checks):**
  * `GET /` (`200`, `30946` B), `GET /api/health` (`200`), `GET /api/materials` (`200`), `GET /data/reference_spectra.json` (`200`, `221734` B), `GET /app.js` (`200`), `GET /presentation.js` (`200`), `GET /assets/solvay_1927.jpg` (`200`), `GET /assets/xie_project_evaluation_sheet_a4.png` (`200`), `POST /api/simulate` (`200`, `CdS` `420 nm` -> `Eph = 2.9520 eV`, `λc = 512.33 nm`).
* **Limitation:** `server.py` CLI rejects `--port 0` (`server.py:479`), so callers cannot ask the CLI to auto-pick an ephemeral port; a free port must be chosen explicitly or defaulted (`8000`). **VERIFIED PASS.**

---

## 10. Endpoint and API Verification

All documented routes in [`server.py:321-410`](server.py#L321-L410) match [`test_server.py`](test_server.py):
* `GET`/`HEAD` `/api/health` (`200` JSON), `GET`/`HEAD` `/api/materials` (`200` JSON, 7 presets), `POST` `/api/simulate` (`200` JSON, `400`/`404` structured validation errors), `404` on unknown `/api/*`, `405` with `Allow` header on disallowed methods, and `GET`/`HEAD` static resolution for `/`, `/data/reference_spectra.json`, `/assets/*`, `/vendor/*`, and all JS/CSS modules. **VERIFIED PASS.**

---

## 11. Existing Application Test Results (Separated by Verification Layer)

1. **Source Inspection (Read-Only):** Verified `server.py`, `physics_engine.py`, `materials_db.py`, `static/index.html`, `static/textures.js`, `static/data/reference_spectra.json` in this session.
2. **Automated Verification (Executed in M6D-1):**
   * Python 3.9.6 (`python3 -m unittest -v`): **37/37 passed** (`test_physics.py`, `test_reference_data.py`, `test_server.py`).
   * Python 3.13.18 (`python -m unittest -v`): **37/37 passed**.
   * Node v26.13.1 (`node --check` across 16 JS/MJS files + `node --test test_m6b_logic.mjs`): **13/13 passed**.
3. **Browser Verification (Prior M6B-2 Chromium Evidence, Not Re-Run in Read-Only M6D-1):** Headless Chromium verified 3D bench, 2D fallback (`?force2d=1`), Lab Guide, 9-step Guided Presentation, audio mute, and `0` external requests against `127.0.0.1:8023` (`M6B2_WORKER_REPORT.md`).
4. **Physical-Machine Verification Still Required:** Native Windows (`py server.py`, WinError `10048`, `Ctrl+C` shutdown, Chromium/Edge WebGL & `?force2d=1`), Ubuntu Linux (CI headless test matrix), and Python `3.12`/`3.14`/`3.15` + Node `24 LTS`.

---

## 12. M6C Publication Gate Status

| Gate | Current State | Status |
| :--- | :--- | :--- |
| Root `README.md` ready | Contains `file://<local-user-path>` links and M6A milestone header | **BLOCKER** (needs M6C update) |
| `.gitignore` exists | Does not exist | **BLOCKER** (needs M6C creation) |
| Root `LICENSE` decision | No root `LICENSE` file (MIT planned in `TECHNICAL_M6C_GITHUB_RELEASE_PLAN.md`) | **BLOCKER** (needs M6C creation) |
| Third-party MIT notices preserved | `static/vendor/three/LICENSE` (MIT) & `static/vendor/ascii-magic-art/LICENSE` (MIT) intact | **VERIFIED PASS** |
| CC0 data attribution preserved | `database_provenance` (`CC0 1.0 Universal`) intact in `static/data/reference_spectra.json` | **VERIFIED PASS** |
| Developer absolute paths removed from docs | Present in `README.md` & `M1`–`M5D1` reports | **BLOCKER** (needs sanitization) |
| Public evaluation sheet anonymized | `static/assets/xie_project_evaluation_sheet_a4.png` still contains original student info | **BLOCKER** (needs replacement; preserve personal copy outside repo) |
| Unused files reviewed | `reference_assests/` (`rubrics glb 3d.glb`, `salvay_1927.png`, `xie_project_evaluation_sheet.png`) & `static/lab-scene-prototype.html` (referenced only in `test_server.py:220`) identified | **MEDIUM** (cleanup in M6C) |
| Repository organization complete | 156 PNGs in `screenshots/`, milestone reports in root, no `docs/` folder yet | **MEDIUM** (organize in M6C) |

---

## 13. Cross-Platform Risks

1. **Windows `PORT` env var & CLI (`server.py:470`):** Non-numeric `PORT` throws `ValueError` on import/parse (`LOW`).
2. **Windows `WSAEADDRINUSE` (`WinError 10048`) (`server.py:489`):** `exc.errno in (errno.EADDRINUSE, 48, 98)` relies on `errno.EADDRINUSE == 10048` on Windows CPython; checking `getattr(exc, "winerror", None) == 10048` explicitly is safer (`LOW`).
3. **Windows `Ctrl+C` vs forced termination:** Terminal `Ctrl+C` raises `KeyboardInterrupt` cleanly (`rc=0`), whereas forced `TerminateProcess` / `taskkill` on Windows returns non-zero (`1` / `15`) and bypasses `finally` (`LOW`, expected OS behavior).
4. **Python 3.12 / 3.14 / 3.15 & Node 24 LTS:** Unverified locally; requires M6D-3 CI matrix (`MEDIUM`).
5. **macOS `SO_REUSEADDR` `TIME_WAIT` note:** Raw TCP sockets without `SO_REUSEADDR` fail with `Errno 48` right after client traffic, while `server.py` (`HTTPServer.allow_reuse_address = True`) re-binds immediately (`VERIFIED PASS`).

---

## 14. Protected Files

Verified untouched in M6D-1: `materials_db.py`, `physics_engine.py`, `server.py`, `static/api.js`, `static/data/reference_spectra.json`, `static/scanner.js`.

---

## 15. Proposed Minimal Changes (For Strategy LLM Approval — Not Applied)

No runtime code changes are strictly required to run on macOS/Linux/Windows. If Strategy LLM approves minor hardening of protected `server.py` in M6D-2, the minimal diff would be:
* Add `".jpg": "image/jpeg"` and `".jpeg": "image/jpeg"` to `MIME_OVERRIDES` (`server.py:29-37`).
* Add `getattr(exc, "winerror", None) == 10048` alongside `errno.EADDRINUSE` (`server.py:489`).
* Validate `PORT` env var gracefully instead of crashing with raw `ValueError` (`server.py:470`).

---

## 16. M6D-2 Readiness Decision

### **`READY FOR M6D-2 (CONDITIONAL ON M6C CLEANUP BEFORE PUBLIC PUSH)`**

Runtime portability, stdlib-only execution, offline asset resolution, outside-CWD launch, and graceful `SIGINT` shutdown are **verified passing** on Python 3.9.6 & 3.13.18. M6D-2 (packaging/launch ergonomics & M6C sanitization) may proceed once authorized, followed by M6D-3 multi-OS/multi-version CI verification (`Python 3.12–3.15`, `Node 24 & 26`, `Ubuntu/macOS/Windows`).
