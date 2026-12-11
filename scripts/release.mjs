#!/usr/bin/env node
// Releases every package in packages/*/ (D-006, D-20261209-npmjs-releases). A check on pull requests, then two
// steps on master, each its own ci.yml job. Versions are numbered at merge, not in the PR (design#153): a PR that
// changes a package adds a change file of its own, `.changes/<branch>.md` (see parseChangeFile), and never edits
// `version`, so parallel PRs never touch the same line.
//
//   node scripts/release.mjs check      On a pull request's merged result, in the `repo` job: fails when the change
//                                       edits a package's source with no change file for it, when it edits a
//                                       package's `version` by hand, or when a change file it adds doesn't parse.
//   node scripts/release.mjs npm        Numbers each package's release (see planRelease): one bump above its last
//                                       <pkg>-v<version> tag by the largest level among the change files added since,
//                                       and tags it on GitHub at this commit. That version goes to npmjs.com by
//                                       trusted publishing (npm takes the job's OIDC token in place of a stored one and
//                                       attaches provenance; that needs npm >= 11.5.1 on a GitHub-hosted runner), then
//                                       the GitHub Release <pkg>-v<version>, a note with the change files' summaries.
//   node scripts/release.mjs verdaccio  On ca-server, through npm.ca-server (tailnet, publisher token): mirrors that
//                                       release, the very tarball npmjs serves, so a project whose .npmrc points the
//                                       scope at https://packages.anglehq.net/ keeps getting releases with the same
//                                       integrity hash; and publishes a canary of each package under the `canary`
//                                       dist-tag (see canaryVersion).
//
// The tag is the release's record, and nothing is pushed to master: `version` in a package.json stays at the last
// number set by hand before design#153, and each tarball is packed at its tag's version. A change file stays in
// .changes/ after its release (a PR may delete it); a release counts only the change files added since the last tag.
//
// Until a package's first version is on npmjs (the owner's one-time step, design#92: npm trusts a workflow only for a
// package that exists), the `npm` step tags its release but doesn't publish it, and `verdaccio` publishes the
// workspace build of the release to Verdaccio as before D-20261209-npmjs-releases, so releases keep reaching
// packages.anglehq.net. Once the package is on npmjs, both steps take the npm path above on their own.
//
// Every target is checked before it's written, so a rerun or a partial failure publishes only what's missing: a rerun
// finds its own tag on this commit and finishes that release. The GitHub Release comes after the npm publish, so a
// failed pack or publish never leaves a note pointing at a version that isn't there. The npm step fails, rather than
// skips, a package whose source changed since its last tag with no change file: a change that would ship in no release.
import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Releases: where anyone installs from with no .npmrc.
export const NPM_REGISTRY = "https://registry.npmjs.org/";
// Mirrored releases and canaries are published to Verdaccio here, on the tailnet with the publisher token...
export const DEFAULT_REGISTRY = "https://npm.ca-server/";
// ...and anyone reads them here, a public read-only route to the same Verdaccio (AngleOS/infra#522).
export const PUBLIC_REGISTRY = "https://packages.anglehq.net/";
// The first npm with trusted publishing (https://docs.npmjs.com/trusted-publishers/).
export const MIN_NPM_VERSION = "11.5.1";
export const CANARY_TAG = "canary";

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

const PLAIN_VERSION = /^\d+\.\d+\.\d+$/;

async function git(rootDir, ...args) {
  const { stdout } = await execFile("git", args, { cwd: rootDir, maxBuffer: 10 * 1024 * 1024 });
  return stdout;
}

async function isAncestor(rootDir, ancestor, commit) {
  try {
    await git(rootDir, "merge-base", "--is-ancestor", ancestor, commit);
    return true;
  } catch (err) {
    if (err.code === 1) return false;
    throw err;
  }
}

// Paths in a package that reach neither its tarball nor its build: tests, stories and their config (packages/ui's
// tsconfig.build.json leaves them out of dist/). Any other change in packages/<pkg>/ changes what the package ships,
// so it needs a change file and a new release.
const NOT_SHIPPED = /(^|\/)(tests|\.storybook)\/|(^|\/)(test-setup|vitest\.config)\.[^/]+$|\.(test|stories)\.[^/]+$/;

// package.json ships, but two kinds of edit change nothing a consumer installs: devDependencies, and a new range for
// a dependency the package already has (a consumer of the released version resolves within its old range anyway).
// The weekly Dependabot npm PR makes only those, and it can't write a change file. Adding or removing a dependency, or
// changing any other field, is a source change.
function shippedManifest(text) {
  const { devDependencies, dependencies, peerDependencies, optionalDependencies, ...rest } = JSON.parse(text);
  const names = (deps) => Object.keys(deps ?? {}).sort();
  return JSON.stringify({ ...rest, dependencies: names(dependencies), peerDependencies: names(peerDependencies), optionalDependencies: names(optionalDependencies) });
}

async function manifestChanged(rootDir, path, from, to) {
  try {
    const [a, b] = await Promise.all([git(rootDir, "show", `${from}:${path}`), git(rootDir, "show", `${to}:${path}`)]);
    return shippedManifest(a) !== shippedManifest(b);
  } catch {
    return true; // added, removed or unparseable
  }
}

/** The paths under packages/<pkg>/ whose change ships, between two commits: tests, stories and dependency-only
 * package.json edits aside. Needs the commits' trees, and package.json's blobs when it changed (ci.yml checks out
 * with fetch-depth: 0, filter: blob:none; git fetches a missing blob on demand). */
export async function sourceChanges({ rootDir, pkg, from, to = "HEAD" }) {
  const prefix = `packages/${pkg}/`;
  const out = await git(rootDir, "diff", "--no-renames", "--name-only", from, to, "--", prefix);
  const changed = [];
  for (const path of out.split("\n")) {
    if (!path || NOT_SHIPPED.test(path.slice(prefix.length))) continue;
    if (path === `${prefix}package.json` && !(await manifestChanged(rootDir, path, from, to))) continue;
    changed.push(path);
  }
  return changed;
}

/** Every released version of a package, each with where it was found: its `<pkg>-v<version>` tags (brand's legacy
 * `v<version>` too) in the checkout, and the plain versions each of `registries` lists (canaries aside). A package a
 * registry doesn't know has none there. */
export async function releasedVersions({ rootDir, pkg, name, registries }) {
  const released = new Map();
  const tagPrefixes = [`${pkg}-v`, ...(pkg === "brand" ? ["v"] : [])];
  for (const prefix of tagPrefixes) {
    for (const tag of (await git(rootDir, "tag", "--list", `${prefix}*`)).split("\n")) {
      const version = tag.slice(prefix.length);
      if (tag.startsWith(prefix) && PLAIN_VERSION.test(version) && !released.has(version)) released.set(version, `tag ${tag}`);
    }
  }
  for (const registry of registries) {
    const base = normalizeRegistryUrl(registry);
    const res = await fetch(`${base}${encodePackageName(name)}`, { headers: { Accept: "application/vnd.npm.install-v1+json" } });
    if (res.status === 200) {
      for (const version of Object.keys((await res.json()).versions ?? {})) {
        if (PLAIN_VERSION.test(version) && !released.has(version)) released.set(version, `on ${base}`);
      }
    } else if (res.status !== 404) {
      const text = await res.text().catch(() => "");
      throw new Error(`Registry lookup failed for ${name} at ${base}: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
    }
  }
  return released;
}

/** The free versions one patch, minor and major step above the highest of `taken`. */
export function nextFreeVersions(taken) {
  const top = [...taken].filter((v) => PLAIN_VERSION.test(v)).sort(compareVersions).at(-1) ?? "0.0.0";
  const [major, minor, patch] = top.split(".").map(Number);
  return { patch: `${major}.${minor}.${patch + 1}`, minor: `${major}.${minor + 1}.0`, major: `${major + 1}.0.0` };
}

function listPaths(paths) {
  return paths.length > 3 ? `${paths.slice(0, 3).join(", ")} and ${paths.length - 3} more` : paths.join(", ");
}

// Change files (design#153). Each PR that changes a package adds its own, so no two PRs edit the same file.
export const CHANGES_DIR = ".changes";
export const LEVELS = ["patch", "minor", "major"];

const maxLevel = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

/** A change file: one `<package>: patch|minor|major` line for each package it releases (the folder name, `ui`, or the
 * package name, `@angleos/ui`), a blank line, then the summary the release note lists:
 *
 *     ui: minor
 *
 *     Input presets for autofill.
 *
 * Returns { file, bumps: Map<pkg, level>, summary }, or throws with what to fix. */
export function parseChangeFile(text, { file, packages }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const bumps = new Map();
  let i = 0;
  for (; i < lines.length && lines[i].trim() !== ""; i++) {
    const m = /^\s*([^\s:]+)\s*:\s*(\S+)\s*$/.exec(lines[i]);
    const pkg = m && packages.find((p) => p.pkg === m[1] || p.name === m[1]);
    if (!m || !pkg || !LEVELS.includes(m[2])) {
      throw new Error(
        `${file}: line ${i + 1} is "${lines[i]}"; each line before the blank line is "<package>: patch|minor|major", ` +
          `with a package of ${packages.map((p) => p.pkg).join(", ")}.`,
      );
    }
    bumps.set(pkg.pkg, maxLevel(bumps.get(pkg.pkg) ?? "patch", m[2]));
  }
  const summary = lines.slice(i).join("\n").trim();
  if (bumps.size === 0) throw new Error(`${file}: the first line is "<package>: patch|minor|major", as in "ui: minor".`);
  if (!summary) throw new Error(`${file}: no summary; after the "<package>: <level>" lines, a blank line and one line on what changed.`);
  return { file, bumps, summary };
}

const isChangeFile = (path) => path.startsWith(`${CHANGES_DIR}/`) && path.endsWith(".md") && !/(^|\/)README\.md$/i.test(path);

/** The change files `to` has that `from` didn't (every one in `to` when `from` is null), parsed. `filter` is git
 * diff's --diff-filter: "A" for added; the PR check also reads "AM" to validate the ones a PR edits. */
export async function changeFiles({ rootDir, from, to = "HEAD", packages, filter = "A" }) {
  const out = from
    ? await git(rootDir, "diff", "--no-renames", "--name-only", `--diff-filter=${filter}`, from, to, "--", `${CHANGES_DIR}/`)
    : await git(rootDir, "ls-tree", "-r", "--name-only", to, "--", `${CHANGES_DIR}/`);
  const files = out.split("\n").filter(isChangeFile).sort();
  return Promise.all(files.map(async (file) => parseChangeFile(await git(rootDir, "show", `${to}:${file}`), { file, packages })));
}

/** A package's release tags, lowest version first: `<pkg>-v<version>`, and brand's legacy `v<version>`, each with the
 * commit it points at. */
export async function releaseTags({ rootDir, pkg }) {
  const prefixes = [`${pkg}-v`, ...(pkg === "brand" ? ["v"] : [])];
  const out = await git(rootDir, "for-each-ref", "--format=%(refname:strip=2)%09%(objectname)%09%(*objectname)", ...prefixes.map((p) => `refs/tags/${p}*`));
  const byVersion = new Map();
  for (const line of out.split("\n").filter(Boolean)) {
    const [tag, object, peeled] = line.split("\t");
    const prefix = prefixes.find((p) => tag.startsWith(p));
    const version = tag.slice(prefix.length);
    // <pkg>-v<version> wins over brand's legacy v<version> for the same version.
    if (PLAIN_VERSION.test(version) && (!byVersion.has(version) || prefix !== "v")) byVersion.set(version, { version, tag, commit: peeled || object });
  }
  return [...byVersion.values()].sort((a, b) => compareVersions(a.version, b.version));
}

/** The last commit that changed `version` in packages/<pkg>/package.json: where a version set by hand, before
 * design#153, was released from. */
async function versionCommit(rootDir, pkg) {
  const sha = (await git(rootDir, "log", "-1", "--format=%H", "-G", '"version"', "--", `packages/${pkg}/package.json`)).trim();
  if (!sha) throw new Error(`No commit sets version in packages/${pkg}/package.json: is the checkout shallow?`);
  return sha;
}

/** What the release of `pkg` at HEAD is. `from` is the last release: its highest tag, or, while `version` in
 * package.json is above every tag (a number set by hand before design#153, which may have no tag), that version and
 * the commit that set it. The change files for `pkg` added since `from` make one release, a bump above every version
 * released anywhere (tags and `registries`) by their largest level; with none, the release is `from` itself.
 * Returns { version, tag, from: { version, tag, commit }, changes, level }; `tag !== from.tag` means it isn't tagged
 * yet, and `behind` is set (to the newest tag) when HEAD is older than the newest release, which has its changes. */
export async function planRelease({ rootDir, pkg, name, version: manifestVersion, packages, registries }) {
  const top = (await releaseTags({ rootDir, pkg })).at(-1);
  // A rerun of an older master run, after a newer one released: that release already has this commit's changes.
  if (top && !(await isAncestor(rootDir, top.commit, "HEAD"))) {
    if (!(await isAncestor(rootDir, "HEAD", top.commit))) {
      throw new Error(`${top.tag} is at ${top.commit.slice(0, 7)}, which isn't in HEAD's history or after it: release from master`);
    }
    return { version: top.version, tag: top.tag, from: top, changes: [], level: null, behind: top };
  }
  const from =
    top && compareVersions(top.version, manifestVersion) >= 0
      ? top
      : { version: manifestVersion, tag: null, commit: await versionCommit(rootDir, pkg) };
  const changes = (await changeFiles({ rootDir, from: from.commit, packages })).filter((c) => c.bumps.has(pkg));
  if (changes.length === 0) return { version: from.version, tag: from.tag ?? `${pkg}-v${from.version}`, from, changes, level: null };
  const level = changes.map((c) => c.bumps.get(pkg)).reduce(maxLevel);
  const released = await releasedVersions({ rootDir, pkg, name, registries });
  const version = nextFreeVersions([...released.keys(), from.version])[level];
  return { version, tag: `${pkg}-v${version}`, from, changes, level };
}

/** The summaries of the change files a release `tag` of `pkg` carries: those added since the tag below it. */
export async function releaseNotes({ rootDir, pkg, packages, tag }) {
  const tags = await releaseTags({ rootDir, pkg });
  const i = tags.findIndex((t) => t.tag === tag);
  if (i < 0) return [];
  const changes = await changeFiles({ rootDir, from: tags[i - 1]?.commit ?? null, to: tags[i].commit, packages });
  return changes.filter((c) => c.bumps.has(pkg)).map((c) => c.summary);
}

const branchSlug = (branch) => branch.replace(/^refs\/heads\//, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "<your-branch>";

/** The change file to add, as the check's message shows it. */
function changeFileHint(pkg, branch) {
  return (
    `add ${CHANGES_DIR}/${branchSlug(branch)}.md:\n\n    ${pkg}: minor\n\n    What changed, in one line, for the release note.\n\n` +
    `Take patch for a fix, minor for a feature, major for a breaking change (a removed or renamed export). The release ` +
    `job numbers the version at merge (design#153).`
  );
}

/** The `check` step, on a pull request's merged result (design#99, design#153): a package whose source the change
 * edits needs a change file for it that the PR adds, or the change ships in no release; `version` is never edited by
 * hand, since the release job numbers it at merge; and every change file the PR adds or edits must parse. */
export async function checkChanges({
  rootDir = process.cwd(),
  base = `origin/${process.env.GITHUB_BASE_REF || "master"}`,
  branch = process.env.GITHUB_HEAD_REF || "",
  log = (msg) => console.log(msg),
} = {}) {
  const mergeBase = (await git(rootDir, "merge-base", base, "HEAD")).trim();
  const packages = discoverPackages(rootDir);
  const problems = [];
  const added = [];
  const touched = (await git(rootDir, "diff", "--no-renames", "--name-status", "--diff-filter=AM", mergeBase, "HEAD", "--", `${CHANGES_DIR}/`))
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, file]) => file && isChangeFile(file));
  for (const [status, file] of touched) {
    try {
      const change = parseChangeFile(await git(rootDir, "show", `HEAD:${file}`), { file, packages });
      if (status === "A") added.push(change);
    } catch (err) {
      problems.push(err.message);
    }
  }
  for (const { pkg, name, version } of packages) {
    let baseVersion;
    try {
      baseVersion = JSON.parse(await git(rootDir, "show", `${mergeBase}:packages/${pkg}/package.json`)).version;
    } catch {
      baseVersion = undefined; // a new package
    }
    if (baseVersion !== undefined && baseVersion !== version) {
      problems.push(
        `packages/${pkg}/package.json: version is ${version} here and ${baseVersion} on ${base}. Don't edit version: the ` +
          `release job numbers each release at merge from the change files (design#153). Put it back to ${baseVersion}.`,
      );
    }
    const changed = await sourceChanges({ rootDir, pkg, from: mergeBase });
    const covering = added.filter((c) => c.bumps.has(pkg));
    if (changed.length && covering.length === 0) {
      problems.push(
        `This change edits packages/${pkg} (${listPaths(changed)}) but adds no change file for ${pkg}, so it would ship ` +
          `in no release: ${changeFileHint(pkg, branch)}`,
      );
    } else if (covering.length) {
      log(`${name}: ${covering.map((c) => `${c.file} (${c.bumps.get(pkg)})`).join(", ")}`);
    } else {
      log(`${name}: no source change`);
    }
  }
  if (problems.length) throw new Error(problems.join("\n\n"));
}

async function githubFetch(url, { token, method = "GET", headers = {}, body } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      ...headers,
    },
    body,
  });
  return res;
}

export async function isGithubTagReleased({ githubApiUrl, repository, token, tag }) {
  const url = `${githubApiUrl.replace(/\/+$/, "")}/repos/${repository}/releases/tags/${encodeURIComponent(tag)}`;
  const res = await githubFetch(url, { token });
  if (res.status === 200) return true;
  if (res.status === 404) return false;
  const text = await res.text().catch(() => "");
  throw new Error(`GitHub release lookup failed for ${tag}: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
}

export async function isGithubReleased({ githubApiUrl, repository, token, pkg, version }) {
  const tag = `${pkg}-v${version}`;
  if (await isGithubTagReleased({ githubApiUrl, repository, token, tag })) return true;
  // Brand releases before the workspace split were tagged v<version>.
  if (pkg === "brand" && (await isGithubTagReleased({ githubApiUrl, repository, token, tag: `v${version}` }))) {
    return true;
  }
  return false;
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

/** Packs the workspace package `name`; with `version`, packs it as that version (package.json is put back after). */
// The fields where a package names a workspace sibling it needs at runtime. devDependencies stay as they are.
const SIBLING_FIELDS = ["dependencies", "optionalDependencies", "peerDependencies"];

/** The manifest a package is packed with: `version`, and each workspace sibling it depends on at `^` its release
 * (`siblings`, name to version). `version` in package.json stays at the last number set by hand (design#153), so a
 * range there names the sibling's workspace copy, which an older release may lack. */
export function releaseManifest(manifest, { version, siblings = new Map() } = {}) {
  const out = { ...manifest, ...(version ? { version } : {}) };
  for (const field of SIBLING_FIELDS) {
    if (!manifest[field]) continue;
    out[field] = Object.fromEntries(
      Object.entries(manifest[field]).map(([dep, range]) => [dep, siblings.has(dep) && dep !== manifest.name ? `^${siblings.get(dep)}` : range]),
    );
  }
  return out;
}

/** The packages with each one after the siblings it depends on at runtime, so a release never reaches a registry
 * before a release it needs. */
export function dependencyOrder(packages) {
  const byName = new Map(packages.map((p) => [p.name, p]));
  const needs = (p) => {
    const manifest = JSON.parse(readFileSync(join(p.dir, "package.json"), "utf8"));
    return SIBLING_FIELDS.flatMap((f) => Object.keys(manifest[f] ?? {})).filter((d) => byName.has(d) && d !== p.name);
  };
  const order = [];
  const visit = (p, path) => {
    if (order.includes(p)) return;
    if (path.includes(p.name)) throw new Error(`${[...path, p.name].join(" -> ")}: packages can't depend on each other in a cycle`);
    for (const dep of needs(p)) visit(byName.get(dep), [...path, p.name]);
    order.push(p);
  };
  for (const p of packages) visit(p, []);
  return order;
}

export async function packPackage({ rootDir, name, dir, destDir, version, siblings, env }) {
  mkdirSync(destDir, { recursive: true });
  const pkgJsonPath = join(dir, "package.json");
  const original = readFileSync(pkgJsonPath, "utf8");
  const rewrite = Boolean(version || siblings?.size);
  if (rewrite) writeFileSync(pkgJsonPath, `${JSON.stringify(releaseManifest(JSON.parse(original), { version, siblings }), null, 2)}\n`);
  try {
    await execFile("npm", ["pack", "-w", name, "--pack-destination", destDir], {
      cwd: rootDir,
      env,
      maxBuffer: 10 * 1024 * 1024,
    });
  } finally {
    if (rewrite) writeFileSync(pkgJsonPath, original);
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

export async function createGithubRelease({ githubApiUrl, repository, sha, token, pkg, name, version, tag = `${pkg}-v${version}`, notes = [] }) {
  const base = githubApiUrl.replace(/\/+$/, "");
  const intro = `Package \`${name}\` ${version}, on npm: https://www.npmjs.com/package/${name}/v/${version}. Install it with \`npm install ${name}@${version}\`.`;
  const payload = {
    tag_name: tag,
    target_commitish: sha,
    name: `${name} ${version}`,
    body: [intro, ...(notes.length ? ["", ...notes.map((n) => `- ${n.replace(/\n+/g, " ")}`)] : [])].join("\n"),
  };
  const createRes = await githubFetch(`${base}/repos/${repository}/releases`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!createRes.ok) {
    const text = await createRes.text().catch(() => "");
    throw new Error(`Failed to create GitHub release ${tag}: HTTP ${createRes.status}${text ? ` — ${text}` : ""}`);
  }
  return createRes.json();
}

/** createTag's refusal when master has moved past `sha`: see createTag. */
export class SupersededError extends Error {
  constructor({ tag, sha, tip }) {
    super(
      `${tag}: GitHub refused the tag at ${sha.slice(0, 7)} (HTTP 403): master has moved on to ${tip.slice(0, 7)}, and ` +
        `GitHub takes a tag on a commit whose workflow files differ from master's as a workflow change, which needs ` +
        `the \`workflows\` permission a GITHUB_TOKEN can't have. ${tip.slice(0, 7)}'s own run releases it; nothing is ` +
        `tagged or published here.`,
    );
    this.tip = tip;
  }
}

/** The commit the default branch is at. */
async function defaultBranchTip({ githubApiUrl, repository, token }) {
  const base = `${githubApiUrl.replace(/\/+$/, "")}/repos/${repository}`;
  const repo = await githubFetch(base, { token });
  if (!repo.ok) throw new Error(`GitHub repository lookup failed for ${repository}: HTTP ${repo.status}`);
  const branch = (await repo.json()).default_branch;
  const ref = await githubFetch(`${base}/git/ref/heads/${encodeURIComponent(branch)}`, { token });
  if (!ref.ok) throw new Error(`GitHub branch lookup failed for ${repository}@${branch}: HTTP ${ref.status}`);
  return (await ref.json()).object?.sha;
}

/** Tags `sha` as `tag` on GitHub (a lightweight tag: the git refs API, which `contents: write` allows; no push to
 * master), then in the checkout, so the rest of the job sees it. A tag already on `sha` is fine (a rerun); on another
 * commit it's an error. A 403 once master has moved past `sha` is a SupersededError: GitHub refuses the job's token
 * a tag on a commit whose workflow files differ from master's tip (design run 48685434824, ui 0.26.0). */
export async function createTag({ rootDir, githubApiUrl, repository, token, tag, sha }) {
  const base = `${githubApiUrl.replace(/\/+$/, "")}/repos/${repository}/git`;
  const res = await githubFetch(`${base}/refs`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ref: `refs/tags/${tag}`, sha }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 403) {
      const tip = await defaultBranchTip({ githubApiUrl, repository, token });
      if (tip && tip !== sha) throw new SupersededError({ tag, sha, tip });
    }
    if (res.status !== 422) throw new Error(`Failed to tag ${tag} on GitHub: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
    const existing = await githubFetch(`${base}/ref/tags/${encodeURIComponent(tag)}`, { token });
    const at = existing.ok ? (await existing.json()).object?.sha : undefined;
    if (at !== sha) throw new Error(`${tag} is already on GitHub at ${at ?? "an unknown commit"}, not ${sha}: ${text}`);
  }
  await git(rootDir, "update-ref", `refs/tags/${tag}`, sha);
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

/** The `npm` job: each package's release (planRelease) is tagged on GitHub at this commit, published to npmjs when
 * npmjs lacks it, then released on GitHub. A package npmjs has no version of yet is tagged but not published (npm:
 * "awaiting-first-publish"), with no GitHub Release: its first publish is the owner's (design#92). `authToken` is for
 * tests against a fake registry only: CI passes none, and npm uses the job's OIDC token. */
export async function releaseToNpm({
  rootDir = process.cwd(),
  githubApiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  repository = process.env.GITHUB_REPOSITORY || "",
  sha = process.env.GITHUB_SHA || "",
  ghToken = process.env.GH_TOKEN || "",
  registry = NPM_REGISTRY,
  // Where a version may already be taken: npm, and Verdaccio's public route, which has the releases made before a
  // package's first npm publish (design#92).
  registries = [registry, PUBLIC_REGISTRY],
  authToken,
  provenance = true,
  minNpmVersion = MIN_NPM_VERSION,
  verifyAttempts = 10,
  verifyDelayMs = 6000,
  // Where the step's outputs go: `superseded=true` when master had moved on (see createTag).
  githubOutput = process.env.GITHUB_OUTPUT || "",
  log = (msg) => console.log(msg),
} = {}) {
  const npmRegistry = normalizeRegistryUrl(registry);
  if (!ghToken) throw new Error("GH_TOKEN is required");
  if (!repository) throw new Error("GITHUB_REPOSITORY is required");
  const head = (await git(rootDir, "rev-parse", "HEAD")).trim();
  if (sha && sha !== head) throw new Error(`GITHUB_SHA is ${sha}, but the checkout is at ${head}`);
  sha = head;
  if (minNpmVersion) {
    const { stdout } = await execFile("npm", ["--version"]);
    const have = stdout.trim();
    if (compareVersions(have, minNpmVersion) < 0) {
      throw new Error(`npm ${have} can't publish by trusted publishing; it needs npm >= ${minNpmVersion}`);
    }
  }

  const packages = discoverPackages(rootDir);
  if (packages.length === 0) throw new Error(`No packages found under ${join(rootDir, "packages")}`);

  const summary = [];
  const stale = [];
  let superseded;
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-release-"));
  try {
    // Every package's release first: a dependent's tarball names each sibling's release.
    const plans = new Map();
    for (const { pkg, name, version: manifestVersion, isPrivate } of packages) {
      if (isPrivate) throw new Error(`${name} has "private": true in packages/${pkg}/package.json; remove it to publish`);
      plans.set(name, await planRelease({ rootDir, pkg, name, version: manifestVersion, packages, registries }));
    }
    const siblings = new Map([...plans].map(([name, plan]) => [name, plan.version]));
    for (const { dir, pkg, name } of dependencyOrder(packages)) {
      const plan = plans.get(name);
      const { version, tag, from } = plan;
      if (plan.behind) {
        log(`${name}: HEAD is older than ${tag} (${from.commit.slice(0, 7)}), which released its changes; nothing to do`);
        summary.push({ name, version, tag, github: "skipped", npm: "skipped" });
        continue;
      }
      // Source changed since the last tag and no change file came with it: the change is in no release. A rerun, or a
      // later commit that leaves the package's source alone, finds the tagged source and goes on.
      const changed = plan.changes.length === 0 && from.tag ? await sourceChanges({ rootDir, pkg, from: from.commit }) : [];
      if (changed.length) {
        stale.push(
          `${from.tag} was released from ${from.commit.slice(0, 7)}, but packages/${pkg} has changed since ` +
            `(${listPaths(changed)}) with no change file for ${pkg}, so those changes are in no release. Open a PR to ` +
            `${changeFileHint(pkg, "")}`,
        );
        continue;
      }
      if (superseded) {
        summary.push({ name, version, tag, github: "superseded", npm: "skipped" });
        continue;
      }
      if (tag !== from.tag) {
        try {
          await createTag({ rootDir, githubApiUrl, repository, token: ghToken, tag, sha });
        } catch (err) {
          if (!(err instanceof SupersededError)) throw err;
          // Every other tag at this commit would be refused too. `verdaccio` reads the output and skips.
          log(err.message);
          superseded = err.tip;
          if (githubOutput) appendFileSync(githubOutput, "superseded=true\n");
          summary.push({ name, version, tag, github: "superseded", npm: "skipped" });
          continue;
        }
        log(
          plan.level
            ? `tagged ${tag} at ${sha.slice(0, 7)}: ${plan.level} above ${from.version}, from ${plan.changes.map((c) => c.file).join(", ")}`
            : `tagged ${tag} at ${sha.slice(0, 7)}: the version set in packages/${pkg}/package.json before design#153`,
        );
      }
      const [ghAlreadyReleased, onNpm] = await Promise.all([
        isGithubReleased({ githubApiUrl, repository, token: ghToken, pkg, version }),
        isRegistryPublished({ registry: npmRegistry, name, version }),
      ]);

      let npmStatus = "skipped";
      if (!onNpm && !(await isRegistryPackage({ registry: npmRegistry, name }))) {
        log(`${name}@${version}: skipped, ${name} isn't on ${npmRegistry} yet: its first publish and trusted publisher are the owner's (design#92); the verdaccio job publishes it to Verdaccio meanwhile`);
        summary.push({ name, version, tag, github: "skipped", npm: "awaiting-first-publish" });
        continue;
      }
      if (!onNpm) {
        const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, pkg), version, siblings });
        const extraArgs = ["--access", "public", ...(provenance ? ["--provenance"] : [])];
        const outcome = await publishTarball({ tarballPath: tarball, packageName: name, registry: npmRegistry, token: authToken, tmpDir, extraArgs });
        if (!(await waitForPublished({ registry: npmRegistry, name, version, attempts: verifyAttempts, delayMs: verifyDelayMs }))) {
          throw new Error(`Post-publish verification failed: ${name}@${version} not visible at ${npmRegistry}`);
        }
        npmStatus = outcome === "exists" ? "skipped" : "published";
        log(`${npmStatus === "published" ? "published" : "already on npm:"} ${name}@${version} (${npmRegistry})`);
      } else {
        log(`${name}@${version}: already on ${npmRegistry}`);
      }

      // Only once the version is on npm: the release note says where to install it from.
      let githubStatus = "skipped";
      if (!ghAlreadyReleased) {
        const notes = await releaseNotes({ rootDir, pkg, packages, tag });
        await createGithubRelease({ githubApiUrl, repository, sha, token: ghToken, pkg, name, version, tag, notes });
        githubStatus = "released";
        log(`released ${tag} on GitHub`);
      }
      summary.push({ name, version, tag, github: githubStatus, npm: npmStatus });
    }
    if (stale.length) throw new Error(stale.join("\n\n"));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

/** The `verdaccio` job: mirrors each package's release (the tag the npm job made, or the last one) to Verdaccio, then publishes its canary there. A package
 * npmjs has no version of yet has its release packed from the workspace instead (mirror:
 * "published-from-workspace"). */
export async function publishToVerdaccio({
  rootDir = process.cwd(),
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

  const summary = [];
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-verdaccio-"));
  const publish = (tarballPath, name, tag) =>
    publishTarball({ tarballPath, packageName: name, registry: verdaccio, token: publishToken, tmpDir, caCertPath, tag });
  try {
    // The release the npm job tagged at this commit, or the last one before it. No registry lookups: an untagged
    // release fails here rather than being numbered twice.
    const plans = new Map();
    for (const { pkg, name, version: manifestVersion, isPrivate } of packages) {
      if (isPrivate) throw new Error(`${name} has "private": true in packages/${pkg}/package.json; remove it to publish`);
      const plan = await planRelease({ rootDir, pkg, name, version: manifestVersion, packages, registries: [] });
      if (plan.tag !== plan.from.tag) throw new Error(`${name}: ${plan.tag} isn't tagged yet; the release job numbers and tags it first`);
      plans.set(name, plan);
    }
    const siblings = new Map([...plans].map(([name, plan]) => [name, plan.version]));
    for (const { dir, pkg, name } of dependencyOrder(packages)) {
      const plan = plans.get(name);
      const { version } = plan;
      if (plan.behind) {
        log(`${name}: HEAD is older than ${plan.tag} (${plan.from.commit.slice(0, 7)}); nothing to do`);
        summary.push({ name, version, mirror: "skipped", canary: null, canaryStatus: "skipped" });
        continue;
      }

      // The release, as npmjs serves it: one tarball and one integrity hash whichever registry a project reads.
      let mirror = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version }))) {
        if (await isRegistryPublished({ registry: npmRegistry, name, version })) {
          const tarball = await fetchTarball({ name, version, registry: npmRegistry, destDir: join(tmpDir, `${pkg}-release`), tmpDir });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published" : "skipped";
          log(`${name}@${version}: ${mirror === "published" ? "mirrored from npm to" : "already on"} ${verdaccio}`);
        } else if (!(await isRegistryPackage({ registry: npmRegistry, name }))) {
          // Before the package's first npm publish (design#92): the release is the workspace build, as before npm.
          const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-release`), version, siblings });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published-from-workspace" : "skipped";
          log(`${name}@${version}: ${mirror === "skipped" ? "already on" : `not on npm yet (design#92), published from the workspace to`} ${verdaccio}`);
        } else {
          throw new Error(`${name}@${version} isn't on ${normalizeRegistryUrl(npmRegistry)}: the npm release job publishes it first`);
        }
      }

      const canary = canaryVersion(version, await lastCommit({ rootDir, path: dir }));
      let canaryStatus = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version: canary }))) {
        const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-canary`), version: canary, siblings });
        canaryStatus = (await publish(tarball, name, CANARY_TAG)) === "published" ? "published" : "skipped";
        log(`${name}@${canary}: ${canaryStatus === "published" ? "published to" : "already on"} ${verdaccio} (${CANARY_TAG})`);
      } else {
        log(`${name}@${canary}: already on ${verdaccio}`);
      }
      summary.push({ name, version, mirror, canary, canaryStatus });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const steps = { check: checkChanges, npm: releaseToNpm, verdaccio: publishToVerdaccio };
  const step = steps[process.argv[2]];
  if (!step) {
    console.error("usage: node scripts/release.mjs check|npm|verdaccio");
    process.exit(2);
  }
  step().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
