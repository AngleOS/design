// Tests for scripts/is-entry.mjs and symlinked CLI invocation of scripts/*.mjs (design#422).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isEntry } from "../scripts/is-entry.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const scriptsDir = join(repoRoot, "scripts");

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "is-entry-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("isEntry matches real paths, file symlinks, directory symlinks, and relative paths, and rejects mismatches", () => {
  withTempDir((dir) => {
    const realDir = join(dir, "real");
    const binDir = join(dir, "bin");
    mkdirSync(realDir);
    mkdirSync(binDir);
    const target = join(realDir, "cli.mjs");
    const other = join(realDir, "other.mjs");
    writeFileSync(target, "export {};\n");
    writeFileSync(other, "export {};\n");

    const fileLink = join(binDir, "cli");
    const dirLink = join(dir, "linked-dir");
    symlinkSync(target, fileLink);
    symlinkSync(realDir, dirLink, "dir");

    const metaUrl = pathToFileURL(target).href;
    assert.equal(isEntry(metaUrl, target), true);
    assert.equal(isEntry(metaUrl, fileLink), true);
    assert.equal(isEntry(metaUrl, join(dirLink, "cli.mjs")), true);
    assert.equal(isEntry(metaUrl, relative(process.cwd(), fileLink)), true);

    assert.equal(isEntry(metaUrl, other), false);
    assert.equal(isEntry(metaUrl, join(dir, "missing.mjs")), false);
    assert.equal(isEntry(metaUrl, ""), false);
    assert.equal(isEntry(metaUrl, undefined), false);
    assert.equal(isEntry("not-a-file-url", target), false);
  });
});

test("every CLI script in scripts/ uses isEntry(import.meta.url) instead of comparing argv[1] directly", () => {
  const scripts = readdirSync(scriptsDir)
    .filter((f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs") && f !== "is-entry.mjs")
    .sort();
  assert.ok(scripts.length >= 8, `expected at least 8 CLI scripts in scripts/, found ${scripts.length}`);
  for (const name of scripts) {
    const src = readFileSync(join(scriptsDir, name), "utf8");
    assert.ok(src.includes("isEntry(import.meta.url)"), `${name} should guard its CLI with isEntry(import.meta.url)`);
    assert.doesNotMatch(src, /process\.argv\[1\]/, `${name} should not compare process.argv[1] directly`);
  }
});

test("each repo script runs its CLI when invoked through a file symlink or symlinked directory", () => {
  withTempDir((dir) => {
    const binDir = join(dir, "bin");
    mkdirSync(binDir);
    const linkedScripts = join(dir, "linked-scripts");
    symlinkSync(scriptsDir, linkedScripts, "dir");

    const badReadme = join(dir, "README.md");
    writeFileSync(badReadme, "# Demo\n\n## Install\n\nOne.\n\n## Install\n\nTwo.\n");
    const badWorkflow = join(dir, "ci.yml");
    writeFileSync(badWorkflow, "name: bad\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n");

    const cases = [
      { script: "check-design-md.mjs", args: ["--unknown-flag"], status: 1, stream: "stderr", pattern: /unknown argument: --unknown-flag/ },
      { script: "check-stale-refs.mjs", args: ["--unknown-flag"], status: 2, stream: "stderr", pattern: /unknown argument: --unknown-flag/ },
      { script: "lint-readmes.mjs", args: [badReadme], status: 1, stream: "stdout", pattern: /Install/ },
      { script: "lint-workflows.mjs", args: [badWorkflow], status: 1, stream: "stdout", pattern: /timeout-minutes/ },
      { script: "release.mjs", args: [], status: 2, stream: "stderr", pattern: /usage: node scripts\/release\.mjs/ },
      { script: "ci-changes.mjs", args: ["not-an-event"], status: 1, stream: "stderr", pattern: /unknown event "not-an-event"/ },
      { script: "lint-regex.mjs", args: ["--unknown-flag"], status: 2, stream: "stderr", pattern: /unknown option --unknown-flag/ },
    ];

    for (const { script, args, status, stream, pattern } of cases) {
      const link = join(binDir, script.replace(/\.mjs$/, ""));
      symlinkSync(join(scriptsDir, script), link);
      for (const entry of [link, join(linkedScripts, script)]) {
        const res = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8" });
        assert.equal(res.status, status, `${entry}: expected exit ${status}, got ${res.status}\nstdout: ${res.stdout}\nstderr: ${res.stderr}`);
        assert.match(res[stream], pattern, `${entry}: unexpected ${stream}`);
      }
    }
  });
});
