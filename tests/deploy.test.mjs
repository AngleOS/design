// deploy.yml and .github/scripts/oci-bundle.py: Storybook builds on ca-server-2 (ci-priority X64) and pushes a
// content-addressed OCI bundle to the LAN deploy registry; ca-server's deploy-design runner pulls by @sha256: digest
// without checking out the repo, installing node_modules, or running Storybook builds on ca-server's SSD (infra#835).
import assert from "node:assert/strict";
import { execFile as execFileCb } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const deployYmlPath = join(repoRoot, ".github/workflows/deploy.yml");
const ociBundlePath = join(repoRoot, ".github/scripts/oci-bundle.py");
const deployYml = readFileSync(deployYmlPath, "utf8");

/** Extracts the raw text of a top-level job block under `jobs:` in deploy.yml. */
function jobBlock(name) {
  const m = deployYml.match(new RegExp(`^  ${name}:\\n((?:    .*\\n|\\s*\\n)*)`, "m"));
  assert.ok(m, `deploy.yml must define job '${name}'`);
  return m[1];
}

/** Extracts the inline python3 pull script from deploy.yml's deploy job. */
function extractDeployPullPython() {
  const deploy = jobBlock("deploy");
  const m = deploy.match(/python3 - <<'PY'\n([\s\S]*?)\n\s+PY/);
  assert.ok(m, "deploy job must contain inline python3 pull script");
  const lines = m[1].split("\n");
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(indent)).join("\n");
}

/** Minimal in-memory OCI Distribution v1.1 registry stub (like zot's create-only policy). */
async function startRegistryStub({
  refuseFirstTag = false,
  refuseAllTags = false,
  manifestPutStatus = null,
  tamperManifest = false,
  tamperBlob = false,
} = {}) {
  const blobs = new Map();
  const uploads = new Map();
  const manifests = new Map();
  const tags = new Set();
  let uploadSeq = 0;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const blobMatch = url.pathname.match(/^\/v2\/(.+)\/blobs\/(sha256:[0-9a-f]{64})$/);
      const uploadStart = url.pathname.match(/^\/v2\/(.+)\/blobs\/uploads\/$/);
      const uploadPut = url.pathname.match(/^\/v2\/(.+)\/blobs\/uploads\/(\d+)$/);
      const manifestMatch = url.pathname.match(/^\/v2\/(.+)\/manifests\/([^/]+)$/);

      if (blobMatch) {
        const key = `${blobMatch[1]}@${blobMatch[2]}`;
        if (req.method === "HEAD") {
          res.writeHead(blobs.has(key) ? 200 : 404);
          return res.end();
        }
        if (req.method === "GET") {
          if (!blobs.has(key)) {
            res.writeHead(404);
            return res.end("not found");
          }
          let out = blobs.get(key);
          if (tamperBlob) out = Buffer.concat([out, Buffer.from("X")]);
          res.writeHead(200, { "Content-Length": String(out.length) });
          return res.end(out);
        }
      }

      if (uploadStart && req.method === "POST") {
        const id = String(++uploadSeq);
        uploads.set(id, uploadStart[1]);
        res.writeHead(202, { Location: `/v2/${uploadStart[1]}/blobs/uploads/${id}` });
        return res.end();
      }

      if (uploadPut && req.method === "PUT") {
        const digest = url.searchParams.get("digest");
        const got = "sha256:" + createHash("sha256").update(body).digest("hex");
        if (digest !== got) {
          res.writeHead(400);
          return res.end(`digest mismatch: ${digest} vs ${got}`);
        }
        blobs.set(`${uploadPut[1]}@${digest}`, body);
        res.writeHead(201, { "Docker-Content-Digest": digest });
        return res.end();
      }

      if (manifestMatch) {
        const repo = manifestMatch[1];
        const ref = manifestMatch[2];
        if (req.method === "PUT") {
          if (manifestPutStatus !== null) {
            res.writeHead(manifestPutStatus);
            return res.end("registry error");
          }
          if (refuseAllTags || (refuseFirstTag && !ref.endsWith("-r2")) || tags.has(`${repo}:${ref}`)) {
            res.writeHead(403);
            return res.end("tag overwrite forbidden");
          }
          tags.add(`${repo}:${ref}`);
          const digest = "sha256:" + createHash("sha256").update(body).digest("hex");
          manifests.set(`${repo}@${digest}`, body);
          manifests.set(`${repo}:${ref}`, body);
          res.writeHead(201, { "Docker-Content-Digest": digest });
          return res.end();
        }
        if (req.method === "GET") {
          const key = ref.startsWith("sha256:") ? `${repo}@${ref}` : `${repo}:${ref}`;
          if (!manifests.has(key)) {
            res.writeHead(404);
            return res.end("not found");
          }
          let out = manifests.get(key);
          if (tamperManifest) out = Buffer.concat([out, Buffer.from(" ")]);
          res.writeHead(200, { "Content-Type": "application/vnd.oci.image.manifest.v1+json" });
          return res.end(out);
        }
      }

      res.writeHead(404);
      res.end(`unhandled ${req.method} ${url.pathname}`);
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    tags,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("deploy.yml builds Storybook on ca-server-2 (ci-priority X64) and deploys by digest on ca-server", () => {
  const build = jobBlock("build");
  const deploy = jobBlock("deploy");

  assert.match(build, /runs-on:\s*\[self-hosted,\s*ci-priority,\s*Linux,\s*X64\]/);
  assert.match(build, /npm run build-storybook -w @angleos\/ui/);
  assert.match(build, /oci-bundle\.py push/);
  assert.match(build, /--registry http:\/\/192\.168\.0\.80:5004/);
  assert.match(build, /--repo design\/site/);

  assert.match(deploy, /needs:\s*build/);
  assert.match(deploy, /runs-on:\s*\[self-hosted,\s*ca-server,\s*deploy-design\]/);
  assert.match(deploy, /BUNDLE_DIGEST:\s*\$\{\{\s*needs\.build\.outputs\.digest\s*\}\}/);
  assert.match(deploy, /REGISTRY_URL:\s*http:\/\/127\.0\.0\.1:5004/);
  assert.match(deploy, /publish\.sh/);
  assert.match(deploy, /smoke-test\.sh --published/);

  // ca-server's deploy job must not check out, install node_modules, or build Storybook locally.
  assert.doesNotMatch(deploy, /actions\/checkout/);
  assert.doesNotMatch(deploy, /warm-install/);
  assert.doesNotMatch(deploy, /npm ci/);
  assert.doesNotMatch(deploy, /build-storybook/);
});

test("oci-bundle.py push and deploy.yml's real pull script round-trip the static bundle with digest verification", async () => {
  const reg = await startRegistryStub();
  const dir = mkdtempSync(join(tmpdir(), "design-bundle-"));
  try {
    const work = join(dir, "work");
    mkdirSync(join(work, "packages/ui/storybook-static"), { recursive: true });
    mkdirSync(join(work, "packages/brand/dist"), { recursive: true });
    mkdirSync(join(work, "packages/brand/fonts/geist"), { recursive: true });
    writeFileSync(join(work, "packages/ui/storybook-static/index.html"), "<html>storybook</html>");
    writeFileSync(join(work, "packages/ui/storybook-static/build.json"), '{"sha":"deadbeef"}\n');
    writeFileSync(join(work, "packages/brand/dist/index.html"), "<html>Angle Brand</html>");
    writeFileSync(join(work, "packages/brand/fonts/geist/Geist-Regular.woff2"), "fontbytes");

    const ghOut = join(dir, "gh-output");
    const { stdout: rawOut } = await execFile(
      "python3",
      [
        ociBundlePath,
        "push",
        "--registry",
        reg.url,
        "--repo",
        "design/site",
        "--tag",
        "deadbeef1234-99-1",
        "--github-output",
        ghOut,
        "packages/ui/storybook-static",
        "packages/brand/dist",
        "packages/brand/fonts",
      ],
      { cwd: work, encoding: "utf8" },
    );
    const stdout = rawOut.trim();

    assert.match(stdout, /^sha256:[0-9a-f]{64}$/);
    assert.equal(readFileSync(ghOut, "utf8").trim(), `digest=${stdout}`);

    // Execute the exact pull script embedded in .github/workflows/deploy.yml.
    const dest = join(dir, "pulled-site");
    await execFile("python3", ["-c", extractDeployPullPython()], {
      env: { ...process.env, BUNDLE_DIGEST: stdout, BUNDLE_DEST: dest, REGISTRY_URL: reg.url },
      encoding: "utf8",
    });

    assert.equal(readFileSync(join(dest, "packages/ui/storybook-static/index.html"), "utf8"), "<html>storybook</html>");
    assert.equal(readFileSync(join(dest, "packages/ui/storybook-static/build.json"), "utf8"), '{"sha":"deadbeef"}\n');
    assert.equal(readFileSync(join(dest, "packages/brand/dist/index.html"), "utf8"), "<html>Angle Brand</html>");
    assert.equal(readFileSync(join(dest, "packages/brand/fonts/geist/Geist-Regular.woff2"), "utf8"), "fontbytes");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await reg.close();
  }
});

test("oci-bundle.py retries once with -r2 when zot forbids overwriting a tag", async () => {
  const reg = await startRegistryStub({ refuseFirstTag: true });
  const dir = mkdtempSync(join(tmpdir(), "design-retry-"));
  try {
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(join(dir, "dist/index.html"), "ok");
    const { stdout: rawDigest } = await execFile(
      "python3",
      [ociBundlePath, "push", "--registry", reg.url, "--repo", "design/site", "--tag", "abc-1-1", "dist"],
      { cwd: dir, encoding: "utf8" },
    );
    const digest = rawDigest.trim();
    assert.match(digest, /^sha256:[0-9a-f]{64}$/);
    assert.ok(reg.tags.has("design/site:abc-1-1-r2"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await reg.close();
  }
});

test("deploy.yml pull script rejects non-digest refs, tampered manifests, and tampered blobs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "design-tamper-"));
  const pullPy = extractDeployPullPython();
  try {
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(join(dir, "dist/index.html"), "ok");

    // 1. Tag instead of sha256: digest is refused before any network request.
    await assert.rejects(
      () =>
        execFile("python3", ["-c", pullPy], {
          env: { ...process.env, BUNDLE_DIGEST: "latest", BUNDLE_DEST: join(dir, "out1"), REGISTRY_URL: "http://127.0.0.1:1" },
          encoding: "utf8",
        }),
      /invalid bundle digest/,
    );

    // 2. Tampered manifest fails SHA-256 verification.
    const regBadM = await startRegistryStub({ tamperManifest: true });
    try {
      const { stdout: rawDigest } = await execFile(
        "python3",
        [ociBundlePath, "push", "--registry", regBadM.url, "--repo", "design/site", "--tag", "t1", "dist"],
        { cwd: dir, encoding: "utf8" },
      );
      const digest = rawDigest.trim();
      await assert.rejects(
        () =>
          execFile("python3", ["-c", pullPy], {
            env: { ...process.env, BUNDLE_DIGEST: digest, BUNDLE_DEST: join(dir, "out2"), REGISTRY_URL: regBadM.url },
            encoding: "utf8",
          }),
        /manifest digest mismatch/,
      );
    } finally {
      await regBadM.close();
    }

    // 3. Tampered layer blob fails SHA-256 verification.
    const regBadB = await startRegistryStub({ tamperBlob: true });
    try {
      const { stdout: rawDigest } = await execFile(
        "python3",
        [ociBundlePath, "push", "--registry", regBadB.url, "--repo", "design/site", "--tag", "t2", "dist"],
        { cwd: dir, encoding: "utf8" },
      );
      const digest = rawDigest.trim();
      await assert.rejects(
        () =>
          execFile("python3", ["-c", pullPy], {
            env: { ...process.env, BUNDLE_DIGEST: digest, BUNDLE_DEST: join(dir, "out3"), REGISTRY_URL: regBadB.url },
            encoding: "utf8",
          }),
        /layer digest mismatch/,
      );
    } finally {
      await regBadB.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("oci-bundle.py push fails closed on bad inputs, escaping paths, empty dirs, invalid URLs, and registry errors", async () => {
  const reg = await startRegistryStub();
  const dir = mkdtempSync(join(tmpdir(), "design-neg-"));
  const work = join(dir, "work");
  const outside = join(dir, "outside.txt");
  try {
    mkdirSync(join(work, "dist"), { recursive: true });
    mkdirSync(join(work, "empty-dir/nested-empty"), { recursive: true });
    writeFileSync(join(work, "dist/index.html"), "ok");
    writeFileSync(outside, "secret");
    symlinkSync(outside, join(work, "escape-link"));

    const push = (extraArgs, registry = reg.url) =>
      execFile(
        "python3",
        [ociBundlePath, "push", "--registry", registry, "--repo", "design/site", "--tag", "neg-1", ...extraArgs],
        { cwd: work, encoding: "utf8" },
      );

    // Missing input path.
    await assert.rejects(() => push(["does-not-exist"]), /bundle input missing/);
    // Empty string and workspace root '.'.
    await assert.rejects(() => push([""]), /must not be empty/);
    await assert.rejects(() => push(["."]), /must not be workspace root/);
    // Empty input directory (even with nested empty subdirectories).
    await assert.rejects(() => push(["empty-dir"]), /contains no regular files/);
    // One populated input paired with one empty directory still fails closed.
    await assert.rejects(() => push(["dist", "empty-dir"]), /contains no regular files/);
    // Absolute path, '..' traversal, and symlink escaping workspace root.
    await assert.rejects(() => push([outside]), /must be relative inside workspace/);
    await assert.rejects(() => push(["../outside.txt"]), /must be relative inside workspace/);
    await assert.rejects(() => push(["escape-link"]), /is not in the subpath/);
    // Invalid registry URLs (missing hostname, unsupported scheme).
    await assert.rejects(() => push(["dist"], "http:///v2"), /missing hostname/);
    await assert.rejects(() => push(["dist"], "ftp://127.0.0.1:5004"), /unsupported registry scheme/);

    // Exhausted tag retry (both initial tag and -r2 refused with 403).
    const regRefuseAll = await startRegistryStub({ refuseAllTags: true });
    try {
      await assert.rejects(() => push(["dist"], regRefuseAll.url), /manifest PUT failed \(403\)/);
    } finally {
      await regRefuseAll.close();
    }

    // Registry 500 on manifest PUT fails immediately.
    const reg500 = await startRegistryStub({ manifestPutStatus: 500 });
    try {
      await assert.rejects(() => push(["dist"], reg500.url), /manifest PUT failed \(500\)/);
    } finally {
      await reg500.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await reg.close();
  }
});
