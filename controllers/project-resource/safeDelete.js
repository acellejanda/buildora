import {
  rows,
  one,
  run,
  atomic
} from "../../models/project-resource/database.js";
import {
  check,
  id,
  success
} from "./helpers.js";
import {
  project,
  has,
  PM,
  RM
} from "./auth.js";

const rules = Object.freeze({
  project: {
    table: "projects",
    role: PM,
    status: "project_status",
    allowed: "Planning"
  },
  task: {
    table: "project_tasks",
    role: PM,
    status: "task_status",
    allowed: "Pending"
  },
  milestone: {
    table: "project_milestones",
    role: PM,
    status: "milestone_status",
    allowed: "Pending"
  },
  material: {
    table: "materials",
    role: RM
  },
  equipment: {
    table: "equipment",
    role: RM
  }
});

export const safeDelete = kind =>
  async (req, res) => {
    const rule = rules[kind];
    check(
      rule,
      404,
      "Unsupported delete operation"
    );
    check(
      has(req, rule.role),
      403,
      "Insufficient role permissions"
    );

    const recordId = id(req.params.id);

    await atomic(async transaction => {
      const record = await one(
        `SELECT * FROM \`${rule.table}\`
         WHERE id = :id
         FOR UPDATE`,
        { id: recordId },
        transaction
      );

      check(
        record,
        404,
        "Record not found"
      );

      if (
        ["project", "task", "milestone"].includes(kind)
      ) {
        const projectId =
          kind === "project"
            ? record.id
            : record.project_id;

        await project(
          req,
          projectId,
          "manage",
          transaction
        );

        check(
          record[rule.status] === rule.allowed,
          409,
          `Only ${rule.allowed} records can be deleted`
        );

        if (kind !== "project") {
          check(
            Number(record.progress_percentage) === 0,
            409,
            "Progress has already been recorded"
          );
        }
      }

      if (kind === "material") {
        check(
          Number(record.current_stock) === 0,
          409,
          "Cannot delete material with remaining stock"
        );
      }

      if (kind === "equipment") {
        check(
          record.equipment_status === "Available",
          409,
          "Equipment is not available for deletion"
        );
      }

      // Check all foreign-key references to prevent unwanted cascading deletes.
      const references = await rows(
        `SELECT
           TABLE_NAME AS table_name,
           COLUMN_NAME AS column_name
         FROM information_schema.KEY_COLUMN_USAGE
         WHERE REFERENCED_TABLE_SCHEMA = DATABASE()
           AND REFERENCED_TABLE_NAME = :table`,
        { table: rule.table },
        transaction
      );

      for (const reference of references) {
        const table = reference.table_name;
        const column = reference.column_name;

        check(
          /^[A-Za-z][A-Za-z0-9_]*$/.test(table) &&
          /^[A-Za-z][A-Za-z0-9_]*$/.test(column),
          500,
          "Invalid database reference"
        );

        const related = await one(
          `SELECT 1 AS found
           FROM \`${table}\`
           WHERE \`${column}\` = :id
           LIMIT 1`,
          { id: recordId },
          transaction
        );

        check(
          !related,
          409,
          `Cannot delete: record is used by ${table}`
        );
      }

      await run(
        `DELETE FROM \`${rule.table}\`
         WHERE id = :id`,
        { id: recordId },
        transaction
      );
    });

    return success(res, {
      id: recordId,
      deleted: true,
      message: "Record deleted successfully"
    });
  };