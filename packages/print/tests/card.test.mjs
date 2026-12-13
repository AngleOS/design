// End-to-end tests for @angleos/print: vector PDF structure (bleed, trim, art boxes, crop marks,
// outlined fonts with zero /Font objects, CMYK/RGB operators), byte-for-byte CLI/browser parity,
// desk mockup PNG rendering, CLI invocation (`angle-brand print card`), and tarball isolation.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  CARD_BLEED_PT,
  CARD_CROP_GUTTER_PT,
  CARD_SIZES,
  anglePrintBrand,
  hexToCmyk,
  normalizePerson,
  renderBusinessCard,
  renderCardDeskMockupSvg,
} from "../src/index.mjs";
import { generateBusinessCardFiles, loadPrintBrand, loadPrintFonts, renderSvgToPngAsync } from "../src/node.mjs";
import { runPrintCli } from "../src/cli.mjs";

const printRoot = fileURLToPath(new URL("..", import.meta.url));
const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const brandCli = join(brandPkgDir, "lib/cli.js");
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

const colton = {
  name: "Colton Moore",
  title: "Founder & Principal Engineer",
  email: "colton@anglehq.net",
  phone: "+1 (512) 555-0194",
  site: "anglehq.net",
};

const clara = {
  name: "Clara Bennett",
  title: "Head Roaster",
  email: "clara@saltmarsh.example",
  phones: ["Roastery: +1 (207) 555-0142"],
  site: "https://saltmarsh.example/",
};

/** Validates PDF 1.4 header, xref byte offsets, page count, boxes, and absence of /Font objects. */
function assertValidOutlinedVectorPdf(bytes, { expectedPages = 2, expectedTrimW, expectedTrimH, colorMode = "cmyk" }) {
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4\n"), "starts with %PDF-1.4");
  assert.ok(text.trimEnd().endsWith("%%EOF"), "ends with %%EOF");

  // Verify xref table offsets point to real `<n> 0 obj` records.
  const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startXrefMatch, "has startxref");
  const xrefPos = Number(startXrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 5), "xref\n", "startxref points to xref");
  const xrefSection = text.slice(xrefPos, text.indexOf("trailer", xrefPos));
  const entries = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.ok(entries.length >= 3 + expectedPages * 2, `expected object entries in xref, got ${entries.length}`);
  entries.forEach((m, idx) => {
    const off = Number(m[1]);
    assert.ok(text.slice(off, off + 20).startsWith(`${idx + 1} 0 obj\n`), `object ${idx + 1} offset ${off} matches`);
  });

  // Page count and print geometry boxes
  assert.match(text, new RegExp(`/Count ${expectedPages}\\b`), "page count matches");
  const trimMatches = [...text.matchAll(/\/TrimBox \[([^\]]+)\]/g)];
  const bleedMatches = [...text.matchAll(/\/BleedBox \[([^\]]+)\]/g)];
  const artMatches = [...text.matchAll(/\/ArtBox \[([^\]]+)\]/g)];
  assert.equal(trimMatches.length, expectedPages, "every page has /TrimBox");
  assert.equal(bleedMatches.length, expectedPages, "every page has /BleedBox");
  assert.equal(artMatches.length, expectedPages, "every page has /ArtBox");

  const [tx0, ty0, tx1, ty1] = trimMatches[0][1].split(" ").map(Number);
  const [bx0, by0, bx1, by1] = bleedMatches[0][1].split(" ").map(Number);
  assert.ok(Math.abs(tx1 - tx0 - expectedTrimW) < 0.01, `TrimBox width ${tx1 - tx0} ≈ ${expectedTrimW}`);
  assert.ok(Math.abs(ty1 - ty0 - expectedTrimH) < 0.01, `TrimBox height ${ty1 - ty0} ≈ ${expectedTrimH}`);
  assert.ok(Math.abs(tx0 - bx0 - CARD_BLEED_PT) < 0.01, "0.125 in left bleed");
  assert.ok(Math.abs(bx1 - tx1 - CARD_BLEED_PT) < 0.01, "0.125 in right bleed");
  assert.ok(Math.abs(ty0 - by0 - CARD_BLEED_PT) < 0.01, "0.125 in bottom bleed");
  assert.ok(Math.abs(by1 - ty1 - CARD_BLEED_PT) < 0.01, "0.125 in top bleed");
  assert.ok(bx0 === CARD_CROP_GUTTER_PT, "bleed leaves room for crop marks");

  // Outlined fonts: zero /Font definitions and zero BT/Tj text-drawing operators!
  assert.doesNotMatch(text, /\/Font\b/, "PDF has zero /Font resources (all text outlined)");
  assert.doesNotMatch(text, /\bTj\b|\bTJ\b/, "PDF has zero text-showing operators");

  // Vector path operators + crop mark stroke (0.25 w)
  assert.match(text, /\b0\.25 w\b/, "crop marks hairline stroke present");
  assert.match(text, /\bc\n/, "cubic Bezier vector glyph/logo paths present");
  if (colorMode === "cmyk") {
    assert.match(text, /1 1 1 1 K/, "CMYK registration-black crop marks");
    assert.match(text, /\bk\n/, "DeviceCMYK fill operators");
  } else {
    assert.match(text, /0 0 0 RG/, "RGB black crop marks");
    assert.match(text, /\brg\n/, "DeviceRGB fill operators");
  }
}

test("renders valid US and ISO vector PDFs with outlined fonts, bleed, crop marks and CMYK/RGB modes", () => {
  const angle = loadPrintBrand("angle");
  const fonts = loadPrintFonts(angle);

  const usNight = renderBusinessCard({ brand: angle, person: colton, colourway: "night", size: "us", fonts });
  assertValidOutlinedVectorPdf(usNight.pdf, {
    expectedTrimW: CARD_SIZES.us.widthPt,
    expectedTrimH: CARD_SIZES.us.heightPt,
    colorMode: "cmyk",
  });
  // Verify Angle calibrated CMYK values (Night rich black + Pear clean chartreuse).
  const pdfText = new TextDecoder("latin1").decode(usNight.pdf);
  assert.match(pdfText, /0\.75 0\.55 0\.6 0\.9 k/, "calibrated Angle Night CMYK rich black");
  assert.match(pdfText, /0\.14 0 0\.92 0 k/, "calibrated Angle Pear CMYK chartreuse");

  // Verify EU 85 x 55 mm size & RGB mode.
  const euPaper = renderBusinessCard({
    brand: angle,
    person: colton,
    colourway: "paper",
    size: "eu",
    colorMode: "rgb",
    fonts,
  });
  assertValidOutlinedVectorPdf(euPaper.pdf, {
    expectedTrimW: CARD_SIZES.eu.widthPt,
    expectedTrimH: CARD_SIZES.eu.heightPt,
    colorMode: "rgb",
  });

  // Trimmed SVGs must also have zero <text> tags (100% outlined paths).
  assert.doesNotMatch(usNight.frontSvg, /<text\b/i);
  assert.doesNotMatch(usNight.backSvg, /<text\b/i);
  assert.match(usNight.frontProofSvg, /stroke="#111111"/);
});

test("browser renderer (anglePrintBrand) and Node/CLI renderer (angleBrand) produce byte-for-byte identical PDFs", () => {
  const nodeBrand = loadPrintBrand("angle");
  const browserBrand = anglePrintBrand();
  const fonts = loadPrintFonts(nodeBrand);

  const fromNode = renderBusinessCard({ brand: nodeBrand, person: colton, colourway: "night", size: "us", fonts });
  const fromBrowser = renderBusinessCard({ brand: browserBrand, person: colton, colourway: "night", size: "us", fonts });

  assert.equal(
    Buffer.compare(Buffer.from(fromNode.pdf), Buffer.from(fromBrowser.pdf)),
    0,
    "CLI and Storybook renderers produce byte-for-byte identical PDFs",
  );
  assert.equal(fromNode.frontSvg, fromBrowser.frontSvg);
  assert.equal(fromNode.backSvg, fromBrowser.backSvg);
});

test("Saltmarsh client brand loaded via @angleos/brand/manifest renders valid PDF and 1600x1000 PNG desk mockup", async () => {
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  const fonts = loadPrintFonts(saltmarsh);

  const card = renderBusinessCard({ brand: saltmarsh, person: clara, colourway: "light", size: "us", fonts });
  assertValidOutlinedVectorPdf(card.pdf, {
    expectedTrimW: CARD_SIZES.us.widthPt,
    expectedTrimH: CARD_SIZES.us.heightPt,
  });
  assert.equal(card.meta.person.phone, "+1 (207) 555-0142");
  assert.equal(card.meta.person.site, "saltmarsh.example");
  // Even Saltmarsh's <text> SVG logo is outlined to vector paths.
  assert.doesNotMatch(card.frontSvg, /<text\b/i);
  assert.doesNotMatch(card.backSvg, /<text\b/i);

  const mockupSvg = renderCardDeskMockupSvg({
    frontSvg: card.frontSvg,
    backSvg: card.backSvg,
    size: "us",
    groundHex: saltmarsh.colourways.light.groundHex,
  });
  const png = await renderSvgToPngAsync(mockupSvg, { width: 1600 });
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "valid PNG signature");
  assert.equal(png.readUInt32BE(16), 1600, "mockup PNG width 1600 px");
  assert.equal(png.readUInt32BE(20), 1000, "mockup PNG height 1000 px");
});

test("CLI `angle-brand print card` writes PDF and mockup PNG for Angle and Saltmarsh", async () => {
  const dir = mkdtempSync(join(tmpdir(), "angle-print-cli-"));
  try {
    const anglePersonPath = join(dir, "colton.json");
    const saltPersonPath = join(dir, "clara.json");
    writeFileSync(anglePersonPath, JSON.stringify(colton));
    writeFileSync(saltPersonPath, JSON.stringify(clara));

    const outAngle = join(dir, "out-angle");
    execFileSync("node", [brandCli, "print", "card", "--brand", "angle", "--person", anglePersonPath, "--out", outAngle]);
    const anglePdfPath = join(outAngle, "angle-colton-moore-night-us.pdf");
    const anglePngPath = join(outAngle, "angle-colton-moore-night-us-mockup.png");
    assert.ok(existsSync(anglePdfPath), "Angle PDF written");
    assert.ok(existsSync(anglePngPath), "Angle mockup PNG written");
    assertValidOutlinedVectorPdf(readFileSync(anglePdfPath), {
      expectedTrimW: CARD_SIZES.us.widthPt,
      expectedTrimH: CARD_SIZES.us.heightPt,
    });
    assert.equal(readFileSync(anglePngPath).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const outSalt = join(dir, "out-saltmarsh");
    execFileSync("node", [
      brandCli,
      "print",
      "card",
      "--brand",
      saltmarshManifestPath,
      "--person",
      saltPersonPath,
      "--colourway",
      "dark",
      "--size",
      "eu",
      "--out",
      outSalt,
    ]);
    const saltPdfPath = join(outSalt, "saltmarsh-clara-bennett-dark-eu.pdf");
    const saltPngPath = join(outSalt, "saltmarsh-clara-bennett-dark-eu-mockup.png");
    assert.ok(existsSync(saltPdfPath), "Saltmarsh PDF written");
    assert.ok(existsSync(saltPngPath), "Saltmarsh mockup PNG written");
    assertValidOutlinedVectorPdf(readFileSync(saltPdfPath), {
      expectedTrimW: CARD_SIZES.eu.widthPt,
      expectedTrimH: CARD_SIZES.eu.heightPt,
    });

    // Unapproved colourway exits 1 with clear error message.
    const errors = [];
    const code = await runPrintCli(
      ["card", "--brand", "angle", "--person", anglePersonPath, "--colourway", "invalid", "--out", outAngle],
      { log: () => {}, error: (msg) => errors.push(msg) },
    );
    assert.equal(code, 1);
    assert.match(errors.join("\n"), /UNAPPROVED_COLOURWAY/);

    // Programmatic helper matches CLI bytes and writes every returned path to disk.
    const prog = await generateBusinessCardFiles({
      brand: "angle",
      person: colton,
      colourway: "night",
      size: "us",
      outDir: join(dir, "out-prog"),
    });
    assert.ok(prog.paths && Object.keys(prog.paths).length > 0, "paths returned when outDir is set");
    for (const [key, filePath] of Object.entries(prog.paths)) {
      assert.ok(existsSync(filePath), `returned path ${key} exists on disk (${filePath})`);
      assert.ok(readFileSync(filePath).byteLength > 0, `returned path ${key} is non-empty`);
    }
    assert.equal(Buffer.compare(readFileSync(anglePdfPath), Buffer.from(prog.pdf)), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CMYK conversion keeps Total Area Coverage <= 280% and normalizes signature phone formats", () => {
  for (const hex of ["#07120F", "#000000", "#145237", "#E3EF26", "#241D18", "#9C4A1A", "#FFFFFF"]) {
    const [c, m, y, k] = hexToCmyk(hex);
    assert.ok(c + m + y + k <= 2.81, `${hex} TAC ${(c + m + y + k).toFixed(2)} <= 2.80`);
  }
  const p = normalizePerson({ name: "  Ada  ", phones: [{ label: "Mobile", number: "416-555-0100" }] });
  assert.equal(p.name, "Ada");
  assert.equal(p.phone, "416-555-0100");
});

test("@angleos/print tarball contains zero client fixtures or Saltmarsh files", () => {
  const [pack] = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: printRoot, encoding: "utf8" }),
  );
  const paths = pack.files.map((f) => f.path);
  assert.ok(paths.includes("src/index.mjs"));
  assert.ok(paths.includes("src/node.mjs"));
  assert.ok(paths.includes("src/cli.mjs"));
  assert.ok(paths.includes("bin/print.mjs"));
  for (const p of paths) {
    assert.doesNotMatch(p, /saltmarsh|fixtures|tests\/|brand\.json/i, `unexpected packed file ${p}`);
  }
});
