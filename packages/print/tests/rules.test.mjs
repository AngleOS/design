// Brand-rule enforcement tests for @angleos/print:
// Every violation (unapproved colourway, clear-space breach, undersized logo, logoRules/contrast, safe-area breach)
// must throw PrintBrandRuleError with the right machine-readable code.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { palette } from "@angleos/brand";
import {
  PrintBrandRuleError,
  angleGamesPrintBrand,
  anglePrintBrand,
  assertCardBrandRules,
  assertLogoAndColorRules,
  renderBusinessCard,
} from "../src/index.mjs";
import { loadPrintBrand, loadPrintFonts } from "../src/node.mjs";

const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

const samplePerson = {
  name: "Ada Lovelace",
  title: "Principal Engineer",
  email: "ada@anglehq.net",
  phone: "+1 (555) 555-0100",
  site: "anglehq.net",
};

test("rejects unapproved colourways and mono (transparent) colourways for solid business cards", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  assert.throws(
    () => renderBusinessCard({ brand: angle, person: samplePerson, colourway: "neon", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );
  assert.throws(
    () => renderBusinessCard({ brand: angle, person: samplePerson, colourway: "mono-white", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );

  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  const saltFonts = loadPrintFonts(saltmarsh);
  assert.throws(
    () => renderBusinessCard({ brand: saltmarsh, person: samplePerson, colourway: "chartreuse", fonts: saltFonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );
  assert.throws(
    () => renderBusinessCard({ brand: saltmarsh, person: samplePerson, colourway: "mono-dark", fonts: saltFonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );
});

test("rejects an undersized logo below MIN_WIDTH (front and back, Angle and Saltmarsh)", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  // Angle horizontal MIN_WIDTH is 96 px = 72 pt; 60 pt must throw UNDERSIZED_LOGO.
  assert.throws(
    () =>
      renderBusinessCard({
        brand: angle,
        person: samplePerson,
        colourway: "night",
        fonts,
        layoutOverrides: { frontLogoWidthPt: 60 },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNDERSIZED_LOGO",
  );
  assert.throws(
    () =>
      renderBusinessCard({
        brand: angle,
        person: samplePerson,
        colourway: "night",
        fonts,
        layoutOverrides: { backLogoWidthPt: 50 },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNDERSIZED_LOGO",
  );

  // Saltmarsh horizontal MIN_WIDTH is 96 px = 72 pt.
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  const saltFonts = loadPrintFonts(saltmarsh);
  assert.throws(
    () =>
      renderBusinessCard({
        brand: saltmarsh,
        person: samplePerson,
        colourway: "light",
        fonts: saltFonts,
        layoutOverrides: { frontLogoWidthPt: 55 },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNDERSIZED_LOGO",
  );
});

test("rejects a clear-space breach against card trim or encroaching text", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  // Move person name right up into the front logo's 1-cap-height clear-space zone.
  assert.throws(
    () =>
      renderBusinessCard({
        brand: angle,
        person: samplePerson,
        colourway: "night",
        fonts,
        layoutOverrides: { nameBaselineY: 36 + 29 },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CLEAR_SPACE_BREACH",
  );

  // Place logo right on the top trim edge, breaching clear space around the logo.
  assert.throws(
    () =>
      renderBusinessCard({
        brand: angle,
        person: samplePerson,
        colourway: "night",
        fonts,
        layoutOverrides: { frontLogoY: 36 + 2 },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CLEAR_SPACE_BREACH",
  );
});

test("rejects logoRules and contrast violations (Pear text on white, low-contrast marks)", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  // Pear text on white/paper ground is explicitly forbidden by logoRules (1.2:1).
  assert.throws(
    () =>
      renderBusinessCard({
        brand: angle,
        person: samplePerson,
        colourway: "paper",
        fonts,
        layoutOverrides: { accentColor: palette.pear.hex },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION" && /Pear/i.test(err.message),
  );

  // Angle's `light` colourway puts Pear mark on white (1.2:1), failing 3:1 logo contrast for accessible cards.
  assert.throws(
    () => renderBusinessCard({ brand: angle, person: samplePerson, colourway: "light", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION",
  );

  // Saltmarsh rule: Terracotta (#9C4A1A) mark on Roast (#241D18) dark ground fails 3:1 contrast.
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  assert.throws(
    () =>
      assertLogoAndColorRules(saltmarsh, {
        groundHex: "#241D18",
        markHex: "#9C4A1A",
        wordHex: "#F5ECE0",
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION",
  );
});

test("rejects safe-area breaches", () => {
  const angle = anglePrintBrand();
  assert.throws(
    () =>
      assertCardBrandRules(angle, {
        colourway: "night",
        trimBox: { x: 36, y: 36, w: 252, h: 144 },
        safeBox: { x: 45, y: 45, w: 234, h: 126 },
        safeElements: [{ x: 40, y: 60, w: 80, h: 12, label: "overflowing line" }],
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "SAFE_AREA_BREACH",
  );
});

test("approved flagship colourways pass all brand rules for Angle, Angle Games, and Saltmarsh", () => {
  for (const [brandSpec, colourways] of [
    ["angle", ["night", "paper"]],
    ["angle-games", ["dusk", "cream"]],
    [saltmarshManifestPath, ["light", "dark"]],
  ]) {
    const brand = loadPrintBrand(brandSpec);
    const fonts = loadPrintFonts(brand);
    for (const colourway of colourways) {
      const card = renderBusinessCard({ brand, person: samplePerson, colourway, fonts });
      assert.ok(card.pdf.byteLength > 1000, `${brand.slug} ${colourway} PDF`);
    }
  }
  // Browser-safe Angle Games helper also matches colourways.
  assert.ok(Object.hasOwn(angleGamesPrintBrand().colourways, "dusk"));
});
