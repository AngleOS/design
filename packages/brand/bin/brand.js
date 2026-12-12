#!/usr/bin/env node
// `brand` CLI (optional manifest subpath, Node-only — never imported by lib/index.js, @angleos/ui or @angleos/email).
//
//   brand publish [--manifest brand/brand.json] [--dir brand] [--cdn-base <https://...>]
//                 [--stage <dir>] [--plan-dir <dir>] [--out <path>] [--dry-run] [--json]
//
// Reads brand/brand.json, validates it against brand-manifest-v1.json, refuses any manifest asset or file outside
// publish.public (including symlink escapes and unknown file extensions), stages content-hashed copies
// (e.g. logo/acme-horizontal.3f9a1c2e.svg), writes a resolved manifest mapping logical paths/names to hashed CDN URLs,
// and emits an rclone upload plan with one-year immutable Cache-Control headers.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validateBrandManifest } from "../dist/manifest/validator.js";

export const CLIENT_CDN_BASE = "https://cdn.anglehq.net/brands/";
export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

const SVG_LOGO_KEYS = ["horizontal", "vertical", "icon", "wordmark", "dark", "mono-dark", "mono-light"];

/** Allowed extensions for client brand CDN publishing and their explicit Content-Type headers. */
export const PUBLIC_CONTENT_TYPES = Object.freeze({
  avif: "image/avif",
  css: "text/css; charset=utf-8",
  ico: "image/x-icon",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  json: "application/json; charset=utf-8",
  otf: "font/otf",
  png: "image/png",
  svg: "image/svg+xml",
  ttf: "font/ttf",
  txt: "text/plain; charset=utf-8",
  webmanifest: "application/manifest+json",
  webp: "image/webp",
  woff: "font/woff",
  woff2: "font/woff2",
});

export class BrandPublishError extends Error {
  /**
   * @param {string} message
   * @param {{ path: string, message: string }[]} [errors]
   */
  constructor(message, errors = []) {
    super(message);
    this.name = "BrandPublishError";
    this.errors = errors;
  }
}

const compareAscii = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function toPosixRelative(fromDir, targetPath) {
  return relative(fromDir, targetPath).split(sep).join("/");
}

function isContainedIn(parentReal, childPath) {
  return childPath === parentReal || childPath.startsWith(parentReal + sep);
}

function normalizeHttpsBase(raw, label) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new BrandPublishError(`${label} must be a valid https:// URL, got ${JSON.stringify(raw)}`);
  }
  if (parsed.protocol !== "https:") {
    throw new BrandPublishError(`${label} must use https:, got ${JSON.stringify(raw)}`);
  }
  return parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
}

/** Computes SHA-256 hex digest and the 8-char short hash used in content-hashed filenames. */
export function hashBytes(bytes) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return { sha256, shortHash: sha256.slice(0, 8) };
}

/** Inserts `.<shortHash>` before the extension of a relative POSIX path (e.g. `logo/acme.svg` → `logo/acme.3f9a1c2e.svg`). */
export function hashFilename(relPath, shortHash) {
  if (typeof relPath !== "string" || !relPath || relPath.startsWith("/") || relPath.includes("\\")) {
    throw new BrandPublishError(`Invalid relative asset path: ${JSON.stringify(relPath)}`);
  }
  const segments = relPath.split("/");
  if (segments.some((s) => !s || s === "." || s === ".." || s.startsWith("."))) {
    throw new BrandPublishError(`Invalid relative asset path: ${JSON.stringify(relPath)}`);
  }
  if (!/^[0-9a-f]{8,}$/.test(shortHash)) {
    throw new BrandPublishError(`Invalid content hash: ${JSON.stringify(shortHash)}`);
  }
  const base = segments.pop();
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) {
    throw new BrandPublishError(`Asset path has no file extension: ${relPath}`);
  }
  const hashedBase = `${base.slice(0, dot)}.${shortHash}${base.slice(dot)}`;
  return segments.length ? `${segments.join("/")}/${hashedBase}` : hashedBase;
}

/** Explicit Content-Type for a public brand asset; rejects unknown extensions so source/private files cannot slip through. */
export function contentTypeForAsset(relPath) {
  const base = relPath.split("/").pop() ?? "";
  const ext = /\.([a-z0-9]+)$/i.exec(base)?.[1]?.toLowerCase();
  if (!ext || !Object.hasOwn(PUBLIC_CONTENT_TYPES, ext)) {
    throw new BrandPublishError(
      `Unsupported file extension for CDN publishing at "${relPath}": allowed extensions are ${Object.keys(PUBLIC_CONTENT_TYPES).join(", ")}`,
      [{ path: relPath, message: "unsupported file extension for CDN publishing" }],
    );
  }
  return PUBLIC_CONTENT_TYPES[ext];
}

/** Whether a normalized POSIX relative path is covered by at least one `publish.public` allow-list entry. */
export function isWithinPublicPaths(relPath, publicList) {
  if (typeof relPath !== "string" || !relPath || relPath.startsWith("/") || relPath.includes("\\")) return false;
  const segments = relPath.split("/");
  if (segments.some((s) => !s || s === "." || s === ".." || s.startsWith("."))) return false;
  return publicList.some((entry) => (entry.endsWith("/") ? relPath.startsWith(entry) : entry === relPath));
}

/** Collects every CDN-publishable asset path referenced in `brand.json` (logos, email logos, and font files). */
export function collectManifestAssetPaths(manifest) {
  const refs = [];
  for (const key of SVG_LOGO_KEYS) {
    if (manifest.logos?.[key]) {
      refs.push({ fieldPath: `/logos/${key}`, relPath: manifest.logos[key] });
    }
  }
  if (manifest.logos?.email?.light) {
    refs.push({ fieldPath: "/logos/email/light", relPath: manifest.logos.email.light });
  }
  if (manifest.logos?.email?.dark) {
    refs.push({ fieldPath: "/logos/email/dark", relPath: manifest.logos.email.dark });
  }
  if (Array.isArray(manifest.fonts)) {
    manifest.fonts.forEach((font, fi) => {
      if (!Array.isArray(font.files)) return;
      font.files.forEach((relPath, idx) => {
        refs.push({ fieldPath: `/fonts/${fi}/files/${idx}`, relPath });
      });
    });
  }
  return refs;
}

function resolveContainedRealPath(baseDirReal, relPath, fieldPath, rootReal = baseDirReal) {
  const full = resolve(baseDirReal, relPath);
  if (!isContainedIn(baseDirReal, full)) {
    throw new BrandPublishError(`Path escapes brand directory at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `path escapes brand directory: ${relPath}` },
    ]);
  }
  let real;
  try {
    real = realpathSync(full);
  } catch {
    throw new BrandPublishError(`Path not found at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `path not found: ${relPath}` },
    ]);
  }
  if (!isContainedIn(baseDirReal, real) || !isContainedIn(rootReal, real)) {
    throw new BrandPublishError(`Symlink escapes allowed publish path at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `symlink escapes allowed publish path: ${relPath}` },
    ]);
  }
  return real;
}

function walkPublicDirectory(baseDirReal, dirRel, rootReal, outMap) {
  const visitedDirs = new Set([rootReal]);
  const walk = (currentDir) => {
    const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => compareAscii(a.name, b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const candidate = join(currentDir, entry.name);
      const rel = toPosixRelative(baseDirReal, candidate);
      const lstat = lstatSync(candidate);
      const real = resolveContainedRealPath(baseDirReal, rel, rel, rootReal);
      const st = lstat.isSymbolicLink() ? statSync(real) : lstat;
      if (st.isDirectory()) {
        if (visitedDirs.has(real)) {
          throw new BrandPublishError(`Symlink directory cycle detected inside publish.public at ${rel}`, [
            { path: rel, message: "symlink directory cycle" },
          ]);
        }
        visitedDirs.add(real);
        walk(candidate);
      } else if (st.isFile()) {
        outMap.set(rel, real);
      } else {
        throw new BrandPublishError(`Unsupported filesystem entry inside publish.public at ${rel}`, [
          { path: rel, message: "unsupported filesystem entry (must be regular file or directory)" },
        ]);
      }
    }
  };
  walk(resolve(baseDirReal, dirRel));
}

/**
 * Validates `brand.json`, checks every referenced asset against `publish.public`, discovers and hashes every public
 * file, and builds the resolved manifest and rclone upload plan without touching the target bucket.
 */
export function planBrandPublish(options = {}) {
  const manifestPath = options.manifestPath ? resolve(options.manifestPath) : undefined;
  const baseDirInput = options.baseDir ?? (manifestPath ? dirname(manifestPath) : resolve("brand"));
  const resolvedManifestPath = manifestPath ?? join(resolve(baseDirInput), "brand.json");

  let manifest = options.manifest;
  if (manifest === undefined) {
    let raw;
    try {
      raw = readFileSync(resolvedManifestPath, "utf8");
    } catch (err) {
      throw new BrandPublishError(`Could not read manifest at ${resolvedManifestPath}: ${err.message}`);
    }
    try {
      manifest = JSON.parse(raw);
    } catch (err) {
      throw new BrandPublishError(`Invalid JSON in ${resolvedManifestPath}: ${err.message}`);
    }
  }

  const validation = validateBrandManifest(manifest);
  if (!validation.valid) {
    const summary = validation.errors.map((e) => `${e.path || "/"}: ${e.message}`).join("; ");
    throw new BrandPublishError(`Invalid brand manifest: ${summary}`, validation.errors);
  }

  let baseDirReal;
  try {
    baseDirReal = realpathSync(baseDirInput);
  } catch {
    throw new BrandPublishError(`Brand directory does not exist: ${baseDirInput}`);
  }
  if (!statSync(baseDirReal).isDirectory()) {
    throw new BrandPublishError(`Brand directory is not a directory: ${baseDirInput}`);
  }

  const cdnBase = options.cdnBase
    ? normalizeHttpsBase(options.cdnBase, "cdnBase")
    : `${CLIENT_CDN_BASE}${manifest.slug}/`;

  const publicList = manifest.publish.public;
  if (publicList.length === 0) {
    throw new BrandPublishError("publish.public must list at least one file or directory to publish", [
      { path: "/publish/public", message: "must not be empty" },
    ]);
  }

  // Reject any manifest asset path outside publish.public.
  const manifestAssetRefs = collectManifestAssetPaths(manifest);
  const outsideErrors = [];
  for (const { fieldPath, relPath } of manifestAssetRefs) {
    if (!isWithinPublicPaths(relPath, publicList)) {
      outsideErrors.push({
        path: fieldPath,
        message: `${JSON.stringify(relPath)} is outside publish.public (${publicList.join(", ")})`,
      });
    }
  }
  if (outsideErrors.length > 0) {
    const summary = outsideErrors.map((e) => `${e.path}: ${e.message}`).join("; ");
    throw new BrandPublishError(`Manifest references path(s) outside publish.public: ${summary}`, outsideErrors);
  }

  // Discover only files inside publish.public, enforcing realpath containment.
  const discovered = new Map(); // relPath -> realPath
  for (let i = 0; i < publicList.length; i++) {
    const entry = publicList[i];
    const fieldPath = `/publish/public/${i}`;
    const trimmed = entry.endsWith("/") ? entry.slice(0, -1) : entry;
    const real = resolveContainedRealPath(baseDirReal, trimmed, fieldPath, baseDirReal);
    const st = statSync(real);
    if (entry.endsWith("/")) {
      if (!st.isDirectory()) {
        throw new BrandPublishError(`publish.public entry ${JSON.stringify(entry)} ends with "/" but is not a directory`, [
          { path: fieldPath, message: `${entry} is not a directory` },
        ]);
      }
      walkPublicDirectory(baseDirReal, trimmed, real, discovered);
    } else {
      if (!st.isFile()) {
        throw new BrandPublishError(
          `publish.public entry ${JSON.stringify(entry)} is a directory; add a trailing "/" to publish a directory`,
          [{ path: fieldPath, message: `${entry} is not a file` }],
        );
      }
      const realRel = toPosixRelative(baseDirReal, real);
      if (!isWithinPublicPaths(realRel, publicList)) {
        throw new BrandPublishError(`Symlink escapes allowed publish path at ${fieldPath}: ${entry} -> ${realRel}`, [
          { path: fieldPath, message: `symlink target ${realRel} is outside publish.public` },
        ]);
      }
      discovered.set(entry, real);
    }
  }

  if (discovered.size === 0) {
    throw new BrandPublishError("No publishable files found under publish.public", [
      { path: "/publish/public", message: "matched zero files" },
    ]);
  }

  // Verify every manifest asset path actually exists among the discovered public files.
  for (const { fieldPath, relPath } of manifestAssetRefs) {
    if (!discovered.has(relPath)) {
      throw new BrandPublishError(`Manifest asset not found on disk at ${fieldPath}: ${relPath}`, [
        { path: fieldPath, message: `file not found: ${relPath}` },
      ]);
    }
  }

  // Hash each discovered public file and build deterministic metadata.
  const sortedRelPaths = [...discovered.keys()].sort(compareAscii);
  const hashedPathsSeen = new Set();
  const files = [];

  for (const relPath of sortedRelPaths) {
    if (!isWithinPublicPaths(relPath, publicList)) {
      throw new BrandPublishError(`Refusing to publish path outside publish.public: ${relPath}`, [
        { path: relPath, message: "outside publish.public" },
      ]);
    }
    const sourcePath = discovered.get(relPath);
    const contentType = contentTypeForAsset(relPath);
    const bytes = readFileSync(sourcePath);
    const { sha256, shortHash } = hashBytes(bytes);
    const hashedPath = hashFilename(relPath, shortHash);
    if (hashedPathsSeen.has(hashedPath)) {
      throw new BrandPublishError(`Duplicate hashed output path: ${hashedPath}`);
    }
    hashedPathsSeen.add(hashedPath);

    files.push({
      logicalPath: relPath,
      sourcePath,
      hashedPath,
      url: `${cdnBase}${hashedPath}`,
      sha256,
      shortHash,
      bytesLength: bytes.length,
      contentType,
      cacheControl: IMMUTABLE_CACHE_CONTROL,
    });
  }

  // Build resolved manifest mapping logical paths and logical manifest names -> hashed CDN URLs.
  const urls = {};
  const assets = {};
  for (const f of files) {
    urls[f.logicalPath] = f.url;
    assets[f.logicalPath] = {
      hashedPath: f.hashedPath,
      url: f.url,
      sha256: f.sha256,
      contentType: f.contentType,
      cacheControl: f.cacheControl,
    };
  }

  const resolvedLogos = {};
  for (const key of SVG_LOGO_KEYS) {
    if (manifest.logos[key]) {
      resolvedLogos[key] = urls[manifest.logos[key]];
    }
  }
  resolvedLogos.email = {
    light: urls[manifest.logos.email.light],
    ...(manifest.logos.email.dark ? { dark: urls[manifest.logos.email.dark] } : {}),
  };

  const resolvedFonts = manifest.fonts
    .filter((f) => Array.isArray(f.files) && f.files.length > 0)
    .map((f) => ({
      role: f.role,
      family: f.family,
      files: f.files.map((rel) => ({ path: rel, url: urls[rel] })),
    }));

  const resolvedManifest = {
    version: 1,
    slug: manifest.slug,
    cdnBase,
    urls,
    assets,
    logos: resolvedLogos,
    ...(resolvedFonts.length > 0 ? { fonts: resolvedFonts } : {}),
  };

  // Group hashed files by (cacheControl, contentType) for rclone --files-from-raw uploads.
  const groupMap = new Map();
  for (const f of files) {
    const key = `${f.cacheControl}\t${f.contentType}`;
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key).push(f.hashedPath);
  }
  const uploadGroups = [...groupMap.entries()]
    .sort(([a], [b]) => compareAscii(a, b))
    .map(([key, groupFiles]) => {
      const [cacheControl, contentType] = key.split("\t");
      return { cacheControl, contentType, files: groupFiles.sort(compareAscii) };
    });

  return {
    slug: manifest.slug,
    prefix: `brands/${manifest.slug}`,
    baseDir: baseDirReal,
    cdnBase,
    publicPaths: [...publicList],
    files,
    resolvedManifest,
    uploadGroups,
  };
}

function listFilesRecursive(dir) {
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(toPosixRelative(dir, full));
      else throw new BrandPublishError(`Unexpected non-file entry in stage directory: ${full}`);
    }
  };
  walk(dir);
  return out.sort(compareAscii);
}

/**
 * Belt-and-suspenders verification: asserts that `stageDir` contains ONLY the planned content-hashed files (no extra
 * or private file leaked into the upload directory) and that every planned upload-list entry is accounted for.
 */
export function verifyStagedPublish(stageDir, plan) {
  const expected = plan.files.map((f) => f.hashedPath).sort(compareAscii);
  const actual = listFilesRecursive(stageDir);
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);

  const unexpected = actual.filter((p) => !expectedSet.has(p));
  const missing = expected.filter((p) => !actualSet.has(p));
  if (unexpected.length > 0 || missing.length > 0) {
    const parts = [];
    if (unexpected.length > 0) parts.push(`unexpected staged file(s) outside publish.public: ${unexpected.join(", ")}`);
    if (missing.length > 0) parts.push(`missing staged file(s): ${missing.join(", ")}`);
    throw new BrandPublishError(`Staged upload directory verification failed: ${parts.join("; ")}`);
  }

  const groupListed = plan.uploadGroups.flatMap((g) => g.files).sort(compareAscii);
  if (groupListed.length !== expected.length || groupListed.some((p, i) => p !== expected[i])) {
    throw new BrandPublishError("Upload plan file lists do not match planned publish.public files");
  }
}

function ensureEmptyDirectory(dirPath, label) {
  if (existsSync(dirPath)) {
    const st = statSync(dirPath);
    if (!st.isDirectory()) {
      throw new BrandPublishError(`${label} exists and is not a directory: ${dirPath}`);
    }
    if (readdirSync(dirPath).length > 0) {
      throw new BrandPublishError(`${label} must be empty to prevent uploading stray files: ${dirPath}`);
    }
  } else {
    mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Stages content-hashed files into `stageDir`, writes rclone `--files-from-raw` lists into `planDir` (if provided),
 * and writes the resolved manifest JSON to `outManifestPath` (if provided). In `dryRun` mode, writes nothing to disk.
 */
export function stageBrandPublish(plan, options = {}) {
  const dryRun = Boolean(options.dryRun);
  if (dryRun) {
    return { stagedCount: 0, planLines: [] };
  }

  if (options.stageDir) {
    const stageDir = resolve(options.stageDir);
    ensureEmptyDirectory(stageDir, "stage directory");
    for (const f of plan.files) {
      const dest = join(stageDir, f.hashedPath);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(f.sourcePath));
    }
    verifyStagedPublish(stageDir, plan);
  }

  const planLines = [];
  if (options.planDir) {
    const planDir = resolve(options.planDir);
    ensureEmptyDirectory(planDir, "plan directory");
    const allowedHashed = new Set(plan.files.map((f) => f.hashedPath));
    plan.uploadGroups.forEach((group, index) => {
      for (const rel of group.files) {
        if (!allowedHashed.has(rel)) {
          throw new BrandPublishError(`Refusing to write unlisted file to upload plan: ${rel}`);
        }
      }
      const listPath = join(planDir, `${index}.files`);
      writeFileSync(listPath, group.files.join("\n") + "\n");
      planLines.push({
        listPath,
        cacheControl: group.cacheControl,
        contentType: group.contentType,
        count: group.files.length,
      });
    });
  }

  if (options.outManifestPath) {
    const outPath = resolve(options.outManifestPath);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(plan.resolvedManifest, null, 2) + "\n");
  }

  return {
    stagedCount: options.stageDir ? plan.files.length : 0,
    planLines,
  };
}

const ROOT_USAGE = `usage: brand <command> [options]

Commands:
  publish   Validate brand/brand.json, hash publish.public files, stage for CDN upload, and write resolved manifest

Run \`brand publish --help\` for options.`;

const PUBLISH_USAGE = `usage: brand publish [options]

Reads brand/brand.json, validates it against brand-manifest-v1.json, refuses any path
outside publish.public, gives each public file a content-hashed name, and writes a
resolved manifest mapping logical names to hashed HTTPS CDN URLs.

Options:
  --manifest <path>   Path to brand.json (default: brand/brand.json)
  --dir <path>        Brand folder (default: dirname(--manifest))
  --cdn-base <url>    HTTPS CDN base URL (default: https://cdn.anglehq.net/brands/<slug>/)
  --stage <dir>       Empty directory to stage hashed files for rclone upload
  --plan-dir <dir>    Empty directory for rclone --files-from-raw lists (prints TSV plan to stdout)
  --out <path>        Output path for resolved manifest JSON
  --dry-run           Validate and plan without writing staged files or resolved manifest
  --json              Print the resolved manifest JSON to stdout
  -h, --help          Show this help`;

/** Runs the `brand` CLI and returns the process exit code (0 on success, 1 on validation/publish error, 2 on usage). */
export function runBrandCli(argv, io = { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) }) {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help") {
    io.stdout(`${ROOT_USAGE}\n`);
    return 0;
  }
  if (command !== "publish") {
    io.stderr(`brand: unknown command "${command}"\n\n${ROOT_USAGE}\n`);
    return 2;
  }

  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        manifest: { type: "string" },
        dir: { type: "string" },
        "cdn-base": { type: "string" },
        stage: { type: "string" },
        "plan-dir": { type: "string" },
        out: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (err) {
    io.stderr(`brand publish: ${err.message}\n\n${PUBLISH_USAGE}\n`);
    return 2;
  }

  if (values.help) {
    io.stdout(`${PUBLISH_USAGE}\n`);
    return 0;
  }
  if (positionals.length > 0) {
    io.stderr(`brand publish: unexpected argument "${positionals[0]}"\n\n${PUBLISH_USAGE}\n`);
    return 2;
  }
  if (values["plan-dir"] && values.json) {
    io.stderr("brand publish: --plan-dir and --json both write to stdout; pick one\n");
    return 2;
  }
  if (values["plan-dir"] && !values["dry-run"] && !values.stage) {
    io.stderr("brand publish: --plan-dir requires --stage (unless --dry-run is set)\n");
    return 2;
  }

  try {
    const manifestPath = values.manifest ?? (values.dir ? join(values.dir, "brand.json") : "brand/brand.json");
    const plan = planBrandPublish({
      manifestPath,
      baseDir: values.dir,
      cdnBase: values["cdn-base"],
    });

    const result = stageBrandPublish(plan, {
      stageDir: values.stage,
      planDir: values["plan-dir"],
      outManifestPath: values.out,
      dryRun: values["dry-run"],
    });

    if (values.json) {
      io.stdout(JSON.stringify(plan.resolvedManifest, null, 2) + "\n");
    } else if (values["plan-dir"] && !values["dry-run"]) {
      for (const line of result.planLines) {
        io.stdout(`${line.listPath}\t${line.cacheControl}\t${line.contentType}\n`);
      }
    } else {
      const mode = values["dry-run"] ? "dry-run" : values.stage ? "staged" : "planned";
      io.stdout(`brand publish (${mode}): ${plan.slug} — ${plan.files.length} public file(s) → ${plan.cdnBase}\n`);
      for (const f of plan.files) {
        io.stdout(`  ${f.logicalPath} → ${f.hashedPath} (${f.contentType}, ${f.cacheControl})\n`);
      }
      if (!values["dry-run"] && values.out) {
        io.stdout(`resolved manifest → ${resolve(values.out)}\n`);
      }
    }
    return 0;
  } catch (err) {
    io.stderr(`brand publish: ${err.message}\n`);
    return 1;
  }
}

function isDirectInvocation() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}

if (isDirectInvocation()) {
  process.exit(runBrandCli(process.argv.slice(2)));
}
