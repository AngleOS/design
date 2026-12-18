// sitemap.xml, sitemap index and robots.txt builders. They follow sitemaps.org's protocol and Google's notes on it
// (https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap): absolute URLs on one host, at
// most 50,000 URLs and 50 MB per file, <lastmod> in W3C Datetime and never in the future. Google ignores <priority>
// and <changefreq>, so they aren't offered. Alternates become xhtml:link hreflang entries
// (https://developers.google.com/search/docs/specialty/international/localized-versions#sitemap).
import { SeoError, escapeXml, isAbsoluteUrl, list, parseIsoDate } from "./util.mjs";

export const MAX_SITEMAP_URLS = 50_000;
export const MAX_SITEMAP_BYTES = 50 * 1024 * 1024;
const MAX_URL_LENGTH = 2048;
// A clock a little ahead of the server's isn't an error; a lastmod a day ahead is.
const FUTURE_SLACK_MS = 24 * 60 * 60 * 1000;
const HREFLANG = /^(?:x-default|[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?)$/i;

function resolver(baseUrl, problems) {
  if (baseUrl !== undefined && !isAbsoluteUrl(baseUrl)) throw new SeoError(`baseUrl must be an absolute http(s) URL, got ${JSON.stringify(String(baseUrl))}`);
  return (value, what) => {
    let href;
    try {
      href = baseUrl === undefined ? new URL(String(value)).href : new URL(String(value), baseUrl).href;
    } catch {
      problems.push(`${what} must be an absolute URL${baseUrl === undefined ? " (or pass baseUrl for paths)" : ""}, got ${JSON.stringify(String(value))}`);
      return String(value);
    }
    if (!isAbsoluteUrl(href)) problems.push(`${what} must be an http(s) URL, got ${JSON.stringify(href)}`);
    if (href.length >= MAX_URL_LENGTH) problems.push(`${what} is ${href.length} characters; sitemaps take URLs under ${MAX_URL_LENGTH}`);
    return href;
  };
}

/** A Date or W3C Datetime string as written to <lastmod>; records a problem for anything else or a future date. */
function lastmodValue(value, what, problems, now) {
  if (value === undefined || value === null) return undefined;
  let text;
  let time;
  if (value instanceof Date) {
    time = value.getTime();
    if (Number.isNaN(time)) {
      problems.push(`${what} is an invalid Date`);
      return undefined;
    }
    text = value.toISOString().replace(/\.000Z$/, "Z");
  } else {
    const parsed = parseIsoDate(value);
    if (!parsed) {
      problems.push(`${what} must be a Date or a W3C Datetime such as 2024-01-05 or 2024-01-05T08:00:00Z, got ${JSON.stringify(value)}`);
      return undefined;
    }
    if (parsed.hasTime && !parsed.hasZone) problems.push(`${what} has a time but no zone (W3C Datetime needs one): ${JSON.stringify(value)}`);
    text = value;
    time = parsed.date.getTime();
  }
  if (time > now + FUTURE_SLACK_MS) problems.push(`${what} is in the future (${text}); Google ignores lastmod it can't trust`);
  return text;
}

function fail(problems, what) {
  if (problems.length === 0) return;
  const shown = problems.slice(0, 20).map((p) => `  - ${p}`);
  if (problems.length > 20) shown.push(`  - … and ${problems.length - 20} more`);
  throw new SeoError(`Invalid ${what}:\n${shown.join("\n")}`, problems);
}

function checkSize(xml, what) {
  const bytes = new TextEncoder().encode(xml).length;
  if (bytes > MAX_SITEMAP_BYTES) throw new SeoError(`${what} is ${bytes} bytes; split it (the limit is ${MAX_SITEMAP_BYTES} uncompressed)`);
}

function checkOneHost(locs, problems, what) {
  const hosts = new Set(locs.filter(isAbsoluteUrl).map((l) => new URL(l).origin));
  if (hosts.size > 1) problems.push(`${what} lists URLs on ${hosts.size} hosts (${[...hosts].join(", ")}); a sitemap lists URLs on its own host only`);
}

/**
 * sitemap.xml from `[url | { loc, lastmod?, alternates? }]`. `loc` may be a path when `baseUrl` is set. `lastmod`
 * takes a Date (written in UTC) or a W3C Datetime string (kept as written): give the date the page's content last
 * changed, not the build's. Throws a SeoError listing every problem.
 * @param {import("./sitemap").SitemapEntry[]} entries
 * @param {{ baseUrl?: string | URL, now?: Date }} [options]
 */
export function sitemap(entries, { baseUrl, now = new Date() } = {}) {
  if (!Array.isArray(entries)) throw new SeoError("sitemap() takes an array of URLs or { loc, lastmod } entries");
  if (entries.length > MAX_SITEMAP_URLS) throw new SeoError(`sitemap() got ${entries.length} URLs; split them over several sitemaps (at most ${MAX_SITEMAP_URLS} each) under a sitemapIndex()`);
  const problems = [];
  const resolve = resolver(baseUrl, problems);
  const seen = new Set();
  let hreflang = false;
  const urls = entries.map((entry, i) => {
    const e = typeof entry === "string" || entry instanceof URL ? { loc: entry } : entry ?? {};
    if (e.loc === undefined || e.loc === null || e.loc === "") {
      problems.push(`entries[${i}] has no loc`);
      return null;
    }
    const loc = resolve(e.loc, `entries[${i}].loc`);
    if (seen.has(loc)) problems.push(`${loc} is listed twice`);
    seen.add(loc);
    const lastmod = lastmodValue(e.lastmod, `${loc} lastmod`, problems, now.getTime());
    const alternates = list(e.alternates).map((alt, j) => {
      if (!HREFLANG.test(alt?.hreflang ?? "")) problems.push(`${loc} alternates[${j}].hreflang ${JSON.stringify(alt?.hreflang)} isn't a language code such as en, en-US or x-default`);
      return { hreflang: alt?.hreflang, href: resolve(alt?.href, `${loc} alternates[${j}].href`) };
    });
    if (alternates.length > 0) {
      hreflang = true;
      if (!alternates.some((a) => a.href === loc)) problems.push(`${loc} alternates must include ${loc} itself`);
    }
    return { loc, lastmod, alternates };
  }).filter(Boolean);
  checkOneHost(urls.map((u) => u.loc), problems, "sitemap()");
  fail(problems, "sitemap");
  const ns = `xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${hreflang ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ""}`;
  const body = urls.map(({ loc, lastmod, alternates }) => {
    const lines = [`    <loc>${escapeXml(loc)}</loc>`];
    if (lastmod) lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
    for (const a of alternates) lines.push(`    <xhtml:link rel="alternate" hreflang="${escapeXml(a.hreflang)}" href="${escapeXml(a.href)}"/>`);
    return `  <url>\n${lines.join("\n")}\n  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${ns}>\n${body.join("\n")}${body.length ? "\n" : ""}</urlset>\n`;
  checkSize(xml, "sitemap");
  return xml;
}

/**
 * A sitemap index from `[url | { loc, lastmod? }]`, each a sitemap. Use one above 50,000 URLs, or to keep sections
 * apart. `lastmod` is when that sitemap's content last changed.
 * @param {import("./sitemap").SitemapIndexEntry[]} entries
 * @param {{ baseUrl?: string | URL, now?: Date }} [options]
 */
export function sitemapIndex(entries, { baseUrl, now = new Date() } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) throw new SeoError("sitemapIndex() takes a non-empty array of sitemap URLs or { loc, lastmod } entries");
  if (entries.length > MAX_SITEMAP_URLS) throw new SeoError(`sitemapIndex() got ${entries.length} sitemaps; an index lists at most ${MAX_SITEMAP_URLS}`);
  const problems = [];
  const resolve = resolver(baseUrl, problems);
  const seen = new Set();
  const maps = entries.map((entry, i) => {
    const e = typeof entry === "string" || entry instanceof URL ? { loc: entry } : entry ?? {};
    if (e.loc === undefined || e.loc === null || e.loc === "") {
      problems.push(`entries[${i}] has no loc`);
      return null;
    }
    const loc = resolve(e.loc, `entries[${i}].loc`);
    if (seen.has(loc)) problems.push(`${loc} is listed twice`);
    seen.add(loc);
    return { loc, lastmod: lastmodValue(e.lastmod, `${loc} lastmod`, problems, now.getTime()) };
  }).filter(Boolean);
  checkOneHost(maps.map((m) => m.loc), problems, "sitemapIndex()");
  fail(problems, "sitemap index");
  const body = maps.map(({ loc, lastmod }) => `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n${lastmod ? `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` : ""}  </sitemap>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body.join("\n")}\n</sitemapindex>\n`;
  checkSize(xml, "sitemap index");
  return xml;
}

/** The newest of several lastmod values (Dates or ISO strings), for a sitemap index entry or a section's page. */
export function latestLastmod(...values) {
  let best;
  for (const value of values.flat()) {
    if (value === undefined || value === null) continue;
    const time = value instanceof Date ? value.getTime() : parseIsoDate(value)?.date.getTime();
    if (time === undefined || Number.isNaN(time)) throw new SeoError(`latestLastmod() got ${JSON.stringify(value)}, not a Date or ISO 8601 date`);
    if (!best || time > best.time) best = { value, time };
  }
  return best?.value;
}

/**
 * robots.txt. `rules` defaults to letting every crawler in (`User-agent: *` / `Allow: /`); `sitemaps` are absolute
 * URLs, or paths when `baseUrl` is set. Paths in allow and disallow start with / or * (RFC 9309).
 * @param {import("./sitemap").RobotsInput} [input]
 */
export function robotsTxt({ rules = [{ userAgent: "*", allow: ["/"] }], sitemaps = [], baseUrl } = {}) {
  const problems = [];
  const resolve = resolver(baseUrl, problems);
  const groups = list(rules).map((rule, i) => {
    const agents = list(rule?.userAgent).map(String).filter((a) => a.trim() !== "");
    if (agents.length === 0) problems.push(`rules[${i}] needs a userAgent`);
    const allow = list(rule?.allow);
    const disallow = list(rule?.disallow);
    if (allow.length === 0 && disallow.length === 0) problems.push(`rules[${i}] needs allow or disallow (disallow: [""] allows everything)`);
    for (const path of [...allow, ...disallow])
      if (path !== "" && !/^[/*]/.test(path)) problems.push(`rules[${i}] path ${JSON.stringify(path)} must start with / or *`);
    const lines = agents.map((a) => `User-agent: ${a}`);
    for (const path of allow) lines.push(`Allow: ${path}`);
    for (const path of disallow) lines.push(`Disallow: ${path}`);
    if (rule?.crawlDelay !== undefined) lines.push(`Crawl-delay: ${rule.crawlDelay}`);
    return lines.join("\n");
  });
  const sitemapLines = list(sitemaps).map((s, i) => `Sitemap: ${resolve(s, `sitemaps[${i}]`)}`);
  if (groups.length === 0) problems.push("rules needs at least one group");
  fail(problems, "robots.txt");
  return `${[...groups, ...(sitemapLines.length ? [sitemapLines.join("\n")] : [])].join("\n\n")}\n`;
}
