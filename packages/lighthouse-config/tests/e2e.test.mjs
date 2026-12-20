// End-to-end fixture tests running real Lighthouse 13.9 against local fixture pages (design#233).
// Proves Acceptance Criterion 1: a fast page with no /llms.txt and no /.well-known/ard.json scores Agentic Browsing 100
// in Lighthouse yet fails our explicit agent-readiness assertions; an unannotated <form> fails WebMCP form coverage;
// and a compliant page (including an `app` preset `noindex` page) passes both mobile and desktop runs and writes
// reports + summary with deltas.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runGate } from "../src/index.mjs";

const VALID_LLMS_TXT = `# Fixture Site

> Fast local fixture site for Lighthouse gate end-to-end verification.

## Pages

- [Home](/): Main page of the fixture site.
`;

const VALID_ARD_JSON = JSON.stringify(
  {
    specVersion: "0.91",
    entries: [
      {
        identifier: "urn:air:example.com:fixture:organization",
        displayName: "Fixture Co",
        type: "application/ld+json",
        data: {
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Fixture Co",
          url: "https://example.com/",
        },
        representativeQueries: [
          "What does Fixture Co provide?",
          "Where is the fixture site documentation?",
        ],
      },
    ],
  },
  null,
  2,
);

function fastHtml({ extraHead = "", body = "<h1>Fixture</h1><p>Fast minimal page for Lighthouse testing.</p>" } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Fixture Site</title>
  <meta name="description" content="Fast minimal page for Lighthouse gate verification.">
  <link rel="icon" href="data:,">
  ${extraHead}
</head>
<body>
  <main>${body}</main>
</body>
</html>
`;
}

function withTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "lh-e2e-"));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("fast fixture page with no llms.txt and no ARD scores Agentic Browsing 100 yet fails agent-readiness assertions", async () => {
  await withTmp(async (dir) => {
    const siteDir = join(dir, "site");
    const outDir = join(dir, "out");
    mkdirSync(siteDir, { recursive: true });
    writeFileSync(join(siteDir, "index.html"), fastHtml());

    const result = await runGate({
      serveDir: siteDir,
      urls: ["/"],
      preset: "site",
      blocking: true,
      runs: 3,
      outputDir: outDir,
      log: () => {},
    });

    const row = result.summary.urls[0];
    // Lighthouse itself reports Agentic Browsing 100 because missing llms.txt and ARD are "Not applicable".
    assert.equal(row.mobile.categories["agentic-browsing"], 1, "Lighthouse mobile Agentic Browsing should be 100");
    assert.equal(row.desktop.categories["agentic-browsing"], 1, "Lighthouse desktop Agentic Browsing should be 100");
    assert.ok(row.mobile.categories.performance >= 0.95, `expected fast mobile perf, got ${row.mobile.categories.performance}`);
    assert.equal(row.desktop.categories.performance, 1, `expected fast desktop perf, got ${row.desktop.categories.performance}`);

    // Explicit agent-readiness assertions must catch both missing files and fail the blocking gate.
    assert.equal(result.passed, false);
    assert.equal(result.exitCode, 1);
    const failureIds = new Set(row.mobile.failures.map((f) => f.id));
    assert.ok(failureIds.has("agent-readiness:llms-txt"), `expected llms-txt failure, got ${[...failureIds]}`);
    assert.ok(failureIds.has("agent-readiness:ard-schema"), `expected ard-schema failure, got ${[...failureIds]}`);

    // Artifacts and summary files are written regardless of failure.
    assert.ok(existsSync(join(outDir, "root-mobile.json")));
    assert.ok(existsSync(join(outDir, "root-mobile.html")));
    assert.ok(existsSync(join(outDir, "root-desktop.json")));
    assert.ok(existsSync(join(outDir, "root-desktop.html")));
    assert.ok(existsSync(join(outDir, "summary.json")));
    assert.ok(existsSync(join(outDir, "summary.md")));
  });
});

test("fixture page with unannotated <form> fails WebMCP form coverage even when llms.txt and ARD pass", async () => {
  await withTmp(async (dir) => {
    const siteDir = join(dir, "site");
    const outDir = join(dir, "out");
    mkdirSync(join(siteDir, ".well-known"), { recursive: true });
    writeFileSync(join(siteDir, "llms.txt"), VALID_LLMS_TXT);
    writeFileSync(join(siteDir, ".well-known", "ard.json"), VALID_ARD_JSON);
    writeFileSync(
      join(siteDir, "index.html"),
      fastHtml({
        extraHead: '<link rel="ard" href="/.well-known/ard.json">',
        body: '<h1>Contact</h1><form action="/send"><label for="msg">Message</label><input id="msg" name="msg"><button type="submit">Send</button></form>',
      }),
    );

    const result = await runGate({
      serveDir: siteDir,
      urls: ["/"],
      preset: "site",
      blocking: false, // report-only: exits 0 even though passed === false
      formFactors: ["mobile"],
      runs: 1,
      outputDir: outDir,
      log: () => {},
    });

    const row = result.summary.urls[0];
    assert.equal(row.agentReadiness.checks.llmsTxt.status, "pass");
    assert.equal(row.agentReadiness.checks.ard.status, "pass");
    assert.equal(row.agentReadiness.checks.webMcpForms.status, "fail");
    assert.equal(result.passed, false);
    assert.equal(result.exitCode, 0, "report-only mode must exit 0");
  });
});

test("compliant fixture page with annotated <form> and noindex passes under app preset and renders baseline deltas", async () => {
  await withTmp(async (dir) => {
    const siteDir = join(dir, "site");
    const out1 = join(dir, "out1");
    const out2 = join(dir, "out2");
    mkdirSync(join(siteDir, ".well-known"), { recursive: true });
    writeFileSync(join(siteDir, "llms.txt"), VALID_LLMS_TXT);
    writeFileSync(join(siteDir, ".well-known", "ard.json"), VALID_ARD_JSON);
    writeFileSync(
      join(siteDir, "index.html"),
      fastHtml({
        extraHead: '<meta name="robots" content="noindex"><link rel="ard" href="/.well-known/ard.json">',
        body:
          '<h1>Sign in</h1><form action="/sign-in" toolname="sign_in" tooldescription="Request a sign-in link by email.">' +
          '<label for="email">Email</label><input id="email" name="email" type="email" required toolparamdescription="Email address">' +
          '<button type="submit">Continue</button></form>',
      }),
    );

    const run1 = await runGate({
      serveDir: siteDir,
      urls: ["/"],
      preset: "app",
      blocking: true,
      runs: 3,
      outputDir: out1,
      log: () => {},
    });

    assert.equal(run1.passed, true, `expected pass, failures: ${JSON.stringify(run1.summary.urls[0].mobile.failures)}`);
    assert.equal(run1.exitCode, 0);
    assert.equal(run1.summary.urls[0].mobile.categories.seo, 1, "app preset skips is-crawlable for deliberate noindex");
    assert.equal(run1.summary.urls[0].desktop.categories.seo, 1);
    assert.equal(run1.summary.urls[0].agentReadiness.checks.webMcpForms.status, "pass");

    const run2 = await runGate({
      serveDir: siteDir,
      urls: ["/"],
      preset: "app",
      blocking: true,
      runs: 1,
      outputDir: out2,
      baselinePath: join(out1, "summary.json"),
      log: () => {},
    });

    const md = readFileSync(join(out2, "summary.md"), "utf8");
    assert.match(md, /Delta vs /);
    assert.match(md, /### Scores and Core Web Vitals \(M \/ D\)/);
    assert.match(md, /### Agent readiness/);
  });
});

test("origin probes honor Chrome --host-resolver-rules and --ignore-certificate-errors, and serveCommand waits on absolute urls", async () => {
  await withTmp(async (dir) => {
    const siteDir = join(dir, "site");
    const outDir = join(dir, "out");
    mkdirSync(join(siteDir, ".well-known"), { recursive: true });
    writeFileSync(join(siteDir, "llms.txt"), VALID_LLMS_TXT);
    writeFileSync(join(siteDir, ".well-known", "ard.json"), VALID_ARD_JSON);
    writeFileSync(
      join(siteDir, "index.html"),
      fastHtml({ extraHead: '<link rel="ard" href="/.well-known/ard.json">' }),
    );

    // Self-signed HTTPS server on 127.0.0.1 reached via an unresolvable hostname (`fixture.ca-server`) mapped only in
    // Chrome via --host-resolver-rules + --ignore-certificate-errors (the exact tailnet/proxy recipe in the README).
    const { execFileSync } = await import("node:child_process");
    const keyFile = join(dir, "key.pem");
    const certFile = join(dir, "cert.pem");
    execFileSync("openssl", [
      "req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", keyFile, "-out", certFile, "-days", "1",
      "-subj", "/CN=fixture.ca-server",
      "-addext", "subjectAltName=DNS:fixture.ca-server",
    ], { stdio: "ignore" });

    const { createServer: createHttpsServer } = await import("node:https");
    const httpsServer = createHttpsServer(
      { key: readFileSync(keyFile), cert: readFileSync(certFile) },
      (req, res) => {
        // Send repeated Link and Set-Cookie headers (joined by \n in CDP resource.headers) to verify header handling.
        const multiHeaders = {
          link: ['</.well-known/ard.json>; rel="ard"', '</llms.txt>; rel="alternate"'],
          "set-cookie": ["a=1; Path=/", "b=2; Path=/"],
        };
        if (req.url === "/llms.txt") {
          return res.writeHead(200, { ...multiHeaders, "content-type": "text/markdown; charset=utf-8" }).end(VALID_LLMS_TXT);
        }
        if (req.url === "/.well-known/ard.json") {
          return res.writeHead(200, { ...multiHeaders, "content-type": "application/json" }).end(VALID_ARD_JSON);
        }
        if (req.url === "/") {
          return res.writeHead(200, { ...multiHeaders, "content-type": "text/html; charset=utf-8" }).end(readFileSync(join(siteDir, "index.html")));
        }
        res.writeHead(404).end("not found");
      },
    ).listen(0, "127.0.0.1");
    await new Promise((r) => httpsServer.once("listening", r));
    const httpsPort = httpsServer.address().port;

    // Allow a small CPU-jitter margin on desktop performance here since this test verifies CDP headers/TLS/DNS and
    // serveCommand readiness rather than host CPU speed (the default 1.0 budget is tested in the compliant fixture test).
    const perfToleranceConfig = join(dir, "perf-tolerance.json");
    writeFileSync(perfToleranceConfig, JSON.stringify({ budgets: { desktop: { categories: { performance: 0.9 } } } }));

    try {
      const result = await runGate({
        urls: [`https://fixture.ca-server:${httpsPort}/`],
        preset: "site",
        configPath: perfToleranceConfig,
        blocking: true,
        formFactors: ["desktop"],
        runs: 2,
        extraChromeFlags: [
          "--host-resolver-rules=MAP fixture.ca-server 127.0.0.1",
          "--ignore-certificate-errors",
        ],
        outputDir: outDir,
        log: () => {},
      });

      const row = result.summary.urls[0];
      assert.equal(row.agentReadiness.checks.llmsTxt.status, "pass", JSON.stringify(row.agentReadiness.checks));
      assert.equal(row.agentReadiness.checks.ard.status, "pass", JSON.stringify(row.agentReadiness.checks));
      assert.equal(result.passed, true, JSON.stringify(row.desktop.failures));
      assert.equal(result.exitCode, 0);
    } finally {
      await new Promise((r) => httpsServer.close(r));
    }

    // Delayed HTTP server started via serveCommand with ONLY an absolute URL (no baseUrl, no readyUrl, no readyPattern):
    // proves runGate derives the readiness probe target from urls[0] instead of racing ECONNREFUSED.
    const { createServer } = await import("node:http");
    const probe = createServer().listen(0, "127.0.0.1");
    await new Promise((r) => probe.once("listening", r));
    const { port } = probe.address();
    await new Promise((r) => probe.close(r));

    const binPath = new URL("../bin/lighthouse.mjs", import.meta.url).pathname;
    const serveCommand = `sleep 0.4 && node ${JSON.stringify(binPath)} serve ${JSON.stringify(siteDir)} --port ${port}`;
    const outDir2 = join(dir, "out2");
    const result2 = await runGate({
      serveCommand,
      urls: [`http://127.0.0.1:${port}/`],
      preset: "site",
      configPath: perfToleranceConfig,
      blocking: true,
      formFactors: ["desktop"],
      runs: 2,
      outputDir: outDir2,
      log: () => {},
    });
    assert.equal(result2.passed, true, JSON.stringify(result2.summary.urls[0].desktop.failures));
    assert.equal(result2.exitCode, 0);
  });
});

