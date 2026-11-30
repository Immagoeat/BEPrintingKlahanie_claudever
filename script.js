document.getElementById("year").textContent = new Date().getFullYear();

// Keep all displayed email links in sync with BUSINESS_EMAIL
document.querySelectorAll(".js-email").forEach((a) => {
  a.href = `mailto:${BUSINESS_EMAIL}`;
  a.textContent = BUSINESS_EMAIL;
});

// ---- Sticky nav border + mobile menu ----
const nav = document.querySelector(".nav");
const toggle = document.querySelector(".nav-toggle");
const links = document.getElementById("nav-links");

const progress = document.querySelector(".scroll-progress");
let ticking = false;
window.addEventListener("scroll", () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    nav.classList.toggle("scrolled", window.scrollY > 10);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
    ticking = false;
  });
}, { passive: true });

toggle.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});
links.addEventListener("click", (e) => {
  if (e.target.tagName === "A") {
    links.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
  }
});

// ---- Hero: animated print building up layer by layer ----
(function printAnimation() {
  const obj = document.querySelector(".print-object");
  const gantry = document.querySelector(".gantry");
  if (!obj || !gantry) return;

  // Widths (px) describe a vase-like silhouette from bottom to top
  const profile = [];
  const LAYERS = 30;
  for (let i = 0; i < LAYERS; i++) {
    const t = i / (LAYERS - 1);
    const w = 70 + 60 * Math.sin(t * Math.PI * 0.9) - 25 * t + (i < 2 ? 20 : 0);
    profile.push(Math.round(w));
  }
  const layers = profile.map((w) => {
    const el = document.createElement("div");
    el.className = "layer";
    el.style.width = `${w}px`;
    obj.appendChild(el);
    return el;
  });

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const baseBottom = getComputedStyle(gantry).bottom;
  const LAYER_H = 7; // 6px layer + 1px gap

  if (reduced) {
    layers.forEach((l) => l.classList.add("on"));
    gantry.style.bottom = `calc(${baseBottom} + ${LAYERS * LAYER_H}px)`;
    return;
  }

  let i = 0;
  function step() {
    if (i < layers.length) {
      layers[i].classList.add("on");
      i++;
      gantry.style.bottom = `calc(${baseBottom} + ${i * LAYER_H}px)`;
      setTimeout(step, 380);
    } else {
      // pause on the finished print, then start again
      setTimeout(() => {
        layers.forEach((l) => l.classList.remove("on"));
        gantry.style.bottom = baseBottom;
        i = 0;
        setTimeout(step, 600);
      }, 2500);
    }
  }
  setTimeout(step, 500);
})();

// ---- Service area map ----
// Center of the on-location service area. The radius is SERVICE_RADIUS_MILES in config.js.
const SERVICE_CENTER = [47.5763, -122.0098]; // Klahanie, Sammamish WA

(function serviceMap() {
  const el = document.getElementById("service-map");
  if (!el || typeof L === "undefined") return;
  const map = L.map(el, { scrollWheelZoom: false, attributionControl: true }).setView(SERVICE_CENTER, 10);
  const esri = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
  L.tileLayer(esri + "World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 16,
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors",
  }).addTo(map);
  L.tileLayer(esri + "World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 16, pane: "shadowPane",
  }).addTo(map);

  const circle = L.circle(SERVICE_CENTER, {
    radius: SERVICE_RADIUS_MILES * 1609.34,
    color: "#ff6b2c", weight: 2, fillColor: "#ff6b2c", fillOpacity: 0.07,
  }).addTo(map);

  const pin = L.divIcon({ className: "", html: '<div class="map-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
  L.marker(SERVICE_CENTER, { icon: pin, keyboard: false })
    .addTo(map)
    .bindPopup("<strong>BEprinting</strong><br>Drop-off in Klahanie, Sammamish");

  map.fitBounds(circle.getBounds(), { padding: [10, 10] });
  window.addEventListener("resize", () => map.invalidateSize());
})();

// ---- Reveal sections on scroll ----
const revealEls = document.querySelectorAll(".card, .problem, .option, .steps li, .faq details, .section-head");
revealEls.forEach((el) => {
  el.classList.add("reveal");
  // Stagger items that sit side by side in a grid.
  const siblings = [...el.parentElement.children].filter((c) => c.matches(".card, .problem, .option, .steps li"));
  const i = siblings.indexOf(el);
  if (i > 0) el.style.setProperty("--d", `${(i % 6) * 90}ms`);
});
const io = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      io.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
revealEls.forEach((el) => io.observe(el));

// ---- Booking form -> Web3Forms (email to the business), mailto as fallback ----
const form = document.getElementById("quote-form");
const status = form.querySelector(".form-status");
const submitBtn = form.querySelector('button[type="submit"]');
const addressField = document.getElementById("address-field");
const hasKey = /^[0-9a-f-]{36}$/i.test(WEB3FORMS_ACCESS_KEY);

function syncVisit() {
  const onsite = form.elements.visit.value === "On-location";
  addressField.hidden = !onsite;
  if (!onsite) form.elements.address.classList.remove("invalid");
}
form.addEventListener("change", (e) => { if (e.target.name === "visit") syncVisit(); });
syncVisit();

function setStatus(msg, kind) {
  status.textContent = msg;
  status.className = `form-status ${kind || ""}`;
}

function validate(data) {
  let firstBad = null;
  const required = ["name", "email", "details"];
  if (data.visit === "On-location") required.splice(2, 0, "address");
  required.forEach((key) => {
    const input = form.elements[key];
    const bad = !input.value.trim() || (key === "email" && !input.checkValidity());
    input.classList.toggle("invalid", bad);
    if (bad && !firstBad) firstBad = input;
  });
  return firstBad;
}

function buildMessage(data) {
  const subject = `${data.service} request (${data.visit}) from ${data.name}`;
  const lines = [
    `Service: ${data.service}`,
    `Service type: ${data.visit}`,
    ...(data.visit === "On-location" ? [`Address / city: ${data.address}`] : []),
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone || "-"}`,
    `Printer: ${data.printer || "-"}`,
    `Requested time: ${data.slot ? fmtSlot(data.slot, booking.tz) + " (Pacific)" : "No preference"}`,
    "",
    "Details:",
    data.details,
  ];
  return { subject, body: lines.join("\n") };
}

function openMailto({ subject, body }) {
  window.location.href =
    `mailto:${BUSINESS_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function sendViaWeb3Forms(data, msg) {
  const payload = {
    access_key: WEB3FORMS_ACCESS_KEY,
    subject: msg.subject,
    from_name: "BEprinting website",
    replyto: data.email,
    botcheck: data.botcheck || "",
    "Service": data.service,
    "Service type": data.visit,
    ...(data.visit === "On-location" ? { "Address / city": data.address } : {}),
    "Name": data.name,
    "Email": data.email,
    "Phone": data.phone || "-",
    "Printer": data.printer || "-",
    "Requested time": data.slot ? `${fmtSlot(data.slot, booking.tz)} (Pacific)` : "No preference",
    "Details": data.details,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) throw new Error(json.message || `HTTP ${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

// ---- Accounts: prefill for signed-in customers, pick a saved printer ----
const savedField = document.getElementById("saved-printer-field");
const printerInput = form.elements.printer;
let me = null;          // signed-in user's profile
let myPrinters = [];

(async function prefillFromAccount() {
  if (typeof db === "undefined" || !db) return;
  document.getElementById("account-hint").hidden = false;
  try {
    me = await getMyProfile();
    if (!me) return;
    document.getElementById("account-hint").hidden = true;
    const { data, error } = await db.from("printers").select("*").eq("owner_id", me.id).order("created_at");
    if (error) throw error;
    myPrinters = data;
  } catch (err) {
    console.warn("Couldn't load account for booking form:", err);
    return;
  }
  const f = form.elements;
  if (!f.name.value) f.name.value = me.full_name || "";
  if (!f.email.value) f.email.value = me.email || "";
  if (!f.phone.value) f.phone.value = me.phone || "";
  if (!f.address.value) f.address.value = me.address || "";
  if (myPrinters.length) {
    f.saved_printer.innerHTML = myPrinters.map((p) => `<option value="${p.id}">${esc(printerName(p))}</option>`).join("") +
      `<option value="">Another printer (not saved)</option>`;
    const wanted = new URLSearchParams(location.search).get("printer");
    if (wanted && myPrinters.some((p) => p.id === wanted)) f.saved_printer.value = wanted;
    savedField.hidden = false;
    syncSavedPrinter();
  }
})();

function syncSavedPrinter() {
  const p = myPrinters.find((x) => x.id === form.elements.saved_printer.value);
  printerInput.closest(".field").hidden = !!p;
  if (p) printerInput.value = printerName(p);
  else if (myPrinters.some((x) => printerName(x) === printerInput.value)) printerInput.value = "";
}
form.elements.saved_printer.addEventListener("change", syncSavedPrinter);

function resetForm() {
  form.reset();
  syncVisit();
  if (me) {
    const f = form.elements;
    f.name.value = me.full_name || ""; f.email.value = me.email || "";
    f.phone.value = me.phone || ""; f.address.value = me.address || "";
    if (myPrinters.length) syncSavedPrinter();
  }
}

// Save the request to the database (shows up in the dashboard).
async function saveToDatabase(data) {
  if (typeof db === "undefined" || !db) return false;
  const row = {
    customer_id: me?.id || null,
    printer_id: data.saved_printer || null,
    name: data.name.trim().slice(0, 200),
    email: data.email.trim().slice(0, 320),
    phone: nullIfBlank(data.phone)?.slice(0, 50) ?? null,
    service: data.service,
    visit: data.visit,
    address: data.visit === "On-location" ? data.address.trim().slice(0, 500) : null,
    printer_text: nullIfBlank(data.printer)?.slice(0, 200) ?? null,
    scheduled_for: data.slot || null,
    details: data.details.trim().slice(0, 5000),
  };
  const { error } = await db.from("service_requests").insert(row);
  if (error) throw error;
  return true;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));

  const firstBad = validate(data);
  if (firstBad) {
    setStatus("Please fill in the required fields marked with *.", "error");
    firstBad.focus();
    return;
  }

  // Bots fill the hidden honeypot field; silently pretend success.
  if (data.botcheck) {
    resetForm();
    setStatus("Thanks! Your request has been sent.", "ok");
    return;
  }

  const msg = buildMessage(data);
  const dbOn = typeof db !== "undefined" && !!db;

  if (!hasKey && !dbOn) {
    openMailto(msg);
    setStatus("Your email app should open now. Press send to finish your request.", "ok");
    return;
  }

  submitBtn.disabled = true;
  const label = submitBtn.textContent;
  submitBtn.textContent = "Sending…";
  setStatus("", "");
  let saved = false, emailed = false;
  try {
    // Save first, then email. Either one succeeding means the request reached us.
    try { saved = await saveToDatabase(data); }
    catch (err) {
      if (/SLOT_UNAVAILABLE/.test(err?.message || "")) {
        console.warn("Chosen time was taken before submitting.");
        setStatus("Sorry, someone just booked that time. Please pick another time and send again.", "error");
        clearSlot();
        await loadSlots();
        document.getElementById("slot-field").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      console.error("Saving request failed:", err);
    }
    if (hasKey) {
      try { await sendViaWeb3Forms(data, msg); emailed = true; }
      catch (err) { console.error("Emailing request failed:", err); }
    }
    if (saved || emailed) {
      const when = data.slot ? fmtSlot(data.slot, booking.tz) : "";
      resetForm();
      clearSlot();
      if (saved && data.slot) loadSlots();
      const track = me && saved ? ` You can follow its status in <a href="account.html#requests">your account</a>.` : "";
      setStatus(
        when && saved
          ? `Thanks, ${data.name.split(" ")[0]}! You're booked for ${when}. We'll confirm by email at ${data.email}.`
          : when
            ? `Thanks, ${data.name.split(" ")[0]}! We got your request for ${when} and will confirm by email at ${data.email}.`
            : `Thanks, ${data.name.split(" ")[0]}! Your request has been sent. We'll reply to ${data.email} soon.`,
        "ok");
      if (track) status.insertAdjacentHTML("beforeend", track);
    } else {
      setStatus(`Sorry, we couldn't send that automatically. Opening your email app instead. You can also email ${BUSINESS_EMAIL} directly.`, "error");
      openMailto(msg);
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = label;
  }
});

form.addEventListener("input", (e) => e.target.classList.remove("invalid"));

// ---- Printer search on the booking form ----
attachPrinterSearch(form.elements.printer, ({ brand, model }) => {
  form.elements.printer.value = `${brand} ${model}`;
  form.elements.details.focus();
});

// ---- Booking time picker ----
const booking = { tz: "America/Los_Angeles", slots: [], byDay: {}, days: [], day: null };
const slotField = document.getElementById("slot-field");
const slotDays = document.getElementById("slot-days");
const slotTimes = document.getElementById("slot-times");
const slotSummary = document.getElementById("slot-summary");

async function loadSlots() {
  if (typeof db === "undefined" || !db) return;
  try {
    const { data: cfg, error: cErr } = await db.from("schedule_settings").select("booking_enabled, timezone, days_ahead").eq("id", 1).maybeSingle();
    if (cErr) throw cErr;
    if (!cfg || !cfg.booking_enabled) { slotField.hidden = true; return; }
    booking.tz = cfg.timezone;
    const today = ymdInTz(new Date(), booking.tz);
    const last = addDaysYmd(today, cfg.days_ahead);
    const { data, error } = await db.rpc("available_slots", { p_from: today, p_to: last });
    if (error) throw error;
    booking.slots = (data || []).map((row) => (typeof row === "string" ? row : row.available_slots));
    booking.byDay = {};
    for (const iso of booking.slots) (booking.byDay[ymdInTz(new Date(iso), booking.tz)] ||= []).push(iso);
    booking.days = [];
    for (let d = today; d <= last; d = addDaysYmd(d, 1)) booking.days.push(d);
    if (!booking.slots.length) { slotField.hidden = true; return; }
    if (!booking.day || !booking.byDay[booking.day]) booking.day = booking.days.find((d) => booking.byDay[d]);
    slotField.hidden = false;
    renderDays();
    renderTimes();
  } catch (err) {
    console.warn("Couldn't load booking times:", err);
    slotField.hidden = true;
  }
}

function renderDays() {
  slotDays.innerHTML = booking.days.map((d, i) => {
    const n = (booking.byDay[d] || []).length;
    return `<button type="button" class="slot-day" data-day="${d}" aria-pressed="${d === booking.day}" ${n ? "" : "disabled"} style="--i:${Math.min(i, 14)}"
      aria-label="${esc(fmtYmd(d, { weekday: "long", month: "long", day: "numeric" }))}, ${n ? `${n} times open` : "no times"}">
      <span class="d-dow">${esc(fmtYmd(d, { weekday: "short" }))}</span>
      <span class="d-num">${Number(d.slice(8))}</span>
      <span class="d-sub">${n ? esc(fmtYmd(d, { month: "short" })) : "Full"}</span>
    </button>`;
  }).join("");
}

function renderTimes() {
  const list = booking.byDay[booking.day] || [];
  const picked = form.elements.slot.value;
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  slotTimes.innerHTML = list.length
    ? list.map((iso, i) => `<button type="button" class="slot-time" data-slot="${iso}" aria-pressed="${iso === picked}" style="--i:${i}">${esc(fmtTimeInTz(iso, booking.tz))}</button>`).join("") +
      (localTz !== booking.tz ? `<p class="slot-empty">Times are Pacific time.</p>` : "")
    : `<p class="slot-empty">No open times on this day.</p>`;
}

function clearSlot() {
  form.elements.slot.value = "";
  slotSummary.hidden = true;
  slotTimes.querySelectorAll(".slot-time").forEach((b) => b.setAttribute("aria-pressed", "false"));
}

slotDays.addEventListener("click", (e) => {
  const btn = e.target.closest(".slot-day");
  if (!btn || btn.disabled) return;
  booking.day = btn.dataset.day;
  slotDays.querySelectorAll(".slot-day").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  renderTimes();
});
slotTimes.addEventListener("click", (e) => {
  const btn = e.target.closest(".slot-time");
  if (!btn) return;
  if (form.elements.slot.value === btn.dataset.slot) return clearSlot();
  form.elements.slot.value = btn.dataset.slot;
  slotTimes.querySelectorAll(".slot-time").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  slotSummary.innerHTML = `<span>✓ ${esc(fmtSlot(btn.dataset.slot, booking.tz))}</span><button type="button" data-clear>Clear</button>`;
  slotSummary.hidden = false;
});
slotSummary.addEventListener("click", (e) => { if (e.target.closest("[data-clear]")) clearSlot(); });
slotField.querySelectorAll(".slot-scroll").forEach((b) => b.addEventListener("click", () => {
  slotDays.scrollBy({ left: Number(b.dataset.dir) * slotDays.clientWidth * 0.8, behavior: "smooth" });
}));

loadSlots();

