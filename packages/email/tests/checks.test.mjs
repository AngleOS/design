// Every template passes the checks (src/checks.ts): under 90 KB, images every client shows, nothing caniemail.com
// says a checked client can't show beyond the allowed fallbacks. And the checks themselves catch what they're for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderEmail, templates } from "@angleos/email";
import { allowed, checkEmail, checkImages, maxBytes } from "@angleos/email/checks";
import { keycloakEmailTheme } from "../dist/keycloak.js";

const rendered = await Promise.all(Object.values(templates).map((t) => renderEmail(t, t.sample)));
// The Keycloak theme's emails (src/keycloak.tsx), with sample values for its FreeMarker: tests/keycloak.test.mjs checks
// each; their findings count here too.
const keycloak = (await keycloakEmailTheme()).filter((f) => /^email\/html\/(?!template)/.test(f.path))
  .map((f) => ({ html: f.data.replace(/<#[^>]*>|<\/#[^>]*>/g, "").replace(/\$\{[^}]*\}/g, "https://auth.anglehq.net/x") }));

for (const [i, name] of Object.keys(templates).entries()) {
  test(`${name}: passes the size, image and caniemail checks`, () => {
    const report = checkEmail(rendered[i].html);
    assert.deepEqual(report.problems, []);
    assert.ok(report.bytes < maxBytes);
  });
}

test("every allowed caniemail finding comes up in some template: the list holds nothing stale", () => {
  const used = new Set([...rendered, ...keycloak].flatMap((e) => checkEmail(e.html).degraded.map((d) => d.slice(0, d.lastIndexOf(": ")))));
  assert.deepEqual(Object.keys(allowed).filter((f) => !used.has(f)), []);
});

test("the size check fails an email over 90 KB", () => {
  const big = rendered[0].html.replace("</body>", `<p>${"x".repeat(maxBytes)}</p></body>`);
  assert.match(checkEmail(big).problems.join("\n"), /^size: \d+ bytes is over 90000/m);
});

test("the image check fails SVG, http, data: URIs and missing width, height or alt", () => {
  assert.deepEqual(checkImages('<img src="https://a.example/x.png" width="10" height="10" alt="">'), []);
  const problems = checkImages(
    '<img src="https://a.example/x.svg" width="10" height="10" alt="x">' +
      '<img src="http://a.example/x.png" width="10" height="10" alt="x">' +
      '<img src="data:image/png;base64,AA" width="10" height="10" alt="x">' +
      '<img src="https://a.example/y.png" alt="x">' +
      '<img src="https://a.example/z.png" width="10" height="10">' +
      '<div style="background:url(https://a.example/bg.svg)"></div>',
  ).join("\n");
  for (const want of [/x\.svg: is SVG/, /http:\/\/a\.example\/x\.png: src isn't https/, /data:image\/png;base64,AA: src isn't https/, /y\.png: no width/, /y\.png: no height/, /z\.png: no alt/, /CSS image .*bg\.svg: is SVG/]) {
    assert.match(problems, want);
  }
});

test("caniemail fails a feature that isn't allowed", () => {
  const html = rendered[0].html.replace("</body>", '<div style="position:absolute;display:flex">x</div></body>');
  assert.match(checkEmail(html).problems.join("\n"), /caniemail: \S+ doesn't support (position|display:flex)/);
});
