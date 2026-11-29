import { QueryTypes } from "sequelize";
import { sequelize } from "../models/db.js";

const select = (sql, replacements, transaction) =>
  sequelize.query(sql, {
    replacements,
    transaction,
    type: QueryTypes.SELECT
  });

export async function managerUserIds(transaction) {
  const rows = await select(`
    SELECT DISTINCT u.id
    FROM users AS u
    INNER JOIN user_roles AS ur
      ON ur.user_id = u.id
    INNER JOIN roles AS r
      ON r.id = ur.role_id
    WHERE r.role_name = ?
  `, ["Productivity Manager"], transaction);

  return rows.map(row => Number(row.id));
}

export async function supervisorUserIds(projectId, transaction) {
  const rows = await select(`
    SELECT DISTINCT u.id
    FROM project_supervisors AS ps
    INNER JOIN users AS u
      ON u.id = ps.supervisor_id
    INNER JOIN user_roles AS ur
      ON ur.user_id = u.id
    INNER JOIN roles AS r
      ON r.id = ur.role_id
    WHERE ps.project_id = ?
      AND ps.assignment_status = 'Active'
      AND r.role_name = ?
  `, [projectId, "Site Supervisor"], transaction);

  return rows.map(row => Number(row.id));
}

export async function workerAccountId(workerId, transaction) {
  const rows = await select(`
    SELECT u.id
    FROM workers AS w
    INNER JOIN users AS u
      ON u.id = w.user_id
    INNER JOIN user_roles AS ur
      ON ur.user_id = u.id
    INNER JOIN roles AS r
      ON r.id = ur.role_id
    WHERE w.id = ?
      AND r.role_name = ?
    LIMIT 1
  `, [workerId, "Worker"], transaction);

  return rows.length ? Number(rows[0].id) : null;
}

export async function targetRecipientIds(target, transaction) {
  const taskFilter = target.task_id == null
    ? ""
    : "AND ta.task_id = ?";

  const replacements = [
    target.project_id,
    "Assigned",
    "In Progress",
    "Worker"
  ];

  if (target.task_id != null) {
    replacements.splice(1, 0, target.task_id);
  }

  const rows = await select(`
    SELECT DISTINCT u.id
    FROM task_assignments AS ta
    INNER JOIN project_tasks AS pt
      ON pt.id = ta.task_id
    INNER JOIN workers AS w
      ON w.id = ta.worker_id
    INNER JOIN users AS u
      ON u.id = w.user_id
    INNER JOIN user_roles AS ur
      ON ur.user_id = u.id
    INNER JOIN roles AS r
      ON r.id = ur.role_id
    WHERE pt.project_id = ?
      ${taskFilter}
      AND ta.assignment_status IN (?, ?)
      AND r.role_name = ?
  `, replacements, transaction);

  return rows.map(row => Number(row.id));
}

export async function createNotificationEvent({
  eventKey,
  eventType,
  title,
  message,
  entityType,
  entityId,
  actorUserId,
  recipients,
  targetPath = null,
  transaction
}) {
  const recipientIds = [...new Set(
    (recipients || [])
      .map(Number)
      .filter(id => Number.isSafeInteger(id) && id > 0)
  )];

  if (!recipientIds.length) {
    return null;
  }

  const [eventResult] = await sequelize.query(`
    INSERT INTO notification_events
    (
      event_key,
      source_module,
      section_key,
      event_type,
      title,
      message,
      entity_type,
      entity_id,
      target_path,
      actor_user_id,
      occurred_at
    )
    VALUES (?, 'Productivity', 'productivity', ?, ?, ?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      id = LAST_INSERT_ID(id)
  `, {
    replacements: [
      eventKey,
      eventType,
      title,
      message,
      entityType,
      entityId,
      targetPath,
      actorUserId
    ],
    transaction
  });

  const eventId = Number(
    typeof eventResult === "number"
      ? eventResult
      : eventResult?.insertId
  );

  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    throw new Error("Unable to resolve the notification event ID.");
  }

  const values = recipientIds
    .map(() => "(?, ?)")
    .join(", ");

  const replacements = recipientIds.flatMap(userId => [
    eventId,
    userId
  ]);

  await sequelize.query(`
    INSERT INTO notification_recipients
      (notification_id, user_id)
    VALUES ${values}
    ON DUPLICATE KEY UPDATE
      id = LAST_INSERT_ID(id)
  `, {
    replacements,
    transaction
  });

  return eventId;
}

async function removeMatchingProductivityNotifications({
  condition,
  replacements,
  recipientUserId = null,
  transaction
}) {
  const recipientFilter = recipientUserId == null
    ? ""
    : "AND nr.user_id = ?";
  const recipientReplacements = recipientUserId == null
    ? replacements
    : [...replacements, recipientUserId];

  const [recipientResult] = await sequelize.query(`
    DELETE nr
    FROM notification_recipients AS nr
    INNER JOIN notification_events AS e
      ON e.id = nr.notification_id
    WHERE e.source_module = 'Productivity'
      AND (${condition})
      ${recipientFilter}
  `, {
    replacements: recipientReplacements,
    transaction
  });

  const [eventResult] = await sequelize.query(`
    DELETE e
    FROM notification_events AS e
    LEFT JOIN notification_recipients AS nr
      ON nr.notification_id = e.id
    WHERE e.source_module = 'Productivity'
      AND (${condition})
      AND nr.id IS NULL
  `, {
    replacements,
    transaction
  });

  return {
    removedRecipients: Number(recipientResult?.affectedRows) || 0,
    removedEvents: Number(eventResult?.affectedRows) || 0
  };
}

export async function removeTargetProductivityNotifications({
  targetId,
  transaction
}) {
  return removeMatchingProductivityNotifications({
    condition: `
      (e.entity_type = ? AND e.entity_id = ?)
      OR (
        e.entity_type = ?
        AND e.entity_id IN (
          SELECT a.id
          FROM work_accomplishments AS a
          WHERE a.target_id = ?
        )
      )
    `,
    replacements: [
      "productivity_target",
      targetId,
      "work_accomplishment",
      targetId
    ],
    transaction
  });
}

export async function removeWorkerProductivityNotifications({
  workerId,
  recipientUserId,
  transaction
}) {
  return removeMatchingProductivityNotifications({
    condition: `
      (
        e.entity_type = ?
        AND e.entity_id IN (
          SELECT a.id
          FROM work_accomplishments AS a
          WHERE a.worker_id = ?
        )
      )
      OR (
        e.entity_type = ?
        AND e.entity_id IN (
          SELECT r.id
          FROM productivity_reviews AS r
          WHERE r.worker_id = ?
        )
      )
    `,
    replacements: [
      "work_accomplishment",
      workerId,
      "productivity_review",
      workerId
    ],
    recipientUserId,
    transaction
  });
}
