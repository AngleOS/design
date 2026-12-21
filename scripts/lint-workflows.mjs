#!/usr/bin/env node
// CI hygiene for .github/workflows/ (design#40, AngleOS/projects#727): every job sets `timeout-minutes` (a hung step
// otherwise holds a runner for GitHub's 6 h default; a job that calls a reusable workflow can't set one), and every
// action is pinned to a 40-hex commit SHA with its tag in a trailing `# <version>` comment, which Dependabot bumps
// together (.github/dependabot.yml). Local `./` actions and `docker://` images are exempt. A port of the hub's
// `workflow_problems()` in AngleOS/projects `tests/lint.py`: it reads the block YAML workflows are written in by
// indentation, with no YAML parser to install. Prints one `<file>:<line>: <problem>` per finding and exits 1.
//
//   node scripts/lint-workflows.mjs [workflow.yml… | repo dir…]   (default: this repo)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USES = /^\s*(?:-\s+)?uses:\s*['"]?([^\s'"#]+)['"]?\s*(#.*)?$/;
const PINNED = /@[0-9a-f]{40}$/;

/** [indent, key] of a `key:` mapping line, else null (blank, comment, list item, scalar continuation). */
function key(line) {
  const m = /^( *)(?:'([A-Za-z0-9_.-]+)'|"([A-Za-z0-9_.-]+)"|([A-Za-z0-9_.-]+)):(\s|$)/.exec(line);
  return m ? [m[1].length, m[2] ?? m[3] ?? m[4]] : null;
}

/** → [[line, message]], sorted by line: jobs without `timeout-minutes`, and `uses:` not pinned to a commit SHA with
 * a version comment. Only a job's own `timeout-minutes` counts, not a step's or an output named so. */
export function workflowProblems(source) {
  const lines = source.split(/\r?\n/);
  const out = [];
  lines.forEach((line, i) => {
    const m = USES.exec(line);
    if (!m || m[1].startsWith("./") || m[1].startsWith("docker://")) return;
    if (!PINNED.test(m[1])) out.push([i + 1, `\`${m[1]}\` is not pinned to a commit SHA (\`owner/repo@<sha> # vX.Y.Z\`)`]);
    else if (!/^#\s*\S/.test(m[2] ?? "")) out.push([i + 1, `\`${m[1]}\` has no \`# <version>\` comment for the SHA`]);
  });
  const top = lines.findIndex((l) => key(l)?.join() === "0,jobs");
  if (top >= 0) {
    const jobs = []; // [line, name, its keys]
    let jobIndent = null;
    let keyIndent = null;
    for (let i = top + 1; i < lines.length; i++) {
      const k = key(lines[i]);
      if (!k) continue;
      const [indent, name] = k;
      if (indent === 0) break; // the next top-level key ends `jobs:`
      jobIndent ??= indent;
      if (indent === jobIndent) {
        jobs.push([i + 1, name, new Set()]);
        keyIndent = null;
      } else if (jobs.length && indent > jobIndent) {
        keyIndent ??= indent;
        if (indent === keyIndent) jobs.at(-1)[2].add(name);
      }
    }
    for (const [line, name, keys] of jobs) {
      if (!keys.has("timeout-minutes") && !keys.has("uses")) out.push([line, `job \`${name}\` has no timeout-minutes`]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** The .yml/.yaml files in <root>/.github/workflows/, sorted; [] when there's no such directory. */
export function workflowFiles(root) {
  const dir = join(root, ".github/workflows");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => join(dir, f));
}

/** → ["<file>:<line>: <problem>"] for each workflow file given. */
export function lintWorkflows(paths) {
  return paths.flatMap((p) => workflowProblems(readFileSync(p, "utf8")).map(([line, msg]) => `${p}:${line}: ${msg}`));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const targets = args.length ? args : [fileURLToPath(new URL("..", import.meta.url))];
  const found = lintWorkflows(targets.flatMap((t) => (statSync(t).isDirectory() ? workflowFiles(t) : [t])));
  console.log(found.join("\n") || "lint-workflows: ok");
  process.exitCode = found.length ? 1 : 0;
}
