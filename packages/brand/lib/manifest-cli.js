#!/usr/bin/env node
// CLI for @angleos/brand/manifest: drafts or scaffolds a client brand/ folder (brand.json, theme.css, logo/,
// email/, fonts/) that validates against brand-manifest-v1.json and passes createBrand().
// Invoked as `angle-brand-manifest init [...]`, `angle-brand-manifest brand init [...]`, or `angle-brand init [...]`.
import { realpathSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { initBrand } from "./manifest-init.js";

export const USAGE = `usage: angle-brand-manifest init [dir] [--from-url <site>] [--name <name>] [--slug <slug>] [--force] [--json]
       angle-brand init [dir] [--from-url <site>] [--name <name>] [--slug <slug>] [--force] [--json]

Scaffolds an empty, commented client brand/ folder (brand.json, theme.css, logo/, email/, fonts/)
that validates against brand-manifest-v1.json. With --from-url, fetches the site (respecting
robots.txt), extracts its logo, accent and ground colours, and open-licensed fonts, writes a
draft brand/ folder, and prints what could not be found.

Options:
  --from-url <url>   Extract logo, colours and open-licensed fonts from a website
  --name <name>      Brand display name
  --slug <slug>      URL-safe lowercase brand slug (e.g. acme)
  --out, -o <dir>    Target directory (default: ./brand, or positional [dir])
  --force            Overwrite existing files in the target directory
  --json             Print machine-readable summary as JSON
  -h, --help         Show this help`;

/**
 * Runs the brand manifest CLI. Returns a process exit code (0 on success, 2 on usage/validation error, 1 on runtime error).
 */
export async function runManifestCli(
  argv = process.argv.slice(2),
  io = { log: console.log, error: console.error, cwd: process.cwd() },
) {
  const args = [...argv];
  if (args[0] === "brand") args.shift();
  const cmd = args[0];

  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    io.log(USAGE);
    return cmd ? 0 : 2;
  }

  if (cmd !== "init") {
    io.error(`Unknown command "${cmd}".\n\n${USAGE}`);
    return 2;
  }

  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: args.slice(1),
      allowPositionals: true,
      options: {
        "from-url": { type: "string" },
        name: { type: "string" },
        slug: { type: "string" },
        out: { type: "string", short: "o" },
        force: { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (err) {
    io.error(`${err.message}\n\n${USAGE}`);
    return 2;
  }

  if (values.help) {
    io.log(USAGE);
    return 0;
  }

  if (positionals.length > 1) {
    io.error(`Expected at most one output directory, got ${positionals.length}.\n\n${USAGE}`);
    return 2;
  }

  const outDir = resolve(io.cwd ?? process.cwd(), values.out ?? positionals[0] ?? "brand");

  try {
    const result = await initBrand({
      outDir,
      fromUrl: values["from-url"],
      name: values.name,
      slug: values.slug,
      force: Boolean(values.force),
    });

    if (values.json) {
      io.log(
        JSON.stringify(
          {
            ok: true,
            outDir: result.outDir,
            slug: result.slug,
            name: result.name,
            files: result.files,
            found: result.found,
            missing: result.missing,
          },
          null,
          2,
        ),
      );
      return 0;
    }

    const displayDir = relative(io.cwd ?? process.cwd(), result.outDir) || ".";
    if (values["from-url"]) {
      io.log(`Drafted ${result.name} (${result.slug}) in ${displayDir} from ${result.found.url ?? values["from-url"]}`);
      const foundItems = [
        result.found.logo && `logo: ${result.found.logo}`,
        result.found.accent && `accent: ${result.found.accent}`,
        result.found.ground && `ground: ${result.found.ground}`,
        result.found.fonts?.length && `fonts: ${result.found.fonts.join(", ")}`,
      ].filter(Boolean);
      if (foundItems.length) io.log(`Found: ${foundItems.join("; ")}`);
      else io.log("Found: no brand logo, colours, or open-licensed fonts");
      if (result.missing.length) {
        io.log("Missing:");
        for (const item of result.missing) io.log(`  - ${item}`);
      }
    } else {
      io.log(`Created brand template for ${result.name} (${result.slug}) in ${displayDir}`);
    }
    io.log(`Wrote ${result.files.length} files: ${result.files.join(", ")}`);
    return 0;
  } catch (err) {
    io.error(`brand init: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function isMainEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isMainEntrypoint()) {
  const code = await runManifestCli(process.argv.slice(2));
  process.exit(code);
}
