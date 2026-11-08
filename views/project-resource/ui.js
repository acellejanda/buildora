
(() => {
  "use strict";

  const API = "/project-resource/api";
  const role = document.body.dataset.role;

  const ROLES = {
    manager: {
      name: "Project Manager",
      color: "orange",
      pages: [
        ["dashboard", "Dashboard", "dashboard"],
        ["projects", "Projects", "projects"],
        ["tasks", "Tasks", "tasks"],
        ["milestones", "Milestones", "milestones"],
        ["approvals", "Approvals", "approvals"],
        ["resources", "Resources", "resources"],
        ["budgets", "Financials", "wallet"],
        ["reports", "Reports", "reports"]
      ]
    },
    supervisor: {
      name: "Site Supervisor",
      color: "blue",
      pages: [
        ["dashboard", "Dashboard", "dashboard"],
        ["sites", "Assigned Projects", "projects"],
        ["tasks", "Site Tasks", "tasks"],
        ["progress", "Daily Progress", "reports"],
        ["requests", "Resource Requests", "requests"],
        ["checks", "Equipment Status", "equipment"],
        ["reports", "Reports", "reports"]
      ]
    },
    resource: {
      name: "Resource Manager",
      color: "emerald",
      pages: [
        ["dashboard", "Dashboard", "dashboard"],
        ["materials", "Inventory", "materials"],
        ["equipment", "Equipment", "equipment"],
        ["fulfillment", "Fulfillment", "truck"],
        ["allocations", "Allocations", "allocations"],
        ["movements", "Stock Movements", "movements"],
        ["reports", "Reports", "reports"]
      ]
    }
  };

  if (!ROLES[role]) return;
  const config = ROLES[role];

  const state = {
    user: null,
    csrf: null,
    page: "dashboard",
    data: {},
    search: "",
    status: "",
    modal: null,
    sequence: 0
  };

  const $ = id => document.getElementById(id);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const num = value => Number(value || 0);

  const peso = value =>
    new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP"
    }).format(num(value));

  const date = value =>
    value ? String(value).slice(0, 10) : "—";

  const list = key =>
    Array.isArray(state.data[key]) ? state.data[key] : [];

  const find = (key, id) =>
    list(key).find(row => String(row.id) === String(id));

  const projectName = id =>
    find("projects", id)?.project_name || `Project #${id}`;

  const inputCls =
    "w-full border border-slate-200 bg-white px-3 py-2 " +
    "text-xs outline-none focus:border-orange-400 " +
    "focus:ring-2 focus:ring-orange-100";

  // =====================================
  // ICONS
  // =====================================

  const ICONS = {
    dashboard:
      '<rect x="3" y="3" width="7" height="7"/>' +
      '<rect x="14" y="3" width="7" height="7"/>' +
      '<rect x="3" y="14" width="7" height="7"/>' +
      '<rect x="14" y="14" width="7" height="7"/>',

    projects:
      '<rect x="3" y="6" width="18" height="15" rx="1"/>' +
      '<path d="M8 6V4h8v2M3 12h18"/>',

    tasks:
      '<rect x="3" y="3" width="18" height="18" rx="2"/>' +
      '<path d="m8 12 3 3 5-6"/>',

    milestones:
      '<path d="M5 21V3m0 1h14l-4 5 4 5H5"/>',

    approvals:
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="m8 12 3 3 5-6"/>',

    resources:
      '<path d="m12 2 9 5-9 5-9-5 9-5Z"/>' +
      '<path d="M3 7v10l9 5 9-5V7M12 12v10"/>',

    wallet:
      '<rect x="2" y="5" width="20" height="15" rx="2"/>' +
      '<path d="M2 10h20M16 14h3"/>',

    reports:
      '<path d="M4 20V10M10 20V4M16 20v-7M22 20V8"/>',

    requests:
      '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/>',

    materials:
      '<path d="m12 2 9 5-9 5-9-5 9-5Z"/>' +
      '<path d="M3 7v10l9 5 9-5V7M12 12v10"/>',

    equipment:
      '<path d="M4 17h16M5 17l2-8 5-4 5 4 2 8M9 13h6"/>',

    truck:
      '<path d="M3 6h11v11H3zM14 10h4l3 4v3h-7z"/>' +
      '<circle cx="7" cy="18" r="2"/>' +
      '<circle cx="18" cy="18" r="2"/>',

    allocations:
      '<path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/>',

    movements:
      '<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>',

    search:
      '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',

    bell:
      '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18"/>' +
      '<path d="M10 21h4"/>',

    menu:
      '<path d="M4 6h16M4 12h16M4 18h16"/>',

    logout:
      '<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5"/>' +
      '<path d="m15 8 5 4-5 4M8 12h12"/>'
  };

  function icon(name, cls = "h-4 w-4") {
    return `
      <svg class="${cls}" viewBox="0 0 24 24"
           fill="none" stroke="currentColor"
           stroke-width="1.8" stroke-linecap="round"
           stroke-linejoin="round" aria-hidden="true">
        ${ICONS[name] || ICONS.resources}
      </svg>
    `;
  }

  // =====================================
  // BUTTONS AND UI COMPONENTS
  // =====================================

  function button(title, action, id = "", primary = false) {
    let color =
      "border-slate-200 bg-white text-slate-700 hover:bg-slate-50";

    if (primary || action.startsWith("new-") || action === "receipt") {
      color = {
        manager: "border-orange-500 bg-orange-500 text-white hover:bg-orange-600",
        supervisor: "border-blue-600 bg-blue-600 text-white hover:bg-blue-700",
        resource: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
      }[role];
    }

    if (action.startsWith("edit-")) {
      color = "border-emerald-600 bg-emerald-600 text-white";
    }

    if (action.startsWith("delete-") || action.startsWith("reject-")) {
      color = "border-red-600 bg-red-600 text-white";
    }

    if (action.startsWith("assign-")) {
      color = "border-orange-500 bg-orange-500 text-white";
    }

    if (action.startsWith("approve-")) {
      color = "border-green-600 bg-green-600 text-white";
    }

    return `
      <button type="button"
        data-action="${esc(action)}"
        data-id="${esc(id)}"
        class="inline-flex shrink-0 items-center justify-center
               whitespace-nowrap border px-2.5 py-1.5
               text-[11px] font-semibold transition ${color}">
        ${esc(title)}
      </button>
    `;
  }

  function badge(value) {
    const v = String(value || "—");
    const positive = [
      "Completed", "Approved", "Paid", "Active",
      "Available", "Good", "Fulfilled", "Returned", "Healthy"
    ];
    const negative = [
      "Rejected", "Cancelled", "Critical",
      "Damaged", "Low Stock", "Urgent"
    ];

    const css = positive.includes(v)
      ? "bg-emerald-50 text-emerald-700"
      : negative.includes(v)
        ? "bg-red-50 text-red-700"
        : "bg-amber-50 text-amber-700";

    return `<span class="inline-block whitespace-nowrap px-2 py-1
                         text-[10px] font-semibold ${css}">${esc(v)}</span>`;
  }

  const recordName = (title, subtitle = "") => `
    <b class="block font-semibold text-slate-900">
      ${esc(title || "—")}
    </b>
    <small class="text-[10px] text-slate-400">${esc(subtitle)}</small>
  `;

  function progressBar(value) {
    const percent = Math.max(0, Math.min(100, num(value)));
    return `
      <div class="flex items-center gap-2">
        <div class="h-1.5 w-16 bg-slate-100">
          <div class="h-1.5 bg-orange-500" style="width:${percent}%"></div>
        </div>
        <span>${percent}%</span>
      </div>
    `;
  }

  const panel = (title, body, description = "", extra = "") => `
    <section class="min-w-0 border border-slate-200 bg-white shadow-sm">
      <div class="flex items-center justify-between gap-3
                  border-b border-slate-100 px-4 py-3">
        <div>
          <h3 class="text-[13px] font-bold">${esc(title)}</h3>
          ${description
            ? `<p class="text-[10px] text-slate-500">${esc(description)}</p>`
            : ""}
        </div>
        ${extra}
      </div>
      ${body}
    </section>
  `;

  function statusValues(row) {
    const result = Object.entries(row || {})
      .filter(([key, value]) =>
        /status|movement_type/.test(key) && value != null
      )
      .map(([, value]) => String(value));

    if (row?.current_stock != null && row?.minimum_stock != null) {
      result.push(
        num(row.current_stock) <= num(row.minimum_stock)
          ? "Low Stock" : "In Stock"
      );
    }

    return result;
  }

  function table(headers, records, formatter) {
    const search = state.search.trim().toLowerCase();
    const status = state.page === "dashboard" ? "" : state.status;

    const shown = records.filter(row =>
      (!search || JSON.stringify(row).toLowerCase().includes(search)) &&
      (!status || statusValues(row).includes(status))
    );

    return `
      <div class="max-h-[440px] w-full overflow-auto" tabindex="0">
        <table class="w-full min-w-[900px] text-left">
          <thead class="sticky top-0 bg-slate-50">
            <tr>
              ${headers.map(header => `
                <th class="border-b px-3 py-3 text-[10px]
                           font-bold uppercase text-slate-500">
                  ${esc(header)}
                </th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            ${shown.map(row => `
              <tr class="hover:bg-slate-50">
                ${formatter(row).map(cell => `
                  <td class="border-b border-slate-100 px-3 py-2.5
                             align-middle text-[11px] text-slate-600">
                    ${cell}
                  </td>
                `).join("")}
              </tr>
            `).join("") || `
              <tr>
                <td colspan="${headers.length}"
                    class="px-6 py-12 text-center text-xs text-slate-400">
                  No matching records.
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    `;
  }

  // =====================================
  // BACKEND API
  // =====================================

  async function api(path, method = "GET", body = null) {
    const headers = { Accept: "application/json" };

    if (method !== "GET") {
      if (!state.csrf) {
        throw new Error("Missing CSRF token. Please sign in again.");
      }
      headers["Content-Type"] = "application/json";
      headers["X-CSRF-Token"] = state.csrf;
    }

    const response = await fetch(API + path, {
      method,
      headers,
      credentials: "same-origin",
      body: method === "GET" ? undefined : JSON.stringify(body || {})
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401) {
      window.location.assign("/project-resource/login");
      throw new Error("Session expired.");
    }

    if (!response.ok || result.success === false) {
      throw new Error(
        result.message || `Request failed (${response.status})`
      );
    }

    return result.data;
  }

  const sources = {
    projects: ["projects"],
    sites: ["projects"],
    tasks: ["tasks", "projects"],
    milestones: ["milestones", "projects"],
    approvals: ["requests", "projects"],
    resources: ["materials", "equipment"],
    budgets: ["budgets", "expenses", "projects"],
    requests: ["requests", "projects"],
    progress: ["daily-progress", "tasks", "projects"],
    checks: ["equipment-checks"],
    materials: ["materials"],
    equipment: ["equipment"],
    fulfillment: ["requests"],
    allocations: ["allocations", "equipment", "projects"],
    movements: ["movements", "materials", "receipts"],
    reports: ["reports", "projects"]
  };

  function toast(message, type = "info") {
    const element = $("toast");
    if (!element) return;

    element.textContent = message;
    element.className =
      "fixed bottom-5 right-5 z-[90] max-w-sm " +
      "px-4 py-3 text-xs text-white shadow-xl " +
      (type === "error"
        ? "bg-red-700"
        : type === "success"
          ? "bg-emerald-700"
          : "bg-slate-800");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.add("hidden");
    }, 4500);
  }

  async function lookups(keys) {
    for (const key of keys) {
      if (!(key in state.data)) {
        state.data[key] = await api("/" + key);
      }
    }
  }

  async function load() {
    const sequence = ++state.sequence;

    $("content").innerHTML = `
      <div class="border bg-white p-10 text-center text-slate-500">
        Loading BUILDORA records...
      </div>
    `;

    const keys = state.page === "dashboard"
      ? role === "resource"
        ? ["dashboard", "materials", "equipment", "requests", "allocations"]
        : ["dashboard", "projects", "tasks", "requests"]
      : sources[state.page] || [];

    try {
      const results = await Promise.all(
        keys.map(async key => [key, await api("/" + key)])
      );

      if (sequence !== state.sequence) return;

      for (const [key, value] of results) {
        state.data[key] = value;
      }

      render();
    } catch (error) {
      if (sequence !== state.sequence) return;

      $("content").innerHTML = panel(
        "Unable to load",
        `<div class="p-4 text-red-700">
          ${esc(error.message)}
          <div class="mt-3">${button("Try again", "reload")}</div>
        </div>`
      );
    }
  }

  // =====================================
  // PROJECTS TABLE
  // =====================================

  function projects() {
    return table(
      ["Project", "Client / Location", "Status", "Timeline", "Actions"],
      list("projects"),
      row => [
        recordName(row.project_name, row.project_code),
        recordName(row.client_name, row.location),
        badge(row.project_status),
        `${esc(date(row.start_date))}
         <small class="block">To ${esc(date(row.expected_end_date))}</small>`,
        role === "manager"
          ? button("Edit", "edit-project", row.id) +
            button("Assign Supervisor", "assign-supervisor", row.id) +
            (row.project_status === "Planning"
              ? button("Delete", "delete-project", row.id)
              : "")
          : button("Details", "project-detail", row.id)
      ]
    );
  }

  function tasks() {
    return table(
      ["Task", "Project", "Priority", "Progress", "Status", "Actions"],
      list("tasks"),
      row => [
        recordName(row.task_name, date(row.due_date)),
        esc(projectName(row.project_id)),
        badge(row.priority),
        progressBar(row.progress_percentage),
        badge(row.task_status),
        role === "manager"
          ? button("Edit", "edit-task", row.id) +
            button("Assign Worker", "assign-worker", row.id) +
            button("Progress", "progress-task", row.id) +
            (row.task_status === "Pending" &&
             num(row.progress_percentage) === 0
              ? button("Delete", "delete-task", row.id) : "")
          : button("Update Progress", "progress-task", row.id) +
            button("Assign Worker", "assign-worker", row.id)
      ]
    );
  }

  function milestones() {
    return table(
      ["Milestone", "Project", "Target Date", "Progress", "Status", "Actions"],
      list("milestones"),
      row => [
        recordName(row.milestone_name),
        esc(projectName(row.project_id)),
        esc(date(row.target_date)),
        progressBar(row.progress_percentage),
        badge(row.milestone_status),
        button("Edit", "edit-milestone", row.id) +
        (row.milestone_status === "Pending" &&
         num(row.progress_percentage) === 0
          ? button("Delete", "delete-milestone", row.id) : "")
      ]
    );
  }

  function requests(canApprove = false) {
    return table(
      ["Request", "Project", "Priority", "Status", "Items", "Actions"],
      list("requests"),
      row => [
        recordName(row.request_code, row.purpose),
        esc(row.project_name || projectName(row.project_id)),
        badge(row.priority),
        badge(row.request_status),
        (row.items || []).map(item =>
          `${esc(item.material_name ||
                 item.equipment_name ||
                 item.resource_type)}
           (${esc(item.requested_quantity)})`
        ).join("<hr>") || "—",
        canApprove && row.request_status === "Pending"
          ? button("Approve", "approve-request", row.id) +
            button("Reject", "reject-request", row.id)
          : "—"
      ]
    );
  }

  // =====================================
  // RESOURCE TABLES
  // =====================================

  function materials(lowOnly = false) {
    const records = list("materials").filter(row =>
      !lowOnly || num(row.current_stock) <= num(row.minimum_stock)
    );

    return table(
      ["Material", "Category", "Stock / Minimum", "Unit Cost", "Actions"],
      records,
      row => [
        recordName(row.material_name, row.material_code),
        esc(row.category),
        badge(
          num(row.current_stock) <= num(row.minimum_stock)
            ? "Low Stock" : "Healthy"
        ) +
        `<small class="block">
          ${esc(row.current_stock)} ${esc(row.unit_of_measure)}
          / min ${esc(row.minimum_stock)}
        </small>`,
        peso(row.unit_cost),
        role === "resource"
          ? button("Edit", "edit-material", row.id) +
            button("Stock Movement", "stock", row.id) +
            (num(row.current_stock) === 0
              ? button("Delete", "delete-material", row.id) : "")
          : "—"
      ]
    );
  }

  function equipment() {
    return table(
      ["Equipment", "Type", "Condition", "Availability", "Actions"],
      list("equipment"),
      row => [
        recordName(row.equipment_name, row.equipment_code),
        esc(row.equipment_type),
        badge(row.condition_status),
        badge(row.equipment_status),
        role === "resource"
          ? button("Edit", "edit-equipment", row.id) +
            (row.equipment_status === "Available"
              ? button("Delete", "delete-equipment", row.id) : "")
          : "—"
      ]
    );
  }

  function budgets() {
    return table(
      ["Budget", "Project", "Category", "Allocated", "Status", "Actions"],
      list("budgets"),
      row => [
        recordName(row.budget_name),
        esc(projectName(row.project_id)),
        esc(row.budget_category),
        peso(row.allocated_amount),
        badge(row.budget_status),
        row.budget_status === "Draft"
          ? button("Approve", "approve-budget", row.id)
          : "—"
      ]
    );
  }

  function expenses() {
    return table(
      ["Expense", "Project", "Category", "Amount", "Date"],
      list("expenses"),
      row => [
        recordName(row.expense_description, row.expense_code),
        esc(projectName(row.project_id)),
        esc(row.expense_category),
        peso(row.expense_amount),
        esc(date(row.expense_date))
      ]
    );
  }

  function updates() {
    return table(
      ["Task", "Progress", "Description", "Date"],
      list("daily-progress"),
      row => [
        recordName(row.task_name),
        progressBar(row.progress_percentage),
        esc(row.update_description),
        esc(date(row.update_date || row.created_at))
      ]
    );
  }

  function allocations() {
    return table(
      ["Equipment", "Project", "Allocated", "Return Due", "Status", "Actions"],
      list("allocations"),
      row => [
        recordName(row.equipment_name || `Equipment #${row.equipment_id}`),
        esc(row.project_name || projectName(row.project_id)),
        esc(date(row.allocation_date)),
        esc(date(row.expected_return_date)),
        badge(row.allocation_status),
        ["Allocated", "In Use"].includes(row.allocation_status)
          ? button("Return", "return-equipment", row.id)
          : "—"
      ]
    );
  }

  function movements() {
    return table(
      ["Material", "Type", "Quantity", "Reference", "Date"],
      list("movements"),
      row => [
        recordName(
          find("materials", row.material_id)?.material_name ||
          `Material #${row.material_id}`
        ),
        badge(row.movement_type),
        esc(row.quantity),
        esc(row.reference_number),
        esc(date(row.movement_date || row.created_at))
      ]
    );
  }

  function receipts() {
    return table(
      ["Receipt", "Supplier", "Status", "Date"],
      list("receipts"),
      row => [
        recordName(row.receipt_code),
        esc(row.supplier_id),
        badge(row.receipt_status),
        esc(date(row.receipt_date))
      ]
    );
  }

  function fulfillment() {
    const records = list("requests")
      .filter(row =>
        ["Approved", "Partially Fulfilled"].includes(row.request_status)
      )
      .flatMap(request =>
        (request.items || []).map(item => ({
          ...item,
          request_code: request.request_code,
          project_name: request.project_name
        }))
      );

    return table(
      ["Request", "Resource", "Requested", "Remaining", "Actions"],
      records,
      row => [
        recordName(row.request_code, row.project_name),
        esc(row.material_name || row.equipment_name || row.resource_type),
        esc(row.requested_quantity),
        esc(Math.max(
          0,
          num(row.approved_quantity) - num(row.fulfilled_quantity)
        )),
        num(row.approved_quantity) > num(row.fulfilled_quantity)
          ? button("Fulfill", "fulfill-item", row.id)
          : badge("Fulfilled")
      ]
    );
  }

  // =====================================
  // DASHBOARD
  // =====================================

  function count(records, statuses = null) {
    if (!Array.isArray(records)) return 0;

    return records
      .filter(row => !statuses || statuses.includes(row.status))
      .reduce((total, row) => total + num(row.total), 0);
  }

  function metricCards() {
    const report = state.data.reports || state.data.dashboard || {};
    let items;

    if (role === "manager") {
      items = [
        ["Active Projects",
         count(report.projects, ["Ongoing", "Planning"]),
         "Planning and ongoing", "projects"],
        ["Open Tasks",
         count(report.tasks) - count(report.tasks, ["Completed", "Cancelled"]),
         "Tasks requiring attention", "tasks"],
        ["Pending Approvals",
         count(report.requests, ["Pending"]),
         "Waiting for review", "approvals"],
        ["Approved Budget",
         peso(report.finances?.approved_budget),
         "Approved allocation", "wallet"]
      ];
    } else if (role === "supervisor") {
      items = [
        ["Assigned Projects", count(report.projects),
         "Supervised projects", "projects"],
        ["Open Tasks",
         count(report.tasks) - count(report.tasks, ["Completed", "Cancelled"]),
         "Site tasks", "tasks"],
        ["Pending Requests", count(report.requests, ["Pending"]),
         "Awaiting approval", "requests"],
        ["Completed Tasks", count(report.tasks, ["Completed"]),
         "Finished work", "tasks"]
      ];
    } else {
      items = [
        ["Materials", report.inventory?.materials || 0,
         "Registered material types", "materials"],
        ["Low Stock", report.inventory?.low_stock || 0,
         "Need replenishment", "bell"],
        ["To Fulfill",
         count(report.requests, ["Approved", "Partially Fulfilled"]),
         "Approved requests", "truck"],
        ["Projects", count(report.projects),
         "Portfolio", "projects"]
      ];
    }

    const colors = [
      "bg-orange-50 text-orange-600",
      "bg-blue-50 text-blue-600",
      "bg-amber-50 text-amber-600",
      "bg-emerald-50 text-emerald-600"
    ];

    return `
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        ${items.map(([title, value, description, iconName], index) => `
          <div class="border border-slate-200 bg-white p-4 shadow-sm">
            <div class="flex justify-between text-[11px]
                        font-semibold text-slate-500">
              <span>${esc(title)}</span>
              <span class="p-2 ${colors[index]}">
                ${icon(iconName)}
              </span>
            </div>
            <b class="mt-2 block text-xl">${esc(value)}</b>
            <p class="text-[10px] text-slate-400">${esc(description)}</p>
          </div>
        `).join("")}
      </div>
    `;
  }

  function hero() {
    const firstName = (state.user?.name || "User").split(" ")[0];
    const action = role === "manager"
      ? ["Create Project", "new-project"]
      : role === "supervisor"
        ? ["New Request", "new-request"]
        : ["Stock Movement", "stock"];

    return `
      <section class="flex flex-wrap items-center justify-between
                      gap-4 bg-[#15263E] p-5 text-white">
        <div>
          <p class="text-[10px] font-bold uppercase
                    tracking-wider text-orange-300">
            ${esc(config.name)} Workspace
          </p>
          <h2 class="mt-2 text-xl font-bold">
            Welcome back, ${esc(firstName)}
          </h2>
          <p class="mt-2 text-xs text-slate-300">
            Monitor and manage your construction records.
          </p>
        </div>
        ${button(action[0], action[1], "", true)}
      </section>
    `;
  }

  function dashboard() {
    if (role === "manager") {
      const recent = [...list("projects")].sort(
        (a, b) =>
          (Date.parse(b.created_at || b.start_date) || 0) -
          (Date.parse(a.created_at || a.start_date) || 0)
      );

      const pending = list("requests").filter(
        row => row.request_status === "Pending"
      );

      const recentRows = `
        <div class="max-h-[390px] divide-y overflow-y-auto">
          ${recent.map(row => `
            <div class="flex justify-between gap-3 p-3">
              <div>
                ${recordName(row.project_name, row.project_code)}
                <p class="text-[10px] text-slate-500">
                  ${esc(row.location)}
                  · ${esc(date(row.start_date))}
                  to ${esc(date(row.expected_end_date))}
                </p>
              </div>
              ${badge(row.project_status)}
            </div>
          `).join("") || `
            <p class="p-4 text-xs">No recent projects.</p>
          `}
        </div>
      `;

      const approvalRows = `
        <div class="max-h-[390px] divide-y overflow-y-auto">
          ${pending.map(row => `
            <div class="flex justify-between gap-3 p-3">
              <div>
                ${recordName(
                  row.request_code,
                  row.project_name || projectName(row.project_id)
                )}
                <p class="text-[10px]">${esc(row.purpose)}</p>
                ${badge(row.request_status)}
              </div>
              ${button("Review", "view-approvals", row.id)}
            </div>
          `).join("") || `
            <p class="p-4 text-xs">No pending approvals.</p>
          `}
        </div>
      `;

      return `
        ${hero()}
        ${metricCards()}
        <div class="grid items-start gap-4 xl:grid-cols-2">
          ${panel(
            "Recent Projects",
            recentRows,
            "Latest projects",
            '<button type="button" data-page="projects" ' +
            'class="text-xs text-orange-600">View all</button>'
          )}
          ${panel(
            "Pending Approvals",
            approvalRows,
            "Requests awaiting review",
            '<button type="button" data-page="approvals" ' +
            'class="text-xs text-orange-600">View all</button>'
          )}
        </div>
      `;
    }

    if (role === "supervisor") {
      return `
        ${hero()}
        ${metricCards()}
        ${panel("Current Site Tasks", tasks(),
          "Monitor ongoing work and update progress")}
        ${panel("Recent Resource Requests", requests(),
          "Requests for assigned sites")}
      `;
    }

    const lowStock = list("materials").filter(
      row =>
        row.material_status !== "Inactive" &&
        num(row.current_stock) <= num(row.minimum_stock)
    );

    const available = list("equipment").filter(
      row => row.equipment_status === "Available"
    );

    return `
      ${hero()}
      ${metricCards()}
      ${panel(
        "Inventory Attention",
        table(
          ["Material", "Stock", "Minimum", "Status"],
          lowStock,
          row => [
            recordName(row.material_name, row.material_code),
            esc(row.current_stock),
            esc(row.minimum_stock),
            badge("Low Stock")
          ]
        )
      )}
      ${panel(
        "Available Equipment",
        table(
          ["Equipment", "Type", "Condition", "Status"],
          available,
          row => [
            recordName(row.equipment_name, row.equipment_code),
            esc(row.equipment_type),
            badge(row.condition_status),
            badge(row.equipment_status)
          ]
        )
      )}
    `;
  }

  function content() {
    switch (state.page) {
      case "dashboard":
        return dashboard();

      case "projects":
      case "sites":
        return panel("Project Portfolio", projects(),
          "Construction project records");

      case "tasks":
        return panel("Task Management", tasks());

      case "milestones":
        return panel("Milestones", milestones());

      case "approvals":
        return panel("Request Approvals", requests(true));

      case "resources":
        return panel("Materials", materials()) +
          panel("Equipment", equipment());

      case "budgets":
        return panel("Project Budgets", budgets()) +
          panel("Expenses", expenses());

      case "requests":
        return panel("Resource Requests", requests());

      case "progress":
        return panel("Update Task Progress", tasks()) +
          panel("Progress History", updates());

      case "checks":
        return panel(
          "Equipment Status",
          table(
            ["Equipment", "Condition", "Status", "Next Maintenance"],
            state.data["equipment-checks"]?.equipment || [],
            row => [
              recordName(row.equipment_name),
              badge(row.condition_status),
              badge(row.equipment_status),
              esc(date(row.next_maintenance_date))
            ]
          )
        );

      case "materials":
        return panel("Low Stock Alerts", materials(true)) +
          panel("Materials Inventory", materials());

      case "equipment":
        return panel("Equipment Registry", equipment());

      case "fulfillment":
        return panel("Fulfillment", fulfillment());

      case "allocations":
        return panel("Equipment Allocations", allocations());

      case "movements":
        return panel("Stock Movement History", movements()) +
          panel("Supplier Receipts", receipts());

      case "reports":
        return metricCards() +
          `<div class="grid gap-4 xl:grid-cols-3">
            ${["projects", "tasks", "requests"].map(key =>
              panel(
                key[0].toUpperCase() + key.slice(1),
                (state.data.reports?.[key] || [])
                  .map(row => `
                    <div class="flex justify-between border-b p-3">
                      ${badge(row.status)}
                      <span>${esc(row.total)}</span>
                    </div>
                  `).join("") || '<p class="p-3 text-xs">No data</p>'
              )
            ).join("")}
          </div>`;

      default:
        return '<p>Page unavailable.</p>';
    }
  }

  // =====================================
  // PAGE ACTIONS AND FILTERS
  // =====================================

  const actions = {
    manager: {
      projects: [["New Project", "new-project"]],
      tasks: [["Create Task", "new-task"]],
      milestones: [["Add Milestone", "new-milestone"]],
      budgets: [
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
        ["Stock In / Out", "stock"],
        ["Record Receipt", "receipt"]
      ]
    }
  };

  function filterRecords() {
    switch (state.page) {
      case "projects":
      case "sites": return list("projects");
      case "tasks":
      case "progress": return list("tasks");
      case "milestones": return list("milestones");
      case "approvals":
      case "requests":
      case "fulfillment": return list("requests");
      case "resources": return [
        ...list("materials"), ...list("equipment")
      ];
      case "budgets": return [
        ...list("budgets"), ...list("expenses")
      ];
      case "materials": return list("materials");
      case "equipment": return list("equipment");
      case "allocations": return list("allocations");
      case "movements": return [
        ...list("movements"), ...list("receipts")
      ];
      default: return [];
    }
  }

  function renderFilter() {
    const values = [
      ...new Set(filterRecords().flatMap(statusValues))
    ].sort();

    $("statusArea").classList.toggle("hidden", !values.length);

    if (state.status && !values.includes(state.status)) {
      state.status = "";
    }

    $("statusLabel").textContent = state.status || "Filter Status";
    $("statusMenu").classList.add("hidden");

    $("statusMenu").innerHTML = [
      ["", "All Statuses"],
      ...values.map(value => [value, value])
    ].map(([value, title]) => `
      <button type="button" data-status="${esc(value)}"
              class="block w-full px-3 py-2 text-left
                     text-[11px] hover:bg-orange-50">
        ${esc(title)}
      </button>
    `).join("");
  }

  // =====================================
  // NOTIFICATIONS
  // =====================================

  function notificationItems() {
    const items = [];

    if (role === "manager") {
      list("requests")
        .filter(row => row.request_status === "Pending")
        .slice(0, 5)
        .forEach(row => items.push({
          page: "approvals",
          title: `Approval needed: ${row.request_code || row.id}`,
          detail: row.project_name || projectName(row.project_id)
        }));

      list("tasks")
        .filter(row => ["Pending", "On Hold"].includes(row.task_status))
        .slice(0, 3)
        .forEach(row => items.push({
          page: "tasks",
          title: row.task_name,
          detail: row.task_status
        }));
    }

    if (role === "supervisor") {
      list("tasks")
        .filter(row =>
          !["Completed", "Cancelled"].includes(row.task_status)
        )
        .slice(0, 5)
        .forEach(row => items.push({
          page: "tasks",
          title: row.task_name,
          detail: row.task_status
        }));

      list("requests")
        .filter(row =>
          ["Approved", "Rejected", "Partially Fulfilled"]
            .includes(row.request_status)
        )
        .slice(0, 3)
        .forEach(row => items.push({
          page: "requests",
          title: row.request_code,
          detail: row.request_status
        }));
    }

    if (role === "resource") {
      list("materials")
        .filter(row =>
          num(row.current_stock) <= num(row.minimum_stock)
        )
        .slice(0, 4)
        .forEach(row => items.push({
          page: "materials",
          title: `Low stock: ${row.material_name}`,
          detail: "Needs replenishment"
        }));

      list("requests")
        .filter(row =>
          ["Approved", "Partially Fulfilled"].includes(row.request_status)
        )
        .slice(0, 4)
        .forEach(row => items.push({
          page: "fulfillment",
          title: row.request_code,
          detail: "Ready to fulfill"
        }));
    }

    return items.slice(0, 8);
  }

  function renderNotifications() {
    const items = notificationItems();

    $("notificationCount").textContent = String(items.length);
    $("notificationCount").classList.toggle("hidden", !items.length);

    $("notificationList").innerHTML = items.map(item => `
      <button type="button"
              data-notification-page="${esc(item.page)}"
              class="block w-full border-b px-4 py-3
                     text-left hover:bg-slate-50">
        <b class="block text-xs">${esc(item.title)}</b>
        <span class="text-[10px] text-slate-500">
          ${esc(item.detail)}
        </span>
      </button>
    `).join("") || `
      <p class="p-8 text-center text-xs text-slate-500">
        No current alerts for your role.
      </p>
    `;
  }

  function render() {
    const page = config.pages.find(
      item => item[0] === state.page
    ) || config.pages[0];

    $("pageTitle").textContent = page[1];
    $("userName").textContent = state.user?.name || config.name;

    document.querySelectorAll("#sidebar [data-page]")
      .forEach(element => {
        element.className =
          "mb-1 flex w-full items-center gap-3 " +
          "px-3 py-2.5 text-left text-xs transition " +
          (element.dataset.page === state.page
            ? "bg-orange-500/15 text-white"
            : "text-slate-400 hover:bg-white/10 hover:text-white");
      });

    $("pageActions").innerHTML =
      (actions[role][state.page] || [])
        .map(([title, action]) =>
          button(title, action, "", true)
        ).join(" ");

    $("toolbar").classList.toggle(
      "hidden",
      ["dashboard", "reports"].includes(state.page)
    );

    renderFilter();
    renderNotifications();
    $("content").innerHTML = content();
  }

  // =====================================
  // FORM HELPERS
  // =====================================

  const choices = values =>
    values.map(value => [value, value]);

  const dbOptions = (key, column) =>
    list(key).map(row => [row.id, row[column]]);

  const projectsOptions = () =>
    dbOptions("projects", "project_name");

  function field(
    key,
    title,
    type = "text",
    value = "",
    required = true
  ) {
    const formatted = type === "date" && value
      ? date(value)
      : value;

    return `
      <label class="block">
        <span class="mb-1.5 block text-[11px] font-semibold">
          ${esc(title)}
        </span>
        <input
          name="${esc(key)}"
          type="${esc(type)}"
          value="${esc(formatted)}"
          ${required ? "required" : ""}
          ${type === "number" ? 'min="0" step="0.01"' : ""}
          class="${inputCls}"
        >
      </label>
    `;
  }

  function selectField(
    key,
    title,
    items,
    value = "",
    required = true
  ) {
    return `
      <label class="block">
        <span class="mb-1.5 block text-[11px] font-semibold">
          ${esc(title)}
        </span>
        <select
          name="${esc(key)}"
          ${required ? "required" : ""}
          class="${inputCls}"
        >
          ${required ? "" : '<option value="">None</option>'}
          ${items.map(([id, label]) => `
            <option
              value="${esc(id)}"
              ${String(value) === String(id) ? "selected" : ""}
            >
              ${esc(label)}
            </option>
          `).join("")}
        </select>
      </label>
    `;
  }

  const area = (key, title, value = "") => `
    <label class="sm:col-span-2">
      <span class="mb-1.5 block text-[11px] font-semibold">
        ${esc(title)}
      </span>
      <textarea
        name="${esc(key)}"
        rows="3"
        class="${inputCls}"
      >${esc(value)}</textarea>
    </label>
  `;

  // =====================================
  // AUTOMATIC READ-ONLY PROJECT CODE
  // =====================================

  function autoCode(key) {
    const isProject = key === "project_code";

    return `
      <label class="block">
        <span class="mb-1.5 block text-[11px] font-semibold">
          ${isProject ? "Project Code" : "Code (assigned on save)"}
        </span>

        <input
          type="text"
          name="${esc(key)}"
          value="${isProject ? "Loading..." : "Generated automatically"}"
          readonly
          aria-readonly="true"
          autocomplete="off"
          class="${inputCls} bg-slate-100 font-mono
                 font-semibold text-slate-700 cursor-not-allowed"
        >
      </label>
    `;
  }

  // Requires:
  // GET /project-resource/api/projects/next-code
  //
  // Expected:
  // {
  //   success: true,
  //   data: {
  //     project_code: "BLD-000021"
  //   }
  // }

  async function loadProjectCode(modalRef) {
    const input = document.querySelector(
      '#modalForm [name="project_code"]'
    );

    const submit = document.querySelector(
      '#modalForm [type="submit"]'
    );

    if (!input || !submit) return;

    submit.disabled = true;
    input.value = "Loading...";

    try {
      const result = await api("/projects/next-code");

      // Ignore the response if the modal has changed.
      if (state.modal !== modalRef) return;

      const projectCode = result?.project_code;

      if (
        typeof projectCode !== "string" ||
        !/^BLD-[A-Z0-9-]+$/i.test(projectCode.trim())
      ) {
        throw new Error("Invalid project code from server.");
      }

      modalRef.projectCode = projectCode.trim();
      modalRef.projectCodeReservation =
        result.reservation_token || null;

      input.value = modalRef.projectCode;
      submit.disabled = false;

    } catch (error) {
      if (state.modal !== modalRef) return;

      modalRef.projectCode = null;
      modalRef.projectCodeReservation = null;

      input.value = "Unavailable";
      submit.disabled = true;

      toast(
        `Project code unavailable: ${error.message}`,
        "error"
      );
    }
  }

  const conditions = choices([
    "Excellent", "Good", "Fair", "Poor"
  ]);

  const categories = choices([
    "Materials", "Labor", "Equipment",
    "Transportation", "Other"
  ]);

  const priorities = choices([
    "Low", "Medium", "High", "Critical"
  ]);

  const requirements = {
    "assign-supervisor": ["supervisor-users"],
    "new-task": ["projects", "milestones"],
    "assign-worker": ["workers"],
    "new-milestone": ["projects"],
    "new-budget": ["projects"],
    "new-expense": ["projects"],
    "new-request": ["projects", "materials", "equipment"],
    stock: ["materials", "projects"],
    "allocate-equipment": ["equipment", "projects"],
    receipt: ["suppliers", "materials", "projects"]
  };

  // =====================================
  // COMPLETE MODAL FIELDS
  // =====================================

  function fields(action, row = {}) {
    const f = field;
    const s = selectField;
    const projects = projectsOptions;

    switch (action) {

      // PROJECT MANAGER

      case "new-project":
        return (
          autoCode("project_code") +
          f("project_name", "Project Name") +
          f("location", "Location") +
          f("client_name", "Client") +
          f("start_date", "Start Date", "date") +
          f("expected_end_date", "End Date", "date") +
          area("description", "Description")
        );

      case "edit-project":
        return (
          f("project_name", "Project Name", "text", row.project_name) +
          f("location", "Location", "text", row.location) +
          f("client_name", "Client", "text", row.client_name) +
          f("start_date", "Start Date", "date", row.start_date) +
          f("expected_end_date", "End Date", "date", row.expected_end_date) +
          s(
            "project_status",
            "Status",
            choices([
              "Planning", "Ongoing", "On Hold",
              "Completed", "Cancelled"
            ]),
            row.project_status
          ) +
          area("description", "Description", row.description)
        );

      case "assign-supervisor":
        return s(
          "supervisor_id",
          "Site Supervisor",
          dbOptions("supervisor-users", "name")
        );

      // TASKS

      case "new-task":
        return (
          s("project_id", "Project", projects()) +
          s(
            "milestone_id",
            "Milestone",
            dbOptions("milestones", "milestone_name"),
            "",
            false
          ) +
          f("task_name", "Task Name") +
          f("start_date", "Start Date", "date") +
          f("due_date", "Due Date", "date") +
          s("priority", "Priority", priorities, "Medium") +
          area("task_description", "Description")
        );

      case "edit-task":
        return (
          f("task_name", "Task Name", "text", row.task_name) +
          f("start_date", "Start Date", "date", row.start_date) +
          f("due_date", "Due Date", "date", row.due_date) +
          s("priority", "Priority", priorities, row.priority) +
          area(
            "task_description",
            "Description",
            row.task_description
          )
        );

      case "assign-worker":
        return s(
          "worker_id",
          "Worker",
          list("workers").map(worker => [
            worker.id,
            `${worker.first_name} ${worker.last_name}`
          ])
        );

      case "progress-task":
        return (
          f(
            "progress_percentage",
            "Progress (%)",
            "number",
            row.progress_percentage
          ) +
          area("update_description", "Work Completed") +
          area("remarks", "Remarks")
        );

      // MILESTONES

      case "new-milestone":
        return (
          s("project_id", "Project", projects()) +
          f("milestone_name", "Milestone Name") +
          f("target_date", "Target Date", "date") +
          area("description", "Description")
        );

      case "edit-milestone":
        return (
          f(
            "milestone_name",
            "Milestone Name",
            "text",
            row.milestone_name
          ) +
          f(
            "target_date",
            "Target Date",
            "date",
            row.target_date
          ) +
          s(
            "milestone_status",
            "Status",
            choices([
              "Pending", "In Progress",
              "Completed", "Delayed", "Cancelled"
            ]),
            row.milestone_status
          ) +
          f(
            "progress_percentage",
            "Progress (%)",
            "number",
            row.progress_percentage
          ) +
          area("description", "Description", row.description)
        );

      // FINANCIALS

      case "new-budget":
        return (
          s("project_id", "Project", projects()) +
          f("budget_name", "Budget Name") +
          s("budget_category", "Category", categories, "Materials") +
          f("allocated_amount", "Allocated Amount", "number") +
          f("start_date", "Start Date", "date") +
          f("end_date", "End Date", "date", "", false)
        );

      case "new-expense":
        return (
          autoCode("expense_code") +
          s("project_id", "Project", projects()) +
          s("expense_category", "Category", categories, "Materials") +
          f("expense_description", "Description") +
          f("expense_amount", "Amount", "number") +
          f("expense_date", "Expense Date", "date") +
          s(
            "payment_status",
            "Payment Status",
            choices(["Unpaid", "Partially Paid", "Paid"]),
            "Unpaid"
          )
        );

      // RESOURCE REQUESTS

      case "new-request":
        return (
          autoCode("request_code") +
          s("project_id", "Project", projects()) +
          f("needed_date", "Date Needed", "date", "", false) +
          s(
            "priority",
            "Priority",
            choices(["Low", "Medium", "High", "Urgent"]),
            "Medium"
          ) +
          f("purpose", "Purpose") +
          s(
            "resource_type",
            "Type",
            choices(["Material", "Equipment"]),
            "Material"
          ) +
          `<div data-kind="Material">
            ${s(
              "material_id",
              "Material",
              dbOptions("materials", "material_name"),
              "",
              false
            )}
          </div>` +
          `<div data-kind="Equipment">
            ${s(
              "equipment_id",
              "Equipment",
              dbOptions("equipment", "equipment_name"),
              "",
              false
            )}
          </div>` +
          f("requested_quantity", "Quantity", "number", 1)
        );

      // MATERIALS

      case "new-material":
        return (
          autoCode("material_code") +
          f("material_name", "Material Name") +
          f("category", "Category") +
          f("unit_of_measure", "Unit") +
          f("minimum_stock", "Minimum Stock", "number", 0) +
          f("unit_cost", "Unit Cost", "number", 0) +
          area("description", "Description")
        );

      case "edit-material":
        return (
          f(
            "material_name",
            "Material Name",
            "text",
            row.material_name
          ) +
          f("category", "Category", "text", row.category) +
          f(
            "unit_of_measure",
            "Unit",
            "text",
            row.unit_of_measure
          ) +
          f(
            "minimum_stock",
            "Minimum Stock",
            "number",
            row.minimum_stock
          ) +
          f("unit_cost", "Unit Cost", "number", row.unit_cost) +
          s(
            "material_status",
            "Status",
            choices(["Active", "Inactive"]),
            row.material_status
          )
        );

      // EQUIPMENT

      case "new-equipment":
        return (
          autoCode("equipment_code") +
          f("equipment_name", "Equipment Name") +
          f("equipment_type", "Type") +
          s("condition_status", "Condition", conditions, "Good") +
          f("brand", "Brand", "text", "", false) +
          f("model", "Model", "text", "", false) +
          f("serial_number", "Serial Number", "text", "", false)
        );

      case "edit-equipment":
        return (
          f(
            "equipment_name",
            "Equipment Name",
            "text",
            row.equipment_name
          ) +
          f(
            "equipment_type",
            "Type",
            "text",
            row.equipment_type
          ) +
          s(
            "condition_status",
            "Condition",
            conditions,
            row.condition_status
          ) +
          f(
            "next_maintenance_date",
            "Next Maintenance",
            "date",
            row.next_maintenance_date,
            false
          ) +
          area("description", "Description", row.description)
        );

      // STOCK MANAGEMENT

      case "stock":
        return (
          (row.id
            ? `<p class="sm:col-span-2 text-xs">
                Material: ${esc(row.material_name)}
              </p>`
            : s(
                "material_id",
                "Material",
                dbOptions("materials", "material_name")
              )
          ) +
          s(
            "movement_type",
            "Movement Type",
            choices(["Stock In", "Stock Out", "Return"]),
            "Stock In"
          ) +
          f("quantity", "Quantity", "number") +
          f("reference_number", "Reference", "text", "", false) +
          s("project_id", "Project", projects(), "", false) +
          area("remarks", "Remarks")
        );

      case "allocate-equipment":
        return (
          s(
            "equipment_id",
            "Available Equipment",
            list("equipment")
              .filter(item => item.equipment_status === "Available")
              .map(item => [item.id, item.equipment_name])
          ) +
          s("project_id", "Project", projects()) +
          f(
            "expected_return_date",
            "Expected Return",
            "date",
            "",
            false
          ) +
          area("remarks", "Remarks")
        );

      case "fulfill-item":
        return row.resource_type === "Material"
          ? f(
              "quantity",
              "Quantity to Fulfill",
              "number",
              Math.max(
                0,
                num(row.approved_quantity) -
                num(row.fulfilled_quantity)
              )
            )
          : f(
              "expected_return_date",
              "Expected Return",
              "date",
              "",
              false
            );

      case "return-equipment":
        return s(
          "condition_on_return",
          "Condition on Return",
          conditions,
          "Good"
        );

      // RECEIPTS

      case "receipt":
        return (
          autoCode("receipt_code") +
          s(
            "supplier_id",
            "Supplier",
            dbOptions("suppliers", "supplier_name")
          ) +
          s(
            "material_id",
            "Material",
            dbOptions("materials", "material_name")
          ) +
          f("received_quantity", "Quantity Received", "number") +
          f("unit_cost", "Unit Cost", "number") +
          s(
            "item_condition",
            "Condition",
            choices(["Good", "Damaged", "Rejected"]),
            "Good"
          ) +
          s("project_id", "Project", projects(), "", false) +
          f(
            "delivery_reference",
            "Delivery Reference",
            "text",
            "",
            false
          )
        );

      default:
        return "";
    }
  }

  // =====================================
  // MODAL FORM HANDLING
  // =====================================

  function syncModal() {
    const type = document.querySelector(
      '#modalForm [name="resource_type"]'
    )?.value;

    document.querySelectorAll("#modalForm [data-kind]")
      .forEach(element => {
        const active = element.dataset.kind === type;
        element.classList.toggle("hidden", !active);

        const select = element.querySelector("select");
        if (select) select.required = active;
      });

    const project = document.querySelector(
      '#modalForm [name="project_id"]'
    );

    const milestone = document.querySelector(
      '#modalForm [name="milestone_id"]'
    );

    if (project && milestone) {
      const previous = milestone.value;

      const available = list("milestones").filter(row =>
        String(row.project_id) === project.value
      );

      milestone.innerHTML =
        '<option value="">None</option>' +
        available.map(row => `
          <option value="${esc(row.id)}">
            ${esc(row.milestone_name)}
          </option>
        `).join("");

      if (available.some(row =>
        String(row.id) === previous
      )) {
        milestone.value = previous;
      }
    }
  }

  async function openForm(action, row = {}) {
    try {
      await lookups(requirements[action] || []);

      const modalRef = {
        action,
        row,
        projectCode: null,
        projectCodeReservation: null
      };

      state.modal = modalRef;

      $("modalTitle").textContent = action
        .replace(/-/g, " ")
        .replace(/\b\w/g, char => char.toUpperCase());

      $("modalFields").innerHTML = fields(action, row);

      $("modal").classList.remove("hidden");
      $("modal").classList.add("flex");

      $("modalForm")
        .querySelector('[type="submit"]').disabled = false;

      syncModal();

      if (action === "new-project") {
        await loadProjectCode(modalRef);
      }

    } catch (error) {
      toast(error.message, "error");
    }
  }

  function closeForm() {
    if (!$("modal")) return;

    $("modal").classList.add("hidden");
    $("modal").classList.remove("flex");

    state.modal = null;
  }

  // =====================================
  // FORM VALIDATION
  // =====================================

  function validate(values) {
    for (const [start, end] of [
      ["start_date", "expected_end_date"],
      ["start_date", "due_date"],
      ["start_date", "end_date"]
    ]) {
      if (
        values[start] &&
        values[end] &&
        values[start] > values[end]
      ) {
        throw new Error(
          "End date cannot be earlier than start date."
        );
      }
    }

    for (const key of [
      "project_name",
      "task_name",
      "milestone_name",
      "material_name",
      "equipment_name"
    ]) {
      if (
        key in values &&
        String(values[key]).trim().length < 3
      ) {
        throw new Error(
          "Name must contain at least 3 characters."
        );
      }
    }

    for (const key of [
      "allocated_amount",
      "expense_amount",
      "minimum_stock",
      "unit_cost"
    ]) {
      if (
        key in values &&
        (!Number.isFinite(Number(values[key])) ||
         num(values[key]) < 0)
      ) {
        throw new Error(`Invalid ${key}`);
      }
    }

    for (const key of [
      "quantity",
      "requested_quantity",
      "received_quantity"
    ]) {
      if (key in values && num(values[key]) <= 0) {
        throw new Error(
          `${key} must be greater than zero.`
        );
      }
    }

    if (
      "progress_percentage" in values &&
      (num(values.progress_percentage) < 0 ||
       num(values.progress_percentage) > 100)
    ) {
      throw new Error(
        "Progress must be between 0 and 100."
      );
    }
  }

  // =====================================
  // SAVE / CREATE / UPDATE
  // =====================================

  async function save(event) {
    event.preventDefault();

    const modalRef = state.modal;
    if (!modalRef) return;

    const { action, row } = modalRef;

    const values = Object.fromEntries(
      new FormData(event.currentTarget).entries()
    );

    try {
      validate(values);

      let path = "";
      let method = "POST";
      let body = { ...values };

      switch (action) {
        case "new-project": {
          const preview = modalRef.projectCode;

          if (!preview || values.project_code !== preview) {
            throw new Error(
              "Project code is not ready. Reopen the form."
            );
          }

          path = "/projects";

          // Optional: only useful when backend supports
          // reservation tokens for exact code matching.
          if (modalRef.projectCodeReservation) {
            body.project_code_reservation =
              modalRef.projectCodeReservation;
          }

          break;
        }

        case "edit-project":
          path = `/projects/${row.id}`;
          method = "PATCH";
          break;

        case "assign-supervisor":
          path = `/projects/${row.id}/supervisors`;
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
              ? num(values.milestone_id)
              : null
          };
          break;

        case "edit-task":
          path = `/tasks/${row.id}`;
          method = "PATCH";
          break;

        case "assign-worker":
          path = `/tasks/${row.id}/assignments`;
          body = {
            worker_id: num(values.worker_id)
          };
          break;

        case "progress-task":
          path = `/tasks/${row.id}/progress`;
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
          path = `/milestones/${row.id}`;
          method = "PATCH";
          body = {
            ...values,
            progress_percentage: num(values.progress_percentage)
          };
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
          const resourceId = values.resource_type === "Material"
            ? values.material_id
            : values.equipment_id;

          if (!resourceId) {
            throw new Error("Please select a resource.");
          }

          if (
            values.resource_type === "Equipment" &&
            num(values.requested_quantity) !== 1
          ) {
            throw new Error("Equipment quantity must be 1.");
          }

          path = "/requests";
          body = {
            project_id: num(values.project_id),
            needed_date: values.needed_date || null,
            priority: values.priority,
            purpose: values.purpose,
            items: [{
              resource_type: values.resource_type,
              requested_quantity: num(values.requested_quantity),
              ...(values.resource_type === "Material"
                ? { material_id: num(resourceId) }
                : { equipment_id: num(resourceId) })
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
          path = `/materials/${row.id}`;
          method = "PATCH";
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
          path = `/equipment/${row.id}`;
          method = "PATCH";
          break;

        case "stock": {
          const materialId = row.id || num(values.material_id);

          if (!materialId) {
            throw new Error("Choose a material.");
          }

          path = `/materials/${materialId}/movements`;
          body = {
            movement_type: values.movement_type,
            quantity: num(values.quantity),
            reference_number: values.reference_number || null,
            project_id: values.project_id
              ? num(values.project_id) : null,
            remarks: values.remarks
          };
          break;
        }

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

        case "fulfill-item":
          path = `/request-items/${row.id}/fulfill`;
          body = row.resource_type === "Material"
            ? { quantity: num(values.quantity) }
            : {
                expected_return_date:
                  values.expected_return_date || null
              };
          break;

        case "return-equipment":
          path = `/allocations/${row.id}/return`;
          body = {
            condition_on_return: values.condition_on_return
          };
          break;

        case "receipt":
          path = "/receipts";
          body = {
            supplier_id: num(values.supplier_id),
            project_id: values.project_id
              ? num(values.project_id) : null,
            delivery_reference: values.delivery_reference || null,
            items: [{
              material_id: num(values.material_id),
              received_quantity: num(values.received_quantity),
              unit_cost: num(values.unit_cost),
              item_condition: values.item_condition
            }]
          };
          break;

        default:
          throw new Error("Unsupported action.");
      }

      // The backend is the authority for all generated codes.
      for (const key of [
        "project_code",
        "material_code",
        "equipment_code",
        "request_code",
        "expense_code",
        "receipt_code"
      ]) {
        delete body[key];
      }

      const submit = event.currentTarget.querySelector(
        '[type="submit"]'
      );

      submit.disabled = true;

      try {
        const saved = await api(path, method, body);

        closeForm();

        const code = [
          "project_code",
          "material_code",
          "equipment_code",
          "request_code",
          "expense_code",
          "receipt_code"
        ].map(key => saved?.[key]).find(Boolean);

        toast(
          `Record ${method === "PATCH" ? "updated" : "saved"} ` +
          `successfully${code ? " — " + code : ""}.`,
          "success"
        );

        await load();

      } finally {
        submit.disabled = false;
      }

    } catch (error) {
      toast(error.message, "error");
    }
  }

  // =====================================
  // BUTTON ACTION HANDLERS
  // =====================================

  function lookupRow(action, id) {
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

    if (action === "approve-budget") {
      return find("budgets", id);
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
      return list("requests")
        .flatMap(row => row.items || [])
        .find(row => String(row.id) === String(id));
    }

    return {};
  }

  async function handleAction(action, id) {
    if (action === "reload") {
      return load();
    }

    if (action === "view-approvals") {
      return navigate("approvals");
    }

    const deleteRoutes = {
      "delete-project": "/projects/",
      "delete-task": "/tasks/",
      "delete-milestone": "/milestones/",
      "delete-material": "/materials/",
      "delete-equipment": "/equipment/"
    };

    if (deleteRoutes[action]) {
      if (!window.confirm(
        "Delete this unused record permanently?"
      )) {
        return;
      }

      try {
        await api(deleteRoutes[action] + id, "DELETE");
        toast("Record deleted successfully.", "success");
        await load();
      } catch (error) {
        toast(error.message, "error");
      }
      return;
    }

    if ([
      "approve-request",
      "reject-request",
      "approve-budget"
    ].includes(action)) {
      if (!window.confirm("Confirm this action?")) {
        return;
      }

      const path = action === "approve-budget"
        ? `/budgets/${id}/approve`
        : `/requests/${id}/${
            action === "approve-request" ? "approve" : "reject"
          }`;

      try {
        await api(path, "POST");
        toast("Status updated successfully.", "success");
        await load();
      } catch (error) {
        toast(error.message, "error");
      }
      return;
    }

    if (action === "project-detail") {
      try {
        const project = await api(`/projects/${id}`);

        toast(
          `${project.project_name}: ` +
          `${project.tasks?.length || 0} tasks, ` +
          `${project.milestones?.length || 0} milestones.`
        );
      } catch (error) {
        toast(error.message, "error");
      }
      return;
    }

    const row = lookupRow(action, id);

    if (row === undefined) {
      toast("Record no longer exists.", "error");
      return;
    }

    return openForm(action, row);
  }

  function navigate(page) {
    $("notificationMenu").classList.add("hidden");

    state.page = page;
    state.search = "";
    state.status = "";

    $("search").value = "";
    $("statusMenu").classList.add("hidden");
    $("shade").classList.add("hidden");
    $("sidebar").classList.add("-translate-x-full");

    load();
  }

  // =====================================
  // EXISTING COMPACT UI STYLE
  // =====================================

  const STYLES = `
    @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');

    .buildora,
    .buildora *,
    #modal,
    #modal *,
    #toast {
      font-family: 'Poppins', ui-sans-serif, system-ui, sans-serif;
      box-sizing: border-box;
    }

    .buildora {
      font-size: 12px;
    }

    .buildora button {
      cursor: pointer;
    }

    .buildora button:disabled,
    #modal button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .buildora #content table td button {
      margin: 2px;
    }

    .buildora ::-webkit-scrollbar {
      width: 5px;
      height: 5px;
    }

    .buildora ::-webkit-scrollbar-thumb {
      background: #94a3b8;
    }

    .buildora ::-webkit-scrollbar-track {
      background: #f1f5f9;
    }

    #modal input,
    #modal select,
    #modal textarea,
    #modal button {
      font-size: 12px;
    }
  `;

  // =====================================
  // APPLICATION SHELL
  // =====================================

  function shell() {
    $("app").innerHTML = `
      <style>${STYLES}</style>

      <div class="buildora min-h-screen bg-[#F5F7FA] text-slate-900">

        <!-- MOBILE SIDEBAR OVERLAY -->

        <div
          id="shade"
          class="fixed inset-0 z-30 hidden bg-slate-950/60 lg:hidden"
        ></div>

        <!-- SIDEBAR -->

        <aside
          id="sidebar"
          class="fixed inset-y-0 left-0 z-40 flex w-[250px]
                 -translate-x-full flex-col bg-[#15253B]
                 text-white transition-transform lg:translate-x-0"
        >

          <div class="border-b border-white/10 p-5">
            <div class="flex items-center gap-3">

              <div class="grid h-10 w-10 place-items-center
                          bg-orange-500 text-lg font-black">
                B
              </div>

              <div>
                <h1 class="font-extrabold tracking-widest">
                  BUILDORA
                </h1>

                <p class="text-[10px] uppercase tracking-wider
                          text-slate-400">
                  Construction ERP
                </p>
              </div>
            </div>
          </div>

          <nav class="min-h-0 flex-1 overflow-y-auto px-3 py-4">
            ${config.pages.map(([id, title, iconName]) => `
              <button
                type="button"
                data-page="${id}"
                class="mb-1 flex w-full items-center gap-3
                       px-3 py-2.5 text-left text-xs
                       text-slate-400 hover:bg-white/10"
              >
                ${icon(iconName)}
                <span>${esc(title)}</span>
              </button>
            `).join("")}
          </nav>

          <button
            id="logout"
            type="button"
            class="flex items-center gap-3 border-t
                   border-white/10 p-4 text-left text-xs
                   text-slate-300 hover:bg-white/10"
          >
            ${icon("logout")}
            Sign Out
          </button>

        </aside>

        <!-- MAIN CONTENT -->

        <div class="min-h-screen lg:pl-[250px]">

          <!-- HEADER -->

          <header
            class="sticky top-0 z-20 flex h-[68px]
                   items-center justify-between border-b
                   border-slate-200 bg-white px-5"
          >

            <div class="flex items-center gap-3">

              <button
                id="menu"
                type="button"
                class="border p-2 lg:hidden"
              >
                ${icon("menu")}
              </button>

              <div>
                <h2
                  id="pageTitle"
                  class="text-xs font-bold"
                >
                  Dashboard
                </h2>

                <p class="text-[10px] text-slate-400">
                  Project & Resource Management
                </p>
              </div>
            </div>

            <!-- USER AND NOTIFICATIONS -->

            <div class="flex items-center gap-3">

              <div id="notificationArea" class="relative">

                <button
                  id="notificationButton"
                  type="button"
                  aria-expanded="false"
                  aria-label="Show notifications"
                  class="relative grid h-9 w-9
                         place-items-center border
                         border-slate-200 bg-white
                         text-slate-600"
                >
                  ${icon("bell")}

                  <span
                    id="notificationCount"
                    class="absolute -right-1 -top-1 hidden
                           rounded-full bg-orange-500
                           px-1 text-[9px] font-bold text-white"
                  >0</span>
                </button>

                <div
                  id="notificationMenu"
                  class="absolute right-0 top-full z-50 mt-2
                         hidden w-[340px] max-w-[calc(100vw-24px)]
                         overflow-hidden border border-slate-200
                         bg-white shadow-2xl"
                >

                  <div class="border-b px-4 py-3">
                    <b class="text-sm">Notifications</b>

                    <p class="text-[10px] text-slate-500">
                      ${esc(config.name)}
                    </p>
                  </div>

                  <div
                    id="notificationList"
                    class="max-h-[360px] overflow-y-auto"
                  ></div>
                </div>
              </div>

              <div class="text-right">
                <p
                  id="userName"
                  class="text-xs font-semibold"
                ></p>

                <p class="text-[10px] text-slate-500">
                  ${esc(config.name)}
                </p>
              </div>

            </div>

          </header>

          <!-- PAGE CONTENT -->

          <main class="mx-auto max-w-[1520px] space-y-4 px-5 py-5">

            <!-- TOOLBAR -->

            <div
              id="toolbar"
              class="flex flex-col gap-3 sm:flex-row
                     sm:items-center sm:justify-between"
            >

              <div class="flex flex-wrap items-center gap-2">

                <div class="relative">

                  <span
                    class="pointer-events-none absolute
                           left-3 top-1/2 -translate-y-1/2
                           text-slate-400"
                  >
                    ${icon("search")}
                  </span>

                  <input
                    id="search"
                    type="search"
                    placeholder="Search records..."
                    class="w-[290px] border border-slate-200
                           bg-white py-2 pl-9 pr-3 text-xs
                           outline-none"
                  >
                </div>

                <!-- STATUS FILTER -->

                <div id="statusArea" class="relative">

                  <button
                    id="statusButton"
                    type="button"
                    class="border bg-white px-3 py-2 text-[11px]"
                  >
                    <span id="statusLabel">
                      Filter Status
                    </span>
                    ▾
                  </button>

                  <div
                    id="statusMenu"
                    class="absolute left-0 top-full z-30 mt-1
                           hidden max-h-[250px] min-w-[180px]
                           overflow-y-auto border bg-white
                           shadow-lg"
                  ></div>

                </div>

              </div>

              <!-- PAGE ACTION BUTTONS -->

              <div
                id="pageActions"
                class="flex flex-wrap justify-end gap-2"
              ></div>

            </div>

            <div
              id="content"
              class="space-y-4"
            ></div>

          </main>

        </div>
      </div>

      <!-- CREATE / EDIT MODAL -->

      <div
        id="modal"
        class="fixed inset-0 z-50 hidden items-center
               justify-center overflow-y-auto bg-slate-950/70 p-4"
      >

        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modalTitle"
          class="my-auto w-full max-w-2xl border
                 bg-white shadow-xl"
        >

          <div class="flex items-center justify-between border-b p-4">
            <h2
              id="modalTitle"
              class="text-sm font-bold"
            ></h2>

            <button
              id="closeModal"
              type="button"
              aria-label="Close dialog"
            >
              ✕
            </button>
          </div>

          <form id="modalForm" class="p-5">

            <div
              id="modalFields"
              class="grid gap-3 sm:grid-cols-2"
            ></div>

            <div class="mt-5 flex justify-end gap-2">

              <button
                type="button"
                id="cancelModal"
                class="border border-slate-200 px-3 py-2 text-xs"
              >
                Cancel
              </button>

              <button
                type="submit"
                class="bg-orange-500 px-4 py-2 text-xs text-white"
              >
                Save Changes
              </button>

            </div>

          </form>
        </div>
      </div>

      <!-- TOAST -->

      <div
        id="toast"
        role="status"
        aria-live="polite"
        class="fixed bottom-5 right-5 z-[90] hidden"
      ></div>
    `;

    // =====================================
    // SIDEBAR EVENTS
    // =====================================

    $("menu").onclick = () => {
      $("sidebar").classList.remove("-translate-x-full");
      $("shade").classList.remove("hidden");
    };

    $("shade").onclick = () => {
      $("sidebar").classList.add("-translate-x-full");
      $("shade").classList.add("hidden");
    };

    // =====================================
    // LOGOUT
    // =====================================

    $("logout").onclick = async () => {
      try {
        const response = await fetch("/api/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" }
        });

        if (!response.ok) {
          throw new Error("Sign out failed.");
        }

        window.location.assign("/project-resource/login");

      } catch (error) {
        toast(error.message, "error");
      }
    };

    // =====================================
    // SEARCH
    // =====================================

    $("search").oninput = event => {
      state.search = event.target.value;
      $("content").innerHTML = content();
    };

    // =====================================
    // STATUS FILTER
    // =====================================

    $("statusButton").onclick = () => {
      $("statusMenu").classList.toggle("hidden");
    };

    $("statusMenu").onclick = event => {
      const selected = event.target.closest("[data-status]");
      if (!selected) return;

      state.status = selected.dataset.status;

      renderFilter();
      $("content").innerHTML = content();
    };

    // =====================================
    // NOTIFICATION MENU
    // =====================================

    $("notificationButton").onclick = () => {
      const menu = $("notificationMenu");
      const opening = menu.classList.contains("hidden");

      menu.classList.toggle("hidden", !opening);

      $("notificationButton")
        .setAttribute("aria-expanded", String(opening));
    };

    // =====================================
    // MODAL EVENTS
    // =====================================

    $("modalForm").onsubmit = save;
    $("modalForm").onchange = syncModal;
    $("closeModal").onclick = closeForm;
    $("cancelModal").onclick = closeForm;

    // =====================================
    // DELEGATED BUTTON EVENTS
    // =====================================

    document.addEventListener("click", event => {

      const notification = event.target.closest(
        "[data-notification-page]"
      );

      if (notification) {
        navigate(notification.dataset.notificationPage);
        return;
      }

      if (!event.target.closest("#notificationArea")) {
        $("notificationMenu").classList.add("hidden");
      }

      const navigation = event.target.closest("[data-page]");

      if (navigation) {
        navigate(navigation.dataset.page);
        return;
      }

      const actionButton = event.target.closest("[data-action]");

      if (actionButton) {
        handleAction(
          actionButton.dataset.action,
          actionButton.dataset.id
        );
        return;
      }

      if (!event.target.closest("#statusArea")) {
        $("statusMenu").classList.add("hidden");
      }
    });

    // =====================================
    // CLOSE MODAL ON BACKDROP
    // =====================================

    $("modal").addEventListener("click", event => {
      if (event.target === event.currentTarget) {
        closeForm();
      }
    });

    // =====================================
    // ESCAPE KEY
    // =====================================

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        closeForm();
        $("notificationMenu").classList.add("hidden");
      }
    });
  }

  // =====================================
  // INITIALIZE BUILDORA
  // =====================================

  async function start() {
    try {
      const user = await api("/me");

      if (!user.roles?.includes(config.name)) {
        throw new Error(
          `This account lacks the ${config.name} role.`
        );
      }

      state.user = user;
      state.csrf = user.csrfToken;

      shell();
      await load();

    } catch (error) {
      $("app").innerHTML = `
        <div class="mx-auto mt-20 max-w-lg
                    border bg-white p-8">
          <h2 class="text-xl font-bold">
            Unable to open BUILDORA
          </h2>

          <p class="mt-3 text-sm text-red-700">
            ${esc(error.message)}
          </p>
        </div>
      `;
    }
  }

  start();

})();
