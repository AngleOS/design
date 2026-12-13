// CLI runner for `angle-brand print <card|tee|polo|hat> ...` and `angleos-print ...`.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { TEE_PRINT_DPI } from "./apparel.mjs";
import {
  generateBusinessCardFiles,
  generateHatFiles,
  generatePoloFiles,
  generateTeeFiles,
} from "./node.mjs";
import { PrintBrandRuleError } from "./rules.mjs";

const USAGE = `usage:
  angle-brand print card --brand <angle|angle-games|file> --person <file> --out <dir>
         [--colourway <name>] [--size us|eu] [--color-mode cmyk|rgb] [--mockup-width <px>]

  angle-brand print tee --brand <angle|angle-games|file> --out <dir>
         [--colourway <name>] [--placement left-chest|full-front|back|all]
         [--lockup horizontal|vertical|icon] [--garment-hex <#RRGGBB|black|white|navy|charcoal|forest|cream>]
         [--color-mode rgb|cmyk] [--dpi 300] [--mockup-width <px>]

  angle-brand print polo --brand <angle|angle-games|file> --out <dir>
         [--colourway <name>] [--lockup horizontal|vertical|icon]
         [--thread-chart madeira|isacord] [--printful-only]
         [--garment-hex <#RRGGBB|black|white|navy|charcoal|forest|cream>] [--width-in <inches>] [--mockup-width <px>]

  angle-brand print hat --brand <angle|angle-games|file> --out <dir>
         [--colourway <name>] [--lockup horizontal|vertical|icon]
         [--thread-chart madeira|isacord] [--printful-only]
         [--garment-hex <#RRGGBB|black|white|navy|charcoal|forest|cream>] [--width-in <inches>] [--mockup-width <px>]

Products:
  card   2-page vector PDF (bleed, crop marks, outlined fonts), desk mockup PNG, front/back SVGs
  tee    300 DPI transparent PNG in print-area size (4x4 in or 12x16 in), vector SVG/PDF, tee mockup PNG
  polo   Embroidery-ready vector SVG/PDF (flat 1-3 threads), Madeira/Isacord thread list, polo mockup PNG
  hat    Embroidery-ready vector SVG/PDF (flat 1-3 threads), Madeira/Isacord thread list, hat mockup PNG`;

const PRODUCTS = new Set(["card", "tee", "polo", "hat"]);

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

function parseMockupWidth(raw, error) {
  const mockupWidth = raw ? Number(raw) : 1600;
  if (!Number.isInteger(mockupWidth) || mockupWidth < 200 || mockupWidth > 6000) {
    error(`--mockup-width must be an integer between 200 and 6000, got ${JSON.stringify(raw)}`);
    return null;
  }
  return mockupWidth;
}

/** Executes the print CLI subcommands (`card`, `tee`, `polo`, `hat`). Returns exit code (0 = ok, 1 = error, 2 = usage). */
export async function runPrintCli(args, { log = console.log, error = console.error } = {}) {
  const [sub, ...rest] = args;
  if (!sub || sub === "--help" || sub === "-h") {
    log(USAGE);
    return sub ? 0 : 2;
  }
  if (!PRODUCTS.has(sub)) {
    error(`Unknown print product ${JSON.stringify(sub)} (available: card, tee, polo, hat)\n\n${USAGE}`);
    return 2;
  }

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
        placement: { type: "string" },
        lockup: { type: "string" },
        "garment-hex": { type: "string" },
        dpi: { type: "string" },
        "thread-chart": { type: "string" },
        "printful-only": { type: "boolean" },
        "width-in": { type: "string" },
        name: { type: "string" },
        title: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        site: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (e) {
    error(`${e.message}\n\n${USAGE}`);
    return 2;
  }

  if (values.help) {
    log(USAGE);
    return 0;
  }

  if (!values.brand || !values.out) {
    error(`Missing required flags: --brand and --out\n\n${USAGE}`);
    return 2;
  }

  const mockupWidth = parseMockupWidth(values["mockup-width"], error);
  if (mockupWidth === null) return 2;

  try {
    if (sub === "card") {
      if (!values.person && !values.name) {
        error(`Missing required flag for card: --person (or --name)\n\n${USAGE}`);
        return 2;
      }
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
    }

    if (sub === "tee") {
      const dpi = values.dpi ? Number(values.dpi) : TEE_PRINT_DPI;
      if (!Number.isInteger(dpi) || dpi < 72 || dpi > 600) {
        error(`--dpi must be an integer between 72 and 600, got ${JSON.stringify(values.dpi)}`);
        return 2;
      }
      const placementArg = (values.placement ?? "full-front").trim().toLowerCase();
      const placements = placementArg === "all" ? ["left-chest", "full-front", "back"] : [placementArg];
      const outDir = resolve(values.out);

      for (const placement of placements) {
        const result = await generateTeeFiles({
          brand: values.brand,
          colourway: values.colourway,
          placement,
          lockup: values.lockup,
          garmentHex: values["garment-hex"],
          colorMode: values["color-mode"] ?? "rgb",
          dpi,
          outDir,
          mockupWidth,
        });
        log(
          `angle-brand print tee: ${result.meta.brandName} (${result.meta.placementLabel}, ${result.meta.colourway}, ${result.meta.printAreaPx.width}×${result.meta.printAreaPx.height} px @ ${dpi} DPI) → ${values.out}\n` +
            `  PNG:    ${result.paths.png}\n` +
            `  SVG:    ${result.paths.svg}\n` +
            `  PDF:    ${result.paths.pdf}\n` +
            `  Mockup: ${result.paths.mockupPng}`,
        );
      }
      return 0;
    }

    // polo or hat
    const widthIn = values["width-in"] ? Number(values["width-in"]) : undefined;
    if (widthIn !== undefined && (!Number.isFinite(widthIn) || widthIn <= 0)) {
      error(`--width-in must be a positive number, got ${JSON.stringify(values["width-in"])}`);
      return 2;
    }

    const generator = sub === "hat" ? generateHatFiles : generatePoloFiles;
    const result = await generator({
      brand: values.brand,
      colourway: values.colourway,
      lockup: values.lockup ?? "horizontal",
      threadChart: values["thread-chart"] ?? "madeira",
      printfulOnly: Boolean(values["printful-only"]),
      garmentHex: values["garment-hex"],
      widthIn,
      outDir: resolve(values.out),
      mockupWidth,
    });
    const threadSummary = result.threads.map((t) => `${t.chart.toUpperCase()} ${t.code} ${t.name}`).join(", ");
    log(
      `angle-brand print ${sub}: ${result.meta.brandName} (${result.meta.placementLabel}, ${result.meta.colourway}, ${result.threads.length} thread${result.threads.length === 1 ? "" : "s"}: ${threadSummary}) → ${values.out}\n` +
        `  SVG:     ${result.paths.svg}\n` +
        `  PDF:     ${result.paths.pdf}\n` +
        `  Threads: ${result.paths.threadsTxt}, ${result.paths.threadsJson}\n` +
        `  Mockup:  ${result.paths.mockupPng}`,
    );
    return 0;
  } catch (e) {
    if (e instanceof PrintBrandRuleError) {
      error(`Brand rule violation [${e.code}]: ${e.message}`);
      return 1;
    }
    error(`angle-brand print ${sub} failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}
