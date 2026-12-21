#!/usr/bin/env node
// Super-linear regex lint (AngleOS/projects#2094): a regex that backtracks exponentially or polynomially hangs a
// checker on a long or hostile line (design#363 nested `+` inside `*`). It parses every .mjs under scripts/, tests/
// and .github/scripts/ with acorn, collects regex literals and `RegExp(…)`/`new RegExp(…)` calls whose pattern is a
// string known before it runs (literals, `${}` and `+` of top-level `const` strings), and runs each through recheck.
// Prints one `<file>:<line>: <problem>` per finding and exits 1; a file acorn can't parse, a pattern recheck can't
// decide, or a scan that finds no files or no regexes is a finding too. Patterns built from runtime values are listed
// as not checked.
//
//   node scripts/lint-regex.mjs [file.mjs… | dir…]   (default: this repo's scripts/, tests/, .github/scripts/)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { check } from "recheck";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
export const DEFAULT_DIRS = ["scripts", "tests", ".github/scripts"];

/** The .mjs files under each dir, recursively and sorted, skipping node_modules; a file argument is kept as is. */
export function regexFiles(targets) {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((e) =>
        e.isDirectory()
          ? e.name === "node_modules" ? [] : walk(join(dir, e.name))
          : e.name.endsWith(".mjs") ? [join(dir, e.name)] : [],
      );
  return targets.flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t]));
}

/** The string `node` always evaluates to: a string literal, a template or `+` of such parts, or the name of a
 * top-level `const` with such a value that nothing else in the file binds (`consts`); else null. */
function staticString(node, consts, seen = new Set()) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral") {
    let out = node.quasis[0].value.cooked;
    for (let i = 0; i < node.expressions.length; i++) {
      const part = staticString(node.expressions[i], consts, seen);
      if (part === null || node.quasis[i + 1].value.cooked === undefined) return null;
      out += part + node.quasis[i + 1].value.cooked;
    }
    return out;
  }
  if (node?.type === "BinaryExpression" && node.operator === "+") {
    const [a, b] = [staticString(node.left, consts, seen), staticString(node.right, consts, seen)];
    return a === null || b === null ? null : a + b;
  }
  if (node?.type === "Identifier" && consts.has(node.name) && !seen.has(node.name)) {
    return staticString(consts.get(node.name), consts, new Set([...seen, node.name]));
  }
  return null;
}

/** The names a binding pattern binds: `x`, `{ a, b: [c, ...d] = e }`, `...f`. */
function patternNames(p) {
  if (!p) return [];
  if (p.type === "Identifier") return [p.name];
  if (p.type === "ObjectPattern") return p.properties.flatMap((q) => patternNames(q.type === "RestElement" ? q.argument : q.value));
  if (p.type === "ArrayPattern") return p.elements.flatMap(patternNames);
  if (p.type === "RestElement") return patternNames(p.argument);
  if (p.type === "AssignmentPattern") return patternNames(p.left);
  return [];
}

/** The names `n` binds in whatever scope it opens or sits in: declarations, params, catch and import bindings. */
function boundNames(n) {
  switch (n.type) {
    case "VariableDeclarator":
      return patternNames(n.id);
    case "FunctionDeclaration":
    case "FunctionExpression":
    case "ArrowFunctionExpression":
      return [...patternNames(n.id), ...n.params.flatMap(patternNames)];
    case "ClassDeclaration":
    case "ClassExpression":
      return patternNames(n.id);
    case "CatchClause":
      return patternNames(n.param);
    case "ImportSpecifier":
    case "ImportDefaultSpecifier":
    case "ImportNamespaceSpecifier":
      return [n.local.name];
    default:
      return [];
  }
}

/** Every AST node under `node`, depth first. */
function* nodes(node) {
  if (Array.isArray(node)) for (const n of node) yield* nodes(n);
  else if (node && typeof node.type === "string") {
    yield node;
    for (const [k, v] of Object.entries(node)) if (k !== "loc" && v && typeof v === "object") yield* nodes(v);
  }
}

/** → {regexes: [[line, pattern, flags]], dynamic: [line]} for `source`: each regex literal and `RegExp(…)` /
 * `new RegExp(…)` whose pattern is static (see staticString), and the lines of those whose pattern isn't.
 * Throws acorn's SyntaxError when `source` doesn't parse. */
export function collectRegexes(source) {
  const ast = parse(source, { ecmaVersion: "latest", sourceType: "module", locations: true, allowHashBang: true });
  const bindings = new Map(); // name → how many times the file binds it, in any scope
  for (const n of nodes(ast)) for (const name of boundNames(n)) bindings.set(name, (bindings.get(name) ?? 0) + 1);
  // Only a top-level `const` bound nowhere else is the same value wherever its name appears.
  const consts = new Map();
  for (const stmt of ast.body) {
    const decl = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
    if (decl?.type !== "VariableDeclaration" || decl.kind !== "const") continue;
    for (const d of decl.declarations) {
      if (d.id.type === "Identifier" && d.init && bindings.get(d.id.name) === 1) consts.set(d.id.name, d.init);
    }
  }
  const regexes = [];
  const dynamic = [];
  for (const n of nodes(ast)) {
    if (n.type === "Literal" && n.regex) regexes.push([n.loc.start.line, n.regex.pattern, n.regex.flags]);
    if ((n.type === "NewExpression" || n.type === "CallExpression") && n.callee.type === "Identifier" &&
        n.callee.name === "RegExp" && n.arguments.length) {
      const pattern = staticString(n.arguments[0], consts);
      const flags = n.arguments[1] ? staticString(n.arguments[1], consts) : "";
      if (pattern === null || flags === null) dynamic.push(n.loc.start.line);
      else regexes.push([n.loc.start.line, pattern, flags]);
    }
  }
  return { regexes, dynamic };
}

/** → a problem for a super-linear or undecidable regex, else null. Only recheck's automaton checker runs: it proves a
 * result, where its fuzz fallback (for lookarounds and backreferences) samples within a time budget, so it can pass
 * or fail the same regex on a slower runner. A regex the automaton can't analyse is a finding. recheck's 10 s default
 * timeout reports `unknown` on a loaded CI runner, so it gets a minute; the slowest regex here takes ~3 s alone. */
export async function regexProblem(pattern, flags) {
  const r = await check(pattern, flags, { checker: "automaton", timeout: 60_000 });
  if (r.status === "safe") return null;
  if (r.status === "vulnerable") {
    return `/${pattern}/${flags} has ${r.complexity.summary} backtracking (attack: ${r.attack.pattern}); ` +
      "rewrite it so no two quantified parts can match the same text";
  }
  const hint = r.error?.kind === "unsupported" ? "; rewrite it without the lookaround or backreference, or test that part in code" : "";
  return `/${pattern}/${flags} could not be checked: ${r.error?.kind ?? "unknown"}${r.error?.message ? ` ${r.error.message}` : ""}${hint}`;
}

/** → {problems: ["<file>:<line>: <problem>"], checked, dynamic: ["<file>:<line>"]} for the files given: `checked`
 * counts the regexes recheck ran on, `dynamic` lists the `RegExp(…)` calls built at runtime, which it can't check.
 * recheck runs on one regex per CPU at a time, which halves the wall time of checking them one by one. */
export async function lintRegexes(paths) {
  const problems = [];
  const dynamic = [];
  const regexes = [];
  for (const p of paths) {
    let found;
    try {
      found = collectRegexes(readFileSync(p, "utf8"));
    } catch (err) {
      problems.push(`${p}:${err.loc?.line ?? 1}: does not parse: ${err.message}`);
      continue;
    }
    dynamic.push(...found.dynamic.map((line) => `${p}:${line}`));
    regexes.push(...found.regexes.map(([line, pattern, flags]) => [`${p}:${line}`, pattern, flags]));
  }
  const found = new Array(regexes.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < regexes.length; i = next++) {
      const [at, pattern, flags] = regexes[i];
      const problem = await regexProblem(pattern, flags);
      found[i] = problem && `${at}: ${problem}`;
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, worker));
  return { problems: [...problems, ...found.filter(Boolean)], checked: regexes.length, dynamic };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const bad = args.filter((a) => a.startsWith("-")).map((a) => `lint-regex: unknown option ${a}`);
  bad.push(...args.filter((a) => !a.startsWith("-") && !existsSync(a)).map((a) => `lint-regex: ${a}: no such file or directory`));
  if (bad.length) {
    console.error(bad.join("\n"));
    process.exit(2);
  }
  const targets = args.length ? args : DEFAULT_DIRS.map((d) => relative(process.cwd(), join(repoRoot, d)) || ".");
  const files = regexFiles(targets);
  const { problems, checked, dynamic } = await lintRegexes(files);
  if (!files.length) problems.push("lint-regex: no .mjs files found to scan");
  else if (!checked) problems.push(`lint-regex: no regexes found in ${files.length} files`);
  const skipped = dynamic.length ? `; built at runtime, not checked: ${dynamic.join(", ")}` : "";
  console.log(problems.join("\n") || `lint-regex: ok (${checked} regexes in ${files.length} files${skipped})`);
  process.exitCode = problems.length ? 1 : 0;
}
