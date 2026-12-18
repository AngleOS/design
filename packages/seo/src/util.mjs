// Small checks and escapes the JSON-LD, head-tag and sitemap modules share. No Node or DOM APIs: every module in this
// package runs in Node, a browser, a Worker and an Astro or React server render alike.

/** Thrown when input can't produce valid output. `issues` lists every problem found, not just the first. */
export class SeoError extends Error {
  /** @param {string} message @param {readonly unknown[]} [issues] */
  constructor(message, issues = []) {
    super(message);
    this.name = "SeoError";
    this.issues = issues;
  }
}

/** An absolute http or https URL. */
export function isAbsoluteUrl(value) {
  if (typeof value !== "string" && !(value instanceof URL)) return false;
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Throws unless `value` is an absolute http(s) URL; returns it as a string. */
export function absoluteUrl(value, what) {
  if (!isAbsoluteUrl(value)) throw new SeoError(`${what} must be an absolute http(s) URL, got ${JSON.stringify(String(value))}`);
  return String(value);
}

// ISO 8601 as schema.org and sitemaps (W3C Datetime) use it: a year, a month, a date, or a date and time with an optional
// zone.
const ISO_DATE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

/**
 * Parses an ISO 8601 year (`2020`), month (`2020-06`), date (`2024-01-05`) or date-time (`2024-01-05T08:00:00+08:00`).
 * Returns null when the string isn't one or names a day that doesn't exist (`2024-02-30`).
 * @returns {{ date: Date, hasTime: boolean, hasZone: boolean } | null}
 */
export function parseIsoDate(value) {
  if (typeof value !== "string") return null;
  const m = ISO_DATE_TIME.exec(value) ?? ISO_DATE.exec(value);
  if (!m) return null;
  const [, y, mo = "01", d = "01", h = "00", mi = "00", s = "00", zone] = m;
  const hasTime = value.includes("T");
  const date = new Date(hasTime ? (zone ? value : `${value}Z`) : `${y}-${mo}-${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Date rolls 2024-02-30 over to March: compare the fields back.
  const probe = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (probe.getUTCFullYear() !== +y || probe.getUTCMonth() !== +mo - 1 || probe.getUTCDate() !== +d) return null;
  if (+h > 23 || +mi > 59 || +s > 59) return null;
  return { date, hasTime, hasZone: Boolean(zone) };
}

/**
 * A Date becomes its UTC ISO string (just the `YYYY-MM-DD` with `dateOnly`); an ISO 8601 string is kept as written.
 * Anything else throws.
 */
export function isoDate(value, what, { dateOnly = false } = {}) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new SeoError(`${what} is an invalid Date`);
    return dateOnly ? value.toISOString().slice(0, 10) : value.toISOString();
  }
  if (parseIsoDate(value)) return value;
  throw new SeoError(`${what} must be a Date or an ISO 8601 date such as 2024-01-05 or 2024-01-05T08:00:00+08:00, got ${JSON.stringify(value)}`);
}

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Escapes text for an HTML attribute value or element content. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

const XML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
/** Escapes text for XML content (sitemaps). */
export function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

/** Drops keys whose value is undefined, so optional input never reaches the output as `"key": undefined`. */
export function compact(object) {
  return Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined));
}

/** A value or a list of them, as a list. */
export function list(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}
