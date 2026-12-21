// The hand-written lib/*.d.ts files match the modules they describe (AngleOS/projects#2091; kb/memory/
// review_brand_dts_sync.md): exports both ways, each export's shape (object keys both ways, recursively), what sample
// calls return, and each option union against the runtime table it names. tests/dts-check.mjs does the comparing;
// the fixture under tests/fixtures/dts-sync/ shows it fails on each kind of drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { checkModule, checkValue, compareUnion, compile, literalUnionAliases, unionMembers } from "./dts-check.mjs";
import * as index from "../lib/index.js";
import * as angleGames from "../lib/angle-games.js";
import { angleGamesLockups } from "../lib/angle-games-marks.js";
import { fonts } from "../lib/fonts.js";
import { angleBrand } from "../lib/manifest.js";
import { ogMotif } from "../lib/og.js";

const LIB = fileURLToPath(new URL("../lib/", import.meta.url));
const FIXTURE = fileURLToPath(new URL("./fixtures/dts-sync/", import.meta.url));
const pairs = (dir) => readdirSync(dir).filter((f) => f.endsWith(".d.ts") && existsSync(join(dir, f.replace(/\.d\.ts$/, ".js"))))
  .map((f) => ({ name: f.replace(/\.d\.ts$/, ""), dts: join(dir, f), js: join(dir, f.replace(/\.d\.ts$/, ".js")) }));
const LIB_PAIRS = pairs(LIB);

// Calls whose declared return type is checked against what they return, by module; `m` is the module.
const SAMPLES = {
  index: [
    'm.fills({ colourway: "night", ground: true })', "m.fills()", "m.logoParts()", 'm.logoParts({ lockup: "icon" })',
    "m.motifParts()", "m.scale(m.palette.pear.hex)", 'm.rgb("#C9E34C")',
  ],
  "angle-games": ['m.themePairs("cream")', 'm.themePairs("dusk")', 'm.colourwayPairs("dusk")', 'm.colourwayPairs("mono-ink")'],
  og: [
    "m.ogPreset()", 'm.ogPreset({ brand: "angle-games" })', "m.ogTheme()", 'm.ogTheme("cream")',
    "m.ogLogo()", 'm.ogLogo({ brand: "angle-games", lockup: "mark" })', "m.ogMotif()", 'm.ogMotif({ brand: "angle-games" })',
  ],
  signature: [
    'm.normalizeSignature({ name: "Ada Example", phones: ["Mobile: 555 0100"], logo: "night" })',
    "m.renderSignature()", "m.clipboardPayload()", 'm.decodeSignatureConfig(m.encodeSignatureConfig({ name: "Ada" }))',
  ],
  manifest: [
    "m.angleBrand()", "m.angleBrand().toPrint()", "m.angleBrand().toUiTheme()", "m.angleBrand().toEmailTheme()",
    "m.angleBrand().toDesignBrand()",
  ],
  fonts: ['m.preloadLinks({ critical: ["Geist-Regular"] })'],
  "angle-games-godot": ["m.tokenData()"],
};

// Each exported literal union, against the runtime keys it names. A union missing here and from DERIVED fails.
const brand = angleBrand();
const lockupAccepts = (k) => { try { brand.toPrint().logoSvg({ lockup: k }); return true; } catch { return false; } };
const schema = JSON.parse(readFileSync(new URL("../dist/schemas/brand-manifest-v1.json", import.meta.url), "utf8"));
const UNIONS = {
  index: {
    PaletteName: Object.keys(index.palette),
    ColourwayName: Object.keys(index.colourways),
    LockupName: Object.keys(index.lockups),
    ScaleStep: Object.keys(index.scales.pear),
    ThemeColor: Object.keys(index.themes.night.colors),
  },
  "angle-games": {
    Hue: Object.keys(angleGames.hues),
    Neutral: Object.keys(angleGames.neutrals),
    ThemeName: Object.keys(angleGames.themes),
    ThemeToken: Object.keys(angleGames.themes.cream.colors),
    ColourwayName: Object.keys(angleGames.colourways),
  },
  og: {
    AngleOgColourway: Object.keys(index.themes),
    AngleGamesOgColourway: Object.keys(angleGames.themes),
    AngleGamesLockupName: Object.keys(angleGamesLockups),
  },
  signature: { SignatureLogo: Object.keys((await import("../lib/signature.js")).SIGNATURE.logos) },
  manifest: {
    FontRole: schema.properties.fonts.items.properties.role.enum,
    LogoLockupKey: Object.keys(brand.toUiTheme().logos),
    EmailColorKey: Object.keys(brand.toEmailTheme().light),
    // PrintBrand.logoSvg's `lockup`: the lockups it draws rather than throws on.
    LockupName: Object.keys(brand.toUiTheme().logos).filter(lockupAccepts),
  },
  fonts: { FontName: [...new Set(fonts.map((f) => f.name))] },
};
// Unions built from other unions (each part is checked above), or with no table of their own.
const DERIVED = {
  og: {
    OgColourway: "AngleOgColourway | AngleGamesOgColourway",
    OgLockupName: "index's LockupName | AngleGamesLockupName",
    OgBrand: "the brands resolveTarget accepts; checked by calling ogTheme/ogLogo below",
  },
};

const ctx = compile(LIB_PAIRS.map((p) => p.dts), Object.fromEntries(
  Object.entries(SAMPLES).map(([name, exprs]) => [join(LIB, `${name}.d.ts`), exprs]),
));

test("the .d.ts files and the sample calls compile without errors", () => {
  assert.deepEqual(ctx.diagnostics, []);
  assert.ok(LIB_PAIRS.length >= 11, `found ${LIB_PAIRS.length} .d.ts files with a module beside them`);
});

for (const { name, dts, js } of LIB_PAIRS) {
  test(`lib/${name}.d.ts declares exactly what lib/${name}.js exports, in the shape it exports it`, async () => {
    assert.deepEqual(await checkModule(ctx, dts, js), []);
  });
}

test("each sample call returns what its .d.ts declares", async () => {
  const problems = [];
  for (const { dts, expr, type } of ctx.samples) {
    const mod = await import(dts.replace(/\.d\.ts$/, ".js"));
    checkValue(ctx.checker, new Function("m", `return (${expr})`)(mod), type, expr, problems);
  }
  assert.deepEqual(problems, []);
  assert.equal(ctx.samples.length, Object.values(SAMPLES).flat().length);
});

test("each exported option union matches the runtime table it names, both ways", () => {
  const problems = [];
  for (const { name, dts } of LIB_PAIRS) {
    for (const alias of literalUnionAliases(ctx, dts)) {
      const runtime = UNIONS[name]?.[alias];
      if (runtime) problems.push(...compareUnion(`${name}.${alias}`, unionMembers(ctx, dts, alias), runtime));
      else if (!DERIVED[name]?.[alias]) problems.push(`${name}.${alias}: no runtime table in UNIONS (or reason in DERIVED)`);
    }
  }
  for (const [name, aliases] of Object.entries(UNIONS)) {
    for (const alias of Object.keys(aliases)) {
      if (!unionMembers(ctx, join(LIB, `${name}.d.ts`), alias)) problems.push(`${name}.${alias}: in UNIONS, not an exported union`);
    }
  }
  assert.deepEqual(problems, []);
});

test("og's OgBrand members are the brands ogLogo accepts", async () => {
  const { ogLogo } = await import("../lib/og.js");
  for (const b of unionMembers(ctx, join(LIB, "og.d.ts"), "OgBrand")) assert.doesNotThrow(() => ogLogo({ brand: b }), b);
  assert.throws(() => ogLogo({ brand: "angle-gamez" }));
});

test("the checker reports each kind of drift in a fixture .d.ts", async () => {
  const [fixture] = pairs(FIXTURE);
  const fctx = compile([fixture.dts]);
  assert.deepEqual(fctx.diagnostics, []);
  const problems = await checkModule(fctx, fixture.dts, fixture.js);
  assert.deepEqual(problems.sort(), [
    "INK.name: declared, not at runtime",
    "INK.text: \"#5F6B66\" isn't number",
    "LOGOS.night.height: at runtime, not declared",
    "LOGOS.night.width: declared, not at runtime",
    "extra: declared, not exported at runtime",
    "render: a function at runtime, declared string",
    "undeclared: exported at runtime, not declared",
  ]);
  assert.deepEqual(compareUnion("mod.Logo", unionMembers(fctx, fixture.dts, "Logo"), Object.keys((await import(fixture.js)).LOGOS)), [
    'mod.Logo: the union has "light", runtime lacks it',
  ]);
});

// projects#302: ogMotif({ color: "<palette name>" }) wrote the name into the SVG, so the motif drew nothing.
const colours = (svg) => [...svg.matchAll(/(?:fill|stroke|stop-color)="([^"]*)"/g)].map((m) => m[1]);
const valid = (c) => /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(c) || c === "none" || /^url\(#[\w-]+\)$/.test(c);
const decoded = (src) => decodeURIComponent(src.replace(/^data:image\/svg\+xml(?:;utf8)?,/, ""));

test("ogMotif draws each palette name as a hex colour", () => {
  const games = [...Object.keys(angleGames.hues), ...Object.keys(angleGames.neutrals), ...Object.keys(angleGames.family)];
  const cases = [
    ...Object.keys(index.palette).flatMap((color) => [{ color }, { brand: "angle", color }]),
    ...games.map((color) => ({ brand: "angle-games", color })),
  ];
  for (const opts of cases) {
    const found = colours(decoded(ogMotif(opts).src));
    assert.ok(found.some((c) => c.startsWith("#")), `${JSON.stringify(opts)} drew no hex colour`);
    assert.deepEqual(found.filter((c) => !valid(c)), [], JSON.stringify(opts));
  }
});
