// Tests for scripts/lint-readmes.mjs (AngleOS/projects#1480).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractH2Headings, lintReadmes, readmeFiles, readmeProblems } from "../scripts/lint-readmes.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, "scripts/lint-readmes.mjs");

/** Runs the CLI; → [exit code, stdout]. */
function cli(...args) {
  try {
    return [0, execFileSync(process.execPath, [script, ...args], { encoding: "utf8" })];
  } catch (err) {
    return [err.status, err.stdout];
  }
}

function withTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "lint-readmes-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("catches exact and near-duplicate ## headings while ignoring fenced code blocks and distinct topics", () => {
  const bad = `# @angleos/brand

## Use it

\`\`\`sh
## Use it
# Shell comment inside fenced block
\`\`\`

## Client brands

Old draft describing Geist.

## Client brands: Angle Games

Canonical section describing Nunito SemiBold.

## Release

First release notes.

## Releases

Duplicate plural section.

## Theming

Tokens.

## Themeing

Typo near-duplicate.
`;
  const got = readmeProblems(bad);
  assert.deepEqual(
    got.map(([line, msg]) => [line, msg.split(" ")[0]]),
    [
      [14, "near-duplicate"],
      [22, "duplicate"],
      [30, "near-duplicate"],
    ],
  );
  assert.match(got[0][1], /`Client brands: Angle Games` overlaps `Client brands` \(line 10\)/);
  assert.match(got[1][1], /`Releases` overlaps `Release` \(line 18\)/);
  assert.match(got[2][1], /`Themeing` overlaps `Theming` \(line 26\)/);

  const ok = `# @angleos/brand

## Client brand manifest (\`@angleos/brand/manifest\`)

Schema docs.

## Client brands: Angle Games

Angle Games docs.

## Client brands: Acme Corp

Another distinct client brand.

## Phase 1

First phase.

## Phase 2

Second phase.

## Work on it

\`\`\`md
## Work on it
\`\`\`
`;
  assert.deepEqual(readmeProblems(ok), []);
});

test("parses closing `#`s, `: ` / ` - ` qualifiers and `(qualifier)` leads as the backtracking regexes did", () => {
  // AngleOS/projects#2094 rewrote these regexes to run in linear time; the expected values are the old code's output.
  const got = (h) => {
    const [x] = extractH2Headings(h);
    return [h, x.raw, x.leadKey, x.hasQualifier];
  };
  for (const want of [
    ["## Usage ##", "Usage", "usage", false],
    ["##\tUsage\t#\t", "Usage", "usage", false],
    ["## C#", "C#", "c", false],
    ["## Setup#", "Setup#", "setup", false],
    ["## Setup   (Linux)  ", "Setup   (Linux)", "setup", true],
    ["## Setup(Linux)x", "Setup(Linux)x", "setup linux x", false],
    ["## Setup ()", "Setup ()", "setup", false],
    ["## Setup (a) (b)", "Setup (a) (b)", "setup", true],
    ["## Setup - Linux", "Setup - Linux", "setup", true],
    ["## Setup-Linux", "Setup-Linux", "setup linux", false],
    ["## Setup — Linux", "Setup — Linux", "setup", true],
    ["## Setup: Linux", "Setup: Linux", "setup", true],
    ["## (Linux)", "(Linux)", "linux", false],
    ["## a [b](c) d", "a [b](c) d", "b d", false],
  ]) {
    assert.deepEqual(got(want[0]), want);
  }
});

test("catches superseded release instructions while allowing current release-please wording", () => {
  const bad = `# @angleos/ui

## Work on it

A new component: add source and stories. Bump \`version\` in \`package.json\` to release it as \`ui-v<version>\`.

Changing the brand: edit \`lib/\`, \`npm run build\`, bump \`version\`
in \`package.json\`, push.

Add a change file before opening the PR, and see \`.changes/README.md\` for format details.

On master, release-please opens \`chore(master): release\`.

- Never edit \`version\` in \`package.json\`
- Bump \`version\` in \`package.json\`
- Don't forget to bump \`version\` in \`package.json\`
`;
  const got = readmeProblems(bad);
  assert.deepEqual(
    got.map(([line]) => line),
    [5, 7, 10, 10, 12, 15, 16],
  );
  assert.match(got[0][1], /superseded release instruction "Bump `version` in `package\.json`"/);
  assert.match(got[1][1], /superseded release instruction "bump `version` in `package\.json`"/);
  assert.match(got[2][1], /superseded release instruction "Add a change file"/);
  assert.match(got[3][1], /superseded release doc `\.changes\/README\.md`/);
  assert.match(got[4][1], /superseded release PR title `chore\(master\): release`/);
  assert.match(got[5][1], /superseded release instruction "Bump `version` in `package\.json`"/);
  assert.match(got[6][1], /superseded release instruction "bump `version` in `package\.json`"/);

  const ok = `# Angle design

## Release

Use \`fix(<pkg>): …\` as the PR title and never edit \`version\` in \`package.json\` or \`.release-please-manifest.json\` by hand.
Do not bump \`version\` by hand or add \`.changes/\` files.
\`release-please\` bumps the version and opens \`chore: release master\`.
CI's \`repo\` job refuses hand edits to \`version\` and new \`.changes/\` files on feature PRs.
`;
  assert.deepEqual(readmeProblems(ok), []);
});

test("a superseded instruction matches across a line break, by any package.json path, or by hand", () => {
  const found = (text) => readmeProblems(text).map(([, msg]) => /"([^"]*)"/.exec(msg)?.[1] ?? msg);
  for (const [text, want] of [
    ["Bump the version in packages/ui/package.json.", ["Bump the version in packages/ui/package.json"]],
    ["Bump version in /package.json.", ["Bump version in /package.json"]],
    ["Set the `version`\n  in `a/*/package.json`.", ["Set the `version` in `a/*/package.json`"]],
    ["Updating version by hand.", ["Updating version by hand"]],
    ["Bump version in package.jsonx, or bump the versions in package.json.", []],
    ["Bump\n\nversion in package.json.", []],
    ["Commit new `.changes/` files and adding a\nchange file.", ["Commit new `.changes/` files", "adding a change file"]],
    ["Don't forget to bump the version by hand; do not bump version by hand.", ["bump the version by hand"]],
    ["Do not forget to bump the version by hand.", ["bump the version by hand"]],
    ["Do not forget: never bump the version by hand.", []],
  ]) {
    assert.deepEqual(found(text), want, text);
  }
});

test("this repo's READMEs pass, and the CLI lints the repo by default", () => {
  const files = readmeFiles(repoRoot);
  assert.ok(files.some((f) => f.endsWith("/README.md") && !f.includes("/packages/")));
  assert.ok(files.some((f) => f.endsWith("/packages/brand/README.md")));
  assert.ok(files.some((f) => f.endsWith("/packages/ui/README.md")));
  assert.deepEqual(lintReadmes(files), []);
  assert.deepEqual(cli(), [0, "lint-readmes: ok\n"]);
});

test("the CLI lints another repo's READMEs or explicit files, and exits 1 on findings", () => {
  withTmp((dir) => {
    mkdirSync(join(dir, "packages/brand"), { recursive: true });
    writeFileSync(join(dir, "README.md"), "# Repo\n\n## Release\n\nOpens `chore(master): release`.\n");
    writeFileSync(
      join(dir, "packages/brand/README.md"),
      "# Brand\n\n## Client brands\n\nA.\n\n## Client brands: Angle Games\n\nB.\n",
    );
    const [code, out] = cli(dir);
    assert.equal(code, 1);
    assert.match(out, /README\.md:5: superseded release PR title `chore\(master\): release`/);
    assert.match(out, /packages\/brand\/README\.md:7: near-duplicate `##` heading `Client brands: Angle Games`/);

    const file = join(dir, "packages/brand/README.md");
    const [code2, out2] = cli(file);
    assert.equal(code2, 1);
    assert.ok(out2.includes(`${file}:7:`));
  });
  assert.deepEqual(readmeFiles(join(repoRoot, "no-such-repo")), []);
});
