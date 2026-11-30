// Customer account page: sign in / sign up, printers, requests, profile.

const state = { session: null, profile: null, printers: [], requests: [], records: [] };

const views = {
  loading: $("#loading"),
  notConfigured: $("#not-configured"),
  auth: $("#auth-view"),
  app: $("#app-view"),
};
function show(name) {
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  $("#sign-out").hidden = name !== "app";
}

// ---------- Auth ----------

function authMode(mode) {
  $$("#auth-view [data-mode]").forEach((el) => (el.hidden = el.dataset.mode !== mode));
  $$("#auth-view .form-status").forEach((el) => { el.textContent = ""; el.className = "form-status"; });
  const first = $(`#auth-view [data-mode="${mode}"] input`);
  if (first) first.focus();
}
$$("#auth-view [data-go]").forEach((b) => b.addEventListener("click", () => authMode(b.dataset.go)));

function formStatus(form, msg, kind) {
  const el = $(".form-status", form);
  el.textContent = msg;
  el.className = `form-status ${kind || ""}`;
}
function requireFields(form, names) {
  for (const n of names) {
    const input = form.elements[n];
    const bad = !input.value.trim() || !input.checkValidity();
    input.classList.toggle("invalid", bad);
    if (bad) { input.focus(); return false; }
  }
  return true;
}
document.addEventListener("input", (e) => e.target.classList?.remove("invalid"));

const redirectTo = location.origin + location.pathname;

$("#signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (!requireFields(f, ["email", "password"])) return formStatus(f, "Enter your email and password.", "error");
  const btn = $("button[type=submit]", f);
  await withBusy(btn, async () => {
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) formStatus(f, friendlyError(error), "error");
  });
});

$("#signup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (!requireFields(f, ["full_name", "email", "password"])) {
    return formStatus(f, "Please fill in your name, a valid email and a password of at least 8 characters.", "error");
  }
  const btn = $("button[type=submit]", f);
  await withBusy(btn, async () => {
    const { data, error } = await db.auth.signUp({
      email: f.email.value.trim(),
      password: f.password.value,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: f.full_name.value.trim(), phone: f.phone.value.trim() },
      },
    });
    if (error) return formStatus(f, friendlyError(error), "error");
    if (!data.session) {
      f.reset();
      formStatus(f, "Almost done! Check your email and click the confirmation link to activate your account.", "ok");
    }
  });
});

$("#forgot-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (!requireFields(f, ["email"])) return formStatus(f, "Enter a valid email.", "error");
  await withBusy($("button[type=submit]", f), async () => {
    const { error } = await db.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo });
    if (error) return formStatus(f, friendlyError(error), "error");
    formStatus(f, "If there's an account for that email, a reset link is on its way.", "ok");
  });
});

let recovering = false;
$("#recover-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (!requireFields(f, ["password"])) return formStatus(f, "Use at least 8 characters.", "error");
  await withBusy($("button[type=submit]", f), async () => {
    const { error } = await db.auth.updateUser({ password: f.password.value });
    if (error) return formStatus(f, friendlyError(error), "error");
    recovering = false;
    toast("Password updated. You're signed in.");
    await loadApp();
  });
});

$("#sign-out").addEventListener("click", async () => {
  await db.auth.signOut();
  location.reload();
});

// ---------- Signed-in app ----------

function setTab(name) {
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== name));
  history.replaceState(null, "", `#${name}`);
}
$$(".tab").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.tab)));

async function loadData() {
  const uid = state.session.user.id;
  const [profile, printers, requests, records] = await Promise.all([
    db.from("profiles").select("*").eq("id", uid).single(),
    db.from("printers").select("*").eq("owner_id", uid).order("created_at"),
    db.from("service_requests").select("*").eq("customer_id", uid).order("created_at", { ascending: false }),
    db.from("service_records").select("*").order("performed_on", { ascending: false }),
  ]);
  for (const r of [profile, printers, requests, records]) if (r.error) throw r.error;
  state.profile = profile.data;
  state.printers = printers.data;
  state.requests = requests.data;
  state.records = records.data;
}

let loadingApp = null;
function loadApp() {
  loadingApp ||= loadAppInner().finally(() => (loadingApp = null));
  return loadingApp;
}
async function loadAppInner() {
  state.session = await getSession();
  if (!state.session) { show("auth"); authMode("signin"); return; }
  try {
    await loadData();
  } catch (err) {
    console.error(err);
    show("app");
    $("#printers-list").innerHTML = `<div class="notice warn">Couldn't load your account: ${esc(friendlyError(err))}</div>`;
    return;
  }
  show("app");
  render();
  const tab = location.hash.slice(1);
  setTab(["printers", "requests", "profile"].includes(tab) ? tab : "printers");
}

function render() {
  const p = state.profile;
  const first = (p.full_name || "").split(" ")[0];
  $("#greeting").textContent = first ? `Hi, ${first}` : "My account";
  $("#admin-link").hidden = !p.is_admin;
  $("#count-printers").textContent = state.printers.length;
  $("#count-requests").textContent = state.requests.length;
  renderPrinters();
  renderRequests();
  renderProfile();
}

function renderPrinters() {
  const list = $("#printers-list");
  if (!state.printers.length) {
    list.innerHTML = `<div class="empty" style="grid-column:1/-1">No printers yet. Add your first one to make booking repairs quicker.</div>`;
    return;
  }
  list.innerHTML = state.printers.map((pr) => {
    const recs = state.records.filter((r) => r.printer_id === pr.id);
    const open = state.requests.find((r) => r.printer_id === pr.id && OPEN_STATUSES.includes(r.status));
    return `
      <article class="panel" data-id="${pr.id}">
        <div class="panel-head">
          <div>
            <h3>${esc(pr.nickname || [pr.brand, pr.model].filter(Boolean).join(" "))}</h3>
            ${pr.nickname ? `<div class="muted small">${esc([pr.brand, pr.model].filter(Boolean).join(" "))}</div>` : ""}
          </div>
          <span class="tag">${esc(pr.printer_type)}</span>
        </div>
        <ul class="meta">
          ${pr.serial ? `<li>Serial: <b>${esc(pr.serial)}</b></li>` : ""}
          ${pr.notes ? `<li>${esc(pr.notes)}</li>` : ""}
          ${open ? `<li>Current request: ${statusPill(open.status)}</li>` : ""}
          <li>${recs.length ? `${recs.length} service record${recs.length > 1 ? "s" : ""}, last on <b>${esc(fmtDate(recs[0].performed_on))}</b>` : "No service history yet"}</li>
        </ul>
        <div class="actions">
          <a class="btn btn-sm" href="index.html?printer=${pr.id}#quote">Book service</a>
          ${recs.length ? `<button class="btn btn-sm btn-ghost" data-act="history">History</button>` : ""}
          <button class="btn btn-sm btn-ghost" data-act="edit">Edit</button>
          <button class="btn btn-sm btn-ghost btn-danger-text" data-act="delete">Delete</button>
        </div>
        <div class="history" hidden>
          ${recs.map((r) => `
            <div class="history-item">
              <div class="h-top"><b>${esc(fmtDate(r.performed_on))}</b><span class="tag">${esc(r.kind)}</span>${r.cost != null ? `<span class="muted">${esc(fmtMoney(r.cost))}</span>` : ""}</div>
              <p>${esc(r.summary)}</p>
              ${r.parts ? `<p class="small">Parts: ${esc(r.parts)}</p>` : ""}
            </div>`).join("")}
        </div>
      </article>`;
  }).join("");
}

$("#printers-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const card = btn.closest("[data-id]");
  const printer = state.printers.find((p) => p.id === card.dataset.id);
  if (btn.dataset.act === "history") {
    const h = $(".history", card);
    h.hidden = !h.hidden;
    btn.textContent = h.hidden ? "History" : "Hide history";
  } else if (btn.dataset.act === "edit") {
    const values = await openPrinterDialog(printer);
    if (!values) return;
    const { error } = await db.from("printers").update(values).eq("id", printer.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Printer updated");
    await refresh();
  } else if (btn.dataset.act === "delete") {
    const hasHistory = state.records.some((r) => r.printer_id === printer.id);
    const ok = await confirmDialog(`Delete "${printerName(printer)}"?${hasHistory ? " Its service history will be deleted too." : ""}`);
    if (!ok) return;
    const { error } = await db.from("printers").delete().eq("id", printer.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Printer deleted");
    await refresh();
  }
});

$("#add-printer").addEventListener("click", async () => {
  const values = await openPrinterDialog(null);
  if (!values) return;
  const { error } = await db.from("printers").insert({ ...values, owner_id: state.session.user.id });
  if (error) return toast(friendlyError(error), "error");
  toast("Printer added");
  await refresh();
});

function renderRequests() {
  const el = $("#requests-list");
  if (!state.requests.length) {
    el.innerHTML = `<div class="empty">No repair requests yet. <a href="index.html#quote">Book a repair</a> and it will show up here.</div>`;
    return;
  }
  const byId = Object.fromEntries(state.printers.map((p) => [p.id, p]));
  el.innerHTML = `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Submitted</th><th>Service</th><th>Printer</th><th>Status</th><th>Appointment</th><th></th></tr></thead>
      <tbody>
        ${state.requests.map((r) => `
          <tr>
            <td>${esc(fmtDate(r.created_at))}</td>
            <td>${esc(r.service)}<div class="cell-sub">${esc(r.visit)}</div></td>
            <td>${esc(byId[r.printer_id] ? printerName(byId[r.printer_id]) : r.printer_text || "")}</td>
            <td>${statusPill(r.status)}</td>
            <td>${r.scheduled_for
              ? `${esc(fmtDateTime(r.scheduled_for))}${r.status === "new" ? '<div class="cell-sub">Awaiting confirmation</div>' : ""}`
              : '<span class="muted">Not yet</span>'}</td>
            <td>${["new", "scheduled"].includes(r.status) ? `<button class="btn btn-sm btn-ghost btn-danger-text" data-cancel="${r.id}">Cancel</button>` : ""}</td>
          </tr>
          <tr><td colspan="6" class="cell-sub" style="padding-top:0">${esc(r.details)}</td></tr>`).join("")}
      </tbody>
    </table></div>`;
}

$("#requests-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-cancel]");
  if (!btn) return;
  const r = state.requests.find((x) => x.id === btn.dataset.cancel);
  const when = r?.scheduled_for ? ` on ${fmtDateTime(r.scheduled_for)}` : "";
  if (!(await confirmDialog(`Cancel your ${r.service.toLowerCase()} request${when}?`, "Cancel request"))) return;
  const { error } = await db.rpc("cancel_my_request", { p_id: r.id });
  if (error) return toast(friendlyError(error), "error");
  toast("Request cancelled");
  await refresh();
});

function renderProfile() {
  const f = $("#profile-form");
  f.full_name.value = state.profile.full_name || "";
  f.email.value = state.profile.email || state.session.user.email;
  f.phone.value = state.profile.phone || "";
  f.address.value = state.profile.address || "";
}

$("#profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  await withBusy($("button[type=submit]", f), async () => {
    const { error } = await db.from("profiles").update({
      full_name: nullIfBlank(f.full_name.value),
      phone: nullIfBlank(f.phone.value),
      address: nullIfBlank(f.address.value),
    }).eq("id", state.session.user.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Details saved");
    await refresh();
  });
});

$("#password-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.password.value.length < 8) { f.password.classList.add("invalid"); return toast("Use at least 8 characters.", "error"); }
  await withBusy($("button[type=submit]", f), async () => {
    const { error } = await db.auth.updateUser({ password: f.password.value });
    if (error) return toast(friendlyError(error), "error");
    f.reset();
    toast("Password updated");
  });
});

async function refresh() {
  try { await loadData(); render(); }
  catch (err) { toast(friendlyError(err), "error"); }
}

// ---------- Boot ----------

(async function init() {
  if (!db) { show("notConfigured"); return; }

  db.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      recovering = true;
      show("auth");
      authMode("recover");
    } else if (event === "SIGNED_IN" && !recovering && views.app.hidden) {
      // Defer so we don't call Supabase inside its own auth callback.
      setTimeout(loadApp, 0);
    }
  });

  // Supabase puts errors from email links in the URL hash, e.g. an expired link.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("error_description")) {
    show("auth");
    authMode("signin");
    formStatus($("#signin-form"), hash.get("error_description").replace(/\+/g, " "), "error");
    history.replaceState(null, "", location.pathname);
    return;
  }

  if (!recovering) await loadApp();
})();
