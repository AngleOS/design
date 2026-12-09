// End-to-end and unit tests for scripts/release.mjs and the repo's Verdaccio publish configuration (D-007,
// D-20261209-public-registry).
import { test } from "node:test";
import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_REGISTRY,
  buildPublishEnv,
  discoverPackages,
  encodePackageName,
  normalizeRegistryUrl,
  releasePackages,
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

function createFakeGithub({ initialTags = [] } = {}) {
  const releases = new Map();
  for (const tag of initialTags) {
    releases.set(tag, { tag_name: tag, assets: [] });
  }
  const calls = { created: [], uploaded: [] };
  let baseUrl = "";

  const handler = async (req, res) => {
    const u = new URL(req.url, baseUrl);
    if (req.headers.authorization !== "Bearer test-gh-token") {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Bad credentials" }));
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
    calls,
    async start() {
      const srv = await startServer(handler);
      baseUrl = srv.url;
      return srv;
    },
  };
}

function createFakeVerdaccio({ expectedToken = "secret-verdaccio-token", initialPackages = {}, failGetWith } = {}) {
  const store = new Map();
  for (const [name, versions] of Object.entries(initialPackages)) {
    const versionMap = {};
    for (const v of versions) versionMap[v] = { name, version: v };
    store.set(name, { name, versions: versionMap });
  }
  const calls = { gets: [], publishes: [] };

  const handler = async (req, res) => {
    const rawPath = req.url.split("?")[0].replace(/^\/+/, "");
    const pkgName = decodeURIComponent(rawPath);

    if (req.method === "GET") {
      calls.gets.push({ pkgName, auth: req.headers.authorization || null });
      if (failGetWith) {
        res.writeHead(failGetWith, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "injected registry failure" }));
        return;
      }
      if (!store.has(pkgName)) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "no such package available" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(store.get(pkgName)));
      return;
    }

    if (req.method === "PUT") {
      if (req.headers.authorization !== `Bearer ${expectedToken}`) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "authorization required" }));
        return;
      }
      const body = JSON.parse((await readBody(req)).toString("utf8"));
      const existing = store.get(body.name) || { name: body.name, versions: {} };
      const publishedVersions = Object.keys(body.versions || {});
      for (const v of publishedVersions) {
        if (Object.hasOwn(existing.versions, v)) {
          res.writeHead(409, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "cannot publish over the previously published versions" }));
          return;
        }
        existing.versions[v] = body.versions[v];
      }
      store.set(body.name, existing);
      calls.publishes.push({
        name: body.name,
        versions: publishedVersions,
        attachments: Object.keys(body._attachments || {}),
      });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: "created new package" }));
      return;
    }

    res.writeHead(405);
    res.end();
  };

  return {
    store,
    calls,
    start: () => startServer(handler),
  };
}

function createFixtureWorkspace({
  brandVersion = "1.2.0",
  uiVersion = "0.1.0",
  brandPrivate = false,
  registryUrl = DEFAULT_REGISTRY,
  uiPackFails = false,
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), "angleos-fixture-"));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "fixture-root", private: true, workspaces: ["packages/brand", "packages/ui"] }, null, 2),
  );

  const brandDir = join(dir, "packages/brand");
  mkdirSync(brandDir, { recursive: true });
  const brandPkg = {
    name: "@angleos/brand",
    version: brandVersion,
    publishConfig: { registry: registryUrl },
    files: ["index.js"],
  };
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
        publishConfig: { registry: registryUrl },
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

  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("normalizeRegistryUrl and encodePackageName handle scoped names and trailing slashes", () => {
  assert.equal(normalizeRegistryUrl("https://npm.ca-server"), "https://npm.ca-server/");
  assert.equal(normalizeRegistryUrl("https://npm.ca-server/"), "https://npm.ca-server/");
  assert.equal(encodePackageName("@angleos/brand"), "@angleos%2Fbrand");
  assert.equal(encodePackageName("plain-pkg"), "plain-pkg");
  assert.throws(() => normalizeRegistryUrl("file:///tmp/reg"), /Unsupported registry protocol/);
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

test("full release tags both packages on GitHub, with no tarball, publishes them to Verdaccio, then skips idempotently on rerun", async () => {
  const gh = createFakeGithub();
  const verd = createFakeVerdaccio();
  const ghSrv = await gh.start();
  const verdSrv = await verd.start();
  const ws = createFixtureWorkspace({ registryUrl: `${verdSrv.url}/` });

  // Simulate pkg-cache env injected by ci-runner entrypoint.sh
  const prevReg = process.env.npm_config_registry;
  process.env.npm_config_registry = "http://127.0.0.1:1/";
  try {
    const logs = [];
    const first = await releasePackages({
      rootDir: ws.dir,
      githubApiUrl: ghSrv.url,
      repository: "AngleOS/design",
      sha: "abcdef1234567890",
      ghToken: "test-gh-token",
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: (m) => logs.push(m),
    });

    assert.deepEqual(first, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "released", registry: "published" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "released", registry: "published" },
    ]);
    assert.equal(gh.calls.created.length, 2);
    // Consumers install from the public registry; nothing vendors a release asset any more.
    assert.deepEqual(gh.calls.uploaded, []);
    for (const r of gh.calls.created) assert.match(r.body, /@angleos:registry=https:\/\/packages\.anglehq\.net\//);
    assert.equal(verd.calls.publishes.length, 2);
    assert.deepEqual(
      verd.calls.publishes.map((p) => `${p.name}@${p.versions[0]}`),
      ["@angleos/brand@1.2.0", "@angleos/ui@0.1.0"],
    );
    // All metadata GETs to Verdaccio must be anonymous (no Authorization header).
    assert.ok(verd.calls.gets.every((g) => g.auth === null));

    // Second run must be completely idempotent: zero new releases or publishes.
    const second = await releasePackages({
      rootDir: ws.dir,
      githubApiUrl: ghSrv.url,
      repository: "AngleOS/design",
      sha: "abcdef1234567890",
      ghToken: "test-gh-token",
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: () => {},
    });
    assert.deepEqual(second, [
      { name: "@angleos/brand", version: "1.2.0", tag: "brand-v1.2.0", github: "skipped", registry: "skipped" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "skipped", registry: "skipped" },
    ]);
    assert.equal(gh.calls.created.length, 2);
    assert.equal(verd.calls.publishes.length, 2);
  } finally {
    if (prevReg === undefined) delete process.env.npm_config_registry;
    else process.env.npm_config_registry = prevReg;
    ws.cleanup();
    await Promise.all([ghSrv.close(), verdSrv.close()]);
  }
});

test("GitHub Releases and Verdaccio are checked independently (handles existing tags, legacy v* brand tags, and partial state)", async () => {
  // brand has legacy GitHub tag v1.1.0 (not yet on Verdaccio); ui is already on Verdaccio (not yet on GitHub).
  const gh = createFakeGithub({ initialTags: ["v1.1.0"] });
  const verd = createFakeVerdaccio({ initialPackages: { "@angleos/ui": ["0.1.0"] } });
  const ghSrv = await gh.start();
  const verdSrv = await verd.start();
  const ws = createFixtureWorkspace({ brandVersion: "1.1.0", uiVersion: "0.1.0", registryUrl: `${verdSrv.url}/` });

  try {
    const result = await releasePackages({
      rootDir: ws.dir,
      githubApiUrl: ghSrv.url,
      repository: "AngleOS/design",
      sha: "1111111111111111",
      ghToken: "test-gh-token",
      registry: verdSrv.url,
      publishToken: "secret-verdaccio-token",
      log: () => {},
    });

    assert.deepEqual(result, [
      { name: "@angleos/brand", version: "1.1.0", tag: "brand-v1.1.0", github: "skipped", registry: "published" },
      { name: "@angleos/ui", version: "0.1.0", tag: "ui-v0.1.0", github: "released", registry: "skipped" },
    ]);
    assert.deepEqual(
      gh.calls.created.map((r) => r.tag_name),
      ["ui-v0.1.0"],
    );
    assert.deepEqual(
      verd.calls.publishes.map((p) => p.name),
      ["@angleos/brand"],
    );
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), verdSrv.close()]);
  }
});

test("a package that fails to pack gets no GitHub Release; the one before it is published and released", async () => {
  const gh = createFakeGithub();
  const verd = createFakeVerdaccio();
  const ghSrv = await gh.start();
  const verdSrv = await verd.start();
  const ws = createFixtureWorkspace({ registryUrl: `${verdSrv.url}/`, uiPackFails: true });
  try {
    await assert.rejects(
      releasePackages({
        rootDir: ws.dir,
        githubApiUrl: ghSrv.url,
        repository: "AngleOS/design",
        sha: "2222222222222222",
        ghToken: "test-gh-token",
        registry: verdSrv.url,
        publishToken: "secret-verdaccio-token",
        log: () => {},
      }),
      /npm pack/,
    );
    assert.deepEqual(gh.calls.created.map((r) => r.tag_name), ["brand-v1.2.0"]);
    assert.deepEqual(verd.calls.publishes.map((p) => p.name), ["@angleos/brand"]);
  } finally {
    ws.cleanup();
    await Promise.all([ghSrv.close(), verdSrv.close()]);
  }
});

test("fails fast on missing token, private package, registry 500, or invalid auth without leaking secrets", async () => {
  const gh = createFakeGithub();
  const verd = createFakeVerdaccio({ expectedToken: "real-token" });
  const ghSrv = await gh.start();
  const verdSrv = await verd.start();
  const wsPrivate = createFixtureWorkspace({ brandPrivate: true, registryUrl: `${verdSrv.url}/` });
  const wsOk = createFixtureWorkspace({ registryUrl: `${verdSrv.url}/` });

  try {
    await assert.rejects(
      releasePackages({
        rootDir: wsOk.dir,
        githubApiUrl: ghSrv.url,
        repository: "AngleOS/design",
        sha: "deadbeef",
        ghToken: "test-gh-token",
        registry: verdSrv.url,
        publishToken: "",
      }),
      /VERDACCIO_PUBLISH_TOKEN is required/,
    );

    await assert.rejects(
      releasePackages({
        rootDir: wsPrivate.dir,
        githubApiUrl: ghSrv.url,
        repository: "AngleOS/design",
        sha: "deadbeef",
        ghToken: "test-gh-token",
        registry: verdSrv.url,
        publishToken: "real-token",
        log: () => {},
      }),
      /"private": true/,
    );

    const wrongToken = "super-secret-wrong-token-xyz";
    await assert.rejects(
      releasePackages({
        rootDir: wsOk.dir,
        githubApiUrl: ghSrv.url,
        repository: "AngleOS/design",
        sha: "deadbeef",
        ghToken: "test-gh-token",
        registry: verdSrv.url,
        publishToken: wrongToken,
        log: () => {},
      }),
      (err) => {
        assert.match(err.message, /npm publish failed/);
        assert.ok(!err.message.includes(wrongToken), "token must not leak in error output");
        return true;
      },
    );
  } finally {
    wsPrivate.cleanup();
    wsOk.cleanup();
    await Promise.all([ghSrv.close(), verdSrv.close()]);
  }

  // Registry 500 must fail loudly, not be mistaken for 404.
  const gh2 = createFakeGithub();
  const verd500 = createFakeVerdaccio({ failGetWith: 503 });
  const ghSrv2 = await gh2.start();
  const verdSrv500 = await verd500.start();
  const ws2 = createFixtureWorkspace({ registryUrl: `${verdSrv500.url}/` });
  try {
    await assert.rejects(
      releasePackages({
        rootDir: ws2.dir,
        githubApiUrl: ghSrv2.url,
        repository: "AngleOS/design",
        sha: "deadbeef",
        ghToken: "test-gh-token",
        registry: verdSrv500.url,
        publishToken: "real-token",
        log: () => {},
      }),
      /HTTP 503/,
    );
  } finally {
    ws2.cleanup();
    await Promise.all([ghSrv2.close(), verdSrv500.close()]);
  }
});

test("repo packages publish through npm.ca-server, CA cert is valid, and ci.yml wires the release job", () => {
  const packages = discoverPackages(repoRoot);
  assert.deepEqual(
    packages.map((p) => p.name),
    ["@angleos/brand", "@angleos/ui"],
  );
  for (const pkg of packages) {
    assert.equal(pkg.isPrivate, false, `${pkg.name} must not set "private": true`);
    assert.equal(pkg.publishRegistry, DEFAULT_REGISTRY, `${pkg.name} must pin publishConfig.registry to ${DEFAULT_REGISTRY}`);
  }

  // Workspace root must remain private so it can never be published itself.
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  assert.equal(rootPkg.private, true);

  // Local DNS CA public certificate for https://npm.ca-server.
  const caPath = join(repoRoot, ".github/certs/ca-server-localca.crt");
  assert.ok(existsSync(caPath), "Local DNS CA cert must exist");
  const cert = new X509Certificate(readFileSync(caPath));
  assert.match(cert.subject, /CN=Local DNS CA P-384/);
  assert.ok(cert.ca, "certificate must be a CA");

  // Workflow wiring checks.
  const ciYml = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
  assert.match(ciYml, /runs-on:\s*\[self-hosted,\s*ci-light,\s*Linux,\s*X64\]/);
  assert.match(ciYml, /VERDACCIO_PUBLISH_TOKEN:\s*\$\{\{\s*secrets\.VERDACCIO_PUBLISH_TOKEN\s*\}\}/);
  assert.match(ciYml, /VERDACCIO_REGISTRY:\s*https:\/\/npm\.ca-server\//);
  assert.match(ciYml, /NODE_EXTRA_CA_CERTS:\s*\$\{\{\s*github\.workspace\s*\}\}\/\.github\/certs\/ca-server-localca\.crt/);
  assert.match(ciYml, /node scripts\/release\.mjs/);
});
