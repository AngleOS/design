#!/usr/bin/env node
// Releases every package in packages/*/ (D-006, D-20261209-npmjs-releases, D-20261212-release-please).
// Versions, CHANGELOG.md and GitHub Releases come from Conventional Commit squash titles via release-please
// (.github/workflows/release-please.yml). This script holds the PR guard and the registry publishing steps:
//
//   node scripts/release.mjs check      On a pull request's merged result, in ci.yml's `repo` job:
//                                       - refuses hand edits to `version` in packages/*/package.json,
//                                         `.release-please-manifest.json`, and new `.changes/` files;
//                                       - compares each touched workspace package's packed file list
//                                         (`npm pack --dry-run --json --ignore-scripts`) and `package.json` `exports`
//                                         against `origin/<base>` and fails when a previously shipped file or export
//                                         entry is removed without `!` in the PR title or a column-0
//                                         `BREAKING CHANGE:` footer in the PR body;
//                                       - refuses `feat` / `fix` PR titles when the diff touches only non-shipped
//                                         files (.github/, scripts/, tests/, kb/, package tests/README/stories, or
//                                         devDependencies-only package.json edits), preventing spurious releases.
//                                       Reads live PR title/body from GitHub (`PR_NUMBER`, `GITHUB_REPOSITORY`,
//                                       `GITHUB_TOKEN`, `GITHUB_API_URL`) so re-running a failed `repo` job after
//                                       `gh pr edit` sees the updated metadata, falling back to `PR_TITLE`/`PR_BODY`.
//                                       Allows release-please PRs (`release-please--*`) and agentd landing-chain
//                                       candidates (`agentd/train/*`) when every edited package version matches
//                                       `.release-please-manifest.json` (skipping PR-title/breaking checks on those
//                                       automated branches, whose member PRs were checked individually).
//   node scripts/release.mjs npm        On a release-please tag push (<pkg>-v<version>), in release.yml's `npm` job:
//                                       verifies the tag matches packages/<pkg>/package.json's `version` and publishes
//                                       to npmjs.com by trusted publishing (OIDC + provenance, npm >= 11.5.1 on a
//                                       GitHub-hosted runner). Also publishes any tagged runtime workspace dependency
//                                       at HEAD first, in dependency order.
//   node scripts/release.mjs verdaccio  On a release-please tag push, in release.yml's `verdaccio` job: mirrors the
//                                       npm tarball (exact same integrity hash) to https://packages.anglehq.net/ under
//                                       `latest`, or packs from the workspace while a package awaits its first hand
//                                       publish on npmjs (design#92).
//   node scripts/release.mjs canary     On master pushes, in ci.yml's `verdaccio` job (ca-server's deploy-design
//                                       runner): publishes a canary of each package under the `canary` dist-tag
//                                       (<major>.<minor>.<patch+1>-canary.<UTC commit time>.g<sha7>).
//
// Every target is checked before it's written, so a rerun or a partial failure publishes only what's missing.
import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const execFile = promisify(execFileCb);

// Releases: where anyone installs from with no .npmrc.
export const NPM_REGISTRY = "https://registry.npmjs.org/";
// Our Verdaccio: anyone reads mirrored releases and canaries here (AngleOS/infra#522), and the publisher token
// publishes them here too (AngleOS/infra D-20261211-packages-single-registry).
export const PUBLIC_REGISTRY = "https://packages.anglehq.net/";
export const DEFAULT_REGISTRY = PUBLIC_REGISTRY;
// The first npm with trusted publishing (https://docs.npmjs.com/trusted-publishers/).
export const MIN_NPM_VERSION = "11.5.1";
export const CANARY_TAG = "canary";
export const MANIFEST_FILE = ".release-please-manifest.json";

const PLAIN_VERSION = /^\d+\.\d+\.\d+$/;
// The fields where a package names a workspace sibling it needs at runtime. devDependencies stay as they are.
const SIBLING_FIELDS = ["dependencies", "optionalDependencies", "peerDependencies"];
const CONVENTIONAL_TITLE = /^([a-z]+)(?:\(([^)]*)\))?(!)?:\s*((?:\S.*)?)$/i; // \S: \s* can't give back to .*
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:\s*\S/m;
const PACKAGE_FILE = /^packages\/([^/]+)\/(.+)$/;
// Paths inside `packages/<pkg>/` that are dev/test/docs only and do not ship functional code or assets.
const NON_SHIPPED_PKG_PATH =
  /^(?:tests\/|\.storybook\/|examples\/|emails\/|guidelines\/|README\.md$|CHANGELOG\.md$|vitest\.config\.[^/]+$|size-budgets\.json$|tsconfig\.json$|src\/test-setup\.[^/]+$)|\.(?:test|spec|stories)\.[cm]?[jt]sx?$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Parses a Conventional Commit PR title (`type(scope)!: summary`), or returns null when it doesn't match. */
export function parseConventionalTitle(title) {
  if (typeof title !== "string") return null;
  const m = CONVENTIONAL_TITLE.exec(title.trim());
  if (!m) return null;
  return {
    type: m[1].toLowerCase(),
    scope: m[2] || null,
    breaking: m[3] === "!",
    summary: m[4].trim(),
  };
}

/** Whether a PR carries a Conventional Commit breaking-change marker (`!` before `:` in title, or a
 * `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer in body). */
export function hasBreakingChangeMarker({ title = "", body = "" } = {}) {
  if (parseConventionalTitle(title)?.breaking) return true;
  return typeof body === "string" && BREAKING_FOOTER.test(body);
}

/** Collects exported subpath and condition entries from a `package.json` `exports` field into a Map of
 * `entryKey -> parentKey | null`, so callers can report the shallowest removed entry cleanly. */
export function collectExportEntries(exportsField) {
  const entries = new Map();
  if (exportsField == null) return entries;

  let subpaths;
  if (typeof exportsField === "string" || Array.isArray(exportsField)) {
    subpaths = { ".": exportsField };
  } else if (isPlainObject(exportsField)) {
    const keys = Object.keys(exportsField);
    if (keys.length === 0) return entries;
    // Condition sugar: top-level keys not starting with "." apply to ".".
    subpaths = keys.every((k) => !k.startsWith(".")) ? { ".": exportsField } : exportsField;
  } else {
    return entries;
  }

  const walkConditions = (subpath, target, parentKey, condTrail) => {
    if (typeof target === "string") {
      // A plain string target is equivalent to `{ default: target }` so widening a string to `{ default, types }`
      // is non-breaking, while dropping `types` from `{ types, default }` is detected.
      if (condTrail.length === 0) entries.set(`${subpath} [default]`, subpath);
      return;
    }
    if (!isPlainObject(target)) return;
    for (const [cond, val] of Object.entries(target)) {
      if (val == null) continue;
      const nextTrail = [...condTrail, cond];
      const key = `${subpath} [${nextTrail.join(" > ")}]`;
      entries.set(key, parentKey);
      walkConditions(subpath, val, key, nextTrail);
    }
  };

  for (const [subpath, target] of Object.entries(subpaths)) {
    if (target == null) continue;
    entries.set(subpath, null);
    walkConditions(subpath, target, subpath, []);
  }
  return entries;
}

/** Export subpath or condition keys present in `baseExports` and removed (or nulled) in `headExports`. */
export function removedExportEntries(baseExports, headExports) {
  const baseEntries = collectExportEntries(baseExports);
  const headEntries = collectExportEntries(headExports);
  const missing = new Set();
  for (const key of baseEntries.keys()) {
    if (!headEntries.has(key)) missing.add(key);
  }
  return [...missing].filter((key) => {
    let parent = baseEntries.get(key);
    while (parent != null) {
      if (missing.has(parent)) return false;
      parent = baseEntries.get(parent);
    }
    return true;
  });
}

/** Whether `headPkg` differs from `basePkg` only in `devDependencies` (or key order/formatting). */
export function isDevDependenciesOnlyPackageJsonEdit(basePkg, headPkg) {
  if (!basePkg || !headPkg) return false;
  const { devDependencies: _b, ...baseRest } = basePkg;
  const { devDependencies: _h, ...headRest } = headPkg;
  return canonicalJson(baseRest) === canonicalJson(headRest);
}

/** Whether a repo-relative changed path touches only non-shipped files (repo tooling/CI/tests/kb, package
 * tests/stories/README, or a `devDependencies`-only `package.json` edit). */
export function isNonShippedFile(filePath, { basePkg = null, headPkg = null } = {}) {
  const m = PACKAGE_FILE.exec(filePath);
  if (!m) return true;
  const rel = m[2];
  if (rel === "package.json") return isDevDependenciesOnlyPackageJsonEdit(basePkg, headPkg);
  return NON_SHIPPED_PKG_PATH.test(rel);
}

/** Runs `npm pack --dry-run --json --ignore-scripts` in `pkgDir` and returns sorted packed file paths. */
export async function packedFilesForDir(pkgDir) {
  const { stdout } = await execFile("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: pkgDir,
    maxBuffer: 10 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout);
  const pack = Array.isArray(parsed) ? parsed[0] : parsed;
  return (pack?.files ?? []).map((f) => f.path).sort();
}

async function extractBasePackage(rootDir, mergeBase, pkg, destDir, indexPath) {
  mkdirSync(destDir, { recursive: true });
  const env = { ...process.env, GIT_INDEX_FILE: indexPath };
  await execFile("git", ["read-tree", `${mergeBase}:packages/${pkg}`], { cwd: rootDir, env, maxBuffer: 10 * 1024 * 1024 });
  await execFile("git", ["checkout-index", "-a", `--prefix=${destDir}/`], { cwd: rootDir, env, maxBuffer: 10 * 1024 * 1024 });
}

function formatItemList(items, max = 15) {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} (+${items.length - max} more)` : shown;
}

export function normalizeRegistryUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported registry protocol: ${url.protocol} (${raw})`);
  }
  const pathname = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  return `${url.origin}${pathname}`;
}

export function encodePackageName(name) {
  if (name.startsWith("@")) {
    return `@${encodeURIComponent(name.slice(1))}`;
  }
  return encodeURIComponent(name);
}

export function discoverPackages(rootDir) {
  const packagesDir = join(rootDir, "packages");
  const entries = readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const pkgs = [];
  for (const pkg of entries) {
    const dir = join(packagesDir, pkg);
    const pkgJsonPath = join(dir, "package.json");
    if (!existsSync(pkgJsonPath)) continue;
    const manifest = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    if (!manifest.name || !manifest.version) {
      throw new Error(`${pkgJsonPath}: missing name or version`);
    }
    pkgs.push({
      dir,
      pkg,
      name: manifest.name,
      version: manifest.version,
      isPrivate: manifest.private === true,
      publishConfig: manifest.publishConfig ?? {},
    });
  }
  return pkgs;
}

/** <major>.<minor>.<patch+1>-canary.<UTC yyyymmddhhmmss of the commit>.g<sha7>: above the release it follows, below
 * the next one, so no `^` range picks it up, and canaries sort by time. The `g` keeps an all-digit sha from being a
 * numeric identifier with a leading zero, which semver forbids. */
export function canaryVersion(version, { sha, time }) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`canaryVersion: ${version} is not a plain major.minor.patch`);
  const stamp = new Date(time * 1000).toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}-canary.${stamp}.g${sha.slice(0, 7)}`;
}

/** The last commit that changed `path`: a canary is keyed by it, so a push that leaves a package alone publishes no
 * new canary of it. Needs the history (ci.yml checks out with fetch-depth: 0). */
export async function lastCommit({ rootDir, path }) {
  const { stdout } = await execFile("git", ["log", "-1", "--format=%H %ct", "--", path], { cwd: rootDir });
  const [sha, time] = stdout.trim().split(" ");
  if (!sha) throw new Error(`No commit touches ${path}: is the checkout shallow?`);
  return { sha, time: Number(time) };
}

export function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}

async function git(rootDir, ...args) {
  const { stdout } = await execFile("git", args, { cwd: rootDir, maxBuffer: 10 * 1024 * 1024 });
  return stdout;
}

async function gitShowJson(rootDir, refPath) {
  try {
    return JSON.parse(await git(rootDir, "show", refPath));
  } catch {
    return null;
  }
}

/** Parses `<pkg>-v<major>.<minor>.<patch>` against the workspace's packages. Throws if `tag` doesn't name a known
 * package and a plain semver version. */
export function parseReleaseTag(tag, packages) {
  if (!tag || typeof tag !== "string") {
    throw new Error("RELEASE_TAG (or GITHUB_REF_NAME) is required (expected <package>-v<major>.<minor>.<patch>)");
  }
  // Match longest package directory name first so hyphenated names (lighthouse-config) match unambiguously.
  const ordered = [...packages].sort((a, b) => b.pkg.length - a.pkg.length);
  for (const p of ordered) {
    const prefix = `${p.pkg}-v`;
    if (!tag.startsWith(prefix)) continue;
    const version = tag.slice(prefix.length);
    if (PLAIN_VERSION.test(version)) {
      return { ...p, tag, tagVersion: version };
    }
  }
  throw new Error(
    `Tag "${tag}" does not match <package>-v<major>.<minor>.<patch> for any package (${packages.map((p) => p.pkg).join(", ")})`,
  );
}

/** Runtime workspace dependencies of `pkg` (from dependencies, optionalDependencies, peerDependencies). */
function runtimeDeps(pkg, byName) {
  const manifest = JSON.parse(readFileSync(join(pkg.dir, "package.json"), "utf8"));
  return SIBLING_FIELDS.flatMap((f) => Object.keys(manifest[f] ?? {})).filter((d) => byName.has(d) && d !== pkg.name);
}

/** The packages with each one after the siblings it depends on at runtime, so a release never reaches a registry
 * before a release it needs. */
export function dependencyOrder(packages) {
  const byName = new Map(packages.map((p) => [p.name, p]));
  const order = [];
  const visit = (p, path) => {
    if (order.includes(p)) return;
    if (path.includes(p.name)) throw new Error(`${[...path, p.name].join(" -> ")}: packages can't depend on each other in a cycle`);
    for (const dep of runtimeDeps(p, byName)) visit(byName.get(dep), [...path, p.name]);
    order.push(p);
  };
  for (const p of packages) visit(p, []);
  return order;
}

/** Resolves the package named by `tag`, verifies its `package.json` version equals the tag's version, and includes any
 * runtime workspace dependencies that are also tagged at HEAD (matching their `package.json` version), ordered in
 * `dependencyOrder`. This guarantees a dependent never publishes before a sibling released in the same commit. */
export async function taggedPackagesAtHead({ rootDir, tag, packages }) {
  const primary = parseReleaseTag(tag, packages);
  if (primary.version !== primary.tagVersion) {
    throw new Error(
      `Tag ${tag} names version ${primary.tagVersion}, but packages/${primary.pkg}/package.json has version ${primary.version}`,
    );
  }

  const headTags = (await git(rootDir, "tag", "--points-at", "HEAD"))
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
  const taggedByName = new Map([[primary.name, { ...primary, tag }]]);
  for (const t of headTags) {
    let parsed;
    try {
      parsed = parseReleaseTag(t, packages);
    } catch {
      continue;
    }
    if (parsed.version === parsed.tagVersion && !taggedByName.has(parsed.name)) {
      taggedByName.set(parsed.name, { ...parsed, tag: t });
    }
  }

  // Collect transitive runtime dependencies of `primary` that are also tagged at HEAD.
  const byName = new Map(packages.map((p) => [p.name, p]));
  const needed = new Set([primary.name]);
  const walk = (pkg) => {
    for (const depName of runtimeDeps(pkg, byName)) {
      if (taggedByName.has(depName) && !needed.has(depName)) {
        needed.add(depName);
        walk(byName.get(depName));
      }
    }
  };
  walk(primary);

  return dependencyOrder([...needed].map((name) => taggedByName.get(name)));
}

/** Fetches live PR title and body from GitHub's REST API (`GET /repos/<repo>/pulls/<prNumber>`) so re-running a
 * failed `repo` job after editing the PR title/body sees the updated values instead of the frozen webhook payload.
 * Returns null when `repo`/`prNumber` are absent or the request fails, so callers fall back to `PR_TITLE`/`PR_BODY`. */
export async function fetchPullRequestMetadata({
  repo,
  prNumber,
  token = "",
  apiBase = process.env.GITHUB_API_URL || "https://api.github.com",
  log = () => {},
} = {}) {
  if (!repo || !prNumber) return null;
  const num = String(prNumber).trim();
  if (!/^\d+$/.test(num)) return null;
  let base = apiBase;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const url = `${base}/repos/${repo}/pulls/${num}`;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "angleos-design-release-check",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      log(`release check: could not fetch live PR #${num} metadata from ${base} (HTTP ${res.status}); falling back to PR_TITLE/PR_BODY`);
      await res.body?.cancel();
      return null;
    }
    const data = await res.json();
    if (typeof data?.title !== "string") return null;
    return { title: data.title, body: typeof data.body === "string" ? data.body : "" };
  } catch (err) {
    log(
      `release check: could not fetch live PR #${num} metadata (${err instanceof Error ? err.message : String(err)}); ` +
        `falling back to PR_TITLE/PR_BODY`,
    );
    return null;
  }
}

/** The `check` step, on a pull request's merged result (ci.yml's `repo` job):
 * - Normal PRs may never edit `version` in packages/<pkg>/package.json or existing entries in
 *   `.release-please-manifest.json`, and may not add files under `.changes/`.
 * - Normal PRs may not remove any previously shipped packed file (`npm pack --dry-run --json --ignore-scripts`) or
 *   `package.json` `exports` entry compared against `base` without a breaking-change marker (`!` in PR title or a
 *   column-0 `BREAKING CHANGE:` footer in PR body).
 * - Normal PRs may not use a `feat` or `fix` PR title when the diff touches only non-shipped files (`.github/`,
 *   `scripts/`, `tests/`, `kb/`, package tests/README/stories, or `devDependencies`-only `package.json` edits).
 * - When `prNumber` and `repo` are provided (as in CI), fetches the live PR title and body from the GitHub API
 *   (falling back to `prTitle`/`prBody`) so re-running a failed `repo` job after editing the PR sees the new metadata.
 * - release-please PRs (`release-please--*`) and agentd landing-chain candidates (`agentd/train/*`) may update
 *   versions, provided every changed package's `package.json` `version` matches `.release-please-manifest.json`, and
 *   skip PR-title/breaking checks (train members were already checked individually).
 * - When `.release-please-manifest.json` does not exist on `base` yet (the initial bootstrap PR introducing
 *   release-please), every package's `package.json` `version` must match `.release-please-manifest.json` and an
 *   existing `<pkg>-v<version>` tag. */
export async function checkVersions({
  rootDir = process.cwd(),
  base = `origin/${process.env.GITHUB_BASE_REF || "master"}`,
  branch = process.env.GITHUB_HEAD_REF || "",
  prTitle = process.env.PR_TITLE || "",
  prBody = process.env.PR_BODY || "",
  prNumber = process.env.PR_NUMBER || "",
  repo = process.env.GITHUB_REPOSITORY || "",
  githubToken = process.env.GITHUB_TOKEN || "",
  githubApiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  log = (msg) => console.log(msg),
} = {}) {
  const mergeBase = (await git(rootDir, "merge-base", base, "HEAD")).trim();
  const packages = discoverPackages(rootDir);
  const problems = [];

  const addedChanges = (await git(rootDir, "diff", "--no-renames", "--name-only", "--diff-filter=AM", mergeBase, "HEAD", "--", ".changes/"))
    .split("\n")
    .filter(Boolean);
  if (addedChanges.length) {
    problems.push(
      `Don't add files under .changes/ (${addedChanges.join(", ")}): release-please computes versions and changelogs ` +
        `from Conventional Commit PR titles (design#192). Remove those files.`,
    );
  }

  const manifestPath = join(rootDir, MANIFEST_FILE);
  const headManifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
  const baseManifest = await gitShowJson(rootDir, `${mergeBase}:${MANIFEST_FILE}`);
  const allowVersionBump = branch.startsWith("release-please--") || branch.startsWith("agentd/train/");

  if (!headManifest) {
    problems.push(`Missing ${MANIFEST_FILE}: release-please manifest must track every package in packages/*/.`);
  } else if (!baseManifest) {
    // Bootstrap PR introducing release-please: verify manifest matches package.json and existing release tags.
    for (const { pkg, version } of packages) {
      const key = `packages/${pkg}`;
      if (headManifest[key] !== version) {
        problems.push(`${key}/package.json version is ${version}, but ${MANIFEST_FILE} has ${headManifest[key] ?? "(missing)"}.`);
      }
      const tag = `${pkg}-v${version}`;
      const existingTag = (await git(rootDir, "tag", "--list", tag)).trim();
      if (!existingTag) {
        problems.push(`Bootstrap ${key} version ${version} has no existing git tag ${tag}.`);
      }
    }
  } else if (allowVersionBump) {
    for (const { pkg, version } of packages) {
      const key = `packages/${pkg}`;
      const basePkg = await gitShowJson(rootDir, `${mergeBase}:${key}/package.json`);
      if (basePkg && basePkg.version !== version && headManifest[key] !== version) {
        problems.push(
          `${key}/package.json: version is ${version}, but ${MANIFEST_FILE} has ${headManifest[key] ?? "(missing)"}. Keep them in sync.`,
        );
      }
    }
    const pkgByPath = new Map(packages.map((p) => [`packages/${p.pkg}`, p]));
    for (const [path, baseVer] of Object.entries(baseManifest)) {
      const headVer = headManifest[path];
      if (headVer !== baseVer) {
        const pkg = pkgByPath.get(path);
        if (!pkg || pkg.version !== headVer) {
          problems.push(
            `${MANIFEST_FILE}: ${path} changed from ${baseVer} to ${headVer ?? "(removed)"}, but ${path}/package.json has ${pkg?.version ?? "(missing)"}.`,
          );
        }
      }
    }
  } else {
    for (const { pkg, version } of packages) {
      const key = `packages/${pkg}`;
      const basePkg = await gitShowJson(rootDir, `${mergeBase}:${key}/package.json`);
      if (basePkg && basePkg.version !== version) {
        problems.push(
          `${key}/package.json: version is ${version} here and ${basePkg.version} on ${base}. Don't edit version: ` +
            `release-please bumps versions and CHANGELOG.md from Conventional Commit PR titles (design#192). Put it back to ${basePkg.version}.`,
        );
      }
    }
    for (const [path, baseVer] of Object.entries(baseManifest)) {
      if (headManifest[path] !== baseVer) {
        problems.push(
          `${MANIFEST_FILE}: ${path} is ${headManifest[path] ?? "(removed)"} here and ${baseVer} on ${base}. ` +
            `Don't edit ${MANIFEST_FILE} by hand: release-please owns it (design#192).`,
        );
      }
    }
  }

  if (!allowVersionBump) {
    const livePr = await fetchPullRequestMetadata({ repo, prNumber, token: githubToken, apiBase: githubApiUrl, log });
    const resolvedTitle = livePr ? livePr.title : prTitle;
    const resolvedBody = livePr ? livePr.body : prBody;

    const changedFiles = (await git(rootDir, "diff", "--no-renames", "--name-only", "-z", mergeBase, "HEAD"))
      .split("\0")
      .filter(Boolean);

    // 1. Breaking-change guard: removing any previously shipped packed file or `exports` entry requires `!` or
    //    `BREAKING CHANGE:`.
    if (!hasBreakingChangeMarker({ title: resolvedTitle, body: resolvedBody })) {
      let basePkgNames = [];
      try {
        basePkgNames = (await git(rootDir, "ls-tree", "-d", "--name-only", `${mergeBase}:packages`))
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .sort();
      } catch {
        basePkgNames = [];
      }

      const rootIgnoreChanged = changedFiles.some((f) => f === ".gitignore" || f === ".npmignore");
      const breakingFindings = [];
      let tmpDir = null;
      try {
        for (const pkg of basePkgNames) {
          const pkgChanged = rootIgnoreChanged || changedFiles.some((f) => f.startsWith(`packages/${pkg}/`));
          if (!pkgChanged) continue;

          const basePkg = await gitShowJson(rootDir, `${mergeBase}:packages/${pkg}/package.json`);
          if (!basePkg || basePkg.private === true) continue;

          const headPkgPath = join(rootDir, "packages", pkg, "package.json");
          if (!existsSync(headPkgPath)) {
            breakingFindings.push({ pkg, name: basePkg.name, removedPackage: true, removedExports: [], removedFiles: [] });
            continue;
          }

          const headPkg = JSON.parse(readFileSync(headPkgPath, "utf8"));
          const removedExports = removedExportEntries(basePkg.exports, headPkg.exports);

          tmpDir ??= mkdtempSync(join(tmpdir(), "angleos-check-base-"));
          const basePkgDir = join(tmpDir, pkg);
          await extractBasePackage(rootDir, mergeBase, pkg, basePkgDir, join(tmpDir, `${pkg}.index`));
          const [basePacked, headPacked] = await Promise.all([
            packedFilesForDir(basePkgDir),
            packedFilesForDir(join(rootDir, "packages", pkg)),
          ]);
          const headPackedSet = new Set(headPacked);
          const removedFiles = basePacked.filter((f) => !headPackedSet.has(f));

          if (removedExports.length || removedFiles.length) {
            breakingFindings.push({ pkg, name: basePkg.name, removedPackage: false, removedExports, removedFiles });
          }
        }
      } finally {
        if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
      }

      if (breakingFindings.length) {
        const details = breakingFindings.map((f) => {
          if (f.removedPackage) return `  - ${f.name} (packages/${f.pkg}): published package removed`;
          const parts = [];
          if (f.removedExports.length) parts.push(`removed exports: ${formatItemList(f.removedExports)}`);
          if (f.removedFiles.length) parts.push(`removed packed files: ${formatItemList(f.removedFiles)}`);
          return `  - ${f.name} (packages/${f.pkg}): ${parts.join("; ")}`;
        });
        const examplePkg = breakingFindings[0].pkg;
        problems.push(
          `Shipped package files or exports were removed compared to ${base}, without a breaking-change marker:\n` +
            `${details.join("\n")}\n` +
            `Either restore the removed file(s)/export(s), or mark the PR breaking with "!" in the PR title ` +
            `(e.g. "feat(${examplePkg})!: ...") or a "BREAKING CHANGE: ..." footer in the PR body.`,
        );
      }
    }

    // 2. Non-shipped title guard: prevent `feat:` / `fix:` PRs from cutting spurious release-please bumps when the
    //    diff touches only tooling, CI, tests, kb, READMEs, or devDependencies-only package.json edits.
    const parsedTitle = parseConventionalTitle(resolvedTitle);
    if (parsedTitle && (parsedTitle.type === "feat" || parsedTitle.type === "fix") && changedFiles.length > 0) {
      const pkgJsonCache = new Map();
      const loadPkgPair = async (pkg) => {
        if (!pkgJsonCache.has(pkg)) {
          const basePkg = await gitShowJson(rootDir, `${mergeBase}:packages/${pkg}/package.json`);
          const headPath = join(rootDir, "packages", pkg, "package.json");
          const headPkg = existsSync(headPath) ? JSON.parse(readFileSync(headPath, "utf8")) : null;
          pkgJsonCache.set(pkg, { basePkg, headPkg });
        }
        return pkgJsonCache.get(pkg);
      };

      let hasShippedChange = false;
      for (const file of changedFiles) {
        const m = PACKAGE_FILE.exec(file);
        const pair = m && m[2] === "package.json" ? await loadPkgPair(m[1]) : undefined;
        if (!isNonShippedFile(file, pair)) {
          hasShippedChange = true;
          break;
        }
      }

      if (!hasShippedChange) {
        problems.push(
          `PR title "${resolvedTitle}" uses "${parsedTitle.type}", which triggers a release-please version bump, ` +
            `but this PR touches only non-shipped files (${formatItemList(changedFiles, 8)}). ` +
            `Use a non-releasing Conventional Commit type such as "chore:", "ci:", "docs:", "test:", or "build:" instead.`,
        );
      }
    }
  }

  if (problems.length) throw new Error(problems.join("\n\n"));
  log(`release check: ok (${packages.map((p) => `${p.name}@${p.version}`).join(", ")})`);
}

/** Whether `name@version` is on the registry, from its version document (`/<name>/<version>`), which npmjs serves
 * fresh right after a publish where the package document can lag. */
export async function isRegistryPublished({ registry, name, version }) {
  const base = normalizeRegistryUrl(registry);
  const url = `${base}${encodePackageName(name)}/${encodeURIComponent(version)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (res.status === 404) return false;
  if (res.status !== 200) {
    const text = await res.text().catch(() => "");
    throw new Error(`Registry lookup failed for ${name} at ${base}: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
  }
  const data = await res.json();
  return Boolean(data && data.version === version);
}

/** Whether the registry has any version of `name` (its package document, `/<name>`): npm's trusted publishing works
 * only for a package that already exists there. */
export async function isRegistryPackage({ registry, name }) {
  const base = normalizeRegistryUrl(registry);
  const res = await fetch(`${base}${encodePackageName(name)}`, { headers: { Accept: "application/json" } });
  if (res.status === 404) return false;
  if (res.status !== 200) {
    const text = await res.text().catch(() => "");
    throw new Error(`Registry lookup failed for ${name} at ${base}: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
  }
  await res.body?.cancel();
  return true;
}

/** Polls isRegistryPublished: a registry may take a moment to show a version it has just accepted. */
export async function waitForPublished({ registry, name, version, attempts = 10, delayMs = 6000 }) {
  for (let i = 0; i < attempts; i++) {
    if (await isRegistryPublished({ registry, name, version })) return true;
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

function onlyTarball(destDir, what) {
  const tarballs = readdirSync(destDir).filter((f) => f.endsWith(".tgz")).sort();
  if (tarballs.length !== 1) {
    throw new Error(`Expected 1 tarball from npm pack ${what}, found ${tarballs.length}: ${tarballs.join(", ")}`);
  }
  return join(destDir, tarballs[0]);
}

/** Packs the workspace package `name`; with `version` (used for canaries), packs it at that version and puts
 * `package.json` back after. Releases already have their version and sibling ranges in `package.json`. */
export async function packPackage({ rootDir, name, dir, destDir, version, env }) {
  mkdirSync(destDir, { recursive: true });
  const pkgJsonPath = join(dir, "package.json");
  const original = readFileSync(pkgJsonPath, "utf8");
  if (version) {
    const manifest = { ...JSON.parse(original), version };
    writeFileSync(pkgJsonPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  try {
    await execFile("npm", ["pack", "-w", name, "--pack-destination", destDir], {
      cwd: rootDir,
      env,
      maxBuffer: 10 * 1024 * 1024,
    });
  } finally {
    if (version) writeFileSync(pkgJsonPath, original);
  }
  return onlyTarball(destDir, `-w ${name}`);
}

/** Downloads the tarball the registry serves for `name@version`, byte for byte. */
export async function fetchTarball({ name, version, registry, destDir, tmpDir, baseEnv = process.env }) {
  mkdirSync(destDir, { recursive: true });
  const npmrcPath = writeNpmrc({ dir: mkdtempSync(join(tmpDir, "npmrc-")), registry, packageName: name });
  const env = buildPublishEnv({ baseEnv, npmrcPath });
  await execFile("npm", ["pack", `${name}@${version}`, "--registry", normalizeRegistryUrl(registry), "--pack-destination", destDir], {
    cwd: destDir,
    env,
    maxBuffer: 10 * 1024 * 1024,
  });
  return onlyTarball(destDir, `${name}@${version}`);
}

/** A userconfig that sends `packageName` (and its scope) to `registry` only, with the token's env var when given. */
export function writeNpmrc({ dir, registry, packageName, tokenVar }) {
  const base = normalizeRegistryUrl(registry);
  const url = new URL(base);
  const lines = [`registry=${base}`];
  if (tokenVar) lines.unshift(`//${url.host}${url.pathname}:_authToken=\${${tokenVar}}`);
  if (packageName.startsWith("@") && packageName.includes("/")) {
    const scope = packageName.slice(0, packageName.indexOf("/"));
    lines.push(`${scope}:registry=${base}`);
  }
  const npmrcPath = join(dir, ".npmrc");
  writeFileSync(npmrcPath, `${lines.join("\n")}\n`, { mode: 0o600 });
  return npmrcPath;
}

export function buildPublishEnv({ baseEnv = process.env, npmrcPath, token, tokenVar = "VERDACCIO_PUBLISH_TOKEN", caCertPath }) {
  const env = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    const lower = k.toLowerCase();
    // Strip runner-injected pkg-cache registry overrides and any ambient npm auth/userconfig vars.
    if (
      lower === "npm_config_registry" ||
      lower === "npm_config_userconfig" ||
      lower === "npm_config__authtoken" ||
      lower.startsWith("npm_config_@")
    ) {
      continue;
    }
    env[k] = v;
  }
  env.npm_config_userconfig = npmrcPath;
  if (token) env[tokenVar] = token;
  if (caCertPath && !env.NODE_EXTRA_CA_CERTS) {
    env.NODE_EXTRA_CA_CERTS = caCertPath;
  }
  return env;
}

const ALREADY_PUBLISHED = /previously published|EPUBLISHCONFLICT|cannot publish over/i;

/** `npm publish <tarball>` to `registry`. Returns "published", or "exists" when the registry already holds that
 * version (a rerun after a lookup that came back stale). */
export async function publishTarball({ tarballPath, packageName, registry, token, tmpDir, caCertPath, tag, extraArgs = [], baseEnv = process.env }) {
  const base = normalizeRegistryUrl(registry);
  const npmrcDir = mkdtempSync(join(tmpDir, "npmrc-"));
  const tokenVar = token ? "RELEASE_PUBLISH_TOKEN" : undefined;
  const npmrcPath = writeNpmrc({ dir: npmrcDir, registry: base, packageName, tokenVar });
  const env = buildPublishEnv({ baseEnv, npmrcPath, token, tokenVar, caCertPath });
  const args = ["publish", tarballPath, "--registry", base, ...(tag ? ["--tag", tag] : []), ...extraArgs];
  try {
    await execFile("npm", args, { cwd: npmrcDir, env, maxBuffer: 10 * 1024 * 1024 });
    return "published";
  } catch (err) {
    const stderr = err.stderr ? String(err.stderr) : "";
    const stdout = err.stdout ? String(err.stdout) : "";
    const details = [stdout, stderr].filter(Boolean).join("\n");
    if (ALREADY_PUBLISHED.test(details)) return "exists";
    const redact = (text) => (token ? text.replaceAll(token, "[REDACTED]") : text);
    throw new Error(redact(`npm publish failed for ${packageName} to ${base}: ${err.message}${details ? `\n${details}` : ""}`));
  }
}

/** The `npm` job (release.yml, triggered by a release-please `<pkg>-v<version>` tag): publishes the tagged package
 * (and any tagged runtime sibling dependency at HEAD, in dependency order) to npmjs.com by trusted publishing. A
 * package npmjs has no version of yet is skipped ("awaiting-first-publish", design#92) so `verdaccio` publishes it
 * from the workspace meanwhile. `authToken` is for tests against a fake registry only: CI passes none, and npm uses
 * the job's OIDC token. */
export async function releaseToNpm({
  rootDir = process.cwd(),
  tag = process.env.RELEASE_TAG || process.env.GITHUB_REF_NAME || "",
  registry = NPM_REGISTRY,
  authToken,
  provenance = true,
  minNpmVersion = MIN_NPM_VERSION,
  verifyAttempts = 10,
  verifyDelayMs = 6000,
  log = (msg) => console.log(msg),
} = {}) {
  const npmRegistry = normalizeRegistryUrl(registry);
  if (minNpmVersion) {
    const { stdout } = await execFile("npm", ["--version"]);
    const have = stdout.trim();
    if (compareVersions(have, minNpmVersion) < 0) {
      throw new Error(`npm ${have} can't publish by trusted publishing; it needs npm >= ${minNpmVersion}`);
    }
  }

  const packages = discoverPackages(rootDir);
  if (packages.length === 0) throw new Error(`No packages found under ${join(rootDir, "packages")}`);
  const targets = await taggedPackagesAtHead({ rootDir, tag, packages });

  const summary = [];
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-release-"));
  try {
    for (const { dir, pkg, name, version, tag: targetTag, isPrivate } of targets) {
      if (isPrivate) throw new Error(`${name} has "private": true in packages/${pkg}/package.json; remove it to publish`);
      const onNpm = await isRegistryPublished({ registry: npmRegistry, name, version });
      if (onNpm) {
        log(`${name}@${version}: already on ${npmRegistry}`);
        summary.push({ name, version, tag: targetTag, npm: "skipped" });
        continue;
      }
      if (!(await isRegistryPackage({ registry: npmRegistry, name }))) {
        log(
          `${name}@${version}: skipped, ${name} isn't on ${npmRegistry} yet: its first publish and trusted publisher ` +
            `are the owner's (design#92); the verdaccio job publishes it to Verdaccio meanwhile`,
        );
        summary.push({ name, version, tag: targetTag, npm: "awaiting-first-publish" });
        continue;
      }
      const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, pkg) });
      const extraArgs = ["--access", "public", ...(provenance ? ["--provenance"] : [])];
      const outcome = await publishTarball({ tarballPath: tarball, packageName: name, registry: npmRegistry, token: authToken, tmpDir, extraArgs });
      if (!(await waitForPublished({ registry: npmRegistry, name, version, attempts: verifyAttempts, delayMs: verifyDelayMs }))) {
        throw new Error(`Post-publish verification failed: ${name}@${version} not visible at ${npmRegistry}`);
      }
      const npmStatus = outcome === "exists" ? "skipped" : "published";
      log(`${npmStatus === "published" ? "published" : "already on npm:"} ${name}@${version} (${npmRegistry})`);
      summary.push({ name, version, tag: targetTag, npm: npmStatus });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

/** The `verdaccio` job (release.yml, after `npm` on a release-please tag push): mirrors the tagged release (and any
 * tagged runtime sibling dependency at HEAD, in dependency order) to Verdaccio under `latest`. When the package is on
 * npmjs, fetches the exact tarball npm serves (identical integrity hash); while a package awaits its first npm publish
 * (design#92), packs it from the workspace instead ("published-from-workspace"). */
export async function publishToVerdaccio({
  rootDir = process.cwd(),
  tag = process.env.RELEASE_TAG || process.env.GITHUB_REF_NAME || "",
  registry = process.env.VERDACCIO_REGISTRY || DEFAULT_REGISTRY,
  publishToken = process.env.VERDACCIO_PUBLISH_TOKEN || "",
  npmRegistry = NPM_REGISTRY,
  caCertPath = process.env.NODE_EXTRA_CA_CERTS || "",
  log = (msg) => console.log(msg),
} = {}) {
  const verdaccio = normalizeRegistryUrl(registry);
  if (!publishToken) throw new Error(`VERDACCIO_PUBLISH_TOKEN is required to publish packages to ${verdaccio}`);

  const packages = discoverPackages(rootDir);
  if (packages.length === 0) throw new Error(`No packages found under ${join(rootDir, "packages")}`);
  const targets = await taggedPackagesAtHead({ rootDir, tag, packages });

  const summary = [];
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-verdaccio-"));
  const publish = (tarballPath, name, distTag) =>
    publishTarball({ tarballPath, packageName: name, registry: verdaccio, token: publishToken, tmpDir, caCertPath, tag: distTag });
  try {
    for (const { dir, pkg, name, version, tag: targetTag, isPrivate } of targets) {
      if (isPrivate) throw new Error(`${name} has "private": true in packages/${pkg}/package.json; remove it to publish`);
      let mirror = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version }))) {
        if (await isRegistryPublished({ registry: npmRegistry, name, version })) {
          const tarball = await fetchTarball({ name, version, registry: npmRegistry, destDir: join(tmpDir, `${pkg}-release`), tmpDir });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published" : "skipped";
          log(`${name}@${version}: ${mirror === "published" ? "mirrored from npm to" : "already on"} ${verdaccio}`);
        } else if (!(await isRegistryPackage({ registry: npmRegistry, name }))) {
          const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-release`) });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published-from-workspace" : "skipped";
          log(`${name}@${version}: ${mirror === "skipped" ? "already on" : "not on npm yet (design#92), published from the workspace to"} ${verdaccio}`);
        } else {
          throw new Error(`${name}@${version} isn't on ${normalizeRegistryUrl(npmRegistry)}: the npm release job publishes it first`);
        }
      } else {
        log(`${name}@${version}: already on ${verdaccio}`);
      }
      summary.push({ name, version, tag: targetTag, mirror });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

/** The `canary` step (ci.yml's `verdaccio` job on master pushes): publishes a canary of every package whose directory
 * has a newer commit than its last canary on Verdaccio, under the `canary` dist-tag. */
export async function publishCanaries({
  rootDir = process.cwd(),
  registry = process.env.VERDACCIO_REGISTRY || DEFAULT_REGISTRY,
  publishToken = process.env.VERDACCIO_PUBLISH_TOKEN || "",
  caCertPath = process.env.NODE_EXTRA_CA_CERTS || "",
  log = (msg) => console.log(msg),
} = {}) {
  const verdaccio = normalizeRegistryUrl(registry);
  if (!publishToken) throw new Error(`VERDACCIO_PUBLISH_TOKEN is required to publish packages to ${verdaccio}`);

  const packages = discoverPackages(rootDir);
  if (packages.length === 0) throw new Error(`No packages found under ${join(rootDir, "packages")}`);

  const summary = [];
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-canary-"));
  const publish = (tarballPath, name) =>
    publishTarball({ tarballPath, packageName: name, registry: verdaccio, token: publishToken, tmpDir, caCertPath, tag: CANARY_TAG });
  try {
    for (const { dir, pkg, name, version, isPrivate } of dependencyOrder(packages)) {
      if (isPrivate) throw new Error(`${name} has "private": true in packages/${pkg}/package.json; remove it to publish`);
      const canary = canaryVersion(version, await lastCommit({ rootDir, path: dir }));
      let canaryStatus = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version: canary }))) {
        const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-canary`), version: canary });
        canaryStatus = (await publish(tarball, name)) === "published" ? "published" : "skipped";
        log(`${name}@${canary}: ${canaryStatus === "published" ? "published to" : "already on"} ${verdaccio} (${CANARY_TAG})`);
      } else {
        log(`${name}@${canary}: already on ${verdaccio}`);
      }
      summary.push({ name, version, canary, canaryStatus });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const steps = { check: checkVersions, npm: releaseToNpm, verdaccio: publishToVerdaccio, canary: publishCanaries };
  const step = steps[process.argv[2]];
  if (!step) {
    console.error("usage: node scripts/release.mjs check|npm|verdaccio|canary");
    process.exit(2);
  }
  step().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
