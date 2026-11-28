/* =========================================================
   MOVE UP Fitness Studio — site settings + behaviour
   Edit the three settings below, save, and refresh the page.
   ========================================================= */

// Opening day, format "YYYY-MM-DD" (6:00 AM India time) or a full ISO date-time.
// Leave empty ("") to show "--" in the countdown.
const LAUNCH_DATE = "";

// How many founding-member spots are taken so far (0–100).
const SPOTS_CLAIMED = 0;

// WhatsApp number in international format, digits only.
const WHATSAPP_NUMBER = "919962301061";

/* ---------- Countdown ---------- */
(function countdown() {
  const els = {
    d: document.getElementById("cd-days"),
    h: document.getElementById("cd-hours"),
    m: document.getElementById("cd-mins"),
    s: document.getElementById("cd-secs"),
    label: document.getElementById("cd-label"),
  };
  const raw = LAUNCH_DATE.trim();
  const target = raw
    ? new Date(raw + (raw.length <= 10 ? "T06:00:00+05:30" : "")).getTime()
    : NaN;
  const pad = (n) => String(n).padStart(2, "0");

  function tick() {
    if (isNaN(target)) {
      els.label.textContent = "COUNTDOWN TO OPENING DAY · [SET LAUNCH DATE]";
      ["d", "h", "m", "s"].forEach((k) => (els[k].textContent = "--"));
      return;
    }
    const diff = Math.max(0, target - Date.now());
    const sec = Math.floor(diff / 1000);
    els.d.textContent = pad(Math.floor(sec / 86400));
    els.h.textContent = pad(Math.floor((sec % 86400) / 3600));
    els.m.textContent = pad(Math.floor((sec % 3600) / 60));
    els.s.textContent = pad(sec % 60);
    els.label.textContent = diff > 0 ? "DOORS OPEN IN" : "WE ARE OPEN";
  }
  tick();
  setInterval(tick, 1000);
})();

/* ---------- Founding-member spots bar ---------- */
(function spots() {
  const claimed = Math.min(100, Math.max(0, SPOTS_CLAIMED));
  document.getElementById("spots-text").textContent = claimed + " of 100 spots claimed";
  document.getElementById("spots-left").textContent = 100 - claimed + " left";
  document.getElementById("spots-bar").style.width = Math.max(claimed, 2) + "%";
})();

/* ---------- Claim form → pre-filled WhatsApp message ---------- */
(function claimForm() {
  const link = document.getElementById("wa-claim");
  const fields = ["f-name", "f-phone", "f-goal", "f-time"].map((id) => document.getElementById(id));

  function update() {
    const [name, phone, goal, time] = fields.map((f) => f.value.trim());
    const msg =
      "Hi Move Up! I want to claim the Founding Member offer.\n" +
      "Name: " + (name || "-") + "\n" +
      "Phone: " + (phone || "-") + "\n" +
      "Goal: " + goal + "\n" +
      "Preferred timing: " + time;
    link.href = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(msg);
  }
  // Also save the claim to the Studio Desk (admin/) when it is opened from the same address.
  let savedKey = "";
  link.addEventListener("click", () => {
    const [name, phone, goal, time] = fields.map((f) => f.value.trim());
    const key = phone.replace(/\D/g, "");
    if (!name || key.length < 10 || key === savedKey || !window.MUStore) return;
    window.MUStore.addLead({ name, phone, program: goal, source: "Website", notes: "Founding member claim. Preferred timing: " + time });
    savedKey = key;
  });
  fields.forEach((f) => f.addEventListener("input", update));
  fields.forEach((f) => f.addEventListener("change", update));
  document.getElementById("claim-form").addEventListener("submit", (e) => e.preventDefault());
  update();
})();
