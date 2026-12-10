// @angleos/ui/design-md and angleos-design-md: a client's DESIGN.md from its theme alone is complete (every section,
// token, contrast pair and component) and names nothing of Angle's, and a brand file adds identity without losing any.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as ui from "@angleos/ui";
import { DEFAULT_CONTRAST_PAIRS, findHardCodedColours, measureThemeContrast, parseThemeBlocks } from "@angleos/ui/checks";
import { componentCatalogue, designMd } from "@angleos/ui/design-md";
import { angleNames } from "./angle-names.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const demo = readFileSync(join(root, ".storybook/demo-theme.css"), "utf8");
const md = designMd({ theme: demo, themeImport: "./saltmarsh.css" });
const cli = join(root, "dist/design-md/cli.js");
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8" });

test("DESIGN.md from the demo theme alone has every section, in order", () => {
  const headings = [...md.matchAll(/^## (\d+)\. (.+)$/gm)].map((m) => [Number(m[1]), m[2]]);
  assert.deepEqual(headings.map(([, t]) => t), [
    "Visual theme and atmosphere",
    "Typography",
    "Semantic tokens and themes",
    "Components: which to use",
    "Layout: spacing, radius, depth",
    "States and accessibility",
    "Do's and don'ts",
    "Agent prompt guide",
  ]);
  assert.deepEqual(headings.map(([n]) => n), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.doesNotMatch(md, /Colour palette/, "no palette section without a brand palette");
  assert.match(md, /^# DESIGN\.md\n/m);
  assert.match(md, /@import "\.\/saltmarsh\.css";/);
});

test("it names every token with its light and dark value, the radius and the fonts", () => {
  const { ":root": light, ".dark": dark } = parseThemeBlocks(demo);
  for (const t of ui.themeColors.filter((t) => !t.startsWith("chart-"))) {
    const row = md.split("\n").find((l) => l.startsWith(`| \`--${t}\` |`));
    assert.ok(row, `--${t}`);
    assert.ok(row.includes(`\`${light[t]}\``), `--${t} light`);
    if (dark[t]) assert.ok(row.includes(`\`${dark[t]}\``), `--${t} dark`);
  }
  assert.match(md, /`--chart-1` … `--chart-5`/);
  assert.ok(md.includes(`\`--radius\` is \`${light.radius}\``));
  for (const r of ["sans", "mono", "display"]) assert.ok(md.includes(`\`${light[`font-${r}`]}\``), `font-${r}`);
});

test("it gives every contrast pair's ratio under both themes, as checkThemeContrast measures it", () => {
  const ratios = measureThemeContrast(demo);
  assert.equal(ratios.length, DEFAULT_CONTRAST_PAIRS.length * 2);
  for (const pair of DEFAULT_CONTRAST_PAIRS) {
    const label = pair.label?.replace(/--([\w-]+)/g, "`--$1`") ?? `\`--${pair.foreground}\` on \`--${pair.background}\``;
    const row = md.split("\n").find((l) => l.startsWith(`| ${label} |`));
    assert.ok(row, label);
    for (const sel of [":root", ".dark"]) {
      const { ratio } = ratios.find((m) => m.selector === sel && m.pair === pair);
      assert.ok(row.includes(`${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`), `${label} ${sel}`);
    }
  }
  assert.doesNotMatch(md, /under 4\.5:1|n\/a/, "the demo theme passes every pair");
});

test("it names nothing of Angle's, and no colour but the theme's own", () => {
  assert.deepEqual(angleNames(md), []);
  const values = Object.values(parseThemeBlocks(demo)).flatMap((b) => Object.values(b));
  const stripped = [...new Set(values)].sort((a, b) => b.length - a.length).reduce((s, v) => s.split(v).join(""), md);
  assert.deepEqual(findHardCodedColours(stripped, "DESIGN.md"), []);
  assert.doesNotMatch(stripped, /#[0-9a-f]{3,8}\b/i, "not even a bare hex");
  // The check itself sees a colour the theme doesn't set, written the way DESIGN.md writes colours.
  assert.equal(findHardCodedColours(`${stripped}\n| \`--primary\` | \`#E3EF26\` |`, "DESIGN.md").length, 1);
});

test("every component module has a catalogue entry, and every name in it is a real export", () => {
  const modules = [...readFileSync(join(root, "src/index.ts"), "utf8").matchAll(/from "\.\/components\/([\w-]+)\.js"/g)].map((m) => m[1]);
  const listed = componentCatalogue.flatMap((g) => g.components);
  for (const m of new Set(modules)) {
    if (m === "use-copy") continue; // a hook, which CopyButton is
    assert.ok(listed.some((c) => c.module === m), `components/${m} has no entry in componentCatalogue`);
  }
  for (const c of listed) {
    assert.ok(modules.includes(c.module), `componentCatalogue names ${c.module}, which src/index.ts doesn't export`);
    for (const n of c.names) {
      assert.ok(n in ui, `${n} isn't exported by @angleos/ui`);
      assert.ok(md.includes(`\`${n}\``), n);
    }
  }
});

test("a brand file adds a palette, fonts, sections, rules and prompts", () => {
  const out = designMd({
    theme: demo,
    brand: {
      name: "Saltmarsh",
      themeNames: { light: "Cream", dark: "Roast" },
      palette: [{ name: "Clay", hex: "#B5562F", role: "the main action", token: "clay" }],
      fonts: [{ role: "sans", family: "Iowan Old Style", use: "everything" }],
      sections: [{ title: "The cup", body: "Draw the cup from `cup.svg`." }],
      do: ["Pour slowly."],
      dont: ["Spill."],
      prompts: [
        { ask: "A settings page", answer: "a cosy one." },
        { ask: "A menu board", answer: "chalk on `bg-background`." },
      ],
      beforeFinishing: ["the cup upright"],
      lead: { typography: "LEAD-TYPE" },
      more: { tokens: "MORE-TOKENS" },
    },
  });
  const headings = [...out.matchAll(/^## \d+\. (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings.slice(0, 3), ["Visual theme and atmosphere", "Colour palette and roles", "Typography"]);
  assert.equal(headings.at(-3), "The cup");
  assert.match(out, /^# DESIGN\.md: Saltmarsh$/m);
  assert.match(out, /\| \*\*Clay\*\* \(`clay`\) \| `#B5562F` \| 181, 86, 47 \| the main action \| [\d.]+:1 \| [\d.]+:1 \|/);
  assert.match(out, /\| Role \| Family \| Use \| CSS stack \|\n.*\n\| sans \| \*\*Iowan Old Style\*\* \| everything \|/);
  assert.match(out, /\| Token \| Cream \(light\) \| Roast \(dark\) \| Is \|/);
  assert.match(out, /Do:\n- Pour slowly\./);
  assert.match(out, /Don't:\n- Spill\./);
  assert.match(out, /- "A settings page": a cosy one\./);
  assert.doesNotMatch(out, /"A settings page": `@angleos\/ui`/, "the brand's prompt replaces the default");
  assert.match(out, /- "A menu board": chalk/);
  assert.match(out, /- Before finishing: .*, the cup upright\.$/m);
  assert.match(out, /## 3\. Typography\n\nLEAD-TYPE\n\n\| Role/);
  assert.match(out, /MORE-TOKENS\n\n## 5\. Components/);
});

test("a theme missing a token throws, listing what's missing", () => {
  const partial = demo.replace(/^\s*--caution:.*$/gm, "");
  assert.throws(() => designMd({ theme: partial }), /The theme misses tokens:[\s\S]*caution/);
});

test("angleos-design-md writes the same file, to stdout or -o, and fails on a bad theme or usage", () => {
  const dir = mkdtempSync(join(tmpdir(), "design-md-"));
  const theme = ".storybook/demo-theme.css";
  const out = run("--theme", theme);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(out.stdout, designMd({ theme: demo, themeImport: theme }));

  const brand = join(dir, "brand.json");
  writeFileSync(brand, JSON.stringify({ name: "Saltmarsh" }));
  const file = join(dir, "DESIGN.md");
  const written = run("--theme", theme, "--brand", brand, "--import", "./saltmarsh.css", "-o", file);
  assert.equal(written.status, 0, written.stderr);
  assert.equal(written.stdout, "");
  assert.equal(readFileSync(file, "utf8"), designMd({ theme: demo, brand: { name: "Saltmarsh" }, themeImport: "./saltmarsh.css" }));

  const partial = join(dir, "partial.css");
  writeFileSync(partial, demo.replace(/^\s*--caution:.*$/gm, ""));
  const bad = run("--theme", partial);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /caution/);

  assert.equal(run().status, 2);
  assert.equal(run("--theme", theme, "--nope").status, 2);
  assert.equal(run("--theme", join(dir, "missing.css")).status, 1);
  assert.match(run("-h").stdout, /Usage: angleos-design-md/);
});

test("it sets the motion, prose-measure and rendered-check rules (adapted from gemini-frontend-design, projects#927)", () => {
  const section = (title) => md.split(/^## \d+\. /m).find((s) => s.startsWith(title));
  const motion = section("States and accessibility");
  assert.match(motion, /never\n?\s*`transition-all` or `transition: all`/);
  assert.match(motion, /`duration-\(--duration-fast\)` \(150 ms\) to\n?\s*`duration-\(--duration-slow\)` \(250 ms\) with `ease-out`/);
  assert.match(motion, /the `layout-transition` check/);
  // The old rule, before the motion tokens, is gone, and the rule is said once.
  assert.doesNotMatch(motion, /`duration-150` to `duration-250`/);
  assert.equal(motion.match(/Nothing loops while idle/g)?.length, 1);
  assert.match(motion, /`pressControl` or `pressRow`\. `data-press="off"`/);
  assert.match(motion, /`transform`, `opacity` and `clip-path`/);
  assert.match(motion, /Nothing loops while idle/);
  assert.match(motion, /`prefers-reduced-motion`/);
  assert.match(section("Typography"), /no wider than 65ch \(`max-w-prose`\)[\s\S]*one size/);
  assert.match(
    section("Agent prompt guide"),
    /- Before finishing: .*screenshots at 375 px and at a desktop width \(the first screen and scrolled\)/,
  );
});
