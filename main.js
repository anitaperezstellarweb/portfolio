/* =================================================================
   main.js — Portfolio interactivity for Anita Perez
   -----------------------------------------------------------------
   Two self-contained widgets:
     A. Palette Lab  — generates a color palette and checks each
                       swatch against WCAG AA contrast requirements.
     B. Focus Timer  — a calm countdown timer with start / pause /
                       reset and a duration picker.

   Design notes:
     - No layout or responsiveness is controlled here; that is CSS's
       job. JavaScript only handles behavior and content.
     - Each widget is wrapped in its own init function and only runs
       if its elements exist on the page, so the script is safe to
       load anywhere.
   ================================================================= */

"use strict";


/* =================================================================
   A. PALETTE LAB
   ================================================================= */
function initPaletteLab() {
  const swatchContainer = document.getElementById("palette-swatches");
  const contrastReadout = document.getElementById("palette-contrast");
  const generateButton  = document.getElementById("palette-generate");
  const copyButton      = document.getElementById("palette-copy");

  // If the widget isn't on this page, do nothing.
  if (!swatchContainer || !generateButton) return;

  // Holds the current palette as an array of hex strings.
  let currentPalette = [];

  /* ---- Color helpers ---------------------------------------- */

  // Build a random hex color, e.g. "#a3f0c1".
  function randomHex() {
    const value = Math.floor(Math.random() * 0xffffff);
    return "#" + value.toString(16).padStart(6, "0");
  }

  // Convert a hex string to an {r, g, b} object (0–255).
  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    return {
      r: parseInt(clean.substring(0, 2), 16),
      g: parseInt(clean.substring(2, 4), 16),
      b: parseInt(clean.substring(4, 6), 16)
    };
  }

  // Relative luminance per the WCAG 2.1 formula.
  function relativeLuminance({ r, g, b }) {
    const channel = function (c) {
      const sRGB = c / 255;
      return sRGB <= 0.03928
        ? sRGB / 12.92
        : Math.pow((sRGB + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  // Contrast ratio between two luminance values (1 to 21).
  function contrastRatio(lumA, lumB) {
    const lighter = Math.max(lumA, lumB);
    const darker  = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
  }

  // Decide whether black or white text reads better on a background,
  // and report whether that pairing passes WCAG AA (>= 4.5:1).
  function bestTextColor(bgHex) {
    const bgLum    = relativeLuminance(hexToRgb(bgHex));
    const whiteLum = 1;       // luminance of #ffffff
    const blackLum = 0;       // luminance of #000000

    const ratioOnWhite = contrastRatio(bgLum, whiteLum);
    const ratioOnBlack = contrastRatio(bgLum, blackLum);

    const useWhite = ratioOnWhite >= ratioOnBlack;
    const ratio    = useWhite ? ratioOnWhite : ratioOnBlack;

    return {
      textColor: useWhite ? "#ffffff" : "#000000",
      ratio: ratio,
      passesAA: ratio >= 4.5
    };
  }

  /* ---- Rendering -------------------------------------------- */

  // Build the five swatches in the DOM from the current palette.
  function renderPalette() {
    swatchContainer.innerHTML = "";   // clear previous swatches

    currentPalette.forEach(function (hex) {
      const result = bestTextColor(hex);

      const swatch = document.createElement("div");
      swatch.className = "palette-swatch";
      swatch.style.backgroundColor = hex;
      swatch.style.color = result.textColor;
      swatch.textContent = hex.toUpperCase();

      // Make each swatch keyboard-focusable and announce its status.
      swatch.tabIndex = 0;
      const verdict = result.passesAA ? "passes" : "fails";
      swatch.setAttribute(
        "aria-label",
        hex + ", " + result.textColor.replace("#ffffff", "white")
              .replace("#000000", "black")
        + " text " + verdict + " WCAG AA"
      );

      swatchContainer.appendChild(swatch);
    });
  }

  // Summarize how many swatches pass AA, shown in the live region.
  function renderContrastSummary() {
    const passing = currentPalette.filter(function (hex) {
      return bestTextColor(hex).passesAA;
    }).length;

    contrastReadout.innerHTML =
      "<strong>" + passing + " of " + currentPalette.length + "</strong>" +
      " swatches pass WCAG AA for text contrast.";
  }

  /* ---- Actions ---------------------------------------------- */

  // Generate a fresh palette of five colors and render everything.
  function generatePalette() {
    currentPalette = [];
    for (let i = 0; i < 5; i++) {
      currentPalette.push(randomHex());
    }
    renderPalette();
    renderContrastSummary();
  }

  // Copy the current hex values to the clipboard.
  function copyPalette() {
    if (currentPalette.length === 0) return;

    const text = currentPalette.map(function (h) {
      return h.toUpperCase();
    }).join(", ");

    navigator.clipboard.writeText(text).then(function () {
      const original = copyButton.textContent;
      copyButton.textContent = "Copied!";
      setTimeout(function () {
        copyButton.textContent = original;
      }, 1500);
    }).catch(function () {
      // Clipboard can fail on insecure origins; fail quietly.
      contrastReadout.textContent = "Couldn't copy — try selecting manually.";
    });
  }

  /* ---- Wire up events --------------------------------------- */
  generateButton.addEventListener("click", generatePalette);
  if (copyButton) copyButton.addEventListener("click", copyPalette);

  // Start with a palette already on screen.
  generatePalette();
}


/* =================================================================
   B. FOCUS TIMER
   ================================================================= */
function initFocusTimer() {
  const display      = document.getElementById("timer-time");
  const startButton  = document.getElementById("timer-start");
  const resetButton  = document.getElementById("timer-reset");
  const durationInputs = document.querySelectorAll('input[name="duration"]');

  if (!display || !startButton) return;

  let totalSeconds   = 25 * 60;   // current countdown target
  let secondsLeft    = totalSeconds;
  let intervalId     = null;      // holds the active setInterval
  let isRunning      = false;

  /* ---- Display ---------------------------------------------- */

  // Format seconds as MM:SS and update both the text and the
  // machine-readable datetime attribute on the <time> element.
  function updateDisplay() {
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = secondsLeft % 60;

    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");

    display.textContent = mm + ":" + ss;
    display.setAttribute("datetime", "PT" + minutes + "M" + seconds + "S");
  }

  /* ---- Controls --------------------------------------------- */

  function startTimer() {
    if (isRunning) {            // already running -> pause instead
      pauseTimer();
      return;
    }

    isRunning = true;
    startButton.textContent = "Pause";

    intervalId = setInterval(function () {
      secondsLeft--;
      updateDisplay();

      if (secondsLeft <= 0) {
        finishTimer();
      }
    }, 1000);
  }

  function pauseTimer() {
    isRunning = false;
    startButton.textContent = "Resume";
    clearInterval(intervalId);
  }

  function resetTimer() {
    clearInterval(intervalId);
    isRunning = false;
    secondsLeft = totalSeconds;
    startButton.textContent = "Start";
    updateDisplay();
  }

  // Called when the countdown reaches zero.
  function finishTimer() {
    clearInterval(intervalId);
    isRunning = false;
    secondsLeft = totalSeconds;
    startButton.textContent = "Start";
    updateDisplay();
    // Calm-tech: a gentle text cue, no jarring sound or alert box.
    display.textContent = "Done";
  }

  // When the user picks a new duration, reset to that length.
  function changeDuration(event) {
    const minutes = parseInt(event.target.value, 10);
    totalSeconds = minutes * 60;
    resetTimer();
  }

  /* ---- Wire up events --------------------------------------- */
  startButton.addEventListener("click", startTimer);
  if (resetButton) resetButton.addEventListener("click", resetTimer);

  durationInputs.forEach(function (input) {
    input.addEventListener("change", changeDuration);
  });

  // Show the initial time on load.
  updateDisplay();
}


/* =================================================================
   INITIALIZE everything once the DOM is ready.
   ================================================================= */
document.addEventListener("DOMContentLoaded", function () {
  initPaletteLab();
  initFocusTimer();
});
