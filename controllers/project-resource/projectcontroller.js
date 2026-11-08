
/*
    MIT License

    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person
    obtaining a copy of this software and associated documentation
    files (the "Software"), to deal in the Software without
    restriction, including without limitation the rights to use,
    copy, modify, merge, publish, distribute, sublicense, and/or
    sell copies of the Software, and to permit persons to whom
    the Software is furnished to do so, subject to the following
    conditions:

    The above copyright notice and this permission notice shall
    be included in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
    EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
    OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
    NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
    HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
    WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
    FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
    OR OTHER DEALINGS IN THE SOFTWARE.
*/

import { Op } from "sequelize";

import { Project } from "../../models/project-resource/Project.js";

import {
  rows, one, run, insert, atomic
} from "../../models/project-resource/database.js";

import {
  check, success, id, text, number, percent,
  enumeration, day, today, code, pagination
} from "./helpers.js";

import {
  project, scopeIds, activeProject, has, PM, RM
} from "./auth.js";

// ======================================
// CONSTANTS
// ======================================

const priorities = ["Low", "Medium", "High", "Critical"];

const categories = [
  "Materials", "Labor", "Equipment",
  "Transportation", "Utilities", "Other"
];

const statuses = [
  "Planning", "Ongoing", "On Hold",
  "Completed", "Cancelled"
];

const milestoneStatuses = [
  "Pending", "In Progress", "Completed",
  "Delayed", "Cancelled"
];

// ======================================
// SHARED PROJECT LIST HELPER
// ======================================

async function listByProjects(req, table) {
  check(
    [
      "project_tasks",
      "project_milestones",
      "task_updates",
      "project_budgets",
      "project_expenses"
    ].includes(table),
    500,
    "Unknown table"
  );

  const ids = await scopeIds(req);

  if (!ids.length) return [];

  const pg = pagination(req);

  return rows(
    table === "task_updates"
      ? `SELECT u.*, t.task_name, t.project_id
         FROM task_updates u
         JOIN project_tasks t ON t.id=u.task_id
         WHERE t.project_id IN (:ids)
         ORDER BY u.id DESC
         LIMIT :limit OFFSET :offset`
      : `SELECT * FROM ${table}
         WHERE project_id IN (:ids)
         ORDER BY id DESC
         LIMIT :limit OFFSET :offset`,
    { ids, ...pg }
  );
}

// ======================================
// PROJECT MANAGEMENT
// ======================================

// LIST PROJECTS - SEQUELIZE

export async function listProjects(req, res) {
  const ids = await scopeIds(req);

  if (!ids.length) {
    return success(res, []);
  }

  const pg = pagination(req);

  const projects = await Project.findAll({
    where: {
      id: {
        [Op.in]: ids
      }
    },
    order: [["id", "DESC"]],
    limit: pg.limit,
    offset: pg.offset
  });

  return success(
    res,
    projects.map(item => item.get({ plain: true }))
  );
}

// PROJECT DETAILS

export async function projectDetail(req, res) {
  const p = await project(req, req.params.id);

  const [tasks, milestones, supervisors] = await Promise.all([
    rows(
      `SELECT * FROM project_tasks
       WHERE project_id=:id
       ORDER BY id DESC`,
      { id: p.id }
    ),

    rows(
      `SELECT * FROM project_milestones
       WHERE project_id=:id
       ORDER BY target_date`,
      { id: p.id }
    ),

    rows(
      `SELECT ps.*, u.name
       FROM project_supervisors ps
       JOIN users u ON u.id=ps.supervisor_id
       WHERE ps.project_id=:id`,
      { id: p.id }
    )
  ]);

  return success(res, {
    ...p,
    tasks,
    milestones,
    supervisors
  });
}

// CREATE PROJECT - SEQUELIZE

export async function createProject(req, res) {
  const b = req.body;

  const start = day(
    b.start_date,
    "start_date"
  );

  const end = day(
    b.expected_end_date,
    "expected_end_date"
  );

  check(
    start <= end,
    400,
    "Project end date must follow start date"
  );

  const created = await Project.create({
    project_code: text(
      b.project_code,
      "project_code",
      30
    ),

    project_name: text(
      b.project_name,
      "project_name",
      150
    ),

    description: text(
      b.description,
      "description",
      10000,
      true
    ),

    location: text(
      b.location,
      "location",
      255,
      true
    ),

    client_name: text(
      b.client_name,
      "client_name",
      150,
      true
    ),

    start_date: start,
    expected_end_date: end,
    project_status: "Planning",
    project_manager_id: req.projectResourceUser.id
  });

  return success(
    res,
    created.get({ plain: true }),
    201
  );
}

// UPDATE PROJECT - SEQUELIZE

export async function updateProject(req, res) {
  const p = await project(
    req,
    req.params.id,
    "manage"
  );

  const b = req.body;

  const start = day(
    b.start_date ?? p.start_date,
    "start_date"
  );

  const end = day(
    b.expected_end_date ?? p.expected_end_date,
    "expected_end_date"
  );

  check(
    start <= end,
    400,
    "Invalid date range"
  );

  const status = enumeration(
    b.project_status,
    statuses,
    "project_status",
    p.project_status
  );

  const existing = await Project.findByPk(p.id);

  check(
    existing,
    404,
    "Project not found"
  );

  await existing.update({
    project_name: text(
      b.project_name ?? p.project_name,
      "project_name",
      150
    ),

    description: text(
      b.description ?? p.description,
      "description",
      10000,
      true
    ),

    location: text(
      b.location ?? p.location,
      "location",
      255,
      true
    ),

    client_name: text(
      b.client_name ?? p.client_name,
      "client_name",
      150,
      true
    ),

    start_date: start,
    expected_end_date: end,
    project_status: status,

    actual_end_date:
      status === "Completed"
        ? (p.actual_end_date ?? today())
        : p.actual_end_date
  });

  return success(
    res,
    existing.get({ plain: true })
  );
}

// ======================================
// PROJECT SUPERVISORS
// ======================================

export async function assignSupervisor(req, res) {
  const p = await project(
    req,
    req.params.projectId,
    "manage"
  );

  activeProject(p);

  const uid = id(req.body.supervisor_id);

  check(
    await one(
      `SELECT 1 AS found
       FROM user_roles ur
       JOIN roles r ON r.id=ur.role_id
       WHERE ur.user_id=:user
         AND r.role_name='Site Supervisor'`,
      { user: uid }
    ),
    400,
    "User is not a Site Supervisor"
  );

  await atomic(async tx => {
    const existing = await one(
      `SELECT id
       FROM project_supervisors
       WHERE project_id=:project
         AND supervisor_id=:user
       FOR UPDATE`,
      {
        project: p.id,
        user: uid
      },
      tx
    );

    if (existing) {
      await run(
        `UPDATE project_supervisors
         SET assignment_status='Active',
             assigned_date=:date,
             end_date=NULL
         WHERE id=:id`,
        {
          id: existing.id,
          date: today()
        },
        tx
      );
    } else {
      await run(
        `INSERT INTO project_supervisors
         (project_id, supervisor_id,
          assigned_date, assignment_status)
         VALUES
         (:project, :user, :date, 'Active')`,
        {
          project: p.id,
          user: uid,
          date: today()
        },
        tx
      );
    }
  });

  return success(res, {
    project_id: p.id,
    supervisor_id: uid,
    assignment_status: "Active"
  }, 201);
}

// ======================================
// PROJECT TASKS
// ======================================

export const listTasks = async (req, res) =>
  success(
    res,
    await listByProjects(req, "project_tasks")
  );

// CREATE TASK

export async function createTask(req, res) {
  const b = req.body;

  const p = await project(
    req,
    b.project_id,
    "manage"
  );

  activeProject(p);

  const start = day(
    b.start_date,
    "start_date"
  );

  const due = day(
    b.due_date,
    "due_date"
  );

  check(
    start <= due,
    400,
    "Due date must follow start date"
  );

  const milestone = b.milestone_id
    ? id(b.milestone_id)
    : null;

  if (milestone) {
    check(
      await one(
        `SELECT id
         FROM project_milestones
         WHERE id=:id
           AND project_id=:project`,
        {
          id: milestone,
          project: p.id
        }
      ),
      400,
      "Milestone is not in project"
    );
  }

  const tid = await insert(
    `INSERT INTO project_tasks
     (project_id, milestone_id, created_by,
      task_name, task_description,
      start_date, due_date, priority)
     VALUES
     (:project, :milestone, :by,
      :name, :description,
      :start, :due, :priority)`,
    {
      project: p.id,
      milestone,
      by: req.projectResourceUser.id,

      name: text(
        b.task_name,
        "task_name",
        150
      ),

      description: text(
        b.task_description,
        "task_description",
        10000,
        true
      ),

      start,
      due,

      priority: enumeration(
        b.priority,
        priorities,
        "priority",
        "Medium"
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_tasks WHERE id=:id",
      { id: tid }
    ),
    201
  );
}

// UPDATE TASK

export async function updateTask(req, res) {
  const t = await one(
    "SELECT * FROM project_tasks WHERE id=:id",
    {
      id: id(req.params.id)
    }
  );

  check(t, 404, "Task not found");

  await project(
    req,
    t.project_id,
    "manage"
  );

  const b = req.body;

  const start = day(
    b.start_date ?? t.start_date,
    "start_date"
  );

  const due = day(
    b.due_date ?? t.due_date,
    "due_date"
  );

  check(
    start <= due,
    400,
    "Invalid task date range"
  );

  await run(
    `UPDATE project_tasks
     SET task_name=:name,
         task_description=:description,
         start_date=:start,
         due_date=:due,
         priority=:priority
     WHERE id=:id`,
    {
      id: t.id,

      name: text(
        b.task_name ?? t.task_name,
        "task_name",
        150
      ),

      description: text(
        b.task_description ?? t.task_description,
        "task_description",
        10000,
        true
      ),

      start,
      due,

      priority: enumeration(
        b.priority,
        priorities,
        "priority",
        t.priority
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_tasks WHERE id=:id",
      { id: t.id }
    )
  );
}

// ======================================
// TASK ASSIGNMENTS
// ======================================

export async function assignWorker(req, res) {
  const t = await one(
    "SELECT * FROM project_tasks WHERE id=:id",
    {
      id: id(req.params.taskId)
    }
  );

  check(t, 404, "Task not found");

  const allowed = await project(
    req,
    t.project_id,
    "site"
  );

  activeProject(allowed);

  const worker = id(req.body.worker_id);

  check(
    await one(
      `SELECT id
       FROM worker_assignments
       WHERE worker_id=:worker
         AND project_id=:project
         AND assignment_status IN
           ('Assigned','In Progress')`,
      {
        worker,
        project: t.project_id
      }
    ),
    409,
    "Worker is not actively assigned by Workforce"
  );

  check(
    !(await one(
      `SELECT id
       FROM task_assignments
       WHERE task_id=:task
         AND worker_id=:worker`,
      {
        task: t.id,
        worker
      }
    )),
    409,
    "Worker already assigned"
  );

  const assignment = await insert(
    `INSERT INTO task_assignments
     (task_id,worker_id,assigned_by,
      assigned_date,assignment_status)
     VALUES
     (:task,:worker,:user,:date,'Assigned')`,
    {
      task: t.id,
      worker,
      user: req.projectResourceUser.id,
      date: today()
    }
  );

  return success(res, {
    id: assignment,
    task_id: t.id,
    worker_id: worker
  }, 201);
}

// ======================================
// DAILY TASK PROGRESS
// ======================================

export const listProgress = async (req, res) =>
  success(
    res,
    await listByProjects(req, "task_updates")
  );

// UPDATE TASK PROGRESS

export async function updateProgress(req, res) {
  const taskId = id(req.params.taskId);

  const b = req.body;

  const pct = percent(
    b.progress_percentage
  );

  const description = text(
    b.update_description,
    "update_description",
    10000
  );

  const changed = await atomic(async tx => {
    const t = await one(
      `SELECT *
       FROM project_tasks
       WHERE id=:id
       FOR UPDATE`,
      {
        id: taskId
      },
      tx
    );

    check(t, 404, "Task not found");

    const p = await project(
      req,
      t.project_id,
      "site",
      tx
    );

    activeProject(p);

    check(
      t.task_status !== "Cancelled",
      409,
      "Task cancelled"
    );

    const state = pct === 100
      ? "Completed"
      : pct === 0
        ? "Pending"
        : "In Progress";

    await run(
      `INSERT INTO task_updates
       (task_id,updated_by,
        progress_percentage,
        update_description,remarks)
       VALUES
       (:task,:user,:pct,
        :description,:remarks)`,
      {
        task: taskId,
        user: req.projectResourceUser.id,
        pct,
        description,

        remarks: text(
          b.remarks,
          "remarks",
          10000,
          true
        )
      },
      tx
    );

    await run(
      `UPDATE project_tasks
       SET progress_percentage=:pct,
           task_status=:state
       WHERE id=:id`,
      {
        id: taskId,
        pct,
        state
      },
      tx
    );

    return {
      task_id: taskId,
      progress_percentage: pct,
      task_status: state
    };
  });

  return success(res, changed, 201);
}

// ======================================
// PROJECT MILESTONES
// ======================================

export const listMilestones = async (req, res) =>
  success(
    res,
    await listByProjects(req, "project_milestones")
  );

// CREATE MILESTONE

export async function createMilestone(req, res) {
  const b = req.body;

  const p = await project(
    req,
    b.project_id,
    "manage"
  );

  activeProject(p);

  const mid = await insert(
    `INSERT INTO project_milestones
     (project_id,milestone_name,
      description,target_date)
     VALUES
     (:project,:name,:description,:date)`,
    {
      project: p.id,

      name: text(
        b.milestone_name,
        "milestone_name",
        150
      ),

      description: text(
        b.description,
        "description",
        10000,
        true
      ),

      date: day(
        b.target_date,
        "target_date"
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_milestones WHERE id=:id",
      { id: mid }
    ),
    201
  );
}

// UPDATE MILESTONE

export async function updateMilestone(req, res) {
  const m = await one(
    "SELECT * FROM project_milestones WHERE id=:id",
    {
      id: id(req.params.id)
    }
  );

  check(m, 404, "Milestone not found");

  await project(
    req,
    m.project_id,
    "manage"
  );

  const b = req.body;

  const state = enumeration(
    b.milestone_status,
    milestoneStatuses,
    "milestone_status",
    m.milestone_status
  );

  const pct = percent(
    b.progress_percentage ?? m.progress_percentage
  );

  await run(
    `UPDATE project_milestones
     SET milestone_name=:name,
         description=:description,
         target_date=:date,
         milestone_status=:status,
         progress_percentage=:pct,
         completed_date=:completed
     WHERE id=:id`,
    {
      id: m.id,

      name: text(
        b.milestone_name ?? m.milestone_name,
        "milestone_name",
        150
      ),

      description: text(
        b.description ?? m.description,
        "description",
        10000,
        true
      ),

      date: day(
        b.target_date ?? m.target_date,
        "target_date"
      ),

      status: state,
      pct,

      completed: state === "Completed"
        ? (m.completed_date ?? today())
        : null
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_milestones WHERE id=:id",
      { id: m.id }
    )
  );
}

// ======================================
// PROJECT BUDGETS
// ======================================

export async function listBudgets(req, res) {
  const ids = (
    await rows(
      `SELECT id
       FROM projects
       WHERE project_manager_id=:user`,
      {
        user: req.projectResourceUser.id
      }
    )
  ).map(x => x.id);

  if (!ids.length) {
    return success(res, []);
  }

  return success(
    res,
    await rows(
      `SELECT *
       FROM project_budgets
       WHERE project_id IN (:ids)
       ORDER BY id DESC
       LIMIT :limit OFFSET :offset`,
      {
        ids,
        ...pagination(req)
      }
    )
  );
}

// CREATE BUDGET

export async function createBudget(req, res) {
  const b = req.body;

  const p = await project(
    req,
    b.project_id,
    "manage"
  );

  activeProject(p);

  const start = day(
    b.start_date,
    "start_date"
  );

  const end = day(
    b.end_date,
    "end_date",
    true
  );

  check(
    !end || start <= end,
    400,
    "Invalid budget dates"
  );

  const bid = await insert(
    `INSERT INTO project_budgets
     (project_id,created_by,
      budget_name,budget_category,
      allocated_amount,start_date,end_date)
     VALUES
     (:project,:by,:name,:category,
      :amount,:start,:end)`,
    {
      project: p.id,
      by: req.projectResourceUser.id,

      name: text(
        b.budget_name,
        "budget_name",
        150
      ),

      category: enumeration(
        b.budget_category,
        categories,
        "budget_category",
        "Other"
      ),

      amount: number(
        b.allocated_amount,
        "allocated_amount",
        false
      ),

      start,
      end
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_budgets WHERE id=:id",
      { id: bid }
    ),
    201
  );
}

// APPROVE BUDGET

export async function approveBudget(req, res) {
  const bid = id(req.params.id);

  const result = await atomic(async tx => {
    const b = await one(
      `SELECT *
       FROM project_budgets
       WHERE id=:id
       FOR UPDATE`,
      { id: bid },
      tx
    );

    check(
      b,
      404,
      "Budget not found"
    );

    await project(
      req,
      b.project_id,
      "manage",
      tx
    );

    check(
      b.budget_status === "Draft",
      409,
      "Budget is not draft"
    );

    await run(
      `UPDATE project_budgets
       SET budget_status='Approved',
           approved_by=:by,
           approved_at=NOW()
       WHERE id=:id`,
      {
        id: bid,
        by: req.projectResourceUser.id
      },
      tx
    );

    return {
      id: bid,
      budget_status: "Approved"
    };
  });

  return success(res, result);
}

// ======================================
// PROJECT EXPENSES
// ======================================

export async function listExpenses(req, res) {
  const ids = (
    await rows(
      `SELECT id
       FROM projects
       WHERE project_manager_id=:user`,
      {
        user: req.projectResourceUser.id
      }
    )
  ).map(x => x.id);

  if (!ids.length) {
    return success(res, []);
  }

  return success(
    res,
    await rows(
      `SELECT *
       FROM project_expenses
       WHERE project_id IN (:ids)
       ORDER BY id DESC
       LIMIT :limit OFFSET :offset`,
      {
        ids,
        ...pagination(req)
      }
    )
  );
}

// CREATE EXPENSE

export async function createExpense(req, res) {
  const b = req.body;

  const p = await project(
    req,
    b.project_id,
    "manage"
  );

  activeProject(p);

  const eid = await insert(
    `INSERT INTO project_expenses
     (project_id,recorded_by,
      expense_code,expense_category,
      expense_description,expense_amount,
      expense_date,payment_status,
      receipt_reference)
     VALUES
     (:project,:by,:code,:category,
      :description,:amount,:date,
      :status,:reference)`,
    {
      project: p.id,
      by: req.projectResourceUser.id,

      code: text(
        b.expense_code ?? code("EXP"),
        "expense_code",
        50
      ),

      category: enumeration(
        b.expense_category,
        categories,
        "expense_category",
        "Other"
      ),

      description: text(
        b.expense_description,
        "expense_description",
        10000
      ),

      amount: number(
        b.expense_amount,
        "expense_amount",
        false
      ),

      date: day(
        b.expense_date,
        "expense_date"
      ),

      status: enumeration(
        b.payment_status,
        ["Unpaid", "Partially Paid", "Paid"],
        "payment_status",
        "Unpaid"
      ),

      reference: text(
        b.receipt_reference,
        "receipt_reference",
        100,
        true
      )
    }
  );

  return success(
    res,
    await one(
      "SELECT * FROM project_expenses WHERE id=:id",
      { id: eid }
    ),
    201
  );
}

// ======================================
// DASHBOARD AND REPORTS
// ======================================

export async function summary(req, res) {
  const ids = await scopeIds(req);

  const scoped = async sql =>
    ids.length
      ? rows(sql, { ids })
      : [];

  const [projects, tasks, requests] = await Promise.all([
    scoped(
      `SELECT project_status AS status,
              COUNT(*) AS total
       FROM projects
       WHERE id IN (:ids)
       GROUP BY project_status`
    ),

    scoped(
      `SELECT task_status AS status,
              COUNT(*) AS total
       FROM project_tasks
       WHERE project_id IN (:ids)
       GROUP BY task_status`
    ),

    scoped(
      `SELECT request_status AS status,
              COUNT(*) AS total
       FROM resource_requests
       WHERE project_id IN (:ids)
       GROUP BY request_status`
    )
  ]);

  let finances = null;
  let inventory = null;

  if (has(req, PM)) {
    const managed = await rows(
      `SELECT id
       FROM projects
       WHERE project_manager_id=:uid`,
      {
        uid: req.projectResourceUser.id
      }
    );

    const pids = managed.map(x => x.id);

    finances = pids.length
      ? await one(
          `SELECT
           (SELECT COALESCE(SUM(allocated_amount),0)
            FROM project_budgets
            WHERE project_id IN (:ids)
              AND budget_status='Approved')
              AS approved_budget,

           (SELECT COALESCE(SUM(expense_amount),0)
            FROM project_expenses
            WHERE project_id IN (:ids))
              AS total_expenses`,
          {
            ids: pids
          }
        )
      : {
          approved_budget: 0,
          total_expenses: 0
        };
  }

  if (has(req, RM)) {
    inventory = await one(
      `SELECT COUNT(*) AS materials,
              COALESCE(
                SUM(current_stock <= minimum_stock),
                0
              ) AS low_stock
       FROM materials
       WHERE material_status='Active'`
    );
  }

  return success(res, {
    projects,
    tasks,
    requests,
    finances,
    inventory
  });
}
