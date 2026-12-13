#!/usr/bin/env node
// CLI for @angleos/brand/manifest:
//   - `init`    scaffolds or drafts a client brand/ folder (lib/manifest-init.js)
//   - `publish` validates brand/brand.json, hashes publish.public files, stages them, and writes a resolved manifest (lib/manifest-publish.js)
// Invoked as `brand <init|publish> [...]`, `angle-brand-manifest <init|publish> [...]`, or `angle-brand <init|publish> [...]`.
import { realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const INIT_USAGE = `usage: angle-brand-manifest init [dir] [--from-url <site>] [--name <name>] [--slug <slug>] [--force] [--json]
       brand init [dir] [--from-url <site>] [--name <name>] [--slug <slug>] [--force] [--json]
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

export const PUBLISH_USAGE = `usage: brand publish [options]
       angle-brand-manifest publish [options]
       angle-brand publish [options]

Reads brand/brand.json, validates it against brand-manifest-v1.json, refuses any path
outside publish.public, gives each public file a content-hashed name, and writes a
resolved manifest mapping logical names to hashed HTTPS CDN URLs.

Options:
  --manifest <path>   Path to brand.json (default: brand/brand.json)
  --dir <path>        Brand folder (default: dirname(--manifest))
  --cdn-base <url>    HTTPS CDN base URL (default: https://cdn.anglehq.net/brands/<slug>/)
  --stage <dir>       Empty directory to stage hashed files for rclone upload
  --plan-dir <dir>    Empty directory for rclone --files-from-raw lists (prints TSV plan to stdout)
  --out <path>        Output path for resolved manifest JSON
  --dry-run           Validate and plan without writing staged files or resolved manifest
  --json              Print the resolved manifest JSON to stdout
  -h, --help          Show this help`;

export const USAGE = `usage: brand <init|publish> [options]
       angle-brand-manifest <init|publish> [options]

Commands:
  init      Scaffold a client brand/ folder or draft one from a website (--from-url)
  publish   Validate brand/brand.json, hash publish.public files, stage for CDN upload, and write resolved manifest

Run \`brand <command> --help\` for command options.`;

async function runInitCommand(cmdArgs, io) {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: cmdArgs,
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
    io.error(`${err.message}\n\n${INIT_USAGE}`);
    return 2;
  }

  if (values.help) {
    io.log(INIT_USAGE);
    return 0;
  }

  if (positionals.length > 1) {
    io.error(`Expected at most one output directory, got ${positionals.length}.\n\n${INIT_USAGE}`);
    return 2;
  }

  const cwd = io.cwd ?? process.cwd();
  const outDir = resolve(cwd, values.out ?? positionals[0] ?? "brand");

  try {
    const { initBrand } = await import("./manifest-init.js");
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

    const displayDir = relative(cwd, result.outDir) || ".";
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

async function runPublishCommand(cmdArgs, io) {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: cmdArgs,
      allowPositionals: true,
      options: {
        manifest: { type: "string" },
        dir: { type: "string" },
        "cdn-base": { type: "string" },
        stage: { type: "string" },
        "plan-dir": { type: "string" },
        out: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    }));
  } catch (err) {
    io.error(`brand publish: ${err.message}\n\n${PUBLISH_USAGE}`);
    return 2;
  }

  if (values.help) {
    io.log(PUBLISH_USAGE);
    return 0;
  }
  if (positionals.length > 0) {
    io.error(`brand publish: unexpected argument "${positionals[0]}"\n\n${PUBLISH_USAGE}`);
    return 2;
  }
  if (values["plan-dir"] && values.json) {
    io.error("brand publish: --plan-dir and --json both write to stdout; pick one");
    return 2;
  }
  if (values["plan-dir"] && !values["dry-run"] && !values.stage) {
    io.error("brand publish: --plan-dir requires --stage (unless --dry-run is set)");
    return 2;
  }

  const cwd = io.cwd ?? process.cwd();
  const baseDir = values.dir ? resolve(cwd, values.dir) : undefined;
  const manifestPath = values.manifest
    ? resolve(cwd, values.manifest)
    : baseDir
      ? join(baseDir, "brand.json")
      : resolve(cwd, "brand/brand.json");
  const stageDir = values.stage ? resolve(cwd, values.stage) : undefined;
  const planDir = values["plan-dir"] ? resolve(cwd, values["plan-dir"]) : undefined;
  const outManifestPath = values.out ? resolve(cwd, values.out) : undefined;

  try {
    const { planBrandPublish, stageBrandPublish } = await import("./manifest-publish.js");
    const plan = planBrandPublish({
      manifestPath,
      baseDir,
      cdnBase: values["cdn-base"],
    });

    const result = stageBrandPublish(plan, {
      stageDir,
      planDir,
      outManifestPath,
      dryRun: values["dry-run"],
    });

    if (values.json) {
      io.log(JSON.stringify(plan.resolvedManifest, null, 2));
    } else if (values["plan-dir"] && !values["dry-run"]) {
      for (const line of result.planLines) {
        io.log(`${line.listPath}\t${line.cacheControl}\t${line.contentType}`);
      }
    } else {
      const mode = values["dry-run"] ? "dry-run" : values.stage ? "staged" : "planned";
      io.log(`brand publish (${mode}): ${plan.slug} — ${plan.files.length} public file(s) → ${plan.cdnBase}`);
      for (const f of plan.files) {
        io.log(`  ${f.logicalPath} → ${f.hashedPath} (${f.contentType}, ${f.cacheControl})`);
      }
      if (!values["dry-run"] && outManifestPath) {
        io.log(`resolved manifest → ${outManifestPath}`);
      }
    }
    return 0;
  } catch (err) {
    io.error(`brand publish: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

/**
 * Runs the brand manifest CLI (`init` or `publish`). Returns a process exit code
 * (0 on success, 2 on usage error, 1 on validation/runtime error).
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

  if (cmd === "init") return runInitCommand(args.slice(1), io);
  if (cmd === "publish") return runPublishCommand(args.slice(1), io);

  io.error(`Unknown command "${cmd}".\n\n${USAGE}`);
  return 2;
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
