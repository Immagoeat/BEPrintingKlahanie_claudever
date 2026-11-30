// Shared helpers for every page: Supabase client, session, formatting, dialogs.
// Requires config.js and (optionally) the supabase-js CDN script to be loaded first.

const db = (window.supabase && SUPABASE_URL && !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_KEY.startsWith("YOUR_"))
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

const STATUSES = {
  new:           { label: "New",             cls: "s-new" },
  scheduled:     { label: "Scheduled",       cls: "s-scheduled" },
  in_progress:   { label: "In progress",     cls: "s-progress" },
  waiting_parts: { label: "Waiting on parts", cls: "s-waiting" },
  completed:     { label: "Completed",       cls: "s-done" },
  cancelled:     { label: "Cancelled",       cls: "s-cancelled" },
};
const OPEN_STATUSES = ["new", "scheduled", "in_progress", "waiting_parts"];
const RECORD_KINDS = ["Diagnosis", "Repair", "Maintenance", "Upgrade", "Assembly", "Other"];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmtDate(v) {
  if (!v) return "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00") : new Date(v);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function fmtDateTime(v) {
  if (!v) return "";
  return new Date(v).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}
function fmtMoney(v) {
  return v == null || v === "" ? "" : Number(v).toLocaleString(undefined, { style: "currency", currency: "USD" });
}
// <input type="datetime-local"> <-> ISO
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v) { return v ? new Date(v).toISOString() : null; }

function statusPill(status) {
  const s = STATUSES[status] || { label: status, cls: "" };
  return `<span class="pill ${s.cls}">${esc(s.label)}</span>`;
}
function printerName(p) {
  if (!p) return "";
  const base = [p.brand, p.model].filter(Boolean).join(" ");
  return p.nickname ? `${p.nickname} (${base})` : base;
}
function nullIfBlank(v) { v = (v ?? "").toString().trim(); return v === "" ? null : v; }

function toast(msg, kind = "ok") {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = `toast show ${kind}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 3500);
}

function friendlyError(err) {
  const m = err?.message || String(err);
  if (/Invalid login credentials/i.test(m)) return "That email and password don't match. Please try again.";
  if (/Email not confirmed/i.test(m)) return "Please confirm your email first. Check your inbox for the link we sent.";
  if (/User already registered/i.test(m)) return "An account with that email already exists. Try signing in instead.";
  if (/Password should be/i.test(m)) return m;
  if (/SLOT_UNAVAILABLE/.test(m)) return "That time is no longer available. Please pick another time.";
  if (/rate limit/i.test(m)) return "Too many attempts. Please wait a minute and try again.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  return m;
}

async function getSession() {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  return data.session;
}
async function getMyProfile() {
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await db.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (error) throw error;
  return data;
}

// Button busy state for async actions.
async function withBusy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Saving…";
  try { return await fn(); }
  finally { btn.disabled = false; btn.textContent = label; }
}

// Opens #printer-dialog (present on account.html and admin.html) to add/edit a printer.
// Resolves with the form values, or null if cancelled.
function openPrinterDialog(printer) {
  const dlg = $("#printer-dialog");
  const form = $("form", dlg);
  form.reset();
  $("h2", dlg).textContent = printer ? "Edit printer" : "Add a printer";
  const picked = $(".js-picked", dlg), hint = $(".js-picked-hint", dlg);
  if (picked) { picked.hidden = true; hint.hidden = false; }
  for (const k of ["brand", "model", "nickname", "printer_type", "serial", "notes"]) {
    if (printer && printer[k] != null) form.elements[k].value = printer[k];
  }
  dlg.showModal();
  if (!printer) $(".js-printer-search", dlg)?.focus();
  return new Promise((resolve) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      if (e.submitter?.value === "cancel") { dlg.close(); return resolve(null); }
      if (!form.elements.model.value.trim()) { form.elements.model.focus(); return; }
      const f = Object.fromEntries(new FormData(form));
      dlg.close();
      resolve({
        brand: nullIfBlank(f.brand),
        model: f.model.trim(),
        nickname: nullIfBlank(f.nickname),
        printer_type: f.printer_type,
        serial: nullIfBlank(f.serial),
        notes: nullIfBlank(f.notes),
      });
    };
    dlg.oncancel = () => resolve(null);
  });
}

function confirmDialog(message, okLabel = "Delete", noLabel = "Keep it") {
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.className = "dialog dialog-small";
    dlg.innerHTML = `<form method="dialog"><p>${esc(message)}</p>
      <div class="dialog-actions"><button class="btn btn-ghost" value="no">${esc(noLabel)}</button>
      <button class="btn btn-danger" value="yes">${esc(okLabel)}</button></div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => { resolve(dlg.returnValue === "yes"); dlg.remove(); });
    dlg.showModal();
  });
}

// Nav link on any page: "Sign in" or "My account".
(async function updateAccountLinks() {
  const links = $$(".js-account-link");
  if (!links.length) return;
  if (!db) { links.forEach((a) => a.remove()); return; }
  const session = await getSession();
  if (session) links.forEach((a) => (a.textContent = "My account"));
})();

// ---------- Printer search (type-ahead over PRINTER_CATALOG) ----------
// attachPrinterSearch(input, onPick): turns a text input into an accessible combobox.
// onPick receives { brand, model, type }.
let _comboSeq = 0;
function attachPrinterSearch(input, onPick) {
  if (!input || typeof PRINTER_CATALOG === "undefined") return;
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const index = PRINTER_CATALOG.map(([brand, model, type]) => {
    const full = norm(`${brand} ${model}`);
    return { brand, model, type, full, compact: full.replace(/ /g, ""), m: norm(model) };
  });

  const wrap = document.createElement("div");
  wrap.className = "combo";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const list = document.createElement("ul");
  const id = `combo-list-${++_comboSeq}`;
  list.id = id;
  list.className = "combo-list";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  wrap.appendChild(list);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", id);
  input.setAttribute("autocomplete", "off");

  let results = [];
  let active = -1;

  function search(q) {
    const tokens = norm(q).split(" ").filter(Boolean);
    if (!tokens.length) return [];
    const qCompact = tokens.join("");
    return index
      .map((p) => {
        const allMatch = tokens.every((t) => p.full.includes(t)) || p.compact.includes(qCompact);
        if (!allMatch) return null;
        let score = 0;
        if (p.m.startsWith(tokens[0]) || p.m.replace(/ /g, "").startsWith(qCompact)) score += 3;
        if (p.full.startsWith(tokens[0])) score += 2;
        if (p.m === norm(q)) score += 5;
        return { p, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.p.full.localeCompare(b.p.full))
      .slice(0, 8)
      .map((x) => x.p);
  }
  function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; }
  function render() {
    const q = input.value.trim();
    results = search(q);
    if (!q) return close();
    list.innerHTML = results.length
      ? results.map((p, i) => `<li role="option" id="${id}-${i}" data-i="${i}" class="combo-opt${i === active ? " active" : ""}" aria-selected="${i === active}">
          <span><b>${esc(p.brand)}</b> ${esc(p.model)}</span><span class="tag">${esc(p.type)}</span></li>`).join("")
      : `<li class="combo-empty">No match. You can type it in yourself.</li>`;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (active >= 0) input.setAttribute("aria-activedescendant", `${id}-${active}`);
    else input.removeAttribute("aria-activedescendant");
  }
  function pick(i) {
    const p = results[i];
    if (!p) return;
    close();
    onPick({ brand: p.brand, model: p.model, type: p.type });
  }
  input.addEventListener("input", () => { results = search(input.value); active = results.length ? 0 : -1; render(); });
  input.addEventListener("keydown", (e) => {
    if (list.hidden && e.key === "ArrowDown") { render(); return; }
    if (list.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, results.length - 1); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); render(); }
    else if (e.key === "Enter" && active >= 0 && results.length) { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  });
  list.addEventListener("mousedown", (e) => {
    const li = e.target.closest("[data-i]");
    if (li) { e.preventDefault(); pick(Number(li.dataset.i)); }
  });
  input.addEventListener("blur", () => setTimeout(close, 100));
  return { close };
}

// Wire the search box inside #printer-dialog once per page.
(function wirePrinterDialogSearch() {
  const dlg = document.getElementById("printer-dialog");
  if (!dlg) return;
  const form = dlg.querySelector("form");
  const search = form.querySelector(".js-printer-search");
  attachPrinterSearch(search, ({ brand, model, type }) => {
    form.elements.brand.value = brand;
    form.elements.model.value = model;
    form.elements.printer_type.value = type;
    search.value = `${brand} ${model}`;
    const picked = form.querySelector(".js-picked");
    if (picked) {
      picked.textContent = `✓ ${brand} ${model} filled in below. Add a nickname if you like.`;
      picked.hidden = false;
      form.querySelector(".js-picked-hint").hidden = true;
    }
    form.elements.nickname.focus();
  });
})();

// ---------- Dates in the business time zone ----------
function ymdInTz(date, tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function addDaysYmd(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
function dowYmd(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function fmtYmd(ymd, opts = { weekday: "short", month: "short", day: "numeric" }) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}
function fmtTimeInTz(iso, tz) {
  return new Date(iso).toLocaleTimeString(undefined, { timeZone: tz, hour: "numeric", minute: "2-digit" });
}
function fmtSlot(iso, tz) {
  return new Date(iso).toLocaleString(undefined, { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
