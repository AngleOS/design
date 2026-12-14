#!/usr/bin/env node
// CLI for @angleos/lighthouse-config: runs Lighthouse (mobile + desktop), evaluates performance budgets, insights and
// explicit agent-readiness assertions, writes HTML/JSON reports and a Markdown summary with optional baseline deltas.
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { FORM_FACTORS, PRESET_NAMES } from "../src/presets.mjs";
import { runGate, splitChromeFlags, startStaticServer } from "../src/runner.mjs";

const USAGE = `Usage:
  angleos-lighthouse [options]
  angleos-lighthouse serve <dir> [--port 4173]

Options:
  --urls <list-or-json>       URLs/paths (newline-separated or path to .json file; repeatable)
  --base-url <url>            Base URL for relative paths (e.g. https://anglehq.net)
  --serve-command <cmd>       Command to start a local server before auditing
  --serve-dir <dir>           Built static directory to serve on an ephemeral local port
  --ready-url <url>           HTTP URL to poll until ready when using --serve-command
  --ready-pattern <regex>     Stdout/stderr pattern to wait for when using --serve-command
  --ready-timeout <seconds>   Max seconds to wait for server readiness (default: 60)
  --preset <name>             Budget preset: ${PRESET_NAMES.join(" | ")} (default: site)
  --blocking                  Exit 1 when any error assertion fails (default: report-only)
  --no-blocking               Always exit 0 after reporting assertions (default)
  --form-factors <list>       Comma-separated: mobile,desktop (default: mobile,desktop)
  --runs <n>                  Max Lighthouse runs per URL/form factor (default: 3)
  --output-dir <dir>          Directory for reports and summary files (default: .lighthouse-gate)
  --baseline <file>           Previous summary.json to compute deltas against
  --summary-file <file>       Append Markdown summary here (defaults to $GITHUB_STEP_SUMMARY)
  --config <file>             Optional JSON/JS override config for budgets, insights or Chrome flags
  --chrome-path <path>        Explicit Chrome/Chromium binary (default: CHROME_PATH or auto-detect)
  --extra-chrome-flags <str>  Space-separated extra flags passed to Chrome
  -h, --help                  Show this help
`;

function emitAnnotation(level, message) {
  if (process.env.GITHUB_ACTIONS === "true") {
    console.log(`::${level} title=Lighthouse gate::${message.replace(/\r?\n/g, " ")}`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "serve") {
    const dir = argv[1];
    if (!dir || dir.startsWith("-")) {
      console.error("Usage: angleos-lighthouse serve <dir> [--port 4173]");
      process.exit(1);
    }
    const { values } = parseArgs({
      args: argv.slice(2),
      options: { port: { type: "string", default: "4173" }, host: { type: "string", default: "127.0.0.1" } },
    });
    const port = values.port.trim() ? Number(values.port) : Number.NaN;
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      console.error(`Invalid --port ${JSON.stringify(values.port)}: expected an integer between 0 and 65535.`);
      process.exit(2);
    }
    const srv = await startStaticServer(dir, { port, host: values.host });
    console.log(`serving ${dir} at ${srv.baseUrl}`);
    const stop = () => srv.close().then(() => process.exit(0));
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    return;
  }

  // Node's parseArgs rejects `--extra-chrome-flags "--foo"` because the value begins with `-`.
  // Normalize `--extra-chrome-flags <val>` to `--extra-chrome-flags=<val>` before parsing.
  const normalizedArgv = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--extra-chrome-flags" && i + 1 < argv.length) {
      normalizedArgv.push(`--extra-chrome-flags=${argv[i + 1]}`);
      i++;
    } else {
      normalizedArgv.push(argv[i]);
    }
  }

  const { values } = parseArgs({
    args: normalizedArgv,
    options: {
      urls: { type: "string", multiple: true },
      "base-url": { type: "string" },
      "serve-command": { type: "string" },
      "serve-dir": { type: "string" },
      "ready-url": { type: "string" },
      "ready-pattern": { type: "string" },
      "ready-timeout": { type: "string", default: "60" },
      preset: { type: "string", default: "site" },
      blocking: { type: "boolean", default: false },
      "no-blocking": { type: "boolean", default: false },
      "form-factors": { type: "string", default: FORM_FACTORS.join(",") },
      runs: { type: "string", default: "3" },
      "output-dir": { type: "string", default: ".lighthouse-gate" },
      baseline: { type: "string" },
      "summary-file": { type: "string" },
      config: { type: "string" },
      "chrome-path": { type: "string" },
      "extra-chrome-flags": { type: "string", multiple: true },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return;
  }

  const blocking = values["no-blocking"] ? false : Boolean(values.blocking);
  const urlsInput = values.urls?.length === 1 ? values.urls[0] : values.urls?.join("\n") ?? "";
  const formFactors = values["form-factors"]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (formFactors.length === 0 || formFactors.some((ff) => !FORM_FACTORS.includes(ff))) {
    console.error(
      `Invalid --form-factors ${JSON.stringify(values["form-factors"])}: expected one or more of ${FORM_FACTORS.join(", ")}.`,
    );
    process.exit(2);
  }
  const readyTimeoutSec = values["ready-timeout"].trim() ? Number(values["ready-timeout"]) : Number.NaN;
  if (!Number.isFinite(readyTimeoutSec) || readyTimeoutSec <= 0) {
    console.error(`Invalid --ready-timeout ${JSON.stringify(values["ready-timeout"])}: expected a positive number of seconds.`);
    process.exit(2);
  }
  const runs = values.runs.trim() ? Number(values.runs) : Number.NaN;
  if (!Number.isInteger(runs) || runs < 1) {
    console.error(`Invalid --runs ${JSON.stringify(values.runs)}: expected a positive integer.`);
    process.exit(2);
  }
  const extraChromeFlags = (values["extra-chrome-flags"] ?? []).flatMap((v) => splitChromeFlags(v));

  const result = await runGate({
    urls: urlsInput,
    baseUrl: values["base-url"] ?? "",
    serveCommand: values["serve-command"] ?? "",
    serveDir: values["serve-dir"] ?? "",
    readyUrl: values["ready-url"] ?? "",
    readyPattern: values["ready-pattern"] ?? "",
    readyTimeoutMs: readyTimeoutSec * 1000,
    preset: values.preset,
    blocking,
    formFactors,
    runs,
    outputDir: values["output-dir"],
    baselinePath: values.baseline ?? "",
    configPath: values.config ?? "",
    chromePath: values["chrome-path"] || process.env.CHROME_PATH,
    extraChromeFlags,
  });

  const summaryTarget = values["summary-file"] ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryTarget) {
    appendFileSync(summaryTarget, `${result.markdown}\n`);
  }

  console.log(`\n${result.markdown}`);

  for (const entry of result.summary.urls) {
    for (const ff of ["mobile", "desktop"]) {
      const r = entry[ff];
      if (!r) continue;
      for (const f of r.failures ?? []) {
        emitAnnotation(blocking ? "error" : "warning", `${entry.key} (${ff}) ${f.id}: ${f.message}`);
      }
      for (const w of r.warnings ?? []) {
        emitAnnotation("warning", `${entry.key} (${ff}) ${w.id}: ${w.message}`);
      }
    }
  }

  process.exitCode = result.exitCode;
}

main().catch((err) => {
  console.error(err?.stack ?? String(err));
  process.exit(1);
});
