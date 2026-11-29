/*
 * BUILDORA - LABOR PRODUCTIVITY MANAGEMENT
 * Shared Role-Based Dashboard UI
 *
 * Roles:
 * - Productivity Manager
 * - Site Supervisor
 * - Worker
 *
 * Uses existing XianFire routes and API.
 */

(() => {
  "use strict";

  // ==========================================
  // CONFIGURATION
  // ==========================================

  const ROLE = document.body.dataset.role;
  const API = "/productivity/api";

  const root = document.getElementById("app");

  const $ = id => document.getElementById(id);

  let state = null;
  let loading = false;
  let notice = null;

  // ==========================================
  // TABLE PAGINATION STATE
  // ==========================================

  const PAGE_SIZE = 10;
  const tablePages = {};
  const tableRegistry = {};

  // ==========================================
  // HELPERS
  // ==========================================

  const arr = value =>
    Array.isArray(value) ? value : [];

  const esc = value => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

  const num = value => {
    const n = Number(value);

    return Number.isFinite(n)
      ? n.toLocaleString(undefined, {
          maximumFractionDigits: 2
        })
      : "0";
  };

  const date = value =>
    String(value ?? "").slice(0, 10);

  const percent = value =>
    `${num(value)}%`;

  const validId = value =>
    value !== "" &&
    value !== null &&
    value !== undefined &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0;

  const positive = value =>
    value !== "" &&
    value !== null &&
    value !== undefined &&
    Number.isFinite(Number(value)) &&
    Number(value) > 0;

  const validDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
      return false;
    }

    const parsed = new Date(`${value}T00:00:00Z`);

    return !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value;
  };

  function formData(formElement) {
    return Object.fromEntries(
      new FormData(formElement).entries()
    );
  }

  // ==========================================
  // API REQUESTS
  // ==========================================

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,

      headers: {
        Accept: "application/json",
        ...(options.headers || {})
      }
    });

    if (
      response.redirected &&
      new URL(response.url).pathname === "/login"
    ) {
      window.location.assign("/login");

      throw new Error("Session expired.");
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      throw new Error(
        `HTTP ${response.status}: Expected JSON response.`
      );
    }

    const result = await response.json();

    if (!response.ok || result.success !== true) {
      throw new Error(
        result.message || `HTTP ${response.status}`
      );
    }

    return result.data;
  }

  function send(path, method, data) {
    return api(path, {
      method,

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify(data)
    });
  }

  // ==========================================
  // NORMALIZE RESPONSE
  // ==========================================

  function normalize(data) {
    return {
      ...data,

      user: data?.user || {},
      worker: data?.worker || null,

      projects: arr(data?.projects),
      tasks: arr(data?.tasks),
      workers: arr(data?.workers),
      targets: arr(data?.targets),
      accomplishments: arr(data?.accomplishments),
      reviews: arr(data?.reviews),
      reports: arr(data?.reports)
    };
  }

  // ==========================================
  // UI COMPONENTS
  // ==========================================

  function card(value, label, style = "") {
    return `
      <div class="kpi ${esc(style)}">
        <strong>${esc(value)}</strong>
        <span>${esc(label)}</span>
      </div>
    `;
  }

  function panel(id, title, content, note = "") {
    return `
      <section class="panel" id="${esc(id)}">
        <h2>${esc(title)}</h2>

        ${note
          ? `<p class="panel-note">${esc(note)}</p>`
          : ""
        }

        ${content}
      </section>
    `;
  }

  function empty(message) {
    return `
      <div class="empty">
        ${esc(message)}
      </div>
    `;
  }

  function input(
    name,
    label,
    type = "text",
    attributes = ""
  ) {
    return `
      <label class="field">
        ${esc(label)}

        <input
          name="${esc(name)}"
          type="${esc(type)}"
          ${attributes}
        >
      </label>
    `;
  }

  function select(
    name,
    label,
    choices,
    required = true
  ) {
    return `
      <label class="field">
        ${esc(label)}

        <select
          name="${esc(name)}"
          ${required ? "required" : ""}
        >
          <option value=""
            ${required ? "selected disabled" : ""}>
            ${required ? "Select..." : "None"}
          </option>

          ${choices.map(choice => `
            <option value="${esc(choice.value)}">
              ${esc(choice.label)}
            </option>
          `).join("")}

        </select>
      </label>
    `;
  }

  // ==========================================
  // TABLE WITH PAGINATION
  // ==========================================

  function tableMarkup(key) {
    const config = tableRegistry[key];

    if (!config) {
      return "";
    }

    const {
      columns,
      rows,
      action,
      message
    } = config;

    if (!rows.length) {
      return empty(message);
    }

    const pageCount = Math.max(
      1,
      Math.ceil(rows.length / PAGE_SIZE)
    );

    const page = Math.min(
      Math.max(1, Number(tablePages[key]) || 1),
      pageCount
    );

    tablePages[key] = page;

    const start = (page - 1) * PAGE_SIZE;
    const visible = rows.slice(start, start + PAGE_SIZE);

    return `
      <div class="scroll-table">
        <table>
          <thead>
            <tr>
              ${columns.map(column => `
                <th>${esc(column)}</th>
              `).join("")}

              ${action ? "<th>Action</th>" : ""}
            </tr>
          </thead>

          <tbody>
            ${visible.map((row, offset) => {
              const index = start + offset;

              return `
                <tr>
                  ${row.map(cell => `
                    <td>${esc(cell ?? "—")}</td>
                  `).join("")}

                  ${action
                    ? `<td>${action(index)}</td>`
                    : ""
                  }
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>

      ${pageCount > 1
        ? `
          <div class="table-pager">
            <span class="table-pager-info">
              Showing ${start + 1}–${start + visible.length}
              of ${rows.length}
            </span>

            <button
              type="button"
              class="btn alt btn-small"
              data-page-key="${esc(key)}"
              data-page-step="-1"
              ${page <= 1 ? "disabled" : ""}
            >
              Previous
            </button>

            <span class="table-pager-page">
              Page ${page} of ${pageCount}
            </span>

            <button
              type="button"
              class="btn alt btn-small"
              data-page-key="${esc(key)}"
              data-page-step="1"
              ${page >= pageCount ? "disabled" : ""}
            >
              Next
            </button>
          </div>
        `
        : ""
      }
    `;
  }

  function table(
    columns,
    rows,
    action = null,
    message = "No records available.",
    key = ""
  ) {
    const pageKey = key || message;

    tableRegistry[pageKey] = {
      columns,
      rows,
      action,
      message
    };

    return `
      <div
        class="table-wrap"
        data-table="${esc(pageKey)}"
      >
        ${tableMarkup(pageKey)}
      </div>
    `;
  }

  function changeTablePage(key, step) {
    const wrap = [
      ...document.querySelectorAll(".table-wrap")
    ].find(element => element.dataset.table === key);

    if (!wrap || !tableRegistry[key]) {
      return;
    }

    tablePages[key] =
      (Number(tablePages[key]) || 1) + step;

    wrap.innerHTML = tableMarkup(key);

    bindActions(wrap);
  }

  function installPagerStyles() {
    if ($("buildoraPagerStyles")) {
      return;
    }

    const style = document.createElement("style");

    style.id = "buildoraPagerStyles";

    style.textContent = `
      .table-pager {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
        margin-top: 12px;
      }

      .table-pager-info {
        margin-right: auto;
        font-size: 0.85rem;
        opacity: 0.75;
      }

      .table-pager-page {
        font-size: 0.9rem;
        font-weight: 600;
      }

      .table-pager .btn[disabled] {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `;

    document.head.append(style);
  }

  function intro(title, subtitle) {
    return `
      <div id="overview">
        <h1 class="page-title">
          ${esc(title)}
        </h1>

        <p class="sub">
          ${esc(subtitle)}
        </p>
      </div>

      <div id="feedback"></div>
    `;
  }

  function flash(message, isError = false) {
    notice = {
      message,
      error: isError
    };

    const element = $("feedback");

    if (!element) return;

    element.textContent = message;

    element.className = isError
      ? "feedback error"
      : "feedback";
  }

  function editInput(name, label, type, value, attributes = "") {
    return `
      <label class="field">
        ${esc(label)}
        <input
          name="${esc(name)}"
          type="${esc(type)}"
          value="${esc(value)}"
          ${attributes}
        >
      </label>
    `;
  }

  function editTextarea(name, label, value, attributes = "") {
    return `
      <label class="field span-all">
        ${esc(label)}
        <textarea
          name="${esc(name)}"
          ${attributes}
        >${esc(value)}</textarea>
      </label>
    `;
  }

  function editSelect(name, label, value, choices) {
    return `
      <label class="field">
        ${esc(label)}
        <select name="${esc(name)}" required>
          ${choices.map(choice => `
            <option
              value="${esc(choice)}"
              ${choice === value ? "selected" : ""}
            >
              ${esc(choice)}
            </option>
          `).join("")}
        </select>
      </label>
    `;
  }

  function openEditModal(title, fields, onSave) {
    let dialog = $("recordEditDialog");

    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "recordEditDialog";
      dialog.className = "record-edit-dialog";
      document.body.append(dialog);
    }

    dialog.innerHTML = `
      <form class="record-edit-form">
        <div class="space-between">
          <h2>${esc(title)}</h2>
          <button
            type="button"
            class="btn alt btn-small"
            data-edit-cancel
            aria-label="Close edit form"
          >
            Close
          </button>
        </div>

        <div class="form-grid">
          ${fields}
        </div>

        <p class="feedback error record-edit-error" hidden></p>

        <div class="record-edit-actions">
          <button
            type="button"
            class="btn alt"
            data-edit-cancel
          >
            Cancel
          </button>
          <button type="submit" class="btn yellow">
            Save Changes
          </button>
        </div>
      </form>
    `;

    const form = dialog.querySelector("form");
    const errorElement = dialog.querySelector(".record-edit-error");
    const submitButton = form.querySelector('[type="submit"]');

    dialog.querySelectorAll("[data-edit-cancel]")
      .forEach(button => button.addEventListener(
        "click",
        () => dialog.close()
      ));

    form.addEventListener("submit", async event => {
      event.preventDefault();
      errorElement.hidden = true;
      submitButton.disabled = true;

      try {
        await onSave(formData(form));
        dialog.close();
        await load();
      } catch (error) {
        errorElement.textContent = error.message;
        errorElement.hidden = false;
      } finally {
        if (submitButton.isConnected) {
          submitButton.disabled = false;
        }
      }
    });

    if (!dialog.open) {
      dialog.showModal();
    }
  }

  function confirmDeleteRecord(
    title,
    details,
    onConfirm,
    question = "Are you sure you want to delete this record?"
  ) {
    let dialog = $("recordDeleteDialog");

    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "recordDeleteDialog";
      dialog.className = "record-edit-dialog";
      document.body.append(dialog);
    }

    dialog.innerHTML = `
      <form class="record-edit-form">
        <div class="space-between">
          <h2>${esc(title)}</h2>
          <button
            type="button"
            class="btn alt btn-small"
            data-delete-cancel
            aria-label="Close delete confirmation"
          >
            Close
          </button>
        </div>

        <div class="delete-record-details">
          ${details.map(([label, value]) => `
            <div>
              <small>${esc(label)}</small>
              <strong>${esc(value || "—")}</strong>
            </div>
          `).join("")}
        </div>

        <p class="delete-confirmation">${esc(question)}</p>

        <p class="feedback error record-delete-error" hidden></p>

        <div class="record-edit-actions">
          <button
            type="button"
            class="btn alt"
            data-delete-cancel
          >
            Cancel
          </button>
          <button type="submit" class="btn danger">
            Confirm Delete
          </button>
        </div>
      </form>
    `;

    const form = dialog.querySelector("form");
    const submitButton = form.querySelector('[type="submit"]');
    const errorElement = dialog.querySelector(".record-delete-error");

    dialog.querySelectorAll("[data-delete-cancel]")
      .forEach(button => button.addEventListener(
        "click",
        () => dialog.close()
      ));

    form.addEventListener("submit", async event => {
      event.preventDefault();
      submitButton.disabled = true;

      dialog.querySelectorAll("[data-delete-cancel]")
        .forEach(button => {
          button.disabled = true;
        });

      try {
        await onConfirm();
        dialog.close();
        await load();
      } catch (error) {
        errorElement.textContent = error.message;
        errorElement.hidden = false;
        submitButton.disabled = false;
        dialog.querySelectorAll("[data-delete-cancel]")
          .forEach(button => {
            button.disabled = false;
          });
      }
    });

    if (!dialog.open) {
      dialog.showModal();
    }
  }

  // ==========================================
  // PRODUCTIVITY MANAGER DASHBOARD
  // ==========================================

  function renderManager() {
    const s = state;

    const completedTargets = s.targets.filter(
      t => t.target_status === "Completed"
    ).length;

    const verifiedWork = s.accomplishments.filter(
      a => a.accomplishment_status === "Verified"
    ).length;

    const projectOptions = s.projects.map(
      project => ({
        value: project.id,
        label: `${
          project.project_code || ""
        } ${project.project_name || ""}`.trim()
      })
    );

    const workerOptions = s.workers.map(
      worker => ({
        value: worker.id,
        label: worker.name ||
          `Worker #${worker.id}`
      })
    );

    // ======================================
    // CREATE TARGET FORM
    // ======================================

    const targetForm = s.projects.length
      ? `
        <form id="targetForm" class="form-grid">

          ${select(
            "project_id",
            "Project",
            projectOptions
          )}

          <label class="field">
            Related Task (Optional)

            <select
              name="task_id"
              id="taskSelect"
            >
              <option value="">
                No specific task
              </option>
            </select>
          </label>

          ${input(
            "target_name",
            "Target Name",
            "text",
            'required maxlength="150" placeholder="e.g. Wall Painting"'
          )}

          ${input(
            "target_quantity",
            "Target Quantity",
            "number",
            'required min="0.01" step="0.01" placeholder="e.g. 100"'
          )}

          ${input(
            "unit_of_measure",
            "Unit of Measure",
            "text",
            'required placeholder="e.g. sqm, pieces, meters"'
          )}

          ${input(
            "start_date",
            "Start Date",
            "date",
            "required"
          )}

          ${input(
            "end_date",
            "End Date",
            "date",
            "required"
          )}

          <label class="field span-all">
            Description

            <textarea
              name="description"
              rows="3"
              placeholder="Enter target details"
            ></textarea>
          </label>

          <div class="span-all">
            <button
              type="submit"
              class="btn yellow"
            >
              Create Productivity Target
            </button>
          </div>

        </form>
      `
      : empty(
        "No projects available. Create a project in Project & Resource Management first."
      );

    // ======================================
    // PERFORMANCE REVIEW FORM
    // ======================================

    const reviewForm = s.workers.length
      ? `
        <form id="reviewForm" class="form-grid">

          ${select(
            "worker_id",
            "Worker",
            workerOptions
          )}

          ${input(
            "review_start_date",
            "Review Start Date",
            "date",
            "required"
          )}

          ${input(
            "review_end_date",
            "Review End Date",
            "date",
            "required"
          )}

          ${input(
            "productivity_score",
            "Productivity Score (0–100)",
            "number",
            'required min="0" max="100" step="0.01"'
          )}

          ${select(
            "performance_rating",
            "Performance Rating",
            [
              "Excellent",
              "Good",
              "Average",
              "Needs Improvement"
            ].map(value => ({
              value,
              label: value
            }))
          )}

          <label class="field span-all">
            Comments

            <textarea
              name="comments"
              rows="3"
              placeholder="Enter performance review"
            ></textarea>
          </label>

          <div class="span-all">
            <button
              type="submit"
              class="btn yellow"
            >
              Save Performance Review
            </button>
          </div>

        </form>
      `
      : empty(
        "No worker profiles found. Workers are managed by Workforce Management."
      );

    // ======================================
    // TARGET LIST
    // ======================================

    const targetsTable = table(
      [
        "ID",
        "Target Name",
        "Project",
        "Quantity",
        "Unit",
        "Description",
        "Status"
      ],

      s.targets.map(target => [
        target.id,
        target.target_name,
        s.projects.find(
          p => Number(p.id) ===
            Number(target.project_id)
        )?.project_name || "—",
        num(target.target_quantity),
        target.unit_of_measure,
        target.description || "—",
        target.target_status
      ]),

      index => {
        const target = s.targets[index];

        const statuses = [
          "Pending",
          "In Progress",
          "Completed",
          "Cancelled"
        ];

        return `
          <div class="actions">
            <select
              class="targetStatus inline-select"
              data-id="${esc(target.id)}"
              data-previous="${esc(target.target_status)}"
              aria-label="Update target status"
            >
              ${statuses.map(status => `
                <option
                  value="${esc(status)}"
                  ${target.target_status === status
                    ? "selected"
                    : ""
                  }
                >
                  ${esc(status)}
                </option>
              `).join("")}
            </select>

            <button
              type="button"
              class="btn alt btn-small targetEdit"
              data-id="${esc(target.id)}"
            >
              Edit
            </button>

            <button
              type="button"
              class="btn danger btn-small targetDelete"
              data-id="${esc(target.id)}"
            >
              Delete
            </button>
          </div>
        `;
      },

      "No productivity targets created yet.",
      "manager-targets"
    );

    // ======================================
    // MAIN MANAGER CONTENT
    // ======================================

    return intro(
      "Labor Productivity",
      "Productivity Manager · Targets, output, performance and reports"
    ) + `

      <div class="kpis">
        ${card(
          s.projects.length,
          "Total Projects"
        )}

        ${card(
          s.targets.length,
          "Productivity Targets",
          "highlight"
        )}

        ${card(
          completedTargets,
          "Completed Targets"
        )}

        ${card(
          verifiedWork,
          "Verified Work Entries"
        )}
      </div>

      ${panel(
        "targets",
        "Create Productivity Target",
        targetForm,
        "Select a project and define a measurable productivity goal."
      )}

      ${panel(
        "target-list",
        "Manage Productivity Targets",
        targetsTable
      )}

      ${panel(
        "accomplishments",
        "Worker Accomplishments",

        table(
          [
            "Date",
            "Worker",
            "Target",
            "Quantity",
            "Hours",
            "Status",
            "Remarks"
          ],

          s.accomplishments.map(a => [
            date(a.accomplishment_date) || "—",
            a.worker_name,
            a.target_name,
            num(a.completed_quantity),
            num(a.work_hours),
            a.accomplishment_status,
            a.remarks || "—"
          ]),

          null,
          "No work accomplishments submitted yet.",
          "manager-accomplishments"
        )
      )}

      ${panel(
        "reviews",
        "Create Performance Review",
        reviewForm
      )}

      ${panel(
        "review-history",
        "Performance Review History",

        table(
          [
            "Worker",
            "Score",
            "Rating",
            "Comments"
          ],

          s.reviews.map(review => [
            review.worker_name,
            num(review.productivity_score),
            review.performance_rating,
            review.comments
          ]),

          index => `
            <button
              type="button"
              class="btn alt btn-small reviewEdit"
              data-id="${esc(s.reviews[index].id)}"
            >
              Edit
            </button>
            <button
              type="button"
              class="btn danger btn-small reviewDelete"
              data-id="${esc(s.reviews[index].id)}"
            >
              Delete
            </button>
            <button
              type="button"
              class="btn danger btn-small workerProductivityDelete"
              data-worker-id="${esc(s.reviews[index].worker_id)}"
              data-worker-name="${esc(s.reviews[index].worker_name)}"
            >
              Delete Worker Productivity Records
            </button>
          `,

          "No performance reviews found.",
          "manager-reviews"
        )
      )}

      ${panel(
        "reports",
        "Verified Productivity Reports",

        table(
          [
            "Project",
            "Target",
            "Verified Output",
            "Work Hours",
            "Completion",
            "Output / Hour"
          ],

          s.reports.map(report => [
            report.project_name,
            report.target_name,
            `${num(report.verified_quantity)} ${
              report.unit_of_measure || ""
            }`,
            num(report.verified_hours),
            percent(report.completion_percentage),
            num(report.output_per_hour)
          ]),

          null,
          "Reports appear when verified work becomes available.",
          "manager-reports"
        )
      )}
    `;
  }

  // ==========================================
  // SITE SUPERVISOR DASHBOARD
  // ==========================================

  function renderSupervisor() {
    const s = state;

    const pending = s.accomplishments.filter(
      a => a.accomplishment_status === "Submitted"
    );

    const reviewed = s.accomplishments.filter(
      a => [
        "Verified",
        "Rejected"
      ].includes(a.accomplishment_status)
    );

    const completedTasks = s.tasks.filter(
      task => task.task_status === "Completed"
    ).length;

    return intro(
      "Site Productivity",
      "Site Supervisor · Assigned projects, tasks and work verification"
    ) + `

      <div class="kpis">
        ${card(
          s.projects.length,
          "Assigned Projects"
        )}

        ${card(
          s.tasks.length,
          "Assigned Tasks",
          "highlight"
        )}

        ${card(
          completedTasks,
          "Completed Tasks"
        )}

        ${card(
          pending.length,
          "Pending Verification",
          pending.length ? "warning" : ""
        )}
      </div>

      ${panel(
        "projects",
        "Assigned Projects",

        table(
          [
            "Project Code",
            "Project Name",
            "Status"
          ],

          s.projects.map(p => [
            p.project_code,
            p.project_name,
            p.project_status
          ]),

          null,
          "No projects assigned to your account.",
          "supervisor-projects"
        )
      )}

      ${panel(
        "tasks",
        "Assigned Project Tasks",

        table(
          [
            "Project",
            "Task",
            "Status",
            "Progress"
          ],

          s.tasks.map(task => [
            task.project_name,
            task.task_name,
            task.task_status,
            percent(task.progress_percentage)
          ]),

          null,
          "No tasks available for your assigned projects.",
          "supervisor-tasks"
        )
      )}

      ${panel(
        "accomplishments",
        "Verify Worker Accomplishments",

        table(
          [
            "Worker",
            "Target",
            "Quantity",
            "Hours",
            "Status",
            "Remarks"
          ],

          pending.map(a => [
            a.worker_name,
            a.target_name,
            num(a.completed_quantity),
            num(a.work_hours),
            a.accomplishment_status,
            a.remarks || "—"
          ]),

          index => `
            <div class="actions">
              <button
                type="button"
                class="btn alt btn-small supervisorRemarksEdit"
                data-id="${esc(pending[index].id)}"
              >
                Edit Remarks
              </button>

              ${pending[index].can_delete_remarks
                ? `
                  <button
                    type="button"
                    class="btn danger btn-small supervisorRemarksDelete"
                    data-id="${esc(pending[index].id)}"
                  >
                    Delete Remarks
                  </button>
                `
                : `
                  <button
                    type="button"
                    class="btn danger btn-small"
                    disabled
                    title="Only the supervisor who last edited these unfinalized remarks can remove them."
                  >
                    Delete Remarks
                  </button>
                `
              }

              <button
                type="button"
                class="btn verify"
                data-id="${esc(pending[index].id)}"
                data-status="Verified"
              >
                Verify
              </button>

              <button
                type="button"
                class="btn danger verify"
                data-id="${esc(pending[index].id)}"
                data-status="Rejected"
              >
                Reject
              </button>

            </div>
          `,

          "No pending accomplishments to verify.",
          "supervisor-verify"
        )
      )}

      ${panel(
        "history",
        "Verification History",

        table(
          [
            "Worker",
            "Target",
            "Quantity",
            "Status",
            "Remarks"
          ],

          reviewed.map(a => [
            a.worker_name,
            a.target_name,
            num(a.completed_quantity),
            a.accomplishment_status,
            a.remarks || "—"
          ]),

          index => `
            <div class="actions">
              <button
                type="button"
                class="btn alt btn-small supervisorRemarksEdit"
                data-id="${esc(reviewed[index].id)}"
              >
                Edit Remarks
              </button>
              <span class="mini-muted">
                Finalized — Delete unavailable
              </span>
            </div>
          `,

          "No verified or rejected work yet.",
          "supervisor-history"
        )
      )}

      ${panel(
        "progress",
        "Site Productivity",

        table(
          [
            "Project",
            "Target",
            "Verified Output",
            "Completion"
          ],

          s.reports.map(report => [
            report.project_name,
            report.target_name,
            num(report.verified_quantity),
            percent(report.completion_percentage)
          ]),

          null,
          "No verified productivity data available.",
          "supervisor-progress"
        )
      )}
    `;
  }

  // ==========================================
  // WORKER DASHBOARD
  // ==========================================

  function renderWorker() {
    const s = state;

    if (!s.worker) {
      return intro(
        "My Work Dashboard",
        "Worker · Labor Productivity Management"
      ) + panel(
        "profile",
        "Worker Profile Required",

        empty(
          "Your account is not yet linked to a Worker profile. Contact Workforce Management."
        )
      );
    }

    const verified = s.accomplishments.filter(
      a => a.accomplishment_status === "Verified"
    ).length;

    const activeTargets = s.targets.filter(
      t => ![
        "Completed",
        "Cancelled"
      ].includes(t.target_status)
    );

    // ======================================
    // SUBMISSION FORM
    // ======================================

    const accomplishmentForm = activeTargets.length
      ? `
        <form
          id="accomplishmentForm"
          class="form-grid"
        >

          ${select(
            "target_id",
            "Productivity Target",

            activeTargets.map(target => ({
              value: target.id,
              label: `${target.target_name} (${
                target.unit_of_measure || ""
              })`
            }))
          )}

          ${input(
            "accomplishment_date",
            "Work Date",
            "date",
            "required"
          )}

          ${input(
            "completed_quantity",
            "Completed Quantity",
            "number",
            'required min="0.01" step="0.01"'
          )}

          ${input(
            "work_hours",
            "Hours Worked",
            "number",
            'required min="0.01" max="24" step="0.01"'
          )}

          <label class="field span-all">
            Work Description

            <textarea
              name="remarks"
              rows="3"
              placeholder="Describe your accomplished work"
            ></textarea>
          </label>

          <div class="span-all">
            <button
              type="submit"
              class="btn yellow"
            >
              Submit Accomplishment
            </button>
          </div>

        </form>
      `
      : empty(
        "No active productivity targets for your assigned tasks."
      );

    return intro(
      "My Work Dashboard",
      "Worker · Assigned tasks, accomplishments and performance"
    ) + `

      <div class="kpis">
        ${card(
          s.tasks.length,
          "Assigned Tasks",
          "highlight"
        )}

        ${card(
          s.targets.length,
          "Productivity Targets"
        )}

        ${card(
          s.accomplishments.length,
          "Work Submissions"
        )}

        ${card(
          verified,
          "Verified Work"
        )}
      </div>

      ${panel(
        "profile",
        "My Worker Profile",

        `
          <div class="profile-grid">

            ${[
              ["Name", s.worker.name],
              ["Position", s.worker.position],
              ["Department", s.worker.department],
              ["Status", s.worker.status]
            ].map(([label, value]) => `
              <div class="profile-item">
                <small>${esc(label)}</small>
                <b>${esc(value || "—")}</b>
              </div>
            `).join("")}

          </div>
        `
      )}

      ${panel(
        "tasks",
        "My Assigned Tasks",

        table(
          [
            "Project",
            "Task",
            "Status",
            "Progress"
          ],

          s.tasks.map(task => [
            task.project_name,
            task.task_name,
            task.task_status,
            percent(task.progress_percentage)
          ]),

          null,
          "No tasks assigned to you yet.",
          "worker-tasks"
        )
      )}

      ${panel(
        "targets",
        "My Productivity Targets",

        table(
          [
            "Target",
            "Quantity",
            "Unit",
            "Start Date",
            "End Date",
            "Description",
            "Status"
          ],

          s.targets.map(target => [
            target.target_name,
            num(target.target_quantity),
            target.unit_of_measure,
            date(target.start_date),
            date(target.end_date),
            target.description || "—",
            target.target_status
          ]),

          null,
          "No productivity targets assigned.",
          "worker-targets"
        )
      )}

      ${panel(
        "submit",
        "Submit Accomplished Work",
        accomplishmentForm
      )}

      ${panel(
        "history",
        "My Work History",

        table(
          [
            "Date",
            "Target",
            "Quantity",
            "Hours",
            "Status",
            "Remarks"
          ],

          s.accomplishments.map(a => [
            date(a.accomplishment_date),
            a.target_name,
            num(a.completed_quantity),
            num(a.work_hours),
            a.accomplishment_status,
            a.remarks || "—"
          ]),

          index => {
            const accomplishment = s.accomplishments[index];

            return accomplishment.accomplishment_status === "Submitted"
              ? `
                <div class="actions">
                  <button
                    type="button"
                    class="btn alt btn-small workerAccomplishmentEdit"
                    data-id="${esc(accomplishment.id)}"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="btn danger btn-small workerAccomplishmentDelete"
                    data-id="${esc(accomplishment.id)}"
                  >
                    Delete
                  </button>
                </div>
              `
              : `<span class="mini-muted">Read only — only Submitted entries can be withdrawn.</span>`;
          },

          "You have not submitted any work yet.",
          "worker-history"
        )
      )}

      ${panel(
        "results",
        "My Productivity Results",

        table(
          [
            "Target",
            "Verified Quantity",
            "Verified Hours",
            "Completion"
          ],

          s.reports.map(report => [
            report.target_name,
            num(report.verified_quantity),
            num(report.verified_hours),
            percent(report.completion_percentage)
          ]),

          null,
          "No verified work results yet.",
          "worker-results"
        )
      )}

      ${panel(
        "reviews",
        "My Performance Reviews",

        table(
          [
            "Review Period",
            "Score",
            "Rating",
            "Comments"
          ],

          s.reviews.map(review => [
            `${
              date(review.review_start_date)
            } – ${
              date(review.review_end_date)
            }`,
            num(review.productivity_score),
            review.performance_rating,
            review.comments
          ]),

          null,
          "No performance reviews available.",
          "worker-reviews"
        )
      )}
    `;
  }

  // ==========================================
  // SIDEBAR NAVIGATION
  // ==========================================

  function installNav() {
    const links =
      document.querySelectorAll(".nav-link");

    function activate() {
      const current = window.location.hash ||
        "#overview";

      links.forEach(link => {
        link.classList.toggle(
          "active",
          link.getAttribute("href") === current
        );
      });
    }

    links.forEach(link => {
      link.addEventListener("click", () => {
        links.forEach(item => {
          item.classList.remove("active");
        });

        link.classList.add("active");
      });
    });

    activate();

    const hash = window.location.hash;

    if (hash) {
      const target = document.getElementById(
        hash.slice(1)
      );

      if (target) {
        requestAnimationFrame(() => {
          target.scrollIntoView({
            block: "start"
          });
        });
      }
    }
  }

  // ==========================================
  // CREATE TARGET - FORM VALIDATION
  // ==========================================

  async function submitTarget(formElement) {
    const b = formData(formElement);

    // PROJECT VALIDATION

    if (!validId(b.project_id)) {
      flash(
        "Please select a valid project.",
        true
      );

      return;
    }

    // TARGET NAME VALIDATION

    if (!String(b.target_name || "").trim()) {
      flash(
        "Target Name is required.",
        true
      );

      return;
    }

    // QUANTITY VALIDATION

    if (!positive(b.target_quantity)) {
      flash(
        "Target Quantity must be greater than zero.",
        true
      );

      return;
    }

    // UNIT OF MEASURE VALIDATION

    if (!String(b.unit_of_measure || "").trim()) {
      flash(
        "Unit of Measure is required.",
        true
      );

      return;
    }

    // START DATE VALIDATION

    if (!validDate(b.start_date)) {
      flash(
        "Please select a valid Start Date.",
        true
      );

      return;
    }

    // END DATE VALIDATION

    if (!validDate(b.end_date)) {
      flash(
        "Please select a valid End Date.",
        true
      );

      return;
    }

    // DATE RANGE VALIDATION

    if (b.end_date < b.start_date) {
      flash(
        "End Date cannot be earlier than Start Date.",
        true
      );

      return;
    }

    // OPTIONAL TASK VALIDATION

    if (
      b.task_id &&
      !validId(b.task_id)
    ) {
      flash(
        "Please select a valid task.",
        true
      );

      return;
    }

    const payload = {
      project_id: Number(b.project_id),

      task_id: b.task_id
        ? Number(b.task_id)
        : null,

      target_name: String(
        b.target_name
      ).trim(),

      target_quantity: Number(
        b.target_quantity
      ),

      unit_of_measure: String(
        b.unit_of_measure
      ).trim(),

      start_date: b.start_date,
      end_date: b.end_date,

      description: String(
        b.description || ""
      ).trim()
    };

    // Debugging: no credentials or secrets logged.
    console.log(
      "CREATE TARGET REQUEST:",
      payload
    );

    await perform(
      formElement,
      `${API}/targets`,
      "POST",
      "Productivity target created successfully.",
      payload
    );
  }

  // ==========================================
  // WORKER ACCOMPLISHMENT VALIDATION
  // ==========================================

  async function submitWork(formElement) {
    const b = formData(formElement);

    if (!validId(b.target_id)) {
      flash(
        "Please select a productivity target.",
        true
      );

      return;
    }

    if (!validDate(b.accomplishment_date)) {
      flash(
        "Please select a valid work date.",
        true
      );

      return;
    }

    if (!positive(b.completed_quantity)) {
      flash(
        "Completed Quantity must be greater than zero.",
        true
      );

      return;
    }

    if (
      !positive(b.work_hours) ||
      Number(b.work_hours) > 24
    ) {
      flash(
        "Work Hours must be greater than zero and not more than 24.",
        true
      );

      return;
    }

    const payload = {
      target_id: Number(b.target_id),

      accomplishment_date:
        b.accomplishment_date,

      completed_quantity: Number(
        b.completed_quantity
      ),

      work_hours: Number(b.work_hours),

      remarks: String(
        b.remarks || ""
      ).trim()
    };

    await perform(
      formElement,
      `${API}/accomplishments`,
      "POST",
      "Work submitted for verification.",
      payload
    );
  }

  // ==========================================
  // PERFORMANCE REVIEW VALIDATION
  // ==========================================

  async function submitReview(formElement) {
    const b = formData(formElement);

    if (!validId(b.worker_id)) {
      flash(
        "Please select a worker.",
        true
      );

      return;
    }

    if (
      !validDate(b.review_start_date) ||
      !validDate(b.review_end_date)
    ) {
      flash(
        "Please enter valid review dates.",
        true
      );

      return;
    }

    if (
      b.review_end_date <
      b.review_start_date
    ) {
      flash(
        "Review End Date cannot be earlier than Start Date.",
        true
      );

      return;
    }

    const score = Number(
      b.productivity_score
    );

    if (
      b.productivity_score === "" ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100
    ) {
      flash(
        "Productivity Score must be between 0 and 100.",
        true
      );

      return;
    }

    const ratings = [
      "Excellent",
      "Good",
      "Average",
      "Needs Improvement"
    ];

    if (!ratings.includes(b.performance_rating)) {
      flash(
        "Please select a valid performance rating.",
        true
      );

      return;
    }

    await perform(
      formElement,
      `${API}/reviews`,
      "POST",
      "Performance review saved successfully.",

      {
        worker_id: Number(b.worker_id),

        review_start_date:
          b.review_start_date,

        review_end_date:
          b.review_end_date,

        productivity_score: score,

        performance_rating:
          b.performance_rating,

        comments: String(
          b.comments || ""
        ).trim()
      }
    );
  }

  function editTarget(id) {
    const target = state.targets.find(
      item => Number(item.id) === Number(id)
    );

    if (!target) {
      flash("Target is no longer available.", true);
      return;
    }

    openEditModal(
      "Edit Productivity Target",
      `
        ${editInput(
          "target_name",
          "Target Name",
          "text",
          target.target_name,
          'required maxlength="150"'
        )}
        ${editInput(
          "target_quantity",
          "Target Quantity",
          "number",
          target.target_quantity,
          'required min="0.01" max="99999999.99" step="0.01"'
        )}
        ${editInput(
          "unit_of_measure",
          "Unit of Measure",
          "text",
          target.unit_of_measure,
          'required maxlength="50"'
        )}
        ${editInput(
          "start_date",
          "Start Date",
          "date",
          date(target.start_date),
          "required"
        )}
        ${editInput(
          "end_date",
          "End Date",
          "date",
          date(target.end_date),
          "required"
        )}
        ${editSelect(
          "target_status",
          "Status",
          target.target_status,
          ["Pending", "In Progress", "Completed", "Cancelled"]
        )}
        ${editTextarea(
          "description",
          "Description",
          target.description || "",
          'rows="4" maxlength="10000"'
        )}
      `,
      async values => {
        const quantity = Number(values.target_quantity);
        const name = values.target_name.trim();
        const unit = values.unit_of_measure.trim();
        const description = values.description.trim();

        if (
          !name ||
          name.length > 150 ||
          !positive(quantity) ||
          quantity > 99999999.99 ||
          !unit ||
          unit.length > 50 ||
          description.length > 10000 ||
          !validDate(values.start_date) ||
          !validDate(values.end_date) ||
          values.end_date < values.start_date
        ) {
          throw new Error("Please enter valid target details.");
        }

        await send(
          `${API}/targets/${encodeURIComponent(target.id)}`,
          "PUT",
          {
            target_name: name,
            target_quantity: quantity,
            unit_of_measure: unit,
            description,
            start_date: values.start_date,
            end_date: values.end_date,
            target_status: values.target_status
          }
        );

        notice = {
          message: "Productivity target updated successfully.",
          error: false
        };
      }
    );
  }

  function editReview(id) {
    const review = state.reviews.find(
      item => Number(item.id) === Number(id)
    );

    if (!review) {
      flash("Performance review is no longer available.", true);
      return;
    }

    openEditModal(
      "Edit Performance Review",
      `
        ${editInput(
          "review_start_date",
          "Review Start Date",
          "date",
          date(review.review_start_date),
          "required"
        )}
        ${editInput(
          "review_end_date",
          "Review End Date",
          "date",
          date(review.review_end_date),
          "required"
        )}
        ${editInput(
          "productivity_score",
          "Productivity Score (0–100)",
          "number",
          review.productivity_score,
          'required min="0" max="100" step="0.01"'
        )}
        ${editSelect(
          "performance_rating",
          "Performance Rating",
          review.performance_rating,
          ["Excellent", "Good", "Average", "Needs Improvement"]
        )}
        ${editTextarea(
          "comments",
          "Comments",
          review.comments || "",
          'rows="4" maxlength="10000"'
        )}
      `,
      async values => {
        const score = Number(values.productivity_score);

        if (
          !validDate(values.review_start_date) ||
          !validDate(values.review_end_date) ||
          values.review_end_date < values.review_start_date ||
          !Number.isFinite(score) ||
          score < 0 ||
          score > 100 ||
          ![
            "Excellent",
            "Good",
            "Average",
            "Needs Improvement"
          ].includes(values.performance_rating) ||
          values.comments.trim().length > 10000
        ) {
          throw new Error("Please enter valid performance review details.");
        }

        await send(
          `${API}/reviews/${encodeURIComponent(review.id)}`,
          "PUT",
          {
            review_start_date: values.review_start_date,
            review_end_date: values.review_end_date,
            productivity_score: score,
            performance_rating: values.performance_rating,
            comments: values.comments.trim()
          }
        );

        notice = {
          message: "Performance review updated successfully.",
          error: false
        };
      }
    );
  }

  function editWorkerAccomplishment(id) {
    const accomplishment = state.accomplishments.find(
      item => Number(item.id) === Number(id)
    );

    if (
      !accomplishment ||
      accomplishment.accomplishment_status !== "Submitted"
    ) {
      flash("Only your Submitted accomplishments can be edited.", true);
      return;
    }

    const target = state.targets.find(
      item => Number(item.id) === Number(accomplishment.target_id)
    );

    openEditModal(
      "Edit Submitted Accomplishment",
      `
        ${editInput(
          "accomplishment_date",
          "Work Date",
          "date",
          date(accomplishment.accomplishment_date),
          "required"
        )}
        ${editInput(
          "completed_quantity",
          "Completed Quantity",
          "number",
          accomplishment.completed_quantity,
          'required min="0.01" max="99999999.99" step="0.01"'
        )}
        ${editInput(
          "work_hours",
          "Hours Worked",
          "number",
          accomplishment.work_hours,
          'required min="0.01" max="24" step="0.01"'
        )}
        ${editTextarea(
          "remarks",
          "Remarks",
          accomplishment.remarks || "",
          'rows="4" maxlength="10000"'
        )}
      `,
      async values => {
        const quantity = Number(values.completed_quantity);
        const hours = Number(values.work_hours);

        if (
          !validDate(values.accomplishment_date) ||
          (target && (
            values.accomplishment_date < date(target.start_date) ||
            values.accomplishment_date > date(target.end_date)
          )) ||
          !positive(quantity) ||
          quantity > 99999999.99 ||
          !positive(hours) ||
          hours > 24 ||
          values.remarks.trim().length > 10000
        ) {
          throw new Error("Please enter valid accomplishment details.");
        }

        await send(
          `${API}/accomplishments/${encodeURIComponent(accomplishment.id)}`,
          "PUT",
          {
            accomplishment_date: values.accomplishment_date,
            completed_quantity: quantity,
            work_hours: hours,
            remarks: values.remarks.trim()
          }
        );

        notice = {
          message: "Submitted accomplishment updated successfully.",
          error: false
        };
      }
    );
  }

  function editSupervisorRemarks(id) {
    const accomplishment = state.accomplishments.find(
      item => Number(item.id) === Number(id)
    );

    if (!accomplishment) {
      flash("Accomplishment is no longer available.", true);
      return;
    }

    openEditModal(
      "Edit Verification Remarks",
      editTextarea(
        "remarks",
        "Remarks",
        accomplishment.remarks || "",
        'rows="5" maxlength="10000"'
      ),
      async values => {
        if (values.remarks.trim().length > 10000) {
          throw new Error("Verification remarks are too long.");
        }

        await send(
          `${API}/accomplishments/${encodeURIComponent(accomplishment.id)}/remarks`,
          "PUT",
          { remarks: values.remarks.trim() }
        );

        notice = {
          message: "Verification remarks updated successfully.",
          error: false
        };
      }
    );
  }

  function deleteTarget(id) {
    const target = state.targets.find(
      item => Number(item.id) === Number(id)
    );

    if (!target) {
      flash("This target is no longer available to delete.", true);
      return;
    }

    const projectName = state.projects.find(
      project => Number(project.id) === Number(target.project_id)
    )?.project_name || "—";

    api(
      `${API}/targets/${encodeURIComponent(target.id)}/delete-preview`
    ).then(preview => {
      const verifiedCount = Number(preview.verified_count) || 0;
      const detail = [
        ["Target", preview.target_name],
        ["Project", preview.project_name],
        ["Status", preview.target_status],
        ["Submitted accomplishments", Number(preview.submitted_count) || 0],
        ["Verified accomplishments", verifiedCount],
        ["Rejected accomplishments", Number(preview.rejected_count) || 0],
        ["Verified quantity removed from reports", num(preview.verified_quantity)],
        ["Verified hours removed from reports", num(preview.verified_hours)],
        ["Related notifications", Number(preview.relatedNotificationCount) || 0],
        ["Also permanently deleted", "All accomplishments linked to this target"],
        ["Preserved", "Project and task records"]
      ];

      const question = verifiedCount
        ? `This permanently deletes the target and its accomplishments. Warning: ${verifiedCount} Verified accomplishment(s), ${num(preview.verified_quantity)} units, and ${num(preview.verified_hours)} hours of historical productivity output will be removed. Are you sure you want to delete this record?`
        : "This permanently deletes the target and its related accomplishments. Are you sure you want to delete this record?";

      confirmDeleteRecord(
        "Permanently Delete Productivity Target?",
        detail,
        async () => {
          await send(
            `${API}/targets/${encodeURIComponent(target.id)}`,
            "DELETE",
            { confirmation: "PERMANENT_DELETE" }
          );

          notice = {
            message: "Productivity target and its related work records were permanently deleted.",
            error: false
          };
        },
        question
      );
    }).catch(error => {
      flash(error.message, true);
    });
  }

  function deleteWorkerProductivity(id, name) {
    api(
      `${API}/workers/${encodeURIComponent(id)}/productivity-delete-preview`
    ).then(preview => {
      const summary = preview.accomplishmentSummary || {};
      const details = [
        ["Worker", preview.worker_name || name],
        ["Worker profile status", preview.employment_status],
        ["BUILDORA account status", preview.account_status || "No linked account"],
        ["Performance reviews", Number(preview.reviewCount) || 0],
        ["Work accomplishments", Number(summary.total) || 0],
        ["Submitted", Number(summary.submitted) || 0],
        ["Verified", Number(summary.verified) || 0],
        ["Rejected", Number(summary.rejected) || 0],
        ["Verified quantity removed from reports", num(summary.verifiedQuantity)],
        ["Verified hours removed from reports", num(summary.verifiedHours)],
        ["Related notifications for this Worker", Number(preview.relatedNotificationCount) || 0],
        ["Preserved", "Worker profile, BUILDORA login account, and task assignments"]
      ];

      confirmDeleteRecord(
        "Permanently Delete Worker Productivity Records?",
        details,
        async () => {
          await send(
            `${API}/workers/${encodeURIComponent(id)}/productivity-records`,
            "DELETE",
            { confirmation: "PERMANENT_DELETE" }
          );

          notice = {
            message: `Worker productivity records were permanently deleted for ${preview.worker_name || name}. The Worker profile, account, and task assignments remain unchanged.`,
            error: false
          };
        },
        `Worker: ${preview.worker_name || name}. This will permanently delete all of this Worker's Performance Reviews and Work Accomplishments. The Worker's main BUILDORA account and Workforce profile will remain unchanged. Are you sure you want to delete this record?`
      );
    }).catch(error => {
      flash(error.message, true);
    });
  }

  function deleteReview(id) {
    const review = state.reviews.find(
      item => Number(item.id) === Number(id)
    );

    if (!review) {
      flash("Performance review is no longer available.", true);
      return;
    }

    confirmDeleteRecord(
      "Delete Performance Review",
      [
        ["Worker", review.worker_name],
        ["Review period", `${date(review.review_start_date)} to ${date(review.review_end_date)}`],
        ["Score", num(review.productivity_score)],
        ["Rating", review.performance_rating],
        ["Comments", review.comments || "—"],
        ["Audit", "A copy of this review will be retained in the audit history."]
      ],
      async () => {
        await api(
          `${API}/reviews/${encodeURIComponent(review.id)}`,
          { method: "DELETE" }
        );

        notice = {
          message: "Performance review deleted.",
          error: false
        };
      }
    );
  }

  function deleteWorkerAccomplishment(id) {
    const accomplishment = state.accomplishments.find(
      item => Number(item.id) === Number(id)
    );

    if (
      !accomplishment ||
      accomplishment.accomplishment_status !== "Submitted"
    ) {
      flash(
        "Only your Submitted accomplishments can be withdrawn.",
        true
      );
      return;
    }

    confirmDeleteRecord(
      "Withdraw Submitted Accomplishment",
      [
        ["Target", accomplishment.target_name],
        ["Work date", date(accomplishment.accomplishment_date)],
        ["Quantity", num(accomplishment.completed_quantity)],
        ["Hours", num(accomplishment.work_hours)],
        ["Status", accomplishment.accomplishment_status],
        ["Remarks", accomplishment.remarks || "—"],
        ["Audit", "The submission details will remain in the audit history."]
      ],
      async () => {
        await api(
          `${API}/accomplishments/${encodeURIComponent(accomplishment.id)}`,
          { method: "DELETE" }
        );

        notice = {
          message: "Submitted accomplishment withdrawn.",
          error: false
        };
      }
    );
  }

  function deleteSupervisorRemarks(id) {
    const accomplishment = state.accomplishments.find(
      item => Number(item.id) === Number(id)
    );

    if (
      !accomplishment ||
      accomplishment.accomplishment_status !== "Submitted" ||
      !accomplishment.can_delete_remarks
    ) {
      flash(
        "Only your own remarks on an unfinalized accomplishment can be removed.",
        true
      );
      return;
    }

    confirmDeleteRecord(
      "Remove Verification Remarks",
      [
        ["Worker", accomplishment.worker_name],
        ["Target", accomplishment.target_name],
        ["Status", accomplishment.accomplishment_status],
        ["Current remarks", accomplishment.remarks],
        ["Action", "The previous remarks will be restored and the removal audited."]
      ],
      async () => {
        await api(
          `${API}/accomplishments/${encodeURIComponent(accomplishment.id)}/remarks`,
          { method: "DELETE" }
        );

        notice = {
          message: "Your verification remarks were removed.",
          error: false
        };
      }
    );
  }

  // ==========================================
  // ROW ACTION BUTTONS (TABLES + PAGINATION)
  // ==========================================

  function bindActions(scope = document) {
    // TABLE PAGINATION

    scope.querySelectorAll("[data-page-key]")
      .forEach(button => button.addEventListener(
        "click",
        () => changeTablePage(
          button.dataset.pageKey,
          Number(button.dataset.pageStep)
        )
      ));

    // ======================================
    // UPDATE TARGET STATUS
    // ======================================

    scope.querySelectorAll(".targetStatus")
      .forEach(element => {
        element.addEventListener(
          "change",
          async () => {
            const previous =
              element.dataset.previous;

            element.disabled = true;

            try {
              await send(
                `${API}/targets/${
                  encodeURIComponent(element.dataset.id)
                }`,
                "PUT",

                {
                  target_status:
                    element.value
                }
              );

              notice = {
                message:
                  "Target status updated successfully.",
                error: false
              };

              await load();

            } catch (error) {
              element.value = previous;

              flash(
                error.message,
                true
              );

            } finally {
              if (element.isConnected) {
                element.disabled = false;
              }
            }
          }
        );
      });

    // ======================================
    // VERIFY / REJECT WORK
    // ======================================

    scope.querySelectorAll(".verify")
      .forEach(button => {
        button.addEventListener(
          "click",
          async () => {
            const status =
              button.dataset.status;

            const id =
              button.dataset.id;

            const remarks = window.prompt(
              status === "Rejected"
                ? "Enter rejection reason:"
                : "Enter verification remarks (optional):"
            );

            if (remarks === null) {
              return;
            }

            if (
              status === "Rejected" &&
              !remarks.trim()
            ) {
              flash(
                "Rejection reason is required.",
                true
              );

              return;
            }

            button.disabled = true;

            try {
              await send(
                `${API}/accomplishments/${
                  encodeURIComponent(id)
                }/verify`,
                "PUT",

                {
                  status,
                  remarks: remarks.trim()
                }
              );

              notice = {
                message:
                  `Accomplishment ${status.toLowerCase()} successfully.`,
                error: false
              };

              await load();

            } catch (error) {
              flash(
                error.message,
                true
              );

            } finally {
              if (button.isConnected) {
                button.disabled = false;
              }
            }
          }
        );
      });

    scope.querySelectorAll(".targetEdit")
      .forEach(button => button.addEventListener(
        "click",
        () => editTarget(button.dataset.id)
      ));

    scope.querySelectorAll(".reviewEdit")
      .forEach(button => button.addEventListener(
        "click",
        () => editReview(button.dataset.id)
      ));

    scope.querySelectorAll(".workerAccomplishmentEdit")
      .forEach(button => button.addEventListener(
        "click",
        () => editWorkerAccomplishment(button.dataset.id)
      ));

    scope.querySelectorAll(".supervisorRemarksEdit")
      .forEach(button => button.addEventListener(
        "click",
        () => editSupervisorRemarks(button.dataset.id)
      ));

    scope.querySelectorAll(".targetDelete")
      .forEach(button => button.addEventListener(
        "click",
        () => deleteTarget(button.dataset.id)
      ));

    scope.querySelectorAll(".reviewDelete")
      .forEach(button => button.addEventListener(
        "click",
        () => deleteReview(button.dataset.id)
      ));

    scope.querySelectorAll(".workerProductivityDelete")
      .forEach(button => button.addEventListener(
        "click",
        () => deleteWorkerProductivity(
          button.dataset.workerId,
          button.dataset.workerName
        )
      ));

    scope.querySelectorAll(".workerAccomplishmentDelete")
      .forEach(button => button.addEventListener(
        "click",
        () => deleteWorkerAccomplishment(button.dataset.id)
      ));

    scope.querySelectorAll(".supervisorRemarksDelete")
      .forEach(button => button.addEventListener(
        "click",
        () => deleteSupervisorRemarks(button.dataset.id)
      ));
  }

  // ==========================================
  // FORM EVENT HANDLERS
  // ==========================================

  function attachEvents() {
    // CREATE TARGET

    const targetForm = $("targetForm");

    if (targetForm) {
      const projectSelect =
        targetForm.elements.namedItem(
          "project_id"
        );

      const taskSelect = $("taskSelect");

      const refreshTasks = () => {
        const projectId = Number(
          projectSelect.value
        );

        const matching = state.tasks.filter(
          task =>
            Number(task.project_id) === projectId
        );

        taskSelect.innerHTML = `
          <option value="">
            No specific task
          </option>

          ${matching.map(task => `
            <option value="${esc(task.id)}">
              ${esc(task.task_name)}
            </option>
          `).join("")}
        `;
      };

      projectSelect.addEventListener(
        "change",
        refreshTasks
      );

      refreshTasks();

      targetForm.addEventListener(
        "submit",
        async event => {
          event.preventDefault();

          await submitTarget(targetForm);
        }
      );
    }

    // PERFORMANCE REVIEW

    $("reviewForm")?.addEventListener(
      "submit",
      async event => {
        event.preventDefault();

        await submitReview(
          event.currentTarget
        );
      }
    );

    // WORKER SUBMISSION

    $("accomplishmentForm")?.addEventListener(
      "submit",
      async event => {
        event.preventDefault();

        await submitWork(
          event.currentTarget
        );
      }
    );

    // TABLE BUTTONS AND PAGINATION

    bindActions(document);

    installNav();
  }

  // ==========================================
  // SUBMIT DATA TO EXISTING API
  // ==========================================

  async function perform(
    formElement,
    path,
    method,
    message,
    payload
  ) {
    const button = formElement.querySelector(
      '[type="submit"]'
    );

    if (button) {
      button.disabled = true;
    }

    try {
      await send(
        path,
        method,
        payload
      );

      notice = {
        message,
        error: false
      };

      await load();

    } catch (error) {
      console.error(
        "BUILDORA FORM ERROR:",
        error
      );

      flash(
        error.message,
        true
      );

    } finally {
      if (button?.isConnected) {
        button.disabled = false;
      }
    }
  }

  // ==========================================
  // LOAD DASHBOARD
  // ==========================================

  async function load() {
    if (!root || loading) {
      return;
    }

    loading = true;

    try {
      const data = await api(
        `${API}/dashboard`
      );

      state = normalize(data);

      switch (ROLE) {
        case "manager":
          root.innerHTML =
            renderManager();
          break;

        case "supervisor":
          root.innerHTML =
            renderSupervisor();
          break;

        case "worker":
          root.innerHTML =
            renderWorker();
          break;

        default:
          root.innerHTML = empty(
            "Invalid dashboard role."
          );
      }

      attachEvents();

      if (notice) {
        const saved = notice;

        notice = null;

        flash(
          saved.message,
          saved.error
        );
      }

    } catch (error) {
      console.error(
        "BUILDORA DASHBOARD ERROR:",
        error
      );

      root.innerHTML = `
        <div class="feedback error">

          <strong>
            Dashboard Data Unavailable
          </strong>

          <p>${esc(error.message)}</p>

          <p>
            Check the XianFire terminal
            for database errors.
          </p>

          <button
            type="button"
            class="btn danger"
            id="retry"
          >
            Try Again
          </button>

        </div>
      `;

      $("retry")?.addEventListener(
        "click",
        load
      );

    } finally {
      loading = false;
    }
  }

  // ==========================================
  // PERSISTENT NOTIFICATIONS (RIGHT SIDE PANEL)
  // ==========================================

  let notificationTimer = null;
  let notificationOffset = 0;
  const notificationPageSize = 5;

  function notificationTime(value) {
    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
      ? ""
      : parsed.toLocaleString();
  }

  function notificationItem(item) {
    const read = Boolean(item.read_at);

    return `
      <article class="notification-item ${read ? "is-read" : "is-unread"}">
        <div class="notification-copy">
          <strong>${esc(item.title)}</strong>
          <p>${esc(item.message)}</p>
          <time datetime="${esc(item.created_at)}">
            ${esc(notificationTime(item.created_at))}
          </time>
        </div>
        ${read
          ? `<span class="notification-read-label">Read</span>`
          : `
            <button
              type="button"
              class="notification-mark-read"
              data-recipient-id="${esc(item.recipient_id)}"
            >
              Mark as Read
            </button>
          `
        }
      </article>
    `;
  }

  function notificationListMarkup(items) {
    return items.length
      ? items.map(notificationItem).join("")
      : `<div class="notification-empty">You have no notifications.</div>`;
  }

  function updateNotificationBadge(count) {
    const badge = $("notificationCount");

    if (!badge) return;

    const unreadCount = Number(count) || 0;
    badge.hidden = unreadCount === 0;
    badge.textContent = unreadCount > 99
      ? "99+"
      : String(unreadCount);

    $("notificationToggle")?.setAttribute(
      "aria-label",
      unreadCount
        ? `Notifications, ${unreadCount} unread`
        : "Notifications"
    );
  }

  async function fetchNotificationPage(limit, offset) {
    const result = await api(
      `${API}/notifications?limit=${limit}&offset=${offset}`
    );

    updateNotificationBadge(result.unreadCount);

    return result;
  }

  function renderNotificationPager(total) {
    const pageCount = Math.max(
      1,
      Math.ceil(total / notificationPageSize)
    );

    const page = Math.floor(
      notificationOffset / notificationPageSize
    ) + 1;

    const status = $("notificationPageStatus");
    const previous = $("notificationPrevious");
    const next = $("notificationNext");
    const pager = $("notificationPager");

    if (status) {
      status.textContent = `Page ${page} of ${pageCount}`;
    }

    if (previous) {
      previous.disabled = notificationOffset <= 0;
    }

    if (next) {
      next.disabled =
        notificationOffset + notificationPageSize >= total;
    }

    if (pager) {
      pager.hidden = total <= notificationPageSize;
    }
  }

  async function refreshNotifications() {
    try {
      let result = await fetchNotificationPage(
        notificationPageSize,
        notificationOffset
      );

      const total = Number(result.total) || 0;

      // If the current page no longer exists, go back to the last one
      if (notificationOffset > 0 && notificationOffset >= total) {
        notificationOffset = Math.max(
          0,
          (Math.ceil(total / notificationPageSize) - 1) *
            notificationPageSize
        );

        result = await fetchNotificationPage(
          notificationPageSize,
          notificationOffset
        );
      }

      const list = $("notificationList");

      if (list) {
        list.innerHTML = notificationListMarkup(
          result.notifications || []
        );
      }

      renderNotificationPager(Number(result.total) || 0);
    } catch (error) {
      if (error.message === "Please log in.") {
        stopNotificationPolling();
        window.location.assign("/login");
        return;
      }

      console.error("BUILDORA NOTIFICATIONS:", error);
    }
  }

  function installNotificationStyles() {
    if ($("buildoraNotificationStyles")) {
      return;
    }

    const style = document.createElement("style");

    style.id = "buildoraNotificationStyles";

    style.textContent = `
      .top-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-left: auto;
      }

      #notificationBackdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.35);
        z-index: 900;
      }

      #notificationBackdrop[hidden] {
        display: none !important;
      }

      #notificationPanel {
        position: fixed !important;
        top: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        left: auto !important;
        width: min(400px, 100vw) !important;
        max-width: 100vw !important;
        height: 100vh !important;
        max-height: none !important;
        margin: 0 !important;
        border-radius: 0 !important;
        background: #fff;
        color: #1a1a1a;
        box-shadow: -8px 0 24px rgba(0, 0, 0, 0.25);
        z-index: 1000;
        flex-direction: column;
      }

      #notificationPanel[hidden] {
        display: none !important;
      }

      #notificationPanel:not([hidden]) {
        display: flex !important;
      }

      #notificationPanel .notification-panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 16px;
      }

      #notificationPanel .notification-panel-actions {
        display: flex;
        align-items: center;
        gap: 14px;
      }

      #notificationPanel .notification-list {
        flex: 1;
        overflow-y: auto;
        max-height: none !important;
      }

      .notification-pager {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 12px 16px;
        border-top: 1px solid rgba(0, 0, 0, 0.12);
      }

      .notification-pager[hidden] {
        display: none !important;
      }

      .notification-pager .btn[disabled] {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `;

    document.head.append(style);
  }

  function setNotificationPanel(open) {
    const panel = $("notificationPanel");
    const toggle = $("notificationToggle");
    const backdrop = $("notificationBackdrop");

    if (!panel || !toggle) return;

    panel.hidden = !open;

    if (backdrop) {
      backdrop.hidden = !open;
    }

    toggle.setAttribute("aria-expanded", String(open));
  }

  async function markNotificationAsRead(button) {
    button.disabled = true;

    try {
      await send(
        `${API}/notifications/${encodeURIComponent(button.dataset.recipientId)}/read`,
        "POST",
        {}
      );

      await refreshNotifications();
    } catch (error) {
      button.disabled = false;
      console.error("BUILDORA NOTIFICATIONS:", error);
      flash(error.message, true);
    }
  }

  function installNotificationControl() {
    const logout = $("logout");

    if (!logout || $("notificationControl")) return;

    installNotificationStyles();

    // Bell button (top right, beside Logout)
    const control = document.createElement("div");
    control.id = "notificationControl";
    control.className = "notification-control";
    control.innerHTML = `
      <button
        type="button"
        id="notificationToggle"
        class="notification-toggle"
        aria-haspopup="true"
        aria-expanded="false"
        aria-controls="notificationPanel"
        aria-label="Notifications"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path>
          <path d="M10 21h4"></path>
        </svg>
        <span id="notificationCount" class="notification-count" hidden></span>
      </button>
    `;

    // Keep the bell and Logout together on the right side
    const actions = document.createElement("div");
    actions.className = "top-actions";
    logout.parentNode.insertBefore(actions, logout);
    actions.append(control, logout);

    // Dim background behind the side panel
    const backdrop = document.createElement("div");
    backdrop.id = "notificationBackdrop";
    backdrop.hidden = true;
    document.body.append(backdrop);

    // Notification side panel (slides in on the right)
    const panel = document.createElement("section");
    panel.id = "notificationPanel";
    panel.className = "notification-panel";
    panel.setAttribute("aria-label", "Notifications");
    panel.hidden = true;
    panel.innerHTML = `
      <div class="notification-panel-header">
        <strong>Notifications</strong>
        <div class="notification-panel-actions">
          <button
            type="button"
            id="notificationReadAll"
            class="notification-text-button"
          >
            Mark All as Read
          </button>
          <button
            type="button"
            id="notificationClose"
            class="notification-text-button"
            aria-label="Close notifications"
          >
            Close
          </button>
        </div>
      </div>

      <div
        id="notificationList"
        class="notification-list"
        aria-live="polite"
      >
        <div class="notification-empty">Loading notifications...</div>
      </div>

      <div id="notificationPager" class="notification-pager" hidden>
        <button
          type="button"
          id="notificationPrevious"
          class="btn alt btn-small"
        >
          Previous
        </button>
        <span id="notificationPageStatus"></span>
        <button
          type="button"
          id="notificationNext"
          class="btn alt btn-small"
        >
          Next
        </button>
      </div>
    `;
    document.body.append(panel);

    const toggle = $("notificationToggle");

    toggle.addEventListener("click", async () => {
      const open = panel.hidden;

      setNotificationPanel(open);

      if (open) {
        notificationOffset = 0;
        await refreshNotifications();
      }
    });

    $("notificationClose").addEventListener(
      "click",
      () => setNotificationPanel(false)
    );

    backdrop.addEventListener(
      "click",
      () => setNotificationPanel(false)
    );

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !panel.hidden) {
        setNotificationPanel(false);
      }
    });

    $("notificationReadAll").addEventListener(
      "click",
      async () => {
        try {
          await send(`${API}/notifications/read-all`, "POST", {});
          await refreshNotifications();
        } catch (error) {
          console.error("BUILDORA NOTIFICATIONS:", error);
          flash(error.message, true);
        }
      }
    );

    $("notificationPrevious").addEventListener(
      "click",
      async () => {
        notificationOffset = Math.max(
          0,
          notificationOffset - notificationPageSize
        );

        await refreshNotifications();
      }
    );

    $("notificationNext").addEventListener(
      "click",
      async () => {
        notificationOffset += notificationPageSize;

        await refreshNotifications();
      }
    );

    panel.addEventListener("click", event => {
      const button = event.target.closest("[data-recipient-id]");

      if (!button) return;

      markNotificationAsRead(button);
    });

    refreshNotifications();
    startNotificationPolling();
  }

  function startNotificationPolling() {
    if (notificationTimer !== null) return;

    notificationTimer = window.setInterval(
      refreshNotifications,
      20000
    );
  }

  function stopNotificationPolling() {
    if (notificationTimer === null) return;

    window.clearInterval(notificationTimer);
    notificationTimer = null;
  }

  window.addEventListener(
    "pagehide",
    stopNotificationPolling,
    { once: true }
  );

  // ==========================================
  // LOGOUT
  // ==========================================

  function confirmLogout() {
    return new Promise(resolve => {
      let dialog = $("logoutConfirmDialog");

      if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.id = "logoutConfirmDialog";
        dialog.className = "record-edit-dialog";
        document.body.append(dialog);
      }

      if (dialog.open) {
        resolve(false);
        return;
      }

      dialog.innerHTML = `
        <form class="record-edit-form">
          <div class="space-between">
            <h2>Log Out</h2>
          </div>

          <p class="delete-confirmation">
            Are you sure you want to log out?
          </p>

          <div class="record-edit-actions">
            <button
              type="button"
              class="btn alt"
              data-logout-cancel
            >
              Cancel
            </button>
            <button type="submit" class="btn yellow">
              Yes, Log Out
            </button>
          </div>
        </form>
      `;

      let confirmed = false;

      dialog.querySelector("[data-logout-cancel]")
        .addEventListener("click", () => dialog.close());

      dialog.querySelector("form")
        .addEventListener("submit", event => {
          event.preventDefault();
          confirmed = true;
          dialog.close();
        });

      dialog.addEventListener(
        "close",
        () => resolve(confirmed),
        { once: true }
      );

      dialog.showModal();
    });
  }

  $("logout")?.addEventListener(
    "click",
    async () => {
      const confirmed = await confirmLogout();

      if (!confirmed) {
        return;
      }

      stopNotificationPolling();

      try {
        const response = await fetch(
          "/logout",
          {
            method: "POST",
            credentials: "same-origin"
          }
        );

        if (!response.ok) {
          throw new Error(
            "Unable to log out."
          );
        }

        window.location.assign(
          "/login"
        );

      } catch (error) {
        startNotificationPolling();
        window.alert(
          error.message
        );
      }
    }
  );

  // ==========================================
  // INITIALIZE APPLICATION
  // ==========================================

  if (root) {
    installPagerStyles();
    installNotificationControl();

    root.innerHTML = `
      <section class="panel">
        Loading BUILDORA dashboard...
      </section>
    `;

    load();
  }

})();