
(() => {
  "use strict";

  const API = "/project-resource/api";
  const role = document.body.dataset.role;

  const ROLES = {
    manager: {
      name: "Project Manager",
      pages: [
        ["dashboard", "Dashboard"],
        ["projects", "Projects"],
        ["tasks", "Tasks"],
        ["milestones", "Milestones"],
        ["approvals", "Approvals"],
        ["resources", "Resources"],
        ["financials", "Financials"],
        ["reports", "Reports"]
      ]
    },
    supervisor: {
      name: "Site Supervisor",
      pages: [
        ["dashboard", "Dashboard"],
        ["projects", "Assigned Projects"],
        ["tasks", "Site Tasks"],
        ["progress", "Daily Progress"],
        ["requests", "Resource Requests"],
        ["checks", "Equipment Status"],
        ["reports", "Reports"]
      ]
    },
    resource: {
      name: "Resource Manager",
      pages: [
        ["dashboard", "Dashboard"],
        ["materials", "Inventory"],
        ["equipment", "Equipment"],
        ["fulfillment", "Fulfillment"],
        ["allocations", "Allocations"],
        ["movements", "Stock Movements"],
        ["reports", "Reports"]
      ]
    }
  };

  if (!ROLES[role]) return;

  const config = ROLES[role];
  const $ = id => document.getElementById(id);

  const state = {
    user: null,
    csrf: null,
    page: "dashboard",
    data: {},
    search: "",
    status: "",
    modal: null,
    confirm: null,
    seq: 0
  };

  const esc = v => String(v ?? "").replace(
    /[&<>"']/g,
    c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]
  );

  const num = v => Number(v || 0);

  const money = v => new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP"
  }).format(num(v));

  const day = v => v ? String(v).slice(0, 10) : "—";

  const rows = k =>
    Array.isArray(state.data[k]) ? state.data[k] : [];

  const find = (k, id) =>
    rows(k).find(r => String(r.id) === String(id));

  const project = id =>
    find("projects", id)?.project_name || ("Project #" + id);

  const title = v =>
    v.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  const icons = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
    logout: '<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m5-10 5 4-5 4M8 12h12"/>'
  };

  const icon = k => `
    <svg width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true">${icons[k] || ""}</svg>
  `;

  // =========================================
  // DESIGN
  // =========================================

  const css = `
    :root {
      --dark: #26343e;
      --yellow: #efb600;
      --page: #e9e7e2;
      --panel: #f8f7f5;
      --line: #d7d5cf;
      --ink: #26343e;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      color: var(--ink);
      background: var(--page);
      font: 13px Inter, Arial, sans-serif;
    }

    [hidden] { display: none !important; }

    button, input, select, textarea { font: inherit; }
    button { cursor: pointer; }
    button:disabled { opacity: .55; cursor: not-allowed; }

    button:focus-visible, input:focus-visible,
    select:focus-visible, textarea:focus-visible {
      outline: 2px solid var(--yellow);
      outline-offset: 2px;
    }

    .side {
      position: fixed;
      inset: 0 auto 0 0;
      width: 220px;
      display: flex;
      flex-direction: column;
      background: var(--dark);
      color: white;
      z-index: 40;
    }

    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 22px 20px;
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -.6px;
    }

    .stripe {
      display: block;
      width: 16px;
      height: 30px;
      background: repeating-linear-gradient(
        135deg,
        var(--yellow) 0 7px,
        transparent 7px 11px
      );
    }

    nav {
      padding: 0 12px;
      flex: 1;
      overflow: auto;
    }

    nav button {
      width: 100%;
      text-align: left;
      position: relative;
      padding: 12px 15px;
      border: 0;
      border-radius: 3px;
      background: transparent;
      color: #cbd1d5;
      font-weight: 500;
      margin: 1px 0;
    }

    nav button:hover {
      background: #34434d;
      color: #fff;
    }

    nav button.active {
      background: #3a4852;
      color: #fff;
      font-weight: 700;
    }

    nav button.active:before {
      content: "";
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 4px;
      background: var(--yellow);
    }

    .signout {
      display: flex;
      align-items: center;
      gap: 10px;
      text-align: left;
      padding: 16px 21px;
      border: 0;
      border-top: 1px solid #43515b;
      background: transparent;
      color: #ebeeee;
    }

    .signout:hover { background: #34434d; }

    .app-main {
      margin-left: 220px;
      min-height: 100vh;
    }

    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 24px 34px 14px;
      gap: 12px;
    }

    .head h1 {
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -.7px;
      margin: 0;
    }

    .head p {
      margin: 5px 0 0;
      color: #70808a;
    }

    .head-right {
      display: flex;
      align-items: center;
      gap: 15px;
    }

    .head-right strong,
    .head-right small {
      display: block;
      text-align: right;
    }

    .head-right small { color: #75818a; }

    .icon-btn {
      width: 36px;
      height: 36px;
      background: var(--panel);
      border: 1px solid var(--line);
      display: grid;
      place-items: center;
      border-radius: 3px;
    }

    .menu-btn { display: none; }
    .positioned { position: relative; }

    /* Payroll & Finance style notifications */

    .badge-count {
      position: absolute;
      right: -5px;
      top: -7px;
      background: var(--yellow);
      color: var(--dark);
      border-radius: 20px;
      padding: 2px 5px;
      font-size: 10px;
      font-weight: bold;
      min-width: 18px;
      text-align: center;
      pointer-events: none;
    }

    .pop {
      position: absolute;
      z-index: 70;
      top: calc(100% + 7px);
      right: 0;
      min-width: 195px;
      max-height: 340px;
      overflow: auto;
      background: var(--panel);
      border: 1px solid var(--line);
      box-shadow: 0 8px 24px #0002;
    }

    .pop button {
      display: block;
      width: 100%;
      text-align: left;
      padding: 11px;
      background: transparent;
      border: 0;
      border-bottom: 1px solid var(--line);
    }

    .pop button:hover { background: #eeeae2; }

    .pop small {
      display: block;
      color: #6a777e;
      margin-top: 3px;
    }

    .notification-button {
      width: 40px;
      height: 40px;
      background: #f8f7f5;
      border: 1px solid #d7d5cf;
      border-radius: 3px;
      color: #26343e;
      font-size: 18px;
      display: grid;
      place-items: center;
      transition: background .15s, border-color .15s;
    }

    .notification-button:hover,
    .notification-button[aria-expanded="true"] {
      background: #fff9df;
      border-color: #efb600;
    }

    .notification-pop {
      top: calc(100% + 8px);
      width: 288px;
      min-width: 0;
      max-width: calc(100vw - 24px);
      max-height: none;
      overflow: hidden;
      background: #f8f7f5;
      border: 1px solid #d7d5cf;
      border-radius: 3px;
      box-shadow: 0 8px 24px #0002;
    }

    .notification-title {
      font-weight: 700;
      font-size: 13px;
      padding: 12px;
      border-bottom: 1px solid #dedbd2;
    }

    .notification-summary {
      color: #75818a;
      font-size: 11px;
      font-weight: 400;
      margin-top: 4px;
    }

    .notification-list {
      max-height: 320px;
      overflow-y: auto;
    }

    .notification-pop .notification-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: 100%;
      padding: 12px;
      text-align: left;
      background: #f8f7f5;
      border: 0;
      border-bottom: 1px solid #e9e5db;
      color: #26343e;
    }

    .notification-pop .notification-row:hover {
      background: #f1eee6;
    }

    .notification-dot {
      width: 9px;
      height: 9px;
      margin-top: 5px;
      border-radius: 50%;
      background: #efb600;
      flex: 0 0 9px;
    }

    .notification-text {
      min-width: 0;
      flex: 1;
      overflow-wrap: anywhere;
    }

    .notification-pop .notification-row strong {
      display: block;
      font-size: 12px;
      line-height: 1.4;
    }

    .notification-pop .notification-row small {
      display: block;
      margin-top: 4px;
      font-size: 11px;
      color: #64717a;
    }

    .notification-empty {
      padding: 28px 14px;
      text-align: center;
      color: #75818a;
      font-size: 12px;
    }

    .notification-footer {
      padding: 10px 12px;
      background: #f0eee8;
      border-top: 1px solid #dedbd2;
      font-size: 10px;
      color: #738089;
    }

    .workspace {
      max-width: 1500px;
      margin: auto;
      padding: 5px 34px 45px;
    }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 4px 0 14px;
      gap: 10px;
      flex-wrap: wrap;
    }

    .filters {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .search { position: relative; }

    .search svg {
      position: absolute;
      left: 10px;
      top: 9px;
    }

    .search input {
      min-width: 245px;
      padding: 10px 12px 10px 34px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 3px;
    }

    .filter-btn {
      padding: 10px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 3px;
    }

    .page-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    #content {
      display: grid;
      gap: 16px;
    }

    .panel, .kpi, .hero {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 3px;
      min-width: 0;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 16px;
    }

    .panel-header h3 {
      margin: 0;
      font-size: 15px;
    }

    .panel-header p {
      margin: 5px 0 0;
      color: #718089;
      font-size: 11px;
    }

    .hero {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      padding: 21px;
      flex-wrap: wrap;
    }

    .hero small {
      color: #ae8100;
      font-weight: 700;
      letter-spacing: .6px;
    }

    .hero h2 {
      font-size: 21px;
      margin: 9px 0;
    }

    .hero p {
      margin: 0;
      color: #68747c;
    }

    .kpis {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 13px;
    }

    .kpi { padding: 18px; }
    .kpi small, .kpi p { color: #6a777f; }

    .kpi strong {
      display: block;
      font-size: 24px;
      margin: 12px 0 4px;
    }

    .kpi p {
      font-size: 11px;
      margin: 0;
    }

    .two-col {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .tablewrap {
      overflow: auto;
      max-height: 470px;
      padding: 0 16px 16px;
    }

    table {
      border-collapse: collapse;
      width: 100%;
      min-width: 620px;
      text-align: left;
      font-size: 12px;
    }

    th {
      position: sticky;
      top: 0;
      background: var(--panel);
      border-bottom: 2px solid var(--line);
      padding: 11px 10px;
      color: #67747b;
      text-align: left;
    }

    td {
      padding: 10px;
      border-bottom: 1px solid var(--line);
      vertical-align: middle;
    }

    tr:hover td { background: #f2f0eb; }
    td strong { display: block; }

    td small {
      display: block;
      color: #7a858e;
      margin-top: 4px;
    }

    .badge {
      display: inline-block;
      border: 1px solid #cba342;
      color: #9a6e03;
      border-radius: 40px;
      padding: 4px 9px;
      font-weight: 600;
      font-size: 10px;
      white-space: nowrap;
    }

    .badge.good {
      border-color: #82ae90;
      color: #277144;
    }

    .badge.bad {
      border-color: #db9188;
      color: #b23e33;
    }

    .progress {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 130px;
    }

    .track {
      flex: 1;
      height: 9px;
      background: #d5d2cb;
      border-radius: 30px;
      overflow: hidden;
    }

    .track span {
      display: block;
      height: 100%;
      background: var(--yellow);
    }

    .action {
      display: inline-block;
      white-space: nowrap;
      padding: 8px 11px;
      border-radius: 3px;
      font-size: 11px;
      font-weight: 600;
      margin: 2px;
      border: 1px solid var(--line);
      background: var(--panel);
      color: var(--dark);
    }

    .action:hover { filter: brightness(.96); }

    .action.primary {
      background: var(--yellow);
      border-color: var(--yellow);
    }

    .action.bad {
      color: #a93528;
      background: #fff9f6;
      border-color: #d9a89f;
    }

    .action.good {
      color: #237347;
      background: #f4faf4;
      border-color: #a5c8aa;
    }

    .empty {
      text-align: center;
      color: #77828a;
      padding: 24px;
    }

    .scroll-list {
      max-height: 390px;
      overflow: auto;
    }

    .list-row {
      padding: 13px 16px;
      border-bottom: 1px solid var(--line);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .list-row small {
      display: block;
      color: #78838a;
      margin-top: 4px;
    }

    .modal-bg {
      position: fixed;
      inset: 0;
      background: #0d1722a6;
      z-index: 100;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: 40px 12px;
      overflow: auto;
    }

    .modal-card {
      width: min(680px, 100%);
      background: var(--panel);
      border: 1px solid var(--line);
      box-shadow: 0 16px 40px #0003;
    }

    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 17px 20px;
      border-bottom: 1px solid var(--line);
    }

    .modal-head h2 {
      font-size: 18px;
      margin: 0;
    }

    .modal-head button {
      border: 0;
      background: none;
      font-size: 24px;
    }

    .modal-fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      padding: 20px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
    }

    .field input,
    .field select,
    .field textarea {
      border: 1px solid var(--line);
      padding: 10px;
      background: white;
      border-radius: 3px;
      width: 100%;
    }

    .field .read { background: #eae8e3; }

    .field input.invalid,
    .field select.invalid,
    .field textarea.invalid {
      border-color: #b84335;
      box-shadow: 0 0 0 2px #b8433524;
    }

    .wide { grid-column: 1 / -1; }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 0 20px 20px;
    }

    .confirm-card {
      width: min(440px, 100%);
      animation: confirmIn .14s ease-out;
    }

    .confirm-message {
      margin: 0;
      padding: 22px 20px 12px;
      color: #5f6f78;
      line-height: 1.55;
    }

    @keyframes confirmIn {
      from {
        opacity: 0;
        transform: translateY(-8px) scale(.98);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }

    .toast {
      position: fixed;
      right: 22px;
      bottom: 20px;
      z-index: 120;
      background: var(--dark);
      color: white;
      padding: 14px 17px;
      box-shadow: 0 8px 20px #0003;
      max-width: 380px;
    }

    .toast.error { background: #aa352d; }
    .toast.success { background: #278051; }

    .overlay {
      position: fixed;
      inset: 0;
      background: #14202abb;
      z-index: 30;
    }

    @media (max-width: 1150px) {
      .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 1023px) {
      .side {
        transform: translateX(-100%);
        transition: transform .18s;
      }
      .side.open { transform: none; }
      .app-main { margin-left: 0; }
      .menu-btn { display: grid; }
      .head, .workspace {
        padding-left: 16px;
        padding-right: 16px;
      }
    }

    @media (max-width: 700px) {
      .two-col { grid-template-columns: 1fr; }
      .modal-fields { grid-template-columns: 1fr; }
      .head h1 { font-size: 22px; }
      .toolbar { align-items: stretch; flex-direction: column; }
      .search input { width: 100%; }
      .kpis { gap: 8px; }
      .kpi { padding: 13px; }
    }
  `;

  // =========================================
  // COMPONENTS
  // =========================================

  function button(label, action, id = "", kind = "") {
    const c = kind ||
      (/^new-|^approve-|^receipt$/.test(action)
        ? "primary"
        : /^delete-|^reject-/.test(action)
          ? "bad"
          : "");

    return `
      <button type="button" class="action ${c}"
        data-action="${esc(action)}"
        data-id="${esc(id)}">${esc(label)}</button>
    `;
  }

  function badge(v) {
    v = String(v || "—");

    const c =
      /Completed|Approved|Available|Active|Healthy|Fulfilled|Paid|Returned|Good/i.test(v)
        ? "good"
        : /Rejected|Cancelled|Poor|Damaged|Critical|Low Stock/i.test(v)
          ? "bad"
          : "";

    return `<span class="badge ${c}">${esc(v)}</span>`;
  }

  function progress(value) {
    const n = Math.min(100, Math.max(0, num(value)));

    return `
      <div class="progress">
        <div class="track"><span style="width:${n}%"></span></div>
        <b>${n}%</b>
      </div>
    `;
  }

  function name(first, second = "") {
    return `
      <strong>${esc(first || "—")}</strong>
      ${second ? `<small>${esc(second)}</small>` : ""}
    `;
  }

  function panel(heading, body, subtitle = "") {
    return `
      <section class="panel">
        <div class="panel-header">
          <div>
            <h3>${esc(heading)}</h3>
            ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
          </div>
        </div>
        ${body}
      </section>
    `;
  }

  function table(headings, records, cells) {
    const q = state.search.trim().toLowerCase();

    const filtered = records.filter(r =>
      (!q || JSON.stringify(r).toLowerCase().includes(q)) &&
      (!state.status ||
        Object.values(r).some(v => String(v) === state.status))
    );

    return `
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              ${headings.map(h => `<th>${esc(h)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length
                ? filtered.map(r => `
                    <tr>
                      ${cells(r).map(c => `<td>${c}</td>`).join("")}
                    </tr>
                  `).join("")
                : `<tr><td colspan="${headings.length}"
                    class="empty">No matching records.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    `;
  }

  // =========================================
  // API
  // =========================================

  const datasets = {
    dashboard: role === "resource"
      ? ["dashboard", "materials", "equipment", "requests", "allocations"]
      : ["dashboard", "projects", "tasks", "requests"],
    projects: ["projects"],
    tasks: ["tasks", "projects"],
    milestones: ["milestones", "projects"],
    approvals: ["requests", "projects"],
    resources: ["materials", "equipment"],
    financials: ["budgets", "expenses", "projects"],
    progress: ["daily-progress", "tasks", "projects"],
    requests: ["requests", "projects", "materials", "equipment"],
    checks: ["equipment-checks"],
    materials: ["materials"],
    equipment: ["equipment"],
    fulfillment: ["requests"],
    allocations: ["allocations", "equipment", "projects"],
    movements: ["movements", "materials", "receipts", "suppliers", "projects"],
    reports: ["reports"]
  };

  async function api(path, method = "GET", body) {
    const headers = { Accept: "application/json" };

    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["X-CSRF-Token"] = state.csrf || "";
    }

    const response = await fetch(API + path, {
      method,
      credentials: "same-origin",
      headers,
      body: method === "GET" ? undefined : JSON.stringify(body || {})
    });

    if (response.status === 401) {
      location.assign("/login");
      throw new Error("Session expired");
    }

    const json = await response.json().catch(() => ({}));

    if (!response.ok || json.success === false) {
      throw new Error(
        json.message || ("Request failed (" + response.status + ")")
      );
    }

    return json.data;
  }

  function toast(message, kind = "") {
    const e = $("toast");
    if (!e) return;

    e.textContent = message;
    e.className = "toast " + kind;
    e.hidden = false;

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => e.hidden = true, 4500);
  }

  function closeConfirm(result = false) {
    const resolve = state.confirm;
    state.confirm = null;
    $("confirmModal").hidden = true;
    resolve?.(result);
  }

  function confirmAction({
    title = "Confirm Action",
    message,
    confirmText = "Confirm",
    kind = "primary"
  }) {
    if (state.confirm) closeConfirm(false);

    $("confirmTitle").textContent = title;
    $("confirmMessage").textContent = message;

    const accept = $("acceptConfirm");
    accept.textContent = confirmText;
    accept.className = "action " + kind;

    $("confirmModal").hidden = false;
    accept.focus();

    return new Promise(resolve => {
      state.confirm = resolve;
    });
  }

  async function ensure(keys) {
    for (const k of keys) {
      if (!(k in state.data)) {
        state.data[k] = await api("/" + k);
      }
    }
  }

  async function load() {
    const sequence = ++state.seq;

    $("content").innerHTML = panel(
      "Loading",
      '<p class="empty">Loading BUILDORA records...</p>'
    );

    try {
      const results = await Promise.all(
        (datasets[state.page] || []).map(
          async key => [key, await api("/" + key)]
        )
      );

      if (sequence !== state.seq) return;

      for (const [key, value] of results) {
        state.data[key] = value;
      }

      render();
    } catch (err) {
      if (sequence !== state.seq) return;

      $("content").innerHTML = panel(
        "Unable to load",
        `<p class="empty">${esc(err.message)}</p>
         ${button("Retry", "reload")}`
      );
    }
  }

  // =========================================
  // DATA TABLES
  // =========================================

  function projectsTable() {
    return table(
      ["Project", "Client / Location", "Status", "Timeline", "Actions"],
      rows("projects"),
      r => [
        name(r.project_name, r.project_code),
        name(r.client_name, r.location),
        badge(r.project_status),
        day(r.start_date) +
          "<small>To " + day(r.expected_end_date) + "</small>",
        role === "manager"
          ? button("Edit", "edit-project", r.id) +
            button("Assign Supervisor", "assign-supervisor", r.id) +
            (r.project_status === "Planning"
              ? button("Delete", "delete-project", r.id) : "")
          : button("Details", "project-detail", r.id)
      ]
    );
  }

  function tasksTable() {
    return table(
      ["Task", "Project", "Priority", "Progress", "Status", "Actions"],
      rows("tasks"),
      r => [
        name(r.task_name, day(r.due_date)),
        esc(project(r.project_id)),
        badge(r.priority),
        progress(r.progress_percentage),
        badge(r.task_status),
        role === "manager"
          ? button("Edit", "edit-task", r.id) +
            button("Assign Worker", "assign-worker", r.id) +
            button("Progress", "progress-task", r.id) +
            (r.task_status === "Pending" &&
              num(r.progress_percentage) === 0
              ? button("Delete", "delete-task", r.id) : "")
          : button("Update Progress", "progress-task", r.id) +
            button("Assign Worker", "assign-worker", r.id)
      ]
    );
  }

  function milestonesTable() {
    return table(
      ["Milestone", "Project", "Target", "Progress", "Status", "Actions"],
      rows("milestones"),
      r => [
        name(r.milestone_name),
        esc(project(r.project_id)),
        day(r.target_date),
        progress(r.progress_percentage),
        badge(r.milestone_status),
        button("Edit", "edit-milestone", r.id) +
          (r.milestone_status === "Pending" &&
            num(r.progress_percentage) === 0
            ? button("Delete", "delete-milestone", r.id) : "")
      ]
    );
  }

  function requestsTable(approval = false) {
    return table(
      ["Request", "Project", "Priority", "Status", "Items", "Actions"],
      rows("requests"),
      r => [
        name(r.request_code, r.purpose),
        esc(r.project_name || project(r.project_id)),
        badge(r.priority),
        badge(r.request_status),
        (r.items || []).map(i =>
          esc(i.material_name || i.equipment_name || i.resource_type) +
          " (" + num(i.requested_quantity) + ")"
        ).join("<hr>") || "—",
        approval && r.request_status === "Pending"
          ? button("Approve", "approve-request", r.id) +
            button("Reject", "reject-request", r.id)
          : "—"
      ]
    );
  }

  function materialsTable(lowOnly = false) {
    const filtered = rows("materials").filter(
      r => !lowOnly || num(r.current_stock) <= num(r.minimum_stock)
    );

    return table(
      ["Material", "Category", "Stock / Minimum", "Unit Cost", "Actions"],
      filtered,
      r => [
        name(r.material_name, r.material_code),
        esc(r.category),
        badge(
          num(r.current_stock) <= num(r.minimum_stock)
            ? "Low Stock" : "Healthy"
        ) +
          "<small>" + num(r.current_stock) + " " +
          esc(r.unit_of_measure) + " / minimum " +
          num(r.minimum_stock) + "</small>",
        money(r.unit_cost),
        role === "resource"
          ? button("Edit", "edit-material", r.id) +
            button("Stock", "stock", r.id) +
            (num(r.current_stock) === 0
              ? button("Delete", "delete-material", r.id) : "")
          : "—"
      ]
    );
  }

  function equipmentTable() {
    return table(
      ["Equipment", "Type", "Condition", "Availability", "Actions"],
      rows("equipment"),
      r => [
        name(r.equipment_name, r.equipment_code),
        esc(r.equipment_type),
        badge(r.condition_status),
        badge(r.equipment_status),
        role === "resource"
          ? button("Edit", "edit-equipment", r.id) +
            (r.equipment_status === "Available"
              ? button("Delete", "delete-equipment", r.id) : "")
          : "—"
      ]
    );
  }

  function budgetsTable() {
    return table(
      ["Budget", "Project", "Category", "Amount", "Status", "Actions"],
      rows("budgets"),
      r => [
        name(r.budget_name),
        esc(project(r.project_id)),
        esc(r.budget_category),
        money(r.allocated_amount),
        badge(r.budget_status),
        r.budget_status === "Draft"
          ? button("Approve", "approve-budget", r.id) : "—"
      ]
    );
  }

  function expensesTable() {
    return table(
      ["Expense", "Project", "Category", "Amount", "Date"],
      rows("expenses"),
      r => [
        name(r.expense_description, r.expense_code),
        esc(project(r.project_id)),
        esc(r.expense_category),
        money(r.expense_amount),
        day(r.expense_date)
      ]
    );
  }

  function updatesTable() {
    return table(
      ["Task", "Progress", "Description", "Date"],
      rows("daily-progress"),
      r => [
        name(r.task_name),
        progress(r.progress_percentage),
        esc(r.update_description),
        day(r.update_date || r.created_at)
      ]
    );
  }

  function checksTable() {
    return table(
      ["Equipment", "Condition", "Status", "Next Maintenance"],
      state.data["equipment-checks"]?.equipment || [],
      r => [
        name(r.equipment_name),
        badge(r.condition_status),
        badge(r.equipment_status),
        day(r.next_maintenance_date)
      ]
    );
  }

  function allocationsTable() {
    return table(
      ["Equipment", "Project", "Allocated", "Return Due", "Status", "Actions"],
      rows("allocations"),
      r => [
        name(r.equipment_name),
        esc(r.project_name || project(r.project_id)),
        day(r.allocation_date),
        day(r.expected_return_date),
        badge(r.allocation_status),
        ["Allocated", "In Use"].includes(r.allocation_status)
          ? button("Return", "return-equipment", r.id) : "—"
      ]
    );
  }

  function movementsTable() {
    return table(
      ["Material", "Type", "Quantity", "Reference", "Date"],
      rows("movements"),
      r => [
        name(
          r.material_name ||
          find("materials", r.material_id)?.material_name ||
          ("Material #" + r.material_id)
        ),
        badge(r.movement_type),
        esc(r.quantity),
        esc(r.reference_number),
        day(r.movement_date || r.created_at)
      ]
    );
  }

  function receiptsTable() {
    return table(
      ["Receipt", "Supplier", "Status", "Date"],
      rows("receipts"),
      r => [
        name(r.receipt_code),
        esc(r.supplier_name || r.supplier_id),
        badge(r.receipt_status),
        day(r.receipt_date)
      ]
    );
  }

  function suppliersTable() {
    return table(
      ["Supplier", "Contact", "Status"],
      rows("suppliers"),
      r => [
        name(r.supplier_name, r.supplier_code),
        esc(r.contact_person || r.contact_number),
        badge(r.supplier_status)
      ]
    );
  }

  function fulfillmentTable() {
    const records = rows("requests")
      .filter(r =>
        ["Approved", "Partially Fulfilled"].includes(r.request_status)
      )
      .flatMap(r =>
        (r.items || []).map(i => ({
          ...i,
          request_code: r.request_code,
          project_name: r.project_name
        }))
      );

    return table(
      ["Request", "Resource", "Requested", "Remaining", "Action"],
      records,
      r => [
        name(r.request_code, r.project_name),
        esc(r.material_name || r.equipment_name),
        esc(r.requested_quantity),
        esc(Math.max(
          0,
          num(r.approved_quantity) - num(r.fulfilled_quantity)
        )),
        num(r.approved_quantity) > num(r.fulfilled_quantity)
          ? button("Fulfill", "fulfill-item", r.id)
          : badge("Fulfilled")
      ]
    );
  }

  // =========================================
  // DASHBOARDS
  // =========================================

  function metrics() {
    const report = state.data.reports || state.data.dashboard || {};

    const count = (key, statuses = null) =>
      (report[key] || [])
        .filter(r => !statuses || statuses.includes(r.status))
        .reduce((sum, r) => sum + num(r.total), 0);

    let cards;

    if (role === "manager") {
      cards = [
        ["Active Projects", count("projects", ["Planning", "Ongoing"])],
        ["Open Tasks",
          count("tasks") - count("tasks", ["Completed", "Cancelled"])],
        ["Pending Approvals", count("requests", ["Pending"])],
        ["Approved Budget", money(report.finances?.approved_budget)]
      ];
    } else if (role === "supervisor") {
      cards = [
        ["Assigned Projects", count("projects")],
        ["Open Tasks",
          count("tasks") - count("tasks", ["Completed", "Cancelled"])],
        ["Pending Requests", count("requests", ["Pending"])],
        ["Completed Tasks", count("tasks", ["Completed"])]
      ];
    } else {
      cards = [
        ["Materials", report.inventory?.materials || 0],
        ["Low Stock", report.inventory?.low_stock || 0],
        ["Ready to Fulfill",
          count("requests", ["Approved", "Partially Fulfilled"])],
        ["Projects", count("projects")]
      ];
    }

    return `
      <div class="kpis">
        ${cards.map(([label, value]) => `
          <div class="kpi">
            <small>${esc(label)}</small>
            <strong>${esc(value)}</strong>
            <p>Live records</p>
          </div>
        `).join("")}
      </div>
    `;
  }

  function hero() {
    const first = state.user?.name?.split(" ")[0] || "User";

    const action =
      role === "manager"
        ? ["New Project", "new-project"]
        : role === "supervisor"
          ? ["New Request", "new-request"]
          : ["Stock Movement", "stock"];

    return `
      <section class="hero">
        <div>
          <small>${esc(config.name.toUpperCase())} WORKSPACE</small>
          <h2>Welcome back, ${esc(first)}</h2>
          <p>Construction operations and connected project records.</p>
        </div>
        ${button(action[0], action[1], "", "primary")}
      </section>
    `;
  }

  function dashboard() {
    if (role === "manager") {
      const latest = rows("projects")
        .slice(0, 8)
        .map(r => `
          <div class="list-row">
            ${name(r.project_name, r.project_code)}
            ${badge(r.project_status)}
          </div>
        `).join("") || '<p class="empty">No projects.</p>';

      const pending = rows("requests")
        .filter(r => r.request_status === "Pending")
        .slice(0, 8)
        .map(r => `
          <div class="list-row">
            ${name(r.request_code, r.project_name)}
            ${button("Review", "goto-approvals")}
          </div>
        `).join("") || '<p class="empty">No pending approvals.</p>';

      return hero() + metrics() + `
        <div class="two-col">
          ${panel(
            "Recent Projects",
            '<div class="scroll-list">' + latest + '</div>'
          )}
          ${panel(
            "Pending Approvals",
            '<div class="scroll-list">' + pending + '</div>'
          )}
        </div>
      `;
    }

    if (role === "supervisor") {
      return hero() +
        metrics() +
        panel("Assigned Site Tasks", tasksTable()) +
        panel("Recent Requests", requestsTable());
    }

    const low = rows("materials").filter(
      r => num(r.current_stock) <= num(r.minimum_stock)
    );

    return hero() +
      metrics() +
      panel(
        "Low Stock",
        table(
          ["Material", "Stock", "Minimum"],
          low,
          r => [
            name(r.material_name),
            esc(r.current_stock),
            esc(r.minimum_stock)
          ]
        )
      ) +
      panel("Resource Requests", requestsTable());
  }

  function reports() {
    const report = state.data.reports || {};

    return metrics() +
      Object.entries({
        projects: "Projects",
        tasks: "Tasks",
        requests: "Requests"
      }).map(([key, heading]) =>
        panel(
          heading,
          `<div class="scroll-list">
            ${(report[key] || []).map(r => `
              <div class="list-row">
                ${badge(r.status)}
                <strong>${esc(r.total)}</strong>
              </div>
            `).join("") || '<p class="empty">No records.</p>'}
          </div>`
        )
      ).join("");
  }

  function content() {
    switch (state.page) {
      case "dashboard":
        return dashboard();
      case "projects":
        return panel(
          role === "supervisor" ? "Assigned Projects" : "Projects",
          projectsTable()
        );
      case "tasks":
        return panel("Project Tasks", tasksTable());
      case "milestones":
        return panel("Milestones", milestonesTable());
      case "approvals":
        return panel("Pending Approvals", requestsTable(true));
      case "resources":
        return panel("Materials", materialsTable()) +
          panel("Equipment", equipmentTable());
      case "financials":
        return panel("Project Budgets", budgetsTable()) +
          panel("Expenses", expensesTable());
      case "progress":
        return panel("Site Tasks", tasksTable()) +
          panel("Daily Progress History", updatesTable());
      case "requests":
        return panel("Resource Requests", requestsTable());
      case "checks":
        return panel("Equipment Status", checksTable());
      case "materials":
        return panel("Low Stock", materialsTable(true)) +
          panel("Material Inventory", materialsTable());
      case "equipment":
        return panel("Equipment Registry", equipmentTable());
      case "fulfillment":
        return panel("Approved Fulfillment", fulfillmentTable());
      case "allocations":
        return panel("Equipment Allocations", allocationsTable());
      case "movements":
        return panel(
          "Stock Movements",
          movementsTable(),
          "Manual stock entries only. Movement history is read-only; receipts and fulfillment do not update inventory automatically."
        ) +
          panel("Supplier Receipts", receiptsTable()) +
          panel("Suppliers", suppliersTable());
      case "reports":
        return reports();
      default:
        return panel(
          "Unavailable",
          '<p class="empty">Unknown page.</p>'
        );
    }
  }

  // =========================================
  // PAGE ACTIONS
  // =========================================

  const pageActions = {
    manager: {
      projects: [["New Project", "new-project"]],
      tasks: [["Create Task", "new-task"]],
      milestones: [["Add Milestone", "new-milestone"]],
      financials: [
        ["New Budget", "new-budget"],
        ["Record Expense", "new-expense"]
      ]
    },
    supervisor: {
      requests: [["Submit Request", "new-request"]]
    },
    resource: {
      materials: [["Add Material", "new-material"]],
      equipment: [["Register Equipment", "new-equipment"]],
      allocations: [["Allocate Equipment", "allocate-equipment"]],
      movements: [
        ["New Supplier", "new-supplier"],
        ["Record Receipt", "receipt"]
      ]
    }
  };

  // =========================================
  // NOTIFICATIONS
  // =========================================

  function notifications() {
    const alerts = [];

    if (role === "manager") {
      rows("requests")
        .filter(r => r.request_status === "Pending")
        .slice(0, 8)
        .forEach(r => {
          alerts.push(["approvals", r.request_code, "Needs approval"]);
        });
    }

    if (role === "supervisor") {
      rows("tasks")
        .filter(r =>
          !["Completed", "Cancelled"].includes(r.task_status)
        )
        .slice(0, 8)
        .forEach(r => {
          alerts.push(["tasks", r.task_name, r.task_status]);
        });
    }

    if (role === "resource") {
      rows("materials")
        .filter(r =>
          num(r.current_stock) <= num(r.minimum_stock)
        )
        .slice(0, 8)
        .forEach(r => {
          alerts.push(["materials", r.material_name, "Low stock"]);
        });
    }

    $("bellCount").textContent =
      alerts.length > 9 ? "9+" : String(alerts.length);

    $("bellCount").hidden = alerts.length === 0;

    $("notificationSummary").textContent =
      alerts.length
        ? alerts.length +
          (alerts.length === 1 ? " active alert" : " active alerts")
        : "No new alerts";

    $("notificationList").innerHTML =
      alerts.map(([page, label, detail]) => `
        <button type="button"
          class="notification-row"
          data-page="${esc(page)}">
          <span class="notification-dot" aria-hidden="true"></span>
          <span class="notification-text">
            <strong>${esc(label)}</strong>
            <small>${esc(detail)}</small>
          </span>
        </button>
      `).join("") ||
      '<div class="notification-empty">No current alerts.</div>';
  }

  // =========================================
  // RENDER
  // =========================================

  function render() {
    $("pageTitle").textContent =
      config.pages.find(([id]) => id === state.page)?.[1] ||
      "Dashboard";

    $("userName").textContent =
      state.user?.name || "User";

    document.querySelectorAll("nav [data-page]")
      .forEach(el => {
        el.classList.toggle(
          "active",
          el.dataset.page === state.page
        );
      });

    $("toolbar").hidden =
      ["dashboard", "reports"].includes(state.page);

    $("pageActions").innerHTML =
      (pageActions[role][state.page] || [])
        .map(([label, action]) =>
          button(label, action, "", "primary")
        ).join("");

    const current =
      state.page === "projects"
        ? rows("projects")
        : state.page === "tasks"
          ? rows("tasks")
          : state.page === "milestones"
            ? rows("milestones")
            : ["approvals", "requests", "fulfillment"].includes(state.page)
              ? rows("requests")
              : state.page === "materials"
                ? rows("materials")
                : state.page === "equipment"
                  ? rows("equipment")
                  : state.page === "allocations"
                    ? rows("allocations")
                    : [];

    const statuses = [
      ...new Set(
        current.flatMap(r =>
          Object.entries(r)
            .filter(([key, value]) =>
              key.includes("status") && value
            )
            .map(([, value]) => String(value))
        )
      )
    ].sort();

    $("statusArea").hidden = !statuses.length;

    $("statusMenu").innerHTML =
      ["", ...statuses].map(v => `
        <button data-status="${esc(v)}">
          ${esc(v || "All Statuses")}
        </button>
      `).join("");

    $("statusLabel").textContent =
      state.status || "Filter Status";

    $("content").innerHTML = content();

    notifications();
  }

  function navigate(page) {
    if (!config.pages.some(([id]) => id === page)) return;

    state.page = page;
    state.search = "";
    state.status = "";

    $("searchInput").value = "";
    $("statusMenu").hidden = true;
    $("notifications").hidden = true;
    $("bell").setAttribute("aria-expanded", "false");
    $("sidebar").classList.remove("open");
    $("overlay").hidden = true;

    load();
  }

  // =========================================
  // FORM COMPONENTS
  // =========================================

  const options = (key, label) =>
    rows(key).map(r => [r.id, r[label] || r.name]);

  const choice = items => items.map(v => [v, v]);

  const conditions = choice([
    "Excellent", "Good", "Fair", "Poor"
  ]);

  const priorities = choice([
    "Low", "Medium", "High", "Critical"
  ]);

  const categories = choice([
    "Materials",
    "Labor",
    "Equipment",
    "Transportation",
    "Utilities",
    "Other"
  ]);

  function field(
    key,
    label,
    type = "text",
    value = "",
    required = true
  ) {
    const v = type === "date"
      ? (value ? day(value) : "")
      : value;

    return `
      <label class="field">
        <span>${esc(label)}</span>
        <input
          type="${esc(type)}"
          name="${esc(key)}"
          value="${esc(v)}"
          ${required ? "required" : ""}
          ${type === "number" ? 'min="0" step="0.01"' : ""}
        >
      </label>
    `;
  }

  function selectField(
    key,
    label,
    values,
    selected = "",
    required = true
  ) {
    return `
      <label class="field">
        <span>${esc(label)}</span>
        <select name="${esc(key)}" ${required ? "required" : ""}>
          ${required ? "" : '<option value="">None</option>'}
          ${values.map(([id, text]) => `
            <option
              value="${esc(id)}"
              ${String(id) === String(selected) ? "selected" : ""}
            >${esc(text)}</option>
          `).join("")}
        </select>
      </label>
    `;
  }

  const textarea = (key, label, value = "") => `
    <label class="field wide">
      <span>${esc(label)}</span>
      <textarea name="${esc(key)}" rows="3">${esc(value)}</textarea>
    </label>
  `;

  const autoCode = (
    key,
    value = "Generated automatically"
  ) => `
    <label class="field">
      <span>${esc(title(key))}</span>
      <input
        class="read"
        name="${esc(key)}"
        value="${esc(value)}"
        readonly
      >
    </label>
  `;

  const lookups = {
    "assign-supervisor": ["supervisor-users"],
    "assign-worker": ["workers"],
    "new-task": ["projects", "milestones"],
    "new-milestone": ["projects"],
    "new-budget": ["projects"],
    "new-expense": ["projects"],
    "new-request": ["projects", "materials", "equipment"],
    stock: ["materials", "projects"],
    "allocate-equipment": ["equipment", "projects"],
    receipt: ["suppliers", "materials", "projects"]
  };

  // =========================================
  // FORM FIELDS
  // =========================================

  function formFields(action, row = {}) {
    const f = field;
    const s = selectField;
    const p = () => options("projects", "project_name");

    switch (action) {
      case "new-project":
        return autoCode("project_code", "Loading...") +
          f("project_name", "Project Name") +
          f("client_name", "Client Name") +
          f("location", "Location") +
          f("start_date", "Start Date", "date") +
          f("expected_end_date", "Expected End Date", "date") +
          textarea("description", "Description");

      case "edit-project":
        return f("project_name", "Project Name", "text", row.project_name) +
          f("client_name", "Client Name", "text", row.client_name) +
          f("location", "Location", "text", row.location) +
          f("start_date", "Start Date", "date", row.start_date) +
          f("expected_end_date", "End Date", "date", row.expected_end_date) +
          s(
            "project_status",
            "Status",
            choice(["Planning", "Ongoing", "On Hold", "Completed", "Cancelled"]),
            row.project_status
          ) +
          textarea("description", "Description", row.description);

      case "assign-supervisor":
        return s(
          "supervisor_id",
          "Site Supervisor",
          options("supervisor-users", "name")
        );

      case "new-task":
        return s("project_id", "Project", p()) +
          s(
            "milestone_id",
            "Milestone",
            options("milestones", "milestone_name"),
            "",
            false
          ) +
          f("task_name", "Task Name") +
          f("start_date", "Start Date", "date") +
          f("due_date", "Due Date", "date") +
          s("priority", "Priority", priorities, "Medium") +
          textarea("task_description", "Description");

      case "edit-task":
        return f("task_name", "Task Name", "text", row.task_name) +
          f("start_date", "Start Date", "date", row.start_date) +
          f("due_date", "Due Date", "date", row.due_date) +
          s("priority", "Priority", priorities, row.priority) +
          textarea("task_description", "Description", row.task_description);

      case "assign-worker":
        return s(
          "worker_id",
          "Worker",
          rows("workers").map(w => [
            w.id,
            (w.first_name || "") + " " + (w.last_name || "")
          ])
        );

      case "progress-task":
        return f(
          "progress_percentage",
          "Progress (%)",
          "number",
          row.progress_percentage
        ) +
          textarea("update_description", "Work Completed") +
          textarea("remarks", "Remarks");

      case "new-milestone":
        return s("project_id", "Project", p()) +
          f("milestone_name", "Milestone Name") +
          f("target_date", "Target Date", "date") +
          textarea("description", "Description");

      case "edit-milestone":
        return f(
          "milestone_name",
          "Milestone Name",
          "text",
          row.milestone_name
        ) +
          f("target_date", "Target Date", "date", row.target_date) +
          f(
            "progress_percentage",
            "Progress (%)",
            "number",
            row.progress_percentage
          ) +
          s(
            "milestone_status",
            "Status",
            choice(["Pending", "In Progress", "Completed", "Delayed", "Cancelled"]),
            row.milestone_status
          ) +
          textarea("description", "Description", row.description);

      case "new-budget":
        return s("project_id", "Project", p()) +
          f("budget_name", "Budget Name") +
          s("budget_category", "Category", categories, "Materials") +
          f("allocated_amount", "Allocated Amount", "number") +
          f("start_date", "Start Date", "date") +
          f("end_date", "End Date", "date", "", false);

      case "new-expense":
        return autoCode("expense_code") +
          s("project_id", "Project", p()) +
          s("expense_category", "Category", categories, "Materials") +
          f("expense_description", "Expense Description") +
          f("expense_amount", "Amount", "number") +
          f("expense_date", "Expense Date", "date") +
          s(
            "payment_status",
            "Payment Status",
            choice(["Unpaid", "Partially Paid", "Paid"]),
            "Unpaid"
          );

      case "new-request":
        return autoCode("request_code") +
          s("project_id", "Project", p()) +
          f("purpose", "Purpose") +
          f("needed_date", "Needed Date", "date", "", false) +
          s(
            "priority",
            "Priority",
            choice(["Low", "Medium", "High", "Urgent"]),
            "Medium"
          ) +
          s(
            "resource_type",
            "Resource Type",
            choice(["Material", "Equipment"]),
            "Material"
          ) +
          '<div data-kind="Material">' +
          s(
            "material_id",
            "Material",
            options("materials", "material_name"),
            "",
            false
          ) +
          '</div><div data-kind="Equipment">' +
          s(
            "equipment_id",
            "Equipment",
            options("equipment", "equipment_name"),
            "",
            false
          ) +
          '</div>' +
          f("requested_quantity", "Quantity", "number", 1);

      case "new-material":
        return autoCode("material_code") +
          f("material_name", "Material Name") +
          f("category", "Category") +
          f("unit_of_measure", "Unit") +
          f("minimum_stock", "Minimum Stock", "number", 0) +
          f("unit_cost", "Unit Cost", "number", 0) +
          textarea("description", "Description");

      case "edit-material":
        return f("material_name", "Material Name", "text", row.material_name) +
          f("category", "Category", "text", row.category) +
          f("unit_of_measure", "Unit", "text", row.unit_of_measure) +
          f("minimum_stock", "Minimum Stock", "number", row.minimum_stock) +
          f("unit_cost", "Unit Cost", "number", row.unit_cost);

      case "new-equipment":
        return autoCode("equipment_code") +
          f("equipment_name", "Equipment Name") +
          f("equipment_type", "Equipment Type") +
          s("condition_status", "Condition", conditions, "Good") +
          f("brand", "Brand", "text", "", false) +
          f("model", "Model", "text", "", false) +
          f("serial_number", "Serial Number", "text", "", false);

      case "edit-equipment":
        return f(
          "equipment_name",
          "Equipment Name",
          "text",
          row.equipment_name
        ) +
          f("equipment_type", "Type", "text", row.equipment_type) +
          s("condition_status", "Condition", conditions, row.condition_status) +
          f(
            "next_maintenance_date",
            "Next Maintenance",
            "date",
            row.next_maintenance_date,
            false
          ) +
          textarea("description", "Description", row.description);

      case "stock":
        return (
          row.id
            ? `<p class="wide">Material: ${esc(row.material_name)}</p>`
            : s(
                "material_id",
                "Material",
                options("materials", "material_name")
              )
        ) +
          s(
            "movement_type",
            "Movement Type",
            choice(["Stock In", "Stock Out", "Return"]),
            "Stock In"
          ) +
          f("quantity", "Quantity", "number") +
          f("reference_number", "Reference", "text", "", false) +
          s("project_id", "Project", p(), "", false) +
          textarea("remarks", "Remarks");

      case "allocate-equipment":
        return s(
          "equipment_id",
          "Available Equipment",
          rows("equipment")
            .filter(r => r.equipment_status === "Available")
            .map(r => [r.id, r.equipment_name])
        ) +
          s("project_id", "Project", p()) +
          f("expected_return_date", "Expected Return", "date", "", false) +
          textarea("remarks", "Remarks");

      case "return-equipment":
        return s(
          "condition_on_return",
          "Condition on Return",
          conditions,
          "Good"
        );

      case "fulfill-item":
        return row.resource_type === "Material"
          ? f(
              "quantity",
              "Quantity to Fulfill",
              "number",
              num(row.approved_quantity) - num(row.fulfilled_quantity)
            )
          : f(
              "expected_return_date",
              "Expected Return",
              "date",
              "",
              false
            );

      case "new-supplier":
        return autoCode("supplier_code") +
          f("supplier_name", "Supplier Name") +
          f("contact_person", "Contact Person", "text", "", false) +
          f("contact_number", "Contact Number", "text", "", false) +
          f("email", "Email", "email", "", false) +
          textarea("address", "Address");

      case "receipt":
        return autoCode("receipt_code") +
          s("supplier_id", "Supplier", options("suppliers", "supplier_name")) +
          s("material_id", "Material", options("materials", "material_name")) +
          f("received_quantity", "Quantity Received", "number") +
          f("unit_cost", "Unit Cost", "number") +
          s(
            "item_condition",
            "Condition",
            choice(["Good", "Damaged", "Rejected"]),
            "Good"
          ) +
          s("project_id", "Project", p(), "", false) +
          f("delivery_reference", "Delivery Reference", "text", "", false);

      default:
        return "";
    }
  }

  // =========================================
  // FORM HANDLING
  // =========================================

  function syncForm() {
    const form = $("form");

    const type =
      form.querySelector('[name="resource_type"]')?.value;

    document.querySelectorAll("#form [data-kind]")
      .forEach(el => {
        el.hidden = el.dataset.kind !== type;
        const dropdown = el.querySelector("select");

        if (dropdown) {
          dropdown.required = !el.hidden;
        }
      });

    const selectedProject =
      form.querySelector('[name="project_id"]');

    const milestone =
      form.querySelector('[name="milestone_id"]');

    if (selectedProject && milestone) {
      const previous = milestone.value;

      const matches = rows("milestones").filter(
        r => String(r.project_id) === selectedProject.value
      );

      milestone.innerHTML =
        '<option value="">None</option>' +
        matches.map(r => `
          <option value="${esc(r.id)}">
            ${esc(r.milestone_name)}
          </option>
        `).join("");

      if (matches.some(r => String(r.id) === previous)) {
        milestone.value = previous;
      }
    }
  }

  async function openForm(action, record = {}) {
    try {
      await ensure(lookups[action] || []);

      const modal = { action, record };
      state.modal = modal;

      $("formTitle").textContent = title(action);
      $("formFields").innerHTML = formFields(action, record);
      $("modal").hidden = false;

      const submit =
        $("form").querySelector('[type="submit"]');

      submit.disabled = false;
      syncForm();

      if (action === "new-project") {
        const codeInput =
          $("form").querySelector('[name="project_code"]');

        submit.disabled = true;

        try {
          const result = await api("/projects/next-code");

          if (state.modal !== modal) return;

          codeInput.value = result.project_code;
          submit.disabled = false;
        } catch (err) {
          codeInput.value = "Unavailable";
          toast(err.message, "error");
        }
      }
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function closeForm() {
    state.modal = null;
    $("modal").hidden = true;
  }

  function validateForm(form) {
    const fields = [
      ...form.querySelectorAll("input, select, textarea")
    ].filter(el =>
      !el.disabled && !el.closest("[hidden]")
    );

    fields.forEach(el => el.classList.remove("invalid"));

    const missing = fields.find(
      el => el.required && !String(el.value).trim()
    );

    if (missing) {
      missing.classList.add("invalid");
      missing.focus();

      const label = missing
        .closest(".field")
        ?.querySelector("span")
        ?.textContent || missing.name;

      throw new Error(label + " is required.");
    }

    const invalid = fields.find(
      el => el.value && !el.checkValidity()
    );

    if (invalid) {
      invalid.classList.add("invalid");
      invalid.focus();

      const label = invalid
        .closest(".field")
        ?.querySelector("span")
        ?.textContent || invalid.name;

      throw new Error(label + " has an invalid value.");
    }
  }

  function validate(values) {
    const datePairs = [
      ["start_date", "expected_end_date"],
      ["start_date", "due_date"],
      ["start_date", "end_date"]
    ];

    for (const [a, b] of datePairs) {
      if (values[a] && values[b] && values[a] > values[b]) {
        throw new Error("End date cannot be before start date");
      }
    }

    for (const k of [
      "quantity",
      "requested_quantity",
      "received_quantity"
    ]) {
      if (k in values && num(values[k]) <= 0) {
        throw new Error(k + " must be greater than zero");
      }
    }

    if (
      "progress_percentage" in values &&
      (
        num(values.progress_percentage) < 0 ||
        num(values.progress_percentage) > 100
      )
    ) {
      throw new Error("Progress must be between 0 and 100");
    }
  }

  async function save(event) {
    event.preventDefault();

    if (!state.modal) return;

    const { action, record } = state.modal;

    const values = Object.fromEntries(
      new FormData(event.currentTarget)
    );

    let path = "";
    let method = "POST";
    let body = { ...values };

    const edit = tableName => {
      path = "/" + tableName + "/" + record.id;
      method = "PATCH";
    };

    try {
      validateForm(event.currentTarget);
      validate(values);

      switch (action) {
        case "new-project":
          path = "/projects";
          break;

        case "edit-project":
          edit("projects");
          break;

        case "assign-supervisor":
          path = "/projects/" + record.id + "/supervisors";
          body = {
            supervisor_id: num(values.supervisor_id)
          };
          break;

        case "new-task":
          path = "/tasks";
          body = {
            ...values,
            project_id: num(values.project_id),
            milestone_id: values.milestone_id
              ? num(values.milestone_id) : null
          };
          break;

        case "edit-task":
          edit("tasks");
          break;

        case "assign-worker":
          path = "/tasks/" + record.id + "/assignments";
          body = {
            worker_id: num(values.worker_id)
          };
          break;

        case "progress-task":
          path = "/tasks/" + record.id + "/progress";
          body = {
            progress_percentage: num(values.progress_percentage),
            update_description: values.update_description,
            remarks: values.remarks
          };
          break;

        case "new-milestone":
          path = "/milestones";
          body = {
            ...values,
            project_id: num(values.project_id)
          };
          break;

        case "edit-milestone":
          edit("milestones");
          break;

        case "new-budget":
          path = "/budgets";
          body = {
            ...values,
            project_id: num(values.project_id),
            allocated_amount: num(values.allocated_amount),
            end_date: values.end_date || null
          };
          break;

        case "new-expense":
          path = "/expenses";
          body = {
            ...values,
            project_id: num(values.project_id),
            expense_amount: num(values.expense_amount)
          };
          break;

        case "new-request": {
          const resourceId = num(
            values.resource_type === "Material"
              ? values.material_id
              : values.equipment_id
          );

          if (!resourceId) {
            throw new Error("Choose a resource");
          }

          path = "/requests";

          body = {
            project_id: num(values.project_id),
            purpose: values.purpose,
            needed_date: values.needed_date || null,
            priority: values.priority,
            items: [{
              resource_type: values.resource_type,
              requested_quantity: num(values.requested_quantity),
              ...(values.resource_type === "Material"
                ? { material_id: resourceId }
                : { equipment_id: resourceId })
            }]
          };
          break;
        }

        case "new-material":
          path = "/materials";
          body = {
            ...values,
            minimum_stock: num(values.minimum_stock),
            unit_cost: num(values.unit_cost)
          };
          break;

        case "edit-material":
          edit("materials");
          body = {
            ...values,
            minimum_stock: num(values.minimum_stock),
            unit_cost: num(values.unit_cost)
          };
          break;

        case "new-equipment":
          path = "/equipment";
          break;

        case "edit-equipment":
          edit("equipment");
          break;

        case "stock":
          path = "/materials/" +
            (record.id || num(values.material_id)) +
            "/movements";

          body = {
            movement_type: values.movement_type,
            quantity: num(values.quantity),
            project_id: values.project_id
              ? num(values.project_id) : null,
            reference_number: values.reference_number,
            remarks: values.remarks
          };
          break;

        case "allocate-equipment":
          path = "/allocations";

          body = {
            equipment_id: num(values.equipment_id),
            project_id: num(values.project_id),
            expected_return_date:
              values.expected_return_date || null,
            remarks: values.remarks
          };
          break;

        case "return-equipment":
          path = "/allocations/" + record.id + "/return";

          body = {
            condition_on_return: values.condition_on_return
          };
          break;

        case "fulfill-item":
          path = "/request-items/" + record.id + "/fulfill";

          body = record.resource_type === "Material"
            ? { quantity: num(values.quantity) }
            : {
                expected_return_date:
                  values.expected_return_date || null
              };
          break;

        case "new-supplier":
          path = "/suppliers";
          break;

        case "receipt":
          path = "/receipts";

          body = {
            supplier_id: num(values.supplier_id),
            project_id: values.project_id
              ? num(values.project_id) : null,
            delivery_reference:
              values.delivery_reference || null,
            items: [{
              material_id: num(values.material_id),
              received_quantity: num(values.received_quantity),
              unit_cost: num(values.unit_cost),
              item_condition: values.item_condition
            }]
          };
          break;

        default:
          throw new Error("Unsupported action");
      }

      for (const codeField of [
        "project_code",
        "material_code",
        "equipment_code",
        "request_code",
        "expense_code",
        "receipt_code",
        "supplier_code"
      ]) {
        delete body[codeField];
      }

      const submit =
        event.currentTarget.querySelector('[type="submit"]');

      submit.disabled = true;

      try {
        await api(path, method, body);
        closeForm();
        toast("Saved successfully", "success");
        await load();
      } finally {
        submit.disabled = false;
      }
    } catch (err) {
      toast(err.message, "error");
    }
  }

  // =========================================
  // ACTION HANDLERS
  // =========================================

  function rowFor(action, id) {
    if ([
      "edit-project",
      "assign-supervisor",
      "project-detail"
    ].includes(action)) {
      return find("projects", id);
    }

    if ([
      "edit-task",
      "assign-worker",
      "progress-task"
    ].includes(action)) {
      return find("tasks", id);
    }

    if (action === "edit-milestone") {
      return find("milestones", id);
    }

    if (["edit-material", "stock"].includes(action)) {
      return id ? find("materials", id) : {};
    }

    if (action === "edit-equipment") {
      return find("equipment", id);
    }

    if (action === "return-equipment") {
      return find("allocations", id);
    }

    if (action === "fulfill-item") {
      return rows("requests")
        .flatMap(r => r.items || [])
        .find(r => String(r.id) === String(id));
    }

    return {};
  }

  async function handle(action, id) {
    if (action === "reload") {
      return load();
    }

    if (action === "goto-approvals") {
      return navigate("approvals");
    }

    const deletions = {
      "delete-project": "projects",
      "delete-task": "tasks",
      "delete-milestone": "milestones",
      "delete-material": "materials",
      "delete-equipment": "equipment"
    };

    if (deletions[action]) {
      const confirmed = await confirmAction({
        title: "Archive Record",
        message:
          "Archive this record? It will be hidden from active lists, but its history will be kept.",
        confirmText: "Archive",
        kind: "bad"
      });

      if (!confirmed) return;

      try {
        await api(
          "/" + deletions[action] + "/" + id,
          "DELETE"
        );

        toast("Archived successfully", "success");
        await load();
      } catch (err) {
        toast(err.message, "error");
      }

      return;
    }

    if ([
      "approve-request",
      "reject-request",
      "approve-budget"
    ].includes(action)) {
      const rejecting = action === "reject-request";
      const budget = action === "approve-budget";

      const confirmed = await confirmAction({
        title: rejecting
          ? "Reject Request"
          : budget
            ? "Approve Budget"
            : "Approve Request",
        message: rejecting
          ? "Reject this resource request? This decision cannot be undone from this page."
          : budget
            ? "Approve this project budget?"
            : "Approve this resource request?",
        confirmText: rejecting ? "Reject" : "Approve",
        kind: rejecting ? "bad" : "primary"
      });

      if (!confirmed) return;

      const path = budget
        ? "/budgets/" + id + "/approve"
        : "/requests/" + id + "/" +
          (action === "approve-request" ? "approve" : "reject");

      try {
        await api(path, "POST");
        toast("Status updated", "success");
        await load();
      } catch (err) {
        toast(err.message, "error");
      }

      return;
    }

    if (action === "project-detail") {
      try {
        const r = await api("/projects/" + id);

        toast(
          r.project_name + ": " +
          (r.tasks?.length || 0) + " tasks, " +
          (r.milestones?.length || 0) + " milestones"
        );
      } catch (err) {
        toast(err.message, "error");
      }

      return;
    }

    const record = rowFor(action, id);

    if (record === undefined) {
      toast("Record no longer exists", "error");
      return;
    }

    return openForm(action, record);
  }

  // =========================================
  // APP SHELL
  // =========================================

  function shell() {
    $("app").innerHTML = `
      <style>${css}</style>

      <div id="overlay" class="overlay" hidden></div>

      <aside id="sidebar" class="side">
        <div class="logo">
          <span class="stripe"></span>
          BUILDORA
        </div>

        <nav>
          ${config.pages.map(([id, label]) => `
            <button type="button" data-page="${esc(id)}">
              ${esc(label)}
            </button>
          `).join("")}
        </nav>

        <button id="logout" type="button" class="signout">
          ${icon("logout")} Sign Out
        </button>
      </aside>

      <div class="app-main">
        <header class="head">
          <div style="display:flex;align-items:center;gap:12px">
            <button id="menu" type="button" class="icon-btn menu-btn">
              ${icon("menu")}
            </button>

            <div>
              <h1 id="pageTitle">Dashboard</h1>
              <p>Project &amp; Resource Management</p>
            </div>
          </div>

          <div class="head-right">
            <div id="notificationArea" class="positioned">
              <button
                id="bell"
                type="button"
                class="notification-button"
                aria-label="Notifications"
                aria-controls="notifications"
                aria-expanded="false"
                title="Notifications"
              >🔔</button>

              <span
                id="bellCount"
                class="badge-count"
                hidden
              >0</span>

              <div
                id="notifications"
                class="notification-pop pop"
                role="region"
                aria-label="Project and resource notifications"
                hidden
              >
                <div class="notification-title">
                  Notifications
                  <div
                    id="notificationSummary"
                    class="notification-summary"
                  >No new alerts</div>
                </div>

                <div
                  id="notificationList"
                  class="notification-list"
                ></div>

                <div class="notification-footer">
                  Alerts from your current project records
                </div>
              </div>
            </div>

            <div>
              <strong id="userName"></strong>
              <small>${esc(config.name)}</small>
            </div>
          </div>
        </header>

        <main class="workspace">
          <div id="toolbar" class="toolbar" hidden>
            <div class="filters">
              <div class="search">
                ${icon("search")}
                <input
                  id="searchInput"
                  type="search"
                  placeholder="Search records..."
                >
              </div>

              <div
                id="statusArea"
                class="positioned"
                hidden
              >
                <button
                  id="statusButton"
                  type="button"
                  class="filter-btn"
                >
                  <span id="statusLabel">Filter Status</span> ▾
                </button>

                <div id="statusMenu" class="pop" hidden></div>
              </div>
            </div>

            <div id="pageActions" class="page-actions"></div>
          </div>

          <div id="content"></div>
        </main>
      </div>

      <div id="modal" class="modal-bg" hidden>
        <div
          class="modal-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="formTitle"
        >
          <div class="modal-head">
            <h2 id="formTitle">New Record</h2>
            <button
              id="closeForm"
              type="button"
              aria-label="Close"
            >×</button>
          </div>

          <form id="form" novalidate>
            <div id="formFields" class="modal-fields"></div>

            <div class="modal-actions">
              <button
                class="action"
                type="button"
                id="cancelForm"
              >Cancel</button>

              <button
                class="action primary"
                type="submit"
              >Save Changes</button>
            </div>
          </form>
        </div>
      </div>

      <div id="confirmModal" class="modal-bg" hidden>
        <div
          class="modal-card confirm-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirmTitle"
          aria-describedby="confirmMessage"
        >
          <div class="modal-head">
            <h2 id="confirmTitle">Confirm Action</h2>
            <button
              id="closeConfirm"
              type="button"
              aria-label="Close"
            >×</button>
          </div>

          <p id="confirmMessage" class="confirm-message"></p>

          <div class="modal-actions">
            <button
              class="action"
              type="button"
              id="cancelConfirm"
            >Cancel</button>

            <button
              class="action primary"
              type="button"
              id="acceptConfirm"
            >Confirm</button>
          </div>
        </div>
      </div>

      <div id="toast" class="toast" role="status" hidden></div>
    `;

    // Menu

    $("menu").onclick = () => {
      $("sidebar").classList.add("open");
      $("overlay").hidden = false;
    };

    $("overlay").onclick = () => {
      $("sidebar").classList.remove("open");
      $("overlay").hidden = true;
    };

    // Notification dropdown

    $("bell").onclick = () => {
      const opening = $("notifications").hidden;

      $("notifications").hidden = !opening;

      $("bell").setAttribute(
        "aria-expanded",
        String(opening)
      );

      $("statusMenu").hidden = true;
    };

    // Filters

    $("statusButton").onclick = () => {
      $("statusMenu").hidden = !$("statusMenu").hidden;
    };

    $("statusMenu").onclick = event => {
      const selected = event.target.closest("[data-status]");
      if (!selected) return;

      state.status = selected.dataset.status;
      $("statusMenu").hidden = true;
      render();
    };

    $("searchInput").oninput = event => {
      state.search = event.target.value;
      $("content").innerHTML = content();
    };

    // Forms

    $("form").onsubmit = save;
    $("form").onchange = syncForm;
    $("form").oninput = event =>
      event.target.classList?.remove("invalid");

    $("closeForm").onclick = closeForm;
    $("cancelForm").onclick = closeForm;

    $("modal").onclick = event => {
      if (event.target === $("modal")) {
        closeForm();
      }
    };

    $("closeConfirm").onclick = () => closeConfirm(false);
    $("cancelConfirm").onclick = () => closeConfirm(false);
    $("acceptConfirm").onclick = () => closeConfirm(true);

    $("confirmModal").onclick = event => {
      if (event.target === $("confirmModal")) {
        closeConfirm(false);
      }
    };

    // Logout

    $("logout").onclick = async () => {
      const confirmed = await confirmAction({
        title: "Sign Out",
        message: "Log out of BUILDORA and return to the login page?",
        confirmText: "Sign Out",
        kind: "bad"
      });

      if (!confirmed) return;

      const button = $("logout");
      button.disabled = true;
      toast("Logging out...", "success");

      try {
        const response = await fetch("/api/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "X-CSRF-Token": state.csrf
          }
        });

        const json = await response.json().catch(() => ({}));

        if (!response.ok || json.success === false) {
          throw new Error(
            json.message || "Logout failed. Please try again."
          );
        }

        location.assign("/login?message=logout");
      } catch (err) {
        toast(err.message, "error");
        button.disabled = false;
      }
    };

    // Navigation and buttons

    $("app").addEventListener("click", event => {
      const navigation = event.target.closest("[data-page]");

      if (navigation) {
        navigate(navigation.dataset.page);
        return;
      }

      const action = event.target.closest("[data-action]");

      if (action) {
        handle(action.dataset.action, action.dataset.id);
        return;
      }

      if (!event.target.closest("#notificationArea")) {
        $("notifications").hidden = true;

        $("bell").setAttribute(
          "aria-expanded",
          "false"
        );
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        if (state.confirm) closeConfirm(false);
        else if (state.modal) closeForm();

        $("notifications").hidden = true;

        $("bell").setAttribute(
          "aria-expanded",
          "false"
        );
      }
    });
  }

  // =========================================
  // INITIALIZE
  // =========================================

  async function start() {
    const mount = $("app");
    if (!mount) return;

    mount.innerHTML =
      '<p style="padding:30px;font:14px Arial">' +
      'Loading BUILDORA workspace...</p>';

    try {
      const user = await api("/me");

      if (!user.roles?.includes(config.name)) {
        throw new Error(
          "This account lacks the " + config.name + " role"
        );
      }

      state.user = user;
      state.csrf = user.csrfToken;

      shell();
      await load();
    } catch (err) {
      console.error(err);

      mount.innerHTML =
        '<div style="margin:40px auto;max-width:580px;' +
        'padding:30px;border:1px solid #ddd;background:white;' +
        'font:14px Arial">' +
        '<h2>Unable to open BUILDORA</h2>' +
        '<p>' + esc(err.message) + '</p>' +
        '<a href="/login">Return to Login</a>' +
        '</div>';
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start,
      { once: true }
    );
  } else {
    start();
  }
})();
