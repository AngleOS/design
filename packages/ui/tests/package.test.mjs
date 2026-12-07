// @angleos/ui is brand-agnostic (D-006): nothing in it names Angle's colours, fonts or marks, and every theme, Angle's
// included, sets the whole theming contract. Then the package itself: what it exports and what it ships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ICON_PATHS, WORD_PATHS, palette, scales, type } from "@angleos/brand";
import { Button, cn, themeColors, themeTokens } from "@angleos/ui";

const root = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["node_modules", "dist", "storybook-static", "tests", "README.md"]);
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    SKIP.has(e.name) ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

// Storybook may load Angle's theme (it's one of three in the toolbar), so only its wiring names Angle.
const WIRING = [".storybook/", "vitest.config.ts", "package.json"];
const colours = new Map(Object.values(scales).flatMap((s) => Object.values(s)).map((hex) => [hex.toUpperCase(), `scale ${hex}`]));
for (const c of Object.values(palette)) if (c.hex !== "#FFFFFF") colours.set(c.hex.toUpperCase(), c.name);
const banned = [
  ...[...colours].map(([hex, what]) => ({ what, re: new RegExp(hex, "i") })),
  ...[...new Set(Object.values(type).map((t) => t.family)), "Mugen"].map((f) => ({ what: `font ${f}`, re: new RegExp(f, "i") })),
  ...[...ICON_PATHS, ...WORD_PATHS].map((d) => ({ what: "a mark's path", re: new RegExp(d.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })),
];
const names = [/@angleos\/brand/, /\bAngle\b/, /--angle-|\.angle-/];

function violations(text, path = "x") {
  const found = banned.filter((b) => b.re.test(text)).map((b) => b.what);
  if (!WIRING.some((w) => path.startsWith(w))) found.push(...names.filter((re) => re.test(text)).map(String));
  return found;
}

test("the scanner finds Angle's colours, fonts, marks and name", () => {
  assert.deepEqual(violations("color: #e3ef26"), ["Pear"]);
  assert.deepEqual(violations(`font-family: "Michroma"`), ["font Michroma"]);
  assert.deepEqual(violations(`<path d="${ICON_PATHS[0]}"/>`), ["a mark's path"]);
  assert.equal(violations(`import "@angleos/brand/theme.css"`).length, 1);
  assert.equal(violations(`import "@angleos/brand/theme.css"`, ".storybook/preview.tsx").length, 0);
});

test("nothing in packages/ui names Angle's colours, fonts or marks", () => {
  const scanned = files(root).map((f) => relative(root, f));
  assert.ok(scanned.includes("src/components/button.tsx") && scanned.includes("themes/neutral.css"));
  for (const f of scanned) assert.deepEqual(violations(readFileSync(join(root, f), "utf8"), f), [], f);
});

/** The custom properties each block of a stylesheet sets: { ":root": Set, ".dark": Set, … } (blocks merged). */
function blocks(css) {
  const out = {};
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [...body.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]);
    for (const s of selector.split(",").map((s) => s.trim())) for (const p of props) (out[s] ??= new Set()).add(p);
  }
  return out;
}
const missing = (set, tokens) => tokens.filter((t) => !set?.has(t));
const darkColors = themeColors.filter((t) => !t.startsWith("chart-"));

for (const [name, path] of [
  ["neutral", join(root, "themes/neutral.css")],
  ["the Storybook demo brand", join(root, ".storybook/demo-theme.css")],
  ["Angle", fileURLToPath(import.meta.resolve("@angleos/brand/theme.css"))],
]) {
  test(`${name}'s theme sets every token, light and dark`, () => {
    const b = blocks(readFileSync(path, "utf8"));
    assert.deepEqual(missing(b[":root"], themeTokens), [], ":root");
    assert.deepEqual(missing(b[".dark"], darkColors), [], ".dark");
    for (const s of Object.keys(b).filter((s) => s.startsWith(".angle-"))) assert.deepEqual(missing(b[s], darkColors), [], s);
  });
}

test("styles.css gives Tailwind a utility for every colour", () => {
  const css = readFileSync(join(root, "styles.css"), "utf8");
  assert.deepEqual(themeColors.filter((t) => !css.includes(`--color-${t}: var(--${t});`)), []);
});

test("Button renders from the built package, styled only through the tokens", () => {
  const html = renderToStaticMarkup(createElement(Button, { variant: "outline", className: "px-6" }, "Go"));
  assert.match(html, /^<button data-slot="button" data-variant="outline" data-size="default" class="[^"]*border-border[^"]*">Go<\/button>$/);
  assert.match(html, /px-6/);
  assert.doesNotMatch(html, /px-2\.5/, "cn lets the caller's class win");
  assert.equal(cn("p-2", false, "p-4"), "p-4");
});

test("every export resolves, and the tarball ships the build and the CSS, not the sources", () => {
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const [key, target] of Object.entries(exports))
    for (const f of typeof target === "string" ? [target] : Object.values(target)) assert.ok(existsSync(join(root, f)), `${key} → ${f}`);
  const [{ files: packed }] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" }));
  const paths = packed.map((f) => f.path);
  for (const f of [
    "dist/index.js",
    "dist/index.d.ts",
    "dist/components/button.js",
    "dist/components/visible-viewport.js",
    "dist/lib/user-error.js",
    "dist/lib/visible-layout.js",
    "dist/checks/index.js",
    "dist/checks/index.d.ts",
    "styles.css",
    "themes/neutral.css",
  ])
    assert.ok(paths.includes(f), f);
  assert.deepEqual(paths.filter((p) => /^(src|\.storybook|tests)\/|\.stories\./.test(p)), []);
});
