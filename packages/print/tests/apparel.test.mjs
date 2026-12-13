// T-shirt production file, mockup PNG, and CLI (`angle-brand print tee|polo|hat`) tests for @angleos/print.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  PrintBrandRuleError,
  TEE_PLACEMENTS,
  anglePrintBrand,
  approvedApparelColourways,
  availableApparelLockups,
  renderTeeMockupSvg,
  renderTeePrint,
} from "../src/index.mjs";
import {
  generateHatFiles,
  generatePoloFiles,
  generateTeeFiles,
  loadPrintBrand,
  loadPrintFonts,
} from "../src/node.mjs";
import { runPrintCli } from "../src/cli.mjs";

const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const brandCli = join(brandPkgDir, "lib/cli.js");
const saltmarshManifestPath = join(brandPkgDir, "tests/fixtures/saltmarsh/brand.json");

/** Reads the `pHYs` chunk from a PNG buffer and returns `{ ppmX, ppmY, unit }` or null. */
function readPngPhys(buf) {
  let pos = 8;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
    if (type === "pHYs" && len === 9) {
      return {
        ppmX: buf.readUInt32BE(pos + 8),
        ppmY: buf.readUInt32BE(pos + 12),
        unit: buf[pos + 16],
      };
    }
    pos += 12 + len;
  }
  return null;
}

function assertValidTeePdf(bytes, { widthPt, heightPt, colorMode = "rgb" }) {
  const text = new TextDecoder("latin1").decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4\n"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.doesNotMatch(text, /\/Font\b/, "PDF has zero /Font resources");
  const m = text.match(/\/TrimBox \[([^\]]+)\]/);
  assert.ok(m, "has /TrimBox");
  const [x0, y0, x1, y1] = m[1].split(" ").map(Number);
  assert.ok(Math.abs(x1 - x0 - widthPt) < 0.05);
  assert.ok(Math.abs(y1 - y0 - heightPt) < 0.05);
  if (colorMode === "cmyk") assert.match(text, /\bk\n/);
  else assert.match(text, /\brg\n/);
}

test("renders T-shirt left-chest, full-front, and back placements at 300 DPI transparent PNG + SVG + PDF", async () => {
  const angle = loadPrintBrand("angle");
  const saltmarsh = loadPrintBrand(saltmarshManifestPath);
  const angleGames = loadPrintBrand("angle-games");

  for (const [brand, colourway] of [
    [angle, "night"],
    [angle, "paper"],
    [saltmarsh, "light"],
    [angleGames, "dusk"],
  ]) {
    for (const placement of ["left-chest", "full-front", "back"]) {
      const spec = TEE_PLACEMENTS[placement];
      const res = await generateTeeFiles({
        brand,
        colourway,
        placement,
        mockupWidth: 800,
      });

      // Exact 300 DPI print-area pixel dimensions, RGBA transparency (colorType 6), and 300 DPI pHYs chunk
      assert.equal(res.printPng.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(res.printPng.readUInt32BE(16), spec.widthPx300, `${brand.slug} ${placement} width`);
      assert.equal(res.printPng.readUInt32BE(20), spec.heightPx300, `${brand.slug} ${placement} height`);
      assert.equal(res.printPng[25], 6, "PNG colorType 6 (RGBA with alpha transparency)");
      const phys = readPngPhys(res.printPng);
      assert.deepEqual(phys, { ppmX: 11811, ppmY: 11811, unit: 1 }, "300 DPI pHYs chunk embedded");

      // Vector SVG is transparent (no full-bleed background rect covering the print area) and zero <text>
      assert.doesNotMatch(res.svg, /<text\b/i);
      assert.doesNotMatch(res.svg, new RegExp(`width="${spec.widthPt}" height="${spec.heightPt}"`));

      // 1:1 physical vector PDF
      assertValidTeePdf(res.pdf, { widthPt: spec.widthPt, heightPt: spec.heightPt, colorMode: "rgb" });

      // Realistic studio mockup PNG
      assert.equal(res.mockupPng.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(res.mockupPng.readUInt32BE(16), 800);
      assert.equal(res.mockupPng.readUInt32BE(20), 600);
    }
  }

  // Browser vs Node byte-for-byte PDF parity for tees + CMYK option
  const fonts = loadPrintFonts(angle);
  const fromNode = renderTeePrint({ brand: angle, colourway: "night", placement: "back", colorMode: "cmyk", fonts });
  const fromBrowser = renderTeePrint({
    brand: anglePrintBrand(),
    colourway: "night",
    placement: "back",
    colorMode: "cmyk",
    fonts,
  });
  assert.equal(Buffer.compare(Buffer.from(fromNode.pdf), Buffer.from(fromBrowser.pdf)), 0);
  assertValidTeePdf(fromNode.pdf, { widthPt: 864, heightPt: 1152, colorMode: "cmyk" });
  assert.match(renderTeeMockupSvg({ artworkSvg: fromNode.svg, placement: "back", garmentHex: "#07120F" }), /<svg\b/);

  // Brand rules enforced on tees: unapproved colourway, low contrast, and explicit unsupported lockup
  assert.throws(
    () => renderTeePrint({ brand: angle, colourway: "neon", placement: "full-front", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "UNAPPROVED_COLOURWAY",
  );
  assert.throws(
    () => renderTeePrint({ brand: angle, colourway: "night", garmentHex: "#FFFFFF", placement: "full-front", fonts }),
    (err) => err instanceof PrintBrandRuleError && err.code === "LOGO_RULE_VIOLATION",
  );
  assert.throws(
    () => renderTeePrint({ brand: saltmarsh, colourway: "light", placement: "left-chest", lockup: "vertical", fonts }),
    /unsupported T-shirt lockup/i,
  );
  assert.throws(
    () => renderTeePrint({ brand: angle, colourway: "night", placement: "full-front", lockup: "typo", fonts }),
    /unsupported T-shirt lockup/i,
  );
});

test("renders T-shirts across all brands, placements, and available lockups without clear-space breach", () => {
  const brands = [
    loadPrintBrand("angle"),
    loadPrintBrand("angle-games"),
    loadPrintBrand(saltmarshManifestPath),
  ];
  for (const brand of brands) {
    const fonts = loadPrintFonts(brand);
    const lockups = availableApparelLockups(brand);
    const colourways = approvedApparelColourways(brand);
    for (const colourway of colourways) {
      for (const placement of ["left-chest", "full-front", "back"]) {
        for (const lockup of lockups) {
          const res = renderTeePrint({ brand, colourway, placement, lockup, fonts });
          assert.ok(res.pdf.byteLength > 200, `${brand.slug} ${colourway} ${placement} ${lockup}`);
        }
      }
    }
  }
});

test("CLI `angle-brand print <tee|polo|hat>` writes production files and mockups for Angle and Saltmarsh", async () => {
  const dir = mkdtempSync(join(tmpdir(), "angle-print-apparel-cli-"));
  try {
    // 1. T-shirt (all 3 placements for Angle, left-chest for Saltmarsh)
    const outTeeAngle = join(dir, "tee-angle");
    execFileSync("node", [
      brandCli,
      "print",
      "tee",
      "--brand",
      "angle",
      "--placement",
      "all",
      "--colourway",
      "night",
      "--mockup-width",
      "800",
      "--out",
      outTeeAngle,
    ]);
    for (const p of ["left-chest", "full-front", "back"]) {
      const base = `angle-tee-${p}-night-horizontal`;
      assert.ok(existsSync(join(outTeeAngle, `${base}.png`)), `${base}.png`);
      assert.ok(existsSync(join(outTeeAngle, `${base}.svg`)), `${base}.svg`);
      assert.ok(existsSync(join(outTeeAngle, `${base}.pdf`)), `${base}.pdf`);
      assert.ok(existsSync(join(outTeeAngle, `${base}-mockup.png`)), `${base}-mockup.png`);
    }

    const outTeeSalt = join(dir, "tee-saltmarsh");
    execFileSync("node", [
      brandCli,
      "print",
      "tee",
      "--brand",
      saltmarshManifestPath,
      "--placement",
      "left-chest",
      "--colourway",
      "light",
      "--mockup-width",
      "800",
      "--out",
      outTeeSalt,
    ]);
    const saltTeePng = readFileSync(join(outTeeSalt, "saltmarsh-tee-left-chest-light-horizontal.png"));
    assert.equal(saltTeePng.readUInt32BE(16), 1200);
    assert.equal(saltTeePng.readUInt32BE(20), 1200);

    // 2. Polo embroidery for Angle & Saltmarsh
    const outPoloAngle = join(dir, "polo-angle");
    execFileSync("node", [
      brandCli,
      "print",
      "polo",
      "--brand",
      "angle",
      "--colourway",
      "night",
      "--mockup-width",
      "800",
      "--out",
      outPoloAngle,
    ]);
    const poloBase = "angle-polo-left-chest-night-horizontal";
    for (const suffix of ["-embroidery.svg", "-embroidery.pdf", "-threads.json", "-threads.txt", "-mockup.png"]) {
      assert.ok(existsSync(join(outPoloAngle, `${poloBase}${suffix}`)), `${poloBase}${suffix}`);
    }
    const poloThreads = JSON.parse(readFileSync(join(outPoloAngle, `${poloBase}-threads.json`), "utf8"));
    assert.equal(poloThreads.threads.length, 2);

    // 3. Hat embroidery for Saltmarsh with Isacord chart
    const outHatSalt = join(dir, "hat-saltmarsh");
    execFileSync("node", [
      brandCli,
      "print",
      "hat",
      "--brand",
      saltmarshManifestPath,
      "--colourway",
      "dark",
      "--thread-chart",
      "isacord",
      "--mockup-width",
      "800",
      "--out",
      outHatSalt,
    ]);
    const hatBase = "saltmarsh-hat-front-panel-dark-horizontal";
    for (const suffix of ["-embroidery.svg", "-embroidery.pdf", "-threads.json", "-threads.txt", "-mockup.png"]) {
      assert.ok(existsSync(join(outHatSalt, `${hatBase}${suffix}`)), `${hatBase}${suffix}`);
    }
    const hatThreads = JSON.parse(readFileSync(join(outHatSalt, `${hatBase}-threads.json`), "utf8"));
    assert.equal(hatThreads.threadChart, "isacord");

    // Programmatic polo & hat helpers match CLI PDF bytes
    const progPolo = await generatePoloFiles({ brand: "angle", colourway: "night", mockupWidth: 800 });
    assert.equal(Buffer.compare(readFileSync(join(outPoloAngle, `${poloBase}-embroidery.pdf`)), Buffer.from(progPolo.pdf)), 0);
    const progHat = await generateHatFiles({ brand: saltmarshManifestPath, colourway: "dark", threadChart: "isacord", mockupWidth: 800 });
    assert.equal(Buffer.compare(readFileSync(join(outHatSalt, `${hatBase}-embroidery.pdf`)), Buffer.from(progHat.pdf)), 0);

    // CLI surfaces embroidery rule failure cleanly with exit code 1
    const errors = [];
    const code = await runPrintCli(
      ["polo", "--brand", "angle", "--width-in", "1.2", "--out", outPoloAngle],
      { log: () => {}, error: (msg) => errors.push(msg) },
    );
    assert.equal(code, 1);
    assert.match(errors.join("\n"), /EMBROIDERY_UNDERSIZED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
