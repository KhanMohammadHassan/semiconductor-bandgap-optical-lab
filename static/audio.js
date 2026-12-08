/**
 * Offline Procedural Web Audio Engine (Upgraded M5D-2)
 *
 * Synthesizes punchy, audible, multi-harmonic physical-instrument & room
 * foley cues using native Web Audio with zero external sound files or CDN calls.
 * Lazily unlocks AudioContext cleanly inside the user's first interaction
 * whenever AUDIO is ON, with full mute/cancel control via setEnabled(false).
 *
 * Note: Tactile UI/room feedback only; not acoustic measurements of photon physics.
 */

const TARGET_PRE_GAIN = 1.35;
const TARGET_MASTER_GAIN = 0.86;

export function createLabAudio({ store }) {
  let ctx = null;
  let preGain = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let available = true;
  let userInteracted = false;

  let lastDetentAt = 0;
  let lastBandDetentAt = 0;
  let lastScannerTickAt = 0;
  let lastBumpAt = 0;
  let lastStepAt = 0;
  let playCount = 0;
  let lastCue = null;
  const recentCues = [];

  const pendingTimers = new Set();
  const activeStoppers = new Set();

  function isEnabled() {
    return Boolean(store?.getState()?.audio?.enabled);
  }

  function recordCue(cueName) {
    playCount += 1;
    lastCue = cueName;
    recentCues.push(cueName);
    if (recentCues.length > 16) {
      recentCues.shift();
    }
  }

  function hasUserActivation() {
    if (userInteracted) return true;
    const ua = typeof navigator !== "undefined" ? navigator.userActivation : null;
    if (ua && (ua.isActive || ua.hasBeenActive)) {
      userInteracted = true;
      return true;
    }
    return false;
  }

  function ensureContext() {
    if (!available || !isEnabled()) return null;
    if (ctx) {
      if (ctx.state === "suspended" && hasUserActivation()) {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    if (!hasUserActivation()) {
      return null;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      available = false;
      return null;
    }

    try {
      ctx = new AudioCtx();

      preGain = ctx.createGain();
      preGain.gain.setValueAtTime(TARGET_PRE_GAIN, ctx.currentTime);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(7, ctx.currentTime);
      compressor.ratio.setValueAtTime(10, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.11, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(TARGET_MASTER_GAIN, ctx.currentTime);

      preGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Build reusable 1.0 s blended brown/pink noise buffer with crisp transient density
      const length = Math.floor(ctx.sampleRate * 1.0);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        prev = (prev + 0.22 * white) / 1.22;
        data[i] = Math.max(-1, Math.min(1, prev * 2.7 + white * 0.14));
      }

      if (store) {
        store.setState({ audio: { unlocked: true } });
      }
      return ctx;
    } catch (_) {
      available = false;
      ctx = null;
      return null;
    }
  }

  function onFirstUserGesture() {
    userInteracted = true;
    if (isEnabled()) {
      ensureContext();
    }
    if (ctx || !available) {
      window.removeEventListener("pointerdown", onFirstUserGesture, true);
      window.removeEventListener("keydown", onFirstUserGesture, true);
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pointerdown", onFirstUserGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onFirstUserGesture, { capture: true, passive: true });
  }

  function clearPendingVoices() {
    for (const timerId of pendingTimers) {
      window.clearTimeout(timerId);
    }
    pendingTimers.clear();

    for (const stopFn of activeStoppers) {
      try {
        stopFn();
      } catch (_) {
        // Ignore already-stopped nodes
      }
    }
    activeStoppers.clear();
  }

  function setEnabled(nextEnabled) {
    const enabled = Boolean(nextEnabled);
    userInteracted = true;
    if (store) {
      store.setState({ audio: { enabled } });
    }

    if (!enabled) {
      clearPendingVoices();
      if (ctx && masterGain) {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
          ctx.suspend().catch(() => {});
        } catch (_) {
          // Ignore suspension error
        }
      }
      return false;
    }

    const audioCtx = ensureContext();
    if (audioCtx && masterGain) {
      try {
        const now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(0.001, now);
        masterGain.gain.exponentialRampToValueAtTime(TARGET_MASTER_GAIN, now + 0.02);
        playDetentCore(1320, 0.032, 0.56, "enable-ack");
      } catch (_) {
        // Ignore resume failure
      }
    }
    return Boolean(audioCtx);
  }

  function toggleEnabled() {
    return setEnabled(!isEnabled());
  }

  function scheduleDelayed(ms, fn) {
    const id = window.setTimeout(() => {
      pendingTimers.delete(id);
      if (isEnabled()) {
        fn();
      }
    }, ms);
    pendingTimers.add(id);
  }

  function playTone({
    type = "sine",
    freqStart = 440,
    freqEnd = 440,
    duration = 0.09,
    gainPeak = 0.45,
    attack = 0.004,
    filterHz = 3800,
    cueName = "tone",
  }) {
    const audioCtx = ensureContext();
    if (!audioCtx || !preGain || !isEnabled()) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(attack, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(preGain);

    const stopFn = () => {
      try {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
      } catch (_) {
        // Ignore
      }
      activeStoppers.delete(stopFn);
    };
    activeStoppers.add(stopFn);
    osc.onended = () => {
      activeStoppers.delete(stopFn);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (_) {
        // Ignore
      }
    };

    osc.start(now);
    osc.stop(now + duration + 0.015);
    recordCue(cueName);
  }

  // Layer harmonic partial so low mechanical/ballast tones project clearly on laptop speakers
  function playRichTone({
    type = "triangle",
    harmonicType = "sine",
    harmonicRatio = 2.0,
    harmonicMix = 0.42,
    freqStart = 180,
    freqEnd = 90,
    duration = 0.14,
    gainPeak = 0.58,
    attack = 0.005,
    filterHz = 1400,
    cueName = "rich-tone",
  }) {
    playTone({
      type,
      freqStart,
      freqEnd,
      duration,
      gainPeak,
      attack,
      filterHz,
      cueName,
    });
    if (harmonicMix > 0) {
      playTone({
        type: harmonicType,
        freqStart: freqStart * harmonicRatio,
        freqEnd: freqEnd * harmonicRatio,
        duration: duration * 0.88,
        gainPeak: gainPeak * harmonicMix,
        attack: attack * 1.1,
        filterHz: Math.min(4800, filterHz * 1.6),
        cueName,
      });
    }
  }

  function playFilteredNoise({
    filterType = "bandpass",
    freqStart = 900,
    freqEnd = 900,
    q = 1.8,
    duration = 0.14,
    gainPeak = 0.48,
    attack = 0.01,
    cueName = "noise",
  }) {
    const audioCtx = ensureContext();
    if (!audioCtx || !preGain || !noiseBuffer || !isEnabled()) return;

    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = false;

    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(attack, duration * 0.45));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(preGain);

    const stopFn = () => {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch (_) {
        // Ignore
      }
      activeStoppers.delete(stopFn);
    };
    activeStoppers.add(stopFn);
    src.onended = () => {
      activeStoppers.delete(stopFn);
      try {
        src.disconnect();
        gain.disconnect();
      } catch (_) {
        // Ignore
      }
    };

    src.start(now);
    src.stop(now + duration + 0.02);
    recordCue(cueName);
  }

  function playDetentCore(freq, duration, peak, name) {
    playTone({
      type: "triangle",
      freqStart: freq,
      freqEnd: freq * 0.68,
      duration,
      gainPeak: peak,
      attack: 0.002,
      filterHz: 4200,
      cueName: name,
    });
  }

  function playPortalZoom() {
    if (!isEnabled()) return;
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: 180,
      freqEnd: 760,
      q: 1.3,
      duration: 0.72,
      gainPeak: 0.66,
      attack: 0.1,
      cueName: "portal-zoom",
    });
    playRichTone({
      type: "triangle",
      freqStart: 96,
      freqEnd: 158,
      harmonicRatio: 2.0,
      harmonicMix: 0.48,
      duration: 0.66,
      gainPeak: 0.48,
      attack: 0.09,
      filterHz: 520,
      cueName: "portal-zoom",
    });
  }

  function playPortalReturn() {
    if (!isEnabled()) return;
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: 760,
      freqEnd: 190,
      q: 1.4,
      duration: 0.36,
      gainPeak: 0.56,
      attack: 0.02,
      cueName: "portal-return",
    });
    playDetentCore(640, 0.055, 0.46, "portal-return");
  }

  function playPowerSwitch() {
    if (!isEnabled()) return;
    // Stage 1 (0 ms): Heavy brass toggle snap + spring click
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: 2000,
      freqEnd: 3800,
      q: 2.2,
      duration: 0.036,
      gainPeak: 0.76,
      attack: 0.002,
      cueName: "power-switch-snap",
    });
    playRichTone({
      type: "triangle",
      freqStart: 1180,
      freqEnd: 620,
      harmonicRatio: 1.5,
      harmonicMix: 0.4,
      duration: 0.038,
      gainPeak: 0.58,
      attack: 0.002,
      filterHz: 3600,
      cueName: "power-switch",
    });

    // Stage 2 (~45 ms): Heavy electromechanical solenoid relay thump
    scheduleDelayed(45, () => {
      playRichTone({
        type: "triangle",
        freqStart: 196,
        freqEnd: 64,
        harmonicRatio: 2.0,
        harmonicMix: 0.55,
        duration: 0.125,
        gainPeak: 0.74,
        attack: 0.003,
        filterHz: 680,
        cueName: "power-relay",
      });
      playFilteredNoise({
        filterType: "lowpass",
        freqStart: 1100,
        freqEnd: 360,
        q: 1.1,
        duration: 0.065,
        gainPeak: 0.52,
        attack: 0.002,
        cueName: "power-relay",
      });
    });

    // Stage 3 (~110 ms .. ~660 ms): Rich 100/200/300 Hz filament ballast warm-up swell
    scheduleDelayed(110, () => {
      playRichTone({
        type: "sawtooth",
        harmonicType: "triangle",
        freqStart: 100,
        freqEnd: 104,
        harmonicRatio: 2.0,
        harmonicMix: 0.65,
        duration: 0.56,
        gainPeak: 0.44,
        attack: 0.12,
        filterHz: 460,
        cueName: "lamp-warmup",
      });
      playTone({
        type: "sine",
        freqStart: 300,
        freqEnd: 312,
        duration: 0.48,
        gainPeak: 0.24,
        attack: 0.14,
        filterHz: 620,
        cueName: "lamp-warmup",
      });
    });
  }

  function playLampStartup() {
    if (!isEnabled()) return;
    playDetentCore(920, 0.035, 0.46, "lamp-startup");
    scheduleDelayed(25, () => {
      playRichTone({
        type: "triangle",
        freqStart: 108,
        freqEnd: 120,
        harmonicRatio: 2.0,
        harmonicMix: 0.55,
        duration: 0.38,
        gainPeak: 0.44,
        attack: 0.08,
        filterHz: 480,
        cueName: "lamp-startup",
      });
    });
  }

  function playSpecimenSwap(materialMeta = null) {
    if (!isEnabled()) return;
    // 1. Latch release
    playDetentCore(1080, 0.032, 0.54, "specimen-latch");
    // 2. Brushed metal rail slide
    scheduleDelayed(38, () => {
      playFilteredNoise({
        filterType: "bandpass",
        freqStart: 920,
        freqEnd: 2450,
        q: 1.8,
        duration: 0.14,
        gainPeak: 0.54,
        attack: 0.012,
        cueName: "specimen-slide",
      });
    });
    // 3. Solid chuck seat + subtle material timbre ping
    scheduleDelayed(155, () => {
      playRichTone({
        type: "triangle",
        freqStart: 162,
        freqEnd: 64,
        harmonicRatio: 2.0,
        harmonicMix: 0.48,
        duration: 0.12,
        gainPeak: 0.68,
        attack: 0.003,
        filterHz: 560,
        cueName: "specimen-lock",
      });

      const isGlass = materialMeta?.category === "Reference insulator";
      const eg = Number(materialMeta?.band_gap_ev) || 2.4;
      const pingHz = isGlass ? 2160 : 520 + Math.min(1, eg / 4.0) * 340;
      playTone({
        type: "sine",
        freqStart: pingHz,
        freqEnd: pingHz * 0.94,
        duration: isGlass ? 0.14 : 0.075,
        gainPeak: isGlass ? 0.34 : 0.28,
        attack: 0.002,
        filterHz: 3200,
        cueName: "specimen-seat",
      });
    });
  }

  function playCameraMove(presetKey = "bench") {
    if (!isEnabled()) return;
    const startMap = {
      bench: 210,
      specimen: 280,
      optical: 250,
      free: 185,
      student: 170,
      sheet: 320,
      painting: 340,
    };
    const fStart = startMap[presetKey] || 220;
    const fEnd = presetKey === "sheet" || presetKey === "painting" ? fStart * 1.32 : fStart * 1.42;
    playRichTone({
      type: "triangle",
      freqStart: fStart,
      freqEnd: fEnd,
      harmonicRatio: 1.5,
      harmonicMix: 0.35,
      duration: 0.17,
      gainPeak: 0.42,
      attack: 0.02,
      filterHz: 960,
      cueName: "camera-servo",
    });
  }

  function playBandGapDetent(bandGapEv = 2.4) {
    if (!isEnabled()) return;
    const nowMs = performance.now();
    if (nowMs - lastBandDetentAt < 65) return;
    lastBandDetentAt = nowMs;
    const t = Math.max(0, Math.min(1, (bandGapEv - 0.5) / 8.5));
    const freq = 580 + t * 920;
    playDetentCore(freq, 0.028, 0.44, "bandgap-detent");
  }

  function playWavelengthDetent(wavelengthNm = 550) {
    if (!isEnabled()) return;
    const nowMs = performance.now();
    if (nowMs - lastDetentAt < 65) return;
    lastDetentAt = nowMs;
    // Short wavelength (UV/blue) sounds brighter; long wavelength (IR) sounds deeper
    const t = Math.max(0, Math.min(1, (wavelengthNm - 200) / 1800));
    const freq = 2050 - t * 1260;
    playDetentCore(freq, 0.026, 0.44, "wavelength-detent");
  }

  function playScannerTick(nearCutoff = false) {
    if (!isEnabled()) return;
    const nowMs = performance.now();
    if (nowMs - lastScannerTickAt < 165) return;
    lastScannerTickAt = nowMs;
    if (nearCutoff) {
      playDetentCore(1480, 0.028, 0.48, "scanner-tick-cutoff");
      scheduleDelayed(42, () => {
        playDetentCore(1760, 0.024, 0.36, "scanner-tick-cutoff");
      });
    } else {
      playDetentCore(1140, 0.026, 0.42, "scanner-tick");
    }
  }

  function playScannerAction(action = "run") {
    if (!isEnabled()) return;
    if (action === "run") {
      playTone({ type: "triangle", freqStart: 620, freqEnd: 620, duration: 0.06, gainPeak: 0.46, cueName: "scan-run" });
      scheduleDelayed(55, () => {
        playTone({ type: "triangle", freqStart: 930, freqEnd: 930, duration: 0.085, gainPeak: 0.48, cueName: "scan-run" });
      });
    } else if (action === "pause") {
      playTone({ type: "triangle", freqStart: 740, freqEnd: 480, duration: 0.09, gainPeak: 0.44, cueName: "scan-pause" });
    } else if (action === "resume") {
      playTone({ type: "triangle", freqStart: 540, freqEnd: 820, duration: 0.085, gainPeak: 0.44, cueName: "scan-resume" });
    } else if (action === "reset") {
      playDetentCore(880, 0.028, 0.48, "scan-reset");
      scheduleDelayed(55, () => playDetentCore(560, 0.036, 0.48, "scan-reset"));
    } else if (action === "complete") {
      playTone({ type: "sine", freqStart: 523.25, freqEnd: 523.25, duration: 0.09, gainPeak: 0.42, cueName: "scan-complete" });
      scheduleDelayed(75, () => {
        playTone({ type: "sine", freqStart: 659.25, freqEnd: 659.25, duration: 0.09, gainPeak: 0.42, cueName: "scan-complete" });
      });
      scheduleDelayed(150, () => {
        playTone({ type: "sine", freqStart: 783.99, freqEnd: 783.99, duration: 0.16, gainPeak: 0.46, cueName: "scan-complete" });
      });
    }
  }

  function playEligibilityTransition(absorbed, { isCrossing = false } = {}) {
    if (!isEnabled()) return;
    if (absorbed) {
      const f1 = isCrossing ? 523.25 : 440;
      const f2 = isCrossing ? 783.99 : 659.25;
      playTone({
        type: "triangle",
        freqStart: f1,
        freqEnd: f1,
        duration: 0.095,
        gainPeak: 0.48,
        attack: 0.005,
        filterHz: 2400,
        cueName: isCrossing ? "threshold-allowed" : "eligibility-allowed",
      });
      scheduleDelayed(52, () => {
        playTone({
          type: "sine",
          freqStart: f2,
          freqEnd: f2,
          duration: 0.15,
          gainPeak: 0.46,
          attack: 0.006,
          filterHz: 2800,
          cueName: isCrossing ? "threshold-allowed" : "eligibility-allowed",
        });
      });
    } else {
      playTone({
        type: "triangle",
        freqStart: 587.33,
        freqEnd: 370.0,
        duration: 0.15,
        gainPeak: 0.46,
        attack: 0.005,
        filterHz: 1800,
        cueName: isCrossing ? "threshold-passthrough" : "eligibility-passthrough",
      });
    }
  }

  function playUiClick(kind = "click") {
    if (!isEnabled()) return;
    if (kind === "expand") {
      playFilteredNoise({
        filterType: "bandpass",
        freqStart: 360,
        freqEnd: 1200,
        q: 1.5,
        duration: 0.22,
        gainPeak: 0.44,
        attack: 0.02,
        cueName: "expand-lab",
      });
      playDetentCore(1120, 0.032, 0.46, "expand-lab");
    } else if (kind === "collapse") {
      playFilteredNoise({
        filterType: "bandpass",
        freqStart: 1100,
        freqEnd: 340,
        q: 1.5,
        duration: 0.18,
        gainPeak: 0.42,
        attack: 0.015,
        cueName: "collapse-lab",
      });
      playDetentCore(760, 0.032, 0.44, "collapse-lab");
    } else if (kind === "open") {
      playDetentCore(1040, 0.028, 0.44, "ui-open");
      scheduleDelayed(35, () => playDetentCore(1320, 0.026, 0.36, "ui-open"));
    } else if (kind === "close") {
      playDetentCore(920, 0.028, 0.44, "ui-close");
      scheduleDelayed(35, () => playDetentCore(680, 0.026, 0.36, "ui-close"));
    } else if (kind === "lock") {
      playDetentCore(1420, 0.03, 0.46, "cursor-lock");
    } else if (kind === "error") {
      playRichTone({
        type: "triangle",
        freqStart: 240,
        freqEnd: 175,
        harmonicRatio: 1.5,
        harmonicMix: 0.4,
        duration: 0.14,
        gainPeak: 0.46,
        cueName: "ui-retry",
      });
    } else {
      playDetentCore(1160, 0.028, 0.44, "ui-click");
    }
  }

  function playGuideStep(stepIndex = 0) {
    if (!isEnabled()) return;
    const baseHz = 440 + Math.min(8, Math.max(0, Number(stepIndex) || 0)) * 22;
    playTone({
      type: "sine",
      freqStart: baseHz,
      freqEnd: baseHz * 1.12,
      duration: 0.14,
      gainPeak: 0.34,
      attack: 0.01,
      filterHz: 2000,
      cueName: "guide-step",
    });
  }

  function playDrawerToggle(open = true) {
    if (!isEnabled()) return;
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: open ? 480 : 1240,
      freqEnd: open ? 1280 : 420,
      q: 1.6,
      duration: 0.18,
      gainPeak: 0.46,
      attack: 0.015,
      cueName: open ? "drawer-open" : "drawer-close",
    });
    playDetentCore(open ? 980 : 720, 0.03, 0.44, open ? "drawer-open" : "drawer-close");
  }

  function playPaperHandle(open = true) {
    if (!isEnabled()) return;
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: open ? 1850 : 2500,
      freqEnd: open ? 3200 : 1450,
      q: 1.2,
      duration: 0.15,
      gainPeak: 0.56,
      attack: 0.012,
      cueName: open ? "paper-open" : "paper-close",
    });
    scheduleDelayed(28, () => {
      playDetentCore(open ? 1680 : 1240, 0.024, 0.42, "clipboard-clip");
    });
  }

  function playInspectChime(opening = true) {
    if (!isEnabled()) return;
    playTone({
      type: "sine",
      freqStart: opening ? 440 : 523.25,
      freqEnd: opening ? 523.25 : 440,
      duration: 0.18,
      gainPeak: 0.42,
      attack: 0.012,
      filterHz: 2200,
      cueName: opening ? "painting-inspect" : "painting-exit",
    });
  }

  function playPropInteract(propId, opts = {}) {
    if (!isEnabled()) return;
    switch (propId) {
      case "geometry_box": {
        const opening = opts.boxLidOpen !== false;
        // Stamped tin lid snap + thin metallic resonance
        playFilteredNoise({
          filterType: "bandpass",
          freqStart: opening ? 1500 : 2100,
          freqEnd: opening ? 2600 : 980,
          q: 2.2,
          duration: 0.075,
          gainPeak: 0.62,
          attack: 0.003,
          cueName: opening ? "geometry-box-open" : "geometry-box-close",
        });
        playRichTone({
          type: "triangle",
          freqStart: opening ? 540 : 410,
          freqEnd: opening ? 760 : 220,
          harmonicRatio: 2.4,
          harmonicMix: 0.48,
          duration: 0.095,
          gainPeak: 0.56,
          attack: 0.003,
          filterHz: 2600,
          cueName: opening ? "geometry-box-open" : "geometry-box-close",
        });
        break;
      }
      case "sheet":
        playPaperHandle(true);
        break;
      case "painting":
        playInspectChime(true);
        break;
      case "door": {
        // Hollow solid oak lab door double-knock + steel latch click
        for (const [idx, delayMs] of [0, 125].entries()) {
          scheduleDelayed(delayMs, () => {
            playRichTone({
              type: "triangle",
              freqStart: idx === 0 ? 156 : 144,
              freqEnd: 74,
              harmonicRatio: 2.1,
              harmonicMix: 0.52,
              duration: 0.095,
              gainPeak: 0.72,
              attack: 0.002,
              filterHz: 780,
              cueName: "door-knock",
            });
          });
        }
        break;
      }
      case "clock": {
        playDetentCore(2420, 0.022, 0.56, "clock-tick");
        scheduleDelayed(180, () => playDetentCore(1980, 0.022, 0.48, "clock-tock"));
        break;
      }
      case "chalkboard": {
        // Crisp slate chalk tap + dusty chalk scrape
        playDetentCore(1340, 0.028, 0.54, "chalk-tap");
        scheduleDelayed(35, () => {
          playFilteredNoise({
            filterType: "bandpass",
            freqStart: 2200,
            freqEnd: 3100,
            q: 2.4,
            duration: 0.11,
            gainPeak: 0.46,
            attack: 0.008,
            cueName: "chalk-stroke",
          });
        });
        break;
      }
      case "bag_shelf": {
        // Canvas thump + metallic backpack zipper zip
        playRichTone({
          type: "triangle",
          freqStart: 130,
          freqEnd: 65,
          harmonicRatio: 1.8,
          harmonicMix: 0.35,
          duration: 0.09,
          gainPeak: 0.54,
          attack: 0.005,
          filterHz: 520,
          cueName: "bag-thump",
        });
        scheduleDelayed(45, () => {
          playFilteredNoise({
            filterType: "bandpass",
            freqStart: 1900,
            freqEnd: 3600,
            q: 3.0,
            duration: 0.12,
            gainPeak: 0.52,
            attack: 0.006,
            cueName: "bag-zipper",
          });
        });
        break;
      }
      case "stool": {
        playRichTone({
          type: "triangle",
          freqStart: 215,
          freqEnd: 112,
          harmonicRatio: 2.2,
          harmonicMix: 0.45,
          duration: 0.1,
          gainPeak: 0.62,
          attack: 0.003,
          filterHz: 940,
          cueName: "stool-tap",
        });
        break;
      }
      case "psu": {
        playDetentCore(1020, 0.03, 0.54, "psu-switch");
        scheduleDelayed(25, () => {
          playRichTone({
            type: "sawtooth",
            freqStart: 100,
            freqEnd: 100,
            harmonicRatio: 2.0,
            harmonicMix: 0.5,
            duration: 0.24,
            gainPeak: 0.42,
            attack: 0.04,
            filterHz: 460,
            cueName: "psu-hum",
          });
        });
        break;
      }
      case "allen_keys": {
        playTone({ type: "sine", freqStart: 1840, freqEnd: 1810, duration: 0.13, gainPeak: 0.48, cueName: "allen-clink" });
        scheduleDelayed(32, () => {
          playTone({ type: "sine", freqStart: 2680, freqEnd: 2640, duration: 0.12, gainPeak: 0.4, cueName: "allen-clink" });
        });
        break;
      }
      case "formula_card":
        playFilteredNoise({
          filterType: "bandpass",
          freqStart: 1800,
          freqEnd: 2900,
          q: 1.5,
          duration: 0.065,
          gainPeak: 0.52,
          attack: 0.004,
          cueName: "card-flick",
        });
        break;
      case "safety_glasses":
        playDetentCore(1920, 0.024, 0.48, "glasses-tap");
        break;
      case "cuvette_case":
        playRichTone({
          type: "triangle",
          freqStart: 280,
          freqEnd: 145,
          harmonicRatio: 2.0,
          harmonicMix: 0.4,
          duration: 0.075,
          gainPeak: 0.56,
          attack: 0.003,
          filterHz: 1100,
          cueName: "case-latch",
        });
        break;
      case "ls01":
      case "sc01":
      case "dt01":
        playDetentCore(1280, 0.032, 0.54, `equip-${propId}`);
        break;
      default:
        playDetentCore(1080, 0.026, 0.44, "prop-tap");
        break;
    }
  }

  function playFootstep(stepIndex = 0) {
    if (!isEnabled()) return;
    const nowMs = performance.now();
    if (nowMs - lastStepAt < 180) return;
    lastStepAt = nowMs;

    const even = stepIndex % 2 === 0;
    playRichTone({
      type: "triangle",
      freqStart: even ? 138 : 124,
      freqEnd: even ? 58 : 54,
      harmonicRatio: 2.0,
      harmonicMix: 0.45,
      duration: 0.075,
      gainPeak: 0.48,
      attack: 0.003,
      filterHz: 520,
      cueName: even ? "footstep-left" : "footstep-right",
    });
    playFilteredNoise({
      filterType: "bandpass",
      freqStart: even ? 920 : 840,
      freqEnd: 520,
      q: 1.4,
      duration: 0.048,
      gainPeak: 0.34,
      attack: 0.003,
      cueName: even ? "footstep-left" : "footstep-right",
    });
  }

  function playCollisionBump() {
    if (!isEnabled()) return;
    const nowMs = performance.now();
    if (nowMs - lastBumpAt < 420) return;
    lastBumpAt = nowMs;

    playRichTone({
      type: "triangle",
      freqStart: 108,
      freqEnd: 46,
      harmonicRatio: 1.8,
      harmonicMix: 0.42,
      duration: 0.11,
      gainPeak: 0.58,
      attack: 0.004,
      filterHz: 380,
      cueName: "collision-bump",
    });
  }

  return {
    isEnabled,
    setEnabled,
    toggleEnabled,
    playPortalZoom,
    playPortalReturn,
    playPowerSwitch,
    playLampStartup,
    playSpecimenSwap,
    playCameraMove,
    playBandGapDetent,
    playWavelengthDetent,
    playScannerTick,
    playScannerAction,
    playEligibilityTransition,
    playUiClick,
    playGuideStep,
    playDrawerToggle,
    playPaperHandle,
    playInspectChime,
    playPropInteract,
    playFootstep,
    playCollisionBump,
    getStatus: () => ({
      enabled: isEnabled(),
      unlocked: Boolean(ctx),
      available,
      contextState: ctx ? ctx.state : "uninitialized",
      playCount,
      lastCue,
      recentCues: [...recentCues],
      preGain: TARGET_PRE_GAIN,
      masterGain: TARGET_MASTER_GAIN,
      limiterRatio: 10,
      limiterThresholdDb: -14,
    }),
  };
}
