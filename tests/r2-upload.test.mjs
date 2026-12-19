// Tests for .github/scripts/r2-upload.mjs and .github/workflows/lighthouse.yml's R2 upload / GitHub fallback wiring
// (AngleOS/infra#850, AngleOS/infra#856). Runs against a local fake S3 server on port 0.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { baselineGet, baselineKey, checkName, contentType, main, upload } from "../.github/scripts/r2-upload.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

function startFakeR2({ status = 200 } = {}) {
  const objects = new Map();
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const auth = req.headers.authorization || "";
      requests.push({ method: req.method, url: req.url, auth, contentType: req.headers["content-type"] });
      if (!auth.startsWith("AWS4-HMAC-SHA256 Credential=ak/")) {
        res.writeHead(403);
        return res.end("bad auth");
      }
      if (req.method === "PUT") {
        if (status !== 200) {
          res.writeHead(status);
          return res.end("forced failure");
        }
        objects.set(req.url, { body, contentType: req.headers["content-type"] });
        res.writeHead(200);
        return res.end();
      }
      if (req.method === "GET") {
        const hit = objects.get(req.url);
        if (!hit) {
          res.writeHead(404);
          return res.end("not found");
        }
        res.writeHead(200, { "Content-Type": hit.contentType || "application/octet-stream" });
        return res.end(hit.body);
      }
      res.writeHead(405);
      res.end();
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        endpoint: `http://127.0.0.1:${port}`,
        objects,
        requests,
        close: () => new Promise((ok) => server.close(ok)),
      });
    });
  });
}

test("uploads reports, writes HTML gallery and job summary, and saves/loads default-branch baseline", async () => {
  const r2 = await startFakeR2();
  const dir = mkdtempSync(join(tmpdir(), "r2-upload-"));
  try {
    const reports = join(dir, "reports");
    mkdirSync(reports);
    writeFileSync(join(reports, "summary.json"), JSON.stringify({ ok: true, score: 100 }));
    writeFileSync(join(reports, "root-mobile.html"), "<html>report</html>");
    const summaryFile = join(dir, "step-summary.md");

    const env = {
      ARTIFACT_NAME: "website-lighthouse",
      ARTIFACT_PATH: reports,
      ARTIFACTS_R2_ACCESS_KEY_ID: "ak",
      ARTIFACTS_R2_SECRET_ACCESS_KEY: "sk",
      ARTIFACTS_SIGNING_KEY: "signing-secret",
      ARTIFACTS_ENDPOINT: r2.endpoint,
      ARTIFACTS_BUCKET: "angle-ci-artifacts",
      ARTIFACTS_BASE_URL: "https://artifacts.anglehq.net",
      GITHUB_REPOSITORY: "AngleOS/website",
      GITHUB_RUN_ID: "999",
      GITHUB_RUN_ATTEMPT: "1",
      GITHUB_REF: "refs/heads/master",
      DEFAULT_BRANCH: "master",
      GITHUB_STEP_SUMMARY: summaryFile,
    };

    const res = await upload(env);
    assert.equal(res.uploaded, true);
    assert.equal(res.count, 2);
    assert.equal(res.pageUrl, "https://artifacts.anglehq.net/r7/AngleOS/website/999/1/website-lighthouse.html");

    // Both report files, HTML gallery, and default-branch baseline stored in R2.
    assert.ok(r2.objects.has("/angle-ci-artifacts/r7/AngleOS/website/999/1/website-lighthouse/summary.json"));
    assert.ok(r2.objects.has("/angle-ci-artifacts/r7/AngleOS/website/999/1/website-lighthouse/root-mobile.html"));
    assert.ok(r2.objects.has("/angle-ci-artifacts/r7/AngleOS/website/999/1/website-lighthouse.html"));
    assert.ok(r2.objects.has(`/angle-ci-artifacts/${baselineKey("AngleOS/website", "website-lighthouse")}`));

    const pageHtml = r2.objects.get("/angle-ci-artifacts/r7/AngleOS/website/999/1/website-lighthouse.html").body.toString("utf8");
    assert.match(pageHtml, /https:\/\/artifacts\.anglehq\.net\/s\/r7\/AngleOS\/website\/999\/1\/website-lighthouse\/root-mobile\.html\?exp=\d+&amp;sig=/);

    const summaryMd = readFileSync(summaryFile, "utf8");
    assert.match(summaryMd, /### Artifact `website-lighthouse`/);
    assert.match(summaryMd, /https:\/\/artifacts\.anglehq\.net\/r7\/AngleOS\/website\/999\/1\/website-lighthouse\.html/);

    // Subsequent PR run loads the default-branch baseline from R2.
    const out = join(dir, "baseline.json");
    const loaded = await baselineGet(out, env);
    assert.equal(loaded, true);
    assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), { ok: true, score: 100 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await r2.close();
  }
});

test("PR runs do not overwrite the default-branch baseline, and missing R2 baseline returns false cleanly", async () => {
  const r2 = await startFakeR2();
  const dir = mkdtempSync(join(tmpdir(), "r2-upload-pr-"));
  try {
    const reports = join(dir, "reports");
    mkdirSync(reports);
    writeFileSync(join(reports, "summary.json"), JSON.stringify({ pr: true }));
    const env = {
      ARTIFACT_NAME: "website-lighthouse",
      ARTIFACT_PATH: reports,
      ARTIFACTS_R2_ACCESS_KEY_ID: "ak",
      ARTIFACTS_R2_SECRET_ACCESS_KEY: "sk",
      ARTIFACTS_ENDPOINT: r2.endpoint,
      ARTIFACTS_BUCKET: "angle-ci-artifacts",
      GITHUB_REPOSITORY: "AngleOS/website",
      GITHUB_RUN_ID: "1000",
      GITHUB_RUN_ATTEMPT: "1",
      GITHUB_REF: "refs/pull/42/merge",
      DEFAULT_BRANCH: "master",
    };

    const res = await upload(env);
    assert.equal(res.uploaded, true);
    assert.equal(r2.objects.has(`/angle-ci-artifacts/${baselineKey("AngleOS/website", "website-lighthouse")}`), false);

    const out = join(dir, "baseline.json");
    assert.equal(await baselineGet(out, env), false);
    assert.equal(existsSync(out), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await r2.close();
  }
});

test("storage errors (HTTP 403) warn and return uploaded: false without throwing", async () => {
  const r2 = await startFakeR2({ status: 403 });
  const dir = mkdtempSync(join(tmpdir(), "r2-upload-err-"));
  try {
    const reports = join(dir, "reports");
    mkdirSync(reports);
    writeFileSync(join(reports, "summary.json"), "{}");
    const res = await upload({
      ARTIFACT_NAME: "website-lighthouse",
      ARTIFACT_PATH: reports,
      ARTIFACTS_R2_ACCESS_KEY_ID: "ak",
      ARTIFACTS_R2_SECRET_ACCESS_KEY: "sk",
      ARTIFACTS_ENDPOINT: r2.endpoint,
      ARTIFACTS_BUCKET: "angle-ci-artifacts",
      GITHUB_REPOSITORY: "AngleOS/website",
      GITHUB_RUN_ID: "1001",
      GITHUB_RUN_ATTEMPT: "1",
    });
    assert.deepEqual(res, { uploaded: false, count: 0 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await r2.close();
  }
});

test("fails loudly on invalid CLI commands, bad artifact names, and ignores prototype keys in contentType", async () => {
  await assert.rejects(() => main(["bogus"]), /unknown command/);
  await assert.rejects(() => main(["baseline-get"]), /unknown command/);
  await assert.rejects(() => main(["upload", "extra"]), /unknown command/);
  assert.throws(() => checkName(""), /empty/);
  assert.throws(() => checkName("../escape"), /contains/);
  assert.throws(() => checkName(".."), /ARTIFACT_NAME/);
  // Prototype keys must not leak Function values from Object.prototype.
  assert.equal(contentType("file.toString"), "application/octet-stream");
  assert.equal(contentType("file.constructor"), "application/octet-stream");
});

test("lighthouse.yml declares optional R2 secrets, gates steps via step output (not secrets in if:), and keeps GitHub fallback", () => {
  const wf = readFileSync(join(repoRoot, ".github/workflows/lighthouse.yml"), "utf8");
  for (const secret of ["ARTIFACTS_R2_ACCESS_KEY_ID", "ARTIFACTS_R2_SECRET_ACCESS_KEY", "ARTIFACTS_SIGNING_KEY"]) {
    assert.match(wf, new RegExp(`^\\s+${secret}:`, "m"), `lighthouse.yml missing optional secret ${secret}`);
  }
  // GitHub Actions rejects `secrets.*` inside `if:` expressions.
  for (const line of wf.split("\n")) {
    if (/^\s*if:/.test(line)) {
      assert.doesNotMatch(line, /\bsecrets\./, `if: must not reference secrets directly: ${line}`);
    }
  }
  assert.match(wf, /steps\.r2\.outputs\.enabled == 'true'/);
  assert.match(wf, /steps\.r2\.outputs\.enabled != 'true'/);
  assert.match(wf, /r2-upload\.mjs" upload/);
  assert.match(wf, /actions\/upload-artifact@[0-9a-f]{40}/);
});
