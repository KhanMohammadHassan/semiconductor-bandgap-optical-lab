/**
 * Portal Experience Controller (Milestone 3)
 *
 * Manages Stages 1-4:
 *   1. ASCII Gateway Portal (vendored ascii-magic-art harbour-gateway-mumbai)
 *   2. Cinematic Zoom Transition with animation lifecycle cleanup
 *   3. Laboratory Power-On Interface (tactile switch)
 *   4. Reveal / Return-to-Portal transitions wrapping the M2.1 Optical Workbench
 */

import { createPowerPanelController } from "/power-panel.js";

const STATIC_GATEWAY_FALLBACK = [
  "          _..--\"\"\"--.._          ",
  "        .'   _..--.._   '.        ",
  "       /   .'  _.._  '.   \\       ",
  "      |   /   /    \\   \\   |      ",
  "   ___|__|___|      |___|__|___   ",
  "  |  _  |    |      |    |  _  |  ",
  "  | |_| |    |      |    | |_| |  ",
  "__|_____|____|______|____|_____|__",
  "    HARBOUR GATEWAY // PORTAL     ",
].join("\n");

export function createPortalController({
  onWorkbenchRevealed,
  onWorkbenchHidden,
  onGatewayZoom,
  onPowerActivated,
  onSkipToLab,
  onPortalReturn,
} = {}) {
  const portalExperience = document.getElementById("portalExperience");
  const asciiPortal = document.getElementById("asciiPortal");
  const gatewayStage = document.getElementById("asciiGatewayStage");
  const gatewayFrame = document.getElementById("asciiGatewayFrame");
  const asciiPre = document.getElementById("asciiPortalArt");
  const enterLabBtn = document.getElementById("enterLabBtn");
  const skipToLabBtn = document.getElementById("skipToLabBtn");

  const labTransition = document.getElementById("labTransition");
  const lightSourceStatus = document.getElementById("lightSourceStatus");
  const lightSourceText = document.getElementById("lightSourceText");
  const powerSwitchBtn = document.getElementById("powerSwitchBtn");
  const powerSwitchAscii = document.getElementById("powerSwitchAscii");
  const powerSwitchMount = document.getElementById("powerSwitchMount");
  const powerSwitchCssFallback = document.getElementById("powerSwitchCssFallback");

  const powerPanel = createPowerPanelController({
    container: powerSwitchMount,
    fallbackEl: powerSwitchCssFallback,
  });

  const opticalWorkbench = document.getElementById("opticalWorkbench");
  const returnToPortalBtn = document.getElementById("returnToPortalBtn");

  const isMacPlatform =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

  const state = {
    stage: "portal", // "portal" | "zooming" | "airlock" | "powering" | "workbench"
    stopAscii: null,
    pieceModule: null,
    playFn: null,
    zoomTimer: null,
    relayTimer: null,
    warmupTimer: null,
    readyTimer: null,
    fadeTimer: null,
    powerTimer: null,
    listenersBound: false,
    wheelAccum: 0,
    lastWheelAt: 0,
  };

  function prefersReducedMotion() {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function clearPendingTimers() {
    for (const k of ["zoomTimer", "relayTimer", "warmupTimer", "readyTimer", "fadeTimer", "powerTimer"]) {
      if (state[k] !== null) {
        window.clearTimeout(state[k]);
        state[k] = null;
      }
    }
  }

  function stopAsciiAnimation() {
    if (typeof state.stopAscii === "function") {
      try {
        state.stopAscii();
      } catch (_) {
        // Ignore cleanup errors from third-party runtime
      }
      state.stopAscii = null;
    }
  }

  function updateAsciiFontScale() {
    if (!asciiPre || !gatewayStage) return;
    const cols = state.pieceModule?.meta?.cols || 190;
    const rows = state.pieceModule?.meta?.rows || 114;
    const rect = gatewayStage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // Fit square-cell piece cleanly inside gatewayStage while maintaining aspect ratio
    const maxW = Math.max(240, rect.width - 36);
    const maxH = Math.max(160, rect.height - 28);
    const cellW = 0.602;
    const pxByWidth = maxW / (cols * cellW);
    const pxByHeight = maxH / (rows * cellW);
    const px = Math.max(4.5, Math.min(10.5, pxByWidth, pxByHeight));
    asciiPre.style.fontSize = `${px.toFixed(2)}px`;
  }

  async function ensureAsciiLoaded() {
    if (state.playFn && state.pieceModule) return true;
    const [playerMod, pieceMod] = await Promise.all([
      import("/vendor/ascii-magic-art/runtime/player.js"),
      import("/vendor/ascii-magic-art/pieces/harbour-gateway-mumbai.js"),
    ]);
    state.playFn = playerMod.play;
    state.pieceModule = pieceMod;
    return true;
  }

  function gradeLabHex(hexStr) {
    if (typeof hexStr !== "string" || !hexStr.startsWith("#") || hexStr.length !== 7) {
      return hexStr;
    }
    const r = parseInt(hexStr.slice(1, 3), 16) / 255;
    const g = parseInt(hexStr.slice(3, 5), 16) / 255;
    const b = parseInt(hexStr.slice(5, 7), 16) / 255;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    // Lift deep tones slightly so foreground basalt arch & ferries stay crisp on #07090c
    const lifted = Math.min(1.0, Math.pow(Math.max(0.06, lum), 0.76) * 0.96 + 0.04);

    let tint;
    if (sat < 0.09) {
      // Cool silver stone/highlights
      tint = [0.84, 0.89, 0.95];
    } else if (b >= r * 0.92 && b > g * 0.85) {
      // Harbour slate blue for twilight sky & water
      tint = [0.46, 0.64, 0.86];
    } else if (r > b * 1.15) {
      // Warm tungsten amber for sunset horizon & basalt monolith
      tint = [0.96, 0.72, 0.44];
    } else {
      // Neutral-warm silver transition stone
      tint = [0.86, 0.84, 0.82];
    }

    const outR = Math.max(0, Math.min(255, Math.round(lifted * tint[0] * 255)));
    const outG = Math.max(0, Math.min(255, Math.round(lifted * tint[1] * 255)));
    const outB = Math.max(0, Math.min(255, Math.round(lifted * tint[2] * 255)));
    return (
      "#" +
      outR.toString(16).padStart(2, "0") +
      outG.toString(16).padStart(2, "0") +
      outB.toString(16).padStart(2, "0")
    );
  }

  function buildGradedPieceModule(pieceMod) {
    const rawPal = pieceMod?.meta?.palette;
    if (!rawPal || typeof rawPal !== "object") return pieceMod;
    const gradedPal = {};
    for (const [k, v] of Object.entries(rawPal)) {
      gradedPal[k] = gradeLabHex(v);
    }
    return {
      default: pieceMod.default,
      meta: {
        ...pieceMod.meta,
        palette: gradedPal,
      },
    };
  }

  async function startAsciiPortal() {
    stopAsciiAnimation();
    try {
      await ensureAsciiLoaded();
      if (state.stage !== "portal") return;
      updateAsciiFontScale();
      const reduced = prefersReducedMotion();
      const gradedMod = buildGradedPieceModule(state.pieceModule);
      state.stopAscii = state.playFn(asciiPre, gradedMod, {
        still: reduced,
        look: {
          look: "ascii",
          mono: false,
          gamma: 0.74,
          lift: true,
        },
      });
    } catch (_) {
      // Graceful fallback if ASCII vendor asset fails to load
      asciiPre.style.display = "";
      asciiPre.style.fontSize = "13px";
      asciiPre.style.lineHeight = "1.25";
      asciiPre.textContent = STATIC_GATEWAY_FALLBACK;
    }
  }

  function enterGatewayZoom() {
    if (state.stage !== "portal") return;
    state.stage = "zooming";
    clearPendingTimers();

    if (typeof onGatewayZoom === "function") {
      onGatewayZoom();
    }

    asciiPortal.classList.add("is-zooming");
    const durationMs = prefersReducedMotion() ? 120 : 1450;

    state.zoomTimer = window.setTimeout(() => {
      state.zoomTimer = null;
      if (state.stage !== "zooming") return;

      // Stop ASCII animation loop cleanly when transition finishes
      stopAsciiAnimation();
      state.stage = "airlock";

      asciiPortal.classList.add("is-hidden");
      asciiPortal.classList.remove("is-zooming");

      // Prepare Stage 3 Airlock in OFF state with machined 3D power panel
      labTransition.classList.remove("is-hidden", "is-powered", "is-warming", "is-fading-out");
      powerSwitchBtn.setAttribute("aria-checked", "false");
      lightSourceText.textContent = "LIGHT SOURCE: OFF";
      if (powerSwitchAscii) powerSwitchAscii.textContent = "[ OFF | === ]";
      powerPanel.mount();
      powerPanel.resetOff();
      powerSwitchBtn.focus();
    }, durationMs);
  }

  function activatePowerSwitch() {
    if (state.stage !== "airlock") return;
    state.stage = "powering";
    clearPendingTimers();

    if (typeof onPowerActivated === "function") {
      onPowerActivated();
    }

    powerPanel.triggerPowerOn();
    labTransition.classList.add("is-powered");
    powerSwitchBtn.setAttribute("aria-checked", "true");
    lightSourceText.textContent = "LIGHT SOURCE: SWITCH ENGAGED";
    if (powerSwitchAscii) powerSwitchAscii.textContent = "[ === | ON  ]";

    const reduced = prefersReducedMotion();
    state.relayTimer = window.setTimeout(() => {
      state.relayTimer = null;
      if (state.stage !== "powering") return;
      lightSourceText.textContent = "LIGHT SOURCE: RELAY ENGAGED";
    }, reduced ? 20 : 90);

    state.warmupTimer = window.setTimeout(() => {
      state.warmupTimer = null;
      if (state.stage !== "powering") return;
      labTransition.classList.add("is-warming");
      lightSourceText.textContent = "LIGHT SOURCE: WARMING TUNGSTEN FILAMENT";
    }, reduced ? 40 : 210);

    state.readyTimer = window.setTimeout(() => {
      state.readyTimer = null;
      if (state.stage !== "powering") return;
      lightSourceText.textContent = "LIGHT SOURCE: ON — INITIALIZING OPTICAL BENCH";
    }, reduced ? 70 : 680);

    const fadeDelayMs = reduced ? 90 : 880;
    const revealDelayMs = reduced ? 140 : 1220;

    state.fadeTimer = window.setTimeout(() => {
      state.fadeTimer = null;
      if (state.stage === "powering") {
        labTransition.classList.add("is-fading-out");
      }
    }, fadeDelayMs);

    state.powerTimer = window.setTimeout(() => {
      state.powerTimer = null;
      if (state.stage !== "powering") return;
      revealWorkbench();
    }, revealDelayMs);
  }

  function revealWorkbench() {
    clearPendingTimers();
    stopAsciiAnimation();
    powerPanel.dispose();
    state.stage = "workbench";

    portalExperience.classList.add("is-hidden");
    asciiPortal.classList.add("is-hidden");
    asciiPortal.classList.remove("is-zooming");
    labTransition.classList.add("is-hidden");
    labTransition.classList.remove("is-powered", "is-warming", "is-fading-out");

    opticalWorkbench.classList.remove("is-hidden");
    if (typeof onWorkbenchRevealed === "function") {
      onWorkbenchRevealed();
    }
  }

  function skipToLab() {
    if (state.stage === "workbench") return;
    if (typeof onSkipToLab === "function") {
      onSkipToLab();
    }
    revealWorkbench();
  }

  function returnToPortal() {
    if (state.stage === "portal") return;
    clearPendingTimers();
    stopAsciiAnimation();
    state.stage = "portal";

    if (typeof onPortalReturn === "function") {
      onPortalReturn();
    }
    if (typeof onWorkbenchHidden === "function") {
      onWorkbenchHidden();
    }

    opticalWorkbench.classList.add("is-hidden");
    labTransition.classList.add("is-hidden");
    labTransition.classList.remove("is-powered", "is-warming", "is-fading-out");
    powerPanel.dispose();
    powerSwitchBtn.setAttribute("aria-checked", "false");
    lightSourceText.textContent = "LIGHT SOURCE: OFF";
    if (powerSwitchAscii) powerSwitchAscii.textContent = "[ OFF | === ]";

    portalExperience.classList.remove("is-hidden");
    asciiPortal.classList.remove("is-hidden", "is-zooming");

    startAsciiPortal();
    enterLabBtn.focus();
  }

  function bindEventsOnce() {
    if (state.listenersBound) return;
    state.listenersBound = true;

    enterLabBtn.addEventListener("click", () => {
      enterGatewayZoom();
    });

    gatewayFrame.addEventListener("click", () => {
      enterGatewayZoom();
    });

    gatewayFrame.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        enterGatewayZoom();
      }
    });

    // Scroll-upward entry compatibility:
    // On macOS with default Natural Scrolling enabled, swiping two fingers up
    // produces positive wheel deltaY (> 0). On non-Mac / standard mouse wheels,
    // scrolling up produces negative deltaY (< 0). Opposite direction resets
    // the accumulator and never triggers entry.
    asciiPortal.addEventListener(
      "wheel",
      (evt) => {
        if (state.stage !== "portal") return;
        const now = performance.now();
        if (now - state.lastWheelAt > 260) {
          state.wheelAccum = 0;
        }
        state.lastWheelAt = now;

        const isUpwardIntent = isMacPlatform ? evt.deltaY > 0 : evt.deltaY < 0;
        if (!isUpwardIntent) {
          state.wheelAccum = 0;
          return;
        }

        evt.preventDefault();
        state.wheelAccum += Math.abs(evt.deltaY);
        if (state.wheelAccum >= 18) {
          state.wheelAccum = 0;
          enterGatewayZoom();
        }
      },
      { passive: false }
    );

    skipToLabBtn.addEventListener("click", () => {
      skipToLab();
    });

    powerSwitchBtn.addEventListener("click", () => {
      activatePowerSwitch();
    });

    if (returnToPortalBtn) {
      returnToPortalBtn.addEventListener("click", () => {
        returnToPortal();
      });
    }

    window.addEventListener("resize", () => {
      if (state.stage === "portal") {
        updateAsciiFontScale();
      }
    });
  }

  bindEventsOnce();
  startAsciiPortal();

  return {
    enterGatewayZoom,
    skipToLab,
    returnToPortal,
    getStage: () => state.stage,
    getPowerPanelStatus: () => ({
      powered: powerPanel.isPoweredOn(),
      cssFallback: powerPanel.isCssFallbackActive(),
    }),
  };
}
