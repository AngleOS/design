#!/usr/bin/env node
// Preflight check (AngleOS/projects#1482): verifies that committed packages/brand/dist/DESIGN.md and
// packages/brand/dist/angle-games/DESIGN.md match their generators whenever packages/ui/src/design-md/,
// packages/ui/src/theme.ts, packages/ui/src/checks/{theme,types}.ts, packages/brand/src/, packages/brand/lib/, or
// either generated DESIGN.md file changed relative to origin/master (or in the working tree). Exits 0 immediately
// using Node built-ins only when none of those paths changed; when checking, rebuilds @angleos/ui unless --no-build
// is passed so a pre-merge gitignored packages/ui/dist/ never hides a stale DESIGN.md.
//
//   node scripts/check-design-md.mjs [--force] [--no-build] [--repo <dir>] [--base <ref>]
//
// Flags:
//   --force       Always check freshness even when git shows no relevant changed files.
//   --no-build    Skip rebuilding @angleos/ui before importing the brand DESIGN.md generators.
//   --repo <dir>  Repository root to inspect (defaults to this repository).
//   --base <ref>  Base git ref to diff against (defaults to origin/HEAD, then origin/master, then master).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

export const TRIGGER_PREFIXES = [
  "packages/ui/src/design-md/",
  "packages/brand/src/",
  "packages/brand/lib/",
];

export const TRIGGER_FILES = [
  "packages/ui/src/theme.ts",
  "packages/ui/src/checks/theme.ts",
  "packages/ui/src/checks/types.ts",
  "packages/brand/dist/DESIGN.md",
  "packages/brand/dist/angle-games/DESIGN.md",
];

/** True when any changed path can affect a generated DESIGN.md (or edits one directly). */
export function needsDesignMdCheck(paths) {
  return paths.some(
    (p) => TRIGGER_FILES.includes(p) || TRIGGER_PREFIXES.some((prefix) => p.startsWith(prefix)),
  );
}

function git(repoRoot, args, { allowFail = false } = {}) {
  try {
    return execFileSync("git", ["-C", repoRoot, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (err) {
    if (allowFail) return "";
    throw err;
  }
}

export function defaultBase(repoRoot = REPO_ROOT) {
  const sym = git(repoRoot, ["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"], { allowFail: true });
  if (sym) return sym;
  for (const ref of ["origin/master", "master"]) {
    if (git(repoRoot, ["rev-parse", "--verify", "--quiet", ref], { allowFail: true })) return ref;
  }
  return "";
}

/** Unique repo-relative paths changed since merge-base with `baseRef`, plus uncommitted and untracked files. */
export function changedFiles(repoRoot = REPO_ROOT, baseRef = defaultBase(repoRoot)) {
  const paths = new Set();
  if (baseRef) {
    const mergeBase = git(repoRoot, ["merge-base", "HEAD", baseRef], { allowFail: true });
    if (mergeBase) {
      for (const line of git(repoRoot, ["diff", "--name-only", "--no-renames", mergeBase, "HEAD"], { allowFail: true }).split("\n")) {
        if (line) paths.add(line);
      }
    }
  }
  for (const line of git(repoRoot, ["diff", "--name-only", "--no-renames", "HEAD"], { allowFail: true }).split("\n")) {
    if (line) paths.add(line);
  }
  for (const line of git(repoRoot, ["ls-files", "--others", "--exclude-standard"], { allowFail: true }).split("\n")) {
    if (line) paths.add(line);
  }
  return [...paths].sort();
}

/** Compare committed DESIGN.md files against their live generators; returns an array of stale repo-relative paths. */
export async function findStaleDesignMd(repoRoot = REPO_ROOT) {
  const targets = [
    {
      path: "packages/brand/dist/DESIGN.md",
      module: "packages/brand/src/design.mjs",
      exportName: "designMd",
    },
    {
      path: "packages/brand/dist/angle-games/DESIGN.md",
      module: "packages/brand/src/angle-games/design.mjs",
      exportName: "angleGamesDesignMd",
    },
  ];
  const stale = [];
  for (const target of targets) {
    const mod = await import(pathToFileURL(join(repoRoot, target.module)).href);
    const expected = mod[target.exportName]();
    const fullPath = join(repoRoot, target.path);
    const actual = existsSync(fullPath) ? readFileSync(fullPath, "utf8") : null;
    if (actual !== expected) stale.push(target.path);
  }
  return stale;
}

function buildUi(repoRoot) {
  try {
    execFileSync("npm", ["run", "build", "-w", "@angleos/ui"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    const detail = [err.stdout, err.stderr].filter(Boolean).join("\n").trim();
    throw new Error(`failed to build @angleos/ui before checking DESIGN.md${detail ? `:\n${detail}` : ""}`);
  }
}

export async function checkDesignMd({ repoRoot = REPO_ROOT, base, force = false, noBuild = false } = {}) {
  const files = force ? [] : changedFiles(repoRoot, base ?? defaultBase(repoRoot));
  if (!force && !needsDesignMdCheck(files)) {
    return { checked: false, stale: [], files };
  }
  if (!noBuild) {
    buildUi(repoRoot);
  }
  const stale = await findStaleDesignMd(repoRoot);
  return { checked: true, stale, files };
}

export function parseArgs(argv) {
  const opts = { repoRoot: REPO_ROOT, base: undefined, force: false, noBuild: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--force") opts.force = true;
    else if (arg === "--no-build") opts.noBuild = true;
    else if (arg === "--repo" || arg === "--base") {
      if (i + 1 >= argv.length) throw new Error(`missing value for ${arg}`);
      const value = argv[++i];
      if (arg === "--repo") opts.repoRoot = resolve(value);
      else opts.base = value;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const { stale } = await checkDesignMd(opts);
    if (stale.length > 0) {
      process.stderr.write(
        `stale DESIGN.md: ${stale.join(", ")}\n` +
        "Run `npm run build -w @angleos/brand` and commit the regenerated dist/ files.\n",
      );
      process.exit(1);
    }
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
}
