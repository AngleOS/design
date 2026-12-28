// DESIGN.md (dist/DESIGN.md, src/design.mjs): the committed file is what the build writes, it names every palette
// colour, scale step and semantic token the package exports, its guideline rules cite a page, and it ships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chartColors, colourways, logoRules, palette, radius, scales, themes, type } from "@angleos/brand";
import { designMd } from "../src/design.mjs";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "dist/DESIGN.md"), "utf8");

test("dist/DESIGN.md is current: run npm run build and commit it", () => {
  assert.equal(committed, designMd());
});

test("DESIGN.md names every palette colour, scale step, colourway and font", () => {
  for (const [k, c] of Object.entries(palette)) {
    assert.ok(committed.includes(c.hex) && committed.includes(c.name) && committed.includes(c.role), `palette ${k}`);
  }
  for (const [k, s] of Object.entries(scales)) for (const [step, h] of Object.entries(s)) assert.ok(committed.includes(h), `${k}-${step}`);
  for (const k of Object.keys(colourways)) assert.ok(committed.includes(`\`${k}\``), `colourway ${k}`);
  for (const t of Object.values(type)) assert.ok(committed.includes(t.family), t.family);
});

test("DESIGN.md names every semantic token of the Angle theme, each theme, the radius and the chart series", () => {
  for (const [k, t] of Object.entries(themes)) {
    assert.ok(committed.includes(`.angle-${k}`), `theme ${k}`);
    for (const token of Object.keys(t.colors)) assert.ok(committed.includes(`\`--${token}\``), `--${token}`);
  }
  assert.ok(committed.includes(radius));
  assert.ok(committed.includes(`--chart-${chartColors.length}`));
  assert.ok(committed.includes(`| \`--ring\` | \`${themes.paper.colors.ring}\` | \`${scales.castleton[300]}\` |`));
  assert.ok(committed.includes(`| \`--sidebar-ring\` | \`${themes.paper.colors["sidebar-ring"]}\` | \`${scales.castleton[300]}\` |`));
  assert.ok(committed.includes(`| \`--primary\` | \`${themes.paper.colors.primary}\` | \`${palette.pear.hex}\` |`));
  assert.ok(committed.includes("`castleton-300`") && committed.includes("Pear is for actions"));
});

test("DESIGN.md lists the Night scale in §2 and explains sunken depth in §6", () => {
  const paletteSection = committed.split("## 3. Typography")[0];
  assert.match(paletteSection, /\| Step \| Pear \| Castleton Green \| Night \|/);
  for (const step of [600, 700, 800, 900, 950]) {
    assert.ok(paletteSection.includes(scales.night[step]), `§2 includes night-${step} (${scales.night[step]})`);
  }
  const layoutSection = committed.split("## 6. Layout: spacing, radius, depth")[1]?.split("## 7.")[0] ?? "";
  assert.match(layoutSection, /`sunken` sits a step below `background` for inset wells/);
});

test("DESIGN.md carries every logo rule, citing the guide's page where it has one", () => {
  for (const r of [...logoRules.do, ...logoRules.dont]) {
    assert.ok(committed.includes(r.page ? `${r.text.replace(/\.$/, "")} (p. ${r.page}).` : r.text), r.text);
  }
  assert.match(committed, /never redraw, re-space or recolour/);
});

test("DESIGN.md ships in the package and resolves as @angleos/brand/DESIGN.md", () => {
  const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: root, encoding: "utf8" }));
  assert.ok(pack.files.some((f) => f.path === "dist/DESIGN.md"));
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(exports["./DESIGN.md"], "./dist/DESIGN.md");
});
