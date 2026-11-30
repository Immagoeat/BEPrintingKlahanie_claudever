// Business dashboard. Access is enforced by the database (RLS + is_admin);
// this page only decides what to show.

const S = { session: null, me: null, profiles: [], printers: [], requests: [], notes: {}, records: [], settings: null, timeOff: [] };
const ui = { reqFilter: "open", reqSearch: "", custSearch: "", weekOffset: 0 };

const views = { loading: $("#loading"), notConfigured: $("#not-configured"), auth: $("#auth-view"), denied: $("#denied-view"), app: $("#app-view") };
function show(name) {
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  $("#sign-out").hidden = !(name === "app" || name === "denied");
}

// ---------- Data ----------

async function loadAll() {
  const res = await Promise.all([
    db.from("profiles").select("*").order("created_at", { ascending: false }),
    db.from("printers").select("*").order("created_at"),
    db.from("service_requests").select("*").order("created_at", { ascending: false }),
    db.from("request_notes").select("*"),
    db.from("service_records").select("*").order("performed_on", { ascending: false }),
    db.from("schedule_settings").select("*").eq("id", 1).maybeSingle(),
    db.from("time_off").select("*").order("start_date"),
  ]);
  for (const r of res) if (r.error) throw r.error;
  [S.profiles, S.printers, S.requests] = [res[0].data, res[1].data, res[2].data];
  S.notes = Object.fromEntries(res[3].data.map((n) => [n.request_id, n.notes]));
  S.records = res[4].data;
  S.settings = res[5].data;
  S.timeOff = res[6].data;
}
const profileById = (id) => S.profiles.find((p) => p.id === id);
const printerById = (id) => S.printers.find((p) => p.id === id);
const customers = () => S.profiles.filter((p) => !p.is_admin);

async function refresh() {
  try { await loadAll(); route(); }
  catch (err) { toast(friendlyError(err), "error"); }
}

// ---------- Router ----------

function route() {
  const [name, id] = (location.hash.slice(1) || "overview").split("/");
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.route === (name === "customer" ? "customers" : name)));
  const newCount = S.requests.filter((r) => r.status === "new").length;
  $("#count-new").textContent = newCount || "";
  $("#count-new").hidden = !newCount;
  const view = $("#view");
  if (name === "requests") view.innerHTML = renderRequests();
  else if (name === "customers") view.innerHTML = renderCustomers();
  else if (name === "schedule") view.innerHTML = renderSchedule();
  else if (name === "customer" && id) view.innerHTML = renderCustomer(id);
  else view.innerHTML = renderOverview();
  bindView(name, id);
  if (name === "schedule") bindSchedule();
  if (name === "overview" || !name) countUp();
}

// Animate overview numbers counting up (text nodes only; skipped for reduced motion).
function countUp() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  $$(".tile .t-value").forEach((el) => {
    const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && /\d/.test(n.textContent));
    const targets = nodes.map((n) => ({ n, text: n.textContent }));
    if (!targets.length) return;
    const start = performance.now(), dur = 700;
    const step = (t) => {
      const k = Math.min((t - start) / dur, 1), e = 1 - Math.pow(1 - k, 3);
      for (const { n, text } of targets) n.textContent = text.replace(/\d+/g, (m) => String(Math.round(Number(m) * e)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });

// ---------- Overview ----------

function renderOverview() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonth = S.requests.filter((r) => new Date(r.created_at) >= monthStart);
  const newReqs = S.requests.filter((r) => r.status === "new");
  const open = S.requests.filter((r) => ["scheduled", "in_progress", "waiting_parts"].includes(r.status));
  const doneThisMonth = S.requests.filter((r) => r.status === "completed" && new Date(r.updated_at) >= monthStart);
  const onsite = thisMonth.filter((r) => r.visit === "On-location").length;
  const dropoff = thisMonth.length - onsite;
  const upcoming = S.requests
    .filter((r) => r.scheduled_for && OPEN_STATUSES.includes(r.status) && new Date(r.scheduled_for) >= new Date(now.toDateString()))
    .sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for))
    .slice(0, 6);
  const monthName = now.toLocaleDateString(undefined, { month: "long" });

  return `
    <div class="app-head"><div><h1>Overview</h1><p>${esc(now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }))}</p></div></div>
    <div class="tiles">
      <button class="tile" data-filter="new">
        <div class="t-label">New requests</div><div class="t-value">${newReqs.length}</div><div class="t-sub">Waiting for a reply</div>
      </button>
      <button class="tile" data-filter="active">
        <div class="t-label">Open jobs</div><div class="t-value">${open.length}</div><div class="t-sub">Scheduled, in progress or waiting on parts</div>
      </button>
      <div class="tile">
        <div class="t-label">Completed in ${esc(monthName)}</div><div class="t-value">${doneThisMonth.length}</div><div class="t-sub">${thisMonth.length} request${thisMonth.length === 1 ? "" : "s"} received this month</div>
      </div>
      <div class="tile">
        <div class="t-label">${esc(monthName)}: on-location / drop-off</div><div class="t-value">${onsite} <span class="muted" style="font-weight:500">/</span> ${dropoff}</div><div class="t-sub">${customers().length} customer account${customers().length === 1 ? "" : "s"}</div>
      </div>
    </div>
    <div class="two-col">
      <div>
        <h2 class="section-title">Upcoming visits &amp; drop-offs</h2>
        ${upcoming.length ? requestTable(upcoming, { scheduled: true }) : `<div class="empty">Nothing scheduled. Set a date on a request to see it here.</div>`}
      </div>
      <div>
        <h2 class="section-title">Needs a reply</h2>
        ${newReqs.length ? requestTable(newReqs.slice(0, 6)) : `<div class="empty">You're all caught up.</div>`}
      </div>
    </div>`;
}

function requestTable(rows, { scheduled = false, showCustomer = true } = {}) {
  return `
    <div class="table-wrap"><table class="data">
      <thead><tr>
        <th>${scheduled ? "When" : "Received"}</th>${showCustomer ? "<th>Customer</th>" : ""}<th>Service</th><th>Printer</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${rows.map((r) => {
          const pr = printerById(r.printer_id);
          return `
          <tr class="clickable" tabindex="0" data-request="${r.id}">
            <td>${esc(scheduled ? fmtDateTime(r.scheduled_for) : fmtDate(r.created_at))}</td>
            ${showCustomer ? `<td>${esc(r.name)}${r.customer_id ? ' <span class="tag" title="Has an account">acct</span>' : ""}<div class="cell-sub">${esc(r.visit === "On-location" ? r.address || "On-location" : "Drop-off")}</div></td>` : ""}
            <td>${esc(r.service)}<div class="cell-sub">${esc(r.visit)}</div></td>
            <td>${esc(pr ? printerName(pr) : r.printer_text || "")}</td>
            <td>${statusPill(r.status)}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table></div>`;
}

// ---------- Requests ----------

const REQ_FILTERS = [
  ["open", "All open"], ["new", "New"], ["active", "Active jobs"], ["scheduled", "Scheduled"],
  ["in_progress", "In progress"], ["waiting_parts", "Waiting on parts"], ["completed", "Completed"], ["cancelled", "Cancelled"], ["all", "All"],
];
function filterRequests() {
  const f = ui.reqFilter;
  const q = ui.reqSearch.trim().toLowerCase();
  return S.requests.filter((r) => {
    if (f === "open" && !OPEN_STATUSES.includes(r.status)) return false;
    if (f === "active" && !["scheduled", "in_progress", "waiting_parts"].includes(r.status)) return false;
    if (!["open", "active", "all"].includes(f) && r.status !== f) return false;
    if (!q) return true;
    const pr = printerById(r.printer_id);
    return [r.name, r.email, r.phone, r.address, r.details, r.printer_text, r.service, pr && printerName(pr)]
      .some((v) => (v || "").toLowerCase().includes(q));
  });
}
function renderRequests() {
  const rows = filterRequests();
  return `
    <div class="app-head"><div><h1>Requests</h1><p>Click a request to update its status, schedule it or add notes.</p></div></div>
    <div class="toolbar">
      <div class="chips">${REQ_FILTERS.map(([k, l]) => `<button class="chip ${ui.reqFilter === k ? "active" : ""}" data-chip="${k}">${l}</button>`).join("")}</div>
      <input class="search" type="search" id="req-search" placeholder="Search name, email, printer…" value="${esc(ui.reqSearch)}">
    </div>
    <div id="req-results">${rows.length ? requestTable(rows) : `<div class="empty">No requests match.</div>`}</div>`;
}

// ---------- Customers ----------

function renderCustomers() {
  const q = ui.custSearch.trim().toLowerCase();
  const list = customers().filter((c) => !q || [c.full_name, c.email, c.phone, c.address].some((v) => (v || "").toLowerCase().includes(q)));
  return `
    <div class="app-head"><div><h1>Customers</h1><p>${customers().length} account${customers().length === 1 ? "" : "s"}. Customers create accounts themselves from the website.</p></div></div>
    <div class="toolbar"><span></span><input class="search" type="search" id="cust-search" placeholder="Search name, email, phone…" value="${esc(ui.custSearch)}"></div>
    ${list.length ? `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Name</th><th>Contact</th><th>Printers</th><th>Open requests</th><th>Joined</th></tr></thead>
      <tbody>${list.map((c) => {
        const nPr = S.printers.filter((p) => p.owner_id === c.id).length;
        const nOpen = S.requests.filter((r) => r.customer_id === c.id && OPEN_STATUSES.includes(r.status)).length;
        return `<tr class="clickable" tabindex="0" data-customer="${c.id}">
          <td>${esc(c.full_name || "(no name)")}<div class="cell-sub">${esc(c.address || "")}</div></td>
          <td>${esc(c.email || "")}<div class="cell-sub">${esc(c.phone || "")}</div></td>
          <td>${nPr}</td><td>${nOpen || '<span class="muted">0</span>'}</td><td>${esc(fmtDate(c.created_at))}</td></tr>`;
      }).join("")}</tbody>
    </table></div>` : `<div class="empty">${customers().length ? "No customers match." : "No customer accounts yet."}</div>`}`;
}

function renderCustomer(id) {
  const c = profileById(id);
  if (!c) return `<a class="back" href="#customers">← Customers</a><div class="empty">Customer not found.</div>`;
  const printers = S.printers.filter((p) => p.owner_id === id);
  const reqs = S.requests.filter((r) => r.customer_id === id);
  return `
    <a class="back" href="#customers">← Customers</a>
    <div class="app-head"><div><h1>${esc(c.full_name || c.email)}</h1><p>Customer since ${esc(fmtDate(c.created_at))}</p></div></div>
    <div class="detail-grid">
      <form class="panel form-grid" id="cust-form" novalidate>
        <h3>Details</h3>
        <label class="field"><span>Full name</span><input type="text" name="full_name" value="${esc(c.full_name || "")}"></label>
        <label class="field"><span>Email</span><input type="email" value="${esc(c.email || "")}" disabled></label>
        <label class="field"><span>Phone</span><input type="tel" name="phone" value="${esc(c.phone || "")}"></label>
        <label class="field"><span>Address</span><input type="text" name="address" value="${esc(c.address || "")}"></label>
        <div class="actions" style="margin-top:0">
          <button class="btn btn-sm" type="submit">Save</button>
          ${c.email ? `<a class="btn btn-sm btn-ghost" href="mailto:${esc(c.email)}">Email</a>` : ""}
          ${c.phone ? `<a class="btn btn-sm btn-ghost" href="tel:${esc(c.phone)}">Call</a>` : ""}
        </div>
      </form>
      <div class="stack">
        <div class="toolbar" style="margin:0"><h2 class="section-title" style="margin:0">Printers</h2><button class="btn btn-small" id="cust-add-printer">+ Add printer</button></div>
        ${printers.length ? printers.map(printerPanel).join("") : `<div class="empty">No printers on this account.</div>`}
        <h2 class="section-title" style="margin-top:12px">Requests</h2>
        ${reqs.length ? requestTable(reqs, { showCustomer: false }) : `<div class="empty">No requests from this account.</div>`}
      </div>
    </div>`;
}

function printerPanel(pr) {
  const recs = S.records.filter((r) => r.printer_id === pr.id);
  return `
    <article class="panel" data-printer="${pr.id}">
      <div class="panel-head">
        <div><h3>${esc(printerName(pr))}</h3>${pr.serial ? `<div class="muted small">Serial ${esc(pr.serial)}</div>` : ""}</div>
        <span class="tag">${esc(pr.printer_type)}</span>
      </div>
      ${pr.notes ? `<p class="muted small" style="margin:10px 0 0">${esc(pr.notes)}</p>` : ""}
      <div class="actions">
        <button class="btn btn-sm" data-act="log">Log service</button>
        <button class="btn btn-sm btn-ghost" data-act="edit">Edit</button>
        <button class="btn btn-sm btn-ghost btn-danger-text" data-act="delete">Delete</button>
      </div>
      <div class="history">
        ${recs.length ? recs.map((r) => `
          <div class="history-item" data-record="${r.id}">
            <div class="h-top"><b>${esc(fmtDate(r.performed_on))}</b><span class="tag">${esc(r.kind)}</span>
              ${r.cost != null ? `<span class="muted">${esc(fmtMoney(r.cost))}</span>` : ""}
              <span class="spacer" style="flex:1"></span>
              <button class="link-btn small" data-act="edit-record">Edit</button>
              <button class="link-btn small" data-act="delete-record">Delete</button>
            </div>
            <p>${esc(r.summary)}</p>${r.parts ? `<p class="small">Parts: ${esc(r.parts)}</p>` : ""}
          </div>`).join("") : `<p class="muted small" style="margin:0">No service history yet.</p>`}
      </div>
    </article>`;
}

// ---------- View bindings ----------

function bindView(name, id) {
  const view = $("#view");

  view.onclick = async (e) => {
    const rowReq = e.target.closest("[data-request]");
    if (rowReq) return openRequest(rowReq.dataset.request);
    const rowCust = e.target.closest("[data-customer]");
    if (rowCust) { location.hash = `customer/${rowCust.dataset.customer}`; return; }
    const tile = e.target.closest(".tile[data-filter]");
    if (tile) { ui.reqFilter = tile.dataset.filter; location.hash = "requests"; return; }
    const chip = e.target.closest("[data-chip]");
    if (chip) { ui.reqFilter = chip.dataset.chip; route(); return; }

    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const prId = btn.closest("[data-printer]")?.dataset.printer;
    const pr = printerById(prId);
    const act = btn.dataset.act;
    if (act === "log") return openRecord({ printer: pr });
    if (act === "edit") {
      const values = await openPrinterDialog(pr);
      if (!values) return;
      const { error } = await db.from("printers").update(values).eq("id", pr.id);
      if (error) return toast(friendlyError(error), "error");
      toast("Printer updated"); return refresh();
    }
    if (act === "delete") {
      if (!(await confirmDialog(`Delete "${printerName(pr)}" and its service history?`))) return;
      const { error } = await db.from("printers").delete().eq("id", pr.id);
      if (error) return toast(friendlyError(error), "error");
      toast("Printer deleted"); return refresh();
    }
    const recId = btn.closest("[data-record]")?.dataset.record;
    const rec = S.records.find((r) => r.id === recId);
    if (act === "edit-record") return openRecord({ printer: pr, record: rec });
    if (act === "delete-record") {
      if (!(await confirmDialog("Delete this service record?"))) return;
      const { error } = await db.from("service_records").delete().eq("id", rec.id);
      if (error) return toast(friendlyError(error), "error");
      toast("Record deleted"); return refresh();
    }
  };
  view.onkeydown = (e) => {
    if (e.key === "Enter" && e.target.matches("tr.clickable")) e.target.click();
  };

  const reqSearch = $("#req-search");
  if (reqSearch) reqSearch.oninput = () => {
    ui.reqSearch = reqSearch.value;
    const rows = filterRequests();
    $("#req-results").innerHTML = rows.length ? requestTable(rows) : `<div class="empty">No requests match.</div>`;
  };
  const custSearch = $("#cust-search");
  if (custSearch) custSearch.oninput = () => {
    ui.custSearch = custSearch.value;
    const pos = custSearch.selectionStart;
    route();
    const el = $("#cust-search"); el.focus(); el.setSelectionRange(pos, pos);
  };

  if (name === "customer" && id) {
    const form = $("#cust-form");
    if (form) form.onsubmit = async (e) => {
      e.preventDefault();
      await withBusy($("button[type=submit]", form), async () => {
        const { error } = await db.from("profiles").update({
          full_name: nullIfBlank(form.full_name.value),
          phone: nullIfBlank(form.phone.value),
          address: nullIfBlank(form.address.value),
        }).eq("id", id);
        if (error) return toast(friendlyError(error), "error");
        toast("Customer saved"); await refresh();
      });
    };
    const add = $("#cust-add-printer");
    if (add) add.onclick = async () => {
      const values = await openPrinterDialog(null);
      if (!values) return;
      const { error } = await db.from("printers").insert({ ...values, owner_id: id });
      if (error) return toast(friendlyError(error), "error");
      toast("Printer added"); refresh();
    };
  }
}

// ---------- Request dialog ----------

function openRequest(id) {
  const r = S.requests.find((x) => x.id === id);
  if (!r) return;
  const dlg = $("#request-dialog");
  const form = $("form", dlg);
  const cust = profileById(r.customer_id);
  const pr = printerById(r.printer_id);

  $("#rq-title").textContent = `${r.service}: ${r.name}`;
  $("#rq-status-pill").innerHTML = statusPill(r.status);
  const row = (k, v) => (v ? `<dt>${esc(k)}</dt><dd>${v}</dd>` : "");
  $("#rq-info").innerHTML = [
    row("Received", esc(fmtDateTime(r.created_at))),
    row("Service type", esc(r.visit)),
    row("Address", r.address ? `${esc(r.address)} · <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.address)}" target="_blank" rel="noopener">Map</a>` : ""),
    row("Email", `<a href="mailto:${esc(r.email)}?subject=${encodeURIComponent("Re: your BEprinting " + r.service.toLowerCase() + " request")}">${esc(r.email)}</a>`),
    row("Phone", r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ""),
    row("Printer", esc(pr ? printerName(pr) : r.printer_text || "")),
    row("Account", cust ? `<a href="#customer/${cust.id}" data-close>${esc(cust.full_name || cust.email)}</a>` : '<span class="muted">Guest (no account)</span>'),
    row("Details", esc(r.details)),
  ].join("");

  $("#rq-status").innerHTML = Object.entries(STATUSES).map(([k, s]) => `<option value="${k}" ${k === r.status ? "selected" : ""}>${s.label}</option>`).join("");
  form.scheduled_for.value = toLocalInput(r.scheduled_for);
  form.notes.value = S.notes[r.id] || "";

  const custPrinters = cust ? S.printers.filter((p) => p.owner_id === cust.id) : [];
  $("#rq-printer-field").hidden = !custPrinters.length;
  form.printer_id.innerHTML = `<option value="">Not linked</option>` +
    custPrinters.map((p) => `<option value="${p.id}" ${p.id === r.printer_id ? "selected" : ""}>${esc(printerName(p))}</option>`).join("");
  $("#rq-log").hidden = !custPrinters.length;

  $("#rq-info").onclick = (e) => { if (e.target.closest("[data-close]")) dlg.close(); };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const action = e.submitter?.value;
    if (action === "cancel") return dlg.close();
    if (action === "delete") {
      dlg.close();
      if (!(await confirmDialog(`Delete the request from ${r.name}? This can't be undone.`))) return openRequest(id);
      const { error } = await db.from("service_requests").delete().eq("id", r.id);
      if (error) return toast(friendlyError(error), "error");
      toast("Request deleted"); return refresh();
    }
    const saved = await saveRequest(r, form, e.submitter);
    if (!saved) return;
    if (action === "log") {
      dlg.close();
      const printerId = form.printer_id.value || custPrinters[0]?.id;
      return openRecord({ printer: printerById(printerId), requestId: r.id });
    }
    dlg.close();
  };
  dlg.showModal();
}

async function saveRequest(r, form, btn) {
  return withBusy(btn, async () => {
    const update = {
      status: form.status.value,
      scheduled_for: fromLocalInput(form.scheduled_for.value),
    };
    if (!$("#rq-printer-field").hidden) update.printer_id = form.printer_id.value || null;
    const { error } = await db.from("service_requests").update(update).eq("id", r.id);
    if (error) { toast(friendlyError(error), "error"); return false; }
    const notes = form.notes.value;
    if (notes !== (S.notes[r.id] || "")) {
      const { error: nErr } = await db.from("request_notes").upsert({ request_id: r.id, notes }, { onConflict: "request_id" });
      if (nErr) { toast(friendlyError(nErr), "error"); return false; }
    }
    toast("Request saved");
    await refresh();
    return true;
  });
}

// ---------- Service record dialog ----------

function openRecord({ printer, record = null, requestId = null }) {
  if (!printer) return toast("Link this request to a printer first.", "error");
  const dlg = $("#record-dialog");
  const form = $("form", dlg);
  form.reset();
  $("h2", dlg).textContent = record ? "Edit service record" : "Log service";
  $("#rec-printer").textContent = `${printerName(printer)} · ${profileById(printer.owner_id)?.full_name || ""}`;
  form.kind.innerHTML = RECORD_KINDS.map((k) => `<option>${k}</option>`).join("");
  const reqs = S.requests.filter((r) => r.customer_id === printer.owner_id);
  form.request_id.innerHTML = `<option value="">None</option>` +
    reqs.map((r) => `<option value="${r.id}">${esc(fmtDate(r.created_at))}: ${esc(r.service)}</option>`).join("");

  const today = new Date();
  form.performed_on.value = record?.performed_on ||
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (record) {
    form.kind.value = record.kind;
    form.summary.value = record.summary;
    form.parts.value = record.parts || "";
    form.cost.value = record.cost ?? "";
    form.request_id.value = record.request_id || "";
  } else {
    form.request_id.value = requestId || "";
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (e.submitter?.value === "cancel") return dlg.close();
    if (!form.summary.value.trim()) { form.summary.classList.add("invalid"); form.summary.focus(); return; }
    const values = {
      printer_id: printer.id,
      performed_on: form.performed_on.value || null,
      kind: form.kind.value,
      summary: form.summary.value.trim(),
      parts: nullIfBlank(form.parts.value),
      cost: form.cost.value === "" ? null : Number(form.cost.value),
      request_id: form.request_id.value || null,
    };
    await withBusy(e.submitter, async () => {
      const q = record
        ? db.from("service_records").update(values).eq("id", record.id)
        : db.from("service_records").insert(values);
      const { error } = await q;
      if (error) return toast(friendlyError(error), "error");
      dlg.close();
      toast(record ? "Record updated" : "Service logged");
      await refresh();
    });
  };
  dlg.showModal();
}


// ---------- Schedule ----------

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function tzOf() { return S.settings?.timezone || "America/Los_Angeles"; }
function fmtHM(hm) {
  const [h, m] = hm.split(":").map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: m ? "2-digit" : undefined, timeZone: "UTC" });
}
function dayWindow(dow) {
  const w = S.settings?.weekly_hours?.[String(dow)];
  return Array.isArray(w) && w.length ? [w[0][0], w[w.length - 1][1]] : null;
}
function timeOffFor(ymd) { return S.timeOff.find((t) => ymd >= t.start_date && ymd <= t.end_date); }

function renderSchedule() {
  const tz = tzOf();
  const today = ymdInTz(new Date(), tz);
  const monday = addDaysYmd(addDaysYmd(today, -((dowYmd(today) + 6) % 7)), ui.weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, i));
  const booked = S.requests
    .filter((r) => r.scheduled_for && r.status !== "cancelled")
    .sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for));
  const range = `${fmtYmd(days[0], { month: "short", day: "numeric" })} – ${fmtYmd(days[6], { month: "short", day: "numeric", year: "numeric" })}`;
  const st = S.settings || {};

  const col = (d, i) => {
    const off = timeOffFor(d);
    const win = dayWindow(dowYmd(d));
    const items = booked.filter((r) => ymdInTz(new Date(r.scheduled_for), tz) === d);
    return `
      <div class="week-day ${d === today ? "is-today" : ""} ${off ? "is-off" : ""}" style="--i:${i}">
        <div class="wd-head"><span>${esc(fmtYmd(d, { weekday: "short" }))}</span><b>${Number(d.slice(8))}</b></div>
        <div class="wd-hours">${off ? `Day off${off.note ? `: ${esc(off.note)}` : ""}` : win ? `${esc(fmtHM(win[0]))}–${esc(fmtHM(win[1]))}` : "Closed"}</div>
        ${items.map((r) => `
          <button class="booking ${STATUSES[r.status]?.cls || ""}" data-request="${r.id}">
            <span class="b-time">${esc(fmtTimeInTz(r.scheduled_for, tz))}</span>
            <span class="b-name">${esc(r.name)}</span>
            <span class="b-sub">${esc(r.visit === "On-location" ? "On-location" : "Drop-off")} · ${esc(STATUSES[r.status]?.label || r.status)}</span>
          </button>`).join("") || `<div class="wd-empty">No bookings</div>`}
      </div>`;
  };

  const hoursRows = DAY_ORDER.map((dow) => {
    const win = dayWindow(dow);
    return `
      <div class="hours-row">
        <label class="switch-label"><input type="checkbox" name="open-${dow}" ${win ? "checked" : ""}> <span>${DAY_NAMES[dow]}</span></label>
        <input type="time" name="start-${dow}" value="${win ? win[0] : "09:00"}" step="900" aria-label="${DAY_NAMES[dow]} opens">
        <span class="muted">to</span>
        <input type="time" name="end-${dow}" value="${win ? win[1] : "17:00"}" step="900" aria-label="${DAY_NAMES[dow]} closes">
      </div>`;
  }).join("");
  const opt = (vals, cur, fmt) => vals.map((v) => `<option value="${v}" ${v === cur ? "selected" : ""}>${fmt(v)}</option>`).join("");

  return `
    <div class="app-head"><div><h1>Schedule</h1><p>Bookings by week, your opening hours, and days off. Times are ${esc(tz.replace("America/Los_Angeles", "Pacific time"))}.</p></div></div>
    <div class="toolbar">
      <div class="chips">
        <button class="chip" data-week="-1" aria-label="Previous week">‹ Prev</button>
        <button class="chip ${ui.weekOffset === 0 ? "active" : ""}" data-week="0">This week</button>
        <button class="chip" data-week="1" aria-label="Next week">Next ›</button>
      </div>
      <strong>${esc(range)}</strong>
    </div>
    <div class="week-grid">${days.map(col).join("")}</div>

    <div class="two-col" style="margin-top:32px">
      <form class="panel form-grid" id="hours-form" novalidate>
        <div class="panel-head">
          <h3>Online booking</h3>
          <label class="switch-label"><input type="checkbox" name="booking_enabled" ${st.booking_enabled ? "checked" : ""}> <span>Customers can pick a time</span></label>
        </div>
        <div class="field-row">
          <label class="field"><span>Appointment length</span>
            <select name="slot_minutes">${opt([30, 45, 60, 90, 120, 180, 240], st.slot_minutes, (v) => (v < 60 ? `${v} minutes` : `${v / 60} hour${v > 60 ? "s" : ""}`))}</select></label>
          <label class="field"><span>Minimum notice</span>
            <select name="lead_hours">${opt([0, 2, 4, 12, 24, 48, 72], st.lead_hours, (v) => (v === 0 ? "None" : v < 24 ? `${v} hours` : `${v / 24} day${v > 24 ? "s" : ""}`))}</select></label>
        </div>
        <label class="field"><span>How far ahead people can book</span>
          <select name="days_ahead">${opt([7, 14, 21, 30, 60, 90], st.days_ahead, (v) => `${v} days`)}</select></label>
        <div>
          <div class="field" style="margin-bottom:8px"><span>Weekly hours</span></div>
          <div class="hours">${hoursRows}</div>
        </div>
        <button class="btn" type="submit">Save hours</button>
      </form>

      <div class="panel form-grid" style="align-self:start">
        <h3>Days off</h3>
        <p class="muted small" style="margin:0">No bookings are offered on these days. Existing bookings aren't changed.</p>
        <form id="timeoff-form" class="form-grid" novalidate>
          <div class="field-row">
            <label class="field"><span>From</span><input type="date" name="start_date" required min="${today}"></label>
            <label class="field"><span>To</span><input type="date" name="end_date" min="${today}"></label>
          </div>
          <label class="field"><span>Note <small class="muted">(only you see this)</small></span><input type="text" name="note" maxlength="200" placeholder="e.g. Vacation"></label>
          <button class="btn btn-ghost" type="submit">Add day off</button>
        </form>
        <div class="timeoff-list">
          ${S.timeOff.filter((t) => t.end_date >= today).map((t) => `
            <div class="timeoff-item">
              <div><b>${esc(fmtYmd(t.start_date))}${t.end_date !== t.start_date ? ` – ${esc(fmtYmd(t.end_date))}` : ""}</b>${t.note ? `<div class="muted small">${esc(t.note)}</div>` : ""}</div>
              <button class="link-btn small" data-timeoff="${t.id}">Remove</button>
            </div>`).join("") || `<p class="muted small" style="margin:0">No upcoming days off.</p>`}
        </div>
      </div>
    </div>`;
}

function bindSchedule() {
  const view = $("#view");
  view.querySelectorAll("[data-week]").forEach((b) => (b.onclick = () => {
    const v = Number(b.dataset.week);
    ui.weekOffset = v === 0 ? 0 : ui.weekOffset + v;
    route();
  }));

  const hf = $("#hours-form");
  hf.onsubmit = async (e) => {
    e.preventDefault();
    const weekly = {};
    for (const dow of DAY_ORDER) {
      if (!hf[`open-${dow}`].checked) continue;
      const a = hf[`start-${dow}`].value, b = hf[`end-${dow}`].value;
      if (!a || !b || b <= a) {
        hf[`end-${dow}`].classList.add("invalid");
        return toast(`${DAY_NAMES[dow]}: closing time must be after opening time.`, "error");
      }
      weekly[String(dow)] = [[a, b]];
    }
    await withBusy($("button[type=submit]", hf), async () => {
      const { error } = await db.from("schedule_settings").update({
        booking_enabled: hf.booking_enabled.checked,
        slot_minutes: Number(hf.slot_minutes.value),
        lead_hours: Number(hf.lead_hours.value),
        days_ahead: Number(hf.days_ahead.value),
        weekly_hours: weekly,
        updated_at: new Date().toISOString(),
      }).eq("id", 1);
      if (error) return toast(friendlyError(error), "error");
      toast("Hours saved");
      await refresh();
    });
  };

  const tf = $("#timeoff-form");
  tf.start_date.onchange = () => { if (!tf.end_date.value || tf.end_date.value < tf.start_date.value) tf.end_date.value = tf.start_date.value; tf.end_date.min = tf.start_date.value; };
  tf.onsubmit = async (e) => {
    e.preventDefault();
    if (!tf.start_date.value) { tf.start_date.classList.add("invalid"); return toast("Pick a start date.", "error"); }
    const end = tf.end_date.value || tf.start_date.value;
    if (end < tf.start_date.value) return toast("The end date is before the start date.", "error");
    await withBusy($("button[type=submit]", tf), async () => {
      const { error } = await db.from("time_off").insert({ start_date: tf.start_date.value, end_date: end, note: nullIfBlank(tf.note.value) });
      if (error) return toast(friendlyError(error), "error");
      toast("Day off added");
      await refresh();
    });
  };
  view.querySelectorAll("[data-timeoff]").forEach((b) => (b.onclick = async () => {
    const { error } = await db.from("time_off").delete().eq("id", b.dataset.timeoff);
    if (error) return toast(friendlyError(error), "error");
    toast("Day off removed");
    await refresh();
  }));
}

// ---------- Auth & boot ----------

$("#signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const status = $(".form-status", f);
  if (!f.email.value.trim() || !f.password.value) { status.textContent = "Enter your email and password."; status.className = "form-status error"; return; }
  await withBusy($("button[type=submit]", f), async () => {
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) { status.textContent = friendlyError(error); status.className = "form-status error"; return; }
    await boot();
  });
});

$("#sign-out").addEventListener("click", async () => { await db.auth.signOut(); location.reload(); });

async function boot() {
  if (!db) return show("notConfigured");
  S.session = await getSession();
  if (!S.session) return show("auth");
  try {
    S.me = await getMyProfile();
  } catch (err) {
    show("auth");
    $("#signin-form .form-status").textContent = friendlyError(err);
    return;
  }
  if (!S.me?.is_admin) return show("denied");
  try { await loadAll(); }
  catch (err) { show("app"); $("#view").innerHTML = `<div class="notice warn">Couldn't load data: ${esc(friendlyError(err))}</div>`; return; }
  show("app");
  route();
}

boot();
