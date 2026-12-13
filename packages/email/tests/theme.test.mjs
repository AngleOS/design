// Themes: Angle's passes WCAG AA as it is; a client's theme with a colour that doesn't is fixed, with a warning.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { contrast } from "@angleos/brand";
import { angleBrand, createBrand, validateBrandManifest } from "@angleos/brand/manifest";
import { planBrandPublish } from "@angleos/brand/manifest/publish";
import { angleTheme, createTheme, minContrast, renderEmail, safeDark, safeLight, welcome } from "@angleos/email";

const logo = { src: "https://acme.example/logo.png", width: 120, height: 32, alt: "Acme" };
const pairs = [
  ["foreground", "background"], ["muted-foreground", "background"], ["muted-foreground", "muted"],
  ["card-foreground", "card"], ["primary-foreground", "primary"], ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"], ["destructive", "background"],
];

test("Angle's theme needs no fixing, light or dark", () => {
  assert.deepEqual(angleTheme.warnings, []);
  for (const scheme of ["light", "dark"]) {
    for (const [text, surface] of pairs) {
      const c = angleTheme.tokens[scheme];
      assert.ok(contrast(c[text], c[surface]) >= minContrast, `${scheme} ${text} on ${surface}`);
    }
  }
  assert.match(angleTheme.tokens.fontSans, /^"Geist"/);
  assert.match(angleTheme.tokens.fontFaceCss ?? "", /@font-face/);
});

test("the safe defaults pass AA", () => {
  const theme = createTheme({ name: "Plain", light: {}, logo });
  assert.deepEqual(theme.warnings, []);
  assert.deepEqual(theme.tokens.light, safeLight);
  assert.deepEqual(theme.tokens.dark, safeDark);
});

test("a text colour under 4.5:1 on its surface becomes black or white, with a warning", () => {
  const theme = createTheme({ name: "Acme", light: { primary: "#FFE14D", "primary-foreground": "#FFFFFF", "muted-foreground": "#BBBBBB" }, logo });
  assert.equal(theme.tokens.light["primary-foreground"], "#000000");
  assert.equal(theme.tokens.light["muted-foreground"], "#000000");
  // The fill stays the brand's: only text colours change.
  assert.equal(theme.tokens.light.primary, "#FFE14D");
  assert.match(theme.warnings.join("\n"), /light primary-foreground #FFFFFF on primary #FFE14D is 1\.\d\d:1, under 4\.5:1; using #000000/);
  for (const [text, surface] of pairs) {
    const c = theme.tokens.light;
    assert.ok(contrast(c[text], c[surface]) >= minContrast, `${text} on ${surface}`);
  }
});

test("a colour that isn't #RRGGBB takes the safe default", () => {
  const theme = createTheme({ name: "Acme", light: { primary: "blue" }, dark: { background: "#000" }, logo });
  assert.equal(theme.tokens.light.primary, safeLight.primary);
  assert.equal(theme.tokens.dark.background, safeDark.background);
  assert.equal(theme.warnings.length, 2);
});

test("angleBrand().toEmailTheme() produces the exact angleTheme", () => {
  const fromAdapter = createTheme(angleBrand().toEmailTheme());
  assert.deepEqual(fromAdapter, angleTheme);
});

test("Saltmarsh client manifest produces a valid EmailTheme and renders emails with its CDN logo", async () => {
  const fixtureDir = fileURLToPath(new URL("../../brand/tests/fixtures/saltmarsh", import.meta.url));
  const manifest = JSON.parse(readFileSync(`${fixtureDir}/brand.json`, "utf8"));
  const saltmarsh = createBrand(manifest, { baseDir: fixtureDir });
  const theme = createTheme(saltmarsh.toEmailTheme());
  assert.deepEqual(theme.warnings, []);
  for (const scheme of ["light", "dark"]) {
    for (const [text, surface] of pairs) {
      const c = theme.tokens[scheme];
      assert.ok(contrast(c[text], c[surface]) >= minContrast, `saltmarsh ${scheme} ${text} on ${surface}`);
    }
  }
  const rendered = await renderEmail(
    welcome,
    { name: "Alex", email: "alex@saltmarsh.example", url: "https://saltmarsh.example/start" },
    theme,
  );
  assert.ok(rendered.html.includes("https://cdn.anglehq.net/brands/saltmarsh/email/saltmarsh-email-light.png"));
  assert.ok(rendered.html.includes("Saltmarsh"));

  // Feeding the resolved manifest from `brand publish` switches rendered emails to content-hashed CDN URLs.
  const publishPlan = planBrandPublish({ baseDir: fixtureDir });
  const hashedBrand = createBrand(manifest, { baseDir: fixtureDir, resolvedManifest: publishPlan.resolvedManifest });
  const hashedTheme = createTheme(hashedBrand.toEmailTheme());
  assert.equal(hashedTheme.logo.src, publishPlan.resolvedManifest.logos.email.light);
  assert.equal(hashedTheme.logo.darkSrc, publishPlan.resolvedManifest.logos.email.dark);
  assert.match(hashedTheme.logo.src, /saltmarsh-email-light\.[0-9a-f]{8}\.png$/);
  const hashedRendered = await renderEmail(
    welcome,
    { name: "Alex", email: "alex@saltmarsh.example", url: "https://saltmarsh.example/start" },
    hashedTheme,
  );
  assert.ok(hashedRendered.html.includes(publishPlan.resolvedManifest.logos.email.light));
});

test("brand-manifest-v1.json is a valid Draft 2020-12 JSON Schema and agrees with the AOT validator", () => {
  const schemaPath = fileURLToPath(new URL("../../brand/dist/schemas/brand-manifest-v1.json", import.meta.url));
  const fixtureDir = fileURLToPath(new URL("../../brand/tests/fixtures/saltmarsh", import.meta.url));
  const saltmarsh = JSON.parse(readFileSync(`${fixtureDir}/brand.json`, "utf8"));
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));

  const ajv = new Ajv2020({ allErrors: true });
  const ajvValidate = ajv.compile(schema);

  const samples = [
    saltmarsh,
    angleBrand().manifest,
    { ...saltmarsh, slug: "BAD_SLUG" },
    { ...saltmarsh, extra: 1 },
    { ...saltmarsh, theme: "../escape.css" },
    { ...saltmarsh, logos: { ...saltmarsh.logos, email: { light: "email/x.svg", width: 100, height: 30 } } },
    { ...saltmarsh, publish: { public: ["logo/", "logo/"] } },
  ];

  for (const sample of samples) {
    assert.equal(validateBrandManifest(sample).valid, Boolean(ajvValidate(sample)));
  }
});
