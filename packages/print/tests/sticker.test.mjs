// End-to-end and brand-rule tests for @angleos/print die-cut stickers:
// - Four shapes (icon, horizontal, badge, motif) across Angle, Angle Games, and Saltmarsh (createBrand() manifest)
// - Vector PDF with /Separation /CutContour spot colour, overprint /ExtGState, Artwork & CutContour /OCG layers,
//   0.125 in bleed, and zero /Font objects (100% outlined paths)
// - Vector SVG with separate Artwork and CutContour layers; parses emitted SVG paths to prove CutContour exists
//   and is strictly offset outside all foreground artwork
// - Transparent 300 DPI PNG with exact pixel dimensions and embedded pHYs 300 DPI chunk
// - Die-cut sticker-sheet mockup PNG (1600×1100)
// - CLI (`angle-brand print sticker`), browser/CLI byte-for-byte PDF parity, and brand-rule violation checks.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { palette } from "@angleos/brand";
import {
  CUT_CONTOUR_HEX,
  CUT_CONTOUR_SPOT_NAME,
  PrintBrandRuleError,
  STICKER_SHAPES,
  anglePrintBrand,
  assertCutContour,
  collectArtworkPoints,
  measureCutContourClearance,
  parseSvgPathData,
  parseSvgToVectorShapes,
  readPngMetadata,
  renderSticker,
  renderStickerSet,
  renderStickerSheetMockupSvg,
} from "../src/index.mjs";
import {
  generateStickerFiles,
  loadPrintBrand,
  loadPrintFonts,
  renderStickerToPngAsync,
  renderSvgToPngAsync,
} from "../src/node.mjs";
import { runPrintCli } from "../src/cli.mjs";

const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const brandCli = join(brandPkgDir, "lib/cli.js");
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

/** Verifies sticker PDF 1.5 structure, xref offsets, boxes, /Separation /CutContour spot, /OCG layers, and zero /Font. */
function assertValidStickerPdf(bytes, { colorMode = "cmyk" } = {}) {
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.5\n"), "starts with %PDF-1.5 (Optional Content layers)");
  assert.ok(text.trimEnd().endsWith("%%EOF"), "ends with %%EOF");

  // Verify xref table byte offsets point to real `<n> 0 obj` records.
  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, "has startxref");
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 5), "xref\n", "startxref points to xref");
  const xrefSection = text.slice(xrefPos, text.indexOf("trailer", xrefPos));
  const entries = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.ok(entries.length >= 8, `expected catalog, pages, info, page, stream, spot fn, gs, ocg objects; got ${entries.length}`);
  entries.forEach((m, idx) => {
    const off = Number(m[1]);
    assert.ok(text.slice(off, off + 20).startsWith(`${idx + 1} 0 obj\n`), `object ${idx + 1} offset ${off} matches`);
  });

  // Boxes
  assert.match(text, /\/MediaBox \[/, "has /MediaBox");
  assert.match(text, /\/BleedBox \[/, "has /BleedBox");
  assert.match(text, /\/TrimBox \[/, "has /TrimBox");
  assert.match(text, /\/ArtBox \[/, "has /ArtBox");

  // Named spot colour & overprint + PDF layers
  assert.match(text, /\/Separation \/CutContour \/DeviceCMYK/, "defines /Separation /CutContour spot colour");
  assert.match(text, /\/OP true/, "enables overprint on CutContour stroke");
  assert.match(text, /\/OCProperties/, "defines /OCProperties layers in catalog");
  assert.match(text, /\/Type \/OCG \/Name \(Artwork\)/, "has Artwork PDF layer");
  assert.match(text, /\/Type \/OCG \/Name \(CutContour\)/, "has CutContour PDF layer");
  assert.match(text, /\/OC \/OC0 BDC/, "opens Artwork marked content");
  assert.match(text, /\/OC \/OC1 BDC/, "opens CutContour marked content");
  assert.match(text, /\/CS0 CS 1 SCN/, "strokes CutContour with 100% spot colour");
  assert.match(text, /0\.25 w/, "hairline 0.25 pt CutContour stroke");

  // Outlined fonts: zero /Font dictionaries and zero Tj/TJ operators
  assert.doesNotMatch(text, /\/Font\b/, "PDF has zero /Font resources (all text outlined)");
  assert.doesNotMatch(text, /\bTj\b|\bTJ\b/, "PDF has zero text-showing operators");

  if (colorMode === "cmyk") {
    assert.match(text, /\bk\n/, "DeviceCMYK operators present");
  } else {
    assert.match(text, /\brg\n/, "DeviceRGB operators present");
  }
}

/**
 * Parses the emitted CutContour SVG directly and independently proves:
 * 1. Separate Artwork and CutContour layers exist, with zero `<text>` elements.
 * 2. The `<path id="cut-contour">` exists, is closed (`Z`), and uses the vendor CutContour stroke.
 * 3. Every parsed foreground artwork point sits strictly inside the parsed cut path with positive clearance.
 */
function assertParsedSvgCutContourOffset(cutSvg, minExpectedClearancePt = 5.5) {
  assert.doesNotMatch(cutSvg, /<text\b/i, "SVG has zero <text> tags (100% outlined)");
  assert.match(cutSvg, /id="Artwork"[^>]*inkscape:label="Artwork"/, "has Artwork SVG layer");
  assert.match(
    cutSvg,
    new RegExp(`id="CutContour"[^>]*inkscape:label="${CUT_CONTOUR_SPOT_NAME}"[^>]*data-spot-color="${CUT_CONTOUR_SPOT_NAME}"`),
    "has CutContour SVG layer",
  );

  const cutPathMatch = cutSvg.match(/<path[^>]*id="cut-contour"[^>]*data-cut-contour="true"[^>]*d="([^"]+)"[^>]*>/);
  assert.ok(cutPathMatch, "emitted SVG contains <path id=\"cut-contour\" data-cut-contour=\"true\">");
  assert.match(cutPathMatch[0], new RegExp(`stroke="${CUT_CONTOUR_HEX}"`), "CutContour stroke uses 100% magenta #EC008C");

  const parsedCutCmds = parseSvgPathData(cutPathMatch[1]);
  assert.ok(parsedCutCmds.length >= 4, "parsed cut contour has path geometry");
  assert.ok(parsedCutCmds.some((c) => c.type === "Z"), "parsed cut contour is closed");

  // Extract only the <g id="Foreground"> artwork group and parse its vector geometry independently.
  const fgMatch = cutSvg.match(/<g id="Foreground" data-foreground="true">([\s\S]*?)<\/g><\/g><g id="CutContour"/);
  assert.ok(fgMatch, "emitted SVG has <g id=\"Foreground\"> group inside Artwork layer");
  const vbMatch = cutSvg.match(/viewBox="([^"]+)"/);
  assert.ok(vbMatch, "emitted SVG has viewBox");
  const fgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbMatch[1]}">${fgMatch[1]}</svg>`;
  const parsedFg = parseSvgToVectorShapes(fgSvg);
  assert.ok(parsedFg.shapes.length > 0, "Foreground layer contains parsed vector artwork shapes");

  const { points } = collectArtworkPoints(
    parsedFg.shapes.map((s) => ({
      type: "path",
      commands: s.commands,
      fill: s.fill,
      stroke: s.stroke,
      strokeWidth: s.strokeWidth,
    })),
  );
  const clearance = measureCutContourClearance(points, parsedCutCmds);
  assert.equal(clearance.allInside, true, `all foreground points must sit inside CutContour (outside: ${clearance.outsideCount})`);
  assert.equal(clearance.outsideCount, 0, "zero foreground points outside CutContour");
  assert.ok(
    clearance.minClearancePt >= minExpectedClearancePt,
    `parsed CutContour clearance ${clearance.minClearancePt.toFixed(2)} pt >= ${minExpectedClearancePt} pt`,
  );
  return clearance;
}

test("all four sticker shapes render valid CutContour PDFs, SVGs with verified outward offset, and 300 DPI PNGs for Angle, Angle Games, and Saltmarsh", async () => {
  const cases = [
    { spec: "angle", colourways: ["night", "paper"] },
    { spec: "angle-games", colourways: ["dusk", "cream"] },
    { spec: saltmarshManifestPath, colourways: ["light", "dark"] },
  ];

  for (const { spec, colourways } of cases) {
    const brand = loadPrintBrand(spec);
    const fonts = loadPrintFonts(brand);

    for (const colourway of colourways) {
      const set = renderStickerSet({ brand, colourway, colorMode: "cmyk", fonts });
      assert.deepEqual(set.shapes, [...STICKER_SHAPES]);

      for (const shape of STICKER_SHAPES) {
        const st = set.stickers[shape];
        assert.ok(st, `${brand.slug} ${colourway} ${shape} rendered`);
        assertValidStickerPdf(st.pdf, { colorMode: "cmyk" });
        assertParsedSvgCutContourOffset(st.cutSvg, 5.5);

        // Trimmed SVG has no CutContour stroke and no <text> tags
        assert.doesNotMatch(st.trimmedSvg, /data-cut-contour="true"/);
        assert.doesNotMatch(st.trimmedSvg, /<text\b/i);
      }

      // Check 300 DPI PNG on badge (exact 3x3 in = 900x900 px) and icon for each brand's flagship colourway
      if (colourway === colourways[0]) {
        const badgePng = await renderStickerToPngAsync(set.stickers.badge);
        const badgeMeta = readPngMetadata(badgePng);
        assert.equal(badgeMeta.width, 900, `${brand.slug} 3 in badge is 900 px wide at 300 DPI`);
        assert.equal(badgeMeta.height, 900, `${brand.slug} 3 in badge is 900 px tall at 300 DPI`);
        assert.equal(badgeMeta.dpiX, 300, `${brand.slug} PNG pHYs X DPI is 300`);
        assert.equal(badgeMeta.dpiY, 300, `${brand.slug} PNG pHYs Y DPI is 300`);

        const motifPng = await renderStickerToPngAsync(set.stickers.motif);
        const motifMeta = readPngMetadata(motifPng);
        assert.equal(motifMeta.width, 1050, `${brand.slug} 3.5 in motif is 1050 px wide at 300 DPI`);
        assert.equal(motifMeta.height, 675, `${brand.slug} 2.25 in motif is 675 px tall at 300 DPI`);
        assert.equal(motifMeta.dpiX, 300);

        // Render 4-sticker sheet mockup PNG (1600×1100)
        const mockupSvg = renderStickerSheetMockupSvg({
          stickers: set.stickers,
          groundHex: brand.colourways[colourway].groundHex,
          title: `${brand.name} sticker sheet`,
        });
        const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: 1600 });
        const mockupMeta = readPngMetadata(mockupPng);
        assert.equal(mockupMeta.width, 1600, `${brand.slug} sheet mockup width 1600 px`);
        assert.equal(mockupMeta.height, 1100, `${brand.slug} sheet mockup height 1100 px`);
      }
    }
  }
});

test("browser renderer (anglePrintBrand) and Node/CLI renderer (angleBrand) produce byte-for-byte identical sticker PDFs and SVGs", () => {
  const nodeBrand = loadPrintBrand("angle");
  const browserBrand = anglePrintBrand();
  const fonts = loadPrintFonts(nodeBrand);

  for (const shape of STICKER_SHAPES) {
    const fromNode = renderSticker({ brand: nodeBrand, shape, colourway: "night", colorMode: "cmyk", fonts });
    const fromBrowser = renderSticker({ brand: browserBrand, shape, colourway: "night", colorMode: "cmyk", fonts });
    assert.equal(
      Buffer.compare(Buffer.from(fromNode.pdf), Buffer.from(fromBrowser.pdf)),
      0,
      `CLI and Storybook produce byte-for-byte identical PDF for ${shape}`,
    );
    assert.equal(fromNode.cutSvg, fromBrowser.cutSvg, `identical CutContour SVG for ${shape}`);
    assert.equal(fromNode.trimmedSvg, fromBrowser.trimmedSvg, `identical trimmed SVG for ${shape}`);
  }
});

test("CLI `angle-brand print sticker` writes CutContour PDFs, SVGs, 300 DPI PNGs and sheet mockup for Angle and Saltmarsh", async () => {
  const dir = mkdtempSync(join(tmpdir(), "angle-print-sticker-cli-"));
  try {
    const outAngle = join(dir, "out-angle");
    execFileSync("node", [brandCli, "print", "sticker", "--brand", "angle", "--out", outAngle]);

    for (const shape of STICKER_SHAPES) {
      const base = `angle-sticker-${shape}-night`;
      const pdfPath = join(outAngle, `${base}.pdf`);
      const svgPath = join(outAngle, `${base}.svg`);
      const pngPath = join(outAngle, `${base}-300dpi.png`);
      assert.ok(existsSync(pdfPath), `Angle ${shape} PDF written`);
      assert.ok(existsSync(svgPath), `Angle ${shape} SVG written`);
      assert.ok(existsSync(pngPath), `Angle ${shape} 300 DPI PNG written`);
      assertValidStickerPdf(readFileSync(pdfPath));
      assertParsedSvgCutContourOffset(readFileSync(svgPath, "utf8"));
      const pngMeta = readPngMetadata(readFileSync(pngPath));
      assert.equal(pngMeta.dpiX, 300);
      assert.equal(pngMeta.dpiY, 300);
    }
    const angleMockupPng = join(outAngle, "angle-stickers-night-sheet-mockup.png");
    assert.ok(existsSync(angleMockupPng), "Angle sheet mockup PNG written");
    assert.equal(readPngMetadata(readFileSync(angleMockupPng)).width, 1600);

    // Saltmarsh manifest loaded via @angleos/brand/manifest in dark colourway + RGB mode
    const outSalt = join(dir, "out-saltmarsh");
    execFileSync("node", [
      brandCli,
      "print",
      "sticker",
      "--brand",
      saltmarshManifestPath,
      "--colourway",
      "dark",
      "--color-mode",
      "rgb",
      "--out",
      outSalt,
    ]);
    for (const shape of STICKER_SHAPES) {
      const base = `saltmarsh-sticker-${shape}-dark`;
      const pdfPath = join(outSalt, `${base}.pdf`);
      const svgPath = join(outSalt, `${base}.svg`);
      const pngPath = join(outSalt, `${base}-300dpi.png`);
      assert.ok(existsSync(pdfPath), `Saltmarsh ${shape} PDF written`);
      assert.ok(existsSync(svgPath), `Saltmarsh ${shape} SVG written`);
      assert.ok(existsSync(pngPath), `Saltmarsh ${shape} 300 DPI PNG written`);
      assertValidStickerPdf(readFileSync(pdfPath), { colorMode: "rgb" });
      assertParsedSvgCutContourOffset(readFileSync(svgPath, "utf8"));
      assert.equal(readPngMetadata(readFileSync(pngPath)).dpiX, 300);
    }
    assert.ok(existsSync(join(outSalt, "saltmarsh-stickers-dark-sheet-mockup.png")), "Saltmarsh sheet mockup written");

    // Single-shape CLI invocation (`--shape badge`)
    const outSingle = join(dir, "out-single");
    execFileSync("node", [brandCli, "print", "sticker", "--brand", "angle", "--shape", "badge", "--colourway", "paper", "--out", outSingle]);
    assert.ok(existsSync(join(outSingle, "angle-sticker-badge-paper.pdf")));
    assert.ok(existsSync(join(outSingle, "angle-sticker-badge-paper-300dpi.png")));
    assert.ok(existsSync(join(outSingle, "angle-sticker-badge-paper-sheet-mockup.png")));
    assert.ok(!existsSync(join(outSingle, "angle-sticker-motif-paper.pdf")));

    // Programmatic helper matches CLI bytes
    const prog = await generateStickerFiles({
      brand: "angle",
      shape: "all",
      colourway: "night",
      outDir: join(dir, "out-prog"),
    });
    assert.equal(
      Buffer.compare(readFileSync(join(outAngle, "angle-sticker-icon-night.pdf")), Buffer.from(prog.stickers.icon.pdf)),
      0,
    );

    // Invalid colourway exits 1 with UNAPPROVED_COLOURWAY
    const errors = [];
    const code = await runPrintCli(
      ["sticker", "--brand", "angle", "--colourway", "neon", "--out", outAngle],
      { log: () => {}, error: (msg) => errors.push(msg) },
    );
    assert.equal(code, 1);
    assert.match(errors.join("\n"), /UNAPPROVED_COLOURWAY/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("sticker brand rules reject shrunk/open cut contours, unapproved colourways, undersized logos, and contrast violations", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  const saltFonts = loadPrintFonts(saltmarsh);

  // 1. Cut contour collapsed onto or too close to artwork -> CUT_CONTOUR_BREACH
  assert.throws(
    () => renderSticker({ brand: angle, shape: "icon", colourway: "night", fonts, layoutOverrides: { cutOffsetPt: 1 } }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CUT_CONTOUR_BREACH",
  );
  assert.throws(
    () => renderSticker({ brand: angle, shape: "horizontal", colourway: "night", fonts, layoutOverrides: { cutOffsetPt: -2 } }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CUT_CONTOUR_BREACH",
  );
  assert.throws(
    () => renderSticker({ brand: saltmarsh, shape: "badge", colourway: "light", fonts: saltFonts, layoutOverrides: { cutOffsetPt: -40 } }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CUT_CONTOUR_BREACH",
  );

  // 2. Unclosed cut contour path rejected by assertCutContour
  assert.throws(
    () =>
      assertCutContour(angle, {
        cutCommands: [
          { type: "M", x: 0, y: 0 },
          { type: "L", x: 100, y: 0 },
          { type: "L", x: 100, y: 100 },
        ],
        artworkPoints: [[50, 50]],
        minOffsetPt: 6,
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "CUT_CONTOUR_BREACH",
  );

  // 3. Unapproved & transparent mono colourways rejected
  assert.throws(
    () => renderSticker({ brand: angle, shape: "icon", colourway: "mono-white", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );
  assert.throws(
    () => renderSticker({ brand: saltmarsh, shape: "icon", colourway: "mono-dark", fonts: saltFonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );

  // 4. Undersized logo below MIN_WIDTH rejected
  assert.throws(
    () => renderSticker({ brand: angle, shape: "horizontal", colourway: "night", fonts, layoutOverrides: { logoWidthPt: 50 } }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNDERSIZED_LOGO",
  );
  assert.throws(
    () => renderSticker({ brand: angle, shape: "icon", colourway: "night", fonts, layoutOverrides: { logoWidthPt: 8 } }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNDERSIZED_LOGO",
  );

  // 5. Logo rules & WCAG contrast violations (Angle `light` Pear-on-white fails 3:1; Pear text on Paper fails logoRules)
  assert.throws(
    () => renderSticker({ brand: angle, shape: "badge", colourway: "light", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION",
  );
  assert.throws(
    () =>
      renderSticker({
        brand: angle,
        shape: "badge",
        colourway: "paper",
        fonts,
        layoutOverrides: { textColor: palette.pear.hex },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION" && /Pear/i.test(err.message),
  );
  assert.throws(
    () =>
      renderSticker({
        brand: angle,
        shape: "motif",
        colourway: "paper",
        fonts,
        layoutOverrides: { textColor: palette.pear.hex },
      }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION" && /Pear/i.test(err.message),
  );
});
