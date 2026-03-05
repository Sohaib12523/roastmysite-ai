/* ═══════════════════════════════════════════════════════════════════════════
   RoastMySite AI – Frontend Logic
   ═══════════════════════════════════════════════════════════════════════════ */

// ── DOM references ───────────────────────────────────────────────────────────

const form = document.getElementById("roast-form");
const urlInput = document.getElementById("url-input");
const roastBtn = document.getElementById("roast-btn");
const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");
const errorMessage = document.getElementById("error-message");
const results = document.getElementById("results");
const fixBtn = document.getElementById("fix-btn");
const fixLoading = document.getElementById("fix-loading");
const fixResults = document.getElementById("fix-results");

// URL currently being analysed (shared between roast & fix)
let currentUrl = "";

// ── Roast-level labels ───────────────────────────────────────────────────────

const ROAST_LABELS = {
  1: { flames: "🔥", text: "Mild" },
  2: { flames: "🔥🔥", text: "Warm" },
  3: { flames: "🔥🔥🔥", text: "Toasty" },
  4: { flames: "🔥🔥🔥🔥", text: "Brutal" },
  5: { flames: "🔥🔥🔥🔥🔥", text: "Absolutely Scorched" },
};

// ── Event: Roast form submission ─────────────────────────────────────────────

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const url = urlInput.value.trim();
  if (!url) return;

  currentUrl = url;

  // Reset UI states
  showLoading();
  hideError();
  hideResults();
  hideFixResults();

  try {
    const data = await callAnalyze(url, "roast");
    renderRoastResults(data);
  } catch (err) {
    showError(err.message || "Something went wrong. Please try again.");
  } finally {
    hideLoading();
  }
});

// ── Event: "Fix My Website" button ───────────────────────────────────────────

fixBtn.addEventListener("click", async () => {
  if (!currentUrl) return;

  fixBtn.disabled = true;
  fixBtn.textContent = "⏳ Generating…";
  showFixLoading();
  hideFixResults();

  try {
    const data = await callAnalyze(currentUrl, "fix");
    renderFixResults(data);
  } catch (err) {
    showError(err.message || "Failed to generate fixes.");
  } finally {
    hideFixLoading();
    fixBtn.disabled = false;
    fixBtn.textContent = "✨ Fix My Website";
  }
});

// ── API call ─────────────────────────────────────────────────────────────────

/**
 * Sends a POST request to the Netlify serverless function.
 * @param {string} url  - Website URL to analyse
 * @param {string} mode - "roast" or "fix"
 * @returns {Promise<Object>}
 */
async function callAnalyze(url, mode) {
  // Use local Express server when developing locally, Netlify function when deployed
  const isLocal = window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.protocol === "file:";

  const endpoint = isLocal
    ? "http://localhost:3000/api/analyze"
    : "/.netlify/functions/analyze";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, mode }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Analysis failed (HTTP ${res.status})`);
  }

  return res.json();
}

// ── Render: Roast results ────────────────────────────────────────────────────

function renderRoastResults(data) {
  // Show results section immediately so animations are visible
  results.classList.remove("hidden");

  // Roast Meter
  const level = Math.min(5, Math.max(1, data.roastLevel || 3));
  const label = ROAST_LABELS[level];
  document.getElementById("roast-meter").textContent = label.flames;
  document.getElementById("roast-level-text").textContent = `Roast Level: ${label.text}`;

  // Website Score Animation
  const score = Number(data.websiteScore) || 0;
  const scoreText = document.getElementById("score-text");
  const scoreCircle = document.getElementById("score-circle");

  // Reset circle state before starting animation
  scoreCircle.style.transition = "none";
  scoreCircle.style.strokeDashoffset = "251.2";
  scoreText.textContent = "0";

  // Tiny delay to ensure the reset is registered before we start the animation
  setTimeout(() => {
    scoreCircle.style.transition = "stroke-dashoffset 1.5s ease-out";

    // Animate the number
    let currentScoreInt = 0;
    const duration = 1500;
    const startTime = performance.now();

    function updateScore(timestamp) {
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      currentScoreInt = Math.floor(progress * score);
      scoreText.textContent = currentScoreInt;

      if (progress < 1) {
        requestAnimationFrame(updateScore);
      }
    }
    requestAnimationFrame(updateScore);

    // Animate the circle (circumference = 2 * PI * r = 2 * 3.14 * 40 = 251.2)
    const offset = 251.2 - (251.2 * score) / 100;
    scoreCircle.style.strokeDashoffset = offset;
  }, 50);

  // Brutal Roast (Bulleted List)
  const roastContainer = document.getElementById("roast-text");
  roastContainer.innerHTML = "";
  const roastList = document.createElement("ul");
  roastList.className = "space-y-4";

  const roastPoints = Array.isArray(data.brutalRoast)
    ? data.brutalRoast
    : (data.brutalRoast || "").split("\n").filter(p => p.trim());

  roastPoints.forEach((point) => {
    const li = document.createElement("li");
    li.className = "flex items-start gap-3";
    li.innerHTML = `
      <span class="text-emerald-400 mt-1 shrink-0">→</span>
      <span class="text-gray-300 leading-relaxed">${escapeHtml(point)}</span>
    `;
    roastList.appendChild(li);
  });
  roastContainer.appendChild(roastList);

  // Problems list
  const problemsList = document.getElementById("problems-list");
  problemsList.innerHTML = "";
  (data.problems || []).forEach((problem) => {
    const li = document.createElement("li");
    li.className = "flex items-start gap-2";
    li.innerHTML = `<span class="text-red-400 mt-0.5 shrink-0">✕</span>
                    <span>${escapeHtml(problem)}</span>`;
    problemsList.appendChild(li);
  });

  // Suggestions list
  const suggestionsList = document.getElementById("suggestions-list");
  suggestionsList.innerHTML = "";
  (data.suggestions || []).forEach((suggestion) => {
    const li = document.createElement("li");
    li.className = "flex items-start gap-2";
    li.innerHTML = `<span class="text-emerald-400 mt-0.5 shrink-0">→</span>
                    <span>${escapeHtml(suggestion)}</span>`;
    suggestionsList.appendChild(li);
  });

  // Show results section
  results.classList.remove("hidden");

  // Smooth-scroll into view
  setTimeout(() => {
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 100);
}

// ── Render: Fix results ──────────────────────────────────────────────────────

function renderFixResults(data) {
  // Headlines
  const headlinesList = document.getElementById("headlines-list");
  headlinesList.innerHTML = "";
  (data.headlines || []).forEach((h, i) => {
    const li = document.createElement("li");
    li.className = "p-3 rounded-lg bg-white/5 border border-white/5";
    li.innerHTML = `<span class="text-xs text-gray-500 block mb-1">Option ${i + 1}</span>
                    <span class="font-medium">${escapeHtml(h)}</span>`;
    headlinesList.appendChild(li);
  });

  // CTAs
  const ctasList = document.getElementById("ctas-list");
  ctasList.innerHTML = "";
  (data.ctas || []).forEach((cta, i) => {
    const li = document.createElement("li");
    li.className = "p-3 rounded-lg bg-white/5 border border-white/5";
    li.innerHTML = `<span class="text-xs text-gray-500 block mb-1">Option ${i + 1}</span>
                    <span class="font-medium">${escapeHtml(cta)}</span>`;
    ctasList.appendChild(li);
  });

  // Structure (Bulleted List)
  const structureContainer = document.getElementById("structure-text");
  structureContainer.innerHTML = "";
  const structureList = document.createElement("ul");
  structureList.className = "space-y-4";

  const structurePoints = Array.isArray(data.structure)
    ? data.structure
    : (data.structure || "").split("\n").filter(p => p.trim());

  structurePoints.forEach((point) => {
    const li = document.createElement("li");
    li.className = "flex items-start gap-3";
    li.innerHTML = `
      <span class="text-emerald-400 mt-1 shrink-0">→</span>
      <span class="text-gray-300 leading-relaxed">${escapeHtml(point)}</span>
    `;
    structureList.appendChild(li);
  });
  structureContainer.appendChild(structureList);

  // Show & scroll
  fixResults.classList.remove("hidden");
  setTimeout(() => {
    fixResults.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 100);
}

// ── UI state helpers ─────────────────────────────────────────────────────────

function showLoading() {
  loading.classList.remove("hidden");
  loading.classList.add("flex");
  roastBtn.disabled = true;
  roastBtn.textContent = "⏳ Roasting…";
}

function hideLoading() {
  loading.classList.add("hidden");
  loading.classList.remove("flex");
  roastBtn.disabled = false;
  roastBtn.textContent = "🔥 Roast My Website";
}

function showError(msg) {
  errorMessage.textContent = msg;
  errorBox.classList.remove("hidden");
}

function hideError() {
  errorBox.classList.add("hidden");
}

function hideResults() {
  results.classList.add("hidden");
}

function hideFixResults() {
  fixResults.classList.add("hidden");
}

function showFixLoading() {
  fixLoading.classList.remove("hidden");
  fixLoading.classList.add("flex");
}

function hideFixLoading() {
  fixLoading.classList.add("hidden");
  fixLoading.classList.remove("flex");
}

// ── Utility ──────────────────────────────────────────────────────────────────

/** Escape HTML entities to prevent XSS when rendering user/AI content. */
function escapeHtml(text) {
  const el = document.createElement("div");
  el.textContent = text;
  return el.innerHTML;
}
