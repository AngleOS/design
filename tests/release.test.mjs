// End-to-end and unit tests for scripts/release.mjs and the repo's release wiring (D-20261209-npmjs-releases): real
// `npm pack` and `npm publish` against fake npmjs, Verdaccio and GitHub servers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPublishEnv,
  canaryVersion,
  checkChanges,
  dependencyOrder,
  discoverPackages,
  encodePackageName,
  nextFreeVersions,
  normalizeRegistryUrl,
  parseChangeFile,
  publishToVerdaccio,
  releaseManifest,
  releaseToNpm,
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

// `masterTip`: master has moved on to that commit, changing workflow files, so GitHub refuses the job's token a tag on
// any other commit, as it does a GITHUB_TOKEN, which can't have the `workflows` permission. `refuseTags`: it refuses
// every tag, as for a token without `contents: write`.
function createFakeGithub({ initialTags = [], masterTip, refuseTags = false } = {}) {
  const releases = new Map();
  for (const tag of initialTags) {
    releases.set(tag, { tag_name: tag, assets: [] });
  }
  const refs = new Map();
  const calls = { created: [], uploaded: [], tagged: [] };
  let baseUrl = "";

  const handler = async (req, res) => {
    const u = new URL(req.url, baseUrl);
    if (req.headers.authorization !== "Bearer test-gh-token") {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Bad credentials" }));
      return;
    }

    if (req.method === "POST" && u.pathname === "/repos/AngleOS/design/git/refs") {
      const { ref, sha } = JSON.parse((await readBody(req)).toString("utf8"));
      if (refuseTags || (masterTip && sha !== masterTip)) {
        // GitHub's own body for this refusal (design run 48685434824).
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Resource not accessible by integration", documentation_url: "https://docs.github.com/rest/git/refs#create-a-reference", status: "403" }));
        return;
      }
      if (refs.has(ref)) {
        res.writeHead(422, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Reference already exists" }));
        return;
      }
      refs.set(ref, sha);
      calls.tagged.push(ref.replace(/^refs\/tags\//, ""));
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ref, object: { sha, type: "commit" } }));
      return;
    }
    if (req.method === "GET" && u.pathname === "/repos/AngleOS/design") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ full_name: "AngleOS/design", default_branch: "master" }));
      return;
    }
    if (req.method === "GET" && u.pathname === "/repos/AngleOS/design/git/ref/heads/master") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ref: "refs/heads/master", object: { sha: masterTip ?? "0".repeat(40), type: "commit" } }));
      return;
    }
    const refMatch = u.pathname.match(/^\/repos\/AngleOS\/design\/git\/ref\/(tags\/.+)$/);
    if (req.method === "GET" && refMatch) {
      const ref = `refs/${decodeURIComponent(refMatch[1])}`;
      res.writeHead(refs.has(ref) ? 200 : 404, { "Content-Type": "application/json" });
      res.end(JSON.stringify(refs.has(ref) ? { ref, object: { sha: refs.get(ref), type: "commit" } } : { message: "Not Found" }));
      return;
    }

    const tagMatch = u.pathname.match(/^\/repos\/AngleOS\/design\/releases\/tags\/(.+)$/);
    if (req.method === "GET" && tagMatch) {
      const tag = decodeURIComponent(tagMatch[1]);
      if (releases.has(tag)) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(releases.get(tag)));
      } else {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Not Found" }));
      }
      return;
    }

    if (req.method === "POST" && u.pathname === "/repos/AngleOS/design/releases") {
      const payload = JSON.parse((await readBody(req)).toString("utf8"));
      if (releases.has(payload.tag_name)) {
        res.writeHead(422, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "already_exists" }));
        return;
      }
      const entry = {
        ...payload,
        upload_url: `${baseUrl}/uploads/${encodeURIComponent(payload.tag_name)}{?name,label}`,
        assets: [],
      };
      releases.set(payload.tag_name, entry);
      calls.created.push(payload);
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify(entry));
      return;
    }

    const uploadMatch = u.pathname.match(/^\/uploads\/(.+)$/);
    if (req.method === "POST" && uploadMatch) {
      const tag = decodeURIComponent(uploadMatch[1]);
      const name = u.searchParams.get("name");
      const bytes = await readBody(req);
      const rel = releases.get(tag);
      rel.assets.push({ name, size: bytes.length, contentType: req.headers["content-type"] });
      calls.uploaded.push({ tag, name, bytes });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ name, size: bytes.length }));
      return;
    }

    res.writeHead(404);
    res.end();
  };

  return {
    releases,
    refs,
    calls,
    async start() {
      const srv = await startServer(handler);
      baseUrl = srv.url;
      return srv;
    },
  };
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
      // npm names the tarball after this registry; serve it from wherever the fake listens.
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
    /** A version document with no tarball, for lookups only. */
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
      // The fixture ignores the host's git config: tag.gpgsign=true would make `git tag` ask for a message.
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

/** A two-package workspace in its own git repository, one commit. */
function createFixtureWorkspace({ brandVersion = "1.2.0", uiVersion = "0.1.0", brandPrivate = false, uiPackFails = false } = {}) {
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
            : "node -e \"require('fs').mkdirSync('dist',{recursive:true}); require('fs').writeFileSync('dist/index.js','export const ui = 1;\\n'); console.log('prepack banner noise');\"",
        },
      },
      null,
      2,
    ),
  );
  writeFileSync(join(dir, ".gitignore"), "dist/\n");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "init");

  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** npmjs once the owner has published each package's first version by hand (design#92), so trusted publishing works. */
function seedFirstPublish(npm, { brand = "1.0.0", ui = "0.0.1" } = {}) {
  if (brand) npm.seed("@angleos/brand", brand);
  if (ui) npm.seed("@angleos/ui", ui);
}

const npmOpts = (gh, npm, extra = {}) => ({
  githubApiUrl: gh.url,
  repository: "AngleOS/design",
  sha: "", // the fixture's HEAD, never the runner's GITHUB_SHA
  ghToken: "test-gh-token",
  registry: npm.url,
  registries: [npm.url],
  authToken: "secret-token",
  provenance: false, // npm makes provenance only inside GitHub Actions; CI passes --provenance
  minNpmVersion: null,
  verifyAttempts: 3,
  verifyDelayMs: 10,
  githubOutput: "", // never the runner's GITHUB_OUTPUT
  log: () => {},
  ...extra,
});

test("normalizeRegistryUrl and encodePackageName handle scoped names and trailing slashes", () => {
  assert.equal(normalizeRegistryUrl("https://npm.ca-server"), "https://npm.ca-server/");
  assert.equal(normalizeRegistryUrl("https://npm.ca-server/"), "https://npm.ca-server/");
  assert.equal(encodePackageName("@angleos/brand"), "@angleos%2Fbrand");
  assert.equal(encodePackageName("plain-pkg"), "plain-pkg");
  assert.throws(() => normalizeRegistryUrl("file:///tmp/reg"), /Unsupported registry protocol/);
});

test("canaryVersion is the next patch's prerelease, stamped with the commit time, valid for any sha", () => {
  const time = Date.parse("2026-12-09T15:30:07Z") / 1000;
  assert.equal(canaryVersion("0.12.1", { sha: "1a2b3c4d5e6f", time }), "0.12.2-canary.20261209153007.g1a2b3c4");
  // An all-digit sha with a leading zero would be an invalid numeric identifier without the `g`.
  assert.equal(canaryVersion("1.10.9", { sha: "0123456789", time }), "1.10.10-canary.20261209153007.g0123456");
  assert.throws(() => canaryVersion("1.0.0-rc.1", { sha: "abc", time }), /not a plain/);
});

test("buildPublishEnv strips runner-injected pkg-cache npm_config_registry", () => {
  const env = buildPublishEnv({
    baseEnv: {
      PATH: "/usr/bin",
      npm_config_registry: "http://172.18.0.2:4873/",
      NPM_CONFIG_REGISTRY: "http://172.18.0.2:4873/",
      "npm_config_@angleos:registry": "http://172.18.0.2:4873/",
      npm_config_userconfig: "/tmp/other",
      NODE_EXTRA_CA_CERTS: "/tmp/ca.crt",
    },
    npmrcPath: "/tmp/run/.npmrc",
    token: "tok-123",
  });
  assert.equal(env.npm_config_registry, undefined);
  assert.equal(env.NPM_CONFIG_REGISTRY, undefined);
  assert.equal(env["npm_config_@angleos:registry"], undefined);
  assert.equal(env.npm_config_userconfig, "/tmp/run/.npmrc");
  assert.equal(env.VERDACCIO_PUBLISH_TOKEN, "tok-123");
  assert.equal(env.NODE_EXTRA_CA_CERTS, "/tmp/ca.crt");
});

test("releaseToNpm publishes both packages publicly to npm, releases them on GitHub with no tarball, then skips on rerun", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  // The self-hosted runners inject a pkg-cache registry; the publish must not follow it.
  const prevReg = process.env.npm_config_registry;
  process.env.npm_config_registry = "http://127.0.0.1:1/";
  try {
    const first = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(first, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "released", npm: "published" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "released", npm: "published" },
    ]);
    assert.deepEqual(
      npm.calls.publishes.map((p) => [`${p.name}@${p.version}`, p.access, p.distTags]),
      [
        ["@angleos/brand@1.2.0", "public", { latest: "1.2.0" }],
        ["@angleos/ui@0.1.0", "public", { latest: "0.1.0" }],
      ],
    );
    assert.deepEqual(gh.calls.uploaded, []);
    for (const r of gh.calls.created) assert.match(r.body, /on npm: https:\/\/www\.npmjs\.com\/package\/@angleos\/\w+\/v\/[\d.]+\. Install it with `npm install @angleos\/\w+@[\d.]+`/);
    assert.ok(npm.calls.gets.every((g) => g.auth === null), "lookups are anonymous");

    const second = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(second.map((r) => [r.github, r.npm]), [["skipped", "skipped"], ["skipped", "skipped"]]);
    assert.equal(npm.calls.publishes.length, 2);
    assert.equal(gh.calls.created.length, 2);
  } finally {
    if (prevReg === undefined) delete process.env.npm_config_registry;
    else process.env.npm_config_registry = prevReg;
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm checks GitHub and npm independently (legacy v* brand tags, partial state)", async () => {
  // brand has the legacy GitHub tag v1.1.0 but isn't on npm; ui is on npm but not on GitHub.
  const gh = createFakeGithub({ initialTags: ["v1.1.0"] });
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  npm.seed("@angleos/ui", "0.1.0");
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace({ brandVersion: "1.1.0" });
  try {
    const result = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(result, [
      { name: "@angleos/brand", version: "1.1.0", tag: "brand-v1.1.0", github: "skipped", npm: "published" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "released", npm: "skipped" },
    ]);
    assert.deepEqual(gh.calls.created.map((r) => r.tag_name), ["ui-v0.1.0"]);
    assert.deepEqual(npm.calls.publishes.map((p) => p.name), ["@angleos/brand"]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm takes a publish conflict after a stale lookup as already published, and still releases on GitHub", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  npm.seed("@angleos/brand", "1.2.0");
  npm.seed("@angleos/ui", "0.1.0");
  npm.makeStale(1); // brand's lookup says 404; npm then refuses the publish as a duplicate
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  try {
    const result = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(result.map((r) => [r.npm, r.github]), [["skipped", "released"], ["skipped", "released"]]);
    assert.equal(npm.calls.publishes.length, 0);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm: a package that fails to pack gets no GitHub Release; the one before it is published and released", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  seedFirstPublish(npm);
  const ws = createFixtureWorkspace({ uiPackFails: true });
  try {
    await assert.rejects(releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) }), /npm pack/);
    assert.deepEqual(gh.calls.created.map((r) => r.tag_name), ["brand-v1.2.0"]);
    assert.deepEqual(npm.calls.publishes.map((p) => p.name), ["@angleos/brand"]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm tags and publishes nothing when master has moved on with a workflow change, and says so in GITHUB_OUTPUT", async () => {
  const masterTip = "8268f818d4b9e120d1b9a655f01754f6761001da";
  const gh = createFakeGithub({ masterTip });
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  const outDir = mkdtempSync(join(tmpdir(), "release-output-"));
  const githubOutput = join(outDir, "output");
  writeFileSync(githubOutput, "");
  const logs = [];
  try {
    const result = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), githubOutput, log: (m) => logs.push(m) });
    assert.deepEqual(result, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "superseded", npm: "skipped" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "superseded", npm: "skipped" },
    ]);
    assert.deepEqual(gh.calls.tagged, []);
    assert.deepEqual(gh.calls.created, []);
    assert.deepEqual(npm.calls.publishes, []);
    assert.equal(readFileSync(githubOutput, "utf8"), "superseded=true\n");
    assert.match(logs.join("\n"), /master has moved on to 8268f81.*8268f81's own run releases/s);
    // Nor in the checkout: the next run numbers these releases afresh.
    assert.throws(() => execFileSync("git", ["rev-parse", "--verify", "-q", "refs/tags/brand-v1.2.0"], { cwd: ws.dir }));
  } finally {
    ws.cleanup();
    rmSync(outDir, { recursive: true, force: true });
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm fails on a 403 for the commit master is at: that's a real permissions problem", async () => {
  const ws = createFixtureWorkspace();
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ws.dir, encoding: "utf8" }).trim();
  const gh = createFakeGithub({ masterTip: head, refuseTags: true });
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  try {
    await assert.rejects(
      releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) }),
      /Failed to tag brand-v1\.2\.0 on GitHub: HTTP 403 — .*Resource not accessible by integration/,
    );
    assert.deepEqual(npm.calls.publishes, []);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm fails before publishing on an npm too old for trusted publishing, a private package, a checkout other than GITHUB_SHA, or a registry error", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const npm503 = createFakeRegistry({ failGetWith: 503 });
  seedFirstPublish(npm);
  const [ghSrv, npmSrv, npm503Srv] = await Promise.all([gh.start(), npm.start(), npm503.start()]);
  const ws = createFixtureWorkspace();
  const wsPrivate = createFixtureWorkspace({ brandPrivate: true });
  try {
    await assert.rejects(
      releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), minNpmVersion: "999.0.0" }),
      /can't publish by trusted publishing; it needs npm >= 999\.0\.0/,
    );
    await assert.rejects(releaseToNpm({ rootDir: wsPrivate.dir, ...npmOpts(ghSrv, npmSrv) }), /"private": true/);
    // The job tags and publishes HEAD, so a checkout of another commit than the run's GITHUB_SHA fails.
    const runnerSha = process.env.GITHUB_SHA;
    process.env.GITHUB_SHA = "0975a904f66a76d462544ee65e13340d449add3e";
    try {
      await assert.rejects(
        releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), sha: undefined }),
        /GITHUB_SHA is 0975a904f66a76d462544ee65e13340d449add3e, but the checkout is at [0-9a-f]{40}/,
      );
    } finally {
      if (runnerSha === undefined) delete process.env.GITHUB_SHA;
      else process.env.GITHUB_SHA = runnerSha;
    }
    // A 5xx must fail loudly, not pass for a 404.
    await assert.rejects(releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npm503Srv) }), /HTTP 503/);
    assert.equal(npm.calls.publishes.length, 0);
    assert.equal(gh.calls.created.length, 0);
  } finally {
    ws.cleanup();
    wsPrivate.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close(), npm503Srv.close()]);
  }
});

/** Writes `files` ({ path: content }) into the fixture, or sets a package's version ({ "packages/ui": "0.2.0" }), and
 * commits. */
function commitFiles(dir, files, versions = {}) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  for (const [pkgDir, version] of Object.entries(versions)) editManifest(dir, pkgDir, (m) => ({ ...m, version }));
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", Object.keys({ ...files, ...versions }).join(" ") || "manifest");
}

function editManifest(dir, pkgDir, edit) {
  const pkgJson = join(dir, pkgDir, "package.json");
  writeFileSync(pkgJson, JSON.stringify(edit(JSON.parse(readFileSync(pkgJson, "utf8"))), null, 2));
}

test("nextFreeVersions steps above the highest taken version, ignoring prereleases", () => {
  assert.deepEqual(nextFreeVersions(["0.12.0", "0.13.0", "0.9.9", "0.13.1-canary.20261209.gabc1234"]), {
    patch: "0.13.1",
    minor: "0.14.0",
    major: "1.0.0",
  });
  assert.deepEqual(nextFreeVersions([]), { patch: "0.0.1", minor: "0.1.0", major: "1.0.0" });
});

const PACKAGES = [
  { pkg: "brand", name: "@angleos/brand" },
  { pkg: "ui", name: "@angleos/ui" },
];

test("parseChangeFile reads one `<package>: <level>` line per package, a blank line, then the summary", () => {
  const parse = (text) => parseChangeFile(text, { file: ".changes/x.md", packages: PACKAGES });
  const one = parse("ui: minor\n\nInput presets for autofill.\n");
  assert.deepEqual([...one.bumps], [["ui", "minor"]]);
  assert.equal(one.summary, "Input presets for autofill.");
  // Both packages, a package name, CRLF line ends; the larger level wins for a package named twice.
  const two = parse("@angleos/brand: patch\r\nui: patch\r\nui: major\r\n\r\nA fix and a break.\r\n");
  assert.deepEqual([...two.bumps], [["brand", "patch"], ["ui", "major"]]);
  assert.throws(() => parse("web: minor\n\nx\n"), /\.changes\/x\.md: line 1 is "web: minor"; .*a package of brand, ui/);
  assert.throws(() => parse("ui: feature\n\nx\n"), /line 1 is "ui: feature"; each line before the blank line is "<package>: patch\|minor\|major"/);
  assert.throws(() => parse("ui: minor\n"), /no summary/);
  assert.throws(() => parse("\nJust a summary.\n"), /the first line is "<package>: patch\|minor\|major"/);
});

test("checkChanges fails a source change with no change file for its package, showing the file to add", async () => {
  const ws = createFixtureWorkspace({ uiVersion: "0.13.0" });
  const opts = { rootDir: ws.dir, base: "base", branch: "agent/issue-153", log: () => {} };
  try {
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, dependencies: { clsx: "^2.1.1" }, devDependencies: { vitest: "4.0.0" } }));
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 1;\n", ".changes/README.md": "# Change files\n" });
    // Real release tags, as master has them; the check needs none of them.
    git(ws.dir, "tag", "ui-v0.13.0");
    git(ws.dir, "tag", "v1.2.0");
    git(ws.dir, "branch", "base");

    // No package source: the repo's docs, a package's tests and stories, .changes/README.md.
    commitFiles(ws.dir, {
      "README.md": "# fixture\n",
      "packages/ui/tests/index.test.mjs": "// test\n",
      "packages/ui/src/index.test.tsx": "// test\n",
      "packages/ui/src/index.stories.tsx": "// story\n",
      "packages/ui/.storybook/preview.tsx": "// preview\n",
      "packages/ui/vitest.config.ts": "// config\n",
      ".changes/README.md": "# Change files, edited\n",
    });
    await checkChanges(opts);

    // The weekly Dependabot PR: devDependencies, and a new range for a dependency ui already has.
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, dependencies: { clsx: "^2.2.0" }, devDependencies: { vitest: "4.1.0" } }));
    commitFiles(ws.dir, {});
    await checkChanges(opts);

    // A new dependency ships in the manifest.
    editManifest(ws.dir, "packages/ui", (m) => ({ ...m, dependencies: { ...m.dependencies, cmdk: "^1.1.1" } }));
    commitFiles(ws.dir, {});
    await assert.rejects(checkChanges(opts), /edits packages\/ui \(packages\/ui\/package\.json\) but adds no change file for ui/);
    git(ws.dir, "reset", "-q", "--hard", "HEAD~1");

    // design#90 and design#99: a source change that would ship in no release.
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 2;\n" });
    await assert.rejects(checkChanges(opts), (err) => {
      assert.match(err.message, /^This change edits packages\/ui \(packages\/ui\/src\/index\.ts\) but adds no change file for ui, so it would ship in no release: add \.changes\/agent-issue-153\.md:\n\n    ui: minor\n\n    What changed, in one line, for the release note\.\n\nTake patch for a fix, minor for a feature, major for a breaking change/);
      assert.doesNotMatch(err.message, /brand/, "brand's source is unchanged");
      return true;
    });

    // A change file for the other package doesn't cover it.
    commitFiles(ws.dir, { ".changes/agent-issue-153.md": "brand: patch\n\nA brand fix.\n" });
    await assert.rejects(checkChanges(opts), /adds no change file for ui/);
    commitFiles(ws.dir, { ".changes/agent-issue-153.md": "brand: patch\nui: minor\n\nA brand fix and a ui feature.\n" });
    await checkChanges(opts);

    // A change file that doesn't parse fails, whatever it covers.
    commitFiles(ws.dir, { ".changes/typo.md": "ui: feature\n\nOops.\n" });
    await assert.rejects(checkChanges(opts), /\.changes\/typo\.md: line 1 is "ui: feature"/);
    git(ws.dir, "reset", "-q", "--hard", "HEAD~1");

    // A version edited by hand fails, change file or not: the release job numbers it at merge.
    commitFiles(ws.dir, {}, { "packages/ui": "0.14.0" });
    await assert.rejects(checkChanges(opts), (err) => {
      assert.match(err.message, /^packages\/ui\/package\.json: version is 0\.14\.0 here and 0\.13\.0 on base\. Don't edit version: .*Put it back to 0\.13\.0\.$/);
      return true;
    });
  } finally {
    ws.cleanup();
  }
});

test("checkChanges: editing a change file master already has doesn't cover a new source change", async () => {
  const ws = createFixtureWorkspace();
  const opts = { rootDir: ws.dir, base: "base", branch: "", log: () => {} };
  try {
    commitFiles(ws.dir, { ".changes/older.md": "ui: patch\n\nAn older fix.\n" });
    git(ws.dir, "branch", "base");
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 3;\n", ".changes/older.md": "ui: minor\n\nAn older fix, reworded.\n" });
    await assert.rejects(checkChanges(opts), /add \.changes\/<your-branch>\.md:/);
  } finally {
    ws.cleanup();
  }
});

test("two ui PRs with their own change files merge one after the other with no conflict, and master releases both as one version", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const verdPublic = createFakeRegistry();
  seedFirstPublish(npm, { brand: null }); // brand is still awaiting its first npm publish (design#92)
  npm.seed("@angleos/ui", "0.21.0");
  const [ghSrv, npmSrv, verdPublicSrv] = await Promise.all([gh.start(), npm.start(), verdPublic.start()]);
  const ws = createFixtureWorkspace({ uiVersion: "0.21.0" });
  const opts = (extra = {}) => ({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), registries: [npmSrv.url, verdPublicSrv.url], ...extra });
  try {
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const a = 0;\nexport const b = 0;\n" });
    git(ws.dir, "tag", "ui-v0.21.0");
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "branch", "-M", "master");

    // Two PRs from the same master, each changing ui's source and adding a change file named for its branch.
    const pr = (branch, files) => {
      git(ws.dir, "checkout", "-q", "-b", branch, "master");
      commitFiles(ws.dir, files);
      git(ws.dir, "checkout", "-q", "master");
    };
    pr("agent/issue-1", { "packages/ui/src/a.ts": "export const a = 1;\n", ".changes/agent-issue-1.md": "ui: patch\n\nA fixed.\n" });
    pr("agent/issue-2", { "packages/ui/src/b.ts": "export const b = 2;\n", ".changes/agent-issue-2.md": "ui: minor\n\nB added.\n" });
    for (const branch of ["agent/issue-1", "agent/issue-2"]) {
      git(ws.dir, "checkout", "-q", branch);
      await checkChanges({ rootDir: ws.dir, base: "master", branch, log: () => {} });
    }
    git(ws.dir, "checkout", "-q", "master");

    // Squash-merge #1, as GitHub does; #2 then still merges cleanly (git exits non-zero on a conflict) and passes.
    git(ws.dir, "merge", "-q", "--squash", "agent/issue-1");
    git(ws.dir, "commit", "-qm", "#1");
    assert.equal(git(ws.dir, "merge-tree", "--write-tree", "master", "agent/issue-2").split("\n").length, 1, "no conflict");
    git(ws.dir, "checkout", "-q", "--detach", "master");
    git(ws.dir, "merge", "-q", "--no-edit", "agent/issue-2");
    await checkChanges({ rootDir: ws.dir, base: "master", branch: "agent/issue-2", log: () => {} });
    git(ws.dir, "checkout", "-q", "master");
    git(ws.dir, "merge", "-q", "--squash", "agent/issue-2");
    git(ws.dir, "commit", "-qm", "#2");

    // Master's release (one run for both, as when a queued run supersedes the one between): minor wins, 0.22.0.
    const head = git(ws.dir, "rev-parse", "HEAD");
    const first = await releaseToNpm(opts());
    assert.deepEqual(first, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "skipped", npm: "awaiting-first-publish" },
      { name: "@angleos/ui", version: "0.22.0", tag: "ui-v0.22.0", github: "released", npm: "published" },
    ]);
    assert.deepEqual(gh.calls.tagged, ["ui-v0.22.0"]);
    assert.equal(gh.refs.get("refs/tags/ui-v0.22.0"), head);
    assert.equal(git(ws.dir, "rev-parse", "ui-v0.22.0^{commit}"), head, "tagged in the checkout too");
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/ui@0.22.0"]);
    assert.equal(npm.store.get("@angleos/ui").versions["0.22.0"].version, "0.22.0", "packed at the tag's version");
    assert.equal(JSON.parse(readFileSync(join(ws.dir, "packages/ui/package.json"), "utf8")).version, "0.21.0", "package.json is left alone");
    assert.match(gh.calls.created[0].body, /npm install @angleos\/ui@0\.22\.0`\.\n\n- A fixed\.\n- B added\.$/);

    // A rerun finds its own tag and has nothing left to do.
    const again = await releaseToNpm(opts());
    assert.deepEqual(again.map((r) => [r.version, r.npm, r.github]), [["1.2.0", "awaiting-first-publish", "skipped"], ["0.22.0", "skipped", "skipped"]]);
    assert.equal(gh.calls.tagged.length, 1);

    // The next change file counts from ui-v0.22.0, above any version a registry already has.
    verdPublic.seed("@angleos/ui", "0.22.1");
    commitFiles(ws.dir, { "packages/ui/src/a.ts": "export const a = 3;\n", ".changes/agent-issue-3.md": "ui: patch\n\nA fixed again.\n" });
    const third = await releaseToNpm(opts());
    assert.equal(third[1].version, "0.22.2");
    assert.match(gh.calls.created.at(-1).body, /\n\n- A fixed again\.$/, "the note lists only the change files since the last tag");
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close(), verdPublicSrv.close()]);
  }
});

test("releaseToNpm fails a package whose source changed since its tag with no change file, and still releases the rest", async () => {
  const gh = createFakeGithub({ initialTags: ["ui-v0.1.0"] });
  const npm = createFakeRegistry();
  npm.seed("@angleos/brand", "1.1.0"); // past its first npm publish (design#92)
  npm.seed("@angleos/ui", "0.1.0");
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  try {
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 1;\n" });
    git(ws.dir, "tag", "ui-v0.1.0");
    // A rerun, or a later commit that changes only the package's tests, finds the tagged source and skips.
    commitFiles(ws.dir, { "packages/ui/tests/index.test.mjs": "// test\n" });
    const first = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(first.map((r) => [r.tag, r.npm, r.github]), [
      ["brand-v1.2.0", "published", "released"],
      ["ui-v0.1.0", "skipped", "skipped"],
    ]);

    // design#90 on master: ui's source changes with no change file; brand's change file still releases it.
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 2;\n", ".changes/brand-fix.md": "brand: minor\n\nBrand feature.\n" });
    const tagged = git(ws.dir, "rev-parse", "--short=7", "ui-v0.1.0");
    await assert.rejects(
      releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) }),
      new RegExp(`ui-v0\\.1\\.0 was released from ${tagged}, but packages/ui has changed since \\(packages/ui/src/index\\.ts\\) with no change file for ui, so those changes are in no release\\. Open a PR to add \\.changes/<your-branch>\\.md:\\n\\n    ui: minor`),
    );
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/brand@1.2.0", "@angleos/brand@1.3.0"]);
    assert.deepEqual(gh.calls.created.map((r) => r.tag_name), ["brand-v1.2.0", "brand-v1.3.0"]);

    // The fix is a change file: the next commit releases ui's changes as 0.1.1.
    commitFiles(ws.dir, { ".changes/ui-fix.md": "ui: patch\n\nThe ui change.\n" });
    const fixed = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(fixed.map((r) => [r.tag, r.npm]), [["brand-v1.3.0", "skipped"], ["ui-v0.1.1", "published"]]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("releaseToNpm takes over from versions set by hand before design#153: it tags the last one, then counts change files from it", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const verdPublic = createFakeRegistry();
  seedFirstPublish(npm, { brand: null, ui: null }); // master today: neither package is on npm yet
  // Verdaccio has the hand-set releases; tags stopped at ui-v0.13.0 when the npm step began skipping (design#92).
  verdPublic.seed("@angleos/ui", "0.19.0");
  verdPublic.seed("@angleos/ui", "0.21.0");
  verdPublic.seed("@angleos/brand", "1.12.3");
  const [ghSrv, npmSrv, verdPublicSrv] = await Promise.all([gh.start(), npm.start(), verdPublic.start()]);
  const ws = createFixtureWorkspace({ uiVersion: "0.13.0", brandVersion: "1.10.4" });
  const opts = { rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), registries: [npmSrv.url, verdPublicSrv.url] };
  try {
    git(ws.dir, "tag", "ui-v0.13.0");
    git(ws.dir, "tag", "brand-v1.10.4");
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 21;\n" }, { "packages/ui": "0.21.0", "packages/brand": "1.12.3" });
    const setBy = git(ws.dir, "rev-parse", "HEAD");
    commitFiles(ws.dir, { "packages/ui/src/index.stories.tsx": "// story\n", "scripts/release.mjs": "// design#153\n" });

    const first = await releaseToNpm(opts);
    assert.deepEqual(first.map((r) => [r.tag, r.npm]), [["brand-v1.12.3", "awaiting-first-publish"], ["ui-v0.21.0", "awaiting-first-publish"]]);
    assert.deepEqual(gh.calls.tagged, ["brand-v1.12.3", "ui-v0.21.0"]);
    assert.notEqual(git(ws.dir, "rev-parse", "ui-v0.21.0"), setBy, "tagged where it was released from: this run's commit");

    // The first change file after the switch: a minor above 0.21.0.
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 22;\n", ".changes/first.md": "ui: minor\n\nThe first numbered at merge.\n" });
    const second = await releaseToNpm(opts);
    assert.deepEqual(second.map((r) => r.tag), ["brand-v1.12.3", "ui-v0.22.0"]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close(), verdPublicSrv.close()]);
  }
});

const verdaccioOpts = (verd, npm, extra = {}) => ({
  registry: verd.url,
  publishToken: "secret-verdaccio-token",
  npmRegistry: npm.url,
  log: () => {},
  ...extra,
});

test("releaseManifest names each workspace sibling at ^ its release; dependencyOrder puts a package after the siblings it needs", () => {
  const manifest = {
    name: "@angleos/email",
    version: "0.1.0",
    dependencies: { "@angleos/ui": "^0.21.0", "react-email": "^6.11.19" },
    peerDependencies: { react: ">=19" },
    devDependencies: { "@angleos/brand": "^1.4.0" },
  };
  const siblings = new Map([["@angleos/ui", "0.22.0"], ["@angleos/brand", "1.12.4"], ["@angleos/email", "0.1.0"]]);
  assert.deepEqual(releaseManifest(manifest, { version: "0.1.1", siblings }), {
    ...manifest,
    version: "0.1.1",
    dependencies: { "@angleos/ui": "^0.22.0", "react-email": "^6.11.19" },
    peerDependencies: { react: ">=19" },
  });

  const dir = mkdtempSync(join(tmpdir(), "angleos-order-"));
  try {
    const pkg = (name, dependencies = {}) => {
      const pkgDir = join(dir, name);
      mkdirSync(pkgDir, { recursive: true });
      writeFileSync(join(pkgDir, "package.json"), JSON.stringify({ name: `@angleos/${name}`, version: "1.0.0", dependencies }));
      return { pkg: name, name: `@angleos/${name}`, dir: pkgDir };
    };
    const [brand, email, ui] = [pkg("brand"), pkg("email", { "@angleos/ui": "^0.21.0", "@angleos/brand": "^1.0.0" }), pkg("ui")];
    assert.deepEqual(dependencyOrder([brand, email, ui]).map((p) => p.pkg), ["brand", "ui", "email"]);
    const loop = pkg("ui", { "@angleos/email": "^0.1.0" });
    assert.throws(() => dependencyOrder([brand, email, loop]), /@angleos\/email -> @angleos\/ui -> @angleos\/email: packages can't depend on each other in a cycle/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a package that needs a sibling at runtime is published after it, naming the sibling's new release", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  try {
    // brand stands in for @angleos/email (design#156): the workspace range names ui's workspace copy, 0.1.0.
    editManifest(ws.dir, "packages/brand", (m) => ({ ...m, dependencies: { "@angleos/ui": "^0.1.0" } }));
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 1;\n" });
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "tag", "ui-v0.1.0");
    // One PR adds a ui export and the brand code that needs it, with a change file for each.
    commitFiles(ws.dir, {
      "packages/ui/src/index.ts": "export const ui = 1;\nexport const email = 1;\n",
      "packages/brand/index.js": "export const brand = true;\nexport { email } from \"@angleos/ui\";\n",
      ".changes/agent-email.md": "brand: minor\nui: minor\n\nEmails.\n",
    });
    const released = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(released.map((r) => r.tag), ["ui-v0.2.0", "brand-v1.3.0"]);
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/ui@0.2.0", "@angleos/brand@1.3.0"]);
    assert.deepEqual(npm.store.get("@angleos/brand").versions["1.3.0"].dependencies, { "@angleos/ui": "^0.2.0" });
    // The workspace keeps its own manifests.
    assert.equal(git(ws.dir, "status", "--porcelain"), "");
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("a rerun of an older master run, after a newer one released, does nothing; a HEAD off master's line fails", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  try {
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "tag", "ui-v0.1.0");
    const base = git(ws.dir, "rev-parse", "HEAD").trim();
    commitFiles(ws.dir, { "packages/ui/src/a.ts": "export const a = 1;\n", ".changes/agent-a.md": "ui: patch\n\nA fixed.\n" });
    const older = git(ws.dir, "rev-parse", "HEAD").trim();
    commitFiles(ws.dir, { "packages/ui/src/b.ts": "export const b = 1;\n", ".changes/agent-b.md": "ui: minor\n\nB added.\n" });
    // The run for `older` was superseded; the newer one releases both change files as one version.
    assert.deepEqual((await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) })).map((r) => r.tag), ["brand-v1.2.0", "ui-v0.2.0"]);

    git(ws.dir, "checkout", "-q", older);
    const logs = [];
    const rerun = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), log: (m) => logs.push(m) });
    assert.deepEqual(rerun.map((r) => [r.tag, r.npm]), [["brand-v1.2.0", "skipped"], ["ui-v0.2.0", "skipped"]]);
    assert.ok(logs.some((m) => /@angleos\/ui: HEAD is older than ui-v0\.2\.0 \([0-9a-f]{7}\), which released its changes; nothing to do/.test(m)), logs.join("\n"));
    assert.deepEqual(gh.calls.tagged, ["ui-v0.2.0"]);
    assert.deepEqual(npm.calls.publishes.map((p) => `${p.name}@${p.version}`), ["@angleos/brand@1.2.0", "@angleos/ui@0.2.0"]);

    git(ws.dir, "checkout", "-q", base);
    commitFiles(ws.dir, { "packages/ui/src/c.ts": "export const c = 1;\n", ".changes/agent-c.md": "ui: patch\n\nC fixed.\n" });
    await assert.rejects(
      releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) }),
      /ui-v0\.2\.0 is at [0-9a-f]{7}, which isn't in HEAD's history or after it: release from master/,
    );
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("publishToVerdaccio mirrors npm's own tarball, publishes a canary per changed package, then skips on rerun", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const verd = createFakeRegistry({ expectedToken: "secret-verdaccio-token" });
  seedFirstPublish(npm);
  const [ghSrv, npmSrv, verdSrv] = await Promise.all([gh.start(), npm.start(), verd.start()]);
  const ws = createFixtureWorkspace();
  const prevReg = process.env.npm_config_registry;
  process.env.npm_config_registry = "http://127.0.0.1:1/";
  try {
    await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    // The checkout's brand now packs to different bytes: the mirror must still carry what npm serves.
    writeFileSync(join(ws.dir, "packages/brand/index.js"), "export const brand = 'changed';\n");

    const first = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(first, [
      { name: "@angleos/brand", version: "1.2.0", mirror: "published", canary: "1.2.1-canary.20261209153007.g" + git(ws.dir, "rev-parse", "--short=7", "HEAD"), canaryStatus: "published" },
      { name: "@angleos/ui", version: "0.1.0", mirror: "published", canary: "0.1.1-canary.20261209153007.g" + git(ws.dir, "rev-parse", "--short=7", "HEAD"), canaryStatus: "published" },
    ]);
    for (const [name, version] of [["@angleos/brand", "1.2.0"], ["@angleos/ui", "0.1.0"]]) {
      assert.ok(npm.integrity(name, version));
      assert.equal(verd.integrity(name, version), npm.integrity(name, version), `${name}@${version} mirrors npm's tarball`);
    }
    assert.deepEqual(
      verd.calls.publishes.map((p) => [p.name, p.distTags]),
      [
        ["@angleos/brand", { latest: "1.2.0" }],
        ["@angleos/brand", { canary: first[0].canary }],
        ["@angleos/ui", { latest: "0.1.0" }],
        ["@angleos/ui", { canary: first[1].canary }],
      ],
    );
    // The canary is packed at its own version, and the checkout's package.json is left as it was.
    assert.equal(verd.store.get("@angleos/ui").versions[first[1].canary].version, first[1].canary);
    assert.equal(JSON.parse(readFileSync(join(ws.dir, "packages/ui/package.json"), "utf8")).version, "0.1.0");
    assert.ok(verd.calls.gets.every((g) => g.auth === null), "lookups are anonymous");

    const again = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(again.map((r) => [r.mirror, r.canaryStatus]), [["skipped", "skipped"], ["skipped", "skipped"]]);
    assert.equal(verd.calls.publishes.length, 4);

    // A commit that changes only ui makes a new ui canary; brand's stays.
    git(ws.dir, "checkout", "--", "packages/brand/index.js");
    writeFileSync(join(ws.dir, "packages/ui/README.md"), "ui\n");
    git(ws.dir, "add", "-A");
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "ui"], {
      cwd: ws.dir,
      env: { ...process.env, GIT_COMMITTER_DATE: "2026-12-10T08:00:00Z" },
    });
    const third = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(third.map((r) => r.canaryStatus), ["skipped", "published"]);
    assert.match(third[1].canary, /^0\.1\.1-canary\.20261210080000\.g[0-9a-f]{7}$/);
  } finally {
    if (prevReg === undefined) delete process.env.npm_config_registry;
    else process.env.npm_config_registry = prevReg;
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close(), verdSrv.close()]);
  }
});

test("publishToVerdaccio fails on a missing token, a release npm doesn't have yet, or a wrong token without leaking it", async () => {
  const npm = createFakeRegistry();
  seedFirstPublish(npm);
  const verd = createFakeRegistry({ expectedToken: "real-token" });
  const [npmSrv, verdSrv] = await Promise.all([npm.start(), verd.start()]);
  const ws = createFixtureWorkspace();
  try {
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv), publishToken: "" }),
      /VERDACCIO_PUBLISH_TOKEN is required/,
    );
    // The npm job numbers and tags each release; this job never does.
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv), publishToken: "real-token" }),
      /@angleos\/brand: brand-v1\.2\.0 isn't tagged yet; the release job numbers and tags it first/,
    );
    git(ws.dir, "tag", "brand-v1.2.0");
    git(ws.dir, "tag", "ui-v0.1.0");
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv), publishToken: "real-token" }),
      /@angleos\/brand@1\.2\.0 isn't on .*: the npm release job publishes it first/,
    );
    // With the releases already on Verdaccio, the canary publish is the first write.
    verd.seed("@angleos/brand", "1.2.0");
    const wrongToken = "super-secret-wrong-token-xyz";
    await assert.rejects(
      publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv), publishToken: wrongToken }),
      (err) => {
        assert.match(err.message, /npm publish failed/);
        assert.ok(!err.message.includes(wrongToken), "token must not leak in error output");
        return true;
      },
    );
    assert.equal(verd.calls.publishes.length, 0);
  } finally {
    ws.cleanup();
    await Promise.all([npmSrv.close(), verdSrv.close()]);
  }
});

test("releaseToNpm skips a package npm has no version of yet (the owner's first publish), and publishes it once there is one", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  seedFirstPublish(npm, { brand: null }); // ui is on npm; brand's first publish hasn't happened
  const [ghSrv, npmSrv] = await Promise.all([gh.start(), npm.start()]);
  const ws = createFixtureWorkspace();
  const logs = [];
  try {
    const first = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv), log: (m) => logs.push(m) });
    assert.deepEqual(first, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "skipped", npm: "awaiting-first-publish" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "released", npm: "published" },
    ]);
    assert.deepEqual(npm.calls.publishes.map((p) => p.name), ["@angleos/ui"]);
    assert.deepEqual(gh.calls.created.map((r) => r.tag_name), ["ui-v0.1.0"], "no release note points at a version npm lacks");
    assert.ok(logs.some((m) => /@angleos\/brand@1\.2\.0: skipped, .*design#92/.test(m)), logs.join("\n"));

    // The owner publishes brand's first version by hand; the next run takes the npm path with nothing to revert.
    npm.seed("@angleos/brand", "1.1.0");
    const second = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(second.map((r) => [r.name, r.npm, r.github]), [
      ["@angleos/brand", "published", "released"],
      ["@angleos/ui", "skipped", "skipped"],
    ]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close()]);
  }
});

test("before a package's first npm publish, publishToVerdaccio publishes its release from the workspace, then mirrors npm once it's there", async () => {
  const gh = createFakeGithub();
  const npm = createFakeRegistry();
  const verd = createFakeRegistry({ expectedToken: "secret-verdaccio-token" });
  const [ghSrv, npmSrv, verdSrv] = await Promise.all([gh.start(), npm.start(), verd.start()]);
  const ws = createFixtureWorkspace();
  const prevReg = process.env.npm_config_registry;
  process.env.npm_config_registry = "http://127.0.0.1:1/";
  try {
    // ci.yml order: the npm job first (it skips both packages), then this one.
    const released = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(released.map((r) => r.npm), ["awaiting-first-publish", "awaiting-first-publish"]);

    const first = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(first.map((r) => [r.name, r.mirror, r.canaryStatus]), [
      ["@angleos/brand", "published-from-workspace", "published"],
      ["@angleos/ui", "published-from-workspace", "published"],
    ]);
    assert.deepEqual(
      verd.calls.publishes.map((p) => [p.name, p.version, p.distTags]),
      [
        ["@angleos/brand", "1.2.0", { latest: "1.2.0" }],
        ["@angleos/brand", first[0].canary, { canary: first[0].canary }],
        ["@angleos/ui", "0.1.0", { latest: "0.1.0" }],
        ["@angleos/ui", first[1].canary, { canary: first[1].canary }],
      ],
    );
    assert.equal(npm.calls.publishes.length, 0);

    // A new ui release on master before the owner's step: it reaches Verdaccio the same way, packed at its tag's version.
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 2;\n", ".changes/ui-feature.md": "ui: minor\n\nA feature.\n" });
    assert.deepEqual((await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) })).map((r) => r.tag), ["brand-v1.2.0", "ui-v0.2.0"]);
    const second = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(second.map((r) => [r.version, r.mirror]), [["1.2.0", "skipped"], ["0.2.0", "published-from-workspace"]]);
    assert.equal(verd.store.get("@angleos/ui")["dist-tags"].latest, "0.2.0");
    assert.equal(verd.store.get("@angleos/ui").versions["0.2.0"].version, "0.2.0");
    assert.match(second[1].canary, /^0\.2\.1-canary\./);

    // Once the owner has published ui and a later version is released on npm, Verdaccio mirrors npm's tarball again.
    npm.seed("@angleos/ui", "0.2.0");
    commitFiles(ws.dir, { "packages/ui/src/index.ts": "export const ui = 3;\n", ".changes/ui-feature-2.md": "ui: minor\n\nAnother feature.\n" });
    const third = await releaseToNpm({ rootDir: ws.dir, ...npmOpts(ghSrv, npmSrv) });
    assert.deepEqual(third.map((r) => r.npm), ["awaiting-first-publish", "published"]);
    const fourth = await publishToVerdaccio({ rootDir: ws.dir, ...verdaccioOpts(verdSrv, npmSrv) });
    assert.deepEqual(fourth.map((r) => [r.version, r.mirror]), [["1.2.0", "skipped"], ["0.3.0", "published"]]);
    assert.equal(verd.integrity("@angleos/ui", "0.3.0"), npm.integrity("@angleos/ui", "0.3.0"));
  } finally {
    if (prevReg === undefined) delete process.env.npm_config_registry;
    else process.env.npm_config_registry = prevReg;
    ws.cleanup();
    await Promise.all([ghSrv.close(), npmSrv.close(), verdSrv.close()]);
  }
});

test("packages publish publicly to npm, and ci.yml wires trusted publishing and the Verdaccio job", () => {
  const packages = discoverPackages(repoRoot);
  assert.deepEqual(packages.map((p) => p.name), ["@angleos/brand", "@angleos/email", "@angleos/ui"]);
  for (const pkg of packages) {
    assert.equal(pkg.isPrivate, false, `${pkg.name} must not set "private": true`);
    // No publishConfig.registry: it would override the --registry each job passes.
    assert.deepEqual(pkg.publishConfig, { access: "public" }, `${pkg.name}: publishConfig is { access: "public" }`);
    // npm rejects a provenance publish (E422) unless repository.url names the repo the workflow ran in.
    const manifest = JSON.parse(readFileSync(join(repoRoot, "packages", pkg.pkg, "package.json"), "utf8"));
    assert.deepEqual(
      manifest.repository,
      { type: "git", url: "git+https://github.com/AngleOS/design.git", directory: `packages/${pkg.pkg}` },
      `${pkg.name}: repository names AngleOS/design`,
    );
  }
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  assert.equal(rootPkg.private, true, "the workspace root is never published");

  // Local DNS CA public certificate for https://npm.ca-server.
  const caPath = join(repoRoot, ".github/certs/ca-server-localca.crt");
  assert.ok(existsSync(caPath), "Local DNS CA cert must exist");
  const cert = new X509Certificate(readFileSync(caPath));
  assert.match(cert.subject, /CN=Local DNS CA P-384/);
  assert.ok(cert.ca, "certificate must be a CA");

  const ciYml = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
  const job = (name) => {
    const m = new RegExp(`^  ${name}:\\n((?:(?:    .*)?\\n)+)`, "m").exec(ciYml);
    assert.ok(m, `ci.yml has a ${name} job`);
    return m[1];
  };
  const repo = job("repo");
  assert.match(repo, /fetch-depth: 0/, "the check reads master and the release tags");
  assert.match(repo, /if: github\.event_name == 'pull_request'\n\s+run: node scripts\/release\.mjs check/);
  const release = job("release");
  assert.match(release, /fetch-depth: 0/, "the npm step compares each package with its release tag");
  assert.match(release, /runs-on: ubuntu-latest/, "npm takes provenance only from a GitHub-hosted runner");
  assert.match(release, /id-token: write/);
  assert.match(release, /node-version: 24/, "npm >= 11.5.1 for trusted publishing");
  assert.match(release, /node scripts\/release\.mjs npm/);
  assert.doesNotMatch(release, /NPM_TOKEN|NODE_AUTH_TOKEN|secrets\./, "no stored npm token");
  const verdaccio = job("verdaccio");
  assert.match(verdaccio, /needs: \[release\]/);
  assert.match(verdaccio, /runs-on:\s*\[self-hosted,\s*ca-server,\s*deploy-design\]/, "ca-server's deploy runner reaches npm.ca-server; the CI VMs don't, and the Mac is optional (infra#625)");
  assert.match(verdaccio, /fetch-depth: 0/);
  assert.match(verdaccio, /VERDACCIO_PUBLISH_TOKEN:\s*\$\{\{\s*secrets\.VERDACCIO_PUBLISH_TOKEN\s*\}\}/);
  assert.match(verdaccio, /VERDACCIO_REGISTRY:\s*https:\/\/npm\.ca-server\//);
  assert.match(verdaccio, /NODE_EXTRA_CA_CERTS:\s*\$\{\{\s*github\.workspace\s*\}\}\/\.github\/certs\/ca-server-localca\.crt/);
  assert.match(verdaccio, /node scripts\/release\.mjs verdaccio/);
});
