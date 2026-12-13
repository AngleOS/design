// End-to-end and unit tests for scripts/release.mjs and the repo's release wiring
// (D-20261209-npmjs-releases, D-20261212-release-please): real `npm pack` and `npm publish` against fake npmjs and
// Verdaccio servers, plus PR guard and workflow/config checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPublishEnv,
  canaryVersion,
  checkVersions,
  dependencyOrder,
  discoverPackages,
  encodePackageName,
  normalizeRegistryUrl,
  parseReleaseTag,
  publishCanaries,
  publishToVerdaccio,
  releaseToNpm,
  taggedPackagesAtHead,
} from "../scripts/release.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

async function startServer(handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// A registry that speaks enough of npm's protocol for `npm publish` and `npm pack <name>@<version>`: package and
// version documents, tarballs, and PUTs that need the token. `staleVersionGets` answers the first n version lookups
// with 404, as npmjs's cache can just after a publish.
function createFakeRegistry({ expectedToken = "secret-token", failGetWith, staleVersionGets = 0 } = {}) {
  const store = new Map();
  const tarballs = new Map();
  const calls = { gets: [], publishes: [] };
  let baseUrl = "";
  let stale = staleVersionGets;

  const send = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const handler = async (req, res) => {
    const path = decodeURIComponent(req.url.split("?")[0].replace(/^\/+/, ""));
    if (req.method === "GET") {
      calls.gets.push({ path, auth: req.headers.authorization || null });
      if (failGetWith) return send(res, failGetWith, { error: "injected registry failure" });
      if (tarballs.has(path)) {
        res.writeHead(200, { "Content-Type": "application/octet-stream" });
        res.end(tarballs.get(path));
        return;
      }
      const m = /^(@[^/]+\/[^/]+|[^@/][^/]*)(?:\/([^/]+))?$/.exec(path);
      const doc = m && store.get(m[1]);
      if (!doc) return send(res, 404, { error: "not found" });
      if (!m[2]) return send(res, 200, doc);
      if (stale > 0) {
        stale--;
        return send(res, 404, { error: "not found" });
      }
      const version = doc.versions[m[2]] ?? doc.versions[doc["dist-tags"][m[2]]];
      return version ? send(res, 200, version) : send(res, 404, { error: "not found" });
    }

    if (req.method === "PUT") {
      if (req.headers.authorization !== `Bearer ${expectedToken}`) return send(res, 401, { error: "authorization required" });
      const body = JSON.parse((await readBody(req)).toString("utf8"));
      const doc = store.get(body.name) || { name: body.name, "dist-tags": {}, versions: {} };
      const [version] = Object.keys(body.versions || {});
      if (Object.hasOwn(doc.versions, version)) {
        return send(res, 403, { error: "You cannot publish over the previously published versions: " + version });
      }
      doc.versions[version] = body.versions[version];
      Object.assign(doc["dist-tags"], body["dist-tags"]);
      store.set(body.name, doc);
      for (const [file, { data }] of Object.entries(body._attachments || {})) {
        tarballs.set(`${body.name}/-/${file.split("/").pop()}`, Buffer.from(data, "base64"));
      }
      doc.versions[version].dist.tarball = `${baseUrl}/${body.name}/-/${Object.keys(body._attachments)[0].split("/").pop()}`;
      calls.publishes.push({ name: body.name, version, access: body.access ?? null, distTags: body["dist-tags"] });
      return send(res, 201, { ok: "created new package" });
    }

    res.writeHead(405);
    res.end();
  };

  return {
    store,
    calls,
    seed(name, version) {
      const doc = store.get(name) || { name, "dist-tags": {}, versions: {} };
      doc.versions[version] = { name, version, dist: {} };
      doc["dist-tags"].latest = version;
      store.set(name, doc);
    },
    makeStale(n) {
      stale = n;
    },
    integrity: (name, version) => store.get(name)?.versions[version]?.dist.integrity,
    async start() {
      const srv = await startServer(handler);
      baseUrl = srv.url;
      return srv;
    },
  };
}

const git = (dir, ...args) =>
  execFileSync("git", args, {
    cwd: dir,
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@example.com",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@example.com",
      GIT_AUTHOR_DATE: "2026-12-09T15:30:07Z",
      GIT_COMMITTER_DATE: "2026-12-09T15:30:07Z",
    },
    encoding: "utf8",
  }).trim();

function createFixtureWorkspace({ brandVersion = "1.2.0", uiVersion = "0.1.0", brandPrivate = false, uiPackFails = false, withManifest = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "angleos-fixture-"));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "fixture-root", private: true, workspaces: ["packages/brand", "packages/ui"] }, null, 2),
  );

  const brandDir = join(dir, "packages/brand");
  mkdirSync(brandDir, { recursive: true });
  const brandPkg = { name: "@angleos/brand", version: brandVersion, publishConfig: { access: "public" }, files: ["index.js"] };
  if (brandPrivate) brandPkg.private = true;
  writeFileSync(join(brandDir, "package.json"), JSON.stringify(brandPkg, null, 2));
  writeFileSync(join(brandDir, "index.js"), "export const brand = true;\n");

  const uiDir = join(dir, "packages/ui");
  mkdirSync(uiDir, { recursive: true });
  writeFileSync(
    join(uiDir, "package.json"),
    JSON.stringify(
      {
        name: "@angleos/ui",
        version: uiVersion,
        publishConfig: { access: "public" },
        files: ["dist/index.js"],
        scripts: {
          prepack: uiPackFails
            ? "node -e \"process.exit(1)\""
            : "node -e \"require('fs').mkdirSync('dist',{recursive:true}); require('fs').writeFileSync('dist/index.js','export const ui = 1;\\n');\"",
        },
      },
      null,
      2,
    ),
  );
  if (withManifest) {
    writeFileSync(
      join(dir, ".release-please-manifest.json"),
      `${JSON.stringify({ "packages/brand": brandVersion, "packages/ui": uiVersion }, null, 2)}\n`,
    );
  }
  writeFileSync(join(dir, ".gitignore"), "dist/\n");
  git(dir, "init", "-q", "-b", "master");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "init");

  return {
    dir,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

function commitFiles(dir, files, message = "change") {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", message);
}

function editManifest(dir, pkgPath, edit) {
  const file = join(dir, pkgPath, "package.json");
  writeFileSync(file, `${JSON.stringify(edit(JSON.parse(readFileSync(file, "utf8"))), null, 2)}\n`);
}

function seedFirstPublish(npm, { brand = "1.0.0", ui = "0.0.1" } = {}) {
  if (brand) npm.seed("@angleos/brand", brand);
  if (ui) npm.seed("@angleos/ui", ui);
}

const npmOpts = (npmSrv, extra = {}) => ({
  registry: npmSrv.url,
  authToken: "secret-token",
  provenance: false,
  minNpmVersion: null,
  verifyDelayMs: 10,
  log: () => {},
  ...extra,
});

const verdaccioOpts = (verdSrv, npmSrv, extra = {}) => ({
  registry: verdSrv.url,
  publishToken: "secret-verdaccio-token",
  npmRegistry: npmSrv.url,
  log: () => {},
  ...extra,
});

test("URL, package name, canary version, and tag helpers", () => {
  assert.equal(normalizeRegistryUrl("https://packages.anglehq.net"), "https://packages.anglehq.net/");
  assert.equal(normalizeRegistryUrl("https://registry.npmjs.org/"), "https://registry.npmjs.org/");
  assert.throws(() => normalizeRegistryUrl("file:///tmp/reg"), /Unsupported registry protocol/);
  assert.equal(encodePackageName("@angleos/ui"), "@angleos%2Fui");
  assert.equal(encodePackageName("plain"), "plain");

  const c = canaryVersion("0.31.1", { sha: "0123456789abcdef", time: Date.UTC(2026, 11, 12, 8, 5, 9) / 1000 });
  assert.equal(c, "0.31.2-canary.20261212080509.g0123456");
  assert.throws(() => canaryVersion("0.31.1-beta.1", { sha: "abcdef1", time: 0 }), /not a plain major\.minor\.patch/);

  const env = buildPublishEnv({
    baseEnv: {
      PATH: "/usr/bin",
      npm_config_registry: "http://pkg.ca-server:4873/",
      "npm_config_@angleos:registry": "http://pkg.ca-server:4873/",
      npm_config__authToken: "leaked",
    },
    npmrcPath: "/tmp/test.npmrc",
    token: "tok",
    tokenVar: "RELEASE_PUBLISH_TOKEN",
  });
  assert.equal(env.npm_config_registry, undefined);
  assert.equal(env["npm_config_@angleos:registry"], undefined);
  assert.equal(env.npm_config__authToken, undefined);
  assert.equal(env.npm_config_userconfig, "/tmp/test.npmrc");
  assert.equal(env.RELEASE_PUBLISH_TOKEN, "tok");

  const pkgs = [
    { pkg: "brand", name: "@angleos/brand", version: "1.17.0" },
    { pkg: "lighthouse-config", name: "@angleos/lighthouse-config", version: "0.1.0" },
  ];
  assert.equal(parseReleaseTag("lighthouse-config-v0.1.0", pkgs).pkg, "lighthouse-config");
  assert.equal(parseReleaseTag("brand-v1.17.0", pkgs).tagVersion, "1.17.0");
  assert.throws(() => parseReleaseTag("unknown-v1.0.0", pkgs), /does not match/);
  assert.throws(() => parseReleaseTag("brand-v1.17.0-beta.1", pkgs), /does not match/);
});

test("checkVersions allows feature PRs without change files, refuses hand version/manifest/.changes edits, and allows release-please/train bumps", async () => {
  const ws = createFixtureWorkspace();
  try {
    // Normal feature PR touching package source with no version edit and no .changes/ file: passes.
    git(ws.dir, "checkout", "-qb", "agent/issue-1");
    commitFiles(ws.dir, { "packages/ui/src/button.ts": "export const Button = () => null;\n" }, "feat(ui): add Button");
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-1", log: () => {} });

    // Feature PR editing package.json version by hand: fails.
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, version: "0.2.0" }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore: bump by hand");
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-1", log: () => {} }),
      /packages\/ui\/package\.json: version is 0\.2\.0 here and 0\.1\.0 on master\. Don't edit version: release-please/,
    );

    // Feature PR editing .release-please-manifest.json by hand: fails.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/issue-2");
    commitFiles(
      ws.dir,
      { ".release-please-manifest.json": `${JSON.stringify({ "packages/brand": "1.2.0", "packages/ui": "0.2.0" }, null, 2)}\n` },
      "chore: edit manifest",
    );
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-2", log: () => {} }),
      /\.release-please-manifest\.json: packages\/ui is 0\.2\.0 here and 0\.1\.0 on master/,
    );

    // Feature PR adding a dead .changes/ file: fails.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/issue-3");
    commitFiles(ws.dir, { ".changes/agent-issue-3.md": "ui: minor\n\nOld style.\n" }, "feat(ui): old change file");
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-3", log: () => {} }),
      /Don't add files under \.changes\//,
    );

    // release-please PR updating both package.json and .release-please-manifest.json in sync: passes (also on agentd/train/*).
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "release-please--branches--master");
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, version: "0.2.0" }));
    commitFiles(
      ws.dir,
      {
        ".release-please-manifest.json": `${JSON.stringify({ "packages/brand": "1.2.0", "packages/ui": "0.2.0" }, null, 2)}\n`,
        "packages/ui/CHANGELOG.md": "# Changelog\n\n## 0.2.0\n",
      },
      "chore(master): release",
    );
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "release-please--branches--master", log: () => {} });
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agentd/train/design-42", log: () => {} });

    // Mismatched version on a release-please or train branch: fails.
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, version: "0.3.0" }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore: mismatch");
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "release-please--branches--master", log: () => {} }),
      /version is 0\.3\.0, but \.release-please-manifest\.json has 0\.2\.0/,
    );
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "agentd/train/design-42", log: () => {} }),
      /version is 0\.3\.0, but \.release-please-manifest\.json has 0\.2\.0/,
    );
  } finally {
    ws.cleanup();
  }
});

test("checkVersions allows the bootstrap PR when manifest matches package.json and existing git tags", async () => {
  const ws = createFixtureWorkspace({ brandVersion: "1.0.0", uiVersion: "0.1.0", withManifest: false });
  try {
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "tag", "ui-v0.3.0");
    git(ws.dir, "checkout", "-qb", "agent/issue-192");
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, version: "1.2.0" }));
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, version: "0.3.0" }));
    commitFiles(
      ws.dir,
      { ".release-please-manifest.json": `${JSON.stringify({ "packages/brand": "1.2.0", "packages/ui": "0.3.0" }, null, 2)}\n` },
      "chore(release): bootstrap release-please",
    );
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-192", log: () => {} });

    // Bootstrap pointing at a non-existent tag fails.
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, version: "0.9.0" }));
    commitFiles(
      ws.dir,
      { ".release-please-manifest.json": `${JSON.stringify({ "packages/brand": "1.2.0", "packages/ui": "0.9.0" }, null, 2)}\n` },
      "chore: untagged bootstrap",
    );
    await assert.rejects(
      checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/issue-192", log: () => {} }),
      /has no existing git tag ui-v0\.9\.0/,
    );
  } finally {
    ws.cleanup();
  }
});

test("releaseToNpm publishes a tagged release, rejects a mismatched tag, and is idempotent on rerun", async () => {
  const npm = createFakeRegistry({ staleVersionGets: 1 });
  seedFirstPublish(npm);
  const npmSrv = await npm.start();
  const ws = createFixtureWorkspace({ brandVersion: "1.2.0", uiVersion: "0.2.0" });
  try {
    git(ws.dir, "tag", "ui-v0.2.0");

    // Mismatched tag version fails before touching the registry.
    await assert.rejects(
      releaseToNpm({ rootDir: ws.dir, tag: "ui-v0.3.0", ...npmOpts(npmSrv) }),
      /Tag ui-v0\.3\.0 names version 0\.3\.0, but packages\/ui\/package\.json has version 0\.2\.0/,
    );

    const first = await releaseToNpm({ rootDir: ws.dir, tag: "ui-v0.2.0", ...npmOpts(npmSrv) });
    assert.deepEqual(first, [{ name: "@angleos/ui", version: "0.2.0", tag: "ui-v0.2.0", npm: "published" }]);
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/ui@0.2.0"]);

    const second = await releaseToNpm({ rootDir: ws.dir, tag: "ui-v0.2.0", ...npmOpts(npmSrv) });
    assert.deepEqual(second, [{ name: "@angleos/ui", version: "0.2.0", tag: "ui-v0.2.0", npm: "skipped" }]);
    assert.equal(npm.calls.publishes.length, 1);
  } finally {
    ws.cleanup();
    await npmSrv.close();
  }
});

test("taggedPackagesAtHead and releaseToNpm publish a runtime sibling dependency before its dependent when both are tagged at HEAD", async () => {
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const npmSrv = await npm.start();
  const ws = createFixtureWorkspace({ brandVersion: "1.3.0", uiVersion: "0.2.0" });
  try {
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, dependencies: { "@angleos/ui": "^0.2.0" } }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore(master): release");
    git(ws.dir, "tag", "brand-v1.3.0");
    git(ws.dir, "tag", "ui-v0.2.0");

    const targets = await taggedPackagesAtHead({ rootDir: ws.dir, tag: "brand-v1.3.0", packages: discoverPackages(ws.dir) });
    assert.deepEqual(targets.map((t) => t.tag), ["ui-v0.2.0", "brand-v1.3.0"]);

    const released = await releaseToNpm({ rootDir: ws.dir, tag: "brand-v1.3.0", ...npmOpts(npmSrv) });
    assert.deepEqual(released.map((r) => `${r.name}@${r.version}`), ["@angleos/ui@0.2.0", "@angleos/brand@1.3.0"]);
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/ui@0.2.0", "@angleos/brand@1.3.0"]);
    assert.deepEqual(npm.store.get("@angleos/brand").versions["1.3.0"].dependencies, { "@angleos/ui": "^0.2.0" });

    // The ui tag run after brand's already published both is a clean no-op.
    const second = await releaseToNpm({ rootDir: ws.dir, tag: "ui-v0.2.0", ...npmOpts(npmSrv) });
    assert.deepEqual(second, [{ name: "@angleos/ui", version: "0.2.0", tag: "ui-v0.2.0", npm: "skipped" }]);
  } finally {
    ws.cleanup();
    await npmSrv.close();
  }
});

test("releaseToNpm skips packages awaiting their first hand npm publish, and publishes once seeded", async () => {
  const npm = createFakeRegistry();
  seedFirstPublish(npm, { brand: null });
  const npmSrv = await npm.start();
  const ws = createFixtureWorkspace({ brandVersion: "1.2.0", uiVersion: "0.2.0" });
  try {
    git(ws.dir, "tag", "brand-v1.2.0");
    const first = await releaseToNpm({ rootDir: ws.dir, tag: "brand-v1.2.0", ...npmOpts(npmSrv) });
    assert.deepEqual(first, [{ name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", npm: "awaiting-first-publish" }]);
    assert.equal(npm.calls.publishes.length, 0);

    npm.seed("@angleos/brand", "1.1.0");
    const second = await releaseToNpm({ rootDir: ws.dir, tag: "brand-v1.2.0", ...npmOpts(npmSrv) });
    assert.deepEqual(second, [{ name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", npm: "published" }]);
  } finally {
    ws.cleanup();
    await npmSrv.close();
  }
});

test("publishToVerdaccio mirrors npm's exact tarball, publishes from workspace before first npm publish, and hides token on error", async () => {
  const npm = createFakeRegistry();
  const verd = createFakeRegistry({ expectedToken: "secret-verdaccio-token" });
  const [npmSrv, verdSrv] = await Promise.all([npm.start(), verd.start()]);
  const ws = createFixtureWorkspace({ brandVersion: "1.2.0", uiVersion: "0.2.0" });
  const prevReg = process.env.npm_config_registry;
  process.env.npm_config_registry = "http://127.0.0.1:1/";
  try {
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "tag", "ui-v0.2.0");

    // Before first npm publish (design#92): workspace tarball goes to Verdaccio under latest.
    const preNpm = await publishToVerdaccio({ rootDir: ws.dir, tag: "brand-v1.2.0", ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(preNpm, [{ name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", mirror: "published-from-workspace" }]);
    assert.equal(verd.store.get("@angleos/brand")["dist-tags"].latest, "1.2.0");

    // Package already on npm, but this version not published to npm yet -> fails.
    npm.seed("@angleos/ui", "0.1.0");
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, tag: "ui-v0.2.0", ...verdaccioOpts(verdSrv, npmSrv) }),
      /@angleos\/ui@0\.2\.0 isn't on .*: the npm release job publishes it first/,
    );

    // Publish ui@0.2.0 to npm, then mirror: Verdaccio gets byte-for-byte identical integrity hash.
    await releaseToNpm({ rootDir: ws.dir, tag: "ui-v0.2.0", ...npmOpts(npmSrv) });
    const mirrored = await publishToVerdaccio({ rootDir: ws.dir, tag: "ui-v0.2.0", ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(mirrored, [{ name: "@angleos/ui", version: "0.2.0", tag: "ui-v0.2.0", mirror: "published" }]);
    assert.equal(verd.integrity("@angleos/ui", "0.2.0"), npm.integrity("@angleos/ui", "0.2.0"));

    // Rerun is idempotent.
    const rerun = await publishToVerdaccio({ rootDir: ws.dir, tag: "ui-v0.2.0", ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(rerun, [{ name: "@angleos/ui", version: "0.2.0", tag: "ui-v0.2.0", mirror: "skipped" }]);

    // Missing token or wrong token fails without leaking the token.
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, tag: "ui-v0.2.0", ...verdaccioOpts(verdSrv, npmSrv), publishToken: "" }),
      /VERDACCIO_PUBLISH_TOKEN is required/,
    );
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, version: "1.3.0" }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore(master): release");
    git(ws.dir, "tag", "brand-v1.3.0");
    const badToken = "super-secret-wrong-token-xyz";
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, tag: "brand-v1.3.0", ...verdaccioOpts(verdSrv, npmSrv), publishToken: badToken }),
      (err) => {
        assert.match(err.message, /npm publish failed/);
        assert.ok(!err.message.includes(badToken), "token must not leak in error output");
        return true;
      },
    );
  } finally {
    if (prevReg === undefined) delete process.env.npm_config_registry;
    else process.env.npm_config_registry = prevReg;
    ws.cleanup();
    await Promise.all([npmSrv.close(), verdSrv.close()]);
  }
});

test("publishCanaries publishes one canary per changed package, skips unchanged ones, and leaves package.json intact", async () => {
  const verd = createFakeRegistry({ expectedToken: "secret-verdaccio-token" });
  const verdSrv = await verd.start();
  const ws = createFixtureWorkspace({ brandVersion: "1.2.0", uiVersion: "0.1.0" });
  try {
    const first = await publishCanaries({
      rootDir: ws.dir,
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: () => {},
    });
    assert.deepEqual(first.map((r) => [r.name, r.canaryStatus]), [
      ["@angleos/brand", "published"],
      ["@angleos/ui", "published"],
    ]);
    assert.equal(JSON.parse(readFileSync(join(ws.dir, "packages/ui/package.json"), "utf8")).version, "0.1.0");
    assert.equal(verd.store.get("@angleos/ui").versions[first[1].canary].version, first[1].canary);

    // Rerun publishes nothing.
    const second = await publishCanaries({
      rootDir: ws.dir,
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: () => {},
    });
    assert.deepEqual(second.map((r) => r.canaryStatus), ["skipped", "skipped"]);

    // Commit touching only ui publishes only a new ui canary.
    writeFileSync(join(ws.dir, "packages/ui/README.md"), "ui\n");
    git(ws.dir, "add", "-A");
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "docs(ui): readme"], {
      cwd: ws.dir,
      env: { ...process.env, GIT_COMMITTER_DATE: "2026-12-10T08:00:00Z" },
    });
    const third = await publishCanaries({
      rootDir: ws.dir,
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: () => {},
    });
    assert.deepEqual(third.map((r) => r.canaryStatus), ["skipped", "published"]);
    assert.match(third[1].canary, /^0\.1\.1-canary\.20261210080000\.g[0-9a-f]{7}$/);
  } finally {
    ws.cleanup();
    await verdSrv.close();
  }
});

test("repo release wiring: release-please config/manifest, acyclic workspace graph, gitattributes/generators, and workflows", () => {
  const packages = discoverPackages(repoRoot);
  assert.deepEqual(packages.map((p) => p.name), ["@angleos/brand", "@angleos/email", "@angleos/lighthouse-config", "@angleos/print", "@angleos/ui"]);

  const rpConfig = JSON.parse(readFileSync(join(repoRoot, "release-please-config.json"), "utf8"));
  const rpManifest = JSON.parse(readFileSync(join(repoRoot, ".release-please-manifest.json"), "utf8"));
  assert.ok(
    rpConfig.plugins.some((p) => p === "node-workspace" || p?.type === "node-workspace"),
    "release-please uses the node-workspace plugin",
  );
  assert.equal(rpConfig["sequential-calls"], true, "release-please creates sibling tags sequentially in topological order");
  assert.deepEqual(
    Object.keys(rpConfig.packages),
    ["packages/ui", "packages/brand", "packages/email", "packages/print", "packages/lighthouse-config"],
    "release-please-config.json orders packages topologically so sibling tags exist before dependents trigger",
  );

  // Every package is public, names AngleOS/design in repository, matches release-please config/manifest, and forms an
  // acyclic dependency graph across dependencies + devDependencies + optionalDependencies (which node-workspace checks).
  const byName = new Map();
  for (const pkg of packages) {
    const key = `packages/${pkg.pkg}`;
    assert.equal(pkg.isPrivate, false, `${pkg.name} must not set "private": true`);
    assert.deepEqual(pkg.publishConfig, { access: "public" }, `${pkg.name}: publishConfig is { access: "public" }`);
    const manifest = JSON.parse(readFileSync(join(repoRoot, key, "package.json"), "utf8"));
    assert.deepEqual(
      manifest.repository,
      { type: "git", url: "git+https://github.com/AngleOS/design.git", directory: key },
      `${pkg.name}: repository names AngleOS/design`,
    );
    assert.equal(rpConfig.packages[key]?.component, pkg.pkg, `release-please-config.json defines ${key}`);
    assert.equal(rpConfig.packages[key]?.["package-name"], pkg.name, `release-please-config.json names ${pkg.name}`);
    assert.equal(rpManifest[key], pkg.version, `.release-please-manifest.json matches ${key}/package.json`);
    byName.set(pkg.name, manifest);
  }
  const visiting = new Set();
  const visited = new Set();
  const checkCycle = (name, trail = []) => {
    if (visited.has(name)) return;
    assert.ok(!visiting.has(name), `node-workspace cycle detected: ${[...trail, name].join(" -> ")}`);
    visiting.add(name);
    const m = byName.get(name);
    for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      for (const dep of Object.keys(m[field] ?? {})) {
        if (byName.has(dep)) checkCycle(dep, [...trail, name]);
      }
    }
    visiting.delete(name);
    visited.add(name);
  };
  for (const name of byName.keys()) checkCycle(name);

  assert.equal(existsSync(join(repoRoot, ".changes")), false, ".changes/ directory has been removed");

  // .gitattributes and .angle/generators.toml
  const gitattributes = readFileSync(join(repoRoot, ".gitattributes"), "utf8");
  assert.match(gitattributes, /^package-lock\.json merge=angle-generated generated=npm-lock$/m);
  assert.match(gitattributes, /^packages\/brand\/dist\/\*\* merge=angle-generated generated=brand-dist$/m);
  const generators = readFileSync(join(repoRoot, ".angle/generators.toml"), "utf8");
  assert.match(generators, /\[generators\.npm-lock\]/);
  assert.match(generators, /\[generators\.brand-dist\]/);

  // Workflows: ci.yml (PR check + master canaries), release-please.yml (App token in master-only env), release.yml (tag publish)
  const ciYml = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
  assert.match(ciYml, /if: github\.event_name == 'pull_request'\n\s+run: node scripts\/release\.mjs check/);
  assert.match(ciYml, /runs-on:\s*\[self-hosted,\s*ca-server,\s*deploy-design\]/);
  assert.match(ciYml, /run: node scripts\/release\.mjs canary/);
  assert.doesNotMatch(ciYml, /node scripts\/release\.mjs npm/, "npm publishing moved to release.yml");

  const rpYml = readFileSync(join(repoRoot, ".github/workflows/release-please.yml"), "utf8");
  assert.match(rpYml, /environment: release/);
  assert.match(rpYml, /actions\/create-github-app-token@/);
  assert.match(rpYml, /ANGLE_AGENTS_APP_KEY/);
  assert.match(rpYml, /googleapis\/release-please-action@/);
  assert.doesNotMatch(rpYml, /pull_request:/, "App key workflow must never run on pull_request");

  const relYml = readFileSync(join(repoRoot, ".github/workflows/release.yml"), "utf8");
  assert.match(relYml, /tags: \['\*-v\*'\]/);
  assert.match(
    relYml,
    /group: release-publish-\$\{\{ inputs\.tag \|\| github\.ref_name \}\}/,
    "release.yml scopes concurrency per tag so 3+ simultaneous package tags never cancel each other",
  );
  assert.match(relYml, /runs-on: ubuntu-latest/);
  assert.match(relYml, /id-token: write/);
  assert.match(relYml, /node-version: 24/);
  assert.match(relYml, /run: node scripts\/release\.mjs npm/);
  assert.match(relYml, /run: node scripts\/release\.mjs verdaccio/);
  const npmJob = /^  npm:\n((?:(?:    .*)?\n)+)/m.exec(relYml)?.[1] ?? "";
  assert.doesNotMatch(npmJob, /NPM_TOKEN|NODE_AUTH_TOKEN|secrets\./, "no stored npm token in npm job");
});
