// Every template passes the checks (src/checks.ts): under 90 KB, images every client shows, nothing caniemail.com
// says a checked client can't show beyond the allowed fallbacks. And the checks themselves catch what they're for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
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

test("caniemail's selector checks parse with the css-what it gets: a sibling combinator in a <style> fails", () => {
  // caniemail swallows a css-what parse error and reports nothing, so a css-what it can't use passes every selector.
  const html = rendered[0].html.replace("</head>", "<style>p + p { color: red }</style></head>");
  assert.match(checkEmail(html).problems.join("\n"), /caniemail: \S+ doesn't support Adjacent sibling combinator/);
});

// caniemail 2.0.2 asks for css-what ^6.1.0, which has open advisories, so it's vendored in vendor/caniemail with its
// dependencies listed in package.json and css-what at 8.1 or later (design#250; vendor/caniemail/README.md).
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const vendorDist = new URL("../vendor/caniemail/dist/", import.meta.url);

test("consumers install no caniemail, and css-what at 8.1 or later", () => {
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    assert.equal(pkg[field]?.caniemail, undefined, `${field} lists caniemail, which brings css-what ^6.1.0`);
  }
  const [major, minor] = pkg.dependencies["css-what"].match(/^\^(\d+)\.(\d+)\./).slice(1).map(Number);
  assert.ok(major > 8 || (major === 8 && minor >= 1), `css-what ${pkg.dependencies["css-what"]} allows a version before 8.1.0`);
  const resolved = createRequire(new URL("selectors.js", vendorDist))("css-what/package.json").version;
  assert.ok(resolved.localeCompare("8.1.0", undefined, { numeric: true }) >= 0, `the copy resolves css-what ${resolved}`);
});

test("every package the vendored caniemail imports is in dependencies", () => {
  const files = readdirSync(vendorDist, { recursive: true }).filter((f) => f.endsWith(".js"));
  const imported = new Set(files.flatMap((f) => [...readFileSync(new URL(f, vendorDist), "utf8").matchAll(/^import .* from '([^.'][^']*)'/gm)].map((m) => m[1])));
  assert.ok(imported.has("css-what"));
  assert.deepEqual([...imported].filter((name) => !name.startsWith("node:") && !(name in pkg.dependencies)), []);
});

test("the package ships the vendored caniemail: its code, its data and its licence", () => {
  const [{ files }] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: new URL("..", import.meta.url), encoding: "utf8" }));
  const paths = new Set(files.map((f) => f.path));
  for (const want of ["vendor/caniemail/dist/index.js", "vendor/caniemail/dist/selectors.js", "vendor/caniemail/data/caniemail.json", "vendor/caniemail/LICENSE"]) {
    assert.ok(paths.has(want), `npm pack leaves out ${want}`);
  }
});
