import {
  rows,
  one,
  run,
  insert,
  atomic,
  createCoded,
  audit,
  today,
  fmtCode
} from "../../models/project-resource/database.js";

import {
  HttpError,
  check,
  id,
  text,
  optional,
  choice,
  money,
  percent,
  ymd,
  dateOrder,
  limitFields,
  ok
} from "./helpers.js";

import {
  scopeIds,
  requireProject
} from "../../middleware/role.js";

const PROJECT_STATUSES = [
  "Planning", "Ongoing", "On Hold",
  "Completed", "Cancelled"
];

const TASK_STATUSES = [
  "Pending", "In Progress", "Completed",
  "On Hold", "Cancelled"
];

const MILESTONE_STATUSES = [
  "Pending", "In Progress", "Completed",
  "Delayed", "Cancelled"
];

const PRIORITIES = ["Low", "Medium", "High", "Critical"];

const CATEGORIES = [
  "Materials", "Labor", "Equipment",
  "Transportation", "Utilities", "Other"
];

function found(value, name = "Record") {
  if (!value) {
    throw new HttpError(404, `${name} not found.`);
  }
  return value;
}

async function scoped(req, query, params = {}) {
  const ids = await scopeIds(req);

  if (ids !== null && ids.length === 0) {
    return [];
  }

  const condition =
    ids === null ? "" : " AND p.id IN (:ids)";

  return rows(
    `${query}
     AND p.project_status <> 'Cancelled'
     ${condition}
     ORDER BY p.id DESC`,
    ids === null ? params : { ...params, ids }
  );
}

async function updateFields(table, recordId, payload) {
  const fields = Object.keys(payload);

  check(fields.length > 0, "No fields provided.");

  await run(
    `UPDATE ${table}
     SET ${fields.map(key => `\`${key}\` = :${key}`).join(", ")}
     WHERE id = :id`,
    { ...payload, id: recordId }
  );
}

async function taskRecord(taskId) {
  return found(
    await one(
      `SELECT * FROM project_tasks WHERE id = :id`,
      { id: taskId }
    ),
    "Task"
  );
}

// PROJECTS

export async function getProjects(req, res) {
  return ok(
    res,
    await scoped(req, "SELECT p.* FROM projects p WHERE 1=1")
  );
}


export async function nextProjectCode(req, res) {
  const result = await one(`
    SELECT GREATEST(
      COALESCE(MAX(id), 0) + 1,
      COALESCE(
        (
          SELECT AUTO_INCREMENT
          FROM information_schema.TABLES
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'projects'
        ),
        1
      )
    ) AS next_id
    FROM projects
  `);

  check(result?.next_id, "Unable to generate project code.", 500);

  return ok(res, {
    project_code: fmtCode("BLD", result.next_id),
    provisional: true
  });
}


export async function getProject(req, res) {
  const projectId = id(req.params.id);

  await requireProject(req, projectId);

  const project = found(
    await one(
      "SELECT * FROM projects WHERE id = :id",
      { id: projectId }
    ),
    "Project"
  );

  project.tasks = await rows(
    "SELECT * FROM project_tasks WHERE project_id = :id",
    { id: projectId }
  );

  project.milestones = await rows(
    "SELECT * FROM project_milestones WHERE project_id = :id",
    { id: projectId }
  );

  project.supervisors = await rows(
    `SELECT u.id, u.name, ps.assignment_status
     FROM project_supervisors ps
     JOIN users u ON u.id = ps.supervisor_id
     WHERE ps.project_id = :id`,
    { id: projectId }
  );

  return ok(res, project);
}

export async function createProject(req, res) {
  const b = req.body;

  const start = ymd(b.start_date, "Start date");
  const end = ymd(b.expected_end_date, "End date");

  dateOrder(start, end);

  const payload = {
    project_name: text(b.project_name, "Project name", 3, 150),
    client_name: optional(b.client_name, 150),
    location: optional(b.location, 255),
    description: optional(b.description),
    start_date: start,
    expected_end_date: end,
    project_manager_id: req.user.id
  };

  const created = await atomic(async tx => {
    const project = await createCoded(
      "projects",
      "project_code",
      "BLD",
      payload,
      tx
    );

    await audit(
      req.user.id,
      "project.create",
      project.id,
      project.project_code,
      tx
    );

    return project;
  });

  return ok(res, created, 201);
}

export async function updateProject(req, res) {
  const projectId = id(req.params.id);

  await requireProject(req, projectId, true);

  const old = found(
    await one(
      "SELECT * FROM projects WHERE id = :id",
      { id: projectId }
    ),
    "Project"
  );

  const data = limitFields(req.body, [
    "project_name",
    "client_name",
    "location",
    "description",
    "start_date",
    "expected_end_date",
    "project_status"
  ]);

  if (data.project_name !== undefined) {
    data.project_name = text(
      data.project_name, "Project name", 3, 150
    );
  }

  for (const key of ["client_name", "location", "description"]) {
    if (data[key] !== undefined) {
      data[key] = optional(
        data[key],
        key === "description" ? 2000 : 255
      );
    }
  }

  if (data.start_date !== undefined) {
    data.start_date = ymd(data.start_date);
  }

  if (data.expected_end_date !== undefined) {
    data.expected_end_date = ymd(data.expected_end_date);
  }

  dateOrder(
    data.start_date || old.start_date,
    data.expected_end_date || old.expected_end_date
  );

  if (data.project_status !== undefined) {
    data.project_status = choice(
      data.project_status,
      PROJECT_STATUSES,
      "Project status"
    );
  }

  await updateFields("projects", projectId, data);

  await audit(
    req.user.id,
    "project.update",
    projectId,
    "Project details updated"
  );

  return ok(
    res,
    await one(
      "SELECT * FROM projects WHERE id = :id",
      { id: projectId }
    )
  );
}

export async function deleteProject(req, res) {
  const projectId = id(req.params.id);

  await requireProject(req, projectId, true);

  const project = found(
    await one(
      "SELECT * FROM projects WHERE id = :id",
      { id: projectId }
    ),
    "Project"
  );

  check(
    project.project_status === "Planning",
    "Only planning projects can be archived.",
    409
  );

  await atomic(async tx => {
    await run(
      `UPDATE projects
       SET project_status = 'Cancelled'
       WHERE id = :id`,
      { id: projectId },
      tx
    );

    await audit(
      req.user.id,
      "project.delete",
      projectId,
      project.project_code,
      tx
    );
  });

  return ok(res, { id: projectId, archived: true });
}

// PROJECT SUPERVISORS

export async function supervisorUsers(req, res) {
  return ok(
    res,
    await rows(
      `SELECT DISTINCT u.id, u.name, u.email
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.role_name = 'Site Supervisor'
       ORDER BY u.name`
    )
  );
}

export async function assignSupervisor(req, res) {
  const projectId = id(req.params.id);
  const supervisorId = id(req.body.supervisor_id);

  await requireProject(req, projectId, true);

  const user = await one(
    `SELECT u.id
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE u.id = :id
       AND r.role_name = 'Site Supervisor'`,
    { id: supervisorId }
  );

  check(user, "User is not a Site Supervisor.");

  const existing = await one(
    `SELECT id FROM project_supervisors
     WHERE project_id = :project
       AND supervisor_id = :supervisor`,
    {
      project: projectId,
      supervisor: supervisorId
    }
  );

  if (existing) {
    await run(
      `UPDATE project_supervisors
       SET assignment_status = 'Active',
           assigned_date = :date,
           end_date = NULL
       WHERE id = :id`,
      { id: existing.id, date: today() }
    );
  } else {
    await insert(
      `INSERT INTO project_supervisors
       (project_id, supervisor_id, assigned_date)
       VALUES (:project, :supervisor, :date)`,
      {
        project: projectId,
        supervisor: supervisorId,
        date: today()
      }
    );
  }

  await audit(
    req.user.id,
    "supervisor.assign",
    projectId,
    `Supervisor #${supervisorId}`
  );

  return ok(res, {
    project_id: projectId,
    supervisor_id: supervisorId
  });
}

// PROJECT TASKS

export async function getTasks(req, res) {
  return ok(
    res,
    await scoped(
      req,
      `SELECT t.*
       FROM project_tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE 1=1
         AND t.task_status <> 'Cancelled'`
    )
  );
}

export async function createTask(req, res) {
  const b = req.body;
  const projectId = id(b.project_id);

  await requireProject(req, projectId, true);

  const start = ymd(b.start_date);
  const end = ymd(b.due_date);

  dateOrder(start, end);

  const milestoneId = b.milestone_id
    ? id(b.milestone_id)
    : null;

  if (milestoneId) {
    check(
      await one(
        `SELECT id FROM project_milestones
         WHERE id = :milestone
           AND project_id = :project`,
        {
          milestone: milestoneId,
          project: projectId
        }
      ),
      "Milestone does not belong to this project."
    );
  }

  const payload = {
    project_id: projectId,
    milestone_id: milestoneId,
    created_by: req.user.id,
    task_name: text(b.task_name, "Task name", 3, 150),
    task_description: optional(b.task_description),
    start_date: start,
    due_date: end,
    priority: choice(
      b.priority || "Medium",
      PRIORITIES,
      "Priority"
    )
  };

  const taskId = await insert(
    `INSERT INTO project_tasks
     (
       project_id, milestone_id, created_by,
       task_name, task_description,
       start_date, due_date, priority
     )
     VALUES
     (
       :project_id, :milestone_id, :created_by,
       :task_name, :task_description,
       :start_date, :due_date, :priority
     )`,
    payload
  );

  await audit(
    req.user.id,
    "task.create",
    taskId,
    payload.task_name
  );

  return ok(
    res,
    await taskRecord(taskId),
    201
  );
}

export async function updateTask(req, res) {
  const taskId = id(req.params.id);
  const task = await taskRecord(taskId);

  await requireProject(req, task.project_id, true);

  const data = limitFields(req.body, [
    "task_name",
    "task_description",
    "start_date",
    "due_date",
    "priority",
    "task_status"
  ]);

  if (data.task_name !== undefined) {
    data.task_name = text(
      data.task_name, "Task name", 3, 150
    );
  }

  if (data.task_description !== undefined) {
    data.task_description = optional(data.task_description);
  }

  if (data.start_date !== undefined) {
    data.start_date = ymd(data.start_date);
  }

  if (data.due_date !== undefined) {
    data.due_date = ymd(data.due_date);
  }

  dateOrder(
    data.start_date || task.start_date,
    data.due_date || task.due_date
  );

  if (data.priority !== undefined) {
    data.priority = choice(
      data.priority,
      PRIORITIES,
      "Priority"
    );
  }

  if (data.task_status !== undefined) {
    data.task_status = choice(
      data.task_status,
      TASK_STATUSES,
      "Task status"
    );
  }

  await updateFields("project_tasks", taskId, data);

  await audit(
    req.user.id,
    "task.update",
    taskId,
    "Task updated"
  );

  return ok(res, await taskRecord(taskId));
}

export async function deleteTask(req, res) {
  const taskId = id(req.params.id);
  const task = await taskRecord(taskId);

  await requireProject(req, task.project_id, true);

  check(
    task.task_status === "Pending" &&
    Number(task.progress_percentage) === 0,
    "Only untouched pending tasks can be archived.",
    409
  );

  await atomic(async tx => {
    await run(
      `UPDATE project_tasks
       SET task_status = 'Cancelled'
       WHERE id = :id`,
      { id: taskId },
      tx
    );

    await audit(
      req.user.id,
      "task.delete",
      taskId,
      task.task_name,
      tx
    );
  });

  return ok(res, { id: taskId, archived: true });
}

// WORKER ASSIGNMENTS

export async function workerUsers(req, res) {
  const ids = await scopeIds(req);

  if (ids !== null && !ids.length) {
    return ok(res, []);
  }

  const sql = `
    SELECT DISTINCT
      w.id, w.first_name, w.last_name,
      w.worker_code, w.employment_status
    FROM workers w
    ${
      ids === null
        ? ""
        : "JOIN worker_assignments wa ON wa.worker_id = w.id"
    }
    WHERE w.employment_status = 'Active'
    ${
      ids === null
        ? ""
        : "AND wa.project_id IN (:ids)"
    }
    ORDER BY w.first_name, w.last_name
  `;

  return ok(
    res,
    await rows(
      sql,
      ids === null ? {} : { ids }
    )
  );
}

export async function assignWorker(req, res) {
  const taskId = id(req.params.id);
  const workerId = id(req.body.worker_id);
  const task = await taskRecord(taskId);

  await requireProject(req, task.project_id);

  const worker = await one(
    `SELECT w.id
     FROM workers w
     JOIN worker_assignments wa ON wa.worker_id = w.id
     WHERE w.id = :worker
       AND wa.project_id = :project
       AND w.employment_status = 'Active'
       AND wa.assignment_status IN ('Assigned', 'In Progress')`,
    {
      worker: workerId,
      project: task.project_id
    }
  );

  check(
    worker,
    "Worker must first be assigned to this project in Workforce.",
    409
  );

  const existing = await one(
    `SELECT id FROM task_assignments
     WHERE task_id = :task
       AND worker_id = :worker
       AND assignment_status != 'Removed'`,
    {
      task: taskId,
      worker: workerId
    }
  );

  check(!existing, "Worker is already assigned.", 409);

  const assignmentId = await insert(
    `INSERT INTO task_assignments
     (task_id, worker_id, assigned_by, assigned_date)
     VALUES (:task, :worker, :user, :date)`,
    {
      task: taskId,
      worker: workerId,
      user: req.user.id,
      date: today()
    }
  );

  await audit(
    req.user.id,
    "task.worker.assign",
    taskId,
    `Worker #${workerId}`
  );

  return ok(res, {
    id: assignmentId,
    task_id: taskId,
    worker_id: workerId
  }, 201);
}

// DAILY PROGRESS

export async function updateProgress(req, res) {
  const taskId = id(req.params.id);
  const task = await taskRecord(taskId);

  await requireProject(req, task.project_id);

  check(
    !["Completed", "Cancelled"].includes(task.task_status),
    "Task is already completed or cancelled.",
    409
  );

  const value = percent(req.body.progress_percentage);

  const description = text(
    req.body.update_description,
    "Progress description",
    3,
    2000
  );

  const status =
    value === 100 ? "Completed" :
    value === 0 ? "Pending" :
    "In Progress";

  const result = await atomic(async tx => {
    await run(
      `UPDATE project_tasks
       SET progress_percentage = :progress,
           task_status = :status
       WHERE id = :id`,
      {
        id: taskId,
        progress: value,
        status
      },
      tx
    );

    const updateId = await insert(
      `INSERT INTO task_updates
       (
         task_id, updated_by, progress_percentage,
         update_description, remarks
       )
       VALUES
       (
         :task, :user, :progress,
         :description, :remarks
       )`,
      {
        task: taskId,
        user: req.user.id,
        progress: value,
        description,
        remarks: optional(req.body.remarks)
      },
      tx
    );

    await audit(
      req.user.id,
      "task.progress",
      taskId,
      `Progress ${value}%`,
      tx
    );

    return {
      id: updateId,
      task_id: taskId,
      progress_percentage: value,
      task_status: status
    };
  });

  return ok(res, result);
}

export async function getDailyProgress(req, res) {
  return ok(
    res,
    await scoped(
      req,
      `SELECT u.*, t.task_name, t.project_id
       FROM task_updates u
       JOIN project_tasks t ON t.id = u.task_id
       JOIN projects p ON p.id = t.project_id
       WHERE 1=1
         AND t.task_status <> 'Cancelled'`
    )
  );
}

// MILESTONES

export async function getMilestones(req, res) {
  return ok(
    res,
    await scoped(
      req,
      `SELECT m.*
       FROM project_milestones m
       JOIN projects p ON p.id = m.project_id
       WHERE 1=1
         AND m.milestone_status <> 'Cancelled'`
    )
  );
}

export async function createMilestone(req, res) {
  const projectId = id(req.body.project_id);

  await requireProject(req, projectId, true);

  const data = {
    project_id: projectId,
    milestone_name: text(
      req.body.milestone_name,
      "Milestone name",
      3,
      150
    ),
    target_date: ymd(req.body.target_date),
    description: optional(req.body.description)
  };

  const milestoneId = await insert(
    `INSERT INTO project_milestones
     (project_id, milestone_name, target_date, description)
     VALUES
     (:project_id, :milestone_name, :target_date, :description)`,
    data
  );

  await audit(
    req.user.id,
    "milestone.create",
    milestoneId,
    data.milestone_name
  );

  return ok(
    res,
    await one(
      "SELECT * FROM project_milestones WHERE id = :id",
      { id: milestoneId }
    ),
    201
  );
}

export async function updateMilestone(req, res) {
  const milestoneId = id(req.params.id);

  const milestone = found(
    await one(
      "SELECT * FROM project_milestones WHERE id = :id",
      { id: milestoneId }
    ),
    "Milestone"
  );

  await requireProject(req, milestone.project_id, true);

  const data = limitFields(req.body, [
    "milestone_name",
    "description",
    "target_date",
    "milestone_status",
    "progress_percentage"
  ]);

  if (data.milestone_name !== undefined) {
    data.milestone_name = text(
      data.milestone_name, "Milestone name", 3, 150
    );
  }

  if (data.description !== undefined) {
    data.description = optional(data.description);
  }

  if (data.target_date !== undefined) {
    data.target_date = ymd(data.target_date);
  }

  if (data.milestone_status !== undefined) {
    data.milestone_status = choice(
      data.milestone_status,
      MILESTONE_STATUSES,
      "Milestone status"
    );
  }

  if (data.progress_percentage !== undefined) {
    data.progress_percentage = percent(
      data.progress_percentage
    );
  }

  if (data.progress_percentage === 100) {
    data.milestone_status = "Completed";
  }

  if (data.milestone_status === "Completed") {
    data.progress_percentage = 100;
  }

  await updateFields(
    "project_milestones",
    milestoneId,
    data
  );

  await audit(
    req.user.id,
    "milestone.update",
    milestoneId,
    "Milestone updated"
  );

  return ok(
    res,
    await one(
      "SELECT * FROM project_milestones WHERE id = :id",
      { id: milestoneId }
    )
  );
}

export async function deleteMilestone(req, res) {
  const milestoneId = id(req.params.id);

  const milestone = found(
    await one(
      "SELECT * FROM project_milestones WHERE id = :id",
      { id: milestoneId }
    ),
    "Milestone"
  );

  await requireProject(req, milestone.project_id, true);

  check(
    milestone.milestone_status === "Pending" &&
    Number(milestone.progress_percentage) === 0,
    "Only untouched milestones can be archived.",
    409
  );

  await atomic(async tx => {
    await run(
      `UPDATE project_milestones
       SET milestone_status = 'Cancelled'
       WHERE id = :id`,
      { id: milestoneId },
      tx
    );

    await audit(
      req.user.id,
      "milestone.delete",
      milestoneId,
      milestone.milestone_name,
      tx
    );
  });

  return ok(res, { id: milestoneId, archived: true });
}

// PROJECT FINANCIALS

export async function getBudgets(req, res) {
  return ok(
    res,
    await scoped(
      req,
      `SELECT b.*
       FROM project_budgets b
       JOIN projects p ON p.id = b.project_id
       WHERE 1=1`
    )
  );
}

export async function createBudget(req, res) {
  const b = req.body;
  const projectId = id(b.project_id);

  await requireProject(req, projectId, true);

  const start = ymd(b.start_date);
  const end = ymd(b.end_date, "End date", true);

  dateOrder(start, end);

  const data = {
    project_id: projectId,
    created_by: req.user.id,
    budget_name: text(b.budget_name, "Budget name", 3, 150),
    budget_category: choice(
      b.budget_category || "Other",
      CATEGORIES,
      "Category"
    ),
    allocated_amount: money(
      b.allocated_amount,
      "Allocated amount",
      0.01
    ),
    start_date: start,
    end_date: end
  };

  const budgetId = await insert(
    `INSERT INTO project_budgets
     (
       project_id, created_by, budget_name,
       budget_category, allocated_amount,
       start_date, end_date
     )
     VALUES
     (
       :project_id, :created_by, :budget_name,
       :budget_category, :allocated_amount,
       :start_date, :end_date
     )`,
    data
  );

  await audit(
    req.user.id,
    "budget.create",
    budgetId,
    data.budget_name
  );

  return ok(
    res,
    await one(
      "SELECT * FROM project_budgets WHERE id = :id",
      { id: budgetId }
    ),
    201
  );
}

export async function approveBudget(req, res) {
  const budgetId = id(req.params.id);

  const budget = found(
    await one(
      "SELECT * FROM project_budgets WHERE id = :id",
      { id: budgetId }
    ),
    "Budget"
  );

  await requireProject(req, budget.project_id, true);

  check(
    budget.budget_status === "Draft",
    "Only draft budgets can be approved.",
    409
  );

  await run(
    `UPDATE project_budgets
     SET budget_status = 'Approved',
         approved_by = :user,
         approved_at = NOW()
     WHERE id = :id`,
    {
      id: budgetId,
      user: req.user.id
    }
  );

  await audit(
    req.user.id,
    "budget.approve",
    budgetId,
    budget.budget_name
  );

  return ok(res, {
    id: budgetId,
    budget_status: "Approved"
  });
}

export async function getExpenses(req, res) {
  return ok(
    res,
    await scoped(
      req,
      `SELECT e.*
       FROM project_expenses e
       JOIN projects p ON p.id = e.project_id
       WHERE 1=1`
    )
  );
}

export async function createExpense(req, res) {
  const b = req.body;
  const projectId = id(b.project_id);

  await requireProject(req, projectId, true);

  const data = {
    project_id: projectId,
    recorded_by: req.user.id,
    expense_category: choice(
      b.expense_category || "Other",
      CATEGORIES,
      "Expense category"
    ),
    expense_description: text(
      b.expense_description,
      "Expense description",
      3,
      2000
    ),
    expense_amount: money(
      b.expense_amount,
      "Expense amount",
      0.01
    ),
    expense_date: ymd(b.expense_date),
    payment_status: choice(
      b.payment_status || "Unpaid",
      ["Unpaid", "Partially Paid", "Paid"],
      "Payment status"
    )
  };

  const expense = await atomic(async tx => {
    const created = await createCoded(
      "project_expenses",
      "expense_code",
      "EXP",
      data,
      tx
    );

    await audit(
      req.user.id,
      "expense.create",
      created.id,
      created.expense_code,
      tx
    );

    return created;
  });

  return ok(res, expense, 201);
}