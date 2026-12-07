// Tests for @angleos/ui/checks: static UX guideline checks and WCAG theme verification.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertNoViolations,
  checkArbitraryScaleValues,
  checkControlSizeOverrides,
  checkHardCodedColours,
  checkRawErrorToasts,
  checkThemeContrast,
  checkThemeTokens,
  contrastRatio,
  findArbitraryScaleValues,
  findControlSizeOverrides,
  findHardCodedColours,
  findRawErrorToasts,
  formatViolations,
  parseCssColor,
  runUiChecks,
} from "@angleos/ui/checks";

const root = fileURLToPath(new URL("..", import.meta.url));

test("findHardCodedColours catches palette classes, hex literals, and colour functions without false positives", () => {
  const bad = [
    'const a = <div className="bg-zinc-950 text-sm" />;',
    'const b = <div className="border-black/10" />;',
    'const c = { themeColor: "#07120f" };',
    'const d = <div className="bg-[#fff] text-[#07120f]" />;',
    'const e = "color: oklch(0.7 0.1 20)";',
    'const f = "background: rgba(0, 0, 0, 0.5)";',
  ].join("\n");
  const hits = findHardCodedColours(bad, "bad.tsx");
  assert.equal(hits.length, 6);
  assert.deepEqual(
    hits.map((h) => h.line),
    [1, 2, 3, 4, 5, 6],
  );

  const ok = [
    "// issue #264 and #deadbeef in a comment",
    'const a = <div className="bg-muted text-muted-foreground border-border" />;',
    'const b = <span className="text-destructive bg-destructive/10" />;',
    'const c = "See issue #264 for details";',
  ].join("\n");
  assert.deepEqual(findHardCodedColours(ok, "ok.tsx"), []);
});

test("findRawErrorToasts catches raw error messages and allows formatted copy", () => {
  const bad = [
    "toast.error(err.message);",
    "toast.error(error?.message ?? 'oops');",
    "toast.error(String(err));",
    "toast.error(err.toString());",
  ].join("\n");
  const hits = findRawErrorToasts(bad, "toasts.tsx");
  assert.equal(hits.length, 4);
  assert.deepEqual(
    hits.map((h) => h.line),
    [1, 2, 3, 4],
  );

  const ok = [
    "// toast.error(err.message) in comment is ignored",
    "toast.error(formatUserError(err));",
    'toast.error("Could not save changes.");',
  ].join("\n");
  assert.deepEqual(findRawErrorToasts(ok, "ok.tsx"), []);
});

test("findArbitraryScaleValues catches arbitrary px spacing and font sizes", () => {
  const bad = [
    'const a = <div className="p-[13px] gap-2" />;',
    'const b = <div className="gap-[7px] text-[13px]" />;',
    'const c = <span className="mt-[10.5px]" />;',
  ].join("\n");
  const hits = findArbitraryScaleValues(bad, "scale.tsx");
  assert.equal(hits.length, 4);

  const ok = [
    'const a = <div className="p-4 gap-2 text-sm mt-0.5" />;',
    'const b = <div className="gap-[var(--custom-gap)] text-2xl" />;',
  ].join("\n");
  assert.deepEqual(findArbitraryScaleValues(ok, "ok.tsx"), []);
});

test("findControlSizeOverrides catches hard-coded heights on Button and Input only", () => {
  const bad = [
    '<Button className="h-9 px-3">Save</Button>',
    '<Button variant="ghost" className="size-8" />',
    '<Input className="min-h-11" />',
    '<Button className={"h-[34px] w-full"}>Go</Button>',
  ].join("\n");
  const hits = findControlSizeOverrides(bad, "controls.tsx");
  assert.equal(hits.length, 4);

  const ok = [
    '<Button size="sm" className="px-6">Save</Button>',
    '<Button size="icon" aria-label="Add"><Plus /></Button>',
    '<div className="h-9 size-8 min-h-11" />',
  ].join("\n");
  assert.deepEqual(findControlSizeOverrides(ok, "ok.tsx"), []);
});

test("directory runners respect allow-lists, ignore tests/stories, and assertNoViolations formats output", () => {
  const dir = mkdtempSync(join(tmpdir(), "ui-checks-"));
  try {
    mkdirSync(join(dir, "components", "brand"), { recursive: true });
    mkdirSync(join(dir, "features"), { recursive: true });
    writeFileSync(join(dir, "components", "brand", "logo.tsx"), 'export const fill = "#123456";\n');
    writeFileSync(join(dir, "features", "bad.tsx"), 'export const x = () => toast.error(err.message);\n');
    writeFileSync(join(dir, "features", "bad.test.tsx"), 'toast.error(err.message);\n');
    writeFileSync(join(dir, "features", "bad.stories.tsx"), 'export const bg = "bg-red-500";\n');

    assert.deepEqual(checkHardCodedColours(dir, { allow: ["components/brand/"] }), []);
    assert.equal(checkHardCodedColours(dir).length, 1);

    const toastHits = checkRawErrorToasts(dir);
    assert.equal(toastHits.length, 1);
    assert.equal(toastHits[0]?.file, "features/bad.tsx");

    const all = runUiChecks(dir, {
      ruleAllow: { "hard-coded-colours": ["components/brand/"] },
    });
    assert.equal(all.length, 1);
    assert.match(formatViolations(all), /\[no-raw-error-toasts\] features\/bad\.tsx:1:/);
    assert.throws(() => assertNoViolations(all), /UI guideline violations found \(1\)/);

    const disabled = runUiChecks(dir, {
      allow: ["components/brand/"],
      disable: ["no-raw-error-toasts"],
    });
    assert.deepEqual(disabled, []);
    assert.doesNotThrow(() => assertNoViolations(disabled));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("parseCssColor and contrastRatio handle hex, rgb, hsl, and oklch accurately", () => {
  const black = parseCssColor("#000000");
  const white = parseCssColor("#ffffff");
  assert.ok(black && white);
  assert.equal(Math.round(contrastRatio(black, white)), 21);

  const oklchWhite = parseCssColor("oklch(1 0 0)");
  const oklchBlack = parseCssColor("oklch(0 0 0)");
  assert.ok(oklchWhite && oklchBlack);
  assert.equal(Math.round(contrastRatio(oklchBlack, oklchWhite)), 21);

  const rgbMid = parseCssColor("rgb(118, 118, 118)");
  assert.ok(rgbMid);
  assert.ok(contrastRatio(rgbMid, white) >= 4.5);

  const hslDark = parseCssColor("hsl(0 0% 10%)");
  assert.ok(hslDark);
  assert.ok(contrastRatio(hslDark, white) > 15);
});

test("checkThemeTokens and checkThemeContrast detect missing tokens and low contrast", () => {
  const badTheme = `
    :root {
      --background: #ffffff;
      --foreground: #cccccc;
      --destructive: #ff9999;
    }
    .dark {
      --background: #111111;
      --foreground: #222222;
    }
  `;
  const tokenIssues = checkThemeTokens(badTheme, { file: "bad.css" });
  assert.ok(tokenIssues.length > 0);
  const contrastIssues = checkThemeContrast(badTheme, { file: "bad.css" });
  assert.ok(contrastIssues.some((v) => v.message.includes(":root: --foreground on --background")));
  assert.ok(contrastIssues.some((v) => v.message.includes(".dark: --foreground on --background")));
  assert.ok(contrastIssues.some((v) => v.message.includes("10% --destructive tint")));
});

test("neutral, demo, and Angle themes pass checkThemeTokens and checkThemeContrast", () => {
  const themes = [
    ["neutral.css", join(root, "themes/neutral.css"), []],
    ["demo-theme.css", join(root, ".storybook/demo-theme.css"), []],
    [
      "brand/theme.css",
      fileURLToPath(import.meta.resolve("@angleos/brand/theme.css")),
      [".angle-night", ".angle-jet", ".angle-castleton", ".angle-pear", ".angle-silver", ".angle-paper"],
    ],
  ];

  for (const [name, filePath, extraSelectors] of themes) {
    const css = readFileSync(filePath, "utf8");
    assert.deepEqual(checkThemeTokens(css, { file: name, extraSelectors }), [], `${name} tokens`);
    assert.deepEqual(
      checkThemeContrast(css, { file: name, selectors: [":root", ".dark", ...extraSelectors] }),
      [],
      `${name} contrast`,
    );
  }
});

test("@angleos/ui's own source passes all static UX guideline checks", () => {
  assert.deepEqual(runUiChecks(join(root, "src")), []);
  assert.deepEqual(checkArbitraryScaleValues(join(root, "src")), []);
  assert.deepEqual(checkControlSizeOverrides(join(root, "src")), []);
});
