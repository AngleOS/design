// Tests for scripts/lint-workflows.mjs, ported from the hub's tests/test_lint.py (AngleOS/projects#727).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { lintWorkflows, workflowFiles, workflowProblems } from "../scripts/lint-workflows.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, "scripts/lint-workflows.mjs");

const WORKFLOW = `name: ci
on:
  push:
    branches: [master]
jobs:
  changes:
    runs-on: ubuntu-latest
    outputs:
      timeout-minutes: \${{ steps.f.outputs.t }}
    steps:
      - uses: actions/checkout@v7
      - name: slow
        timeout-minutes: 5
        run: make
  # a commented job
  tests:
    needs: changes
    runs-on: [self-hosted, ci-light, Linux]
    timeout-minutes: 30
    strategy:
      matrix:
        os: [a, b]
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: github/codeql-action/init@915412ff23e8b7659517e607487dbeae018f2934
      - uses: ./.github/actions/local
      - uses: docker://alpine:3
  release:
    uses: ./.github/workflows/release.yml
    secrets: inherit
  'deploy':
    runs-on: ubuntu-latest
    steps:
      - uses: "actions/github-script@v9"
`;

/** Runs the CLI; → [exit code, stdout]. */
function cli(...args) {
  try {
    return [0, execFileSync(process.execPath, [script, ...args], { encoding: "utf8" })];
  } catch (err) {
    return [err.status, err.stdout];
  }
}

function withTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "lint-workflows-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a job needs its own timeout-minutes and every action a SHA pin with a version comment", () => {
  // A step's timeout or an output named so doesn't count; a job calling a reusable workflow can't set one. Local
  // actions and docker images aren't pinned by SHA.
  const got = workflowProblems(WORKFLOW);
  assert.deepEqual(
    got.map(([line, msg]) => [line, msg.startsWith("`") ? msg.split(" ")[0] : msg]),
    [
      [6, "job `changes` has no timeout-minutes"],
      [11, "`actions/checkout@v7`"],
      [25, "`github/codeql-action/init@915412ff23e8b7659517e607487dbeae018f2934`"],
      [31, "job `deploy` has no timeout-minutes"],
      [34, "`actions/github-script@v9`"],
    ],
  );
  assert.match(got[1][1], /not pinned to a commit SHA/);
  assert.match(got[2][1], /no `# <version>` comment/);
});

test("a workflow without jobs has nothing to time out", () => {
  assert.deepEqual(workflowProblems("name: x\non: push\n"), []);
});

test("this repo's workflows pass, and the CLI lints the repo by default", () => {
  assert.ok(workflowFiles(repoRoot).some((f) => f.endsWith(".github/workflows/ci.yml")));
  assert.deepEqual(lintWorkflows(workflowFiles(repoRoot)), []);
  assert.deepEqual(cli(), [0, "lint-workflows: ok\n"]);
});

test("the CLI lints another repo's workflows or the files given, and exits 1 on a finding", () => {
  withTmp((dir) => {
    mkdirSync(join(dir, ".github/workflows"), { recursive: true });
    writeFileSync(join(dir, ".github/workflows/ci.yml"), "jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n");
    const [code, out] = cli(dir);
    assert.equal(code, 1);
    assert.match(out, /ci\.yml:2: job `a` has no timeout-minutes/);
    assert.match(out, /ci\.yml:4: `actions\/checkout@v7` is not pinned to a commit SHA/);

    const file = join(dir, "wf.yaml");
    writeFileSync(file, WORKFLOW);
    const [code2, out2] = cli(file);
    assert.equal(code2, 1);
    assert.ok(out2.includes(`${file}:6: job \`changes\` has no timeout-minutes`));
  });
  assert.deepEqual(workflowFiles(join(repoRoot, "no-such-repo")), []);
});
