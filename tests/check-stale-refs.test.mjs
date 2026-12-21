// Tests for scripts/check-stale-refs.mjs (AngleOS/projects#2090):
// Real git fixture diffs covering removed/replaced versioned names, repo-relative paths, and workflow job names;
// negative tests for tokens that legitimately remain (moved in diff, still used in code, kb/memory, non-comment
// script code); `Stale-ref ok:` exemptions (inline, bullet list, fenced-block immunity, live PR API fetch); and
// fail-fast CLI validation including prototype keys. Runs offline with Node built-ins only.
import assert from "node:assert/strict";
import { execFile as execFileCb, execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);
import {
  checkStaleRefs,
  extractScriptCommentLines,
  originGitHubRepo,
  parseArgs,
  parseStaleRefExemptions,
} from "../scripts/check-stale-refs.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SCRIPT = join(REPO_ROOT, "scripts/check-stale-refs.mjs");

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  }).trim();
}

function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

/** Create a real git repository on `master` with `baseFiles`, branch `feature`, apply `mutate(dir)`, and commit. */
function makeGitFixture(t, baseFiles, mutate, { commitMessage = "feature" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "check-stale-refs-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFiles(dir, baseFiles);
  git(dir, ["init", "-q", "-b", "master"]);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-qm", "base"]);
  git(dir, ["checkout", "-qb", "feature"]);
  mutate(dir);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-qm", commitMessage]);
  return dir;
}

function runCli(args, env = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PR_NUMBER: "",
      PR_BODY: "",
      GITHUB_REPOSITORY: "",
      GITHUB_TOKEN: "",
      GITHUB_HEAD_REF: "",
      GITHUB_BASE_REF: "",
      ...env,
    },
  });
}

test("versioned name: fails when a bumped version survives in unchanged README, workflow, script comment, or kb page", (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": [
        "# Design",
        "",
        "Uses Lighthouse 13.8 for web audits and vite 8.4.2 for builds.",
        "Hat cost is $13.89.",
      ].join("\n") + "\n",
      "packages/lighthouse-config/README.md": "# @angleos/lighthouse-config\n\nShared Lighthouse 13.8 budgets.\n",
      "packages/lighthouse-config/package.json": JSON.stringify(
        { name: "@angleos/lighthouse-config", version: "1.0.0", dependencies: { lighthouse: "^13.8.0" } },
        null,
        2,
      ) + "\n",
      "packages/ui/README.md": "# @angleos/ui\n\nBundled with vite 8.4.2.\n",
      ".github/workflows/lighthouse.yml": "# Runs desktop Lighthouse 13.8 audits.\nname: lighthouse\njobs:\n  lh:\n    timeout-minutes: 5\n    runs-on: ubuntu-latest\n    steps: []\n",
      "scripts/helper.mjs": "// Built for vite 8.4.2 bundling.\nconst codeOnly = 'Lighthouse 13.8';\nexport { codeOnly };\n",
      "kb/Architecture.md": "# Architecture\n\nAudits run on Lighthouse 13.8.\n",
      "kb/memory/review_stale_docs_and_comments.md": "Evidence: #404 still said Lighthouse 13.8.\n",
    },
    (root) => {
      writeFiles(root, {
        "packages/lighthouse-config/README.md": "# @angleos/lighthouse-config\n\nShared Lighthouse 13.9 budgets.\n",
        "packages/lighthouse-config/package.json": JSON.stringify(
          { name: "@angleos/lighthouse-config", version: "1.0.0", dependencies: { lighthouse: "^13.9.0" } },
          null,
          2,
        ) + "\n",
        "packages/ui/README.md": "# @angleos/ui\n\nBundled with vite 8.5.0.\n",
      });
    },
  );

  const res = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(res.status, 1, res.stderr);
  assert.match(res.stdout, /^README\.md:3: stale version reference `Lighthouse 13\.8`/m);
  assert.match(res.stdout, /^README\.md:3: stale version reference `vite 8\.4\.2`/m);
  assert.match(res.stdout, /^\.github\/workflows\/lighthouse\.yml:1: stale version reference `Lighthouse 13\.8`/m);
  assert.match(res.stdout, /^scripts\/helper\.mjs:1: stale version reference `vite 8\.4\.2`/m);
  assert.match(res.stdout, /^kb\/Architecture\.md:3: stale version reference `Lighthouse 13\.8`/m);
  // Currency ($13.89), kb/memory/, and non-comment script code must not be reported.
  assert.doesNotMatch(res.stdout, /README\.md:4:/);
  assert.doesNotMatch(res.stdout, /kb\/memory\//);
  assert.doesNotMatch(res.stdout, /scripts\/helper\.mjs:2:/);
  assert.match(res.stderr, /Stale-ref ok:/);
});

test("repo-relative path: fails on deleted path and on orphaned workflow reference (design#399 shape) without self-flagging", (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nRun `node scripts/old-check.mjs` locally.\n",
      ".github/workflows/lighthouse-storybook.yml": [
        "name: lighthouse-storybook",
        "on:",
        "  push:",
        "    paths:",
        "      - '.github/workflows/lighthouse-storybook.yml'",
      ].join("\n") + "\n",
      "scripts/old-check.mjs": "// Legacy check\nconsole.log('ok');\n",
      "scripts/ci-changes.mjs": [
        "// packages/ui/tests/storybook-chrome.test.mjs reads lighthouse-storybook.yml; story-copy runs slop-lint.py.",
        'export const RULES = [/\\.github\\/workflows\\/lighthouse-storybook\\.yml/];',
      ].join("\n") + "\n",
      "packages/ui/tests/storybook-chrome.test.mjs": [
        'import { readFileSync } from "node:fs";',
        'const wf = readFileSync(new URL("../../../.github/workflows/lighthouse-storybook.yml", import.meta.url), "utf8");',
        "console.log(wf.length);",
      ].join("\n") + "\n",
    },
    (root) => {
      rmSync(join(root, "scripts/old-check.mjs"));
      writeFiles(root, {
        "packages/ui/tests/storybook-chrome.test.mjs": 'console.log("kept test");\n',
      });
    },
  );

  const res = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(res.status, 1, res.stderr);
  assert.match(res.stdout, /^README\.md:3: stale path reference `scripts\/old-check\.mjs`/m);
  assert.match(
    res.stdout,
    /^scripts\/ci-changes\.mjs:1: stale path reference `\.github\/workflows\/lighthouse-storybook\.yml`/m,
  );
  // Self-reference inside `.github/workflows/lighthouse-storybook.yml` and code line 2 of `scripts/ci-changes.mjs` stay quiet.
  assert.doesNotMatch(res.stdout, /^\.github\/workflows\/lighthouse-storybook\.yml:/m);
  assert.doesNotMatch(res.stdout, /^scripts\/ci-changes\.mjs:2:/m);
});

test("workflow job name: fails when a removed/renamed job survives in unchanged README, workflow, or script comment", (t) => {
  const dir = makeGitFixture(
    t,
    {
      ".github/workflows/ci.yml": [
        "name: ci",
        "jobs:",
        "  ui-themes:",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 10",
        "    steps: []",
        "  email:",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 10",
        "    steps: []",
      ].join("\n") + "\n",
      ".github/workflows/summary.yml": [
        "name: summary",
        "jobs:",
        "  report:",
        "    needs: [ui-themes, email]",
        "    runs-on: ubuntu-latest",
        "    timeout-minutes: 5",
        "    steps: []",
      ].join("\n") + "\n",
      "packages/email/README.md": [
        "# @angleos/email",
        "",
        "Transactional email templates for Angle apps.",
        "The `email` job in ci.yml runs tests on every PR.",
      ].join("\n") + "\n",
      "scripts/ci-changes.mjs": "// ui-themes checks every story under every theme.\nexport const JOBS = ['email', 'ui-themes'];\n",
    },
    (root) => {
      writeFiles(root, {
        ".github/workflows/ci.yml": [
          "name: ci",
          "jobs:",
          "  ui-contrast:",
          "    runs-on: ubuntu-latest",
          "    timeout-minutes: 10",
          "    steps: []",
          "  mail:",
          "    runs-on: ubuntu-latest",
          "    timeout-minutes: 10",
          "    steps: []",
        ].join("\n") + "\n",
      });
    },
  );

  const res = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(res.status, 1, res.stderr);
  assert.match(res.stdout, /^packages\/email\/README\.md:4: stale job reference `email`/m);
  // Plain English "Transactional email templates" on line 3 must NOT false-match single-word job `email`.
  assert.doesNotMatch(res.stdout, /^packages\/email\/README\.md:3:/m);
  assert.match(res.stdout, /^\.github\/workflows\/summary\.yml:4: stale job reference `email`/m);
  assert.match(res.stdout, /^\.github\/workflows\/summary\.yml:4: stale job reference `ui-themes`/m);
  assert.match(res.stdout, /^scripts\/ci-changes\.mjs:1: stale job reference `ui-themes`/m);
  assert.doesNotMatch(res.stdout, /^scripts\/ci-changes\.mjs:2:/m);
});

test("negative: passes when tokens legitimately remain (moved across diff, still used in code, kb/memory, or shared job)", (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses `scripts/shared-lint.mjs` and Lighthouse 13.8.\nThe `publish` job deploys assets.\n",
      "packages/a/README.md": "Runs Lighthouse 13.8.\n",
      "packages/b/README.md": "Notes.\n",
      "scripts/shared-lint.mjs": "// Shared lint\nexport function lint() {}\n",
      "tests/one.test.mjs": 'import { lint } from "../scripts/shared-lint.mjs";\nlint();\n',
      "tests/two.test.mjs": 'import { lint } from "../scripts/shared-lint.mjs";\nlint();\n',
      ".github/workflows/a.yml": "name: a\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps: []\n",
      ".github/workflows/b.yml": "name: b\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps: []\n",
      "kb/memory/history.md": "Historically ran vite 8.4.2.\n",
      "packages/c/README.md": "Uses vite 8.4.2.\n",
    },
    (root) => {
      writeFiles(root, {
        // 1. Lighthouse 13.8 moved from packages/a/README.md to packages/b/README.md (present on `+` line).
        "packages/a/README.md": "Moved to package b.\n",
        "packages/b/README.md": "Notes: Lighthouse 13.8.\n",
        // 2. tests/one.test.mjs drops scripts/shared-lint.mjs, but tests/two.test.mjs still imports it.
        "tests/one.test.mjs": "console.log('no longer needs lint');\n",
        // 3. a.yml drops `publish`, but b.yml still defines a `publish` job.
        ".github/workflows/a.yml": "name: a\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps: []\n",
        // 4. vite 8.4.2 removed from packages/c/README.md; only survives inside kb/memory/.
        "packages/c/README.md": "Uses vite 8.5.0.\n",
      });
    },
  );

  const res = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  assert.equal(res.stdout.trim(), "check-stale-refs: ok");
});

test("Stale-ref ok: exempts listed tokens (inline, bullet list, unique path basename) while rejecting unexempted or fenced ones", (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8 and `.github/workflows/old-gate.yml` (`old-gate` job).\n",
      "packages/a/README.md": "# A\n\nUses Lighthouse 13.8.\n",
      ".github/workflows/old-gate.yml": "name: old-gate\njobs:\n  old-gate:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps: []\n",
    },
    (root) => {
      rmSync(join(root, ".github/workflows/old-gate.yml"));
      writeFiles(root, {
        "packages/a/README.md": "# A\n\nUses Lighthouse 13.9.\n",
      });
    },
  );

  // Without exemption: fails on all three (version, path, job).
  const unexempt = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(unexempt.status, 1);
  assert.match(unexempt.stdout, /Lighthouse 13\.8/);
  assert.match(unexempt.stdout, /\.github\/workflows\/old-gate\.yml/);
  assert.match(unexempt.stdout, /old-gate/);

  // Fenced code block `Stale-ref ok:` does NOT exempt anything.
  const fenced = runCli(["--repo", dir, "--base", "master", "--pr-body", "```md\nStale-ref ok: Lighthouse 13.8, old-gate.yml, old-gate\n```"]);
  assert.equal(fenced.status, 1);

  // Partial exemption: exempts version only, still fails on path & job.
  const partial = runCli(["--repo", dir, "--base", "master", "--pr-body", "Stale-ref ok: `Lighthouse 13.8` — intentional comparison"]);
  assert.equal(partial.status, 1);
  assert.doesNotMatch(partial.stdout, /Lighthouse 13\.8/);
  assert.match(partial.stdout, /\.github\/workflows\/old-gate\.yml/);

  // Full multi-line exemption (matching path by unique basename too): passes.
  const fullBody = [
    "Fixes #2090",
    "",
    "Stale-ref ok:",
    "- `Lighthouse 13.8` — historical baseline table",
    "- old-gate.yml (migration note)",
    "- old-gate",
  ].join("\n");
  const full = runCli(["--repo", dir, "--base", "master"], { PR_BODY: fullBody });
  assert.equal(full.status, 0, `${full.stdout}\n${full.stderr}`);
  assert.equal(full.stdout.trim(), "check-stale-refs: ok");
});

test("fetches live PR body from GITHUB_API_URL so re-running CI after editing Stale-ref ok: sees updated metadata", async (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8.\n",
      "packages/a/README.md": "# A\n\nUses Lighthouse 13.8.\n",
    },
    (root) => {
      writeFiles(root, { "packages/a/README.md": "# A\n\nUses Lighthouse 13.9.\n" });
    },
  );

  const server = createServer((req, res) => {
    if (req.url === "/repos/AngleOS/design/pulls/42") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ body: "Stale-ref ok: Lighthouse 13.8 — kept in archive note" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const { port } = server.address();

  const { stdout, stderr } = await execFile(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], {
    encoding: "utf8",
    env: {
      ...process.env,
      PR_NUMBER: "42",
      PR_BODY: "stale frozen webhook body with no exemption",
      GITHUB_REPOSITORY: "AngleOS/design",
      GITHUB_TOKEN: "",
      GITHUB_HEAD_REF: "",
      GITHUB_BASE_REF: "",
      GITHUB_API_URL: `http://127.0.0.1:${port}`,
    },
  });
  assert.equal(stderr, "");
  assert.equal(stdout.trim(), "check-stale-refs: ok");
});

test("parseArgs and CLI fail loudly on unknown flags, missing values, invalid refs, and prototype keys", () => {
  for (const bad of ["--unknown", "--toString", "--constructor", "--__proto__", "toString", "positional"]) {
    assert.throws(() => parseArgs([bad]), /unknown argument/);
  }
  for (const flag of ["--repo", "--base", "--head", "--pr-body", "--pr-body-file"]) {
    assert.throws(() => parseArgs([flag]), new RegExp(`missing value for ${flag}`));
  }
  assert.throws(() => parseArgs(["--pr-body", "a", "--pr-body-file", "b"]), /cannot pass both/);

  const badFlag = runCli(["--toString"]);
  assert.equal(badFlag.status, 2);
  assert.match(badFlag.stderr, /unknown argument: --toString/);

  const badRef = runCli(["--repo", REPO_ROOT, "--base", "refs/heads/does-not-exist-999999"]);
  assert.equal(badRef.status, 2);
  assert.match(badRef.stderr, /invalid base ref/);

  // Prototype keys in Stale-ref ok: never collide or throw.
  const exempt = parseStaleRefExemptions("Stale-ref ok: toString, constructor, __proto__");
  assert.equal(exempt.has("tostring"), true);
  assert.equal(exempt.has("valueof"), false);
});

test("extractScriptCommentLines extracts JS/TS comments without confusing URLs or regex literals", () => {
  const src = [
    "// Line 1 comment with Lighthouse 13.8",
    'const url = "https://example.com//not-a-comment";',
    "const re = /\\.github\\/workflows\\/lighthouse-storybook\\.yml/;",
    "const tickInRegex = /`/;",
    "/* Block comment",
    " * mentioning vite 8.4.2 */ const after = 1; // trailing note",
  ].join("\n");
  const lines = extractScriptCommentLines("scripts/sample.mjs", src);
  assert.deepEqual(lines, [
    [1, "// Line 1 comment with Lighthouse 13.8"],
    [5, "/* Block comment"],
    [6, " * mentioning vite 8.4.2 */ // trailing note"],
  ]);
  assert.deepEqual(extractScriptCommentLines("scripts/data.json", '{"a": "// not comment"}'), []);
});

test("automated branches (agentd/train/* and release-please--*) skip cleanly unless --force is passed", (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8.\n",
      "packages/a/README.md": "# A\n\nUses Lighthouse 13.8.\n",
    },
    (root) => {
      writeFiles(root, { "packages/a/README.md": "# A\n\nUses Lighthouse 13.9.\n" });
    },
  );
  const skipped = runCli(["--repo", dir, "--base", "master"], { GITHUB_HEAD_REF: "agentd/train/123" });
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /skipped/);

  const forced = runCli(["--repo", dir, "--base", "master", "--force"], { GITHUB_HEAD_REF: "agentd/train/123" });
  assert.equal(forced.status, 1);
  assert.match(forced.stdout, /README\.md:3: stale version reference `Lighthouse 13\.8`/);
});

test("non-target blobs larger than MAX_BUFFER (binary extension and unknown extension) do not fail git cat-file --batch", (t) => {
  const big = Buffer.alloc(34 * 1024 * 1024);
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8 for web audits.\n",
      "packages/a/README.md": "# A\n\nRuns Lighthouse 13.8.\n",
      "packages/brand/photography/big.png": big,
      "packages/brand/photography/big.dat": big,
    },
    (root) => {
      // Remove Lighthouse 13.8 without replacing it so collectRemovedTokens runs the non-target code scan.
      writeFiles(root, { "packages/a/README.md": "# A\n\nWeb audits.\n" });
    },
  );

  const res = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(res.status, 1, `expected stale-ref exit 1 (not ENOBUFS exit 2), stderr: ${res.stderr}`);
  assert.match(res.stdout, /^README\.md:3: stale version reference `Lighthouse 13\.8`/m);
});

test("readTreeFiles chunks non-target text blobs under tight maxBatchBytes/maxBuffer and reads later chunks", async (t) => {
  const pad = "a".repeat(12 * 1024) + "\n";
  const oversized = "b".repeat(40 * 1024) + "\n";
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses `scripts/shared-helper.mjs`.\n",
      "scripts/shared-helper.mjs": "// Helper\nexport const x = 1;\n",
      "tests/drop.test.mjs": 'import { x } from "../scripts/shared-helper.mjs";\nconsole.log(x);\n',
      "packages/p/src/pad-0.txt": pad,
      "packages/p/src/pad-1.txt": pad,
      "packages/p/src/pad-2.txt": pad,
      "packages/p/src/pad-3.txt": pad,
      "packages/p/src/pad-4.txt": pad,
      "packages/p/src/pad-5.txt": pad,
      "packages/p/src/oversized.txt": oversized,
      "packages/p/src/zz-keeper.mjs": 'import { x } from "../../../scripts/shared-helper.mjs";\nconsole.log(x);\n',
    },
    (root) => {
      writeFiles(root, { "tests/drop.test.mjs": 'console.log("dropped");\n' });
    },
  );

  // Total non-target text blobs (~72 KiB) and oversized.txt (40 KiB) both exceed the 32 KiB buffer cap;
  // zz-keeper.mjs lands in a later chunk and still suppresses the stale-path finding.
  const res = await checkStaleRefs({
    repoRoot: dir,
    base: "master",
    readOptions: { maxBlobBytes: 16 * 1024, maxBatchBytes: 32 * 1024, maxBuffer: 32 * 1024 },
  });
  assert.deepEqual(res.findings, []);
});

test("local pre-push honors Stale-ref ok: from branch commit messages and open PR fallback, while explicit PR metadata stays authoritative", async (t) => {
  const dir = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8.\n",
      "packages/a/README.md": "# A\n\nUses Lighthouse 13.8.\n",
    },
    (root) => {
      writeFiles(root, { "packages/a/README.md": "# A\n\nUses Lighthouse 13.9.\n" });
    },
    { commitMessage: "chore: bump lighthouse\n\nStale-ref ok: Lighthouse 13.8 — historical baseline note" },
  );

  // Local pre-push (no PR_NUMBER, no PR_BODY, no --pr-body): commit message exemption applies.
  const local = runCli(["--repo", dir, "--base", "master"]);
  assert.equal(local.status, 0, `${local.stdout}\n${local.stderr}`);
  assert.equal(local.stdout.trim(), "check-stale-refs: ok");

  // When PR body metadata is provided without the exemption (as in CI), commit message does not bypass it.
  const withPrBody = runCli(["--repo", dir, "--base", "master"], { PR_BODY: "Fixes #2090" });
  assert.equal(withPrBody.status, 1);
  assert.match(withPrBody.stdout, /Lighthouse 13\.8/);

  // Without a commit-message exemption, local pre-push falls back to the open PR body lookup.
  const dir2 = makeGitFixture(
    t,
    {
      "README.md": "# Design\n\nUses Lighthouse 13.8.\n",
      "packages/a/README.md": "# A\n\nUses Lighthouse 13.8.\n",
    },
    (root) => {
      writeFiles(root, { "packages/a/README.md": "# A\n\nUses Lighthouse 13.9.\n" });
    },
  );
  const fromOpenPr = await checkStaleRefs({
    repoRoot: dir2,
    base: "master",
    prBodyEnv: "",
    fetchLocalPrBody: () => "Stale-ref ok: Lighthouse 13.8 — kept in archive table",
  });
  assert.deepEqual(fromOpenPr.findings, []);

  // originGitHubRepo parses HTTPS/SSH GitHub remotes and rejects lookalike hosts.
  git(dir2, ["remote", "add", "origin", "https://github.com/AngleOS/design.git"]);
  assert.equal(originGitHubRepo(dir2), "AngleOS/design");
  git(dir2, ["remote", "set-url", "origin", "git@github.com:AngleOS/design.git"]);
  assert.equal(originGitHubRepo(dir2), "AngleOS/design");
  git(dir2, ["remote", "set-url", "origin", "https://evilgithub.com/AngleOS/design.git"]);
  assert.equal(originGitHubRepo(dir2), "");
});
