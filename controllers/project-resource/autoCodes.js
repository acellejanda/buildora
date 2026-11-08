
import { randomBytes } from "node:crypto";

import {
  one,
  insert,
  run,
  atomic
} from "../../models/project-resource/database.js";

import { check } from "./helpers.js";

const definitions = Object.freeze({
  project: {
    table: "projects",
    column: "project_code",
    prefix: "BLD"
  },
  material: {
    table: "materials",
    column: "material_code",
    prefix: "MAT"
  },
  equipment: {
    table: "equipment",
    column: "equipment_code",
    prefix: "EQP"
  },
  request: {
    table: "resource_requests",
    column: "request_code",
    prefix: "REQ"
  },
  expense: {
    table: "project_expenses",
    column: "expense_code",
    prefix: "EXP"
  },
  receipt: {
    table: "material_receipts",
    column: "receipt_code",
    prefix: "RCPT"
  }
});

export function formatCode(kind, recordId) {
  const definition = definitions[kind];

  check(definition, 400, "Invalid code category");

  const id = Number(recordId);

  check(
    Number.isSafeInteger(id) && id > 0,
    500,
    "Invalid generated record ID"
  );

  return (
    definition.prefix +
    "-" +
    String(id).padStart(5, "0")
  );
}

// Preview only.
// The saved code may differ if another user
// inserts a record before this one.
export async function previewCode(kind) {
  const definition = definitions[kind];

  check(definition, 400, "Invalid code category");

  const result = await one(
    `SELECT AUTO_INCREMENT AS next_id
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = :table`,
    {
      table: definition.table
    }
  );

  check(
    result?.next_id != null,
    500,
    "Unable to generate code preview"
  );

  return formatCode(kind, result.next_id);
}

// Keep compatibility with previous imports.
export const nextCodePreview = previewCode;

// SQL must contain the :code parameter.
// Returns the newly inserted numeric ID.
export async function insertWithAutoCode(
  kind,
  sql,
  values,
  existingTransaction = null
) {
  const definition = definitions[kind];

  check(
    definition,
    400,
    "Invalid code category"
  );

  const execute = async transaction => {
    const temporaryCode =
      "TMP-" +
      randomBytes(12).toString("hex").toUpperCase();

    const newId = await insert(
      sql,
      {
        ...values,
        code: temporaryCode
      },
      transaction
    );

    const finalCode = formatCode(kind, newId);

    const duplicate = await one(
      `SELECT id
       FROM \`${definition.table}\`
       WHERE \`${definition.column}\` = :code
       LIMIT 1`,
      {
        code: finalCode
      },
      transaction
    );

    check(
      !duplicate,
      409,
      `Code ${finalCode} already exists`
    );

    await run(
      `UPDATE \`${definition.table}\`
       SET \`${definition.column}\` = :code
       WHERE id = :id`,
      {
        id: newId,
        code: finalCode
      },
      transaction
    );

    return newId;
  };

  if (existingTransaction) {
    return execute(existingTransaction);
  }

  return atomic(execute);
}
