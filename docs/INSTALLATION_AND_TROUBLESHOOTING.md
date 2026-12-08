# Installation & Troubleshooting Guide

**Semiconductor Light Absorption & Band-Gap Simulator** runs natively using **Python 3.12+** standard library modules only — zero `pip install`, zero Node.js, zero Docker, and zero WSL required for end users. After cloning or extracting the ZIP archive, the application operates **100% offline**.

---

## 1. Prerequisites

* **Python:** **Python 3.12 or newer** (standard library only). Check your version before launching.
* **Browser:** Recent Chrome, Edge, Safari, or Firefox with WebGL enabled for the 3D Optical Lab (systems without WebGL automatically fall back to 2D Canvas mode, or you can append `?force2d=1`).
* **Offline Usage:** No internet connection or external CDNs are required at runtime.

---

## 2. macOS Setup (Native Terminal & Optional Launcher)

### Primary Method (Terminal — Apple Silicon & Intel)

```bash
git clone https://github.com/KhanMohammadHassan/semiconductor-bandgap-optical-lab.git
cd semiconductor-bandgap-optical-lab
python3 --version
python3 server.py
```

Open **`http://127.0.0.1:8000`** in Safari or Chrome. Press **`Ctrl+C`** in the terminal to shut down cleanly and release the port.

* If `python3 --version` prints `< 3.12` (or macOS prompts for developer tools), download the official macOS universal installer from [python.org/downloads/macos](https://www.python.org/downloads/macos/) or install via Homebrew (`brew install python@3.13`).

### Optional Finder Launcher (`start_mac.command`)

Double-click [`start_mac.command`](../start_mac.command) or run `./start_mac.command`.

> **ZIP Download Permission & Gatekeeper Note:** If you downloaded the repository as a `.zip` instead of using `git clone`, macOS strips the executable bit and may apply a Gatekeeper quarantine attribute. Restore executable permission once in Terminal:
> ```bash
> chmod +x start_mac.command
> ./start_mac.command
> ```
> If macOS blocks opening via Finder double-click, right-click `start_mac.command` -> **Open**, or run `python3 server.py` directly in Terminal.

---

## 3. Windows 10 & Windows 11 Setup (Native — No WSL Required)

### Primary Method (PowerShell or Command Prompt)

```powershell
git clone https://github.com/KhanMohammadHassan/semiconductor-bandgap-optical-lab.git
cd semiconductor-bandgap-optical-lab
py -3 --version
py -3 server.py
```

Open **`http://127.0.0.1:8000`** in Microsoft Edge, Chrome, or Firefox. Press **`Ctrl+C`** in the terminal to stop the server.

* **Microsoft Store Alias Issue:** Windows includes a placeholder `python.exe` stub that opens the Microsoft Store instead of running Python. Always prefer `py -3` (the official Python Launcher for Windows installed by the [python.org](https://www.python.org/downloads/windows/) installer with **"Add python.exe to PATH"** checked), or disable the `python.exe` / `python3.exe` toggles under **Settings -> Apps -> Advanced app settings -> App execution aliases**.

### Optional Batch Launcher (`start_windows.bat`)

Double-click [`start_windows.bat`](../start_windows.bat) (or run `start_windows.bat --port 8001`). It automatically checks `py -3` first (then `python`) for Python `>= 3.12`, keeps the window open on error with clear instructions, and starts `server.py`. Once the console prints `Semiconductor Optical Workbench running at http://127.0.0.1:8000`, open that URL in your browser.

---

## 4. Browser URL Options & Offline Operation

| URL | Effect |
| :--- | :--- |
| `http://127.0.0.1:8000` | Default 3D Optical Lab + ASCII Portal + Benchside Lab Guide + Guided Presentation |
| `http://127.0.0.1:8000/?force2d=1` | Forces the Canvas 2D workbench without WebGL |
| `http://127.0.0.1:8000/?nobloom=1` | Keeps 3D rendering while disabling UnrealBloom post-processing for lower-GPU laptops |

To prove offline operation after cloning or extracting: disconnect Wi-Fi/Ethernet, run `python3 server.py` (or `py -3 server.py`), open `http://127.0.0.1:8000`, and inspect the browser Network panel — all assets, Three.js modules, audio cues, and `reference_spectra.json` load strictly from `127.0.0.1` (`0` external requests).

---

## 5. Troubleshooting

| Symptom | Cause | Solution |
| :--- | :--- | :--- |
| `Error: Port 8000 on 127.0.0.1 is already in use.` | Another process (or a prior terminal tab) holds port `8000` | Start on another port: `python3 server.py --port 8001` (or `py -3 server.py --port 8001`, or set `PORT=8001`) and open `http://127.0.0.1:8001`. |
| Windows opens Microsoft Store when running `python` | Windows App Execution Alias intercepts `python.exe` | Use `py -3 server.py` or install Python 3.12+ from python.org. |
| Black 3D viewport or WebGL error | Disabled GPU acceleration or restricted browser VM | Open `http://127.0.0.1:8000/?force2d=1` (full scientific simulator works in 2D) or try `?nobloom=1`. |
| No sound on startup | Browser autoplay policy suspends `AudioContext` until first click | Click anywhere (`ENTER LAB`, `SKIP TO LAB`, power switch, or `AUDIO: ON`) to unlock procedural audio. Note: `AUDIO: ON` is active by default once unlocked; click `AUDIO: ON` to mute (`AUDIO: OFF`). |
| `Details & Sources` links fail offline | Reference literature DOIs/URLs point to external Ioffe/AIP/SPIE sites | Expected: reference citations are informational metadata only; all plotted `k(λ)` and atomic data are stored locally in [`static/data/reference_spectra.json`](../static/data/reference_spectra.json). |
