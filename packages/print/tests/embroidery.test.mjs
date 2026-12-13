// Embroidery variant & rule-enforcement tests for @angleos/print (polos & hats).
// Verifies that tests fail on gradients/fades, > 3 colours, strokes or gaps under minimum,
// undersized/oversized hoop dimensions, and low-contrast threads; and verifies valid
// digitizer SVG/PDF, Madeira/Isacord thread lists, and mockup PNGs for Angle, Angle Games, and Saltmarsh.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  EMBROIDERY_AREAS,
  EMBROIDERY_RULES,
  PT_PER_IN,
  PrintBrandRuleError,
  angleGamesPrintBrand,
  anglePrintBrand,
  assertEmbroideryRules,
  mapBrandPaletteToThreads,
  matchThreadColor,
  renderEmbroideryVariant,
  renderHatEmbroidery,
  renderHatMockupSvg,
  renderPoloEmbroidery,
  renderPoloMockupSvg,
} from "../src/index.mjs";
import { loadPrintBrand, loadPrintFonts, renderSvgToPngAsync } from "../src/node.mjs";

const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

function assertValidOutlinedPdf(bytes, { expectedPages, firstPageW, firstPageH }) {
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4\n"), "starts with %PDF-1.4");
  assert.ok(text.trimEnd().endsWith("%%EOF"), "ends with %%EOF");
  assert.match(text, new RegExp(`/Count ${expectedPages}\\b`), `has ${expectedPages} pages`);
  assert.doesNotMatch(text, /\/Font\b/, "zero /Font resources (all text outlined)");
  assert.doesNotMatch(text, /\bTj\b|\bTJ\b/, "zero text-drawing operators");

  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, "has startxref");
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 5), "xref\n");

  const trimMatches = [...text.matchAll(/\/TrimBox \[([^\]]+)\]/g)];
  assert.equal(trimMatches.length, expectedPages);
  const [tx0, ty0, tx1, ty1] = trimMatches[0][1].split(" ").map(Number);
  assert.ok(Math.abs(tx1 - tx0 - firstPageW) < 0.05, `Page 1 TrimBox width ${tx1 - tx0} ≈ ${firstPageW}`);
  assert.ok(Math.abs(ty1 - ty0 - firstPageH) < 0.05, `Page 1 TrimBox height ${ty1 - ty0} ≈ ${firstPageH}`);
}

test("embroidery validation rejects gradients, motif fades, filters, and partial opacity", () => {
  const angle = anglePrintBrand();

  const gradientSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 252 36">` +
    `<defs><linearGradient id="g"><stop offset="0%" stop-color="#E3EF26"/><stop offset="100%" stop-color="#FFFFFF"/></linearGradient></defs>` +
    `<rect x="0" y="0" width="252" height="36" fill="url(#g)"/></svg>`;

  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "polo",
        artworkWidthPt: 252,
        artworkHeightPt: 36,
        svg: gradientSvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_GRADIENT_FORBIDDEN",
  );

  // Angle's own fading line motif must be rejected if injected into embroidery
  const motifFadeSvg = angle.motifSvg({ width: 252, height: 100, color: "pear", peak: 0.8 });
  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "polo",
        artworkWidthPt: 252,
        artworkHeightPt: 100,
        svg: motifFadeSvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_GRADIENT_FORBIDDEN",
  );

  // Partial opacity on flat paths must also fail
  const fadedSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 252 40"><rect x="0" y="0" width="252" height="40" fill="#FFFFFF" opacity="0.6"/></svg>`;
  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "hat",
        artworkWidthPt: 252,
        artworkHeightPt: 40,
        svg: fadedSvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_GRADIENT_FORBIDDEN",
  );
});

test("embroidery validation rejects more than 3 colours and 0 colours", () => {
  const angle = anglePrintBrand();

  const fourColorSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 252 40">` +
    `<rect x="0" y="0" width="50" height="40" fill="#E3EF26"/>` +
    `<rect x="60" y="0" width="50" height="40" fill="#FFFFFF"/>` +
    `<rect x="120" y="0" width="50" height="40" fill="#145237"/>` +
    `<rect x="180" y="0" width="50" height="40" fill="#C8C8C8"/>` +
    `</svg>`;

  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "polo",
        artworkWidthPt: 252,
        artworkHeightPt: 40,
        svg: fourColorSvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_TOO_MANY_COLORS",
  );

  // Also fails end-to-end when rendering a 4-colour custom SVG through renderEmbroideryVariant
  const fonts = loadPrintFonts(angle);
  assert.throws(
    () =>
      renderEmbroideryVariant({
        brand: angle,
        product: "polo",
        colourway: "night",
        fonts,
        overrides: { svg: fourColorSvg },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_TOO_MANY_COLORS",
  );

  const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 252 40"></svg>`;
  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "polo",
        artworkWidthPt: 252,
        artworkHeightPt: 40,
        svg: emptySvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_NO_COLORS",
  );
});

test("embroidery validation rejects strokes and gaps under the minimum", () => {
  const angle = anglePrintBrand();
  const fonts = loadPrintFonts(angle);

  // 1.5 pt stroke is under 3.6 pt (0.05 in) minimum
  const thinStrokeSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 252 48">` +
    `<line x1="10" y1="24" x2="242" y2="24" stroke="#FFFFFF" stroke-width="1.5"/>` +
    `</svg>`;
  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "polo",
        artworkWidthPt: 252,
        artworkHeightPt: 48,
        svg: thinStrokeSvg,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_STROKE_TOO_THIN",
  );

  // Thin client stroke when preserveThinStrokes bypasses auto-thickening
  assert.throws(
    () =>
      renderEmbroideryVariant({
        brand: loadPrintBrand(saltmarshManifestPath),
        product: "polo",
        colourway: "light",
        fonts,
        overrides: { svg: thinStrokeSvg, preserveThinStrokes: true },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_STROKE_TOO_THIN",
  );

  // Angle horizontal lockup scaled to 2.7 in puts letter stems at ~0.043 in (< 0.05 in)
  assert.throws(
    () =>
      renderPoloEmbroidery({
        brand: angle,
        colourway: "night",
        lockup: "horizontal",
        widthIn: 2.7,
        fonts,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_STROKE_TOO_THIN",
  );

  // Gap under 0.04 in (2.88 pt) between two disjoint shapes must fail
  assert.throws(
    () =>
      assertEmbroideryRules(angle, {
        product: "hat",
        artworkWidthPt: 252,
        artworkHeightPt: 48,
        ops: [
          { type: "rect", x: 10, y: 10, w: 60, h: 24, fill: "#FFFFFF" },
          { type: "rect", x: 71.5, y: 10, w: 60, h: 24, fill: "#E3EF26" },
        ],
        gapBoxes: [
          { x: 10, y: 10, w: 60, h: 24, label: "mark" },
          { x: 71.5, y: 10, w: 60, h: 24, label: "wordmark" },
        ],
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_GAP_TOO_NARROW",
  );
});

test("embroidery validation rejects undersized and oversized polo & hat dimensions and low-contrast threads", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  // Polo left-chest horizontal minimum is 2.5 in -> 1.8 in must fail
  assert.throws(
    () => renderPoloEmbroidery({ brand: angle, colourway: "night", lockup: "horizontal", widthIn: 1.8, fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_UNDERSIZED",
  );

  // Polo icon minimum is 1.5 in -> 1.0 in must fail
  assert.throws(
    () => renderPoloEmbroidery({ brand: angle, colourway: "night", lockup: "icon", widthIn: 1.0, fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_UNDERSIZED",
  );

  // Hat front panel minimum is 2.25 in horizontal -> 1.6 in must fail
  assert.throws(
    () => renderHatEmbroidery({ brand: angle, colourway: "night", lockup: "horizontal", widthIn: 1.6, fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_UNDERSIZED",
  );

  // Exceeding hat 4.5 in hoop width must fail
  assert.throws(
    () => renderHatEmbroidery({ brand: angle, colourway: "night", lockup: "horizontal", widthIn: 5.0, fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "EMBROIDERY_OVERSIZED",
  );

  // Pear thread on white garment fails 3:1 contrast
  assert.throws(
    () =>
      renderPoloEmbroidery({
        brand: angle,
        colourway: "night",
        garmentHex: "#FFFFFF",
        fonts,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION",
  );
});

test("maps Angle and client brand palette colours to Madeira and Isacord threads accurately", () => {
  // Madeira Polyneon 40
  const mNight = matchThreadColor("#07120F", { chart: "madeira" });
  assert.equal(mNight.code, "1800");
  assert.equal(mNight.printfulStandard, true);

  const mWhite = matchThreadColor("#FFFFFF", { chart: "madeira" });
  assert.equal(mWhite.code, "1801");
  assert.equal(mWhite.printfulStandard, true);

  const mPear = matchThreadColor("#E3EF26", { chart: "madeira" });
  assert.equal(mPear.code, "1935");
  assert.equal(mPear.name, "Fluorescent Yellow");
  assert.equal(mPear.printfulStandard, false);
  assert.ok(mPear.deltaE > 0, "real catalog RGB approximation has non-zero Delta E");
  assert.match(mPear.note ?? "", /Printful's 15-thread/i);

  const mCastleton = matchThreadColor("#145237", { chart: "madeira" });
  assert.equal(mCastleton.code, "1703");
  assert.equal(mCastleton.name, "Fir Green");
  assert.equal(mCastleton.printfulStandard, false);
  assert.ok(mCastleton.deltaE > 0);

  // Printful-only mode constrains matches to Printful's 15-thread standard set
  const mPearPrintful = matchThreadColor("#E3EF26", { chart: "madeira", printfulOnly: true });
  assert.equal(mPearPrintful.printfulStandard, true);

  // Isacord 40 Polyester
  const iPear = matchThreadColor("#E3EF26", { chart: "isacord" });
  assert.equal(iPear.chart, "isacord");
  assert.equal(iPear.code, "6010");
  assert.equal(iPear.name, "Mountain Dew");
  assert.ok(iPear.deltaE > 0);

  const iCastleton = matchThreadColor("#145237", { chart: "isacord" });
  assert.equal(iCastleton.code, "5324");
  assert.equal(iCastleton.name, "Bright Green");

  const iTerracotta = matchThreadColor("#9C4A1A", { chart: "isacord" });
  assert.equal(iTerracotta.code, "1115");
  assert.equal(iTerracotta.name, "Copper");
  assert.ok(iTerracotta.deltaE > 0);

  // Full palette mapping covers every swatch
  const angle = anglePrintBrand();
  const mapped = mapBrandPaletteToThreads(angle, { chart: "madeira" });
  assert.equal(mapped.length, Object.keys(angle.palette).length);
});

test("Angle Games polo and hat embroidery never bloats filled twinkle strokes across lockups", () => {
  const ag = loadPrintBrand("angle-games");
  const fonts = loadPrintFonts(ag);
  for (const product of ["polo", "hat"]) {
    for (const lockup of ["horizontal", "vertical", "icon"]) {
      const res = renderEmbroideryVariant({ brand: ag, product, colourway: "dusk", lockup, fonts });
      for (const op of res.ops) {
        if (op.fill && op.fill !== "none") {
          assert.equal(
            op.stroke,
            "none",
            `Angle Games ${product} ${lockup}: filled shape (${op.fill}) must not keep a bloated stroke (${op.stroke} ${op.strokeWidth}pt)`,
          );
        }
      }
      assert.doesNotMatch(res.svg, /stroke-width="3\.78"/, `${product} ${lockup} SVG has no bloated 3.78 pt twinkle stroke`);
    }
  }
});

test("renders flat embroidery SVG, 2-page digitizer PDF, thread list and mockup PNG for Angle, Angle Games, and Saltmarsh", async () => {
  const cases = [
    { brand: loadPrintBrand("angle"), colourway: "night", lockup: "horizontal", chart: "madeira" },
    { brand: loadPrintBrand("angle"), colourway: "mono-white", lockup: "icon", chart: "madeira" },
    { brand: loadPrintBrand("angle-games"), colourway: "dusk", lockup: "horizontal", chart: "madeira" },
    { brand: loadPrintBrand(saltmarshManifestPath), colourway: "light", lockup: "horizontal", chart: "isacord" },
    { brand: loadPrintBrand(saltmarshManifestPath), colourway: "dark", lockup: "icon", chart: "madeira" },
  ];

  for (const c of cases) {
    const fonts = loadPrintFonts(c.brand);
    for (const product of ["polo", "hat"]) {
      const res = renderEmbroideryVariant({
        brand: c.brand,
        product,
        colourway: c.colourway,
        lockup: c.lockup,
        threadChart: c.chart,
        fonts,
      });

      assert.ok(res.threads.length >= EMBROIDERY_RULES.minColors && res.threads.length <= EMBROIDERY_RULES.maxColors);
      assert.doesNotMatch(res.svg, /<text\b/i, "embroidery SVG has zero <text>");
      assert.doesNotMatch(res.svg, /linearGradient|radialGradient|url\(#/i, "embroidery SVG has zero gradients");
      assert.match(res.threadListText, new RegExp(c.chart.toUpperCase()));
      const parsedJson = JSON.parse(res.threadListJson);
      assert.equal(parsedJson.threads.length, res.threads.length);

      const area = EMBROIDERY_AREAS[product];
      assertValidOutlinedPdf(res.pdf, {
        expectedPages: 2,
        firstPageW: area.hoopWidthPt,
        firstPageH: area.hoopHeightPt,
      });
    }
  }

  // Browser vs Node byte-for-byte parity for embroidery PDF & SVG
  const nodeBrand = loadPrintBrand("angle");
  const browserBrand = anglePrintBrand();
  const fonts = loadPrintFonts(nodeBrand);
  const fromNode = renderPoloEmbroidery({ brand: nodeBrand, colourway: "night", fonts });
  const fromBrowser = renderPoloEmbroidery({ brand: browserBrand, colourway: "night", fonts });
  assert.equal(Buffer.compare(Buffer.from(fromNode.pdf), Buffer.from(fromBrowser.pdf)), 0);
  assert.equal(fromNode.svg, fromBrowser.svg);

  // Realistic polo & hat mockup PNGs (1600x1200)
  const hatRes = renderHatEmbroidery({ brand: nodeBrand, colourway: "night", fonts });
  const poloMockupPng = await renderSvgToPngAsync(
    renderPoloMockupSvg({ artworkSvg: fromNode.svg, garmentHex: fromNode.meta.garmentHex }),
    { width: 1600 },
  );
  const hatMockupPng = await renderSvgToPngAsync(
    renderHatMockupSvg({ artworkSvg: hatRes.svg, garmentHex: hatRes.meta.garmentHex }),
    { width: 1600 },
  );
  for (const [label, png] of [
    ["polo mockup", poloMockupPng],
    ["hat mockup", hatMockupPng],
  ]) {
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${label} PNG signature`);
    assert.equal(png.readUInt32BE(16), 1600, `${label} width 1600`);
    assert.equal(png.readUInt32BE(20), 1200, `${label} height 1200`);
  }

  // Browser-safe Angle Games helper also renders cleanly
  assert.ok(renderHatEmbroidery({ brand: angleGamesPrintBrand(), colourway: "cream", fonts }).threads.length <= 3);
});
