// Tests for scripts/lint-regex.mjs (AngleOS/projects#2094).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { collectRegexes, lintRegexes, regexFiles } from "../scripts/lint-regex.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, "scripts/lint-regex.mjs");

/** Runs the CLI; → [exit code, stdout]. */
function cli(...args) {
  try {
    return [0, execFileSync(process.execPath, [script, ...args], { encoding: "utf8", cwd: repoRoot })];
  } catch (err) {
    return [err.status, err.stdout];
  }
}

/** Writes {relative path: source} into a temp dir and calls (and awaits) fn(dir). */
async function withFiles(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), "lint-regex-"));
  try {
    for (const [rel, src] of Object.entries(files)) {
      mkdirSync(join(dir, rel, ".."), { recursive: true });
      writeFileSync(join(dir, rel), src);
    }
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("collects regex literals and RegExp calls, resolving file-level const strings in templates and `+`", () => {
  const src = `const WS = "(?:[ \\\\t]+|x)";
const FLAGS = "g";
let mutable = "a";
const a = /^ab+$/i;
const b = new RegExp("c" + WS, FLAGS);
const c = RegExp(\`\${WS}*$\`);
const d = new RegExp(\`^\${name}:\`);
const e = new RegExp(mutable);
`;
  assert.deepEqual(collectRegexes(src), {
    regexes: [
      [4, "^ab+$", "i"],
      [5, "c(?:[ \\t]+|x)", "g"],
      [6, "(?:[ \\t]+|x)*$", ""],
    ],
    dynamic: [7, 8],
  });
});

test("fails with file:line on exponential and polynomial backtracking, as a literal, a string, or a template", async () => {
  await withFiles(
    {
      "scripts/literal.mjs": "export const R = /(?:[ \\t]+|x)*$/;\n",
      "scripts/nested/string.mjs": '\nexport const R = new RegExp("(?:[ \\\\t]+|x)*$");\n',
      "tests/template.test.mjs": 'const WS = "(?:[ \\\\t]+|\\\\n)";\nexport const R = new RegExp(`a:${WS}*b`, "g");\n',
      "tests/poly.test.mjs": "export const R = /\\s*,\\s*/;\n",
      ".github/scripts/safe.mjs": "export const R = /^[a-z]+(?:-[a-z]+)*$/;\n",
    },
    (dir) => {
      const [code, out] = cli(dir);
      assert.equal(code, 1);
      const lines = out.trim().split("\n");
      assert.equal(lines.length, 4, out);
      assert.match(lines[0], /scripts\/literal\.mjs:1: \/\(\?:\[ \\t\]\+\|x\)\*\$\/ has exponential backtracking/);
      assert.match(lines[1], /scripts\/nested\/string\.mjs:2: \/\(\?:\[ \\t\]\+\|x\)\*\$\/ has exponential backtracking/);
      assert.match(lines[2], /tests\/poly\.test\.mjs:1: \/\\s\*,\\s\*\/ has 2nd degree polynomial backtracking/);
      assert.match(lines[3], /tests\/template\.test\.mjs:2: \/a:\(\?:\[ \\t\]\+\|\\n\)\*b\/g has exponential backtracking/);
      assert.ok(!out.includes("safe.mjs"));
    },
  );
});

test("passes safe regexes and lists the RegExp calls it can't check", async () => {
  await withFiles(
    { "a.mjs": 'export const R = /^\\d+\\.\\d+\\.\\d+$/;\nexport const S = (x) => new RegExp(`^${x}$`);\n' },
    (dir) => {
      assert.deepEqual(cli(dir), [0, `lint-regex: ok (1 regexes in 1 files; built at runtime, not checked: ${join(dir, "a.mjs")}:2)\n`]);
    },
  );
});

test("fails loudly on a file that doesn't parse, an empty scan, and files without a regex", async () => {
  await withFiles({ "bad.mjs": "export const R = /(/;\n", "skip.txt": "/(a+)+$/", "node_modules/x.mjs": "/(a+)+$/" }, async (dir) => {
    const { problems, checked } = await lintRegexes(regexFiles([dir]));
    assert.equal(checked, 0);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /bad\.mjs:1: does not parse: /);
  });
  await withFiles({ "readme.md": "/(a+)+$/" }, (dir) => {
    assert.deepEqual(cli(dir), [1, "lint-regex: no .mjs files found to scan\n"]);
  });
  await withFiles({ "plain.mjs": "export const x = 1;\n" }, (dir) => {
    assert.deepEqual(cli(dir), [1, "lint-regex: no regexes found in 1 files\n"]);
  });
});

test("this repo passes, and the CLI scans scripts/, tests/ and .github/scripts/ by default", () => {
  const files = regexFiles(["scripts", "tests", ".github/scripts"].map((d) => join(repoRoot, d)));
  for (const f of ["scripts/release.mjs", "tests/lint-regex.test.mjs", ".github/scripts/r2-upload.mjs"]) {
    assert.ok(files.includes(join(repoRoot, f)), f);
  }
  const [code, out] = cli();
  assert.equal(code, 0, out);
  assert.match(out, /^lint-regex: ok \(\d+ regexes in \d+ files/);
});
