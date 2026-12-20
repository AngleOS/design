// @angleos/ui/agent against Lighthouse 13.9's own code: the `llms-txt` and `ard-schema` audits, and the ARD v0.91
// conformance tester `ard-schema` runs. What the builders write must pass, and checkLlmsTxt / checkArdManifest must
// call each failing case the way Lighthouse does. Runs against dist/, so after `npm run build`. The WebMCP audits need
// Chrome: tests/agent.e2e.mjs runs the whole Agentic Browsing category on a fixture page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LlmsTxtAudit from "lighthouse/core/audits/agentic/llms-txt.js";
import ArdSchemaAudit from "lighthouse/core/audits/agentic/ard-schema.js";
import { ConformanceTester } from "lighthouse/third-party/ard/ard.js";
import {
  AgentFileError,
  agentFiles,
  agentHeaderRules,
  ARD_LINK_HEADER,
  ARD_SPEC_VERSION,
  ardAgentmapLine,
  ardLinkProps,
  ardLinkTag,
  assertArdManifest,
  buildArdManifest,
  buildLlmsFullTxt,
  buildLlmsTxt,
  checkArdManifest,
  checkLlmsTxt,
  getModelContext,
  headersFile,
  markdownLink,
  nextHeaders,
  registerWebMcpTool,
  webMcpFormProps,
  webMcpParamProps,
} from "@angleos/ui/agent";
import { writeAgentFiles } from "@angleos/ui/agent/build";
import { site } from "./fixtures/agent-site.mjs";

const lighthouseLlms = (content, { status = 200, contentType = "text/plain; charset=utf-8" } = {}) =>
  LlmsTxtAudit.audit({ LlmsTxt: { status, content, headers: { "content-type": contentType } } });

function tester(manifest) {
  const t = new ConformanceTester();
  t.validate_manifest(typeof manifest === "string" ? manifest : JSON.stringify(manifest), "https://example.com/.well-known/ard.json");
  return t;
}

test("buildLlmsTxt writes llmstxt.org's shape, which Lighthouse's llms-txt audit passes", () => {
  const text = buildLlmsTxt(site.llms);
  assert.equal(
    text,
    `# Example Co

> Example Co builds booking software for dental clinics in Ohio.

Founded in 2019; 14 people.

## Product

- [Booking](https://example.com/booking): Online booking for patients.
- [Pricing](https://example.com/pricing)

## Optional

- [llms-full.txt](https://example.com/llms-full.txt): Every page as Markdown.
`,
  );
  assert.equal(lighthouseLlms(text).score, 1);
  assert.deepEqual(checkLlmsTxt({ body: text, status: 200, contentType: "text/plain" }), []);
});

test("buildLlmsFullTxt nests sections, links its source, and passes the same audit", () => {
  const text = buildLlmsFullTxt(site.llmsFull);
  assert.match(text, /^# Example Co\n\n> Example Co builds.*\n\nSource: \[https:\/\/example\.com\/\]\(https:\/\/example\.com\/\)\n\n## Booking\n\nPatients book/);
  assert.match(text, /\n### Reminders\n\nA text the day before\.\n\n- \[How reminders work\]\(https:\/\/example\.com\/reminders\)\n$/);
  assert.equal(lighthouseLlms(text).score, 1);
});

test("a link's text and URL can't break Markdown, and a builder throws on output that would fail", () => {
  assert.equal(markdownLink("A [draft]\nnote", "https://e.com/a b(1)"), "[A \\[draft\\] note](https://e.com/a%20b%281%29)");
  assert.throws(() => buildLlmsTxt({ name: "X", summary: "Short.", sections: [] }), (error) => {
    assert.ok(error instanceof AgentFileError);
    assert.equal(error.file, "/llms.txt");
    assert.equal(error.problems.length, 2, "no link, too short");
    return true;
  });
});

test("checkLlmsTxt fails what Lighthouse fails, and reports a 4xx (which Lighthouse calls not applicable)", () => {
  const good = buildLlmsTxt(site.llms);
  const cases = [
    { name: "404", body: "Not found", status: 404 },
    { name: "500", body: good, status: 500 },
    { name: "429", body: good, status: 429 },
    { name: "an HTML fallback page", body: `<!doctype html><html><body>${good}</body></html>` },
    { name: "HTML tags under an HTML content type", body: `<meta charset="utf-8">\n${good}`, contentType: "text/html" },
    { name: "no H1", body: good.replace("# Example Co", "Example Co") },
    { name: "an H2 isn't an H1", body: good.replace("# Example Co", "## Example Co") },
    { name: "no link", body: "# Example Co\n\nExample Co builds booking software for dental clinics." },
    { name: "under 50 characters", body: "# X\n\n[a](https://e.com)" },
  ];
  for (const c of cases) {
    const problems = checkLlmsTxt(c);
    assert.ok(problems.length > 0, c.name);
    const audit = lighthouseLlms(c.body, c);
    assert.ok(audit.score === 0 || audit.notApplicable, `${c.name}: Lighthouse fails it too`);
  }
  // Markdown served as text/html is fine while it doesn't start like a page, as in Lighthouse.
  assert.deepEqual(checkLlmsTxt({ body: good, contentType: "text/html" }), []);
  assert.equal(lighthouseLlms(good, { contentType: "text/html" }).score, 1);
});

test("buildArdManifest writes URN identifiers and absolute URLs, with no conformance error or warning", () => {
  const manifest = buildArdManifest(site.ard);
  assert.equal(manifest.specVersion, ARD_SPEC_VERSION);
  assert.deepEqual(
    manifest.entries.map((e) => [e.identifier, e.url ?? "data"]),
    [
      ["urn:air:example.com:website:organization", "data"],
      ["urn:air:example.com:website:price-list", "https://example.com/prices.pdf"],
    ],
  );
  const t = tester(manifest);
  assert.deepEqual([t.errors, t.warnings], [[], []]);
  const json = agentFiles({ llms: site.llms, ard: site.ard }).find((f) => f.path === "/.well-known/ard.json").body;
  const audit = ArdSchemaAudit.audit({
    AgentResourceDiscovery: {
      status: 200,
      content: json,
      catalogUrl: "https://example.com/.well-known/ard.json",
      discoverySource: "htmlLink",
      discoverySignals: { htmlLink: true },
      failedSources: [],
    },
  });
  assert.equal(audit.score, 1, JSON.stringify(audit.details));
});

const entry = {
  identifier: "urn:air:example.com:website:organization",
  displayName: "Example Co",
  type: "application/ld+json",
  data: { name: "Example Co" },
  representativeQueries: ["one", "two"],
};
// [name, manifest, what Lighthouse's tester says: "error", "warning" or "ok", and what checkArdManifest says where
// it is stricter]. Lighthouse 13.9's tester (ARD 0.91 at ed38eb8) relaxed these from errors; checkArdManifest still
// rejects them, so what it accepts scores 1, and never the other way round.
const v = { specVersion: ARD_SPEC_VERSION };
const ardCases = [
  ["no specVersion", { entries: [entry] }, "warning"],
  ["a numeric specVersion", { specVersion: 0.91, entries: [entry] }, "error"],
  ["valid", { ...v, entries: [entry] }, "ok"],
  ["both url and data", { ...v, entries: [{ ...entry, url: "https://example.com/" }] }, "error"],
  ["neither url nor data", { ...v, entries: [{ ...entry, data: undefined }] }, "error"],
  ["a bad URN", { ...v, entries: [{ ...entry, identifier: "example.com:organization" }] }, "warning", "error"],
  ["a URN with a bad publisher", { ...v, entries: [{ ...entry, identifier: "urn:air:exa mple.com:x" }] }, "warning", "error"],
  ["no identifier", { ...v, entries: [{ ...entry, identifier: undefined }] }, "error"],
  ["no displayName", { ...v, entries: [{ ...entry, displayName: undefined }] }, "warning", "error"],
  ["no type", { ...v, entries: [{ ...entry, type: undefined }] }, "error"],
  ["no entries", { ...v }, "error"],
  ["entries not an array", { ...v, entries: {} }, "error"],
  ["an entry not an object", { ...v, entries: ["x"] }, "error"],
  ["malformed JSON", "{", "error"],
  ["a relative url", { ...v, entries: [{ ...entry, data: undefined, url: "/prices.pdf" }] }, "ok", "error"],
  ["data not an object", { ...v, entries: [{ ...entry, data: [1] }] }, "error"],
  ["a query not a string", { ...v, entries: [{ ...entry, representativeQueries: ["one", 2] }] }, "error"],
  ["queries not an array", { ...v, entries: [{ ...entry, representativeQueries: "one" }] }, "error"],
  ["a bad updatedAt", { ...v, entries: [{ ...entry, updatedAt: "yesterday" }] }, "ok", "error"],
  ["trustManifest without identity", { ...v, entries: [{ ...entry, trustManifest: {} }] }, "warning", "error"],
  ["one query", { ...v, entries: [{ ...entry, representativeQueries: ["one"] }] }, "warning"],
  ["six queries", { ...v, entries: [{ ...entry, representativeQueries: ["1", "2", "3", "4", "5", "6"] }] }, "warning"],
  ["no queries", { ...v, entries: [{ ...entry, representativeQueries: undefined }] }, "warning"],
  ["a text/plain type", { ...v, entries: [{ ...entry, type: "text/plain" }] }, "warning"],
  ["not a media type", { ...v, entries: [{ ...entry, type: "pdf" }] }, "warning"],
  ["a renamed type", { ...v, entries: [{ ...entry, type: "application/mcp-server+json" }] }, "warning"],
  ["a standard type with other parameters", { ...v, entries: [{ ...entry, type: "text/markdown; profile=x" }] }, "warning"],
  ["collections at the root", { ...v, entries: [entry], collections: [] }, "warning"],
  ["an application/* extension type", { ...v, entries: [{ ...entry, type: "application/pdf" }] }, "ok"],
  ["agent skills as Markdown", { ...v, entries: [{ ...entry, type: 'text/markdown; profile="urn:air:agent-skills"' }] }, "ok"],
  ["metadata of scalars", { ...v, entries: [{ ...entry, metadata: { a: 1, b: "x", c: null } }] }, "ok"],
];

test("checkArdManifest finds an error or warning wherever Lighthouse's ARD tester does, and is stricter only where a case says", () => {
  for (const [name, manifest, expected, stricter] of ardCases) {
    const t = tester(manifest);
    const lighthouse = t.errors.length ? "error" : t.warnings.length ? "warning" : "ok";
    assert.equal(lighthouse, expected, `${name}: the case's expectation is wrong`);
    const { errors, warnings } = checkArdManifest(typeof manifest === "string" ? manifest : JSON.parse(JSON.stringify(manifest)));
    const ours = errors.length ? "error" : warnings.length ? "warning" : "ok";
    assert.equal(ours, stricter ?? expected, `${name}: ${JSON.stringify({ errors, warnings })}`);
  }
});

test("buildArdManifest and assertArdManifest throw on errors and warnings, which cost the audit its full score", () => {
  const base = site.ard.entries[1];
  assert.throws(() => buildArdManifest({ ...site.ard, entries: [{ ...base, data: {} }] }), /Both 'url' and 'data'/);
  assert.throws(() => buildArdManifest({ ...site.ard, publisher: "not a domain" }), /does not match 'urn:air/);
  assert.throws(() => buildArdManifest({ ...site.ard, entries: [{ ...base, representativeQueries: ["one"] }] }), /1 'representativeQueries'/);
  assert.throws(() => buildArdManifest({ publisher: "example.com", entries: [{ ...base }] }), /absolute URI/, "a relative url without baseUrl");
  assert.throws(() => assertArdManifest({ entries: [{ ...entry, type: "text/plain" }] }), AgentFileError);
  assert.doesNotThrow(() => assertArdManifest({ entries: [{ ...entry, type: "text/plain" }] }, { warnings: "allow" }));
});

test("the manifest is advertised by a <link>, a Link header and a robots.txt line", () => {
  assert.equal(ardLinkTag(), '<link rel="ard" href="/.well-known/ard.json" type="application/json">');
  assert.equal(renderToStaticMarkup(createElement("link", ardLinkProps())).replace("/>", ">"), ardLinkTag());
  assert.equal(ardLinkTag('/a"b'), '<link rel="ard" href="/a&quot;b" type="application/json">');
  assert.equal(ARD_LINK_HEADER, '</.well-known/ard.json>; rel="ard"');
  assert.equal(ardAgentmapLine("https://example.com/.well-known/ard.json"), "Agentmap: https://example.com/.well-known/ard.json");
  assert.throws(() => ardAgentmapLine("/.well-known/ard.json"));
});

test("the headers: llms.txt as text, ard.json as JSON any origin may read, and the Link header on request", () => {
  assert.equal(
    headersFile(agentHeaderRules({ linkHeader: true })),
    `/llms.txt
  Content-Type: text/plain; charset=utf-8

/llms-full.txt
  Content-Type: text/plain; charset=utf-8

/.well-known/ard.json
  Content-Type: application/json
  Access-Control-Allow-Origin: *

/*
  Link: </.well-known/ard.json>; rel="ard"
`,
  );
  assert.deepEqual(nextHeaders(agentHeaderRules({ linkHeader: true })).at(-1), {
    source: "/:path*",
    headers: [{ key: "Link", value: '</.well-known/ard.json>; rel="ard"' }],
  });
  assert.deepEqual(nextHeaders()[2], {
    source: "/.well-known/ard.json",
    headers: [
      { key: "Content-Type", value: "application/json" },
      { key: "Access-Control-Allow-Origin", value: "*" },
    ],
  });
  assert.equal(agentHeaderRules().length, 3, "no Link header unless asked");
});

test("writeAgentFiles writes the three files where a static host serves them, and nothing when one fails", async () => {
  const dir = mkdtempSync(join(tmpdir(), "agent-files-"));
  try {
    const written = await writeAgentFiles(dir, site);
    assert.deepEqual(written, ["llms.txt", "llms-full.txt", ".well-known/ard.json"].map((f) => join(dir, f)));
    assert.equal(readFileSync(join(dir, "llms.txt"), "utf8"), buildLlmsTxt(site.llms));
    assert.deepEqual(JSON.parse(readFileSync(join(dir, ".well-known/ard.json"), "utf8")), buildArdManifest(site.ard));
    const bad = mkdtempSync(join(tmpdir(), "agent-files-"));
    await assert.rejects(writeAgentFiles(bad, { ...site, ard: { ...site.ard, publisher: "" } }), AgentFileError);
    assert.throws(() => readFileSync(join(bad, "llms.txt")), /ENOENT/, "llms.txt isn't written either");
    rmSync(bad, { recursive: true });
    assert.equal(agentFiles({ llms: site.llms }).length, 1, "llms-full.txt and ard.json are optional");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("on the server: no model context, registering is a no-op, and an annotated form renders its attributes", () => {
  assert.equal(getModelContext(), undefined);
  const unregister = registerWebMcpTool({ name: "search", description: "Searches.", execute: () => [] });
  assert.equal(typeof unregister, "function");
  unregister();
  assert.throws(() => registerWebMcpTool({ name: "has space", description: "x", execute: () => 0 }), TypeError, "still validated");
  const form = createElement(
    "form",
    webMcpFormProps({ name: "book_visit", description: "Books a dental visit.", autoSubmit: true }),
    createElement("input", { name: "date", ...webMcpParamProps("The visit's date, YYYY-MM-DD.") }),
  );
  assert.equal(
    renderToStaticMarkup(form),
    '<form toolname="book_visit" tooldescription="Books a dental visit." toolautosubmit=""><input toolparamdescription="The visit&#x27;s date, YYYY-MM-DD." name="date"/></form>',
  );
  assert.deepEqual(webMcpFormProps({ name: "a", description: "b" }), { toolname: "a", tooldescription: "b" });
  assert.throws(() => webMcpFormProps({ name: "a", description: " " }), /needs a description/);
});
