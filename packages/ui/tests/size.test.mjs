// Size budgets (design#145): what a consumer's page loads for each entry point and for the stylesheet, minified and
// gzipped, against size-budgets.json. A change that takes one over fails here. Runs against dist/, so after
// `npm run build`. `node tests/size.test.mjs --update` prints the sizes and the budgets they'd set, for the PR to
// justify (README.md, "Size budgets").
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";
import { eagerCode } from "./vite-bundle.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const budgetsFile = join(root, "size-budgets.json");
const budgets = JSON.parse(readFileSync(budgetsFile, "utf8"));

// Each entry point whole (`import *`, so no export is shaken out: the most a page can load from it), and one component
// alone, which stays small only while the package tree-shakes (`sideEffects` in package.json).
const js = {
  "@angleos/ui": 'import * as ui from "@angleos/ui"; console.log(ui);',
  "@angleos/ui/marketing": 'import * as ui from "@angleos/ui/marketing"; console.log(ui);',
  "@angleos/ui/docs": 'import * as ui from "@angleos/ui/docs"; console.log(ui);',
  "Button alone": 'import { Button } from "@angleos/ui"; console.log(Button);',
};

// The stylesheet every consumer builds: Tailwind, styles.css and a theme, as README.md's "Use it" has it. styles.css
// points Tailwind at the whole of dist/, so a page gets every class the package uses, whichever components it renders.
async function stylesheet() {
  const dir = join(root, "node_modules/.cache/angleos-ui-size");
  mkdirSync(dir, { recursive: true });
  const css = join(dir, "app.css");
  writeFileSync(
    css,
    '@import "tailwindcss" source(none);\n@import "@angleos/ui/styles.css";\n@import "@angleos/ui/themes/neutral.css";\n',
  );
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    plugins: [tailwindcss()],
    build: { write: false, cssMinify: true, rollupOptions: { input: css } },
  });
  const assets = (Array.isArray(result) ? result : [result]).flatMap((output) => output.output);
  return assets.filter((a) => a.fileName.endsWith(".css")).map((a) => String(a.source)).join("\n");
}

const gzip = (code) => gzipSync(code, { level: 9 }).length;

async function measure() {
  const sizes = {};
  for (const [name, code] of Object.entries(js)) sizes[name] = gzip(await eagerCode(code, { minify: true }));
  sizes["styles.css with the neutral theme"] = gzip(await stylesheet());
  return sizes;
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

if (process.argv.includes("--update")) {
  // A budget sits 5% over today's size, rounded up to the next 0.5 KB: room for a small change, not for a dependency.
  const sizes = await measure();
  const next = Object.fromEntries(Object.entries(sizes).map(([n, s]) => [n, Math.ceil((s * 1.05) / 512) * 512]));
  for (const [name, size] of Object.entries(sizes)) console.log(`${name}: ${kb(size)} gzipped, budget ${kb(next[name])}`);
  writeFileSync(budgetsFile, `${JSON.stringify(next, null, 2)}\n`);
} else {
  test("each entry point and the stylesheet stay within size-budgets.json (minified, gzipped)", async (t) => {
    const sizes = await measure();
    assert.deepEqual(Object.keys(sizes).sort(), Object.keys(budgets).sort(), "size-budgets.json lists every measure");
    const over = [];
    for (const [name, size] of Object.entries(sizes)) {
      t.diagnostic(`${name}: ${kb(size)} of ${kb(budgets[name])}`);
      if (size > budgets[name]) over.push(`${name}: ${kb(size)}, over its ${kb(budgets[name])} budget by ${kb(size - budgets[name])}`);
    }
    assert.deepEqual(over, [], "make it smaller, or raise its budget in size-budgets.json and say why in the PR");
  });
}
