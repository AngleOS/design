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
  findKeyboardViewport,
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

test("findRawErrorToasts catches single-line, multi-line, and prefixed raw error toasts", () => {
  const bad = [
    "toast.error(err.message);",
    "toast.error(error?.message ?? 'oops');",
    "toast.error(String(err));",
    "toast.error(err.toString());",
    'toast.error("Failed: " + String(err));',
    "toast.error(`Failed: ${String(err)}`);",
    `toast.error(
      err instanceof Error
        ? err.message
        : "Failed",
    );`,
    `toast.error(
      "Could not save",
      { description: err.message },
    );`,
  ].join("\n");
  const hits = findRawErrorToasts(bad, "toasts.tsx");
  assert.equal(hits.length, 8);
  assert.deepEqual(
    hits.map((h) => h.line),
    [1, 2, 3, 4, 5, 6, 7, 12],
  );

  const ok = [
    "// toast.error(err.message) in comment is ignored",
    "/* toast.error(String(err)) in block comment is ignored */",
    "<p>Don't leak raw errors</p>",
    "// toast.error(err.message) after a JSX apostrophe is still masked",
    "toast.error(formatUserError(err));",
    `toast.error(
      formatUserError(err),
      { description: "Try again later." },
    );`,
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

test("findControlSizeOverrides catches hard-coded heights on Button and Input including arrow props and nested cn()", () => {
  const bad = [
    '<Button className="h-9 px-3">Save</Button>',
    '<Button variant="ghost" className="size-8" />',
    '<Input className="min-h-11" />',
    '<Button className={"h-[34px] w-full"}>Go</Button>',
    '<Button onClick={() => save()} className="h-9">Save</Button>',
    '<Input onChange={(e) => set(e.target.value)} className="h-9" />',
    '<Button className={cn({ "opacity-50": disabled }, "h-9")}>Go</Button>',
    '<Button className="md:h-9">Responsive</Button>',
  ].join("\n");
  const hits = findControlSizeOverrides(bad, "controls.tsx");
  assert.equal(hits.length, 8);

  const ok = [
    '<Button size="sm" className="px-6">Save</Button>',
    '<Button size="icon" aria-label="Add"><Plus /></Button>',
    '<Input className="max-h-10" />',
    '<Button onClick={() => save()} className="max-h-12 w-full">Save</Button>',
    '<div className="h-9 size-8 min-h-11" />',
    "<p>Don't override shared control heights</p>",
    '// <Button className="h-9">Commented</Button>',
  ].join("\n");
  assert.deepEqual(findControlSizeOverrides(ok, "ok.tsx"), []);
});

test("findKeyboardViewport flags a viewport without what a phone's keyboard needs", () => {
  const next = [
    'import type { Viewport } from "next";',
    "export const viewport: Viewport = {",
    '  width: "device-width",',
    '  viewportFit: "cover",',
    "};",
  ].join("\n");
  const hits = findKeyboardViewport(next, "app/layout.tsx");
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.rule, "keyboard-viewport");
  assert.equal(hits[0]?.line, 2);
  assert.match(hits[0]?.message ?? "", /interactiveWidget: "resizes-content"/);
  assert.doesNotMatch(hits[0]?.message ?? "", /viewportFit/);

  const meta = '<meta name="viewport" content="width=device-width, initial-scale=1" />';
  assert.match(findKeyboardViewport(meta, "index.html")[0]?.message ?? "", /viewport-fit=cover and interactive-widget/);

  const ok = [
    "export const viewport: Viewport = {",
    '  width: "device-width",',
    '  viewportFit: "cover",',
    '  interactiveWidget: "resizes-content",',
    "};",
    '<meta content="width=device-width, viewport-fit=cover, interactive-widget=resizes-content" name="viewport" />',
    "// export const viewport = {};",
    'const copy = "the viewport";',
  ].join("\n");
  assert.deepEqual(findKeyboardViewport(ok, "app/layout.tsx"), []);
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

test("parseCssColor and contrastRatio handle hex, named keywords, rgb, hsl, oklch units/none, and reject malformed values", () => {
  const black = parseCssColor("#000000");
  const white = parseCssColor("#ffffff");
  assert.ok(black && white);
  assert.equal(Math.round(contrastRatio(black, white)), 21);

  assert.deepEqual(parseCssColor("white"), { r: 1, g: 1, b: 1, a: 1 });
  assert.deepEqual(parseCssColor("black"), { r: 0, g: 0, b: 0, a: 1 });

  const oklchWhite = parseCssColor("oklch(1 0 0)");
  const oklchBlack = parseCssColor("oklch(0 0 0)");
  const oklchAchromatic = parseCssColor("oklch(0.97 0 none)");
  assert.ok(oklchWhite && oklchBlack && oklchAchromatic);
  assert.equal(Math.round(contrastRatio(oklchBlack, oklchWhite)), 21);
  assert.ok(oklchAchromatic.r > 0.9 && oklchAchromatic.g > 0.9 && oklchAchromatic.b > 0.9);

  // Angle units (turn, rad, grad) and percentage chroma (50% = 0.2) match their degree/numeric equivalents.
  const fromDeg = parseCssColor("oklch(0.6 0.2 180deg)");
  const fromTurn = parseCssColor("oklch(0.6 50% 0.5turn)");
  const fromRad = parseCssColor("oklch(0.6 0.2 3.14159265rad)");
  const fromGrad = parseCssColor("oklch(0.6 0.2 200grad)");
  assert.ok(fromDeg && fromTurn && fromRad && fromGrad);
  for (const c of [fromTurn, fromRad, fromGrad]) {
    assert.ok(Math.abs(c.r - fromDeg.r) < 1e-4);
    assert.ok(Math.abs(c.g - fromDeg.g) < 1e-4);
    assert.ok(Math.abs(c.b - fromDeg.b) < 1e-4);
  }

  const hslTurn = parseCssColor("hsl(0.5turn 100% 50%)");
  const hslDeg = parseCssColor("hsl(180deg 100% 50%)");
  assert.ok(hslTurn && hslDeg);
  assert.ok(Math.abs(hslTurn.g - hslDeg.g) < 1e-4 && Math.abs(hslTurn.b - hslDeg.b) < 1e-4);

  const rgbMid = parseCssColor("rgb(118, 118, 118)");
  assert.ok(rgbMid);
  assert.ok(contrastRatio(rgbMid, white) >= 4.5);

  const hslDark = parseCssColor("hsl(0 0% 10%)");
  assert.ok(hslDark);
  assert.ok(contrastRatio(hslDark, white) > 15);

  // Malformed values return undefined instead of silently truncating.
  assert.equal(parseCssColor("oklch(0.5 0.1 20xyz)"), undefined);
  assert.equal(parseCssColor("#12345"), undefined);
  assert.equal(parseCssColor("not-a-colour"), undefined);
});

test("checkThemeTokens and checkThemeContrast detect missing tokens, unparseable colours, translucent surfaces, and omitted trailing semicolons", () => {
  const badTheme = `
    :root {
      --background: #ffffff;
      --foreground: #cccccc;
      --destructive: #ff9999;
      --card: not-a-color;
      --card-foreground: #000000
    }
    .dark {
      --background: #111111;
      --foreground: #222222
    }
  `;
  const tokenIssues = checkThemeTokens(badTheme, { file: "bad.css" });
  assert.ok(tokenIssues.length > 0);
  const contrastIssues = checkThemeContrast(badTheme, { file: "bad.css" });
  assert.ok(contrastIssues.some((v) => v.message.includes(":root: --foreground on --background")));
  assert.ok(contrastIssues.some((v) => v.message.includes(".dark: --foreground on --background")));
  assert.ok(contrastIssues.some((v) => v.message.includes("10% --destructive tint")));
  assert.ok(contrastIssues.some((v) => v.message.includes('unable to parse --card colour value "not-a-color"')));

  // Translucent surfaces composite over the selector's --background rather than ignoring alpha.
  const translucentTheme = `
    :root {
      --background: white;
      --foreground: black;
      --muted: rgba(0, 0, 0, 0.05);
      --muted-foreground: #444444
    }
    .dark {
      --background: #0b0b0b;
      --foreground: #fafafa;
      --muted: oklch(1 0 0 / 10%);
      --muted-foreground: #d4d4d4
    }
  `;
  assert.deepEqual(
    checkThemeContrast(translucentTheme, {
      file: "translucent.css",
      pairs: [
        { foreground: "foreground", background: "background" },
        { foreground: "muted-foreground", background: "muted" },
      ],
    }),
    [],
  );
});

test("checkThemeTokens fails a theme that sets the spacing scale", () => {
  const issues = checkThemeTokens(".dark { --space-md: 1.25rem; }", { file: "roomy.css" });
  assert.ok(issues.some((v) => v.message.startsWith('"--space-md" in .dark: a theme doesn\'t set the spacing scale')));
});

test("neutral, demo, Angle and Angle Games themes pass checkThemeTokens and checkThemeContrast", () => {
  const themes = [
    ["neutral.css", join(root, "themes/neutral.css"), []],
    ["demo-theme.css", join(root, ".storybook/demo-theme.css"), []],
    [
      "brand/theme.css",
      fileURLToPath(import.meta.resolve("@angleos/brand/theme.css")),
      [".angle-night", ".angle-jet", ".angle-castleton", ".angle-pear", ".angle-silver", ".angle-paper"],
    ],
    [
      "brand/angle-games/theme.css",
      fileURLToPath(import.meta.resolve("@angleos/brand/angle-games/theme.css")),
      [".angle-games-cream", ".angle-games-dusk"],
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
  // shadcn radix-nova TabsList uses an intentional 3 px pill inset (`p-[3px]`).
  const tabsPillInsetAllow = ["components/tabs.tsx"];
  // DESIGN.md's rules quote an arbitrary size and spacing (`text-[13px]`, `p-[13px]`) as what not to write.
  const designMdExamplesAllow = ["design-md/index.ts"];
  // BottomSheetRow is a full-width thumb-sized phone action row (44 px), not a --control toolbar button.
  const bottomSheetRowAllow = ["components/bottom-sheet.tsx"];
  // The desktop sidebar's width, offset and labels follow its collapse, and the page's width has to follow it.
  const sidebarLayoutAllow = ["components/sidebar.tsx"];
  // A component library is made of raw elements and spacing classes, so those advisory rules only warn here; the
  // no-slop ones fail.
  const errors = runUiChecks(join(root, "src"), {
    ruleAllow: {
      "arbitrary-scale-values": [...tabsPillInsetAllow, ...designMdExamplesAllow],
      "control-size-overrides": bottomSheetRowAllow,
      "layout-transition": sidebarLayoutAllow,
    },
    failOn: ["eyebrow-label", "idle-animation", "gradient-text", "badge-over-hero", "layout-transition"],
  }).filter((v) => v.severity !== "warning");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    checkArbitraryScaleValues(join(root, "src"), { allow: [...tabsPillInsetAllow, ...designMdExamplesAllow] }),
    [],
  );
  assert.deepEqual(checkControlSizeOverrides(join(root, "src"), { allow: bottomSheetRowAllow }), []);
});
