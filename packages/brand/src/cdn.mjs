// What .github/workflows/cdn.yml uploads to https://cdn.anglehq.net/brand/ (the R2 bucket angle-cdn, prefix brand/):
// the dist/ directories in PUBLIC only, each file with an explicit Content-Type and Cache-Control, grouped so rclone
// uploads each group with one set of headers. Uploads only add and overwrite, never delete: sent emails keep pointing
// at old files.
//
// PUBLIC is an allow-list: the rest of dist/ (photography, DESIGN.md, manifest.json, the brand book, tokens, icons)
// stays off the CDN until someone decides to make it public and adds it here (tests/signature.test.mjs pins the list).
//
//   node src/cdn.mjs <list dir>   writes one <n>.files list per group and prints "<list>\t<cache-control>\t<type>"
//
// Cache-Control: the signature page and installer change with each release under the same URL, so 5 minutes;
// versioned or content-hashed files (name-v2.png, name.3f9a1c2e.css, the fonts) never change, so a year and immutable;
// the rest (logos, the email images emails link to, fonts/fonts.css) a day, which is what the bucket's first uploads
// used, so a release overwrites them in place. Cloudflare's R2 custom domain caches GET requests for .css and .woff2
// at the edge per Cache-Control (HEAD always answers DYNAMIC, so cdn.yml checks repeat GETs).
//
// CORS: browsers load a cross-origin @font-face only with Access-Control-Allow-Origin, which R2 sends from the
// bucket's CORS policy (cdn-cors.json), not from per-file headers: see README.md, "On the CDN".
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The dist/ directories published to the CDN. */
export const PUBLIC = ["email/", "fonts/", "logo/", "signature/"];

export const CACHE = {
  short: "public, max-age=300",
  immutable: "public, max-age=31536000, immutable",
  day: "public, max-age=86400",
};
const SHORT = new Set(["signature/index.html", "signature/install-mac.sh"]);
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

/** Whether a path relative to dist/ is in a PUBLIC directory. */
export const isPublic = (path) => PUBLIC.some((d) => path.startsWith(d)) && !path.split("/").some((p) => p.startsWith(".") || p === "..");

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

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const out = process.argv[2];
  if (!out) {
    console.error("usage: node src/cdn.mjs <list dir>");
    process.exit(2);
  }
  mkdirSync(out, { recursive: true });
  const plan = cdnPlan(distFiles(fileURLToPath(new URL("../dist", import.meta.url))));
  plan.forEach((g, i) => {
    const list = join(out, `${i}.files`);
    writeFileSync(list, g.files.join("\n") + "\n");
    console.log(`${list}\t${g.cacheControl}\t${g.contentType}`);
  });
}
