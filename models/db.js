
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

import "../config/env.js";
import { Sequelize } from "sequelize";

// ======================================
// BUILDORA WORKFORCE - SHARED DATABASE
// ======================================

const DB_HOST = process.env.DB_HOST;
const DB_PORT = Number(process.env.DB_PORT || 3306);

const DB_NAME =
  process.env.DB_DATABASE || process.env.DB_NAME;

const DB_USER =
  process.env.DB_USER || process.env.DB_USERNAME;

const DB_PASSWORD = process.env.DB_PASSWORD;

// ======================================
// VALIDATE DATABASE CONFIGURATION
// ======================================

if (
  !DB_HOST ||
  !DB_NAME ||
  !DB_USER ||
  typeof DB_PASSWORD !== "string" ||
  !Number.isInteger(DB_PORT) ||
  DB_PORT < 1 ||
  DB_PORT > 65535
) {
  throw new Error(
    "Invalid Workforce database configuration. " +
    "Check DB_HOST, DB_PORT, DB_NAME, DB_USER, " +
    "and DB_PASSWORD in your .env file."
  );
}

// ======================================
// SEQUELIZE CONNECTION
// ======================================

export const sequelize = new Sequelize(
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
  {
    host: DB_HOST,
    port: DB_PORT,
    dialect: "mysql",
    logging: false,

    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    },

    dialectOptions: {
      connectTimeout: 10000
    }
  }
);

export default sequelize;

// Database outages are service failures, not invalid user credentials. Keep
// this classification shared by login and the global request error handler.
export const isDatabaseUnavailable = error => {
  const code = error?.original?.code || error?.parent?.code || error?.code;
  return ["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "PROTOCOL_CONNECTION_LOST", "ER_ACCESS_DENIED_ERROR"]
    .includes(code) || ["SequelizeConnectionError", "SequelizeConnectionRefusedError", "SequelizeHostNotFoundError", "SequelizeHostNotReachableError", "SequelizeConnectionTimedOutError", "SequelizeConnectionAcquireTimeoutError", "SequelizeAccessDeniedError"]
    .includes(error?.name);
};
