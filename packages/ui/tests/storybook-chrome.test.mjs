// "Angle Design", Storybook's chrome (.storybook/chrome.ts): the dark-mode addon is registered with dark as the
// default, both themes take every colour and font from @angleos/brand (no hex copies) at WCAG AA, the sidebar logo is a
// file the brand package ships, the sidebar opens on Welcome, and every component has one status tag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { contrast, palette, scale, type } from "@angleos/brand";
import { brandStatic, dark, darkMode, light, title } from "../.storybook/chrome.ts";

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

test("the sidebar logo, favicon and fonts are files @angleos/brand ships", () => {
  const served = (url) => {
    const path = url.replace(/^\.\//, "/");
    const dir = brandStatic.find(({ to }) => to !== "/" && path.startsWith(`${to}/`));
    assert.ok(dir, `${url} is not under a brand static dir`);
    return join(brandDir, dir.from, path.slice(dir.to.length));
  };
  for (const theme of [dark, light]) {
    const file = served(theme.brandImage);
    assert.ok(file.startsWith(join(brandDir, "dist", "logo")), file);
    assert.ok(existsSync(file), file);
  }
  assert.match(dark.brandImage, /-night\.svg$/);
  for (const { from } of brandStatic) assert.ok(existsSync(join(brandDir, from)), from);
  assert.ok(existsSync(join(brandDir, "dist/app-icon/favicon.svg")));
  for (const font of readFileSync(join(brandDir, "lib/fonts.css"), "utf8").matchAll(/url\("\.\.\/(fonts\/[^"]+)"\)/g)) {
    assert.ok(existsSync(join(brandDir, font[1])), font[1]);
  }
});

test("the welcome page comes first and the sidebar runs Foundations, Components, then the blocks", () => {
  assert.match(read("main.ts"), /stories: \["\.\/Welcome\.mdx"/);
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
    "Components/Item",
    "Components/Sidebar",
    "Components/Toaster",
  ]);
});
