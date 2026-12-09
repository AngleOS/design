#!/usr/bin/env node
// angleos-ui: the consumer checks as a CI step and the layout codemod (design#77).
//   npx angleos-ui check [--fail-on <rule>]… [--allow <path>]… [--disable <rule>]… [dirs…] >> "$GITHUB_STEP_SUMMARY"
//   npx angleos-ui codemod layout [--dry-run] <paths…>
import { relative } from "node:path";
import { parseArgs } from "node:util";
import {
  ADVISORY_RULES,
  type AdvisoryRuleId,
  type CheckViolation,
  formatMarkdownSummary,
  runUiChecks,
} from "./checks/index.js";
import type { SourceRuleId } from "./checks/rules.js";
import { formatCodemodReport, runLayoutCodemod } from "./codemod/layout.js";

const usage = `Usage:
  angleos-ui check [--fail-on <rule>]… [--allow <path>]… [--disable <rule>]… [dirs…]
  angleos-ui codemod layout [--dry-run] <paths…>

check     runs @angleos/ui/checks over each directory (default: src) and prints a Markdown summary, for
          $GITHUB_STEP_SUMMARY. Exits 1 when there are errors; advisory rules only warn.
  --fail-on  an advisory rule to fail on (${ADVISORY_RULES.join(", ")})
  --allow    a path to leave out, relative to each directory
  --disable  a rule not to run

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
  const dirs = positionals.length ? positionals : ["src"];
  const violations: CheckViolation[] = [];
  try {
    for (const dir of dirs) {
      const found = runUiChecks(dir, {
        failOn: failOn as AdvisoryRuleId[],
        allow: values.allow ?? [],
        disable: (values.disable ?? []) as SourceRuleId[],
      });
      violations.push(...(dirs.length > 1 ? found.map((v) => ({ ...v, file: `${dir}/${v.file}` })) : found));
    }
  } catch (err) {
    console.error((err as Error).message);
    process.exit(2);
  }
  process.stdout.write(formatMarkdownSummary(violations));
  process.exit(violations.some((v) => v.severity !== "warning") ? 1 : 0);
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
