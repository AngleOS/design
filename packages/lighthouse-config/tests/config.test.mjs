// Unit tests for @angleos/lighthouse-config: presets, URL resolution, HTTP agent probes, assertions and summary deltas.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildChromeLaunchArgs,
  buildLighthouseConfig,
  buildSummary,
  CATEGORIES,
  cpuSlowdown,
  DEFAULT_CHROME_FLAGS,
  evaluateAgentReadiness,
  evaluateLhr,
  extractWebMcpTools,
  formatSummaryMarkdown,
  getPreset,
  parseHeadersFile,
  probeOriginAgentFiles,
  resolveUrls,
  runGate,
  splitChromeFlags,
  startServeCommand,
  urlKey,
} from "../src/index.mjs";

function makePassingLhr({
  perf = 1,
  a11y = 1,
  bp = 1,
  seo = 1,
  agentic = 1,
  lcp = 900,
  cls = 0,
  tbt = 10,
  llmsAudit = { score: 1, scoreDisplayMode: "binary" },
  ardAudit = { score: 1, scoreDisplayMode: "binary" },
  formCoverage = { score: 1, scoreDisplayMode: "notApplicable" },
  registeredTools = { score: 1, scoreDisplayMode: "informative" },
  schemaValidity = { score: 1, scoreDisplayMode: "notApplicable" },
  extraAudits = {},
} = {}) {
  return {
    environment: { benchmarkIndex: 2400 },
    configSettings: { throttling: { cpuSlowdownMultiplier: 4 } },
    categories: {
      performance: { score: perf },
      accessibility: { score: a11y },
      "best-practices": { score: bp },
      seo: { score: seo },
      "agentic-browsing": { score: agentic },
    },
    audits: {
      "largest-contentful-paint": { numericValue: lcp },
      "cumulative-layout-shift": { numericValue: cls },
      "total-blocking-time": { numericValue: tbt },
      "llms-txt": llmsAudit,
      "ard-schema": ardAudit,
      "webmcp-form-coverage": formCoverage,
      "webmcp-registered-tools": registeredTools,
      "webmcp-schema-validity": schemaValidity,
      "network-dependency-tree-insight": { score: 1, scoreDisplayMode: "numeric" },
      "render-blocking-insight": { score: 1, numericValue: 0, numericUnit: "millisecond" },
      "cache-insight": { score: 1, numericValue: 0, numericUnit: "byte" },
      "image-delivery-insight": { score: 1, numericValue: 0, numericUnit: "byte" },
      "legacy-javascript-insight": { score: 1, numericValue: 0, numericUnit: "byte" },
      "unused-javascript": { score: 1, numericValue: 0, numericUnit: "byte" },
      ...extraAudits,
    },
  };
}

const okProbe = {
  origin: "https://example.com",
  llmsTxt: { url: "https://example.com/llms.txt", ok: true, status: 200, contentType: "text/markdown", reason: "200 non-HTML" },
  ard: { url: "https://example.com/.well-known/ard.json", ok: true, status: 200, contentType: "application/json", reason: "200 JSON" },
};

test("presets set mobile 0.95 / desktop 1.0 budgets and app skips is-crawlable", () => {
  const site = getPreset("site");
  const docs = getPreset("docs");
  const app = getPreset("app");

  assert.deepEqual(site.categories, CATEGORIES);
  assert.equal(site.budgets.mobile.categories.performance, 0.95);
  assert.equal(site.budgets.desktop.categories.performance, 1);
  assert.equal(site.budgets.mobile.metrics["largest-contentful-paint"], 2000);
  assert.equal(site.budgets.mobile.metrics["cumulative-layout-shift"], 0.05);
  assert.equal(site.budgets.mobile.metrics["total-blocking-time"], 150);

  assert.deepEqual(site.skipAudits, []);
  assert.deepEqual(docs.skipAudits, []);
  assert.deepEqual(app.skipAudits, ["is-crawlable"]);

  assert.throws(() => getPreset("unknown"), /Unknown preset/);

  const desktopCfg = buildLighthouseConfig(app, "desktop");
  assert.equal(desktopCfg.settings.formFactor, "desktop");
  assert.deepEqual(desktopCfg.settings.skipAudits, ["is-crawlable"]);

  const mobileCfg = buildLighthouseConfig(
    getPreset("site", { ignoredConsolePatterns: ["ERR_NAME_NOT_RESOLVED"] }),
    "mobile",
    { cpuSlowdownMultiplier: 2.5 },
  );
  assert.equal(mobileCfg.settings.throttling.cpuSlowdownMultiplier, 2.5);
  assert.deepEqual(mobileCfg.audits[0].options.ignoredPatterns, ["ERR_NAME_NOT_RESOLVED"]);
});

test("resolveUrls supports newline lists, JSON files and relative paths", () => {
  const dir = mkdtempSync(join(tmpdir(), "lh-urls-"));
  try {
    const arrFile = join(dir, "urls.json");
    writeFileSync(arrFile, JSON.stringify(["/", "/pricing"]));
    assert.deepEqual(resolveUrls({ urls: arrFile, baseUrl: "https://example.com" }), [
      "https://example.com/",
      "https://example.com/pricing",
    ]);

    const objFile = join(dir, "obj.json");
    writeFileSync(objFile, JSON.stringify({ urls: ["/docs", "https://other.example/a"] }));
    assert.deepEqual(resolveUrls({ urls: objFile, baseUrl: "https://example.com" }), [
      "https://example.com/docs",
      "https://other.example/a",
    ]);

    assert.deepEqual(resolveUrls({ urls: "/\n# comment\n/sign-in\n", baseUrl: "http://127.0.0.1:3000" }), [
      "http://127.0.0.1:3000/",
      "http://127.0.0.1:3000/sign-in",
    ]);

    assert.throws(() => resolveUrls({ urls: "/only-path" }), /requires --base-url/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("cpuSlowdown calibrates and clamps between 1x and 4x", () => {
  assert.equal(cpuSlowdown(2500), 4);
  assert.equal(cpuSlowdown(1300), 3);
  assert.equal(cpuSlowdown(800), 2);
  assert.equal(cpuSlowdown(150), 1);
  assert.equal(cpuSlowdown(40), 1);
});

test("splitChromeFlags preserves spaces inside flag values and quotes", () => {
  assert.deepEqual(
    splitChromeFlags("--host-resolver-rules=MAP *.ca-server 127.0.0.1 --ignore-certificate-errors"),
    ["--host-resolver-rules=MAP *.ca-server 127.0.0.1", "--ignore-certificate-errors"],
  );
  assert.deepEqual(
    splitChromeFlags("--host-resolver-rules='MAP static.cloudflareinsights.com ~NOTFOUND'"),
    ["--host-resolver-rules=MAP static.cloudflareinsights.com ~NOTFOUND"],
  );
});

test("buildChromeLaunchArgs includes background-networking/telemetry suppression flags and preserves extraChromeFlags", () => {
  const defaultArgs = buildChromeLaunchArgs({ port: 9222, userDataDir: "/tmp/lh-profile" });

  // Required headless/WebMCP/DevTools flags
  for (const flag of [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--no-first-run",
    "--enable-features=WebMCP",
    "--remote-debugging-port=9222",
    "--user-data-dir=/tmp/lh-profile",
  ]) {
    assert.ok(defaultArgs.includes(flag), `expected default Chrome args to include ${flag}`);
  }

  // chrome-launcher background-networking and telemetry suppression flags (AngleOS/projects#1479)
  for (const flag of [
    "--disable-background-networking",
    "--disable-component-extensions-with-background-pages",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-sync",
    "--metrics-recording-only",
    "--disable-domain-reliability",
    "--disable-client-side-phishing-detection",
    "--no-default-browser-check",
  ]) {
    assert.ok(defaultArgs.includes(flag), `expected default Chrome args to include ${flag}`);
    assert.ok(DEFAULT_CHROME_FLAGS.includes(flag), `expected DEFAULT_CHROME_FLAGS to include ${flag}`);
  }

  const extra = ["--host-resolver-rules=MAP *.ca-server 127.0.0.1", "--ignore-certificate-errors"];
  const withExtra = buildChromeLaunchArgs({ port: 9333, userDataDir: "/tmp/lh-extra", extraChromeFlags: extra });
  assert.deepEqual(withExtra.slice(-2), extra);
  assert.ok(withExtra.includes("--remote-debugging-port=9333"));
  assert.ok(withExtra.includes("--user-data-dir=/tmp/lh-extra"));
  assert.equal(Object.isFrozen(DEFAULT_CHROME_FLAGS), true);
});

test("parseHeadersFile reads Cloudflare _headers rules", () => {
  const rules = parseHeadersFile(`
# comment
/*
  X-Content-Type-Options: nosniff
  Link: </.well-known/ard.json>; rel="ard"

/llms.txt
  Content-Type: text/markdown; charset=utf-8
`);
  assert.equal(rules.length, 2);
  assert.equal(rules[0].pattern, "/*");
  assert.equal(rules[0].headers["x-content-type-options"], "nosniff");
  assert.equal(rules[1].pattern, "/llms.txt");
  assert.equal(rules[1].headers["content-type"], "text/markdown; charset=utf-8");
});

test("probeOriginAgentFiles rejects 404, HTML fallback for llms.txt and invalid JSON for ARD", async () => {
  const makeFetch = (map) => async (url) => {
    const entry = map[new URL(url).pathname] ?? { status: 404, ct: "text/html", body: "<!doctype html><h1>404</h1>" };
    return new Response(entry.body, { status: entry.status, headers: { "content-type": entry.ct } });
  };

  const good = await probeOriginAgentFiles("https://anglehq.net", {
    fetchImpl: makeFetch({
      "/llms.txt": { status: 200, ct: "text/markdown; charset=utf-8", body: "# Angle\n\n- [Home](https://anglehq.net/)\n" },
      "/.well-known/ard.json": { status: 200, ct: "application/json", body: '{"ardVersion":"1.0"}' },
    }),
  });
  assert.equal(good.llmsTxt.ok, true);
  assert.equal(good.ard.ok, true);

  const htmlFallback = await probeOriginAgentFiles("https://spa.example", {
    fetchImpl: makeFetch({
      "/llms.txt": { status: 200, ct: "text/html; charset=utf-8", body: "<!doctype html><div id=root></div>" },
      "/.well-known/ard.json": { status: 200, ct: "application/json", body: "not-json" },
    }),
  });
  assert.equal(htmlFallback.llmsTxt.ok, false);
  assert.match(htmlFallback.llmsTxt.reason, /HTML/);
  assert.equal(htmlFallback.ard.ok, false);
  assert.match(htmlFallback.ard.reason, /invalid JSON/);

  const plainHtmlBody = await probeOriginAgentFiles("https://misconfigured.example", {
    fetchImpl: makeFetch({
      "/llms.txt": { status: 200, ct: "text/plain", body: "  <!DOCTYPE html><html><body>fallback</body></html>" },
      "/.well-known/ard.json": { status: 404, ct: "text/plain", body: "not found" },
    }),
  });
  assert.equal(plainHtmlBody.llmsTxt.ok, false);
  assert.match(plainHtmlBody.llmsTxt.reason, /HTML fallback/);
  assert.equal(plainHtmlBody.ard.ok, false);
});

test("evaluateLhr fails vacuous Agentic Browsing 100 when llms.txt and ARD are notApplicable", () => {
  const preset = getPreset("site");
  const lhr = makePassingLhr({
    agentic: 1,
    llmsAudit: { score: null, scoreDisplayMode: "notApplicable" },
    ardAudit: { score: null, scoreDisplayMode: "notApplicable" },
  });
  const badProbe = {
    origin: "https://example.com",
    llmsTxt: { url: "https://example.com/llms.txt", ok: false, status: 404, contentType: "text/html", reason: "HTTP 404 (expected 200)" },
    ard: { url: "https://example.com/.well-known/ard.json", ok: false, status: 404, contentType: "text/html", reason: "HTTP 404 (expected 200)" },
  };
  const ev = evaluateLhr({ url: "https://example.com/", formFactor: "mobile", lhr, preset, originProbe: badProbe });
  assert.equal(ev.categories["agentic-browsing"], 1);
  assert.equal(ev.passed, false);
  assert.deepEqual(
    ev.failures.map((f) => f.id).sort(),
    ["agent-readiness:ard-schema", "agent-readiness:llms-txt"],
  );
});

test("evaluateAgentReadiness catches unannotated <form> even though Lighthouse returns score 1, and only lets imperative tools cover it", () => {
  const preset = getPreset("site");
  const unannotatedFormAudit = {
    score: 1,
    scoreDisplayMode: "informative",
    displayValue: "1 form missing annotations",
    details: { type: "table", items: [{ node: { selector: "form#contact" } }] },
  };

  // No registered tools -> fails
  const noTools = evaluateAgentReadiness({
    url: "https://example.com/",
    lhr: makePassingLhr({ formCoverage: unannotatedFormAudit }),
    originProbe: okProbe,
    config: preset.agentReadiness,
  });
  assert.equal(noTools.passed, false);
  assert.equal(noTools.failures[0].id, "agent-readiness:webmcp-form-coverage");

  // Only a declarative tool from a *different* form -> still fails
  const declarativeOnly = evaluateAgentReadiness({
    url: "https://example.com/",
    lhr: makePassingLhr({
      formCoverage: unannotatedFormAudit,
      registeredTools: {
        score: 1,
        scoreDisplayMode: "informative",
        details: {
          items: [
            {
              value: {
                headings: [{ key: "tool" }, { key: "element" }],
                items: [{ tool: "other_form_tool" }],
              },
            },
          ],
        },
      },
    }),
    originProbe: okProbe,
    config: preset.agentReadiness,
  });
  assert.equal(declarativeOnly.passed, false);

  // Imperative registered tool -> passes
  const withImperative = evaluateAgentReadiness({
    url: "https://example.com/",
    lhr: makePassingLhr({
      formCoverage: unannotatedFormAudit,
      registeredTools: {
        score: 1,
        scoreDisplayMode: "informative",
        details: {
          items: [
            {
              value: {
                headings: [{ key: "tool" }, { key: "source" }],
                items: [{ tool: "submit_inquiry" }],
              },
            },
          ],
        },
      },
    }),
    originProbe: okProbe,
    config: preset.agentReadiness,
  });
  assert.equal(withImperative.passed, true);
  assert.deepEqual(extractWebMcpTools(makePassingLhr({
    registeredTools: {
      score: 1,
      scoreDisplayMode: "informative",
      details: {
        items: [
          { value: { headings: [{ key: "tool" }, { key: "source" }], items: [{ tool: "a" }] } },
          { value: { headings: [{ key: "tool" }, { key: "element" }], items: [{ tool: "b" }] } },
        ],
      },
    },
  })), { supported: true, imperative: ["a"], declarative: ["b"], all: ["a", "b"] });
});

test("insight rules read overallSavingsBytes for unused-javascript (millisecond numericUnit) and fail when tightened", () => {
  // Matches Lighthouse 13.8 ByteEfficiencyAudit shape: numericValue is wastedMs (millisecond), bytes live in details.overallSavingsBytes.
  const lhr = makePassingLhr({
    extraAudits: {
      "render-blocking-insight": { score: 0, numericValue: 290, numericUnit: "millisecond" },
      "unused-javascript": {
        score: 0,
        numericValue: 350,
        numericUnit: "millisecond",
        details: { type: "opportunity", overallSavingsMs: 350, overallSavingsBytes: 200 * 1024, items: [] },
      },
    },
  });

  const warnEval = evaluateLhr({ url: "https://example.com/", formFactor: "mobile", lhr, preset: getPreset("site"), originProbe: okProbe });
  assert.equal(warnEval.passed, true);
  assert.equal(warnEval.warnings.length, 2);
  assert.equal(warnEval.insights["unused-javascript"].numericValue, 200 * 1024);
  assert.equal(warnEval.insights["unused-javascript"].displayValue, "200.0 KiB");

  const strictPreset = getPreset("site", {
    insights: {
      "render-blocking-insight": { level: "error", maxNumericValue: 150 },
      "unused-javascript": { level: "error", maxNumericValue: 100 * 1024 },
    },
  });
  const errEval = evaluateLhr({ url: "https://example.com/", formFactor: "mobile", lhr, preset: strictPreset, originProbe: okProbe });
  assert.equal(errEval.passed, false);
  assert.deepEqual(
    errEval.failures.map((f) => f.id).sort(),
    ["insight:render-blocking-insight", "insight:unused-javascript"],
  );
  assert.match(errEval.failures.find((f) => f.id === "insight:unused-javascript").message, /200\.0 KiB/);
});

test("buildSummary merges agent-readiness failures across mobile and desktop form factors", () => {
  const preset = getPreset("site");
  const mobilePass = evaluateLhr({
    url: "https://example.com/",
    formFactor: "mobile",
    lhr: makePassingLhr({ formCoverage: { score: 1, scoreDisplayMode: "notApplicable" } }),
    preset,
    originProbe: okProbe,
  });
  const desktopFail = evaluateLhr({
    url: "https://example.com/",
    formFactor: "desktop",
    lhr: makePassingLhr({
      formCoverage: {
        score: 1,
        scoreDisplayMode: "informative",
        details: { type: "table", items: [{ node: { selector: "form#desktop-only" } }] },
      },
    }),
    preset,
    originProbe: okProbe,
  });
  const summary = buildSummary([mobilePass, desktopFail], { preset: "site", blocking: true });
  assert.equal(summary.passed, false);
  assert.equal(summary.urls[0].agentReadiness.checks.webMcpForms.status, "fail");
  const md = formatSummaryMarkdown(summary);
  assert.match(md, /\*\*fail\*\* \(1 form\(s\) missing WebMCP annotations/);
});

test("startServeCommand waits for a delayed server to listen on readyUrl and cleans it up on close", async () => {
  const { createServer } = await import("node:http");
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((r) => probe.once("listening", r));
  const { port } = probe.address();
  await new Promise((r) => probe.close(r));

  // Delay binding by 400 ms to prove startServeCommand polls until the server responds instead of returning immediately.
  const cmd = `node -e 'const http = require("node:http"); setTimeout(() => { http.createServer((req, res) => res.end("ok")).listen(${port}, "127.0.0.1"); }, 400);'`;
  const handle = await startServeCommand(cmd, {
    readyUrl: `http://127.0.0.1:${port}/`,
    timeoutMs: 10_000,
  });
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "ok");
  } finally {
    await handle.close();
  }
});

test("summary table renders Mobile / Desktop side by side with deltas across ephemeral loopback ports", () => {
  const preset = getPreset("site");
  const prevMobile = evaluateLhr({
    url: "http://127.0.0.1:4173/",
    formFactor: "mobile",
    lhr: makePassingLhr({ perf: 0.95, lcp: 1600, tbt: 40, cls: 0.01 }),
    preset,
    originProbe: okProbe,
  });
  const prevDesktop = evaluateLhr({
    url: "http://127.0.0.1:4173/",
    formFactor: "desktop",
    lhr: makePassingLhr({ perf: 1.0, lcp: 800, tbt: 0, cls: 0 }),
    preset,
    originProbe: okProbe,
  });
  const baseline = buildSummary([prevMobile, prevDesktop], { commit: "abcdef1234567890", preset: "site" });

  const currMobile = evaluateLhr({
    url: "http://127.0.0.1:59999/",
    formFactor: "mobile",
    lhr: makePassingLhr({ perf: 0.98, lcp: 1300, tbt: 20, cls: 0 }),
    preset,
    originProbe: okProbe,
  });
  const currDesktop = evaluateLhr({
    url: "http://127.0.0.1:59999/",
    formFactor: "desktop",
    lhr: makePassingLhr({ perf: 1.0, lcp: 700, tbt: 0, cls: 0 }),
    preset,
    originProbe: okProbe,
  });
  const curr = buildSummary([currMobile, currDesktop], { commit: "1234567890abcdef", preset: "site", blocking: true });

  assert.equal(urlKey("http://127.0.0.1:4173/"), "/");
  assert.equal(urlKey("http://127.0.0.1:59999/"), "/");
  const md = formatSummaryMarkdown(curr, { baseline });
  assert.match(md, /Delta vs `abcdef1`/);
  assert.match(md, /98 \(\+3\) \/ 100 \(0\)/);
  assert.match(md, /1\.30s \(-0\.30s\) \/ 0\.70s \(-0\.10s\)/);
  assert.match(md, /### Agent readiness/);
});

test("fail-fast contract: angleos-lighthouse CLI and APIs reject unknown/prototype options and invalid numeric flags", async () => {
  const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
  const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8"));
  const bins = Object.entries(pkg.bin);
  assert.ok(bins.length > 0, "package.json declares bin entries");

  for (const [name, relPath] of bins) {
    const abs = join(pkgRoot, relPath);
    assert.ok(existsSync(abs), `${name} -> ${relPath} exists`);
    const badCases = [
      ["--__invalid__"],
      ["__invalid__"],
      ["toString"],
      ["--preset", "__invalid__"],
      ["--preset", "toString"],
      ["--form-factors", ""],
      ["--form-factors", "mobile,__invalid__"],
      ["--form-factors", "toString"],
      ["--runs", "0"],
      ["--runs", "bogus"],
      ["--runs", ""],
      ["--ready-timeout", "0"],
      ["--ready-timeout", "bogus"],
      ["--ready-timeout", ""],
      ["serve", "--__invalid__"],
      ["serve", pkgRoot, "--__invalid__"],
      ["serve", pkgRoot, "--port", "bogus"],
      ["serve", pkgRoot, "--port", "-1"],
      ["serve", pkgRoot, "--port", ""],
    ];
    for (const args of badCases) {
      const res = spawnSync(process.execPath, [abs, ...args], { encoding: "utf8" });
      assert.notEqual(res.status, 0, `${name} ${args.join(" ")} must exit non-zero`);
    }
  }

  for (const bad of ["__invalid__", "invalid", "toString", "constructor", ""]) {
    assert.throws(() => getPreset(bad), /Unknown preset/);
    assert.throws(() => buildLighthouseConfig(getPreset("site"), bad), /Unknown form factor/);
    await assert.rejects(() => runGate({ preset: bad }), /Unknown preset/);
    await assert.rejects(() => runGate({ formFactors: [bad] }), /Unknown form factor/);
  }
  await assert.rejects(() => runGate({ formFactors: [] }), /Invalid formFactors/);
  await assert.rejects(() => runGate({ runs: 0 }), /Invalid runs/);
  await assert.rejects(() => runGate({ readyTimeoutMs: 0 }), /Invalid readyTimeoutMs/);
});
