#!/usr/bin/env node
// angleos-ui: the consumer checks as a CI step, UI coverage and its ratchet, the component candidates in a React Doctor
// report (design#89), and the layout codemod (design#77).
//   npx angleos-ui check [--fail-on <rule>]… [--allow <path>]… [--disable <rule>]… [dirs…] >> "$GITHUB_STEP_SUMMARY"
//   npx angleos-ui coverage [--update] [--json <file>] [--base <ref>] [--comment <file>] [apps…] >> "$GITHUB_STEP_SUMMARY"
//   npx angleos-ui candidates [--root <dir>] [--json <file>] <react-doctor.json> >> "$GITHUB_STEP_SUMMARY"
//   npx angleos-ui codemod layout [--dry-run] <paths…>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { parseArgs } from "node:util";
import {
  ADVISORY_RULES,
  type AdvisoryRuleId,
  type AppCoverage,
  type CheckViolation,
  COVERAGE_BASELINE_FILE,
  SOURCE_RULE_IDS,
  candidatesJson,
  coverageJson,
  formatCandidates,
  formatCoverageSummary,
  formatMarkdownSummary,
  formatNewElements,
  measureAppCoverage,
  type NewElement,
  newElements,
  parseAddedLines,
  parseReactDoctorReport,
  roundCoverage,
  runUiChecks,
  triageReactDoctor,
  writeBaseline,
} from "./checks/index.js";
import type { SourceRuleId } from "./checks/rules.js";
import { formatCodemodReport, runLayoutCodemod } from "./codemod/layout.js";

const usage = `Usage:
  angleos-ui check [--fail-on <rule>]… [--allow <path>]… [--disable <rule>]… [dirs…]
  angleos-ui coverage [--update] [--json <file>] [--base <ref>] [--comment <file>] [--latest <version>] [apps…]
  angleos-ui candidates [--root <dir>] [--json <file>] [--limit <n>] [--min-nodes <n>] <react-doctor.json>
  angleos-ui codemod layout [--dry-run] <paths…>

check     runs @angleos/ui/checks over each directory (default: src) and prints a Markdown summary, for
          $GITHUB_STEP_SUMMARY. Exits 1 when there are errors; advisory rules only warn.
  --fail-on  an advisory rule to fail on (${ADVISORY_RULES.join(", ")})
  --allow    a path to leave out, relative to each directory
  --disable  a rule not to run

coverage  measures how much of each app (default: .) is @angleos/ui and prints a Markdown summary. Reads
          ${COVERAGE_BASELINE_FILE} and ui-coverage.exceptions.json from each app; exits 1 when an app drops below its
          baseline.
  --update   raise each app's baseline to its coverage (or create it); never lowers one
  --json     write the report (per app, per directory, the top 25 files) to this file
  --base     list the raw, shadow and bypass elements on lines added since this git ref
  --comment  write that list to this file, for a pull request comment
  --latest   the newest @angleos/ui release, to show which apps are behind (default: this package's version)
  --depth    path segments per directory row (default: 3)

candidates  reads a React Doctor report (react-doctor --json) and prints, ranked, the repeated JSX worth a component:
            what @angleos/ui already draws ("use X") and new components with their props, then the complex
            components to split. Never fails on what it finds.
  --root       the directory React Doctor scanned (default: the report's "directory")
  --json       write the triage to this file (ui-candidates.json)
  --limit      rows per table (default: 10)
  --min-nodes  nodes a repeated tree needs to be kept (default: 6)

codemod layout  moves flex and grid boxes onto VStack, HStack, Wrap, Stack and Grid, and @/components/shell/*
                imports onto @angleos/ui, in every .tsx/.jsx file under the paths. Prints a Markdown report.
  --dry-run  report without writing`;

function fail(message: string): never {
  console.error(`${message}\n\n${usage}`);
  process.exit(2);
}

function parse<T>(read: () => T): T {
  try {
    return read();
  } catch (err) {
    fail((err as Error).message);
  }
}

const help = { type: "boolean", short: "h" } as const;

const [command, ...rest] = process.argv.slice(2);

if (command === "check") {
  const { values, positionals } = parse(() =>
    parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        "fail-on": { type: "string", multiple: true },
        allow: { type: "string", multiple: true },
        disable: { type: "string", multiple: true },
        help,
      },
    }),
  );
  if (values.help) {
    console.log(usage);
    process.exit(0);
  }
  const failOn = values["fail-on"] ?? [];
  const unknown = failOn.filter((r) => !(ADVISORY_RULES as readonly string[]).includes(r));
  if (unknown.length) fail(`Not an advisory rule: ${unknown.join(", ")}.`);
  const disable = values.disable ?? [];
  const unknownDisable = disable.filter((r) => !(SOURCE_RULE_IDS as readonly string[]).includes(r));
  if (unknownDisable.length) fail(`Unknown check rule: ${unknownDisable.join(", ")} (valid: ${SOURCE_RULE_IDS.join(", ")}).`);
  const dirs = positionals.length ? positionals : ["src"];
  const violations: CheckViolation[] = [];
  try {
    for (const dir of dirs) {
      const found = runUiChecks(dir, {
        failOn: failOn as AdvisoryRuleId[],
        allow: values.allow ?? [],
        disable: disable as SourceRuleId[],
      });
      violations.push(...(dirs.length > 1 ? found.map((v) => ({ ...v, file: `${dir}/${v.file}` })) : found));
    }
  } catch (err) {
    console.error((err as Error).message);
    process.exit(2);
  }
  process.stdout.write(formatMarkdownSummary(violations));
  process.exit(violations.some((v) => v.severity !== "warning") ? 1 : 0);
} else if (command === "coverage") {
  const { values, positionals } = parse(() =>
    parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        update: { type: "boolean" },
        json: { type: "string" },
        base: { type: "string" },
        comment: { type: "string" },
        latest: { type: "string" },
        depth: { type: "string" },
        help,
      },
    }),
  );
  if (values.help) {
    console.log(usage);
    process.exit(0);
  }
  if (values.comment && !values.base) fail("--comment needs --base.");
  const depth = values.depth === undefined ? undefined : Number(values.depth);
  if (depth !== undefined && !(Number.isInteger(depth) && depth > 0)) fail("--depth takes a whole number above 0.");
  const roots = positionals.length ? positionals : ["."];
  let apps: AppCoverage[];
  let added: Map<AppCoverage, NewElement[]> | undefined;
  try {
    apps = roots.map((root) =>
      measureAppCoverage(root, { ...(values.latest ? { latest: values.latest } : {}), ...(depth ? { depth } : {}) }),
    );
    if (values.base) {
      const base = values.base;
      added = new Map(
        apps.map((app) => {
          const diff = execFileSync("git", ["diff", "--relative", "--unified=0", "--no-color", `${base}...HEAD`, "--", "."], {
            cwd: app.root,
            encoding: "utf8",
            maxBuffer: 256 * 1024 * 1024,
          });
          return [app, newElements(app, parseAddedLines(diff))];
        }),
      );
    }
  } catch (err) {
    console.error((err as Error).message);
    process.exit(2);
  }
  const notes: string[] = [];
  if (values.update) {
    for (const app of apps) {
      const now = roundCoverage(app.coverage);
      if (app.baseline !== undefined && now < app.baseline) {
        notes.push(`${app.name}: baseline kept at ${app.baseline}%. --update never lowers it; edit ${COVERAGE_BASELINE_FILE} by hand and say why in the PR.`);
        continue;
      }
      writeBaseline(app.root, app.coverage);
      notes.push(`${app.name}: baseline ${app.baseline === undefined ? "set" : "raised"} to ${now}%.`);
      app.baseline = now;
      app.status = "held";
    }
  }
  if (values.json) writeFileSync(values.json, `${JSON.stringify(coverageJson(apps, added), null, 2)}\n`);
  if (values.comment && added) writeFileSync(values.comment, formatNewElements(apps, added));
  process.stdout.write(formatCoverageSummary(apps, added));
  for (const note of notes) console.error(note);
  process.exit(apps.some((a) => a.status === "dropped") ? 1 : 0);
} else if (command === "candidates") {
  const { values, positionals } = parse(() =>
    parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        root: { type: "string" },
        json: { type: "string" },
        limit: { type: "string" },
        "min-nodes": { type: "string" },
        help,
      },
    }),
  );
  if (values.help) {
    console.log(usage);
    process.exit(0);
  }
  if (positionals.length !== 1) fail("Give one React Doctor report (react-doctor --json --json-out <file>).");
  const whole = (name: string, v: string | undefined) => {
    const n = v === undefined ? undefined : Number(v);
    if (n !== undefined && !(Number.isInteger(n) && n > 0)) fail(`--${name} takes a whole number above 0.`);
    return n;
  };
  const limit = whole("limit", values.limit);
  const minNodes = whole("min-nodes", values["min-nodes"]);
  try {
    const report = triageReactDoctor(parseReactDoctorReport(readFileSync(positionals[0] as string, "utf8")), {
      ...(values.root ? { root: values.root } : {}),
      ...(minNodes ? { minNodes } : {}),
    });
    if (values.json) writeFileSync(values.json, `${JSON.stringify(candidatesJson(report), null, 2)}\n`);
    process.stdout.write(formatCandidates(report, limit ? { limit } : {}));
    if (report.unparseable > 0) {
      console.error(
        `Warning: ${report.unparseable} React Doctor diagnostic${report.unparseable === 1 ? "" : "s"} had an unparseable message format and could not be triaged.`,
      );
    }
  } catch (err) {
    console.error((err as Error).message);
    process.exit(2);
  }
} else if (command === "codemod") {
  const [name, ...paths] = rest;
  if (name !== "layout") fail(name ? `No codemod "${name}".` : "Name a codemod.");
  const { values, positionals } = parse(() =>
    parseArgs({ args: paths, allowPositionals: true, options: { "dry-run": { type: "boolean" }, help } }),
  );
  if (values.help) {
    console.log(usage);
    process.exit(0);
  }
  if (!positionals.length) fail("Give the files or directories to convert.");
  try {
    const dryRun = Boolean(values["dry-run"]);
    const results = runLayoutCodemod(positionals, { dryRun }).map((r) => ({ ...r, file: relative(process.cwd(), r.file) }));
    process.stdout.write(formatCodemodReport(results, { dryRun }));
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
} else if (command === "-h" || command === "--help") {
  console.log(usage);
} else {
  fail(command ? `No command "${command}".` : "Name a command.");
}
