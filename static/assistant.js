/**
 * Unified Benchside Technician Intercom — Lab Guide UI Controller (M6B-1)
 *
 * Manages the single floating dark-metal Lab Guide console across both 3D WebGL
 * and ?force2d=1 fallback modes. Replaces the separate WHY? helper card cleanly.
 */

import { GUIDE_TOPICS, buildExplanation, buildPresentationExplanation } from "./explanations.js";

const PORTRAIT_IDLE = [
  " .-----. ",
  " | o-o | ",
  " |  -  | ",
  " '-----' ",
].join("\n");

const PORTRAIT_SPEAK = [
  " .-----. ",
  " | o-o | ",
  " |  o  | ",
  " '-----' ",
].join("\n");

export function createLabAssistant({
  elements,
  store,
  controller,
  presentation = null,
  onAfterClose,
  onPlayCue,
}) {
  let speakTimer = null;
  let speakInterval = null;
  let lastRenderKey = "";

  function prefersReducedMotion() {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function stopSpeakingPulse() {
    if (speakInterval) {
      window.clearInterval(speakInterval);
      speakInterval = null;
    }
    if (speakTimer) {
      window.clearTimeout(speakTimer);
      speakTimer = null;
    }
    if (elements.portrait) {
      elements.portrait.textContent = PORTRAIT_IDLE;
      elements.portrait.classList.remove("is-speaking");
    }
    if (elements.led) {
      elements.led.classList.remove("is-pulsing");
    }
  }

  function triggerSpeakingPulse() {
    stopSpeakingPulse();
    if (!elements.portrait || prefersReducedMotion()) return;
    let tick = 0;
    elements.portrait.classList.add("is-speaking");
    elements.led?.classList.add("is-pulsing");
    elements.portrait.textContent = PORTRAIT_SPEAK;
    speakInterval = window.setInterval(() => {
      tick += 1;
      if (elements.portrait) {
        elements.portrait.textContent = tick % 2 === 0 ? PORTRAIT_SPEAK : PORTRAIT_IDLE;
      }
    }, 150);
    speakTimer = window.setTimeout(() => {
      stopSpeakingPulse();
    }, 900);
  }

  function buildTopicButtons() {
    if (!elements.topicsWrap) return;
    elements.topicsWrap.innerHTML = "";
    for (const topic of GUIDE_TOPICS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lab-guide-topic-btn";
      btn.dataset.topicId = topic.id;
      btn.textContent = topic.label;
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        if (onPlayCue) onPlayCue("open");
        controller.setGuideTopic(topic.id, { highlightTarget: null });
      });
      elements.topicsWrap.appendChild(btn);
    }

    elements.topicsWrap.addEventListener("keydown", (evt) => {
      const targetBtn = evt.target.closest(".lab-guide-topic-btn");
      if (!targetBtn) return;
      const buttons = Array.from(elements.topicsWrap.querySelectorAll(".lab-guide-topic-btn"));
      const idx = buttons.indexOf(targetBtn);
      if (idx === -1) return;

      let nextIdx = null;
      if (evt.key === "ArrowRight" || evt.key === "ArrowDown") {
        nextIdx = (idx + 1) % buttons.length;
      } else if (evt.key === "ArrowLeft" || evt.key === "ArrowUp") {
        nextIdx = (idx - 1 + buttons.length) % buttons.length;
      } else if (evt.key === "Home") {
        nextIdx = 0;
      } else if (evt.key === "End") {
        nextIdx = buttons.length - 1;
      }

      if (nextIdx !== null) {
        evt.preventDefault();
        buttons[nextIdx].focus();
      }
    });
  }

  function setAutoPlayProgress(pct) {
    if (!elements.progressFill) return;
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    elements.progressFill.style.width = `${clamped}%`;
  }

  function formatStatusLabel(pres) {
    if (!pres?.active) return "READY";
    if (pres.status === "transitioning") return "LOADING";
    if (pres.status === "sweeping") return "SWEEPING";
    if (pres.status === "paused_manual" || pres.manualInterrupted) return "MANUAL PAUSE";
    if (pres.status === "paused" || pres.autoPlayPaused) return "PAUSED";
    if (pres.autoPlay) return "AUTO-PLAY";
    return "READY";
  }

  function renderPresentationChrome(pres) {
    const isPres = Boolean(pres?.active);
    if (elements.presentBtn) {
      elements.presentBtn.classList.toggle("active", isPres);
      elements.presentBtn.setAttribute("aria-pressed", String(isPres));
    }
    if (elements.consoleEl) {
      elements.consoleEl.classList.toggle("is-presentation", isPres);
    }
    if (elements.kicker) {
      elements.kicker.textContent = isPres
        ? "BENCHSIDE INTERCOM // GUIDED PRESENTATION"
        : "BENCHSIDE INTERCOM // LAB GUIDE";
    }
    if (elements.presBar) {
      elements.presBar.classList.toggle("hidden", !isPres);
    }
    if (elements.topicsWrap) {
      elements.topicsWrap.classList?.toggle("hidden", isPres);
    }
    if (!isPres) {
      if (elements.presNotice) elements.presNotice.classList.add("hidden");
      setAutoPlayProgress(0);
      return;
    }

    const total = pres.totalSteps || 9;
    const stepNum = Math.min(total, Math.max(1, (pres.stepIndex || 0) + 1));
    if (elements.stepCount) {
      elements.stepCount.textContent = `${String(stepNum).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    }
    if (elements.presStatus) {
      elements.presStatus.textContent = formatStatusLabel(pres);
      elements.presStatus.classList.toggle("is-manual", Boolean(pres.manualInterrupted || pres.status === "paused_manual"));
      elements.presStatus.classList.toggle("is-sweeping", pres.status === "sweeping");
    }
    if (elements.prevBtn) {
      elements.prevBtn.disabled = (pres.stepIndex || 0) <= 0;
    }
    if (elements.nextBtn) {
      elements.nextBtn.disabled = (pres.stepIndex || 0) >= total - 1;
    }
    if (elements.pauseResumeBtn) {
      const isPaused = Boolean(
        pres.status === "paused" || pres.status === "paused_manual" || pres.autoPlayPaused || pres.manualInterrupted
      );
      elements.pauseResumeBtn.textContent = isPaused ? "RESUME" : "PAUSE";
    }
    if (elements.autoPlayBtn) {
      const autoOn = Boolean(pres.autoPlay);
      elements.autoPlayBtn.textContent = autoOn ? "AUTO: ON" : "AUTO: OFF";
      elements.autoPlayBtn.classList.toggle("active", autoOn);
      elements.autoPlayBtn.setAttribute("aria-pressed", String(autoOn));
    }
    if (elements.presNotice) {
      if (pres.errorMessage) {
        elements.presNotice.textContent = `Scenario error: ${pres.errorMessage} Click Resume or Retry.`;
        elements.presNotice.classList.remove("hidden");
      } else if (pres.manualInterrupted) {
        elements.presNotice.textContent = `Paused for manual exploration — click Resume to return to Step ${stepNum}.`;
        elements.presNotice.classList.remove("hidden");
      } else {
        elements.presNotice.classList.add("hidden");
      }
    }
    if (!pres.autoPlay && elements.progressFill) {
      setAutoPlayProgress((stepNum / total) * 100);
    }
  }

  function render(state, context = {}) {
    const learning = state.learning || {};
    const pres = state.presentation || {};
    const isPres = Boolean(pres.active);
    const isOpen = Boolean(learning.open || isPres);

    renderPresentationChrome(pres);

    if (elements.toggleBtn) {
      elements.toggleBtn.setAttribute("aria-expanded", String(isOpen));
      elements.toggleBtn.classList.toggle("active", isOpen && !isPres);
    }
    if (elements.whyBtn) {
      elements.whyBtn.setAttribute(
        "aria-expanded",
        String(isOpen && !isPres && learning.topicId === "explain_current")
      );
    }

    if (!elements.consoleEl) return;
    elements.consoleEl.classList.toggle("hidden", !isOpen);

    if (!isOpen) {
      lastRenderKey = "";
      stopSpeakingPulse();
      return;
    }

    let explanation;
    if (isPres && presentation) {
      const steps = presentation.getSteps();
      const step = steps[pres.stepIndex] || steps[0];
      if (pres.errorMessage) {
        explanation = {
          id: step.id,
          title: step.title,
          badge: step.badge,
          plainEnglish: "Unable to load authoritative Python simulation data for this step.",
          formula: buildExplanation(step.id, null, context).formula,
          caveats: [],
        };
      } else {
        explanation = buildPresentationExplanation(step, state.simulation, context);
      }
    } else {
      explanation = buildExplanation(learning.topicId, state.simulation, context);
    }
    const showFormula = Boolean(learning.showFormula);

    if (elements.title) {
      elements.title.textContent = explanation.title;
    }
    if (elements.badge) {
      elements.badge.textContent = explanation.badge;
    }
    if (elements.body) {
      elements.body.textContent = explanation.plainEnglish;
    }

    // Layer 2: Collapsible formula section
    if (elements.formulaToggle) {
      elements.formulaToggle.setAttribute("aria-expanded", String(showFormula));
      elements.formulaToggle.textContent = showFormula ? "HIDE FORMULA" : "SHOW FORMULA";
    }
    if (elements.formulaBox) {
      elements.formulaBox.classList.toggle("hidden", !showFormula);
    }
    if (elements.formulaEq1) {
      elements.formulaEq1.textContent = explanation.formula.equations[0];
    }
    if (elements.formulaEq2) {
      elements.formulaEq2.textContent = explanation.formula.equations[1];
    }
    if (elements.formulaDefs) {
      elements.formulaDefs.innerHTML = "";
      for (const def of explanation.formula.definitions) {
        const span = document.createElement("span");
        span.textContent = def;
        elements.formulaDefs.appendChild(span);
      }
    }
    if (elements.formulaSub) {
      elements.formulaSub.textContent = explanation.formula.substitution;
    }

    // Layer 3: Contextual Scientific Caveats (only shown when relevant)
    if (elements.caveatsWrap) {
      elements.caveatsWrap.innerHTML = "";
      const hasCaveats = explanation.caveats.length > 0;
      elements.caveatsWrap.classList.toggle("hidden", !hasCaveats);
      for (const item of explanation.caveats) {
        const p = document.createElement("p");
        p.className = "lab-guide-caveat-item";
        p.textContent = item;
        elements.caveatsWrap.appendChild(p);
      }
    }

    // Highlight active topic button inside the topic bar
    if (elements.topicsWrap) {
      const btns = elements.topicsWrap.querySelectorAll(".lab-guide-topic-btn");
      for (const btn of btns) {
        const active = btn.dataset.topicId === explanation.id;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    const nextKey = `${explanation.id}|${explanation.plainEnglish}`;
    if (nextKey !== lastRenderKey) {
      lastRenderKey = nextKey;
      triggerSpeakingPulse();
    }
  }

  function close({ restoreFocus = false } = {}) {
    const state = store.getState();
    if (state.presentation?.active && presentation) {
      if (onPlayCue) onPlayCue("close");
      presentation.exit({ closeGuide: true });
      if (onAfterClose) onAfterClose({ restoreFocus });
      return;
    }
    if (!state.learning?.open) return;
    if (onPlayCue) onPlayCue("close");
    controller.closeGuide();
    if (onAfterClose) onAfterClose({ restoreFocus });
  }

  function bindEvents() {
    buildTopicButtons();

    if (elements.presentBtn && presentation) {
      elements.presentBtn.addEventListener("click", () => {
        const isPres = Boolean(store.getState().presentation?.active);
        if (isPres) {
          if (onPlayCue) onPlayCue("close");
          presentation.exit({ closeGuide: true });
        } else {
          presentation.start();
        }
      });
    }

    if (elements.toggleBtn) {
      elements.toggleBtn.addEventListener("click", () => {
        const state = store.getState();
        if (state.presentation?.active && presentation) {
          presentation.exit({ closeGuide: false });
          if (onPlayCue) onPlayCue("open");
          controller.openGuide({ topicId: "explain_current" });
          return;
        }
        const isOpen = Boolean(state.learning?.open);
        if (isOpen) {
          close();
        } else {
          if (onPlayCue) onPlayCue("open");
          controller.openGuide({ topicId: state.learning?.topicId || "explain_current" });
        }
      });
    }

    if (elements.closeBtn) {
      elements.closeBtn.addEventListener("click", () => {
        close({ restoreFocus: true });
      });
    }

    if (elements.formulaToggle) {
      elements.formulaToggle.addEventListener("click", () => {
        if (onPlayCue) onPlayCue("open");
        controller.toggleGuideFormula();
      });
    }

    if (presentation) {
      elements.prevBtn?.addEventListener("click", () => presentation.previous());
      elements.nextBtn?.addEventListener("click", () => presentation.next());
      elements.restartBtn?.addEventListener("click", () => presentation.restart());
      elements.exitBtn?.addEventListener("click", () => {
        if (onPlayCue) onPlayCue("close");
        presentation.exit({ closeGuide: true });
      });
      elements.pauseResumeBtn?.addEventListener("click", () => {
        const pres = store.getState().presentation;
        const isPaused = Boolean(
          pres?.status === "paused" ||
            pres?.status === "paused_manual" ||
            pres?.autoPlayPaused ||
            pres?.manualInterrupted
        );
        if (isPaused) {
          presentation.resume();
        } else {
          presentation.pause();
        }
      });
      elements.autoPlayBtn?.addEventListener("click", () => {
        const pres = store.getState().presentation;
        presentation.setAutoPlay(!pres?.autoPlay);
      });
    }
  }

  bindEvents();

  return {
    render,
    close,
    setAutoPlayProgress,
    getTopics: () => GUIDE_TOPICS,
  };
}
