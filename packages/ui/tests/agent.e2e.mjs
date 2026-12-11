// @angleos/ui/agent against Lighthouse's Agentic Browsing audits (Lighthouse 13.8): a fixture site serves the files
// writeAgentFiles() writes, with agentHeaderRules()'s headers, and a page with ardLinkTag(), a form annotated with
// webMcpFormProps() and webMcpParamProps() (rendered by React, as a site would), and a tool registered by the built
// registerWebMcpTool(). Lighthouse runs on headless Chromium with WebMCP switched on (--enable-features=WebMCP;
// Chromium 159 has it behind the flag). `npm run build` first; `npm run test:agent`, which CI's ui job runs.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import lighthouse from "lighthouse";
import agenticConfig from "lighthouse/core/config/agentic-browsing-config.js";
import { chromium } from "playwright";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { agentHeaderRules, ardLinkTag, webMcpFormProps, webMcpParamProps } from "@angleos/ui/agent";
import { writeAgentFiles } from "@angleos/ui/agent/build";
import { site } from "./fixtures/agent-site.mjs";

const webmcpModule = fileURLToPath(new URL("../dist/agent/webmcp.js", import.meta.url));
const AUDITS = ["llms-txt", "ard-schema", "webmcp-form-coverage", "webmcp-registered-tools", "webmcp-schema-validity"];

const form = renderToStaticMarkup(
  h(
    "form",
    { ...webMcpFormProps({ name: "book_appointment", description: "Book a check-up at one of Example Co's clinics." }), action: "/book" },
    h("label", { htmlFor: "clinic" }, "Clinic"),
    h(
      "select",
      { id: "clinic", name: "clinic", required: true, ...webMcpParamProps("The clinic to book at.") },
      h("option", { value: "columbus" }, "Columbus"),
      h("option", { value: "dayton" }, "Dayton"),
    ),
    h("label", { htmlFor: "date" }, "Date"),
    h("input", { id: "date", name: "date", type: "date", required: true, ...webMcpParamProps("The day, as YYYY-MM-DD.") }),
    h("label", { htmlFor: "notes" }, "Notes"),
    h("textarea", { id: "notes", name: "notes", ...webMcpParamProps("Anything the clinic should know.") }),
    h("button", { type: "submit" }, "Book"),
  ),
);

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Example Co</title>
<meta name="description" content="Booking for dental clinics in Ohio.">
${ardLinkTag()}
</head>
<body>
<main>
<h1>Example Co</h1>
${form}
</main>
<script type="module">
import { registerWebMcpTool } from "/webmcp.js";
registerWebMcpTool({
  name: "get_opening_hours",
  description: "Opening hours of an Example Co clinic, by weekday.",
  inputSchema: { type: "object", properties: { clinic: { type: "string", enum: ["columbus", "dayton"] } }, required: ["clinic"] },
  annotations: { readOnlyHint: true },
  execute: ({ clinic }) => ({ clinic, weekdays: "08:00-18:00" }),
});
</script>
</body>
</html>
`;

let root;
let server;
let browser;
let report;

before(async () => {
  assert.ok(existsSync(webmcpModule), "build the package first: npm run build");
  root = mkdtempSync(join(tmpdir(), "agent-e2e-"));
  await writeAgentFiles(root, site);
  const rules = agentHeaderRules({ linkHeader: true });
  const headersFor = (path) =>
    Object.assign({}, ...rules.filter((r) => r.path === "/*" || r.path === path).map((r) => r.headers));

  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path === "/") return res.writeHead(200, { ...headersFor(path), "content-type": "text/html; charset=utf-8" }).end(page);
    if (path === "/webmcp.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(webmcpModule));
    const file = join(root, path);
    if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404, { "content-type": "text/html" }).end("<!doctype html><h1>Not found</h1>");
    res.writeHead(200, headersFor(path)).end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;

  // A port the system says is free, for Lighthouse to reach Chromium's DevTools on.
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  browser = await chromium.launch({ args: ["--enable-features=WebMCP", `--remote-debugging-port=${port}`] });
  const result = await lighthouse(url, { port, output: "json", logLevel: "error" }, {
    ...agenticConfig,
    settings: { ...agenticConfig.settings, onlyAudits: AUDITS },
  });
  report = result.lhr;
});

after(async () => {
  await browser?.close();
  server?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

const audit = (id) => {
  const a = report.audits[id];
  assert.ok(a, `${id} ran`);
  assert.equal(a.errorMessage, undefined, `${id}: ${a.errorMessage}`);
  return a;
};

test("llms-txt passes", () => {
  const a = audit("llms-txt");
  assert.equal(a.scoreDisplayMode, "binary");
  assert.equal(a.score, 1, JSON.stringify(a.details));
});

test("ard-schema passes, finding the manifest through <link rel=ard>", () => {
  const a = audit("ard-schema");
  assert.equal(a.scoreDisplayMode, "binary");
  assert.equal(a.score, 1, JSON.stringify(a.details));
});

test("webmcp-form-coverage counts the form as annotated", () => {
  const a = audit("webmcp-form-coverage");
  assert.equal(a.scoreDisplayMode, "binary", "applicable: WebMCP is on and the page has a form");
  assert.equal(a.score, 1);
  assert.equal(a.details, undefined, "no form without a tool");
});

test("webmcp-registered-tools lists the form's tool and the script's", () => {
  const a = audit("webmcp-registered-tools");
  assert.notEqual(a.scoreDisplayMode, "notApplicable", "WebMCP is on");
  const tools = a.details.items.flatMap((section) => section.value.items.map((item) => item.tool));
  assert.deepEqual(tools.sort(), ["book_appointment", "get_opening_hours"]);
});

test("webmcp-schema-validity finds no issue", () => {
  const a = audit("webmcp-schema-validity");
  assert.equal(a.scoreDisplayMode, "binary");
  assert.equal(a.score, 1, JSON.stringify(a.details));
});
