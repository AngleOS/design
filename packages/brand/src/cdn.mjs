// What .github/workflows/cdn.yml uploads to https://cdn.anglehq.net/brand/ (the R2 bucket angle-cdn, prefix brand/):
// the dist/ directories in PUBLIC and the root index files in PUBLIC_FILES only, each file with an explicit
// Content-Type and Cache-Control, grouped so rclone uploads each group with one set of headers. Uploads only add and
// overwrite, never delete: sent emails keep pointing at old files.
//
// PUBLIC and PUBLIC_FILES are an allow-list: the rest of dist/ (photography, DESIGN.md, manifest.json, the brand book,
// tokens, icons) stays off the CDN until someone decides to make it public and adds it here (tests/signature.test.mjs
// pins both lists).
//
//   node src/cdn.mjs <list dir>   writes one <n>.files list per group and prints "<list>\t<cache-control>\t<type>"
//
// Cache-Control: the signature page, installer, and root index files (index.json, llms.txt) change with each release
// under the same URL, so 5 minutes; versioned or content-hashed files (name-v2.png, name.3f9a1c2e.css, the fonts)
// never change, so a year and immutable; the rest (logos, the email images emails link to, fonts/fonts.css) a day,
// which is what the bucket's first uploads used, so a release overwrites them in place. Cloudflare's R2 custom domain
// caches GET requests for .css and .woff2 at the edge per Cache-Control (HEAD always answers DYNAMIC, so cdn.yml checks
// repeat GETs).
//
// CORS: browsers load a cross-origin @font-face only with Access-Control-Allow-Origin, which R2 sends from the
// bucket's CORS policy (cdn-cors.json), not from per-file headers: see README.md, "On the CDN".
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Base URL of the published brand CDN. */
export const CDN_BASE_URL = "https://cdn.anglehq.net/brand/";

/** Base URL of the top-level CDN schemas directory (https://cdn.anglehq.net/schemas/). */
export const CDN_SCHEMAS_URL = "https://cdn.anglehq.net/schemas/";

/** The dist/ directories published to the CDN. */
export const PUBLIC = ["email/", "fonts/", "logo/", "schemas/", "signature/"];

/** Root dist/ files published to the CDN so agents and tools can discover packaged assets. */
export const PUBLIC_FILES = ["index.json", "llms.txt"];

export const CACHE = {
  short: "public, max-age=300",
  immutable: "public, max-age=31536000, immutable",
  day: "public, max-age=86400",
};
const SHORT = new Set(["signature/index.html", "signature/install-mac.sh", "index.json", "llms.txt"]);
const VERSIONED = /(?:[-_.]v\d+(?:\.\d+)*|\.[0-9a-f]{8,})\.[a-z0-9]+$/;

const TYPES = {
  ase: "application/octet-stream",
  css: "text/css; charset=utf-8",
  gpl: "text/plain; charset=utf-8",
  heic: "image/heic",
  html: "text/html; charset=utf-8",
  icns: "image/icns",
  ico: "image/x-icon",
  jpg: "image/jpeg",
  json: "application/json; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  png: "image/png",
  scss: "text/plain; charset=utf-8",
  // text/plain, not a shell type: browsers show the installer instead of downloading it; curl doesn't care.
  sh: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  txt: "text/plain; charset=utf-8",
  webmanifest: "application/manifest+json",
  webp: "image/webp",
  woff2: "font/woff2",
};

/** The Cache-Control header for a path relative to dist/. */
export function cacheControl(path) {
  if (SHORT.has(path)) return CACHE.short;
  if (VERSIONED.test(path.split("/").pop())) return CACHE.immutable;
  return CACHE.day;
}

/** The Content-Type for a path; throws for an extension it doesn't know, so nothing goes up mislabelled. */
export function contentType(path) {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  if (!ext || !TYPES[ext]) throw new Error(`cdn: no Content-Type for ${path}: add its extension to src/cdn.mjs`);
  return TYPES[ext];
}

/** Whether a path relative to dist/ is in a PUBLIC directory or PUBLIC_FILES. */
export const isPublic = (path) =>
  !path.split("/").some((p) => p.startsWith(".") || p === "..") &&
  (PUBLIC_FILES.includes(path) || PUBLIC.some((d) => path.startsWith(d)));

/** Machine-readable index of the PUBLIC CDN assets (written to dist/index.json).
 *  PNG byte sizes vary slightly across OS renderers, so sizes are omitted to keep dist/ deterministic. */
export function cdnIndex(manifest) {
  const assets = manifest
    .filter((e) => PUBLIC.some((d) => e.path.startsWith(d)) && !e.path.split("/").some((p) => p.startsWith(".") || p === ".."))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((e) => ({
      path: e.path,
      url: `${CDN_BASE_URL}${e.path}`,
      group: e.group,
      contentType: contentType(e.path),
      cacheControl: cacheControl(e.path),
      ...(e.w && e.h ? { width: e.w, height: e.h } : {}),
      ...(e.note ? { note: e.note } : {}),
    }));
  return {
    name: "Angle Brand CDN",
    baseUrl: CDN_BASE_URL,
    package: "@angleos/brand",
    index: `${CDN_BASE_URL}index.json`,
    llms: `${CDN_BASE_URL}llms.txt`,
    directories: [...PUBLIC],
    count: assets.length,
    assets,
  };
}

/** Concise Markdown asset guide for agents (written to dist/llms.txt). */
export function cdnLlmsTxt(index) {
  const byPrefix = (prefix) => index.assets.filter((a) => a.path.startsWith(prefix));
  const line = (a) => `- [${a.path}](${a.url}): ${a.note || a.contentType} (\`${a.contentType}\`, \`${a.cacheControl}\`)`;
  const fonts = byPrefix("fonts/");
  const email = byPrefix("email/");
  const schemas = byPrefix("schemas/");
  const signature = byPrefix("signature/");
  const logos = byPrefix("logo/");
  const featuredLogos = [
    "logo/svg/angle-horizontal.svg",
    "logo/svg/angle-horizontal-night.svg",
    "logo/svg/angle-horizontal-paper.svg",
    "logo/svg/angle-icon.svg",
  ]
    .map((p) => logos.find((a) => a.path === p))
    .filter(Boolean);

  return [
    "# Angle Brand CDN",
    "",
    `> Public brand assets for Angle (\`@angleos/brand\`), published at \`${CDN_BASE_URL}\`.`,
    "",
    "## Index",
    "",
    `- [index.json](${index.index}): JSON list of all ${index.count} published CDN assets with media types and cache headers.`,
    "",
    "## Fonts",
    "",
    ...fonts.map(line),
    "",
    "## Email",
    "",
    ...email.map(line),
    "",
    "## Signature",
    "",
    ...signature.map(line),
    "",
    "## Schemas",
    "",
    ...schemas.map((a) => `- [${a.path}](${CDN_SCHEMAS_URL}${a.path.slice("schemas/".length)}): ${a.note || a.contentType} (\`${a.contentType}\`, \`${a.cacheControl}\`)`),
    "",
    "## Logos",
    "",
    ...featuredLogos.map(line),
    `- All ${logos.length} logo assets (\`logo/svg/\`, \`logo/png/\`, \`logo/plate/\`): listed in [index.json](${index.index}).`,
    "",
  ].join("\n");
}

/** Every file under dir (no dotfiles), relative, sorted. */
export function distFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(relative(dir, p).split("\\").join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

/** [{ cacheControl, contentType, files }] for the PUBLIC files among `files`, one per pair of headers, in a stable order. */
export function cdnPlan(files) {
  const groups = new Map();
  for (const f of files.filter(isPublic)) {
    const key = `${cacheControl(f)}\t${contentType(f)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => {
    const [cc, ct] = key.split("\t");
    return { cacheControl: cc, contentType: ct, files: list.sort() };
  });
}

/** [{ cacheControl, contentType, files }] for `schemas/` files (relative to dist/schemas/) published at cdn.anglehq.net/schemas/. */
export function cdnSchemasPlan(files) {
  const groups = new Map();
  for (const f of files.filter((p) => p.startsWith("schemas/") && isPublic(p))) {
    const key = `${cacheControl(f)}\t${contentType(f)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f.slice("schemas/".length));
  }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => {
    const [cc, ct] = key.split("\t");
    return { cacheControl: cc, contentType: ct, files: list.sort() };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const schemasOnly = args.includes("--schemas");
  const out = args.find((a) => !a.startsWith("-"));
  if (!out) {
    console.error("usage: node src/cdn.mjs [--schemas] <list dir>");
    process.exit(2);
  }
  mkdirSync(out, { recursive: true });
  const files = distFiles(fileURLToPath(new URL("../dist", import.meta.url)));
  const plan = schemasOnly ? cdnSchemasPlan(files) : cdnPlan(files);
  plan.forEach((g, i) => {
    const list = join(out, `${schemasOnly ? "schemas-" : ""}${i}.files`);
    writeFileSync(list, g.files.join("\n") + "\n");
    console.log(`${list}\t${g.cacheControl}\t${g.contentType}`);
  });
}
