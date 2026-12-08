# Milestone 3 Worker Report — Game-Like ASCII Portal & Lab Entry Experience (`M3_WORKER_REPORT.md`)

**Task Identifier:** Milestone 3 — Game-Like ASCII Portal and Lab Entry Experience  
**Objective:** Add a complete offline 4-stage introductory experience (`Stage 1: ASCII Gateway Portal` $\to$ `Stage 2: Cinematic Zoom Transition` $\to$ `Stage 3: Laboratory Power-On Interface` $\to$ `Stage 4: M2.1 Optical Workbench`) using self-hosted `ascii-magic-art` (`harbour-gateway-mumbai`), with `SKIP TO LAB` and `← PORTAL` navigation, while preserving all M2.1 physics, API logic, and workbench UI unchanged.  
**Workspace:** `<repo-root>`

---

## A. Existing Application Preservation

* **Unmodified scientific & backend modules:** [materials_db.py](../../materials_db.py), [physics_engine.py](../../physics_engine.py), [server.py](../../server.py), [static/api.js](../../static/api.js), and [static/renderers.js](../../static/renderers.js) were left untouched.
* **Minimally wrapped M2.1 frontend:**
  * [static/index.html](../../static/index.html): Added `<link rel="stylesheet" href="/portal.css">`, placed `#portalExperience` (`#asciiPortal` + `#labTransition`) before the workbench, wrapped the M2.1 `.app-shell` in `#opticalWorkbench.workbench-shell.is-hidden`, and added a discreet `#returnToPortalBtn` (`← PORTAL`) in `.header-actions`.
  * [static/style.css](../../static/style.css): Unmodified — all portal styles are isolated in [static/portal.css](../../static/portal.css).
  * [static/app.js](../../static/app.js): Added `setWorkbenchActive(active)` to pause the band-diagram `requestAnimationFrame` loop while hidden and redraw both canvases cleanly on Stage 4 reveal, wired `createPortalController()` from [static/portal.js](../../static/portal.js).
  * [test_server.py](../../test_server.py): Added coverage verifying `/portal.css`, `/portal.js`, and all vendored `ascii-magic-art` files serve locally with HTTP `200` and zero CDN dependencies.

---

## B. ASCII Library Integration

* **Package source:** `ascii-magic-art@1.1.0` fetched via `npm pack ascii-magic-art` into an external scratch directory (Node/npm are **not** runtime dependencies; the app runs purely via `python3 server.py`).
* **Selected piece:** `harbour-gateway-mumbai` (`cols: 190`, `rows: 114`, `fps: 15`, `cell: "square"`).
* **Self-hosting directory structure (`static/vendor/ascii-magic-art/`):**
  * [LICENSE](../../static/vendor/ascii-magic-art/LICENSE) & [NOTICE](../../static/vendor/ascii-magic-art/NOTICE) (MIT License retained verbatim)
  * `runtime/`: `ascii.js`, `canvas.js`, `glyphs.js`, `player.js`
  * `lib/`: `image.js`, `kit.js`, `scene.js`
  * `pieces/`: `harbour-gateway-mumbai.js` (only the selected piece was vendored rather than all 734 pieces, preserving exact relative `../lib/*` and `./*` ES-module imports).
* **Playback method:** Direct ES-module `play(asciiPre, pieceModule, { still, look: { look: "ascii", mono: true, gamma: 0.72 } })` from [player.js](../../static/vendor/ascii-magic-art/runtime/player.js), which returns a deterministic `stop()` cleanup function.

---

## C. Portal Implementation (Stage 1)

* Implemented `#asciiPortal` inside [static/index.html](../../static/index.html), [static/portal.css](../../static/portal.css), and [static/portal.js](../../static/portal.js).
* Real HTML header (`XIE // PHYSICS LABORATORY` — `SEMICONDUCTOR OPTICAL RESEARCH FACILITY`), restrained monochrome Harbour Gateway Mumbai artwork framed with subtle corner reticle marks, bottom instruction (`SCROLL UP OR CLICK TO ENTER`), primary `ENTER LAB` button, and secondary `SKIP TO LAB` button.
* Font size scales dynamically (`updateAsciiFontScale()`) inside `#asciiGatewayStage` using `CELL_W = 0.602` so the `190×114` square-cell artwork keeps its exact aspect ratio across viewport resizes without overflow.
* Entry methods supported with a one-time stage lock (`state.stage === "portal"`):
  1. Click `ENTER LAB` (`#enterLabBtn`)
  2. Click directly on `#asciiGatewayFrame`
  3. Scroll upward (`wheel` with `deltaY < 0` on `#asciiPortal`; downward scroll `deltaY > 0` does not trigger entry)
  4. Keyboard `Enter` or `Space` when `#asciiGatewayFrame` (or button) is focused
* Graceful static fallback (`STATIC_GATEWAY_FALLBACK`) keeps `ENTER LAB` and `SKIP TO LAB` functional even if the ASCII module fails to load.

---

## D. Zoom Transition (Stage 2)

* Triggering entry sets `state.stage = "zooming"` and adds `.is-zooming` on `#asciiPortal`.
* `#asciiGatewayFrame` scales smoothly (`scale(1) -> scale(4.8) translateZ(120px)`) with `transform-origin: 36% 58%` (aimed directly through the basalt archway opening) and fades opacity over `1.45s cubic-bezier(0.22, 1, 0.36, 1)` while the top/bottom bars fade out.
* When the zoom completes, `stopAsciiAnimation()` invokes the `stop()` callback returned by `play()` (cancelling `requestAnimationFrame` and disconnecting its `IntersectionObserver`), hides `#asciiPortal`, reveals `#labTransition` in the `OFF` state, and moves focus to `#powerSwitchBtn`.

---

## E. Power-On Experience (Stage 3)

* `#labTransition` presents `OPTICAL RESEARCH LABORATORY`, status pill `LIGHT SOURCE: OFF`, tactile mechanical toggle switch `#powerSwitchBtn` (`role="switch"`, `aria-checked="false"`, labeled `POWER ON LIGHT SOURCE`), and instruction *"Activate the incident light source to initialize the optical bench."*
* Activating `#powerSwitchBtn` sets `aria-checked="true"`, shifts the switch lever to `ON`, illuminates the emerald indicator (`LIGHT SOURCE: ON — INITIALIZING BENCH`), fades out `#labTransition`, reveals `#opticalWorkbench`, and invokes `onWorkbenchRevealed()` to start the workbench animation loop and draw `#bandCanvas` and `#spectrumCanvas` at full DPR.

---

## F. Navigation (`SKIP TO LAB` & `← PORTAL`)

* **`SKIP TO LAB` (`#skipToLabBtn`):** Stops any active ASCII loop and timers, hides `#portalExperience`, reveals `#opticalWorkbench` immediately, and preserves the current simulation state (verified with `GaAs` `1.42 eV` retained across portal round-trip).
* **`← PORTAL` (`#returnToPortalBtn`):** Calls `onWorkbenchHidden()` to pause the workbench animation loop, hides `#opticalWorkbench`, resets `#labTransition` to `LIGHT SOURCE: OFF`, reveals `#asciiPortal`, and re-initializes the Harbour Gateway Mumbai artwork once via `startAsciiPortal()` (calling `stopAsciiAnimation()` first so duplicate loops cannot occur; listeners are bound once at startup via `state.listenersBound`).

---

## G. Accessibility

* Keyboard focusable controls with `:focus-visible` high-contrast outlines on `#asciiGatewayFrame`, `#enterLabBtn`, `#skipToLabBtn`, `#powerSwitchBtn`, and `#returnToPortalBtn`.
* `prefers-reduced-motion: reduce` support implemented in both [static/portal.css](../../static/portal.css) (shortens transitions to `0.08s`, caps zoom scale to `1.06`) and [static/portal.js](../../static/portal.js) (passes `still: true` to `play()` and shortens zoom/power timers to `120 ms`).
* *(Note on verification limitation: live `prefers-reduced-motion: reduce` emulation could not be executed in the `webview_browser` sandbox because `page.emulateMedia()` is unsupported there; the CSS media query and JS `matchMedia` checks were verified by source inspection.)*

---

## H. Offline Verification

* **Python static/vendor test (`python3 -m unittest -v`):** Verified all app static files (`/`, `/style.css`, `/portal.css`, `/api.js`, `/renderers.js`, `/portal.js`, `/app.js`) contain zero `http://`/`https://` links and all vendored `ascii-magic-art` files return HTTP `200`.
* **Live browser network trace (`http://127.0.0.1:8000`):** All `16` initial requests (`/` + CSS + JS modules + vendored `runtime/player.js`, `glyphs.js`, `canvas.js`, `pieces/harbour-gateway-mumbai.js`, `lib/scene.js`, `lib/kit.js` + `/api/health`, `/api/materials`, `/api/simulate`) loaded from `127.0.0.1:8000` with **HTTP `200`**, **`0` failed requests**, and **`0` requests to `ascii-magic.com` or any external origin**.

---

## I. Regression Testing

* **Unit, API & Static Suite (`python3 -m unittest -v`):** **31 tests ran in 0.525s — `OK` (`31 passed, 0 failed`)** across [test_physics.py](../../test_physics.py) (`23`) and [test_server.py](../../test_server.py) (`8`).
* **Browser Entry, Lifecycle & Multi-Viewport Regression:**
  * Verified downward scroll (`deltaY: +120`) does not trigger entry; verified `ENTER LAB` click, artwork click, upward scroll (`deltaY: -120`), keyboard `Enter`, keyboard `Space`, `SKIP TO LAB`, `POWER ON LIGHT SOURCE`, and `← PORTAL` all succeed with `0` console errors and `0` network errors.
  * Active workbench bounding boxes and wheel scroll checks confirmed zero overflow across:
    * **`1366 × 768` (settled):** `1366 × 768`, `scrolledAfterWheel: false`, `#bandCanvas` `939×470.06`, `#spectrumCanvas` `1326×118`.
    * **`1920 × 1080`:** `1920 × 1080`, `scrolledAfterWheel: false`, `#bandCanvas` `1247×752.06`, `#spectrumCanvas` `1634×124`.
    * **`1280 × 720`:** `1280 × 720`, `scrolledAfterWheel: false`, `#bandCanvas` `853×422.06`, `#spectrumCanvas` `1240×118`.

---

## J. Screenshots (`screenshots/`, `1366 × 768`)

1. **Initial animated Harbour Gateway Mumbai portal:** [m3_01_initial_ascii_portal.png](../../screenshots/m3_01_initial_ascii_portal.png)
2. **Portal with `ENTER LAB` and `SKIP TO LAB` controls:** [m3_02_portal_with_controls.png](../../screenshots/m3_02_portal_with_controls.png)
3. **Midway through zoom transition (`is-zooming`):** [m3_03_zoom_transition_midway.png](../../screenshots/m3_03_zoom_transition_midway.png)
4. **Laboratory power-on screen (`LIGHT SOURCE: OFF`):** [m3_04_lab_power_off.png](../../screenshots/m3_04_lab_power_off.png)
5. **Power switch `ON` transition:** [m3_05_lab_power_on.png](../../screenshots/m3_05_lab_power_on.png)
6. **Fully active optical workbench:** [m3_06_active_workbench.png](../../screenshots/m3_06_active_workbench.png)
7. **Optical workbench after direct `SKIP TO LAB` (`GaAs` preserved):** [m3_07_workbench_after_skip_gaas.png](../../screenshots/m3_07_workbench_after_skip_gaas.png)
8. **Return-to-portal screen:** [m3_08_return_to_portal.png](../../screenshots/m3_08_return_to_portal.png)

---

## K. Remaining Issues & Limitations

* **Reduced-motion live emulation:** `page.emulateMedia()` is unsupported in the `webview_browser` sandbox, so live `prefers-reduced-motion: reduce` visual playback was not emulated in browser automation (verified by code inspection).
* **OS-level Wi-Fi-disabled test:** Not separately tested with macOS Wi-Fi disabled, though live browser network monitoring confirmed zero external requests.
* **Out-of-scope items excluded by design:** `report_plots.py`, printed report drafting, and additional physics modes remain excluded from Milestone 3.

---

## L. Completion Status

**`M3 COMPLETE`**
