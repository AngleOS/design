// Fail-fast negative contract tests for @angleos/print CLI and option/asset lookups (AngleOS/projects#1481).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  angleGamesPrintBrand,
  anglePrintBrand,
  assertApprovedColourway,
  assertEmbroideryRules,
  renderBusinessCard,
  renderEmbroideryVariant,
  renderSticker,
  renderTeePrint,
  resolveBrandLogoSvg,
  resolveCardColors,
  resolveCardSize,
  resolveGarmentHex,
  resolveStickerShape,
  resolveTeePlacement,
  resolveThreadChart,
} from "../src/index.mjs";
import { runPrintCli } from "../src/cli.mjs";
import { loadPrintBrand, loadPrintFonts } from "../src/node.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

const INVALID_KEYS = ["__invalid__", "invalid", "toString", "constructor", ""];
const samplePerson = { name: "Ada Lovelace", email: "ada@anglehq.net" };

function runBin(binRelPath, args) {
  return spawnSync(process.execPath, [join(root, binRelPath), ...args], { encoding: "utf8" });
}

test("every exported @angleos/print CLI binary exits non-zero on unknown options and subcommands", () => {
  const bins = Object.entries(pkg.bin);
  assert.ok(bins.length > 0, "package.json declares bin entries");

  for (const [name, relPath] of bins) {
    assert.ok(existsSync(join(root, relPath)), `${name} -> ${relPath} exists`);
    for (const args of [["--__invalid__"], ["__invalid__"], ["toString"], ["constructor"]]) {
      const res = runBin(relPath, args);
      assert.notEqual(res.status, 0, `${name} ${args.join(" ")} must exit non-zero`);
    }
  }
});

test("angleos-print CLI subcommands exit non-zero on unknown flags and invalid option values", async () => {
  const out = mkdtempSync(join(tmpdir(), "angleos-print-fail-fast-"));
  const quiet = { log: () => {}, error: () => {} };
  try {
    const cases = [
      // card
      ["card", "--__invalid__"],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--colourway", "__invalid__"],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--colourway", "toString"],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--size", "__invalid__"],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--color-mode", "__invalid__"],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--mockup-width", ""],
      ["card", "--brand", "angle", "--name", "Ada", "--out", out, "--mockup-width", "bogus"],
      // tee
      ["tee", "--__invalid__"],
      ["tee", "--brand", "angle", "--out", out, "--colourway", "__invalid__"],
      ["tee", "--brand", "angle", "--out", out, "--colourway", "toString"],
      ["tee", "--brand", "angle", "--out", out, "--lockup", "__invalid__"],
      ["tee", "--brand", "angle", "--out", out, "--lockup", "toString"],
      ["tee", "--brand", "angle", "--out", out, "--lockup", ""],
      ["tee", "--brand", "angle", "--out", out, "--placement", "__invalid__"],
      ["tee", "--brand", "angle", "--out", out, "--color-mode", "__invalid__"],
      ["tee", "--brand", "angle", "--out", out, "--dpi", ""],
      ["tee", "--brand", "angle", "--out", out, "--mockup-width", ""],
      // polo & hat
      ["polo", "--__invalid__"],
      ["polo", "--brand", "angle", "--out", out, "--colourway", "toString"],
      ["polo", "--brand", "angle", "--out", out, "--lockup", "__invalid__"],
      ["polo", "--brand", "angle", "--out", out, "--lockup", "toString"],
      ["polo", "--brand", "angle", "--out", out, "--thread-chart", "__invalid__"],
      ["polo", "--brand", "angle", "--out", out, "--width-in", ""],
      ["hat", "--__invalid__"],
      ["hat", "--brand", "angle", "--out", out, "--colourway", "__invalid__"],
      ["hat", "--brand", "angle", "--out", out, "--lockup", "toString"],
      ["hat", "--brand", "angle", "--out", out, "--thread-chart", "toString"],
      // sticker
      ["sticker", "--__invalid__"],
      ["sticker", "--brand", "angle", "--out", out, "--colourway", "toString"],
      ["sticker", "--brand", "angle", "--out", out, "--shape", "__invalid__"],
      ["sticker", "--brand", "angle", "--out", out, "--shape", "toString"],
      ["sticker", "--brand", "angle", "--out", out, "--color-mode", "__invalid__"],
      ["sticker", "--brand", "angle", "--out", out, "--dpi", ""],
    ];

    for (const args of cases) {
      const code = await runPrintCli(args, quiet);
      assert.notEqual(code, 0, `runPrintCli(${JSON.stringify(args)}) must return non-zero`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("print asset/option lookups and renderers throw on unknown and prototype keys", () => {
  const angle = loadPrintBrand("angle");
  const angleFonts = loadPrintFonts(angle);
  const angleGames = loadPrintBrand("angle-games");
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);

  const brands = [
    ["anglePrintBrand", anglePrintBrand(), "night"],
    ["angleGamesPrintBrand", angleGamesPrintBrand(), "dusk"],
    ["loadPrintBrand(angle)", angle, "night"],
    ["loadPrintBrand(angle-games)", angleGames, "dusk"],
    ["saltmarsh", saltmarsh, "light"],
  ];

  for (const bad of INVALID_KEYS) {
    assert.throws(() => resolveCardSize(bad), /Unsupported business card size/i);
    assert.throws(() => resolveTeePlacement(bad), /Unsupported T-shirt placement/i);
    assert.throws(() => resolveThreadChart(bad), /Unsupported thread chart/i);
    assert.throws(() => resolveStickerShape(bad), /Unsupported sticker shape/i);

    for (const [label, brand, validCw] of brands) {
      assert.throws(() => brand.logoSvg({ colourway: bad }), /colourway/i, `${label}.logoSvg colourway=${JSON.stringify(bad)}`);
      assert.throws(() => brand.logoSvg({ lockup: bad }), /lockup/i, `${label}.logoSvg lockup=${JSON.stringify(bad)}`);
      assert.throws(
        () => assertApprovedColourway(brand, bad, { requireGround: false }),
        /unapproved colourway/i,
        `${label} assertApprovedColourway(${JSON.stringify(bad)})`,
      );
      assert.throws(
        () => resolveCardColors(brand, bad),
        /unapproved colourway/i,
        `${label} resolveCardColors(${JSON.stringify(bad)})`,
      );
      assert.throws(
        () => resolveGarmentHex(brand, bad),
        /unapproved colourway/i,
        `${label} resolveGarmentHex(${JSON.stringify(bad)})`,
      );
      assert.throws(
        () => resolveGarmentHex(brand, validCw, bad),
        /Invalid hex colour/i,
        `${label} resolveGarmentHex override=${JSON.stringify(bad)}`,
      );
      assert.throws(
        () => resolveBrandLogoSvg(brand, { lockup: bad, colourway: validCw }),
        /lockup/i,
        `${label} resolveBrandLogoSvg lockup=${JSON.stringify(bad)}`,
      );
      assert.throws(
        () => resolveBrandLogoSvg(brand, { lockup: "horizontal", colourway: bad }),
        /colourway/i,
        `${label} resolveBrandLogoSvg colourway=${JSON.stringify(bad)}`,
      );
    }

    // High-level renderers & rule checkers reject unknown/prototype option values.
    assert.throws(() => renderBusinessCard({ brand: angle, person: samplePerson, colourway: bad, fonts: angleFonts }));
    assert.throws(() => renderBusinessCard({ brand: angle, person: samplePerson, size: bad, fonts: angleFonts }));
    assert.throws(() => renderBusinessCard({ brand: angle, person: samplePerson, colorMode: bad, fonts: angleFonts }));
    assert.throws(() => renderTeePrint({ brand: angle, colourway: bad, fonts: angleFonts }));
    assert.throws(() => renderTeePrint({ brand: angle, colourway: "night", lockup: bad, fonts: angleFonts }));
    assert.throws(() => renderTeePrint({ brand: angle, colourway: "night", placement: bad, fonts: angleFonts }));
    assert.throws(() => renderTeePrint({ brand: angle, colourway: "night", colorMode: bad, fonts: angleFonts }));
    assert.throws(() => renderEmbroideryVariant({ brand: angle, product: bad, colourway: "night", fonts: angleFonts }));
    assert.throws(() => renderEmbroideryVariant({ brand: angle, product: "polo", colourway: bad, fonts: angleFonts }));
    assert.throws(() => renderEmbroideryVariant({ brand: angle, product: "polo", colourway: "night", lockup: bad, fonts: angleFonts }));
    assert.throws(() => renderEmbroideryVariant({ brand: angle, product: "polo", colourway: "night", threadChart: bad, fonts: angleFonts }));
    assert.throws(() =>
      assertEmbroideryRules(angle, { product: bad, artworkWidthPt: 252, artworkHeightPt: 36, ops: [{ type: "rect", x: 0, y: 0, w: 252, h: 36, fill: "#FFFFFF" }] }),
    );
    assert.throws(() =>
      assertEmbroideryRules(angle, { product: "polo", lockup: bad, artworkWidthPt: 252, artworkHeightPt: 36, ops: [{ type: "rect", x: 0, y: 0, w: 252, h: 36, fill: "#FFFFFF" }] }),
    );
    assert.throws(() => renderSticker({ brand: angle, shape: bad, colourway: "night", fonts: angleFonts }));
    assert.throws(() => renderSticker({ brand: angle, shape: "icon", colourway: bad, fonts: angleFonts }));
    assert.throws(() => renderSticker({ brand: angle, shape: "icon", colourway: "night", colorMode: bad, fonts: angleFonts }));
  }
});
