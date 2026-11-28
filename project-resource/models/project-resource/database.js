import { randomBytes } from "node:crypto";
import { QueryTypes, Transaction } from "sequelize";
import { sequelize } from "../db.js";

export function rows(sql, replacements = {}, transaction = null) {
  return sequelize.query(sql, {
    replacements,
    type: QueryTypes.SELECT,
    transaction
  });
}

export async function one(sql, replacements = {}, transaction = null) {
  const data = await rows(sql, replacements, transaction);
  return data[0] || null;
}

export async function insert(sql, replacements = {}, transaction = null) {
  const result = await sequelize.query(sql, {
    replacements,
    type: QueryTypes.INSERT,
    transaction
  });

  return Number(result[0]);
}

export function run(sql, replacements = {}, transaction = null) {
  return sequelize.query(sql, {
    replacements,
    transaction
  });
}

export function atomic(callback) {
  return sequelize.transaction(
    {
      isolationLevel:
        Transaction.ISOLATION_LEVELS.READ_COMMITTED
    },
    callback
  );
}

export function today() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type =>
    parts.find(part => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function fmtCode(prefix, recordId) {
  return `${prefix}-${String(recordId).padStart(6, "0")}`;
}

const allowedCodes = {
  projects: "project_code",
  materials: "material_code",
  equipment: "equipment_code",
  resource_requests: "request_code",
  project_expenses: "expense_code",
  material_receipts: "receipt_code",
  suppliers: "supplier_code"
};

export async function createCoded(
  table,
  column,
  prefix,
  data,
  transaction
) {
  if (allowedCodes[table] !== column) {
    throw new Error("Unsupported coded database table.");
  }

  const temporary =
    `${prefix}-TMP-${randomBytes(7).toString("hex")}`;

  const values = {
    ...data,
    [column]: temporary
  };

  const fields = Object.keys(values);

  const sql = `
    INSERT INTO ${table}
      (${fields.map(field => `\`${field}\``).join(", ")})
    VALUES
      (${fields.map(field => `:${field}`).join(", ")})
  `;

  const recordId = await insert(sql, values, transaction);
  const code = fmtCode(prefix, recordId);

  await run(
    `UPDATE ${table}
     SET ${column} = :code
     WHERE id = :id`,
    {
      code,
      id: recordId
    },
    transaction
  );

  return {
    id: recordId,
    [column]: code
  };
}

export async function audit(
  userId,
  action,
  recordId,
  description,
  transaction = null
) {
  await insert(
    `INSERT INTO audit_logs
       (user_id, action, module_name, record_id, description)
     VALUES
       (:user, :action, 'Project and Resource', :record, :description)`,
    {
      user: userId,
      action,
      record: recordId,
      description
    },
    transaction
  );
}