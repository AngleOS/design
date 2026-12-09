#!/usr/bin/env node
// Releases every package in packages/*/ (D-006, D-20261209-npmjs-releases). Two steps, each its own ci.yml job:
//
//   node scripts/release.mjs npm        A new `version` goes to npmjs.com by trusted publishing: npm takes the job's
//                                       OIDC token in place of a stored one and attaches provenance. That needs npm
//                                       >= 11.5.1 on a GitHub-hosted runner. Then the GitHub Release <pkg>-v<version>,
//                                       a tag and a note with no tarball.
//   node scripts/release.mjs verdaccio  On ca-server, through npm.ca-server (tailnet, publisher token): mirrors that
//                                       release, the very tarball npmjs serves, so a project whose .npmrc points the
//                                       scope at https://packages.anglehq.net/ keeps getting releases with the same
//                                       integrity hash; and publishes a canary of each package under the `canary`
//                                       dist-tag (see canaryVersion).
//
// Until a package's first version is on npmjs (the owner's one-time step, design#92: npm trusts a workflow only for a
// package that exists), the `npm` step skips that package, and `verdaccio` publishes the workspace build of the
// release to Verdaccio as before D-20261209-npmjs-releases, so releases keep reaching packages.anglehq.net. Once the
// package is on npmjs, both steps take the npm path above on their own.
//
// Every target is checked before it's written, so a rerun or a partial failure publishes only what's missing. The
// GitHub Release comes after the npm publish, so a failed pack or publish never leaves a note pointing at a version
// that isn't there.
import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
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
export async function packPackage({ rootDir, name, dir, destDir, version, env }) {
  mkdirSync(destDir, { recursive: true });
  const pkgJsonPath = join(dir, "package.json");
  const original = readFileSync(pkgJsonPath, "utf8");
  if (version) writeFileSync(pkgJsonPath, `${JSON.stringify({ ...JSON.parse(original), version }, null, 2)}\n`);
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

export async function createGithubRelease({ githubApiUrl, repository, sha, token, pkg, name, version }) {
  const tag = `${pkg}-v${version}`;
  const base = githubApiUrl.replace(/\/+$/, "");
  const payload = {
    tag_name: tag,
    target_commitish: sha,
    name: `${name} ${version}`,
    body: `Package \`${name}\` ${version}, on npm: https://www.npmjs.com/package/${name}/v/${version}. Install it with \`npm install ${name}@${version}\`.`,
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

/** The `npm` job: each package's version that npmjs lacks is published there, then released on GitHub. A package npmjs
 * has no version of yet is skipped (npm: "awaiting-first-publish"), with no GitHub Release: its first publish is the
 * owner's (design#92). `authToken` is for tests against a fake registry only: CI passes none, and npm uses the job's
 * OIDC token. */
export async function releaseToNpm({
  rootDir = process.cwd(),
  githubApiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  repository = process.env.GITHUB_REPOSITORY || "",
  sha = process.env.GITHUB_SHA || "",
  ghToken = process.env.GH_TOKEN || "",
  registry = NPM_REGISTRY,
  authToken,
  provenance = true,
  minNpmVersion = MIN_NPM_VERSION,
  verifyAttempts = 10,
  verifyDelayMs = 6000,
  log = (msg) => console.log(msg),
} = {}) {
  const npmRegistry = normalizeRegistryUrl(registry);
  if (!ghToken) throw new Error("GH_TOKEN is required");
  if (!repository) throw new Error("GITHUB_REPOSITORY is required");
  if (!sha) throw new Error("GITHUB_SHA is required");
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
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-release-"));
  try {
    for (const { dir, pkg, name, version, isPrivate } of packages) {
      const tag = `${pkg}-v${version}`;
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
        if (isPrivate) throw new Error(`${name}@${version} has "private": true in packages/${pkg}/package.json; remove it to publish`);
        const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, pkg) });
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
        await createGithubRelease({ githubApiUrl, repository, sha, token: ghToken, pkg, name, version });
        githubStatus = "released";
        log(`released ${tag} on GitHub`);
      }
      summary.push({ name, version, tag, github: githubStatus, npm: npmStatus });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  return summary;
}

/** The `verdaccio` job: mirrors each package's npm release to Verdaccio, then publishes its canary there. A package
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
    for (const { dir, pkg, name, version, isPrivate } of packages) {
      if (isPrivate) throw new Error(`${name}@${version} has "private": true in packages/${pkg}/package.json; remove it to publish`);

      // The release, as npmjs serves it: one tarball and one integrity hash whichever registry a project reads.
      let mirror = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version }))) {
        if (await isRegistryPublished({ registry: npmRegistry, name, version })) {
          const tarball = await fetchTarball({ name, version, registry: npmRegistry, destDir: join(tmpDir, `${pkg}-release`), tmpDir });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published" : "skipped";
          log(`${name}@${version}: ${mirror === "published" ? "mirrored from npm to" : "already on"} ${verdaccio}`);
        } else if (!(await isRegistryPackage({ registry: npmRegistry, name }))) {
          // Before the package's first npm publish (design#92): the release is the workspace build, as before npm.
          const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-release`) });
          mirror = (await publish(tarball, name, "latest")) === "published" ? "published-from-workspace" : "skipped";
          log(`${name}@${version}: ${mirror === "skipped" ? "already on" : `not on npm yet (design#92), published from the workspace to`} ${verdaccio}`);
        } else {
          throw new Error(`${name}@${version} isn't on ${normalizeRegistryUrl(npmRegistry)}: the npm release job publishes it first`);
        }
      }

      const canary = canaryVersion(version, await lastCommit({ rootDir, path: dir }));
      let canaryStatus = "skipped";
      if (!(await isRegistryPublished({ registry: verdaccio, name, version: canary }))) {
        const tarball = await packPackage({ rootDir, name, dir, destDir: join(tmpDir, `${pkg}-canary`), version: canary });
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
  const steps = { npm: releaseToNpm, verdaccio: publishToVerdaccio };
  const step = steps[process.argv[2]];
  if (!step) {
    console.error("usage: node scripts/release.mjs npm|verdaccio");
    process.exit(2);
  }
  step().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
