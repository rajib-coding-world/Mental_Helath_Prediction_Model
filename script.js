"use strict";

/* ---------- Configuration ---------- */
const API_BASE_URL = "https://mental-helath-prediction-model.onrender.com";   // change if your FastAPI runs elsewhere
const REQUEST_TIMEOUT_MS = 20000;

const PLATFORMS = ["Facebook","LinkedIn","Instagram","Snapchat","Twitter","YouTube","TikTok",
  "LINE","KakaoTalk","VKontakte","WhatsApp","WeChat"];
const COUNTRIES = ["Afghanistan","Albania","Andorra","Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain","Bangladesh","Belarus","Belgium","Bhutan","Bolivia","Bosnia","Brazil","Bulgaria","Canada","Chile","China","Colombia","Costa Rica","Croatia","Cyprus","Czech Republic","Denmark","Ecuador","Egypt","Estonia","Finland","France","Georgia","Germany","Ghana","Greece","Hong Kong","Hungary","Iceland","India","Indonesia","Iraq","Ireland","Israel","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kosovo","Kuwait","Kyrgyzstan","Latvia","Lebanon","Liechtenstein","Lithuania","Luxembourg","Malaysia","Maldives","Malta","Mexico","Moldova","Monaco","Montenegro","Morocco","Nepal","Netherlands","New Zealand","Nigeria","North Macedonia","Norway","Oman","Pakistan","Panama","Paraguay","Peru","Philippines","Poland","Portugal","Qatar","Romania","Russia","San Marino","Serbia","Singapore","Slovakia","Slovenia","South Africa","South Korea","Spain","Sri Lanka","Sweden","Switzerland","Syria","Taiwan","Tajikistan","Thailand","Trinidad","Turkey","UAE","UK","USA","Ukraine","Uruguay","Uzbekistan","Vatican City","Venezuela","Vietnam","Yemen","Other"];

/* Field rules mirror the Pydantic model */
const RULES = {
  age:                     { label: "Age", type: "int", min: 10, max: 100 },
  gender:                  { label: "Gender", type: "choice" },
  country:                 { label: "Country", type: "text" },
  academic_level:          { label: "Academic level", type: "choice" },
  most_used_platform:      { label: "Platform", type: "choice" },
  purpose_of_use:          { label: "Purpose", type: "choice" },
  avg_daily_usage_hours:   { label: "Daily usage", type: "float", min: 0, max: 24 },
  daily_unlocks:           { label: "Phone unlocks", type: "int", min: 0 },
  study_hours:             { label: "Study hours", type: "float", min: 0, max: 24 },
  physical_activity_hours: { label: "Physical activity", type: "float", min: 0, max: 24 },
  sleep_hours_per_night:   { label: "Sleep hours", type: "float", min: 0, max: 24 },
  stress_level:            { label: "Stress level", type: "choice" },
};

/* ---------- Elements ---------- */
const $ = (id) => document.getElementById(id);
const form = $("predictForm");
const submitBtn = $("submitBtn");
const formAlert = $("formAlert");
const states = ["Empty","Loading","Result","Error"].reduce((o, n) => (o[n] = $("state" + n), o), {});

/* ---------- Setup ---------- */
$("most_used_platform").insertAdjacentHTML("beforeend", PLATFORMS.map(p => `<option>${p}</option>`).join(""));
$("countryList").innerHTML = COUNTRIES.map(c => `<option value="${c}">`).join("");

function showState(name) {
  Object.entries(states).forEach(([k, el]) => (el.hidden = k !== name));
}
function setLoading(on) {
  submitBtn.disabled = on;
  submitBtn.classList.toggle("loading", on);
  submitBtn.querySelector(".btn-label").textContent = on ? "Predicting…" : "Predict score";
}

/* ---------- Validation ---------- */
function setFieldError(name, msg) {
  const wrap = form.querySelector(`[data-field="${name}"]`);
  if (!wrap) return false;
  wrap.classList.toggle("invalid", !!msg);
  wrap.querySelector(".err").textContent = msg || "";
  return true;
}
function clearErrors() {
  Object.keys(RULES).forEach(n => setFieldError(n, ""));
  formAlert.hidden = true;
  formAlert.textContent = "";
}
function showFormAlert(msg) {
  formAlert.textContent = msg;
  formAlert.hidden = false;
}

/** Returns { payload, errors } */
function collect() {
  const payload = {}, errors = {};
  for (const [name, r] of Object.entries(RULES)) {
    const raw = form.elements[name].value.trim();
    if (raw === "") { errors[name] = `${r.label} is required.`; continue; }
    if (r.type === "int" || r.type === "float") {
      const num = Number(raw);
      if (!Number.isFinite(num)) { errors[name] = "Enter a valid number."; continue; }
      if (r.type === "int" && !Number.isInteger(num)) { errors[name] = "Enter a whole number."; continue; }
      if (r.min !== undefined && num < r.min) { errors[name] = `Must be ${r.min} or more.`; continue; }
      if (r.max !== undefined && num > r.max) { errors[name] = `Must be ${r.max} or less.`; continue; }
      payload[name] = num;
    } else {
      payload[name] = raw;
    }
  }
  return { payload, errors };
}

/** Map FastAPI 422 `detail` entries onto form fields */
function applyServerErrors(detail) {
  if (!Array.isArray(detail)) return false;
  const unmatched = [];
  detail.forEach(d => {
    const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
    if (!setFieldError(field, d.msg || "Invalid value.")) unmatched.push(d.msg);
  });
  if (unmatched.length) showFormAlert(unmatched.join(" "));
  const first = form.querySelector(".invalid input, .invalid select");
  if (first) first.focus();
  return true;
}

/* ---------- Result rendering ---------- */
function describe(score) {
  if (score >= 8) return ["Strong wellbeing", "These habits are associated with a high mental health score."];
  if (score >= 6.5) return ["Good wellbeing", "These habits are associated with a healthy score, with some room to improve."];
  if (score >= 5) return ["Moderate wellbeing", "The estimate sits in the middle range. Sleep, activity and screen time are common levers."];
  return ["Lower wellbeing", "These habits are associated with a lower score. Consider more sleep, movement and less screen time."];
}
function renderResult(score) {
  const [title, note] = describe(score);
  $("scoreBand").textContent = title;
  $("scoreNote").textContent = note;
  showState("Result");

  const bar = $("ringBar"), circ = 2 * Math.PI * 52;
  bar.style.strokeDashoffset = circ;
  const pct = Math.min(Math.max(score / 10, 0), 1);
  requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.strokeDashoffset = circ * (1 - pct))));

  const out = $("scoreValue"), start = performance.now(), dur = 1000;
  (function tick(now) {
    const t = Math.min((now - start) / dur, 1);
    out.textContent = (score * (1 - Math.pow(1 - t, 3))).toFixed(2);
    if (t < 1) requestAnimationFrame(tick);
  })(start);
}
function renderError(title, text) {
  $("errorTitle").textContent = title;
  $("errorText").textContent = text;
  showState("Error");
}

/* ---------- Submit ---------- */
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();

  const { payload, errors } = collect();
  if (Object.keys(errors).length) {
    Object.entries(errors).forEach(([n, m]) => setFieldError(n, m));
    form.querySelector(".invalid input, .invalid select")?.focus();
    return;
  }

  setLoading(true);
  showState("Loading");
  if (window.matchMedia("(max-width: 900px)").matches) $("resultPanel").scrollIntoView({ behavior: "smooth", block: "center" });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);

    if (res.status === 422) {
      applyServerErrors(data?.detail);
      showState("Empty");
      showFormAlert("Some values were rejected by the server. Please fix the highlighted fields.");
      return;
    }
    if (!res.ok) {
      const msg = typeof data?.detail === "string" ? data.detail : `The server responded with status ${res.status}.`;
      renderError("The server hit a problem", msg);
      return;
    }
    if (typeof data?.predicted_mental_health_score !== "number") {
      renderError("Unexpected response", "The server did not return a prediction score.");
      return;
    }
    renderResult(data.predicted_mental_health_score);
  } catch (err) {
    if (err.name === "AbortError") {
      renderError("Request timed out", "The server took too long to respond. Please try again.");
    } else {
      renderError("Can't reach the server", `Check that the FastAPI app is running at ${API_BASE_URL} and try again.`);
    }
  } finally {
    clearTimeout(timer);
    setLoading(false);
  }
});

$("retryBtn").addEventListener("click", () => form.requestSubmit());
form.addEventListener("reset", () => { clearErrors(); showState("Empty"); });
form.addEventListener("input", (e) => {
  const wrap = e.target.closest(".field");
  if (wrap?.classList.contains("invalid")) setFieldError(wrap.dataset.field, "");
});
