// Tests for scripts/lint-regex.mjs (AngleOS/projects#2094).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_DIRS, collectRegexes, lintRegexes, regexFiles, regexProblem } from "../scripts/lint-regex.mjs";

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

test("resolves only top-level consts nothing else binds: params, destructuring, catch, imports and locals shadow", () => {
  const src = `import { IMP } from "x";
const A = "a+";
const B = "b+";
const C = "c+";
const D = "d+";
const E = "e+";
const F = "f+";
export const G = "g+";
function f(A) { return new RegExp(A); }
const g = ({ B }) => new RegExp(B);
const h = ([, ...C]) => new RegExp(C);
try {} catch (D) { new RegExp(D); }
function i() { const L = "l+"; return new RegExp(L); }
function j() { return new RegExp(L); }
{ class E {} }
const k = function F() { return new RegExp(F); };
new RegExp(IMP);
new RegExp(G + "$");
new RegExp(E);
`;
  assert.deepEqual(collectRegexes(src), {
    regexes: [[18, "g+$", ""]],
    dynamic: [9, 10, 11, 12, 13, 14, 16, 17, 19],
  });
});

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

test("fails closed on a pattern recheck can't parse or can't prove, and treats an undeclared name as runtime", async () => {
  assert.match(await regexProblem("(", ""), /^\/\(\/ could not be checked: invalid parsing failure/);
  // recheck's fuzz checker passes this one; the automaton checker can't analyse the lookahead, so it's a finding.
  assert.match(await regexProblem("(?=x)(?:a|a)*$", ""), /could not be checked: unsupported look-ahead assertion; rewrite it/);
  assert.match(await regexProblem("(?:a|a)*$", ""), /has exponential backtracking/);
  assert.deepEqual(collectRegexes('new RegExp("(");\nnew RegExp(toString);\nnew RegExp(constructor + "x");\n'), {
    regexes: [[1, "(", ""]],
    dynamic: [2, 3],
  });
  await withFiles({ "a.mjs": 'export const R = new RegExp("(");\n' }, (dir) => {
    const [code, out] = cli(dir);
    assert.equal(code, 1);
    assert.match(out, /a\.mjs:1: \/\(\/ could not be checked: invalid /);
  });
});

test("rejects an unknown option and a path that doesn't exist", async () => {
  await withFiles({ "a.mjs": "export const R = /^a$/;\n" }, (dir) => {
    for (const [args, err] of [
      [["--unknown", dir], "lint-regex: unknown option --unknown\n"],
      [[join(dir, "missing.mjs")], `lint-regex: ${join(dir, "missing.mjs")}: no such file or directory\n`],
    ]) {
      const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", cwd: repoRoot });
      assert.deepEqual([r.status, r.stdout, r.stderr], [2, "", err]);
    }
  });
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

test("names a regex still being checked after slowMs, and only that one", async () => {
  // ~0.5 s for the automaton checker on a laptop, longer on ci-light; `^a$` takes milliseconds.
  await withFiles({ "slow.mjs": "export const R = /[A-Za-z][A-Za-z0-9._-]{1,12}[ \\t]+\\d{1,3}/g;\n", "fast.mjs": "export const R = /^a$/;\n" }, async (dir) => {
    const notes = [];
    const warn = (msg) => notes.push(msg);
    assert.deepEqual((await lintRegexes([join(dir, "slow.mjs")], { slowMs: 50, warn })).problems, []);
    assert.deepEqual(notes, [`lint-regex: still checking ${join(dir, "slow.mjs")}:1 after 0.05 s`]);
    assert.deepEqual((await lintRegexes([join(dir, "fast.mjs")], { slowMs: 10_000, warn })).problems, []);
    assert.equal(notes.length, 1);
  });
});

test("the CLI scans its repo's scripts/, tests/ and .github/scripts/ by default, from any cwd", async () => {
  const files = regexFiles(DEFAULT_DIRS.map((d) => join(repoRoot, d)));
  for (const f of ["scripts/release.mjs", "tests/lint-regex.test.mjs", ".github/scripts/r2-upload.mjs"]) {
    assert.ok(files.includes(join(repoRoot, f)), f);
  }
  // A copy of the script in a small repo stands in for this one: proving this repo's 300 regexes takes a minute of
  // CPU, which CI's `repo` job spends once, in its own `node scripts/lint-regex.mjs` step.
  await withFiles(
    {
      "scripts/is-entry.mjs": readFileSync(join(repoRoot, "scripts/is-entry.mjs"), "utf8"),
      "scripts/lint-regex.mjs": readFileSync(script, "utf8"),
      "scripts/a.mjs": "export const R = /^a+$/;\n",
      "tests/b.test.mjs": "export const R = /^b+$/;\n",
      ".github/scripts/c.mjs": "export const R = /(?:c|c)*$/;\n",
      "docs/d.mjs": "export const R = /(?:d|d)*$/;\n",
    },
    (dir) => {
      symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"), "dir");
      mkdirSync(join(dir, "bin"));
      symlinkSync(join(dir, "scripts/lint-regex.mjs"), join(dir, "bin/lint-regex"));
      // From the repo root, from a subdirectory, and through a symlink: paths print relative to the cwd.
      for (const [entry, cwd, prefix] of [
        ["scripts/lint-regex.mjs", dir, ""],
        ["scripts/lint-regex.mjs", join(dir, "tests"), "../"],
        ["bin/lint-regex", dir, ""],
      ]) {
        const r = spawnSync(process.execPath, [join(dir, entry)], { encoding: "utf8", cwd });
        assert.equal(r.status, 1, r.stdout);
        assert.equal(r.stdout.trim().split("\n").length, 1, r.stdout);
        assert.ok(r.stdout.startsWith(`${prefix}.github/scripts/c.mjs:1: /(?:c|c)*$/ has exponential backtracking`), r.stdout);
        assert.equal(r.stderr, "");
      }
    },
  );
});
