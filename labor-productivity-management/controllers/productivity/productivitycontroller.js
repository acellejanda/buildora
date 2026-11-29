/*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */



import { QueryTypes } from "sequelize";
import { sequelize } from "../../models/db.js";

import { ProductivityTarget } from "../../models/productivity/Productivitytarget.js";
import { WorkAccomplishment } from "../../models/productivity/Workaccomplishment.js";
import { ProductivityReview } from "../../models/productivity/Productivityreview.js";

import { buildoraApi } from "../../services/buildoraApi.js";
import { ROLES } from "../../middleware/role.js";
import {
  createNotificationEvent,
  managerUserIds,
  removeTargetProductivityNotifications,
  removeWorkerProductivityNotifications,
  supervisorUserIds,
  targetRecipientIds,
  workerAccountId
} from "../../services/notificationService.js";

// ==========================================
// DATABASE AND RESPONSE HELPERS
// ==========================================

const db = (sql, replacements = []) =>
  sequelize.query(sql, {
    replacements,
    type: QueryTypes.SELECT
  });

const ok = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });

const fail = (res, message, status = 400) =>
  res.status(status).json({
    success: false,
    message
  });

const idOK = value =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) > 0;

const positive = value =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isFinite(Number(value)) &&
  Number(value) > 0;

const dateOK = value => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const parsed = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
};

const dateString = value =>
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value ?? "").slice(0, 10);

const rolesOf = req =>
  Array.isArray(req.user?.roles)
    ? req.user.roles
    : [];

const manager = req =>
  rolesOf(req).includes(ROLES.MANAGER);

const supervisor = req =>
  rolesOf(req).includes(ROLES.SUPERVISOR);

const workerRole = req =>
  rolesOf(req).includes(ROLES.WORKER);

const workerNameSQL = `
  TRIM(CONCAT_WS(' ',
    NULLIF(w.first_name, ''),
    NULLIF(w.middle_name, ''),
    NULLIF(w.last_name, '')
  ))
`;

function handleError(res, label, error) {
  console.error(`[PRODUCTIVITY ${label}]`, {
    message: error.message,
    sqlMessage: error.original?.sqlMessage,
    sql: error.sql
  });

  return fail(
    res,
    "Database operation failed. Check the VS Code terminal for the exact error.",
    500
  );
}

async function writeAuditLog({
  userId,
  action,
  recordId,
  description,
  transaction
}) {
  await sequelize.query(`
    INSERT INTO audit_logs
      (user_id, action, module_name, record_id, description)
    VALUES (?, ?, 'Productivity', ?, ?)
  `, {
    replacements: [
      userId,
      action,
      recordId,
      JSON.stringify(description)
    ],
    transaction
  });

  const [result] = await sequelize.query(
    "SELECT LAST_INSERT_ID() AS id",
    { transaction, type: QueryTypes.SELECT }
  );

  const auditId = Number(result?.id);

  if (!Number.isSafeInteger(auditId) || auditId < 1) {
    throw new Error("Unable to record the productivity audit entry.");
  }

  return auditId;
}

function notificationActorName(req) {
  return String(req.user?.name || "A BUILDORA user").trim();
}

// ==========================================
// LIVE VERIFIED PRODUCTIVITY REPORTS
// ==========================================

async function productivityReports(targetIds = null) {
  const reports = await db(`
    SELECT
      t.id AS target_id,
      t.target_name,
      t.unit_of_measure,
      t.target_quantity,
      p.project_name,

      COALESCE(SUM(
        CASE
          WHEN a.accomplishment_status = 'Verified'
          THEN a.completed_quantity
          ELSE 0
        END
      ), 0) AS verified_quantity,

      COALESCE(SUM(
        CASE
          WHEN a.accomplishment_status = 'Verified'
          THEN a.work_hours
          ELSE 0
        END
      ), 0) AS verified_hours

    FROM productivity_targets AS t

    INNER JOIN projects AS p
      ON p.id = t.project_id

    LEFT JOIN work_accomplishments AS a
      ON a.target_id = t.id

    GROUP BY
      t.id,
      t.target_name,
      t.unit_of_measure,
      t.target_quantity,
      p.project_name

    ORDER BY t.id DESC
  `);

  return reports
    .filter(row =>
      targetIds === null ||
      targetIds.has(Number(row.target_id))
    )
    .map(row => {
      const quantity = Number(row.verified_quantity) || 0;
      const hours = Number(row.verified_hours) || 0;
      const target = Number(row.target_quantity) || 0;

      return {
        ...row,
        completion_percentage: target > 0
          ? Number((quantity / target * 100).toFixed(2))
          : 0,
        output_per_hour: hours > 0
          ? Number((quantity / hours).toFixed(2))
          : 0
      };
    });
}

// ==========================================
// DASHBOARD - ALL ROLES
// ==========================================

export async function dashboard(req, res) {
  try {
    if (!req.user) {
      return fail(res, "Please log in.", 401);
    }

    const response = {
      user: req.user,
      projects: [],
      tasks: [],
      workers: [],
      targets: [],
      accomplishments: [],
      reviews: [],
      reports: []
    };

    // PRODUCTIVITY MANAGER
    if (manager(req)) {
      const [
        projects,
        tasks,
        workers,
        targets,
        accomplishments,
        reviews,
        reports
      ] = await Promise.all([
        buildoraApi.projects(),
        buildoraApi.tasks(),
        buildoraApi.workers(),

        ProductivityTarget.findAll({
          raw: true,
          order: [["id", "DESC"]]
        }),

        db(`
          SELECT
            a.*,
            t.target_name,
            p.project_name,
            ${workerNameSQL} AS worker_name
          FROM work_accomplishments AS a

          INNER JOIN productivity_targets AS t
            ON t.id = a.target_id

          INNER JOIN projects AS p
            ON p.id = t.project_id

          INNER JOIN workers AS w
            ON w.id = a.worker_id

          ORDER BY a.id DESC
        `),

        db(`
          SELECT
            r.*,
            ${workerNameSQL} AS worker_name
          FROM productivity_reviews AS r

          INNER JOIN workers AS w
            ON w.id = r.worker_id

          ORDER BY r.id DESC
        `),

        productivityReports()
      ]);

      return ok(res, {
        ...response,
        projects,
        tasks,
        workers,
        targets,
        accomplishments,
        reviews,
        reports
      });
    }

    // SITE SUPERVISOR
    if (supervisor(req)) {
      const userId = req.user.id;

      const projects = await db(`
        SELECT DISTINCT
          p.id,
          p.project_code,
          p.project_name,
          p.project_status

        FROM projects AS p

        INNER JOIN project_supervisors AS ps
          ON ps.project_id = p.id

        WHERE ps.supervisor_id = ?
          AND ps.assignment_status = 'Active'

        ORDER BY p.project_name
      `, [userId]);

      const tasks = await db(`
        SELECT DISTINCT
          t.id,
          t.project_id,
          t.task_name,
          t.task_status,
          t.progress_percentage,
          p.project_name

        FROM project_tasks AS t

        INNER JOIN projects AS p
          ON p.id = t.project_id

        INNER JOIN project_supervisors AS ps
          ON ps.project_id = t.project_id

        WHERE ps.supervisor_id = ?
          AND ps.assignment_status = 'Active'

        ORDER BY t.id DESC
      `, [userId]);

      const targets = await db(`
        SELECT DISTINCT
          t.*

        FROM productivity_targets AS t

        INNER JOIN project_supervisors AS ps
          ON ps.project_id = t.project_id

        WHERE ps.supervisor_id = ?
          AND ps.assignment_status = 'Active'

        ORDER BY t.id DESC
      `, [userId]);

      const accomplishments = await db(`
        SELECT DISTINCT
          a.*,
          t.target_name,
          p.project_name,
          ${workerNameSQL} AS worker_name

        FROM work_accomplishments AS a

        INNER JOIN productivity_targets AS t
          ON t.id = a.target_id

        INNER JOIN projects AS p
          ON p.id = t.project_id

        INNER JOIN workers AS w
          ON w.id = a.worker_id

        INNER JOIN project_supervisors AS ps
          ON ps.project_id = t.project_id

        WHERE ps.supervisor_id = ?
          AND ps.assignment_status = 'Active'

        ORDER BY a.id DESC
      `, [userId]);

      const accomplishmentIds = accomplishments.map(
        accomplishment => Number(accomplishment.id)
      );
      let remarkAudits = [];

      if (accomplishmentIds.length) {
        remarkAudits = await db(`
          SELECT
            id,
            user_id,
            record_id,
            action,
            description
          FROM audit_logs
          WHERE module_name = 'Productivity'
            AND action IN (
              'Accomplishment Remarks Updated',
              'Accomplishment Remarks Removed',
              'Submitted Accomplishment Updated',
              'Accomplishment Verified',
              'Accomplishment Rejected'
            )
            AND record_id IN (${accomplishmentIds.map(() => "?").join(",")})
          ORDER BY id DESC
        `, accomplishmentIds);
      }

      const latestRemarkAudit = new Map();

      for (const audit of remarkAudits) {
        const recordId = Number(audit.record_id);

        if (!latestRemarkAudit.has(recordId)) {
          latestRemarkAudit.set(recordId, audit);
        }
      }

      for (const accomplishment of accomplishments) {
        const latest = latestRemarkAudit.get(
          Number(accomplishment.id)
        );

        let details = null;

        if (latest) {
          try {
            details = typeof latest.description === "string"
              ? JSON.parse(latest.description)
              : latest.description;
          } catch {
            details = null;
          }
        }

        accomplishment.can_delete_remarks =
          accomplishment.accomplishment_status === "Submitted" &&
          Number(latest?.user_id) === Number(userId) &&
          latest?.action === "Accomplishment Remarks Updated" &&
          details?.after?.remarks === (accomplishment.remarks || "");
      }

      const permitted = new Set(
        targets.map(t => Number(t.id))
      );

      const reports = await productivityReports(permitted);

      return ok(res, {
        ...response,
        projects,
        tasks,
        targets,
        accomplishments,
        reports
      });
    }

    // WORKER
    if (workerRole(req)) {
      const worker = await buildoraApi.ownWorker(
        req.user.id
      );

      response.worker = worker;

      if (!worker) {
        // Not an error: Workforce has not created
        // a worker profile for this user yet.
        return ok(res, response);
      }

      response.tasks = await db(`
        SELECT DISTINCT
          t.id,
          t.project_id,
          t.task_name,
          t.task_status,
          t.progress_percentage,
          p.project_name

        FROM task_assignments AS ta

        INNER JOIN project_tasks AS t
          ON t.id = ta.task_id

        INNER JOIN projects AS p
          ON p.id = t.project_id

        WHERE ta.worker_id = ?
          AND ta.assignment_status <> 'Removed'

        ORDER BY t.id DESC
      `, [worker.id]);

      response.projects = await db(`
        SELECT DISTINCT
          p.id,
          p.project_code,
          p.project_name,
          p.project_status

        FROM projects AS p

        INNER JOIN project_tasks AS t
          ON t.project_id = p.id

        INNER JOIN task_assignments AS ta
          ON ta.task_id = t.id

        WHERE ta.worker_id = ?
          AND ta.assignment_status <> 'Removed'

        ORDER BY p.project_name
      `, [worker.id]);

      const allTargets = await ProductivityTarget.findAll({
        raw: true,
        order: [["id", "DESC"]]
      });

      for (const target of allTargets) {
        if (
          target.target_status !== "Cancelled" &&
          await buildoraApi.workerCanAccessTarget(
            worker.id,
            target
          )
        ) {
          response.targets.push(target);
        }
      }

      response.accomplishments = await db(`
        SELECT
          a.*,
          t.target_name

        FROM work_accomplishments AS a

        INNER JOIN productivity_targets AS t
          ON t.id = a.target_id

        WHERE a.worker_id = ?
        ORDER BY a.id DESC
      `, [worker.id]);

      response.reviews = await db(`
        SELECT *
        FROM productivity_reviews
        WHERE worker_id = ?
        ORDER BY id DESC
      `, [worker.id]);

      const permitted = new Set(
        response.targets.map(t => Number(t.id))
      );

      response.reports = await productivityReports(permitted);

      return ok(res, response);
    }

    return fail(res, "Access denied.", 403);

  } catch (error) {
    return handleError(res, "DASHBOARD", error);
  }
}

// ==========================================
// MANAGER - CREATE PRODUCTIVITY TARGET
// ==========================================

export async function createTarget(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    const b = req.body || {};

    if (
      !idOK(b.project_id) ||
      !String(b.target_name || "").trim() ||
      !String(b.unit_of_measure || "").trim() ||
      !positive(b.target_quantity) ||
      !dateOK(b.start_date) ||
      !dateOK(b.end_date) ||
      b.end_date < b.start_date
    ) {
      return fail(res, "Invalid target details.");
    }

    const projects = await buildoraApi.projects();

    if (!projects.some(
      p => Number(p.id) === Number(b.project_id)
    )) {
      return fail(res, "Project not found.", 404);
    }

    const hasTask =
      b.task_id !== "" &&
      b.task_id !== null &&
      b.task_id !== undefined;

    const taskId = hasTask
      ? Number(b.task_id)
      : null;

    if (
      hasTask &&
      (
        !idOK(b.task_id) ||
        !(await buildoraApi.validTaskForProject(
          taskId,
          Number(b.project_id)
        ))
      )
    ) {
      return fail(res, "Invalid task for this project.");
    }

    const record = await sequelize.transaction(async transaction => {
      const target = await ProductivityTarget.create({
        project_id: Number(b.project_id),
        task_id: taskId,
        created_by: req.user.id,
        target_name: String(b.target_name).trim(),
        description: String(b.description || "").trim(),
        target_quantity: Number(b.target_quantity),
        unit_of_measure: String(b.unit_of_measure).trim(),
        start_date: b.start_date,
        end_date: b.end_date,
        target_status: "Pending"
      }, { transaction });

      const [workers, supervisors] = await Promise.all([
        targetRecipientIds(target, transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      await createNotificationEvent({
        eventKey: `productivity:target:created:${target.id}`,
        eventType: "target_created",
        title: "New productivity target",
        message: `${notificationActorName(req)} created "${target.target_name}".`,
        entityType: "productivity_target",
        entityId: target.id,
        actorUserId: req.user.id,
        recipients: [...workers, ...supervisors],
        targetPath: "/productivity/worker#targets",
        transaction
      });

      return target;
    });

    return ok(res, record, 201);

  } catch (error) {
    return handleError(res, "CREATE TARGET", error);
  }
}

// ==========================================
// MANAGER - UPDATE TARGET STATUS
// ==========================================

export async function updateTarget(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid target ID.");
    }

    const record = await sequelize.transaction(async transaction => {
      const target = await ProductivityTarget.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!target) {
        return null;
      }

      const body = req.body || {};
      const next = {
        target_name: Object.hasOwn(body, "target_name")
          ? String(body.target_name).trim()
          : target.target_name,
        target_quantity: Object.hasOwn(body, "target_quantity")
          ? Number(body.target_quantity)
          : Number(target.target_quantity),
        unit_of_measure: Object.hasOwn(body, "unit_of_measure")
          ? String(body.unit_of_measure).trim()
          : target.unit_of_measure,
        description: Object.hasOwn(body, "description")
          ? String(body.description || "").trim()
          : target.description || "",
        start_date: Object.hasOwn(body, "start_date")
          ? body.start_date
          : dateString(target.start_date),
        end_date: Object.hasOwn(body, "end_date")
          ? body.end_date
          : dateString(target.end_date),
        target_status: Object.hasOwn(body, "target_status")
          ? body.target_status
          : target.target_status
      };

      if (
        !next.target_name ||
        next.target_name.length > 150 ||
        !positive(next.target_quantity) ||
        next.target_quantity > 99999999.99 ||
        !next.unit_of_measure ||
        next.unit_of_measure.length > 50 ||
        next.description.length > 10000 ||
        !dateOK(next.start_date) ||
        !dateOK(next.end_date) ||
        next.end_date < next.start_date ||
        ![
          "Pending",
          "In Progress",
          "Completed",
          "Cancelled"
        ].includes(next.target_status)
      ) {
        throw new Error("Invalid target details.");
      }

      const before = {
        target_name: target.target_name,
        target_quantity: Number(target.target_quantity),
        unit_of_measure: target.unit_of_measure,
        description: target.description || "",
        start_date: dateString(target.start_date),
        end_date: dateString(target.end_date),
        target_status: target.target_status
      };

      const changed = Object.keys(next).some(
        key => String(before[key] ?? "") !== String(next[key] ?? "")
      );

      if (!changed) {
        return target;
      }

      await target.update(next, { transaction });

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Target Updated",
        recordId: target.id,
        description: { before, after: next },
        transaction
      });

      const [workers, supervisors] = await Promise.all([
        targetRecipientIds(target, transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      await createNotificationEvent({
        eventKey: `productivity:target:updated:${target.id}:${auditId}`,
        eventType: "target_updated",
        title: "Productivity target updated",
        message: `${notificationActorName(req)} updated "${target.target_name}".`,
        entityType: "productivity_target",
        entityId: target.id,
        actorUserId: req.user.id,
        recipients: [...workers, ...supervisors],
        targetPath: "/productivity/worker#targets",
        transaction
      });

      return target;
    });

    if (!record) {
      return fail(res, "Target not found.", 404);
    }

    return ok(res, record);

  } catch (error) {
    if (error.message === "Invalid target details.") {
      return fail(res, error.message);
    }
    return handleError(res, "UPDATE TARGET", error);
  }
}

// ==========================================
// MANAGER - PREVIEW TARGET DELETION
// ==========================================

export async function targetDeletePreview(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid target ID.");
    }

    const targets = await db(`
      SELECT
        t.id,
        t.target_name,
        t.target_status,
        p.project_name
      FROM productivity_targets AS t
      INNER JOIN projects AS p
        ON p.id = t.project_id
      WHERE t.id = ?
      LIMIT 1
    `, [Number(req.params.id)]);

    if (!targets.length) {
      return fail(res, "Target not found.", 404);
    }

    const counts = await db(`
      SELECT
        COUNT(*) AS accomplishment_count,
        SUM(a.accomplishment_status = 'Submitted') AS submitted_count,
        SUM(a.accomplishment_status = 'Verified') AS verified_count,
        SUM(a.accomplishment_status = 'Rejected') AS rejected_count,
        COALESCE(SUM(
          CASE WHEN a.accomplishment_status = 'Verified'
            THEN a.completed_quantity ELSE 0 END
        ), 0) AS verified_quantity,
        COALESCE(SUM(
          CASE WHEN a.accomplishment_status = 'Verified'
            THEN a.work_hours ELSE 0 END
        ), 0) AS verified_hours
      FROM work_accomplishments AS a
      WHERE a.target_id = ?
    `, [Number(req.params.id)]);

    const notificationCounts = await db(`
      SELECT COUNT(nr.id) AS notification_count
      FROM notification_recipients AS nr
      INNER JOIN notification_events AS e
        ON e.id = nr.notification_id
      WHERE e.source_module = 'Productivity'
        AND (
          (e.entity_type = 'productivity_target' AND e.entity_id = ?)
          OR (
            e.entity_type = 'work_accomplishment'
            AND e.entity_id IN (
              SELECT a.id
              FROM work_accomplishments AS a
              WHERE a.target_id = ?
            )
          )
        )
    `, [Number(req.params.id), Number(req.params.id)]);

    return ok(res, {
      ...targets[0],
      ...counts[0],
      relatedNotificationCount:
        Number(notificationCounts[0]?.notification_count) || 0
    });
  } catch (error) {
    return handleError(res, "TARGET DELETE PREVIEW", error);
  }
}

// ==========================================
// MANAGER - PERMANENTLY DELETE TARGET
// ==========================================

export async function deleteTarget(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid target ID.");
    }

    if (req.body?.confirmation !== "PERMANENT_DELETE") {
      return fail(res, "Explicit permanent-delete confirmation is required.", 400);
    }

    const result = await sequelize.transaction(async transaction => {
      const target = await ProductivityTarget.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!target) {
        return { error: "not_found" };
      }

      const accomplishments = await WorkAccomplishment.findAll({
        attributes: [
          "id",
          "worker_id",
          "accomplishment_status",
          "completed_quantity",
          "work_hours"
        ],
        where: { target_id: target.id },
        raw: true,
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      const [workers, supervisors] = await Promise.all([
        targetRecipientIds(target, transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      const statusCounts = accomplishments.reduce((counts, record) => {
        const status = record.accomplishment_status;
        counts[status] = (counts[status] || 0) + 1;

        if (status === "Verified") {
          counts.verifiedQuantity += Number(record.completed_quantity) || 0;
          counts.verifiedHours += Number(record.work_hours) || 0;
        }

        return counts;
      }, {
        Submitted: 0,
        Verified: 0,
        Rejected: 0,
        verifiedQuantity: 0,
        verifiedHours: 0
      });

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Productivity Target Permanently Deleted",
        recordId: target.id,
        description: {
          target: {
            id: target.id,
            project_id: target.project_id,
            task_id: target.task_id,
            target_name: target.target_name,
            target_status: target.target_status
          },
          deleted_accomplishment_count: accomplishments.length,
          deleted_accomplishment_status_counts: statusCounts
        },
        transaction
      });

      await removeTargetProductivityNotifications({
        targetId: target.id,
        transaction
      });

      if (accomplishments.length) {
        await WorkAccomplishment.destroy({
          where: { target_id: target.id },
          transaction
        });
      }

      await target.destroy({ transaction });

      await createNotificationEvent({
        eventKey: `productivity:target:deleted:${target.id}:${auditId}`,
        eventType: "target_deleted",
        title: "Productivity target deleted",
        message: `${notificationActorName(req)} permanently deleted "${target.target_name}" and its ${accomplishments.length} related work record(s).`,
        entityType: "productivity_target_deleted",
        entityId: target.id,
        actorUserId: req.user.id,
        recipients: [...workers, ...supervisors],
        targetPath: "/productivity/worker#targets",
        transaction
      });

      return {
        deleted: true,
        accomplishmentCount: accomplishments.length,
        verifiedCount: statusCounts.Verified
      };
    });

    if (result.error === "not_found") {
      return fail(res, "Target not found.", 404);
    }

    return ok(res, result);
  } catch (error) {
    if (
      error.name === "SequelizeForeignKeyConstraintError" ||
      error.original?.code === "ER_ROW_IS_REFERENCED_2"
    ) {
      return fail(
        res,
        "The target has dependent productivity records that could not be safely removed.",
        409
      );
    }

    return handleError(res, "DELETE TARGET", error);
  }
}

// ==========================================
// MANAGER - PREVIEW WORKER RECORD DELETION
// ==========================================

export async function workerProductivityDeletePreview(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.workerId)) {
      return fail(res, "Invalid Worker ID.");
    }

    const workers = await db(`
      SELECT
        w.id,
        w.user_id,
        w.employment_status,
        u.account_status,
        TRIM(CONCAT_WS(' ',
          NULLIF(w.first_name, ''),
          NULLIF(w.middle_name, ''),
          NULLIF(w.last_name, '')
        )) AS worker_name
      FROM workers AS w
      LEFT JOIN users AS u
        ON u.id = w.user_id
      WHERE w.id = ?
      LIMIT 1
    `, [Number(req.params.workerId)]);

    if (!workers.length) {
      return fail(res, "Worker profile not found.", 404);
    }

    const workerId = Number(req.params.workerId);
    const [reviewCounts, accomplishmentCounts, notifications] =
      await Promise.all([
        db(`
          SELECT COUNT(*) AS review_count
          FROM productivity_reviews
          WHERE worker_id = ?
        `, [workerId]),
        db(`
          SELECT
            accomplishment_status AS status,
            COUNT(*) AS record_count,
            COALESCE(SUM(completed_quantity), 0) AS quantity,
            COALESCE(SUM(work_hours), 0) AS hours
          FROM work_accomplishments
          WHERE worker_id = ?
          GROUP BY accomplishment_status
        `, [workerId]),
        workers[0].user_id
          ? db(`
            SELECT COUNT(nr.id) AS notification_count
            FROM notification_recipients AS nr
            INNER JOIN notification_events AS e
              ON e.id = nr.notification_id
            WHERE nr.user_id = ?
              AND e.source_module = 'Productivity'
              AND (
                (
                  e.entity_type = 'work_accomplishment'
                  AND e.entity_id IN (
                    SELECT a.id
                    FROM work_accomplishments AS a
                    WHERE a.worker_id = ?
                  )
                )
                OR (
                  e.entity_type = 'productivity_review'
                  AND e.entity_id IN (
                    SELECT r.id
                    FROM productivity_reviews AS r
                    WHERE r.worker_id = ?
                  )
                )
              )
          `, [workers[0].user_id, workerId, workerId])
          : Promise.resolve([{ notification_count: 0 }])
      ]);

    const accomplishmentSummary = {
      total: 0,
      submitted: 0,
      verified: 0,
      rejected: 0,
      verifiedQuantity: 0,
      verifiedHours: 0
    };

    for (const row of accomplishmentCounts) {
      const count = Number(row.record_count) || 0;
      accomplishmentSummary.total += count;
      accomplishmentSummary[String(row.status).toLowerCase()] = count;

      if (row.status === "Verified") {
        accomplishmentSummary.verifiedQuantity =
          Number(row.quantity) || 0;
        accomplishmentSummary.verifiedHours =
          Number(row.hours) || 0;
      }
    }

    return ok(res, {
      ...workers[0],
      reviewCount: Number(reviewCounts[0]?.review_count) || 0,
      accomplishmentSummary,
      relatedNotificationCount:
        Number(notifications[0]?.notification_count) || 0
    });
  } catch (error) {
    return handleError(res, "WORKER DELETE PREVIEW", error);
  }
}

// ==========================================
// MANAGER - PERMANENTLY DELETE WORKER RECORDS
// ==========================================

export async function deleteWorkerProductivityRecords(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.workerId)) {
      return fail(res, "Invalid Worker ID.");
    }

    if (req.body?.confirmation !== "PERMANENT_DELETE") {
      return fail(res, "Explicit permanent-delete confirmation is required.", 400);
    }

    const workerId = Number(req.params.workerId);

    const result = await sequelize.transaction(async transaction => {
      const workers = await sequelize.query(`
        SELECT id, user_id, employment_status, first_name, middle_name, last_name
        FROM workers
        WHERE id = ?
        LIMIT 1
        FOR UPDATE
      `, {
        replacements: [workerId],
        transaction,
        type: QueryTypes.SELECT
      });

      if (!workers.length) {
        return { error: "not_found" };
      }

      const reviewIds = await sequelize.query(`
        SELECT id
        FROM productivity_reviews
        WHERE worker_id = ?
        FOR UPDATE
      `, {
        replacements: [workerId],
        transaction,
        type: QueryTypes.SELECT
      });

      const accomplishments = await sequelize.query(`
        SELECT id, accomplishment_status, completed_quantity, work_hours
        FROM work_accomplishments
        WHERE worker_id = ?
        FOR UPDATE
      `, {
        replacements: [workerId],
        transaction,
        type: QueryTypes.SELECT
      });

      const reviewRecordIds = reviewIds.map(record => Number(record.id));
      const accomplishmentIds = accomplishments.map(
        record => Number(record.id)
      );
      const worker = workers[0];
      const workerName = String(
        [worker.first_name, worker.middle_name, worker.last_name]
          .filter(Boolean)
          .join(" ")
      ).trim();
      const accomplishmentSummary = accomplishments.reduce(
        (summary, record) => {
          const status = String(record.accomplishment_status).toLowerCase();
          summary[status] = (summary[status] || 0) + 1;

          if (record.accomplishment_status === "Verified") {
            summary.verifiedQuantity +=
              Number(record.completed_quantity) || 0;
            summary.verifiedHours += Number(record.work_hours) || 0;
          }

          return summary;
        },
        {
          submitted: 0,
          verified: 0,
          rejected: 0,
          verifiedQuantity: 0,
          verifiedHours: 0
        }
      );

      await writeAuditLog({
        userId: req.user.id,
        action: "Worker Productivity Records Permanently Deleted",
        recordId: workerId,
        description: {
          worker_id: workerId,
          worker_name: workerName,
          deleted_review_count: reviewRecordIds.length,
          deleted_accomplishment_count: accomplishmentIds.length,
          accomplishment_status_counts: accomplishmentSummary,
          worker_profile_preserved: true,
          user_account_preserved: true,
          task_assignments_preserved: true
        },
        transaction
      });

      if (worker.user_id) {
        await removeWorkerProductivityNotifications({
          workerId,
          recipientUserId: Number(worker.user_id),
          transaction
        });
      }

      if (accomplishments.length) {
        await WorkAccomplishment.destroy({
          where: { worker_id: workerId },
          transaction
        });
      }

      if (reviewRecordIds.length) {
        await ProductivityReview.destroy({
          where: { worker_id: workerId },
          transaction
        });
      }

      return {
        deleted: true,
        workerId,
        reviewCount: reviewRecordIds.length,
        accomplishmentCount: accomplishmentIds.length,
        accomplishmentSummary
      };
    });

    if (result.error === "not_found") {
      return fail(res, "Worker profile not found.", 404);
    }

    return ok(res, result);
  } catch (error) {
    if (
      error.name === "SequelizeForeignKeyConstraintError" ||
      error.original?.code === "ER_ROW_IS_REFERENCED_2"
    ) {
      return fail(
        res,
        "Some Worker productivity records have dependencies that could not be safely removed.",
        409
      );
    }

    return handleError(res, "DELETE WORKER PRODUCTIVITY RECORDS", error);
  }
}

// ==========================================
// WORKER - SUBMIT ACCOMPLISHMENT
// ==========================================

export async function submitAccomplishment(req, res) {
  try {
    if (!workerRole(req)) {
      return fail(res, "Worker access required.", 403);
    }

    const profile = await buildoraApi.ownWorker(
      req.user.id
    );

    if (
      !profile ||
      profile.status !== "Active"
    ) {
      return fail(
        res,
        "An active Workforce worker profile is required.",
        403
      );
    }

    const b = req.body || {};

    if (!idOK(b.target_id)) {
      return fail(res, "Invalid target ID.");
    }

    const target = await ProductivityTarget.findByPk(
      b.target_id
    );

    if (!target) {
      return fail(res, "Target not found.", 404);
    }

    if ([
      "Completed",
      "Cancelled"
    ].includes(target.target_status)) {
      return fail(
        res,
        "This target no longer accepts submissions."
      );
    }

    if (!(await buildoraApi.workerCanAccessTarget(
      profile.id,
      target
    ))) {
      return fail(
        res,
        "You are not assigned to this target.",
        403
      );
    }

    if (
      !positive(b.completed_quantity) ||
      !positive(b.work_hours) ||
      Number(b.work_hours) > 24 ||
      !dateOK(b.accomplishment_date) ||
      b.accomplishment_date <
        dateString(target.start_date) ||
      b.accomplishment_date >
        dateString(target.end_date)
    ) {
      return fail(
        res,
        "Invalid accomplishment details."
      );
    }

    const record = await sequelize.transaction(async transaction => {
      const accomplishment = await WorkAccomplishment.create({
        target_id: target.id,
        worker_id: profile.id,
        accomplishment_date: b.accomplishment_date,
        completed_quantity: Number(b.completed_quantity),
        work_hours: Number(b.work_hours),
        accomplishment_status: "Submitted",
        remarks: String(b.remarks || "").trim()
      }, { transaction });

      const [managers, supervisors] = await Promise.all([
        managerUserIds(transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      await createNotificationEvent({
        eventKey: `productivity:accomplishment:submitted:${accomplishment.id}`,
        eventType: "accomplishment_submitted",
        title: "Work accomplishment submitted",
        message: `${notificationActorName(req)} submitted work for "${target.target_name}".`,
        entityType: "work_accomplishment",
        entityId: accomplishment.id,
        actorUserId: req.user.id,
        recipients: [...managers, ...supervisors],
        targetPath: "/productivity/supervisor#accomplishments",
        transaction
      });

      return accomplishment;
    });

    return ok(res, record, 201);

  } catch (error) {
    return handleError(res, "SUBMIT ACCOMPLISHMENT", error);
  }
}

// ==========================================
// WORKER - EDIT OWN SUBMITTED ACCOMPLISHMENT
// ==========================================

export async function updateAccomplishment(req, res) {
  try {
    if (!workerRole(req)) {
      return fail(res, "Worker access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid accomplishment ID.");
    }

    const profile = await buildoraApi.ownWorker(req.user.id);

    if (!profile || profile.status !== "Active") {
      return fail(
        res,
        "An active Workforce worker profile is required.",
        403
      );
    }

    const body = req.body || {};
    const quantity = Number(body.completed_quantity);
    const hours = Number(body.work_hours);
    const remarks = String(body.remarks || "").trim();

    if (
      !dateOK(body.accomplishment_date) ||
      !positive(quantity) ||
      quantity > 99999999.99 ||
      !positive(hours) ||
      hours > 24 ||
      remarks.length > 10000
    ) {
      return fail(res, "Invalid accomplishment details.");
    }

    const updated = await sequelize.transaction(async transaction => {
      const record = await WorkAccomplishment.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!record || Number(record.worker_id) !== Number(profile.id)) {
        return { error: "not_found" };
      }

      if (record.accomplishment_status !== "Submitted") {
        return { error: "finalized" };
      }

      const target = await ProductivityTarget.findByPk(
        record.target_id,
        { transaction }
      );

      if (!target) {
        return { error: "target_not_found" };
      }

      if (
        body.accomplishment_date < dateString(target.start_date) ||
        body.accomplishment_date > dateString(target.end_date)
      ) {
        return { error: "invalid_date" };
      }

      if (!(await buildoraApi.workerCanAccessTarget(
        profile.id,
        target,
        transaction
      ))) {
        return { error: "not_assigned" };
      }

      const before = {
        accomplishment_date: dateString(record.accomplishment_date),
        completed_quantity: Number(record.completed_quantity),
        work_hours: Number(record.work_hours),
        remarks: record.remarks || ""
      };

      const after = {
        accomplishment_date: body.accomplishment_date,
        completed_quantity: quantity,
        work_hours: hours,
        remarks
      };

      const changed = Object.keys(after).some(
        key => String(before[key] ?? "") !== String(after[key] ?? "")
      );

      if (!changed) {
        return { record };
      }

      await record.update(after, { transaction });

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Submitted Accomplishment Updated",
        recordId: record.id,
        description: { before, after },
        transaction
      });

      const [managers, supervisors] = await Promise.all([
        managerUserIds(transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      await createNotificationEvent({
        eventKey: `productivity:accomplishment:updated:${record.id}:${auditId}`,
        eventType: "accomplishment_updated",
        title: "Submitted work updated",
        message: `${notificationActorName(req)} updated a submitted accomplishment for "${target.target_name}".`,
        entityType: "work_accomplishment",
        entityId: record.id,
        actorUserId: req.user.id,
        recipients: [...managers, ...supervisors],
        targetPath: "/productivity/supervisor#accomplishments",
        transaction
      });

      return { record };
    });

    if (updated.error === "not_found") {
      return fail(res, "Submitted accomplishment not found.", 404);
    }

    if (updated.error === "finalized") {
      return fail(
        res,
        "Only Submitted accomplishments can be edited.",
        409
      );
    }

    if (updated.error === "target_not_found") {
      return fail(res, "Related target not found.", 404);
    }

    if (updated.error === "invalid_date") {
      return fail(
        res,
        "Work date must be within the target date range."
      );
    }

    if (updated.error === "not_assigned") {
      return fail(res, "You are no longer assigned to this target.", 403);
    }

    return ok(res, updated.record);
  } catch (error) {
    return handleError(res, "UPDATE ACCOMPLISHMENT", error);
  }
}

// ==========================================
// WORKER - WITHDRAW SUBMITTED ACCOMPLISHMENT
// ==========================================

export async function withdrawAccomplishment(req, res) {
  try {
    if (!workerRole(req)) {
      return fail(res, "Worker access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid accomplishment ID.");
    }

    const profile = await buildoraApi.ownWorker(req.user.id);

    if (!profile || profile.status !== "Active") {
      return fail(
        res,
        "An active Workforce worker profile is required.",
        403
      );
    }

    const result = await sequelize.transaction(async transaction => {
      const record = await WorkAccomplishment.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!record || Number(record.worker_id) !== Number(profile.id)) {
        return { error: "not_found" };
      }

      if (record.accomplishment_status !== "Submitted") {
        return { error: "finalized" };
      }

      const target = await ProductivityTarget.findByPk(
        record.target_id,
        { transaction }
      );

      if (!target) {
        return { error: "target_not_found" };
      }

      const [managers, supervisors] = await Promise.all([
        managerUserIds(transaction),
        supervisorUserIds(target.project_id, transaction)
      ]);

      const before = {
        target_id: record.target_id,
        worker_id: record.worker_id,
        accomplishment_date: dateString(record.accomplishment_date),
        completed_quantity: Number(record.completed_quantity),
        work_hours: Number(record.work_hours),
        accomplishment_status: record.accomplishment_status,
        verified_by: record.verified_by,
        verified_at: record.verified_at,
        remarks: record.remarks || ""
      };

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Accomplishment Withdrawn",
        recordId: record.id,
        description: {
          accomplishment: before,
          target_id: target.id,
          target_name: target.target_name
        },
        transaction
      });

      await createNotificationEvent({
        eventKey: `productivity:accomplishment:withdrawn:${record.id}:${auditId}`,
        eventType: "accomplishment_withdrawn",
        title: "Work accomplishment withdrawn",
        message: `${notificationActorName(req)} withdrew a submitted accomplishment for "${target.target_name}".`,
        entityType: "work_accomplishment",
        entityId: record.id,
        actorUserId: req.user.id,
        recipients: [...managers, ...supervisors],
        targetPath: "/productivity/supervisor#accomplishments",
        transaction
      });

      await record.destroy({ transaction });

      return { withdrawn: true };
    });

    if (result.error === "not_found") {
      return fail(res, "Submitted accomplishment not found.", 404);
    }

    if (result.error === "finalized") {
      return fail(
        res,
        "Only Submitted accomplishments can be withdrawn.",
        409
      );
    }

    if (result.error === "target_not_found") {
      return fail(res, "Related target not found.", 404);
    }

    return ok(res, result);
  } catch (error) {
    if (
      error.name === "SequelizeForeignKeyConstraintError" ||
      error.original?.code === "ER_ROW_IS_REFERENCED_2"
    ) {
      return fail(
        res,
        "This accomplishment is referenced by other records and cannot be withdrawn.",
        409
      );
    }

    return handleError(res, "WITHDRAW ACCOMPLISHMENT", error);
  }
}

// ==========================================
// SUPERVISOR - EDIT ACCOMPLISHMENT REMARKS
// ==========================================

export async function updateAccomplishmentRemarks(req, res) {
  try {
    if (!supervisor(req)) {
      return fail(res, "Site Supervisor access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid accomplishment ID.");
    }

    if (
      typeof req.body?.remarks !== "string" ||
      req.body.remarks.trim().length > 10000
    ) {
      return fail(res, "Invalid verification remarks.");
    }

    const remarks = req.body.remarks.trim();

    const updated = await sequelize.transaction(async transaction => {
      const record = await WorkAccomplishment.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!record) {
        return { error: "not_found" };
      }

      const target = await ProductivityTarget.findByPk(
        record.target_id,
        { transaction }
      );

      if (!target) {
        return { error: "target_not_found" };
      }

      if (!(await buildoraApi.supervisorCanVerify(
        req.user.id,
        target.project_id,
        transaction
      ))) {
        return { error: "not_assigned" };
      }

      const before = {
        accomplishment_status: record.accomplishment_status,
        remarks: record.remarks || ""
      };

      if (before.remarks === remarks) {
        return { record };
      }

      await record.update({ remarks }, { transaction });

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Accomplishment Remarks Updated",
        recordId: record.id,
        description: {
          before,
          after: {
            accomplishment_status: record.accomplishment_status,
            remarks
          }
        },
        transaction
      });

      await createNotificationEvent({
        eventKey: `productivity:accomplishment:remarks:${record.id}:${auditId}`,
        eventType: "accomplishment_remarks_updated",
        title: "Accomplishment details updated",
        message: `${notificationActorName(req)} updated verification remarks for "${target.target_name}".`,
        entityType: "work_accomplishment",
        entityId: record.id,
        actorUserId: req.user.id,
        recipients: await managerUserIds(transaction),
        targetPath: "/productivity/manager#accomplishments",
        transaction
      });

      return { record };
    });

    if (updated.error === "not_found") {
      return fail(res, "Accomplishment not found.", 404);
    }

    if (updated.error === "target_not_found") {
      return fail(res, "Related target not found.", 404);
    }

    if (updated.error === "not_assigned") {
      return fail(
        res,
        "You are not assigned to this project.",
        403
      );
    }

    return ok(res, updated.record);
  } catch (error) {
    return handleError(res, "UPDATE ACCOMPLISHMENT REMARKS", error);
  }
}

// ==========================================
// SUPERVISOR - REMOVE OWN UNFINALIZED REMARKS
// ==========================================

export async function deleteAccomplishmentRemarks(req, res) {
  try {
    if (!supervisor(req)) {
      return fail(res, "Site Supervisor access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid accomplishment ID.");
    }

    const result = await sequelize.transaction(async transaction => {
      const record = await WorkAccomplishment.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!record) {
        return { error: "not_found" };
      }

      if (record.accomplishment_status !== "Submitted") {
        return { error: "finalized" };
      }

      const target = await ProductivityTarget.findByPk(
        record.target_id,
        { transaction }
      );

      if (!target) {
        return { error: "target_not_found" };
      }

      if (!(await buildoraApi.supervisorCanVerify(
        req.user.id,
        target.project_id,
        transaction
      ))) {
        return { error: "not_assigned" };
      }

      const audits = await sequelize.query(`
        SELECT user_id, action, description
        FROM audit_logs
        WHERE module_name = 'Productivity'
          AND record_id = ?
          AND action IN (
            'Accomplishment Remarks Updated',
            'Accomplishment Remarks Removed',
            'Submitted Accomplishment Updated',
            'Accomplishment Verified',
            'Accomplishment Rejected'
          )
        ORDER BY id DESC
        LIMIT 1
      `, {
        replacements: [record.id],
        transaction,
        type: QueryTypes.SELECT
      });

      const latest = audits[0];
      let details = null;

      if (latest) {
        try {
          details = typeof latest.description === "string"
            ? JSON.parse(latest.description)
            : latest.description;
        } catch {
          details = null;
        }
      }

      if (
        !latest ||
        latest.action !== "Accomplishment Remarks Updated" ||
        Number(latest.user_id) !== Number(req.user.id) ||
        details?.after?.remarks !== (record.remarks || "") ||
        typeof details?.before?.remarks !== "string"
      ) {
        return { error: "not_owner" };
      }

      const before = {
        accomplishment_status: record.accomplishment_status,
        remarks: record.remarks || ""
      };
      const restoredRemarks = details.before.remarks;

      await record.update(
        { remarks: restoredRemarks },
        { transaction }
      );

      await writeAuditLog({
        userId: req.user.id,
        action: "Accomplishment Remarks Removed",
        recordId: record.id,
        description: {
          before,
          after: {
            accomplishment_status: record.accomplishment_status,
            remarks: restoredRemarks
          }
        },
        transaction
      });

      return { record };
    });

    if (result.error === "not_found") {
      return fail(res, "Accomplishment not found.", 404);
    }

    if (result.error === "finalized") {
      return fail(
        res,
        "Remarks on finalized decisions cannot be removed.",
        409
      );
    }

    if (result.error === "target_not_found") {
      return fail(res, "Related target not found.", 404);
    }

    if (result.error === "not_assigned") {
      return fail(
        res,
        "You are not assigned to this project.",
        403
      );
    }

    if (result.error === "not_owner") {
      return fail(
        res,
        "Only the supervisor who last edited these remarks can remove them.",
        403
      );
    }

    return ok(res, result.record);
  } catch (error) {
    return handleError(
      res,
      "DELETE ACCOMPLISHMENT REMARKS",
      error
    );
  }
}

// ==========================================
// SUPERVISOR - VERIFY OR REJECT
// ==========================================

export async function verifyAccomplishment(req, res) {
  try {
    if (!supervisor(req)) {
      return fail(
        res,
        "Site Supervisor access required.",
        403
      );
    }

    if (!idOK(req.params.id)) {
      return fail(
        res,
        "Invalid accomplishment ID."
      );
    }

    const status = req.body?.status;
    const remarks = String(
      req.body?.remarks || ""
    ).trim();

    if (!["Verified", "Rejected"].includes(status)) {
      return fail(
        res,
        "Invalid verification status."
      );
    }

    if (status === "Rejected" && !remarks) {
      return fail(
        res,
        "Rejection reason is required."
      );
    }

    const record = await WorkAccomplishment.findByPk(
      req.params.id
    );

    if (!record) {
      return fail(
        res,
        "Accomplishment not found.",
        404
      );
    }

    const target = await ProductivityTarget.findByPk(
      record.target_id
    );

    if (!target) {
      return fail(
        res,
        "Related target not found.",
        404
      );
    }

    const allowed =
      await buildoraApi.supervisorCanVerify(
        req.user.id,
        target.project_id
      );

    if (!allowed) {
      return fail(
        res,
        "You are not assigned to verify this project.",
        403
      );
    }

    const workerProfile = await buildoraApi.workerById(
      record.worker_id
    );

    const updated = await sequelize.transaction(async transaction => {
      const before = {
        accomplishment_status: record.accomplishment_status,
        verified_by: record.verified_by,
        remarks: record.remarks
      };

      const [updatedCount] = await WorkAccomplishment.update(
        {
          accomplishment_status: status,
          verified_by: req.user.id,
          verified_at: new Date(),
          remarks: remarks || record.remarks || ""
        },
        {
          where: {
            id: record.id,
            accomplishment_status: "Submitted"
          },
          transaction
        }
      );

      if (!updatedCount) {
        return null;
      }

      await writeAuditLog({
        userId: req.user.id,
        action: `Accomplishment ${status}`,
        recordId: record.id,
        description: {
          before,
          after: {
            accomplishment_status: status,
            verified_by: req.user.id,
            remarks: remarks || record.remarks || ""
          }
        },
        transaction
      });

      const [workerId, managers] = await Promise.all([
        workerAccountId(record.worker_id, transaction),
        managerUserIds(transaction)
      ]);

      await createNotificationEvent({
        eventKey: `productivity:accomplishment:${status.toLowerCase()}:${record.id}`,
        eventType: `accomplishment_${status.toLowerCase()}`,
        title: `Accomplishment ${status.toLowerCase()}`,
        message: `Work submitted by ${workerProfile?.name || "a worker"} for "${target.target_name}" was ${status.toLowerCase()} by ${notificationActorName(req)}.`,
        entityType: "work_accomplishment",
        entityId: record.id,
        actorUserId: req.user.id,
        recipients: [...managers, workerId],
        targetPath: "/productivity/worker#history",
        transaction
      });

      return WorkAccomplishment.findByPk(
        record.id,
        { transaction }
      );
    });

    if (!updated) {
      return fail(
        res,
        "Accomplishment already reviewed.",
        409
      );
    }

    return ok(
      res,
      updated
    );

  } catch (error) {
    return handleError(
      res,
      "VERIFY ACCOMPLISHMENT",
      error
    );
  }
}

// ==========================================
// MANAGER - CREATE PERFORMANCE REVIEW
// ==========================================

export async function createReview(req, res) {
  try {
    if (!manager(req)) {
      return fail(
        res,
        "Manager access required.",
        403
      );
    }

    const b = req.body || {};
    const score = Number(b.productivity_score);

    if (
      !idOK(b.worker_id) ||
      !dateOK(b.review_start_date) ||
      !dateOK(b.review_end_date) ||
      b.review_end_date < b.review_start_date ||
      b.productivity_score === "" ||
      b.productivity_score == null ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100 ||
      ![
        "Excellent",
        "Good",
        "Average",
        "Needs Improvement"
      ].includes(b.performance_rating)
    ) {
      return fail(
        res,
        "Invalid performance review details."
      );
    }

    const worker = await buildoraApi.workerById(
      b.worker_id
    );

    if (!worker) {
      return fail(
        res,
        "Worker not found.",
        404
      );
    }

    const record = await sequelize.transaction(async transaction => {
      const review = await ProductivityReview.create({
        worker_id: Number(b.worker_id),
        reviewed_by: req.user.id,
        review_start_date: b.review_start_date,
        review_end_date: b.review_end_date,
        productivity_score: score,
        performance_rating: b.performance_rating,
        comments: String(b.comments || "").trim()
      }, { transaction });

      const accountId = await workerAccountId(
        worker.id,
        transaction
      );

      await createNotificationEvent({
        eventKey: `productivity:review:created:${review.id}`,
        eventType: "performance_review_created",
        title: "New performance review",
        message: `${notificationActorName(req)} created a performance review for you.`,
        entityType: "productivity_review",
        entityId: review.id,
        actorUserId: req.user.id,
        recipients: [accountId],
        targetPath: "/productivity/worker#reviews",
        transaction
      });

      return review;
    });

    return ok(res, record, 201);

  } catch (error) {
    return handleError(
      res,
      "CREATE REVIEW",
      error
    );
  }
}

// ==========================================
// MANAGER - EDIT PERFORMANCE REVIEW
// ==========================================

export async function updateReview(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid review ID.");
    }

    const body = req.body || {};
    const score = Number(body.productivity_score);
    const comments = String(body.comments || "").trim();

    if (
      !dateOK(body.review_start_date) ||
      !dateOK(body.review_end_date) ||
      body.review_end_date < body.review_start_date ||
      body.productivity_score === "" ||
      body.productivity_score == null ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100 ||
      ![
        "Excellent",
        "Good",
        "Average",
        "Needs Improvement"
      ].includes(body.performance_rating) ||
      comments.length > 10000
    ) {
      return fail(res, "Invalid performance review details.");
    }

    const review = await sequelize.transaction(async transaction => {
      const record = await ProductivityReview.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!record) {
        return null;
      }

      const before = {
        review_start_date: dateString(record.review_start_date),
        review_end_date: dateString(record.review_end_date),
        productivity_score: Number(record.productivity_score),
        performance_rating: record.performance_rating,
        comments: record.comments || ""
      };

      const after = {
        review_start_date: body.review_start_date,
        review_end_date: body.review_end_date,
        productivity_score: score,
        performance_rating: body.performance_rating,
        comments
      };

      const changed = Object.keys(after).some(
        key => String(before[key] ?? "") !== String(after[key] ?? "")
      );

      if (!changed) {
        return record;
      }

      await record.update(after, { transaction });

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Performance Review Updated",
        recordId: record.id,
        description: { before, after },
        transaction
      });

      await createNotificationEvent({
        eventKey: `productivity:review:updated:${record.id}:${auditId}`,
        eventType: "performance_review_updated",
        title: "Performance review updated",
        message: `${notificationActorName(req)} updated your performance review.`,
        entityType: "productivity_review",
        entityId: record.id,
        actorUserId: req.user.id,
        recipients: [
          await workerAccountId(record.worker_id, transaction)
        ],
        targetPath: "/productivity/worker#reviews",
        transaction
      });

      return record;
    });

    if (!review) {
      return fail(res, "Performance review not found.", 404);
    }

    return ok(res, review);
  } catch (error) {
    return handleError(res, "UPDATE REVIEW", error);
  }
}

// ==========================================
// MANAGER - DELETE PERFORMANCE REVIEW
// ==========================================

export async function deleteReview(req, res) {
  try {
    if (!manager(req)) {
      return fail(res, "Manager access required.", 403);
    }

    if (!idOK(req.params.id)) {
      return fail(res, "Invalid review ID.");
    }

    const result = await sequelize.transaction(async transaction => {
      const review = await ProductivityReview.findByPk(
        req.params.id,
        { transaction, lock: transaction.LOCK.UPDATE }
      );

      if (!review) {
        return { error: "not_found" };
      }

      const before = {
        worker_id: review.worker_id,
        reviewed_by: review.reviewed_by,
        review_start_date: dateString(review.review_start_date),
        review_end_date: dateString(review.review_end_date),
        productivity_score: review.productivity_score == null
          ? null
          : Number(review.productivity_score),
        performance_rating: review.performance_rating,
        comments: review.comments || "",
        created_at: review.created_at,
        updated_at: review.updated_at
      };

      const accountId = await workerAccountId(
        review.worker_id,
        transaction
      );

      const auditId = await writeAuditLog({
        userId: req.user.id,
        action: "Performance Review Deleted",
        recordId: review.id,
        description: { review: before },
        transaction
      });

      await createNotificationEvent({
        eventKey: `productivity:review:deleted:${review.id}:${auditId}`,
        eventType: "performance_review_deleted",
        title: "Performance review removed",
        message: `${notificationActorName(req)} removed a performance review.`,
        entityType: "productivity_review",
        entityId: review.id,
        actorUserId: req.user.id,
        recipients: [accountId],
        targetPath: "/productivity/worker#reviews",
        transaction
      });

      await review.destroy({ transaction });

      return { deleted: true };
    });

    if (result.error === "not_found") {
      return fail(res, "Performance review not found.", 404);
    }

    return ok(res, result);
  } catch (error) {
    if (
      error.name === "SequelizeForeignKeyConstraintError" ||
      error.original?.code === "ER_ROW_IS_REFERENCED_2"
    ) {
      return fail(
        res,
        "This performance review is referenced by other records and cannot be removed.",
        409
      );
    }

    return handleError(res, "DELETE REVIEW", error);
  }
}

// ==========================================
// MANAGER - PRODUCTIVITY REPORTS
// ==========================================

export async function getReports(req, res) {
  try {
    if (!manager(req)) {
      return fail(
        res,
        "Manager access required.",
        403
      );
    }

    return ok(
      res,
      await productivityReports()
    );

  } catch (error) {
    return handleError(res, "REPORTS", error);
  }
}
