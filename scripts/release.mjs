#!/usr/bin/env node
// Release every package in packages/*/ whose version is not yet on GitHub Releases and/or the private Verdaccio
// registry (D-006, D-007). Both targets are checked independently so a partial failure or a package that already has
// a GitHub Release still publishes idempotently to Verdaccio without re-creating the GitHub Release.
import { execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_REGISTRY = "https://npm.ca-server/";
export const DEFAULT_GITHUB_API_URL = "https://api.github.com";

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
      publishRegistry: manifest.publishConfig?.registry,
    });
  }
  return pkgs;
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

export async function isRegistryPublished({ registry, name, version }) {
  const base = normalizeRegistryUrl(registry);
  const url = `${base}${encodePackageName(name)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (res.status === 404) return false;
  if (res.status !== 200) {
    const text = await res.text().catch(() => "");
    throw new Error(`Registry lookup failed for ${name} at ${base}: HTTP ${res.status}${text ? ` — ${text}` : ""}`);
  }
  const data = await res.json();
  return Boolean(data && typeof data.versions === "object" && data.versions !== null && Object.hasOwn(data.versions, version));
}

export async function packPackage({ rootDir, name, destDir }) {
  mkdirSync(destDir, { recursive: true });
  await execFile("npm", ["pack", "-w", name, "--pack-destination", destDir], {
    cwd: rootDir,
    maxBuffer: 10 * 1024 * 1024,
  });
  const tarballs = readdirSync(destDir).filter((f) => f.endsWith(".tgz")).sort();
  if (tarballs.length !== 1) {
    throw new Error(`Expected 1 tarball from npm pack -w ${name}, found ${tarballs.length}: ${tarballs.join(", ")}`);
  }
  const filename = tarballs[0];
  return { filename, path: join(destDir, filename) };
}

export async function createGithubRelease({
  githubApiUrl,
  repository,
  sha,
  token,
  pkg,
  name,
  version,
  registry,
  tarballPath,
  tarballFilename,
}) {
  const tag = `${pkg}-v${version}`;
  const base = githubApiUrl.replace(/\/+$/, "");
  const payload = {
    tag_name: tag,
    target_commitish: sha,
    name: `${name} ${version}`,
    body: `Package \`${name}\` ${version}. Published to the private Verdaccio registry (\`${normalizeRegistryUrl(registry)}\`) for internal repos; tarball attached for external/client repos.`,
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
  const created = await createRes.json();
  const uploadBase = String(created.upload_url ?? "").replace(/\{.*/, "");
  if (!uploadBase) {
    throw new Error(`GitHub release ${tag} response missing upload_url`);
  }
  const tgzBytes = readFileSync(tarballPath);
  const uploadRes = await githubFetch(`${uploadBase}?name=${encodeURIComponent(tarballFilename)}`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/gzip" },
    body: tgzBytes,
  });
  if (!uploadRes.ok) {
    const text = await uploadRes.text().catch(() => "");
    throw new Error(`Failed to upload tarball ${tarballFilename} to ${tag}: HTTP ${uploadRes.status}${text ? ` — ${text}` : ""}`);
  }
  return created;
}

export function writeNpmrc({ dir, registry, packageName }) {
  const base = normalizeRegistryUrl(registry);
  const url = new URL(base);
  const authPrefix = `//${url.host}${url.pathname}`;
  const lines = [
    `${authPrefix}:_authToken=\${VERDACCIO_PUBLISH_TOKEN}`,
    `registry=${base}`,
  ];
  if (packageName.startsWith("@") && packageName.includes("/")) {
    const scope = packageName.slice(0, packageName.indexOf("/"));
    lines.push(`${scope}:registry=${base}`);
  }
  const npmrcPath = join(dir, ".npmrc");
  writeFileSync(npmrcPath, `${lines.join("\n")}\n`, { mode: 0o600 });
  return npmrcPath;
}

export function buildPublishEnv({ baseEnv = process.env, npmrcPath, token, caCertPath }) {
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
  env.VERDACCIO_PUBLISH_TOKEN = token;
  if (caCertPath && !env.NODE_EXTRA_CA_CERTS) {
    env.NODE_EXTRA_CA_CERTS = caCertPath;
  }
  return env;
}

export async function publishToRegistry({ tarballPath, packageName, registry, token, tmpDir, caCertPath, baseEnv = process.env }) {
  const base = normalizeRegistryUrl(registry);
  const npmrcDir = mkdtempSync(join(tmpDir, "npmrc-"));
  const npmrcPath = writeNpmrc({ dir: npmrcDir, registry: base, packageName });
  const env = buildPublishEnv({ baseEnv, npmrcPath, token, caCertPath });
  try {
    await execFile("npm", ["publish", tarballPath, "--registry", base], {
      cwd: npmrcDir,
      env,
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (err) {
    const stderr = err.stderr ? String(err.stderr) : "";
    const stdout = err.stdout ? String(err.stdout) : "";
    const details = [stdout, stderr].filter(Boolean).join("\n").replaceAll(token, "[REDACTED]");
    throw new Error(`npm publish failed for ${packageName} to ${base}: ${err.message}${details ? `\n${details}` : ""}`);
  }
}

export async function releasePackages({
  rootDir = process.cwd(),
  githubApiUrl = process.env.GITHUB_API_URL || DEFAULT_GITHUB_API_URL,
  repository = process.env.GITHUB_REPOSITORY || "",
  sha = process.env.GITHUB_SHA || "",
  ghToken = process.env.GH_TOKEN || "",
  registry = process.env.VERDACCIO_REGISTRY || DEFAULT_REGISTRY,
  publishToken = process.env.VERDACCIO_PUBLISH_TOKEN || "",
  caCertPath = process.env.NODE_EXTRA_CA_CERTS || "",
  log = (msg) => console.log(msg),
} = {}) {
  const normalizedRegistry = normalizeRegistryUrl(registry);
  if (!ghToken) throw new Error("GH_TOKEN is required");
  if (!repository) throw new Error("GITHUB_REPOSITORY is required");
  if (!sha) throw new Error("GITHUB_SHA is required");
  if (!publishToken) {
    throw new Error(`VERDACCIO_PUBLISH_TOKEN is required to publish packages to ${normalizedRegistry}`);
  }

  const packages = discoverPackages(rootDir);
  if (packages.length === 0) {
    throw new Error(`No packages found under ${join(rootDir, "packages")}`);
  }

  const summary = [];
  const tmpDir = mkdtempSync(join(tmpdir(), "angleos-release-"));
  try {
    for (const item of packages) {
      const { pkg, name, version, isPrivate } = item;
      const tag = `${pkg}-v${version}`;

      const [ghAlreadyReleased, regAlreadyPublished] = await Promise.all([
        isGithubReleased({ githubApiUrl, repository, token: ghToken, pkg, version }),
        isRegistryPublished({ registry: normalizedRegistry, name, version }),
      ]);

      if (ghAlreadyReleased && regAlreadyPublished) {
        log(`${name}@${version}: already released on GitHub (${tag}) and published to ${normalizedRegistry}`);
        summary.push({ name, version, tag, github: "skipped", registry: "skipped" });
        continue;
      }

      if (!regAlreadyPublished && isPrivate) {
        throw new Error(
          `${name}@${version} has "private": true in packages/${pkg}/package.json; remove it and set publishConfig.registry to publish to ${normalizedRegistry}`,
        );
      }

      const tarball = await packPackage({ rootDir, name, destDir: join(tmpDir, pkg) });

      let githubStatus = "skipped";
      if (!ghAlreadyReleased) {
        await createGithubRelease({
          githubApiUrl,
          repository,
          sha,
          token: ghToken,
          pkg,
          name,
          version,
          registry: normalizedRegistry,
          tarballPath: tarball.path,
          tarballFilename: tarball.filename,
        });
        githubStatus = "released";
        log(`released ${tag} on GitHub (${tarball.filename})`);
      } else {
        log(`${tag}: already released on GitHub`);
      }

      let registryStatus = "skipped";
      if (!regAlreadyPublished) {
        await publishToRegistry({
          tarballPath: tarball.path,
          packageName: name,
          registry: normalizedRegistry,
          token: publishToken,
          tmpDir,
          caCertPath,
        });
        const verified = await isRegistryPublished({ registry: normalizedRegistry, name, version });
        if (!verified) {
          throw new Error(`Post-publish verification failed: ${name}@${version} not visible at ${normalizedRegistry}`);
        }
        registryStatus = "published";
        log(`published ${name}@${version} to ${normalizedRegistry}`);
      } else {
        log(`${name}@${version}: already published to ${normalizedRegistry}`);
      }

      summary.push({ name, version, tag, github: githubStatus, registry: registryStatus });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  return summary;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  releasePackages().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
