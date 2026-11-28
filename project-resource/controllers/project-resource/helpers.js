export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function check(condition, message, status = 422) {
  if (!condition) {
    throw new HttpError(status, message);
  }
}

export function id(value) {
  const number = Number(value);

  check(
    Number.isSafeInteger(number) && number > 0,
    "Invalid record ID."
  );

  return number;
}

export function text(value, label, min = 1, max = 255) {
  const result = String(value ?? "").trim();

  check(
    result.length >= min && result.length <= max,
    `${label} must contain ${min}-${max} characters.`
  );

  return result;
}

export function optional(value, max = 2000) {
  const result = String(value ?? "").trim();

  check(result.length <= max, "Input is too long.");

  return result || null;
}

export function choice(value, allowed, label) {
  check(allowed.includes(value), `Invalid ${label}.`);
  return value;
}

export function money(value, label = "Amount", minimum = 0) {
  const number = Number(value);

  check(
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(number) &&
    number >= minimum &&
    number <= 1e12,
    `Invalid ${label}.`
  );

  return number;
}

export const quantity = value => money(value, "Quantity", 0.01);

export function percent(value) {
  const result = money(value, "Progress");
  check(result <= 100, "Progress cannot exceed 100%.");
  return result;
}

export function ymd(value, label = "Date", nullable = false) {
  if (nullable && !value) return null;

  const result = String(value || "");

  check(
    /^\d{4}-\d{2}-\d{2}$/.test(result) &&
    !Number.isNaN(Date.parse(`${result}T00:00:00Z`)),
    `Invalid ${label}.`
  );

  return result;
}

export function dateOrder(start, end) {
  check(
    !end || start <= end,
    "End date cannot be earlier than start date."
  );
}

export function limitFields(data, allowed) {
  return Object.fromEntries(
    allowed
      .filter(key => data[key] !== undefined)
      .map(key => [key, data[key]])
  );
}

export const wrap = handler =>
  (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);

export const ok = (res, data, status = 200) =>
  res.status(status).json({
    success: true,
    data
  });