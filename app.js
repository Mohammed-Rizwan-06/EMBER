// ============================================================
// EMBER — Emotional Risk Scoring Engine
// All logic runs in browser. Nothing sent to any server.
// ============================================================

// --- CONFIGURATION ---
const QUESTIONS = [
  { id: "q_mood",    label: "How would you rate your mood today?",      weight: 0.30, low: "Very low", high: "Very good" },
  { id: "q_sleep",   label: "How well did you sleep last night?",       weight: 0.20, low: "Very poor", high: "Excellent" },
  { id: "q_social",  label: "How connected do you feel to others?",     weight: 0.20, low: "Isolated", high: "Very connected" },
  { id: "q_energy",  label: "How is your energy level today?",          weight: 0.15, low: "Exhausted", high: "Full energy" },
  { id: "q_hope",    label: "How hopeful do you feel about tomorrow?",  weight: 0.15, low: "Hopeless", high: "Very hopeful" },
];

const RISK_KEYWORDS = {
  "-3": ["hopeless","worthless","suicidal","can't go on","end it","no point"],
  "-2": ["exhausted","empty","lonely","nothing matters","hate myself","overwhelmed"],
  "-1": ["sad","tired","anxious","worried","stressed","struggling","down"],
  "+1": ["okay","fine","managing","getting by"],
  "+2": ["good","better","happy","grateful","calm","motivated"],
  "+3": ["amazing","great","excited","wonderful","hopeful","joyful"],
};

const NUDGES = {
  low:    ["You're doing well. Keep checking in — it takes 30 seconds and builds self-awareness over time.",
           "Great to see a low-risk score. Remember: small daily actions protect mental health long-term."],
  medium: ["You seem to be carrying some weight today. That's okay. Consider reaching out to a friend or taking a short walk.",
           "Your score suggests a bit of strain. Be gentle with yourself today. Is there one small thing that could help?"],
  high:   ["EMBER is noticing some signals that suggest you may be struggling. You don't have to face this alone. iCall helpline: 9152987821",
           "Your check-in suggests this is a hard day. Please consider talking to someone — a friend, counselor, or helpline."],
};

// --- RENDER QUESTIONS ---
function renderQuestions() {
  const container = document.getElementById("questions");
  container.innerHTML = QUESTIONS.map(q => `
    <div>
      <div class="flex justify-between items-center mb-1">
        <label class="text-sm" style="color:#ccc">${q.label}</label>
        <span id="${q.id}_val" class="text-sm font-medium" style="color:#818cf8">5</span>
      </div>
      <div class="flex items-center gap-3">
        <span class="text-xs" style="color:#666">${q.low}</span>
        <input type="range" min="1" max="10" value="5" id="${q.id}"
          class="flex-1" oninput="updateSlider('${q.id}')">
        <span class="text-xs" style="color:#666">${q.high}</span>
      </div>
    </div>
  `).join("");
}

function updateSlider(id) {
  const val = document.getElementById(id).value;
  document.getElementById(id + "_val").textContent = val;
}

// --- CORE SCORING ENGINE ---
function calculateRiskScore() {
  // Step 1: Score each question (higher slider = lower risk)
  let questionScore = 0;
  QUESTIONS.forEach(q => {
    const val = parseInt(document.getElementById(q.id).value);
    // Normalize: slider 1-10 → risk contribution (10 = best = 0 risk, 1 = worst = 1.0 risk)
    const normalizedRisk = (10 - val) / 9;
    questionScore += normalizedRisk * q.weight;
  });

  // Step 2: Journal sentiment score
  const journalText = document.getElementById("journalInput").value.toLowerCase();
  let sentimentScore = 0;
  let wordCount = 0;
  Object.entries(RISK_KEYWORDS).forEach(([points, words]) => {
    words.forEach(word => {
      if (journalText.includes(word)) {
        sentimentScore += parseInt(points);
        wordCount++;
      }
    });
  });
  // Normalize sentiment: convert to -0.15 to +0.15 range
  const sentimentAdj = wordCount > 0 ? Math.max(-0.15, Math.min(0.15, -sentimentScore / 15)) : 0;

  // Step 3: Combine
  let finalScore = questionScore + sentimentAdj;
  finalScore = Math.max(0, Math.min(1, finalScore)); // clamp to [0, 1]

  return Math.round(finalScore * 100) / 100; // round to 2dp
}

function recalculate() {
  const score = calculateRiskScore();
  updateGauge(score);
}

// --- GAUGE UPDATE ---
function updateGauge(score) {
  const arc = document.getElementById("gaugeArc");
  const label = document.getElementById("gaugeLabel");
  const scoreEl = document.getElementById("gaugeScore");

  const maxDash = 251;
  const offset = maxDash - (score * maxDash);
  arc.style.strokeDashoffset = offset;

  scoreEl.textContent = score.toFixed(2);

  if (score < 0.35) {
    arc.style.stroke = "#4ade80";
    label.textContent = "Low risk";
    label.style.fill = "#4ade80";
  } else if (score < 0.65) {
    arc.style.stroke = "#fbbf24";
    label.textContent = "Moderate risk";
    label.style.fill = "#fbbf24";
  } else {
    arc.style.stroke = "#f87171";
    label.textContent = "High risk";
    label.style.fill = "#f87171";
  }
}

// --- SUBMIT & SAVE ---
function submitCheckIn() {
  const score = calculateRiskScore();
  updateGauge(score);

  // Show nudge
  const band = score < 0.35 ? "low" : score < 0.65 ? "medium" : "high";
  const messages = NUDGES[band];
  const msg = messages[Math.floor(Math.random() * messages.length)];
  document.getElementById("nudgeText").textContent = msg;
  document.getElementById("nudgeCard").classList.remove("hidden");

  // Save to localStorage (score + date only — no raw answers)
  const history = JSON.parse(localStorage.getItem("ember_history") || "[]");
  history.push({ date: new Date().toLocaleDateString("en-IN"), score: score });
  // Keep last 7 entries
  if (history.length > 7) history.shift();
  localStorage.setItem("ember_history", JSON.stringify(history));

  // Update chart and privacy panel
  renderTrendChart();
  renderPrivacyPanel();
}

// --- TREND CHART ---
let chartInstance = null;
function renderTrendChart() {
  const history = JSON.parse(localStorage.getItem("ember_history") || "[]");
  const labels = history.map(e => e.date);
  const data = history.map(e => e.score);

  if (chartInstance) chartInstance.destroy();

  const ctx = document.getElementById("trendChart").getContext("2d");
  chartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels.length ? labels : ["No data yet"],
      datasets: [{
        label: "Risk score",
        data: data.length ? data : [null],
        borderColor: "#818cf8",
        backgroundColor: "rgba(129,140,248,0.08)",
        pointBackgroundColor: "#818cf8",
        tension: 0.4,
        fill: true,
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: { min: 0, max: 1, ticks: { color: "#666" }, grid: { color: "#1e1e26" } },
        x: { ticks: { color: "#666" }, grid: { color: "#1e1e26" } }
      },
      plugins: { legend: { display: false } }
    }
  });
}

// --- PRIVACY PANEL ---
function renderPrivacyPanel() {
  const panel = document.getElementById("privacyPanel");
  const history = JSON.parse(localStorage.getItem("ember_history") || "[]");
  if (history.length === 0) {
    panel.innerHTML = `<p style="color:#555">No data saved yet.</p>`;
    return;
  }
  panel.innerHTML = `
    <p style="color:#666">Stored in localStorage (this browser only):</p>
    ${history.map(e => `<div style="color:#4ade80">{ date: "${e.date}", score: ${e.score} }</div>`).join("")}
    <p style="color:#555;margin-top:8px">— No names, no messages, no raw answers stored —</p>
  `;
}

function clearAllData() {
  localStorage.removeItem("ember_history");
  renderTrendChart();
  renderPrivacyPanel();
  alert("All data cleared from this device.");
}

// --- INIT ---
renderQuestions();
renderTrendChart();
renderPrivacyPanel();