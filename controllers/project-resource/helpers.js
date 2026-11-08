
import { randomBytes } from "node:crypto";

// ======================================
// API ERROR CLASS
// ======================================

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ======================================
// VALIDATION HELPER
// ======================================

export const check = (condition, status, message) => {
  if (!condition) {
    throw new ApiError(status, message);
  }
};

// ======================================
// ASYNC ERROR HANDLER
// ======================================

export const wrap = (fn) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req, res))
    .catch(next);
};

// ======================================
// STANDARD API RESPONSE
// ======================================

export const success = (res, data, status = 200) => {
  return res.status(status).json({
    success: true,
    data
  });
};

// ======================================
// ID VALIDATION
// ======================================

export function id(value) {
  const n = Number(value);

  check(
    value !== "" &&
    value !== null &&
    value !== undefined &&
    Number.isSafeInteger(n) &&
    n > 0,
    400,
    "Invalid ID"
  );

  return n;
}

// ======================================
// TEXT VALIDATION
// ======================================

export function text(
  value,
  field,
  max = 255,
  optional = false
) {
  check(
    value === null ||
    value === undefined ||
    typeof value === "string",
    400,
    `${field} must be text`
  );

  const result = String(value ?? "").trim();

  check(
    (optional || result.length > 0) &&
    result.length <= max,
    400,
    `Invalid ${field}`
  );

  return result || null;
}

// ======================================
// NUMBER VALIDATION
// ======================================

export function number(
  value,
  field,
  allowZero = true
) {
  const n = Number(value);

  check(
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(n) &&
    (allowZero ? n >= 0 : n > 0) &&
    Math.abs(n * 100 - Math.round(n * 100)) < 1e-7,
    400,
    `Invalid ${field}`
  );

  return n;
}

// ======================================
// PROGRESS VALIDATION
// ======================================

export function percent(value) {
  const n = number(
    value,
    "progress_percentage"
  );

  check(
    n <= 100,
    400,
    "Progress cannot exceed 100%"
  );

  return n;
}

// ======================================
// ENUM VALIDATION
// ======================================

export function enumeration(
  value,
  values,
  field,
  fallback
) {
  const selected = value ?? fallback;

  check(
    values.includes(selected),
    400,
    `Invalid ${field}`
  );

  return selected;
}

// ======================================
// DATE VALIDATION
// ======================================

export function day(
  value,
  field,
  optional = false
) {
  if (
    (value === undefined ||
      value === null ||
      value === "") &&
    optional
  ) {
    return null;
  }

  check(
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value),
    400,
    `Invalid ${field}`
  );

  const parsed = new Date(
    `${value}T00:00:00Z`
  );

  check(
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value,
    400,
    `Invalid ${field}`
  );

  return value;
}

// ======================================
// CURRENT DATE
// ======================================

export const today = () => {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
};

// ======================================
// GENERATE UNIQUE REFERENCE CODE
// ======================================

export const code = (prefix) => {
  const random = randomBytes(8)
    .toString("hex")
    .toUpperCase();

  return `${prefix}-${random}`;
};

// ======================================
// PAGINATION
// ======================================

export function pagination(req) {
  const page = Number(
    req.query.page ?? 1
  );

  const limit = Number(
    req.query.limit ?? 30
  );

  check(
    Number.isInteger(page) &&
    page >= 1 &&
    page <= 10000 &&
    Number.isInteger(limit) &&
    limit >= 1 &&
    limit <= 100,
    400,
    "Invalid pagination"
  );

  return {
    limit,
    offset: (page - 1) * limit
  };
}
