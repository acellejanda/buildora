
import { QueryTypes } from "sequelize";
import { sequelize } from "../db.js";

export { sequelize };

export function rows(sql, replacements = {}, transaction) {
  return sequelize.query(sql, {
    type: QueryTypes.SELECT,
    replacements,
    transaction
  });
}

export async function one(sql, replacements = {}, transaction) {
  const result = await rows(sql, replacements, transaction);
  return result[0] ?? null;
}

export function run(sql, replacements = {}, transaction) {
  return sequelize.query(sql, {
    replacements,
    transaction
  });
}

export async function insert(sql, replacements = {}, transaction) {
  const [newId] = await sequelize.query(sql, {
    type: QueryTypes.INSERT,
    replacements,
    transaction
  });

  return Number(newId);
}

export function atomic(callback) {
  return sequelize.transaction(callback);
}
