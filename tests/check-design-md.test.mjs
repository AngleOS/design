// Tests for scripts/check-design-md.mjs and .preflight.toml (AngleOS/projects#1482): verifies the preflight
// DESIGN.md freshness check triggers on packages/ui/src/design-md/, packages/ui/src/theme.ts,
// packages/ui/src/checks/{theme,types}.ts, and packages/brand/src/ changes, skips unrelated changes cleanly,
// always rebuilds @angleos/ui (including after merging master with a stale gitignored dist/), and fails when
// packages/brand/dist/DESIGN.md is stale. Runs with Node builtins only so CI's `repo` job needs no `npm ci`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { needsDesignMdCheck, parseArgs } from "../scripts/check-design-md.mjs";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SCRIPT = join(REPO_ROOT, "scripts/check-design-md.mjs");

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

function makeTempWorkspace(t) {
  const dir = mkdtempSync(join(tmpdir(), "design-md-preflight-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  mkdirSync(join(dir, "packages/ui/src/design-md"), { recursive: true });
  mkdirSync(join(dir, "packages/ui/dist/design-md"), { recursive: true });
  mkdirSync(join(dir, "packages/brand/src/angle-games"), { recursive: true });
  mkdirSync(join(dir, "packages/brand/dist/angle-games"), { recursive: true });
  mkdirSync(join(dir, "node_modules/@angleos"), { recursive: true });

  // packages/ui/dist/ is gitignored, matching the real repo.
  writeFileSync(join(dir, ".gitignore"), "node_modules/\npackages/ui/dist/\n");
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "fixture", private: true, type: "module", workspaces: ["packages/ui", "packages/brand"] }),
  );
  writeFileSync(
    join(dir, "packages/ui/package.json"),
    JSON.stringify({
      name: "@angleos/ui",
      type: "module",
      exports: { "./design-md": "./dist/design-md/index.js" },
      scripts: {
        build:
          'node -e "import(\'node:fs\').then(fs => fs.copyFileSync(\'src/design-md/index.ts\', \'dist/design-md/index.js\'))"',
      },
    }),
  );
  writeFileSync(
    join(dir, "packages/brand/package.json"),
    JSON.stringify({ name: "@angleos/brand", type: "module" }),
  );

  const generator = 'export function designMd({ brand }) { return `# DESIGN.md: ${brand}\\n`; }\n';
  writeFileSync(join(dir, "packages/ui/src/design-md/index.ts"), generator);
  writeFileSync(join(dir, "packages/ui/dist/design-md/index.js"), generator);
  writeFileSync(
    join(dir, "packages/brand/src/design.mjs"),
    'import { designMd as generate } from "@angleos/ui/design-md";\nexport function designMd() { return generate({ brand: "Angle" }); }\n',
  );
  writeFileSync(
    join(dir, "packages/brand/src/angle-games/design.mjs"),
    'import { designMd as generate } from "@angleos/ui/design-md";\nexport function angleGamesDesignMd() { return generate({ brand: "Angle Games" }); }\n',
  );
  writeFileSync(join(dir, "packages/brand/dist/DESIGN.md"), "# DESIGN.md: Angle\n");
  writeFileSync(join(dir, "packages/brand/dist/angle-games/DESIGN.md"), "# DESIGN.md: Angle Games\n");
  writeFileSync(join(dir, "README.md"), "# fixture\n");
  symlinkSync(join(dir, "packages/ui"), join(dir, "node_modules/@angleos/ui"));

  git(dir, ["init", "-b", "master"]);
  git(dir, ["add", ".gitignore", "package.json", "packages", "README.md"]);
  git(dir, ["commit", "-m", "init"]);
  git(dir, ["checkout", "-b", "feature"]);
  return dir;
}

test("needsDesignMdCheck matches design-md, its theme/checks imports, brand sources, brand lib, and generated DESIGN.md only", () => {
  assert.equal(needsDesignMdCheck(["packages/ui/src/design-md/index.ts"]), true);
  assert.equal(needsDesignMdCheck(["packages/ui/src/theme.ts"]), true);
  assert.equal(needsDesignMdCheck(["packages/ui/src/checks/theme.ts"]), true);
  assert.equal(needsDesignMdCheck(["packages/ui/src/checks/types.ts"]), true);
  assert.equal(needsDesignMdCheck(["packages/brand/src/design.mjs"]), true);
  assert.equal(needsDesignMdCheck(["packages/brand/src/angle-games/design.mjs"]), true);
  assert.equal(needsDesignMdCheck(["packages/brand/lib/brand.js"]), true);
  assert.equal(needsDesignMdCheck(["packages/brand/dist/DESIGN.md"]), true);
  assert.equal(needsDesignMdCheck(["packages/brand/dist/angle-games/DESIGN.md"]), true);

  assert.equal(needsDesignMdCheck(["packages/ui/src/components/button.tsx"]), false);
  assert.equal(needsDesignMdCheck(["packages/email/src/welcome.tsx"]), false);
  assert.equal(needsDesignMdCheck(["README.md", "kb/memory/review_master_merge_semantics.md"]), false);
  assert.equal(needsDesignMdCheck([]), false);
});

test("parseArgs rejects missing values for --repo and --base", () => {
  assert.throws(() => parseArgs(["--repo"]), /missing value for --repo/);
  assert.throws(() => parseArgs(["--base"]), /missing value for --base/);
  assert.throws(() => parseArgs(["--unknown"]), /unknown argument: --unknown/);
});

test(".preflight.toml wires check-design-md.mjs into lint alongside workflow and README lints", () => {
  const toml = readFileSync(join(REPO_ROOT, ".preflight.toml"), "utf8");
  assert.match(toml, /node scripts\/check-design-md\.mjs/);
  assert.match(toml, /node scripts\/lint-workflows\.mjs/);
  assert.match(toml, /node scripts\/lint-readmes\.mjs/);
});

test("CLI skips unrelated changes without needing @angleos/ui build or node_modules", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "design-md-skip-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "README.md"), "# initial\n");
  git(dir, ["init", "-b", "master"]);
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "init"]);
  git(dir, ["checkout", "-b", "feature"]);
  writeFileSync(join(dir, "README.md"), "# updated\n");
  git(dir, ["commit", "-am", "docs"]);

  const res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
});

test("CLI catches stale packages/brand/dist/DESIGN.md when brand/src or design-md changes and passes once updated", (t) => {
  const dir = makeTempWorkspace(t);

  // 1. Touch packages/brand/src/ with matching output → passes.
  writeFileSync(
    join(dir, "packages/brand/src/design.mjs"),
    `${readFileSync(join(dir, "packages/brand/src/design.mjs"), "utf8")}// comment\n`,
  );
  let res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);

  // 2. Introduce a stale fragment in packages/brand/dist/DESIGN.md (like design#154) → fails with actionable message.
  writeFileSync(join(dir, "packages/brand/dist/DESIGN.md"), "# DESIGN.md: Angle\nleftover merged fragment\n");
  res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /stale DESIGN\.md: packages\/brand\/dist\/DESIGN\.md/);
  assert.match(res.stderr, /npm run build -w @angleos\/brand/);

  // 3. Edit packages/ui/src/design-md/index.ts without regenerating dist/DESIGN.md → rebuilds @angleos/ui and fails.
  git(dir, ["checkout", "--", "packages/brand/src/design.mjs", "packages/brand/dist/DESIGN.md"]);
  writeFileSync(
    join(dir, "packages/ui/src/design-md/index.ts"),
    'export function designMd({ brand }) { return `# DESIGN.md: ${brand} v2\\n`; }\n',
  );
  res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /packages\/brand\/dist\/DESIGN\.md/);
  assert.match(res.stderr, /packages\/brand\/dist\/angle-games\/DESIGN\.md/);

  // 4. Regenerate both dist/DESIGN.md files → passes.
  writeFileSync(join(dir, "packages/brand/dist/DESIGN.md"), "# DESIGN.md: Angle v2\n");
  writeFileSync(join(dir, "packages/brand/dist/angle-games/DESIGN.md"), "# DESIGN.md: Angle Games v2\n");
  res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
});

test("CLI rebuilds @angleos/ui after merging master even when pre-merge gitignored dist/design-md exists on disk", (t) => {
  const dir = makeTempWorkspace(t);

  // Master updates packages/ui/src/design-md/index.ts and regenerates dist/DESIGN.md to v2.
  git(dir, ["checkout", "master"]);
  writeFileSync(
    join(dir, "packages/ui/src/design-md/index.ts"),
    'export function designMd({ brand }) { return `# DESIGN.md: ${brand} v2\\n`; }\n',
  );
  writeFileSync(join(dir, "packages/brand/dist/DESIGN.md"), "# DESIGN.md: Angle v2\n");
  writeFileSync(join(dir, "packages/brand/dist/angle-games/DESIGN.md"), "# DESIGN.md: Angle Games v2\n");
  git(dir, ["commit", "-am", "master updates design-md to v2"]);

  // Feature branch merges master while its gitignored packages/ui/dist/design-md/index.js is still at pre-merge v1,
  // and keeps the stale pre-merge v1 packages/brand/dist/DESIGN.md (so git diff merge-base..HEAD does NOT include
  // packages/ui/src/design-md/index.ts).
  git(dir, ["checkout", "feature"]);
  git(dir, ["merge", "--no-edit", "master"]);
  writeFileSync(join(dir, "packages/brand/dist/DESIGN.md"), "# DESIGN.md: Angle\n");
  git(dir, ["commit", "-am", "bad merge resolution kept v1 DESIGN.md"]);

  // Confirm the branch diff against master only lists DESIGN.md, not design-md/index.ts.
  const diff = git(dir, ["diff", "--name-only", "master...HEAD"]);
  assert.equal(diff, "packages/brand/dist/DESIGN.md");

  // Confirm gitignored dist/design-md/index.js is still at pre-merge v1 before running the check.
  assert.doesNotMatch(readFileSync(join(dir, "packages/ui/dist/design-md/index.js"), "utf8"), /v2/);

  // The check must rebuild @angleos/ui from master's v2 source and catch the stale v1 DESIGN.md.
  const res = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "master"], { encoding: "utf8" });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /stale DESIGN\.md: packages\/brand\/dist\/DESIGN\.md/);
});
