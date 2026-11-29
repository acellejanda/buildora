import { QueryTypes } from "sequelize";
import { sequelize } from "../../models/db.js";

const ok = (res, data) =>
  res.json({ success: true, data });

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

export async function listNotifications(req, res, next) {
  try {
    const userId = req.user.id;
    const limitValue = Number(req.query?.limit || 5);

    // Supports both ?page=2&limit=5 and the old ?limit=5&offset=5
    const hasPage = req.query?.page !== undefined;
    const pageValue = Number(req.query?.page || 1);
    const offsetValue = hasPage
      ? (pageValue - 1) * limitValue
      : Number(req.query?.offset || 0);

    if (
      !Number.isSafeInteger(limitValue) ||
      limitValue < 1 ||
      limitValue > 50 ||
      (hasPage && (!Number.isSafeInteger(pageValue) || pageValue < 1)) ||
      !Number.isSafeInteger(offsetValue) ||
      offsetValue < 0
    ) {
      return fail(res, "Invalid notification page.");
    }

    const [notifications, counts] = await Promise.all([
      sequelize.query(`
        SELECT
          nr.id AS recipient_id,
          e.id,
          e.event_type AS type,
          e.title,
          e.message,
          e.entity_type AS reference_type,
          e.entity_id AS reference_id,
          e.target_path,
          nr.read_at,
          e.occurred_at AS created_at
        FROM notification_recipients AS nr
        INNER JOIN notification_events AS e
          ON e.id = nr.notification_id
        WHERE nr.user_id = ?
        ORDER BY e.occurred_at DESC, e.id DESC
        LIMIT ? OFFSET ?
      `, {
        replacements: [userId, limitValue, offsetValue],
        type: QueryTypes.SELECT
      }),
      sequelize.query(`
        SELECT
          COUNT(*) AS total,
          SUM(nr.read_at IS NULL) AS unread_count
        FROM notification_recipients AS nr
        WHERE nr.user_id = ?
      `, {
        replacements: [userId],
        type: QueryTypes.SELECT
      })
    ]);

    const total = Number(counts[0]?.total) || 0;

    return ok(res, {
      notifications,
      total,
      unreadCount: Number(counts[0]?.unread_count) || 0,
      page: Math.floor(offsetValue / limitValue) + 1,
      limit: limitValue,
      totalPages: Math.max(1, Math.ceil(total / limitValue)),
      hasMore: offsetValue + notifications.length < total
    });
  } catch (error) {
    next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!idOK(req.params.id)) {
      return fail(res, "Invalid notification ID.");
    }

    const rows = await sequelize.query(`
      SELECT id
      FROM notification_recipients
      WHERE id = ?
        AND user_id = ?
      LIMIT 1
    `, {
      replacements: [Number(req.params.id), req.user.id],
      type: QueryTypes.SELECT
    });

    if (!rows.length) {
      return fail(res, "Notification not found.", 404);
    }

    await sequelize.query(`
      UPDATE notification_recipients
      SET read_at = COALESCE(read_at, NOW())
      WHERE id = ?
        AND user_id = ?
    `, {
      replacements: [Number(req.params.id), req.user.id]
    });

    return ok(res, {
      recipientId: Number(req.params.id),
      read: true
    });
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await sequelize.query(`
      UPDATE notification_recipients
      SET read_at = NOW()
      WHERE user_id = ?
        AND read_at IS NULL
    `, {
      replacements: [req.user.id]
    });

    return ok(res, { read: true });
  } catch (error) {
    next(error);
  }
}