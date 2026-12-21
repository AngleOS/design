// Tests for scripts/ci-changes.mjs: which ci.yml jobs a PR, a master push and the daily run get (AngleOS/projects#1689),
// and the contract its maps keep with the packages: every file a package's tests read outside the package runs that
// package's jobs when it changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { JOBS, PACKAGE_JOBS, READS, jobsFor, jobsForEvent } from "../scripts/ci-changes.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, "scripts/ci-changes.mjs");
const sorted = (set) => [...set].sort();
const jobs = (...names) => [...names].sort();

test("a kb/-only PR runs the release guard alone", () => {
  assert.deepEqual(sorted(jobsFor(["kb/memory/note.md", "kb/decisions/D-20261219-x.md"])), ["repo"]);
});

test("a package's change runs its jobs, no-bloat, and the jobs of every package that reads it", () => {
  assert.deepEqual(sorted(jobsFor(["packages/seo/src/jsonld.ts"])), jobs("seo", "no-bloat", "repo"));
  assert.deepEqual(sorted(jobsFor(["packages/lighthouse-config/README.md"])), jobs("lighthouse-config", "no-bloat", "repo"));
  assert.deepEqual(sorted(jobsFor(["packages/print/src/cli.ts"])), jobs("print", "brand", "ui", "ui-themes", "no-bloat", "repo"));
  assert.deepEqual(sorted(jobsFor(["packages/email/src/index.ts"])), jobs("email", "ui", "ui-themes", "no-bloat", "repo"));
  assert.deepEqual(sorted(jobsFor(["packages/ui/src/button.tsx"])), jobs("ui", "ui-themes", "brand", "email", "no-bloat", "repo"));
  assert.deepEqual(
    sorted(jobsFor(["packages/brand/lib/brand.js"])),
    jobs("brand", "ui", "ui-themes", "email", "print", "no-bloat", "repo"),
  );
  assert.deepEqual(
    sorted(jobsFor(["packages/seo/src/a.ts", "packages/lighthouse-config/src/b.ts", "kb/c.md"])),
    jobs("seo", "lighthouse-config", "no-bloat", "repo"),
  );
});

test("root files run the jobs that read them; workspace config, ci.yml and unplaced paths run all", () => {
  for (const f of ["package.json", "package-lock.json", ".github/workflows/ci.yml", "scripts/ci-changes.mjs", "scripts/is-entry.mjs"]) {
    assert.deepEqual(sorted(jobsFor([f])), sorted(JOBS), f);
  }
  // Not placed by any rule: a new root file, a new package, a file directly under packages/.
  for (const f of [".npmrc", "tsconfig.json", "packages/tokens/src/index.ts", "packages/README.md"]) {
    assert.deepEqual(sorted(jobsFor([f])), sorted(JOBS), f);
  }
  for (const f of ["tests/release.test.mjs", "scripts/release.mjs", "README.md", "AGENTS.md", ".github/workflows/deploy.yml",
    ".github/actions/warm-install/action.yml", ".angle/generators.toml", "release-please-config.json"]) {
    assert.deepEqual(sorted(jobsFor([f])), ["repo"], f);
  }
  assert.deepEqual(sorted(jobsFor([".github/scripts/playwright-install.sh"])), jobs("ui", "ui-themes", "repo"));
  assert.deepEqual(sorted(jobsFor([".github/scripts/slop-lint.py"])), jobs("ui", "repo"));
  assert.deepEqual(sorted(jobsFor(["scripts/lint-workflows.mjs"])), jobs("brand", "repo"));
  assert.deepEqual(sorted(jobsFor(["scripts/no-bloat-baseline.json"])), jobs("no-bloat", "repo"));
});

test("a master push runs no check job, the daily and manual runs all, and an unknown event fails", () => {
  const noDiff = () => assert.fail("only a pull_request reads the diff");
  assert.deepEqual(sorted(jobsForEvent("push", noDiff)), []);
  assert.deepEqual(sorted(jobsForEvent("schedule", noDiff)), sorted(JOBS));
  assert.deepEqual(sorted(jobsForEvent("workflow_dispatch", noDiff)), sorted(JOBS));
  assert.deepEqual(sorted(jobsForEvent("pull_request", () => ["packages/seo/x.ts"])), jobs("seo", "no-bloat", "repo"));
  for (const bad of ["merge_group", "", undefined, "toString"]) assert.throws(() => jobsForEvent(bad, noDiff), /unknown event/);
});

/** A git repo whose HEAD is a PR's merge commit, as actions/checkout leaves a pull_request run: parent 1 is the base. */
function mergeCheckout(changed, mutatePr) {
  const dir = mkdtempSync(join(tmpdir(), "ci-changes-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  git("init", "-q", "-b", "master");
  git("config", "user.email", "ci@example.com");
  git("config", "user.name", "ci");
  const write = (f, s) => {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), s);
  };
  write("packages/seo/src/a.ts", "a\n");
  write("kb/Home.md", "home\n");
  git("add", "-A");
  git("commit", "-qm", "base");
  git("checkout", "-qb", "pr");
  for (const f of changed) write(f, "changed\n");
  if (mutatePr) mutatePr({ dir, git, write });
  git("add", "-A");
  git("commit", "-qm", "pr");
  git("checkout", "-q", "master");
  write("README.md", "a master commit the PR doesn't have\n");
  git("add", "-A");
  git("commit", "-qm", "master moves on");
  git("merge", "-q", "--no-ff", "-m", "merge", "pr");
  return dir;
}

function run(dir, event) {
  const out = join(dir, ".gh-output");
  const r = spawnSync(process.execPath, [script, event], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, GITHUB_OUTPUT: out },
  });
  let written = "";
  try {
    written = readFileSync(out, "utf8");
  } catch {}
  return { ...r, written };
}

test("the CLI writes every job's output from the PR's diff against its base, not master's newer commits", () => {
  const dir = mergeCheckout(["packages/seo/src/a.ts", "kb/Home.md"]);
  try {
    const r = run(dir, "pull_request");
    assert.equal(r.status, 0, r.stderr);
    const expected = JOBS.map((j) => `${j}=${["seo", "no-bloat", "repo"].includes(j)}`).join("\n") + "\n";
    assert.equal(r.written, expected);
    assert.equal(r.stdout, expected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the CLI emits both old and new paths on a cross-directory git mv so source package jobs still run", () => {
  const dir = mergeCheckout([], ({ git }) => {
    git("mv", "packages/seo/src/a.ts", "kb/moved.ts");
  });
  try {
    const r = run(dir, "pull_request");
    assert.equal(r.status, 0, r.stderr);
    const expected = JOBS.map((j) => `${j}=${["seo", "no-bloat", "repo"].includes(j)}`).join("\n") + "\n";
    assert.equal(r.written, expected);
    assert.equal(r.stdout, expected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the CLI fails closed on pull_request when HEAD is not a merge commit", () => {
  const dir = mergeCheckout(["packages/seo/src/a.ts"]);
  try {
    execFileSync("git", ["checkout", "-q", "pr"], { cwd: dir });
    const r = run(dir, "pull_request");
    assert.equal(r.status, 1);
    assert.equal(r.written, "");
    assert.match(r.stderr, /HEAD is not a pull_request merge commit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the CLI marks every check job off on a master push, and fails on an unknown event", () => {
  const dir = mergeCheckout(["packages/ui/src/b.ts"]);
  try {
    const push = run(dir, "push");
    assert.equal(push.status, 0, push.stderr);
    assert.equal(push.written, JOBS.map((j) => `${j}=false`).join("\n") + "\n");
    const bad = run(dir, "merge_group");
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown event "merge_group"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The contract: what a package's code and tests load from outside the package, the maps place.

const CODE = /\.(?:[cm]?js|tsx?|mts)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "storybook-static", ".turbo", "coverage"]);

function* codeFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) yield* codeFiles(join(dir, e.name));
    } else if (CODE.test(e.name)) yield join(dir, e.name);
  }
}

const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'](?:(@angleos\/[a-z0-9-]+)(?:\/[^"']*)?|(\.\.\/[^"']*))["']/g;
const RELATIVE = /(?:\bnew URL\(\s*|import\.meta\.dirname\s*,\s*)["'`](\.\.\/[^"'`$]*)["'`]/g;

/** The repo-root file a package file's tests read by a path that resolves to the root itself, named here by hand. */
const ROOT_READS = {
  "packages/brand/tests/publish.test.mjs": [".github/workflows/publish-client-brand.yml", "scripts/lint-workflows.mjs"],
};

const workspaces = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")).workspaces;
const dirOf = Object.fromEntries(
  workspaces.map((w) => [JSON.parse(readFileSync(join(repoRoot, w, "package.json"), "utf8")).name, w.slice("packages/".length)]),
);

test("every workspace package has jobs and a READS entry", () => {
  const dirs = workspaces.map((w) => w.slice("packages/".length)).sort();
  assert.deepEqual(Object.keys(PACKAGE_JOBS).sort(), dirs);
  assert.deepEqual(Object.keys(READS).sort(), dirs);
  for (const js of Object.values(PACKAGE_JOBS)) for (const j of js) assert.ok(JOBS.includes(j), j);
});

test("every @angleos/* dependency, import and ../ path out of a package runs that package's jobs when it changes", () => {
  const misses = [];
  for (const pkg of Object.keys(READS)) {
    const pkgDir = join(repoRoot, "packages", pkg);
    const needs = (target, from) => {
      const ran = jobsFor([target]);
      if (!PACKAGE_JOBS[pkg].some((j) => ran.has(j))) misses.push(`${from} reads ${target}, which doesn't run ${pkg}'s jobs`);
    };
    const manifest = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
    for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      for (const name of Object.keys(manifest[field] ?? {})) {
        if (name.startsWith("@angleos/")) needs(`packages/${dirOf[name] ?? name}/package.json`, `packages/${pkg}/package.json ${field}`);
      }
    }
    for (const file of codeFiles(pkgDir)) {
      const rel = relative(repoRoot, file).split(sep).join("/");
      const src = readFileSync(file, "utf8");
      for (const [, name, spec] of src.matchAll(IMPORT)) {
        if (name && dirOf[name] !== pkg) needs(`packages/${dirOf[name] ?? name}/package.json`, rel);
        if (spec) check(rel, file, spec);
      }
      for (const [, spec] of src.matchAll(RELATIVE)) check(rel, file, spec);
    }
    function check(rel, file, spec) {
      const target = relative(repoRoot, resolve(dirname(file), spec)).split(sep).join("/");
      if (target.startsWith(`packages/${pkg}/`) || target === `packages/${pkg}`) return;
      if (target === "" || target === "packages" || target.startsWith("..")) {
        if (!ROOT_READS[rel]) misses.push(`${rel} resolves ${spec} to ${target || "the repo root"}: name what it reads in ROOT_READS`);
        for (const f of ROOT_READS[rel] ?? []) needs(f, rel);
        return;
      }
      needs(target.startsWith("packages/") ? target.replace(/^(packages\/[^/]+).*/, "$1/package.json") : target, rel);
    }
  }
  assert.deepEqual(misses, []);
});

test("ci.yml gates each check job on its `changes` output, and ci-ok waits on all of them", () => {
  const ci = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
  const top = [...ci.slice(ci.search(/^jobs:$/m)).matchAll(/^  ([a-z0-9-]+):\n/gm)].map((m) => m[1]);
  assert.deepEqual(top.filter((j) => !["changes", "verdaccio", "ci-ok"].includes(j)).sort(), [...JOBS].sort());
  for (const job of JOBS) {
    assert.match(ci, new RegExp(`^  ${job}:\\n    needs: \\[changes\\]\\n    if: needs\\.changes\\.outputs\\.${job} == 'true'\\n`, "m"), job);
    assert.match(ci, new RegExp(`^      ${job}: \\$\\{\\{ steps\\.jobs\\.outputs\\.${job} \\}\\}$`, "m"), `changes outputs ${job}`);
  }
  assert.match(ci, /run: node scripts\/ci-changes\.mjs "\$EVENT"/);
  const ciOk = /^  ci-ok:\n((?:(?:    .*)?\n)+)/m.exec(ci)?.[1] ?? "";
  assert.match(ciOk, new RegExp(`needs: \\[changes, ${JOBS.join(", ")}\\]`));
  // A canary waits on no check job: a master push skips them all, and a job whose needs were skipped is skipped too.
  const verdaccio = /^  verdaccio:\n((?:(?:    .*)?\n)+)/m.exec(ci)?.[1] ?? "";
  assert.doesNotMatch(verdaccio, /^    needs:/m);
});
