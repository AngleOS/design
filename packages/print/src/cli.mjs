// CLI runner for `angle-brand print ...` and `angleos-print ...`.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { generateBusinessCardFiles, generateStickerFiles } from "./node.mjs";
import { PrintBrandRuleError } from "./rules.mjs";
import { STICKER_DPI, STICKER_SHAPES } from "./sticker.mjs";

const GENERAL_USAGE = `usage: angle-brand print <card|sticker> [options]

Products:
  card      Press-ready 2-page business cards (vector PDF, desk mockup PNG, trimmed SVGs)
  sticker   Die-cut vinyl stickers with CutContour spot/layer (vector PDF/SVG, 300 DPI PNG, sheet mockup)

Run \`angle-brand print <product> --help\` for product flags.`;

const CARD_USAGE = `usage: angle-brand print card --brand <angle|angle-games|file> --person <file> --out <dir>
         [--colourway <name>] [--size us|eu] [--color-mode cmyk|rgb] [--mockup-width <px>]

Generates press-ready business cards for Angle, Angle Games, or any @angleos/brand/manifest brand:
  <slug>-<person>-<colourway>-<size>.pdf           2-page vector PDF (bleed, crop marks, outlined fonts)
  <slug>-<person>-<colourway>-<size>-mockup.png    Desk mockup PNG (front and back)
  <slug>-<person>-<colourway>-<size>-front.svg     Trimmed front artwork SVG
  <slug>-<person>-<colourway>-<size>-back.svg      Trimmed back artwork SVG

Person JSON fields (matching @angleos/brand/signature):
  { "name": "Ada Lovelace", "title": "Engineer", "email": "ada@anglehq.net", "phone": "+1 (555) 555-0100", "site": "anglehq.net" }`;

const STICKER_USAGE = `usage: angle-brand print sticker --brand <angle|angle-games|file> --out <dir>
         [--shape all|${STICKER_SHAPES.join("|")}] [--colourway <name>]
         [--color-mode cmyk|rgb] [--dpi 300] [--mockup-width <px>]

Generates die-cut stickers for Angle, Angle Games, or any @angleos/brand/manifest brand:
  <slug>-sticker-<shape>-<colourway>.pdf            Vector PDF with CutContour spot colour & layer, 0.125 in bleed
  <slug>-sticker-<shape>-<colourway>.svg            Vector SVG with separate Artwork and CutContour layers
  <slug>-sticker-<shape>-<colourway>-300dpi.png     Transparent 300 DPI PNG (pHYs metadata embedded)
  <slug>-stickers-<colourway>-sheet-mockup.png      Die-cut sticker-sheet mockup PNG (+ .svg)`;

function loadPerson(values) {
  let base = {};
  if (values.person) {
    const p = resolve(values.person);
    if (!existsSync(p)) {
      throw new Error(`Person file not found: ${values.person}`);
    }
    base = JSON.parse(readFileSync(p, "utf8"));
  }
  return {
    ...base,
    ...(values.name !== undefined ? { name: values.name } : {}),
    ...(values.title !== undefined ? { title: values.title } : {}),
    ...(values.email !== undefined ? { email: values.email } : {}),
    ...(values.phone !== undefined ? { phone: values.phone } : {}),
    ...(values.site !== undefined ? { site: values.site } : {}),
  };
}

async function runCardCli(rest, { log, error }) {
  let values;
  try {
    ({ values } = parseArgs({
      args: rest,
      options: {
        brand: { type: "string" },
        person: { type: "string" },
        out: { type: "string" },
        colourway: { type: "string" },
        size: { type: "string" },
        "color-mode": { type: "string" },
        "mockup-width": { type: "string" },
        name: { type: "string" },
        title: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        site: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (e) {
    error(`${e.message}\n\n${CARD_USAGE}`);
    return 2;
  }

  if (values.help) {
    log(CARD_USAGE);
    return 0;
  }

  if (!values.brand || !values.out || (!values.person && !values.name)) {
    error(`Missing required flags: --brand, --out, and --person (or --name)\n\n${CARD_USAGE}`);
    return 2;
  }

  const mockupWidth = values["mockup-width"] ? Number(values["mockup-width"]) : 1600;
  if (!Number.isInteger(mockupWidth) || mockupWidth < 200 || mockupWidth > 6000) {
    error(`--mockup-width must be an integer between 200 and 6000, got ${JSON.stringify(values["mockup-width"])}`);
    return 2;
  }

  try {
    const person = loadPerson(values);
    const result = await generateBusinessCardFiles({
      brand: values.brand,
      person,
      colourway: values.colourway,
      size: values.size ?? "us",
      colorMode: values["color-mode"] ?? "cmyk",
      outDir: resolve(values.out),
      mockupWidth,
    });
    log(
      `angle-brand print card: ${result.meta.brandName} (${result.meta.colourway}, ${result.meta.sizeLabel}, ${result.meta.colorMode.toUpperCase()}) → ${values.out}\n` +
        `  PDF:    ${result.paths.pdf}\n` +
        `  Mockup: ${result.paths.mockupPng}\n` +
        `  SVGs:   ${result.paths.frontSvg}, ${result.paths.backSvg}`,
    );
    return 0;
  } catch (e) {
    if (e instanceof PrintBrandRuleError) {
      error(`Brand rule violation [${e.code}]: ${e.message}`);
      return 1;
    }
    error(`angle-brand print card failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

async function runStickerCli(rest, { log, error }) {
  let values;
  try {
    ({ values } = parseArgs({
      args: rest,
      options: {
        brand: { type: "string" },
        out: { type: "string" },
        shape: { type: "string" },
        colourway: { type: "string" },
        "color-mode": { type: "string" },
        dpi: { type: "string" },
        "mockup-width": { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (e) {
    error(`${e.message}\n\n${STICKER_USAGE}`);
    return 2;
  }

  if (values.help) {
    log(STICKER_USAGE);
    return 0;
  }

  if (!values.brand || !values.out) {
    error(`Missing required flags: --brand and --out\n\n${STICKER_USAGE}`);
    return 2;
  }

  const dpi = values.dpi ? Number(values.dpi) : STICKER_DPI;
  if (!Number.isInteger(dpi) || dpi < 72 || dpi > 1200) {
    error(`--dpi must be an integer between 72 and 1200, got ${JSON.stringify(values.dpi)}`);
    return 2;
  }

  const mockupWidth = values["mockup-width"] ? Number(values["mockup-width"]) : 1600;
  if (!Number.isInteger(mockupWidth) || mockupWidth < 200 || mockupWidth > 6000) {
    error(`--mockup-width must be an integer between 200 and 6000, got ${JSON.stringify(values["mockup-width"])}`);
    return 2;
  }

  try {
    const result = await generateStickerFiles({
      brand: values.brand,
      shape: values.shape ?? "all",
      colourway: values.colourway,
      colorMode: values["color-mode"] ?? "cmyk",
      dpi,
      outDir: resolve(values.out),
      mockupWidth,
    });
    const lines = [
      `angle-brand print sticker: ${result.brandName} (${result.colourway}, ${result.shapes.join(", ")}, ${result.colorMode.toUpperCase()}, ${result.dpi} DPI) → ${values.out}`,
    ];
    for (const shape of result.shapes) {
      const p = result.paths.shapes[shape];
      lines.push(`  [${shape}] PDF: ${p.pdf}`);
      lines.push(`  [${shape}] SVG: ${p.svg}`);
      lines.push(`  [${shape}] PNG: ${p.png}`);
    }
    lines.push(`  Sheet mockup: ${result.paths.mockupPng}`);
    log(lines.join("\n"));
    return 0;
  } catch (e) {
    if (e instanceof PrintBrandRuleError) {
      error(`Brand rule violation [${e.code}]: ${e.message}`);
      return 1;
    }
    error(`angle-brand print sticker failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

/** Executes the print CLI subcommands (`card`, `sticker`). Returns an exit code (0 = ok, 1 = error, 2 = usage). */
export async function runPrintCli(args, { log = console.log, error = console.error } = {}) {
  const [sub, ...rest] = args;
  if (!sub || sub === "--help" || sub === "-h") {
    log(GENERAL_USAGE);
    return sub ? 0 : 2;
  }
  if (sub === "card") return runCardCli(rest, { log, error });
  if (sub === "sticker") return runStickerCli(rest, { log, error });
  error(`Unknown print product ${JSON.stringify(sub)} (available: card, sticker)\n\n${GENERAL_USAGE}`);
  return 2;
}
