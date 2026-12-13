// Brand manifest v1 (@angleos/brand/manifest): schema and AOT validator freshness, valid and invalid manifests,
// Saltmarsh client fixture adapters (ui, email, DESIGN.md, print), and angleBrand() parity with Angle's theme,
// email config and DESIGN.md.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkThemeContrast, checkThemeTokens } from "@angleos/ui/checks";
import { designMd } from "@angleos/ui/design-md";
import {
  ANGLE_CDN_BASE,
  BRAND_MANIFEST_SCHEMA_ID,
  BrandManifestError,
  DEFAULT_CLIENT_CDN_BASE,
  angleBrand,
  createBrand,
  validateBrandManifest,
} from "@angleos/brand/manifest";
import { colourways, fontFiles, palette, radius, themes, type } from "@angleos/brand";
import { angle as angleDesignFromSrc } from "../src/design.mjs";
import { compileBrandManifestValidator, formatBrandManifestSchema } from "../src/manifest-schema.mjs";

const root = new URL("..", import.meta.url).pathname;
const saltmarshDir = join(root, "tests/fixtures/saltmarsh");
const saltmarshManifest = JSON.parse(readFileSync(join(saltmarshDir, "brand.json"), "utf8"));

const clone = (v) => structuredClone(v);

test("dist/schemas/brand-manifest-v1.json and dist/manifest/validator.js are current and dependency-free", () => {
  const schemaPath = join(root, "dist/schemas/brand-manifest-v1.json");
  const validatorPath = join(root, "dist/manifest/validator.js");
  assert.equal(readFileSync(schemaPath, "utf8"), formatBrandManifestSchema(), "dist/schemas/brand-manifest-v1.json is stale: run npm run build");
  const validatorSrc = readFileSync(validatorPath, "utf8");
  assert.equal(validatorSrc, compileBrandManifestValidator(), "dist/manifest/validator.js is stale: run npm run build");
  assert.doesNotMatch(validatorSrc, /\b(?:import|require)\s*(?:\(|from\b)/, "AOT validator must have zero runtime dependencies");
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  assert.equal(schema.$id, BRAND_MANIFEST_SCHEMA_ID);
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
});

test("validateBrandManifest accepts valid manifests (Saltmarsh, minimal, Angle)", () => {
  assert.deepEqual(validateBrandManifest(saltmarshManifest), { valid: true, errors: [] });
  assert.deepEqual(validateBrandManifest(angleBrand().manifest), { valid: true, errors: [] });

  const minimal = {
    slug: "acme",
    name: "Acme",
    palette: [{ name: "Blue", hex: "#0B5FFF", role: "Primary accent" }],
    colourways: { light: { ground: "#FFFFFF", mark: "blue", word: "#111111" } },
    theme: "theme.css",
    fonts: [{ role: "sans", family: "Inter" }],
    logos: {
      horizontal: "logo/acme.svg",
      email: { light: "email/acme.png", width: 160, height: 40 },
    },
    publish: { public: ["logo/", "email/"] },
  };
  assert.deepEqual(validateBrandManifest(minimal), { valid: true, errors: [] });
});

test("validateBrandManifest rejects invalid manifests with actionable paths", () => {
  const cases = [
    ["non-object root", null, "/"],
    ["missing required slug", (() => { const m = clone(saltmarshManifest); delete m.slug; return m; })(), /slug/],
    ["uppercase slug", { ...clone(saltmarshManifest), slug: "SaltMarsh" }, /\/slug/],
    ["slug with slash", { ...clone(saltmarshManifest), slug: "a/b" }, /\/slug/],
    ["unknown top-level property", { ...clone(saltmarshManifest), extra: true }, /\/extra/],
    ["non-https url", { ...clone(saltmarshManifest), url: "http://saltmarsh.example" }, /\/url/],
    ["invalid hex colour", { ...clone(saltmarshManifest), palette: [{ name: "Bad", hex: "#FFF", role: "x" }] }, /\/palette\/0\/hex/],
    ["empty palette", { ...clone(saltmarshManifest), palette: [] }, /\/palette/],
    ["empty colourways", { ...clone(saltmarshManifest), colourways: {} }, /\/colourways/],
    ["path traversal in theme", { ...clone(saltmarshManifest), theme: "../secret.css" }, /\/theme/],
    ["absolute path in theme", { ...clone(saltmarshManifest), theme: "/etc/theme.css" }, /\/theme/],
    ["non-css theme", { ...clone(saltmarshManifest), theme: "theme.txt" }, /\/theme/],
    ["unsupported font role", { ...clone(saltmarshManifest), fonts: [{ role: "cursive", family: "Comic" }] }, /\/fonts\/0\/role/],
    ["non-svg horizontal logo", { ...clone(saltmarshManifest), logos: { ...clone(saltmarshManifest.logos), horizontal: "logo/a.png" } }, /\/logos\/horizontal/],
    ["svg email logo (must be png/jpg)", { ...clone(saltmarshManifest), logos: { ...clone(saltmarshManifest.logos), email: { light: "email/a.svg", width: 160, height: 40 } } }, /\/logos\/email\/light/],
    ["non-integer email width", { ...clone(saltmarshManifest), logos: { ...clone(saltmarshManifest.logos), email: { light: "email/a.png", width: 160.5, height: 40 } } }, /\/logos\/email\/width/],
    ["zero email height", { ...clone(saltmarshManifest), logos: { ...clone(saltmarshManifest.logos), email: { light: "email/a.png", width: 160, height: 0 } } }, /\/logos\/email\/height/],
    ["duplicate publish.public", { ...clone(saltmarshManifest), publish: { public: ["email/", "email/"] } }, /\/publish\/public\/1/],
    ["dotfile in publish.public", { ...clone(saltmarshManifest), publish: { public: [".env"] } }, /\/publish\/public\/0/],
    ["non-positive minWidth", { ...clone(saltmarshManifest), rules: { minWidth: { horizontal: 0 } } }, /\/rules\/minWidth\/horizontal/],
  ];

  for (const [label, candidate, expected] of cases) {
    const res = validateBrandManifest(candidate);
    assert.equal(res.valid, false, `${label}: expected invalid`);
    assert.ok(res.errors.length > 0, `${label}: expected at least one error`);
    const formatted = res.errors.map((e) => `${e.path || "/"}: ${e.message}`).join(" | ");
    if (expected instanceof RegExp) assert.match(formatted, expected, label);
    else assert.ok(formatted.includes(expected), `${label}: ${formatted}`);
  }
});

test("createBrand rejects cross-field, path, cdnBase and symlink errors", () => {
  assert.throws(() => createBrand({}, { baseDir: saltmarshDir }), BrandManifestError);
  assert.throws(() => createBrand(saltmarshManifest, { baseDir: "" }), BrandManifestError);
  assert.throws(() => createBrand(saltmarshManifest, { baseDir: join(saltmarshDir, "nope") }), BrandManifestError);
  assert.throws(
    () => createBrand(saltmarshManifest, { baseDir: saltmarshDir, cdnBase: "http://cdn.example/" }),
    /https:/,
  );

  // Unknown colourway palette reference
  const badCw = clone(saltmarshManifest);
  badCw.colourways.light.mark = "nonexistent";
  assert.throws(() => createBrand(badCw, { baseDir: saltmarshDir }), /Unknown palette colour/);

  // Email logo not in publish.public
  const unpubEmail = clone(saltmarshManifest);
  unpubEmail.publish.public = ["logo/"];
  assert.throws(() => createBrand(unpubEmail, { baseDir: saltmarshDir }), /publish\.public/);

  // Missing referenced file on disk
  const missingLogo = clone(saltmarshManifest);
  missingLogo.logos.icon = "logo/missing.svg";
  assert.throws(() => createBrand(missingLogo, { baseDir: saltmarshDir }), /file not found|not found/i);

  // Symlink escaping baseDir is refused
  const tmp = mkdtempSync(join(tmpdir(), "brand-manifest-symlink-"));
  const outside = mkdtempSync(join(tmpdir(), "brand-manifest-outside-"));
  try {
    writeFileSync(join(outside, "secret.css"), ":root { --background: #fff; }");
    mkdirSync(join(tmp, "logo"), { recursive: true });
    mkdirSync(join(tmp, "email"), { recursive: true });
    symlinkSync(join(outside, "secret.css"), join(tmp, "theme.css"));
    writeFileSync(join(tmp, "logo/h.svg"), "<svg/>");
    writeFileSync(join(tmp, "email/e.png"), Buffer.from([137, 80, 78, 71]));
    const symManifest = {
      slug: "sym",
      name: "Sym",
      palette: [{ name: "Ink", hex: "#111111", role: "text" }],
      colourways: { light: { ground: "#FFFFFF", mark: "ink", word: "ink" } },
      theme: "theme.css",
      fonts: [{ role: "sans", family: "Inter" }],
      logos: { horizontal: "logo/h.svg", email: { light: "email/e.png", width: 120, height: 32 } },
      publish: { public: ["logo/", "email/"] },
    };
    assert.throws(() => createBrand(symManifest, { baseDir: tmp }), /Symlink escapes baseDir/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test("createBrand loads Saltmarsh fixture and produces working ui, email, DESIGN.md and print outputs", () => {
  const brand = createBrand(saltmarshManifest, { baseDir: saltmarshDir });
  assert.equal(brand.slug, "saltmarsh");
  assert.equal(brand.name, "Saltmarsh");
  assert.equal(brand.url, "https://saltmarsh.example");
  assert.equal(brand.cdnBase, `${DEFAULT_CLIENT_CDN_BASE}saltmarsh/`);

  // UI adapter
  const ui = brand.toUiTheme();
  assert.equal(ui.themeCssPath, join(saltmarshDir, "theme.css"));
  assert.equal(ui.themeImport, "./theme.css");
  assert.deepEqual(checkThemeTokens(ui.themeCss, { file: "saltmarsh/theme.css" }), []);
  assert.deepEqual(checkThemeContrast(ui.themeCss, { file: "saltmarsh/theme.css" }), []);
  assert.match(ui.logo.svg, /^<svg[^>]*>.*Saltmarsh.*<\/svg>$/s);
  assert.match(ui.logo.dataUri, /^data:image\/svg\+xml,%3Csvg/);
  assert.match(ui.logo.darkSvg ?? "", /^<svg[^>]*>.*#D98D54/s);
  assert.ok(ui.logos.icon && ui.logos["mono-dark"] && ui.logos["mono-light"]);

  // Email adapter (oklch tokens converted to #RRGGBB, CDN logo URLs)
  const email = brand.toEmailTheme();
  assert.equal(email.name, "Saltmarsh");
  assert.equal(email.url, "https://saltmarsh.example");
  assert.equal(email.address, "42 Pier Road, Portland, ME 04101");
  assert.equal(email.radius, "1rem");
  assert.match(email.fontSans ?? "", /Iowan Old Style/);
  assert.equal(email.logo.src, "https://cdn.anglehq.net/brands/saltmarsh/email/saltmarsh-email-light.png");
  assert.equal(email.logo.darkSrc, "https://cdn.anglehq.net/brands/saltmarsh/email/saltmarsh-email-dark.png");
  assert.equal(email.logo.width, 160);
  assert.equal(email.logo.height, 40);
  assert.equal(email.logo.alt, "Saltmarsh");
  for (const scheme of [email.light, email.dark]) {
    assert.ok(scheme && Object.keys(scheme).length >= 16);
    for (const [k, hex] of Object.entries(scheme)) {
      assert.match(hex, /^#[0-9A-F]{6}$/, `${k}: ${hex}`);
    }
  }

  // Custom cdnBase override
  const custom = createBrand(saltmarshManifest, { baseDir: saltmarshDir, cdnBase: "https://assets.saltmarsh.example/brand" });
  assert.equal(custom.toEmailTheme().logo.src, "https://assets.saltmarsh.example/brand/email/saltmarsh-email-light.png");

  // DESIGN.md adapter
  const designBrand = brand.toDesignBrand();
  assert.equal(designBrand.name, "Saltmarsh");
  assert.equal(designBrand.palette?.length, saltmarshManifest.palette.length);
  const md = designMd({ theme: ui.themeCss, brand: designBrand, themeImport: ui.themeImport });
  assert.match(md, /^<!--[\s\S]*# DESIGN\.md: Saltmarsh/m);
  assert.ok(md.includes("Terracotta") && md.includes("#9C4A1A"));
  assert.ok(md.includes("Iowan Old Style"));
  assert.ok(md.includes("1 wave height"));

  // Print adapter (#207)
  const print = brand.toPrint();
  assert.equal(print.slug, "saltmarsh");
  assert.equal(print.name, "Saltmarsh");
  assert.equal(print.palette.terracotta.hex, "#9C4A1A");
  assert.equal(print.colourways.light.groundHex, "#FAF5EE");
  assert.equal(print.colourways["mono-dark"].groundHex, null);
  assert.match(print.logos.dark?.svg ?? "", /#D98D54/);
  assert.match(print.logoSvg({ lockup: "horizontal", colourway: "light" }), /#9C4A1A/);
  assert.match(print.logoSvg({ colourway: "dark" }), /#D98D54/);
  assert.match(print.logoSvg({ colourway: "mono-light" }), /#F5ECE0/);
  assert.match(print.logoSvg({ lockup: "icon" }), /viewBox="0 0 40 40"/);
  assert.match(print.logoSvg({ lockup: "icon", colourway: "light" }), /viewBox="0 0 40 40"/);
  assert.throws(() => print.logoSvg({ lockup: "icon", colourway: "mono-light" }), BrandManifestError);
  assert.throws(() => print.logoSvg({ lockup: "icon", colourway: "dark" }), BrandManifestError);
  assert.throws(() => print.logoSvg({ lockup: "mono-dark" }), /no lockup/);
  assert.throws(() => print.logoSvg({ colourway: "neon" }), /unapproved colourway/);
  assert.throws(() => print.logoSvg({ colourway: "toString" }), /unapproved colourway/);
  assert.throws(() => print.logoSvg({ lockup: "toString" }), /no lockup/);
  assert.throws(() => print.logoSvg({ lockup: "vertical" }), /no lockup/);
  assert.equal(print.rules.clearSpace, "1 wave height");
  assert.equal(print.rules.minWidth.horizontal, 96);
  assert.equal(print.motifSvg, undefined);
});

test("angleBrand() returns the same Brand shape and matches today's Angle theme, email config and DESIGN.md", () => {
  const angle = angleBrand();
  const saltmarsh = createBrand(saltmarshManifest, { baseDir: saltmarshDir });

  // Same top-level Brand shape and methods
  assert.deepEqual(Object.keys(angle).sort(), Object.keys(saltmarsh).sort());
  assert.equal(angle.slug, "angle");
  assert.equal(angle.name, "Angle");
  assert.equal(angle.cdnBase, ANGLE_CDN_BASE);
  assert.deepEqual(validateBrandManifest(angle.manifest), { valid: true, errors: [] });

  // UI adapter matches dist/tokens/theme.css
  const ui = angle.toUiTheme();
  assert.equal(ui.themeImport, "@angleos/brand/theme.css");
  assert.equal(ui.themeCss, readFileSync(join(root, "dist/tokens/theme.css"), "utf8"));
  assert.match(ui.logo.svg, /fill="#145237".*fill="#07120F"/s); // paper colourway
  assert.match(ui.logo.darkSvg ?? "", /fill="#E3EF26".*fill="#FFFFFF"/s); // night colourway

  // DESIGN.md adapter matches src/design.mjs angle() and dist/DESIGN.md byte-for-byte
  const designBrand = angle.toDesignBrand();
  assert.deepEqual(designBrand, angleDesignFromSrc());
  const generated = designMd({ theme: ui.themeCss, brand: designBrand, themeImport: ui.themeImport });
  assert.equal(generated, readFileSync(join(root, "dist/DESIGN.md"), "utf8"));

  // Email adapter matches Angle's Paper/Night themes, Geist stacks, CDN fonts CSS and email logos
  const email = angle.toEmailTheme();
  assert.equal(email.name, "Angle");
  assert.equal(email.url, "https://anglehq.net");
  assert.equal(email.radius, radius);
  assert.equal(email.light.background, themes.paper.colors.background);
  assert.equal(email.light.primary, themes.paper.colors.primary);
  assert.equal(email.dark?.background, themes.night.colors.background);
  assert.equal(email.dark?.primary, themes.night.colors.primary);
  assert.match(email.fontSans ?? "", new RegExp(`^"${type.sans.family}"`));
  assert.match(email.fontMono ?? "", new RegExp(`^"${type.mono.family}"`));
  assert.match(email.fontFaceCss ?? "", /@font-face/);
  assert.equal(email.logo.src, "https://cdn.anglehq.net/brand/email/angle-email-logo-light.png");
  assert.equal(email.logo.darkSrc, "https://cdn.anglehq.net/brand/email/angle-email-logo-night.png");
  assert.equal(email.logo.width, 400);
  assert.equal(email.logo.height, 56);

  // Print adapter matches lib/brand.js and references real font files without copying
  const print = angle.toPrint();
  assert.deepEqual(Object.keys(print.palette).sort(), Object.keys(palette).sort());
  assert.deepEqual(Object.keys(print.colourways).sort(), Object.keys(colourways).sort());
  assert.match(print.logos.dark?.svg ?? "", /fill="#E3EF26"/);
  assert.match(print.logoSvg({ lockup: "horizontal", colourway: "night" }), /fill="#E3EF26"/);
  assert.throws(() => print.logoSvg({ colourway: "neon" }), /unapproved colourway/);
  assert.throws(() => print.logoSvg({ colourway: "toString" }), /unapproved colourway/);
  assert.throws(() => print.logoSvg({ lockup: "mono-dark" }), /no lockup/);
  assert.throws(() => print.logoSvg({ lockup: "constructor" }), /no lockup/);
  assert.equal(typeof print.motifSvg, "function");
  assert.match(print.motifSvg({ width: 200, height: 200 }), /^<svg/);
  const printFontFiles = print.fonts.flatMap((f) => f.files);
  assert.equal(printFontFiles.length, fontFiles.length);
  for (const f of printFontFiles) assert.ok(existsSync(f), `font file exists: ${f}`);
});

test("main entries of @angleos/brand never import the optional manifest subpath, CLI, or validator", () => {
  for (const rel of ["lib/index.js", "lib/brand.js", "lib/marks.js", "lib/svg.js", "lib/theme.js", "lib/react.js", "lib/og.js", "lib/signature.js", "lib/fonts.js"]) {
    const src = readFileSync(join(root, rel), "utf8");
    assert.doesNotMatch(src, /manifest|angle-design/, `${rel} must not import manifest, CLI, or angle-design`);
  }
  const manifestRuntime = readFileSync(join(root, "lib/manifest.js"), "utf8");
  assert.doesNotMatch(manifestRuntime, /manifest-(?:init|publish|cli)/, "lib/manifest.js must not import the init/publish/CLI modules");
});
