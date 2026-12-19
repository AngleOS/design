#!/usr/bin/env node
// Which of ci.yml's check jobs a run needs (AngleOS/projects#1689), written by its `changes` job as `<job>=true|false`
// outputs that each job's `if:` reads.
//   - pull_request: the jobs whose package, a package its tests read, or a root file it reads changed against the PR's
//     base (the merge commit's first parent). `repo` (the release guard) runs on every PR; a kb/-only PR runs nothing
//     else. A path this file doesn't place, ci.yml, this script and the root package.json/package-lock.json run all.
//   - push (master): none. The PR's run already passed them; the push runs `verdaccio`'s canaries alone.
//   - schedule, workflow_dispatch: all, the daily full run on master that catches a merge two green PRs broke
//     (master's required check isn't strict, so a PR can merge behind master).
// tests/ci-changes.test.mjs scans every package for the imports and `../` paths that leave it and fails when a map
// below misses one.
//
//   node scripts/ci-changes.mjs <event>    (run in the checkout; appends to $GITHUB_OUTPUT when set)
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const JOBS = ["brand", "ui", "ui-themes", "email", "print", "lighthouse-config", "seo", "repo", "no-bloat"];

/** Each workspace package's jobs (packages/<dir>). */
export const PACKAGE_JOBS = {
  brand: ["brand"],
  ui: ["ui", "ui-themes"],
  email: ["email"],
  print: ["print"],
  "lighthouse-config": ["lighthouse-config"],
  seo: ["seo"],
};

/** The other packages whose files a package's jobs read: a change to one of them runs these jobs too. */
export const READS = {
  // pretest/prebuild build @angleos/ui, and dist/DESIGN.md comes from @angleos/ui/design-md (a devDependency);
  // tests/fail-fast.test.mjs runs `angle-brand print`, which loads @angleos/print/cli.
  brand: ["ui", "print"],
  // Storybook and the story tests theme with @angleos/brand, linked by the workspace but left out of devDependencies
  // (it keeps release-please's graph acyclic); tests/email-kit.test.mjs reads @angleos/email's snapshots; Storybook's
  // Print section (.storybook/print/) imports @angleos/print.
  ui: ["brand", "email", "print"],
  email: ["brand", "ui"],
  print: ["brand"],
  "lighthouse-config": [],
  seo: [],
};

const ALL = JOBS;

/** Root paths, first match wins: [pattern, the jobs besides `repo` it runs]. Anything unmatched runs all. */
export const ROOT_PATHS = [
  [/^(package\.json|package-lock\.json|\.github\/workflows\/ci\.yml|scripts\/ci-changes\.mjs)$/, ALL],
  // packages/brand/tests/publish.test.mjs lints publish-client-brand.yml with lint-workflows.mjs.
  [/^(scripts\/lint-workflows\.mjs|\.github\/workflows\/publish-client-brand\.yml)$/, ["brand"]],
  // packages/ui/tests/storybook-chrome.test.mjs reads lighthouse-storybook.yml; story-copy.test.tsx runs slop-lint.py.
  [/^(\.github\/workflows\/lighthouse-storybook\.yml|\.github\/scripts\/slop-lint\.py)$/, ["ui"]],
  [/^\.github\/scripts\/playwright-install\.sh$/, ["ui", "ui-themes"]],
  [/^scripts\/(check-no-bloat(\.test)?\.mjs|no-bloat-baseline\.json)$/, ["no-bloat"]],
  // The repo's own tooling, docs and release config: `repo` alone.
  [
    /^(\.github|scripts|tests|\.angle)\/|^[^/]+\.md$|^(LICENSE|\.preflight\.toml|\.gitattributes|release-please-config\.json|\.release-please-manifest\.json|doctor\.config\.json)$/,
    [],
  ],
];

/** The set of jobs a PR changing `files` (repo-relative paths) needs. */
export function jobsFor(files) {
  const out = new Set(["repo"]);
  const add = (jobs) => jobs.forEach((j) => out.add(j));
  for (const f of files) {
    if (!f || f.startsWith("kb/")) continue;
    const pkg = /^packages\/([^/]+)\//.exec(f)?.[1];
    if (pkg !== undefined) {
      if (!Object.hasOwn(READS, pkg)) {
        add(ALL);
        continue;
      }
      // check-no-bloat.mjs packs every @angleos/* package.
      add(["no-bloat", ...PACKAGE_JOBS[pkg]]);
      for (const [p, reads] of Object.entries(READS)) if (reads.includes(pkg)) add(PACKAGE_JOBS[p]);
      continue;
    }
    add(ROOT_PATHS.find(([re]) => re.test(f))?.[1] ?? ALL);
  }
  return out;
}

/** The jobs for a run of `event`; `diff` lists a PR's changed files. Throws on an event ci.yml doesn't run on. */
export function jobsForEvent(event, diff) {
  if (event === "pull_request") return jobsFor(diff());
  if (event === "push") return new Set();
  if (event === "schedule" || event === "workflow_dispatch") return new Set(ALL);
  throw new Error(`ci-changes: unknown event ${JSON.stringify(event)} (pull_request, push, schedule, workflow_dispatch)`);
}

function prFiles() {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", "HEAD^2"], { stdio: "ignore" });
  } catch {
    throw new Error("ci-changes: HEAD is not a pull_request merge commit (HEAD^2 missing)");
  }
  return execFileSync("git", ["diff", "--no-renames", "--name-only", "-z", "HEAD^1", "HEAD"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const jobs = jobsForEvent(process.argv[2], prFiles);
    const lines = JOBS.map((j) => `${j}=${jobs.has(j)}`).join("\n") + "\n";
    process.stdout.write(lines);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
