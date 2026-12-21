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
import { ogLogo, ogMotif, ogTheme } from "../lib/og.js";

const LIB = fileURLToPath(new URL("../lib/", import.meta.url));
const FIXTURE = fileURLToPath(new URL("./fixtures/dts-sync/", import.meta.url));
const pairs = (dir) => readdirSync(dir).filter((f) => f.endsWith(".d.ts")).sort()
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
    OgColourway: [...Object.keys(index.themes), ...Object.keys(angleGames.themes)],
    AngleGamesLockupName: Object.keys(angleGamesLockups),
    OgLockupName: [...new Set([...Object.keys(index.lockups), ...Object.keys(angleGamesLockups)])],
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
// Unions with no standalone runtime table of their own (verified by calling the runtime APIs directly below).
const DERIVED = {
  og: {
    OgBrand: "the brands resolveTarget accepts; checked by calling ogLogo below",
  },
};

const ctx = compile(LIB_PAIRS.map((p) => p.dts), Object.fromEntries(
  Object.entries(SAMPLES).map(([name, exprs]) => [join(LIB, `${name}.d.ts`), exprs]),
));

test("every lib/*.d.ts has a sibling .js and compiles with the sample calls without errors", () => {
  const orphans = LIB_PAIRS.filter((p) => !existsSync(p.js)).map((p) => `lib/${p.name}.d.ts`);
  assert.deepEqual(orphans, [], "every lib/*.d.ts must have a matching .js module");
  assert.deepEqual(ctx.diagnostics, []);
  assert.ok(LIB_PAIRS.length >= 11, `found ${LIB_PAIRS.length} .d.ts files`);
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

test("og's option-union members are accepted by ogTheme and ogLogo", () => {
  const ogDts = join(LIB, "og.d.ts");
  for (const b of unionMembers(ctx, ogDts, "OgBrand")) assert.doesNotThrow(() => ogLogo({ brand: b }), b);
  assert.throws(() => ogLogo({ brand: "angle-gamez" }));
  assert.throws(() => ogLogo({ brand: "toString" }));

  for (const cw of unionMembers(ctx, ogDts, "OgColourway")) {
    assert.doesNotThrow(() => ogTheme(cw), `ogTheme(${cw})`);
    assert.doesNotThrow(() => ogLogo({ colourway: cw }), `ogLogo(${cw})`);
  }
  for (const cw of unionMembers(ctx, ogDts, "AngleOgColourway")) {
    assert.doesNotThrow(() => ogLogo({ brand: "angle", colourway: cw }), `angle/${cw}`);
  }
  for (const cw of unionMembers(ctx, ogDts, "AngleGamesOgColourway")) {
    assert.doesNotThrow(() => ogLogo({ brand: "angle-games", colourway: cw }), `angle-games/${cw}`);
  }
  assert.throws(() => ogTheme("mono-night"));
  assert.throws(() => ogTheme("toString"));
  assert.throws(() => ogLogo({ brand: "angle", colourway: "cream" }));
  assert.throws(() => ogLogo({ brand: "angle-games", colourway: "night" }));

  for (const lockup of unionMembers(ctx, join(LIB, "index.d.ts"), "LockupName")) {
    assert.doesNotThrow(() => ogLogo({ brand: "angle", lockup }), `angle/${lockup}`);
  }
  for (const lockup of unionMembers(ctx, ogDts, "AngleGamesLockupName")) {
    assert.doesNotThrow(() => ogLogo({ brand: "angle-games", lockup }), `angle-games/${lockup}`);
  }
  assert.throws(() => ogLogo({ brand: "angle", lockup: "mark" }));
  assert.throws(() => ogLogo({ brand: "angle-games", lockup: "icon" }));
  assert.throws(() => ogLogo({ brand: "angle", lockup: "toString" }));
});

test("the checker reports each kind of drift in a fixture .d.ts", async () => {
  const fixture = { dts: join(FIXTURE, "mod.d.ts"), js: join(FIXTURE, "mod.js") };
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

test("the checker rejects a .d.ts with broken imports or unresolved type references", async () => {
  const fixture = { dts: join(FIXTURE, "unresolved.d.ts"), js: join(FIXTURE, "unresolved.js") };
  const uctx = compile([fixture.dts]);
  assert.ok(uctx.diagnostics.some((d) => d.includes("./no-such-module.js")), `expected missing-module diagnostic, got: ${uctx.diagnostics}`);
  assert.ok(uctx.diagnostics.some((d) => d.includes("NoSuchType")), `expected NoSuchType diagnostic, got: ${uctx.diagnostics}`);
  assert.ok(uctx.diagnostics.some((d) => d.includes("MissingType")), `expected MissingType diagnostic, got: ${uctx.diagnostics}`);
  const problems = await checkModule(uctx, fixture.dts, fixture.js);
  assert.deepEqual(problems.sort(), [
    "BROKEN: unresolved type",
    "IMPORTED: unresolved type",
    "OBJ.field: unresolved type",
  ]);
});

// design#302: ogMotif({ color: "<palette name>" }) wrote the name into the SVG, so the motif drew nothing.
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
