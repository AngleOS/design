// "Angle Design", Storybook's chrome (.storybook/chrome.ts): the dark-mode addon is registered with dark as the
// default, both themes take every colour and font from @angleos/brand (no hex copies) at WCAG AA, the sidebar shows the
// "Angle Design" lockup (.storybook/lockup.ts), the sidebar opens on Welcome, and every component has one status tag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import { contrast, ICON_PATHS, logoParts, palette, scale, type, WORD_PATHS } from "@angleos/brand";
import { brandStatic, dark, darkMode, light, lockupStatic, managerCss, title } from "../.storybook/chrome.ts";
import { EM, fontFile, lockupParts, lockupSvg, schemes, WORD } from "../.storybook/lockup.ts";
import { buildNavGroups, parseStorybookIndexHtml, renderHybridIndexHtml } from "../.storybook/welcome-page.mjs";

const storybook = fileURLToPath(new URL("../.storybook/", import.meta.url));
const read = (file) => readFileSync(join(storybook, file), "utf8");
const brandDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const brandColours = new Set(Object.values(palette).flatMap(({ hex }) => Object.values(scale(hex))));

test("the dark-mode addon is registered, dark by default, and drives the preview", () => {
  assert.match(read("main.ts"), /addons: \[[^\]]*"@storybook-community\/storybook-dark-mode"/);
  assert.match(read("main.ts"), /"@storybook\/addon-docs"/);
  assert.match(read("preview.tsx"), /parameters: \{[\s\S]*\bdarkMode,/);
  // manager.tsx seeds the addon's store so the first paint is already Angle's: the key must be the addon's.
  const addon = readFileSync(fileURLToPath(import.meta.resolve("@storybook-community/storybook-dark-mode/manager")), "utf8");
  const key = addon.match(/STORAGE_KEY = "([^"]+)"/)[1];
  assert.match(read("manager.tsx"), new RegExp(`const STORE = "${key}"`));
  assert.match(read("preview.tsx"), /useDarkMode\(\)/);
  assert.equal(darkMode.current, "dark");
  assert.equal(darkMode.dark, dark);
  assert.equal(darkMode.light, light);
  assert.equal(darkMode.classTarget, "html");
  assert.equal(darkMode.darkClass, "dark");
  assert.match(read("manager.tsx"), /theme: current === "dark" \? dark : light/);
});

test("both themes are Angle's: palette colours only, brand type, no hex literal in the source", () => {
  assert.doesNotMatch(read("chrome.ts"), /#[0-9a-f]{3,8}\b/i);
  assert.equal(dark.base, "dark");
  assert.equal(light.base, "light");
  assert.equal(dark.appBg, palette.night.hex);
  assert.equal(dark.colorSecondary, palette.pear.hex);
  assert.equal(light.appBg, palette.white.hex);
  assert.equal(light.colorSecondary, palette.castleton.hex);
  for (const theme of [dark, light]) {
    const colours = Object.entries(theme).filter(([, v]) => typeof v === "string" && /^(#|rgb|hsl|oklch)/i.test(v));
    assert.ok(colours.length >= 20, `${theme.base}: ${colours.length} colours`);
    for (const [key, value] of colours) assert.ok(brandColours.has(value.toUpperCase()), `${theme.base}.${key} = ${value}`);
    assert.ok(theme.fontBase.startsWith(`"${type.sans.family}"`), theme.fontBase);
    assert.ok(theme.fontCode.startsWith(`"${type.mono.family}"`), theme.fontCode);
    assert.equal(theme.brandTitle, title);
    assert.equal(title, "Angle Design");
    assert.equal(theme.brandUrl, "/brand/");
  }
});

test("text and controls meet WCAG AA on their grounds in both themes", () => {
  for (const t of [dark, light]) {
    const pairs = [
      ["textColor", "appBg", 4.5],
      ["textColor", "appContentBg", 4.5],
      ["textColor", "appHoverBg", 4.5],
      ["textMutedColor", "appBg", 4.5],
      ["textMutedColor", "appContentBg", 4.5],
      ["barTextColor", "barBg", 4.5],
      ["barSelectedColor", "barBg", 4.5],
      ["barHoverColor", "barBg", 4.5],
      ["inputTextColor", "inputBg", 4.5],
      ["colorSecondary", "appContentBg", 4.5],
      ["textInverseColor", "colorSecondary", 4.5],
      ["inputBorder", "inputBg", 3],
    ];
    for (const [fg, bg, min] of pairs) {
      const ratio = contrast(t[fg], t[bg]);
      assert.ok(ratio >= min, `${t.base}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("the favicon and fonts are files @angleos/brand ships", () => {
  for (const { from } of brandStatic) assert.ok(existsSync(join(brandDir, from)), from);
  assert.ok(existsSync(join(brandDir, "dist/app-icon/favicon.svg")));
  for (const font of readFileSync(join(brandDir, "lib/fonts.css"), "utf8").matchAll(/url\("\.\.\/(fonts\/[^"]+)"\)/g)) {
    assert.ok(existsSync(join(brandDir, font[1])), font[1]);
  }
});

test("the sidebar shows the “Angle Design” lockup: Angle's logo as is, then DESIGN outlined from the brand's mono face", () => {
  // main.ts writes both lockups and serves them where each theme's brandImage points.
  assert.match(read("main.ts"), /writeLockups\(lockupDir, title\)/);
  assert.match(read("main.ts"), /\{ from: lockupDir, to: lockupStatic \}/);
  assert.doesNotMatch(read("lockup.ts"), /#[0-9a-f]{3,8}\b/i);
  assert.match(managerCss, /\.sidebar-header img\[alt="Angle Design"\] \{ max-width: 100% !important; \}/);
  const font = opentype.parse(readFileSync(fontFile).buffer);
  assert.ok(fontFile.startsWith(join(brandDir, "fonts")) && fontFile.endsWith("-Regular.ttf"), fontFile);
  assert.equal(WORD, "DESIGN");
  for (const [scheme, theme] of [["dark", dark], ["light", light]]) {
    assert.equal(theme.brandImage, `.${lockupStatic}/angle-design-${scheme}.svg`);
    const svg = lockupSvg(scheme, title);
    assert.match(svg, /role="img" aria-label="Angle Design"><title>Angle Design<\/title>/);
    // The logo is the brand's own, in its colourway: every path exact, nothing redrawn or recoloured.
    const { colourway } = schemes[scheme];
    assert.ok(svg.includes(logoParts({ colourway }).body), scheme);
    for (const d of [...ICON_PATHS, ...WORD_PATHS]) assert.ok(svg.includes(`<path d="${d}"/>`), `${scheme}: ${d.slice(0, 20)}`);
    // DESIGN is paths, not text (an <img> can't load the font): one glyph per letter, with the font's outlines.
    assert.doesNotMatch(svg, /<text|font-family/);
    const p = lockupParts(scheme);
    assert.equal(p.glyphs.length, WORD.length);
    [...WORD].forEach((c, i) => assert.equal(p.glyphs[i].match(/[MLQCZ]/g).length, font.charToGlyph(c).path.commands.filter(({ type }) => type !== "Z").length, c));
    // filmkit's proportions: DESIGN 0.62em beside a 0.9em logo, its caps centred on the logo.
    assert.ok(Math.abs(p.size / p.height - EM.size / EM.logo) < 1e-9);
    assert.ok(Math.abs(p.baseline - p.cap / 2 - p.height / 2) < 1e-9);
    assert.ok(p.width > p.logo.width + EM.gap * (p.height / EM.logo));
    // In a brand colour, readable on the sidebar: Pear on Night, Castleton on white.
    for (const [, fill] of svg.matchAll(/fill="([^"]+)"/g)) assert.ok(brandColours.has(fill.toUpperCase()), `${scheme}: ${fill}`);
    assert.equal(p.fill, palette[scheme === "dark" ? "pear" : "castleton"].hex);
    const ratio = contrast(p.fill, theme.appBg);
    assert.ok(ratio >= 4.5, `${scheme}: DESIGN on the sidebar is ${ratio.toFixed(2)}:1`);
  }
});

test("the welcome page comes first and the sidebar runs Foundations, Components, then the blocks", () => {
  assert.match(read("main.ts"), /stories: async \(\) => \{[\s\S]*?return \["\.\/Welcome\.mdx"/);
  assert.match(read("Welcome.mdx"), /<Meta title="Welcome" \/>/);
  assert.match(read("main.ts"), /storySorts: \[\{ order: \["Welcome", "Foundations", "Components", "Marketing", "Docs"/);
  assert.match(read("preview.tsx"), /grid: \{ cellSize: 8\b/);
});

test("every component carries exactly one status tag, and the sidebar badges the non-stable ones", () => {
  const statuses = ["stable", "experimental", "deprecated"];
  assert.match(read("preview.tsx"), /\btags: \["stable"\]/);
  assert.match(read("manager.tsx"), /STATUS_TAGS = \["experimental", "deprecated"\]/);
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const experimental = [];
  for (const file of readdirSync(src, { recursive: true }).filter((f) => f.endsWith(".stories.tsx"))) {
    const code = readFileSync(join(src, file), "utf8");
    const meta = code.match(/^const meta = \{[\s\S]*?^\} satisfies/m)?.[0] ?? "";
    assert.ok(meta, `${file}: no meta`);
    const tags = JSON.parse(meta.match(/^ {2}tags: (\[[^\]]*\])/m)?.[1] ?? "[]");
    const status = new Set(["stable"]);
    for (const tag of tags) tag.startsWith("!") ? status.delete(tag.slice(1)) : status.add(tag);
    const own = statuses.filter((s) => status.has(s));
    assert.equal(own.length, 1, `${file}: ${own.join(", ") || "no status"}`);
    // A status belongs to the whole component: none on a single story.
    assert.equal(code.replace(meta, "").match(/tags: \[[^\]]*"!?(stable|experimental|deprecated)"/), null, file);
    if (own[0] === "experimental") experimental.push(meta.match(/title: "([^"]+)"/)[1]);
  }
  assert.deepEqual(experimental.sort(), [
    "Components/CodeBlock",
    "Components/CopyButton",
    "Components/EmptyState",
    "Components/Item",
    "Components/Page",
    "Components/PageHeader",
    "Components/PageSkeleton",
    "Components/PageTransition",
    "Components/SectionCard",
    "Components/SectionNav",
    "Components/Sidebar",
    "Components/Toaster",
    "Labs/CSS-first overlays",
  ]);
});

test("Storybook performance, SEO, source maps, fallback fonts and a11y chrome wiring (design#234)", () => {
  // Meta description and sidebar logo preload in manager-head.html.
  const headHtml = read("manager-head.html");
  assert.match(headHtml, /<meta\s+name="description"\s+content="[^"]+"/);
  assert.match(headHtml, /<link\s+rel="preload"\s+as="image"\s+href="\.\/angle\/design\/angle-design-dark\.svg"\s+fetchpriority="high"/);

  // Metric-matched font fallbacks prevent web-font layout shift in docs and chrome.
  assert.ok(dark.fontBase.includes(`"${type.sans.family} Fallback"`), dark.fontBase);
  assert.ok(dark.fontCode.includes(`"${type.mono.family} Fallback"`), dark.fontCode);
  assert.ok(light.fontBase.includes(`"${type.sans.family} Fallback"`), light.fontBase);
  assert.ok(light.fontCode.includes(`"${type.mono.family} Fallback"`), light.fontCode);

  // Production static build publishes source maps, drops dev-only addon-vitest, and avoids 404 on build.json.
  const mainTs = read("main.ts");
  assert.match(mainTs, /sourcemap:\s*true/);
  assert.match(mainTs, /isStaticBuild\s*\?\s*\[\]\s*:\s*\["@storybook\/addon-vitest"\]/);
  assert.match(mainTs, /fileName:\s*"build\.json"/);

  // Manager patches mobile navigation button accessible name (WCAG 2.5.3) and sidebar logo priority + dimensions.
  const managerTsx = read("manager.tsx");
  assert.match(managerTsx, /Open navigation menu/);
  assert.match(managerTsx, /\$\{visible\} — Open navigation menu/);
  assert.match(managerTsx, /setAttribute\("fetchpriority",\s*"high"\)/);

  // Welcome.mdx reserves height around the async Sections story to prevent CLS in full Storybook mode.
  assert.match(read("Welcome.mdx"), /welcome-sections-slot/);
  assert.match(read("storybook.css"), /\.welcome-sections-slot\s*\{[\s\S]*min-height:/);

  // Lighthouse gate runs blocking under the `docs` preset on both `/` and `/?path=/docs/welcome--docs`,
  // using .storybook/lighthouse.config.json to skip public-surface-only llms.txt / ARD checks.
  const lhConfig = JSON.parse(read("lighthouse.config.json"));
  assert.deepEqual(lhConfig, { agentReadiness: { llmsTxt: "off", ard: "off" } });
  const lhWorkflow = readFileSync(new URL("../../../.github/workflows/lighthouse-storybook.yml", import.meta.url), "utf8");
  assert.match(lhWorkflow, /\bpreset:\s*docs\b/);
  assert.match(lhWorkflow, /\bblocking:\s*true\b/);
  assert.match(lhWorkflow, /\bconfig-path:\s*\.storybook\/lighthouse\.config\.json\b/);
  assert.match(lhWorkflow, /\/\?path=\/docs\/welcome--docs/);
});

test("static Welcome hybrid index.html renders instant landing page and boots Storybook for story paths", () => {
  const fakeStock = `<!DOCTYPE html><html><head>
<meta name="description" content="Angle Design test description." />
<link href="./sb-manager/runtime.js" rel="modulepreload" />
<script>window.__ANGLE_LOCKUP_SIZE__={"width":294,"height":23};</script>
<style>/* The brand's fonts */ body {}</style>
</head><body>
<div id="root"></div>
<script>
window['FEATURES'] = {"docs": true};
</script>
<script type="module">
import './sb-manager/globals-runtime.js';
import './sb-addons/docs-2/manager-bundle.js';
import './sb-manager/runtime.js';
</script>
</body></html>`;

  const parsed = parseStorybookIndexHtml(fakeStock);
  assert.deepEqual(parsed.imports, [
    "./sb-manager/globals-runtime.js",
    "./sb-addons/docs-2/manager-bundle.js",
    "./sb-manager/runtime.js",
  ]);
  assert.equal(parsed.description, "Angle Design test description.");
  assert.throws(() => parseStorybookIndexHtml("<html></html>"), /window\['FEATURES'\]/);

  const fakeIndex = {
    entries: {
      "welcome--docs": { id: "welcome--docs", title: "Welcome", type: "docs", tags: ["docs"] },
      "welcome-sections--sections": { id: "welcome-sections--sections", title: "Welcome sections", type: "story", tags: ["!dev"] },
      "components-button--default": { id: "components-button--default", title: "Components/Button", type: "story", tags: ["stable"] },
      "components-codeblock--default": { id: "components-codeblock--default", title: "Components/CodeBlock", type: "story", tags: ["experimental"] },
      "foundations-colour--guidelines": { id: "foundations-colour--guidelines", title: "Foundations/Colour", type: "story", tags: ["stable"] },
      "email-templates-welcome--light": { id: "email-templates-welcome--light", title: "Email/Templates/Welcome", type: "story", tags: ["stable"] },
    },
  };
  const groups = buildNavGroups(fakeIndex);
  assert.deepEqual(groups.map((g) => g.name), ["Foundations", "Components", "Email"]);
  assert.equal(groups.flatMap((g) => g.items).some((i) => i.label.includes("Welcome sections")), false);
  const codeBlock = groups.find((g) => g.name === "Components").items.find((i) => i.label === "CodeBlock");
  assert.equal(codeBlock.status, "experimental");
  assert.equal(codeBlock.href, "./?path=/story/components-codeblock--default");

  const html = renderHybridIndexHtml({
    stockHtml: fakeStock,
    indexJson: fakeIndex,
    darkLockupSvg: lockupSvg("dark", title),
    lightLockupSvg: lockupSvg("light", title),
    title,
  });
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
  assert.equal([...head.matchAll(/<title>/g)].length, 1, "exactly one <title> in <head>");
  assert.match(html, /<meta name="description" content="Angle Design test description\." \/>/);
  assert.doesNotMatch(html, /sb-manager\/runtime\.js" rel="modulepreload"/, "no eager Storybook manager preload on landing");
  assert.match(html, /rel="preload"[^>]*as="font"[^>]*crossorigin="anonymous"/);
  assert.ok(html.includes(lockupSvg("dark", title)), "inline dark SVG lockup");
  assert.ok(html.includes(lockupSvg("light", title)), "inline light SVG lockup");
  assert.doesNotMatch(html, /<h3\b/, "no skipped heading level between h1 and h2");
  assert.match(html, /window\['FEATURES'\] = \{"docs": true\};/);
  assert.match(html, /\.\/sb-manager\/runtime\.js/);
});
