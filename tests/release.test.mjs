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
  fetchPullRequestMetadata,
  hasBreakingChangeMarker,
  isDevDependenciesOnlyPackageJsonEdit,
  isNonShippedFile,
  normalizeRegistryUrl,
  parseConventionalTitle,
  parseReleaseTag,
  publishCanaries,
  publishToVerdaccio,
  releaseToNpm,
  removedExportEntries,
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
  writeFileSync(join(dir, ".gitignore"), "packages/ui/dist/\n");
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

test("Conventional Commit title/breaking parser, export diffing, and non-shipped file classification", () => {
  assert.deepEqual(parseConventionalTitle("feat(brand)!: drop social preview"), {
    type: "feat",
    scope: "brand",
    breaking: true,
    summary: "drop social preview",
  });
  assert.deepEqual(parseConventionalTitle("fix: tighten check"), {
    type: "fix",
    scope: null,
    breaking: false,
    summary: "tighten check",
  });
  assert.equal(parseConventionalTitle("Merge branch 'master'"), null);

  assert.equal(hasBreakingChangeMarker({ title: "feat(brand)!: drop file" }), true);
  assert.equal(hasBreakingChangeMarker({ title: "feat!: drop file" }), true);
  assert.equal(hasBreakingChangeMarker({ title: "feat(brand): drop file", body: "Summary\n\nBREAKING CHANGE: removed preview" }), true);
  assert.equal(hasBreakingChangeMarker({ title: "fix(ui): drop export", body: "BREAKING-CHANGE: removed ./legacy" }), true);
  assert.equal(hasBreakingChangeMarker({ title: "feat(brand): drop file", body: "Not a BREAKING CHANGE in prose" }), false);
  assert.equal(hasBreakingChangeMarker({ title: "feat(brand): drop file", body: "  BREAKING CHANGE: indented line is not a footer" }), false);
  assert.equal(hasBreakingChangeMarker({ title: "feat(brand): drop file", body: "\tBREAKING-CHANGE: tab-indented line is not a footer" }), false);
  assert.equal(hasBreakingChangeMarker({ title: "feat(brand): drop file", body: "" }), false);

  // Export diffing: removing subpaths or conditions fails; widening string -> { default, types } or adding entries passes.
  assert.deepEqual(
    removedExportEntries(
      { ".": { types: "./index.d.ts", default: "./index.js" }, "./ai": { types: "./ai.d.ts", default: "./ai.js" }, "./css": "./a.css" },
      { ".": { types: "./index.d.ts", default: "./index.js" }, "./css": { types: "./a.d.ts", default: "./a.css" }, "./new": "./n.js" },
    ),
    ["./ai"],
  );
  assert.deepEqual(
    removedExportEntries(
      { ".": { "react-native": { types: "./n.d.ts", default: "./n.js" }, types: "./i.d.ts", default: "./i.js" } },
      { ".": { types: "./i.d.ts", default: "./i.js" } },
    ),
    [". [react-native]"],
  );
  assert.deepEqual(
    removedExportEntries({ ".": { types: "./i.d.ts", default: "./i.js" } }, { ".": "./i.js" }),
    [". [types]"],
  );
  assert.deepEqual(removedExportEntries({ "./a": "./a.js" }, { "./a": null }), ["./a"]);
  assert.deepEqual(removedExportEntries("./index.js", { ".": { default: "./index.js", types: "./index.d.ts" } }), []);

  // devDependencies-only package.json edits and non-shipped paths.
  const basePkg = { name: "@angleos/ui", version: "0.1.0", dependencies: { clsx: "^2.0.0" }, devDependencies: { vitest: "1.0.0" } };
  assert.equal(isDevDependenciesOnlyPackageJsonEdit(basePkg, { ...basePkg, devDependencies: { vitest: "2.0.0" } }), true);
  assert.equal(isDevDependenciesOnlyPackageJsonEdit(basePkg, { ...basePkg, dependencies: { clsx: "^2.1.0" } }), false);
  assert.equal(isDevDependenciesOnlyPackageJsonEdit(null, basePkg), false);

  for (const p of [
    ".github/workflows/ci.yml",
    "scripts/release.mjs",
    "tests/release.test.mjs",
    "kb/memory/note.md",
    "AGENTS.md",
    "packages/ui/README.md",
    "packages/ui/tests/button.test.mjs",
    "packages/ui/src/components/button.test.tsx",
    "packages/ui/src/components/button.stories.tsx",
    "packages/ui/.storybook/preview.tsx",
  ]) {
    assert.equal(isNonShippedFile(p), true, `${p} should be non-shipped`);
  }
  for (const p of [
    "packages/ui/src/components/button.tsx",
    "packages/ui/styles.css",
    "packages/brand/lib/index.js",
    "packages/brand/dist/DESIGN.md",
    "packages/email/templates/welcome.json",
  ]) {
    assert.equal(isNonShippedFile(p), false, `${p} should be shipped`);
  }
  assert.equal(
    isNonShippedFile("packages/ui/package.json", { basePkg, headPkg: { ...basePkg, devDependencies: { vitest: "2.0.0" } } }),
    true,
  );
  assert.equal(
    isNonShippedFile("packages/ui/package.json", { basePkg, headPkg: { ...basePkg, dependencies: { clsx: "^2.1.0" } } }),
    false,
  );
});

test("checkVersions fails when shipped packed files or exports are removed without ! or BREAKING CHANGE, and passes when marked breaking", async () => {
  const ws = createFixtureWorkspace();
  try {
    // Seed brand with an extra shipped asset and two exports on master.
    editManifest(ws.dir, "packages/brand", (m) => ({
      ...m,
      files: ["index.js", "dist/"],
      exports: {
        ".": { types: "./index.d.ts", default: "./index.js" },
        "./preview": "./dist/social/github-social-preview.png",
      },
    }));
    commitFiles(
      ws.dir,
      {
        "packages/brand/index.d.ts": "export declare const brand: boolean;\n",
        "packages/brand/dist/social/github-social-preview.png": "png-bytes",
        "packages/brand/dist/logo/mark.svg": "<svg/>",
      },
      "chore: seed exports and assets",
    );

    // Case 1 (PR #302 pattern): exclude a previously shipped file via `!` in `files` without `!` in PR title.
    git(ws.dir, "checkout", "-qb", "agent/drop-file");
    editManifest(ws.dir, "packages/brand", (m) => ({
      ...m,
      files: ["index.js", "dist/", "!dist/social/github-social-preview.png"],
    }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "feat(brand): exclude social preview");

    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/drop-file",
        prTitle: "feat(brand): exclude social preview",
        prBody: "Trims the tarball.",
        log: () => {},
      }),
      /removed packed files: dist\/social\/github-social-preview\.png[\s\S]*mark the PR breaking with "!"/,
    );

    // Same diff passes with `!` in PR title, with `BREAKING CHANGE:` in PR body, or on a landing train branch.
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/drop-file",
      prTitle: "feat(brand)!: exclude social preview",
      prBody: "",
      log: () => {},
    });
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/drop-file",
      prTitle: "feat(brand): exclude social preview",
      prBody: "Trims the tarball.\n\nBREAKING CHANGE: removed dist/social/github-social-preview.png from @angleos/brand",
      log: () => {},
    });
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agentd/train/design-99",
      prTitle: "🚂 train",
      prBody: "",
      log: () => {},
    });

    // Case 2: removing an export entry fails without breaking marker, passes with `!` or `BREAKING CHANGE:`.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/drop-export");
    editManifest(ws.dir, "packages/brand", (m) => ({
      ...m,
      exports: { ".": { types: "./index.d.ts", default: "./index.js" } },
    }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "refactor(brand): drop preview export");

    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/drop-export",
        prTitle: "refactor(brand): drop preview export",
        prBody: "",
        log: () => {},
      }),
      /removed exports: \.\/preview/,
    );
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/drop-export",
      prTitle: "refactor(brand)!: drop preview export",
      prBody: "",
      log: () => {},
    });

    // Case 3: deleting a committed shipped file fails without breaking marker.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/delete-asset");
    rmSync(join(ws.dir, "packages/brand/dist/logo/mark.svg"));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore(brand): delete logo");
    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/delete-asset",
        prTitle: "chore(brand): delete logo",
        prBody: "",
        log: () => {},
      }),
      /removed packed files: dist\/logo\/mark\.svg/,
    );

    // Case 4: adding new shipped files and exports passes without `!`.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/add-export");
    editManifest(ws.dir, "packages/brand", (m) => ({
      ...m,
      exports: { ...m.exports, "./badge": "./dist/logo/badge.svg" },
    }));
    commitFiles(ws.dir, { "packages/brand/dist/logo/badge.svg": "<svg/>" }, "feat(brand): add badge");
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/add-export",
      prTitle: "feat(brand): add badge",
      prBody: "",
      log: () => {},
    });

    // Case 5: removing an entire published package fails without `!` and passes with `!`.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/remove-package");
    rmSync(join(ws.dir, "packages/brand"), { recursive: true, force: true });
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "chore(brand): remove package");
    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/remove-package",
        prTitle: "chore(brand): remove package",
        prBody: "",
        log: () => {},
      }),
      /@angleos\/brand \(packages\/brand\): published package removed/,
    );
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/remove-package",
      prTitle: "chore(brand)!: remove package",
      prBody: "",
      log: () => {},
    });
  } finally {
    ws.cleanup();
  }
});

test("checkVersions rejects feat:/fix: titles on non-shipped tooling diffs and allows them on shipped diffs", async () => {
  const ws = createFixtureWorkspace();
  try {
    // PR #268 pattern: touches .github/, scripts/, tests/, kb/, package README.md, and devDependencies-only package.json.
    git(ws.dir, "checkout", "-qb", "agent/tooling-only");
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, devDependencies: { vitest: "2.0.0" } }));
    commitFiles(
      ws.dir,
      {
        ".github/workflows/ci.yml": "name: ci\n",
        "scripts/release.mjs": "// tooling\n",
        "tests/release.test.mjs": "// test\n",
        "kb/memory/release.md": "note\n",
        "packages/brand/README.md": "# brand\n",
        "packages/ui/tests/button.test.mjs": "// pkg test\n",
      },
      "feat(release): tooling only",
    );

    for (const badTitle of ["feat(release): tooling only", "fix(ci): tweak check", "feat: add script", "fix!: drop check"]) {
      await assert.rejects(
        checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/tooling-only", prTitle: badTitle, log: () => {} }),
        /triggers a release-please version bump, but this PR touches only non-shipped files/,
        `expected ${badTitle} to fail`,
      );
    }

    for (const okTitle of [
      "chore(release): tooling only",
      "ci(repo): wire release check",
      "docs(brand): update readme",
      "test(ui): add coverage",
      "build(deps): bump vitest",
    ]) {
      await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/tooling-only", prTitle: okTitle, log: () => {} });
    }

    // Adding a real shipped source file allows feat:/fix:.
    commitFiles(ws.dir, { "packages/brand/index.js": "export const brand = 'v2';\n" }, "feat(brand): update brand");
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/tooling-only", prTitle: "feat(brand): update brand", log: () => {} });
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/tooling-only", prTitle: "fix(brand): fix brand", log: () => {} });

    // Runtime `dependencies` edit in package.json counts as shipped and allows fix:/feat:.
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "checkout", "-qb", "agent/runtime-dep");
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, dependencies: { clsx: "^2.1.0" } }));
    git(ws.dir, "add", "-A");
    git(ws.dir, "commit", "-qm", "fix(brand): add runtime dep");
    await checkVersions({ rootDir: ws.dir, base: "master", branch: "agent/runtime-dep", prTitle: "fix(brand): add runtime dep", log: () => {} });
  } finally {
    ws.cleanup();
  }
});

test("checkVersions fetches live PR title/body from GitHub API so reruns see edited metadata, falling back to PR_TITLE/PR_BODY", async () => {
  const ws = createFixtureWorkspace();
  let apiResponse = { status: 200, body: { title: "chore(release): tooling only", body: "" } };
  const requests = [];
  const apiSrv = await startServer((req, res) => {
    requests.push({ url: req.url, auth: req.headers.authorization || null });
    res.writeHead(apiResponse.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(apiResponse.body));
  });
  try {
    git(ws.dir, "checkout", "-qb", "agent/edit-title");
    commitFiles(ws.dir, { "scripts/release.mjs": "// tooling\n" }, "feat(release): initial mistitled PR");

    // Stale webhook title (`feat(release):`) is overridden by live API title (`chore(release):`) on rerun.
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/edit-title",
      prTitle: "feat(release): initial mistitled PR",
      prBody: "",
      prNumber: "368",
      repo: "AngleOS/design",
      githubToken: "ghs_test_token",
      githubApiUrl: apiSrv.url,
      log: () => {},
    });
    assert.deepEqual(requests, [{ url: "/repos/AngleOS/design/pulls/368", auth: "Bearer ghs_test_token" }]);

    // If the PR title was edited to a mistitled `feat:`, live API catches it even if webhook had `chore:`.
    apiResponse = { status: 200, body: { title: "feat(release): edited to feat", body: "" } };
    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/edit-title",
        prTitle: "chore(release): original webhook title",
        prBody: "",
        prNumber: "368",
        repo: "AngleOS/design",
        githubToken: "ghs_test_token",
        githubApiUrl: apiSrv.url,
        log: () => {},
      }),
      /PR title "feat\(release\): edited to feat" uses "feat"/,
    );

    // When GitHub API returns an error, falls back to PR_TITLE/PR_BODY cleanly.
    apiResponse = { status: 503, body: { message: "unavailable" } };
    assert.equal(
      await fetchPullRequestMetadata({ repo: "AngleOS/design", prNumber: "368", apiBase: apiSrv.url }),
      null,
    );
    await checkVersions({
      rootDir: ws.dir,
      base: "master",
      branch: "agent/edit-title",
      prTitle: "chore(release): fallback webhook title",
      prBody: "",
      prNumber: "368",
      repo: "AngleOS/design",
      githubApiUrl: apiSrv.url,
      log: () => {},
    });
    await assert.rejects(
      checkVersions({
        rootDir: ws.dir,
        base: "master",
        branch: "agent/edit-title",
        prTitle: "feat(release): fallback bad title",
        prBody: "",
        prNumber: "368",
        repo: "AngleOS/design",
        githubApiUrl: apiSrv.url,
        log: () => {},
      }),
      /PR title "feat\(release\): fallback bad title" uses "feat"/,
    );
  } finally {
    ws.cleanup();
    await apiSrv.close();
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
  assert.deepEqual(packages.map((p) => p.name), ["@angleos/brand", "@angleos/email", "@angleos/lighthouse-config", "@angleos/print", "@angleos/seo", "@angleos/ui"]);

  const rpConfig = JSON.parse(readFileSync(join(repoRoot, "release-please-config.json"), "utf8"));
  const rpManifest = JSON.parse(readFileSync(join(repoRoot, ".release-please-manifest.json"), "utf8"));
  assert.ok(
    rpConfig.plugins.some((p) => p === "node-workspace" || p?.type === "node-workspace"),
    "release-please uses the node-workspace plugin",
  );
  assert.equal(rpConfig["sequential-calls"], true, "release-please creates sibling tags sequentially in topological order");
  assert.deepEqual(
    Object.keys(rpConfig.packages),
    ["packages/ui", "packages/brand", "packages/email", "packages/print", "packages/lighthouse-config", "packages/seo"],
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

  // Workflows: ci.yml (PR check with live PR metadata + master canaries), release-please.yml (App token in master-only env), release.yml (tag publish)
  const ciYml = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
  const repoJob = /^  repo:\n((?:(?:    .*)?\n)+)/m.exec(ciYml)?.[1] ?? "";
  assert.match(repoJob, /permissions:\n\s+contents: read\n\s+pull-requests: read/);
  assert.match(
    repoJob,
    /if: github\.event_name == 'pull_request'\n\s+env:\n\s+PR_NUMBER: \$\{\{ github\.event\.pull_request\.number \}\}\n\s+PR_TITLE: \$\{\{ github\.event\.pull_request\.title \}\}\n\s+PR_BODY: \$\{\{ github\.event\.pull_request\.body \}\}\n\s+GITHUB_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}\n\s+run: node scripts\/release\.mjs check/,
  );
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
