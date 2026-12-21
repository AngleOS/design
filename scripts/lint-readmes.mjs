#!/usr/bin/env node
// README hygiene for README.md and packages/*/README.md (AngleOS/projects#1480):
// 1. Duplicate or near-duplicate `##` section headings within the same README (catches overlapping sections such as
//    `## Client brands` alongside `## Client brands: Angle Games` in design#236, or `## Release` + `## Releases`).
// 2. Superseded release instructions (hand-bumping `version` in `package.json`, adding `.changes/` change files,
//    `.changes/README.md`, or writing `chore(master): release` instead of `chore: release master` — design#176, #268).
//
// Uses Node built-ins only so it runs in CI's `repo` job and `.preflight.toml` without `npm ci`.
// Prints one `<file>:<line>: <problem>` per finding and exits 1.
//
//   node scripts/lint-readmes.mjs [README.md… | repo dir…]   (default: this repo)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// `[^`\n\r\u2028\u2029]` is `.` without the backticks, so the run of backticks can't backtrack into the lookahead.
const FENCE_OPEN = /^[ \t]*(`{3,}(?![^`\n\r\u2028\u2029]*`)|~{3,})/;
const FENCE_CLOSE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
// A closing `#` sequence is dropped by withoutClosingHashes(): a regex for it backtracks polynomially (lint-regex).
const H2 = /^##[ \t](.+)$/;
const ARTICLES = new Set(["a", "an", "the"]);
const WS = "(?:[ \\t]+|[ \\t]*\\r?\\n[ \\t]*)";
// Zero or more WS, written so no two quantifiers can match the same blank: `${WS}*` backtracks exponentially.
const WS_ANY = "[ \\t]*(?:\\r?\\n[ \\t]*)*";

const SUPERSEDED_RULES = [
  {
    re: new RegExp(`\\bchore\\(master\\):${WS_ANY}release\\b`, "gi"),
    allowNegated: false,
    message: () => "superseded release PR title `chore(master): release` (release-please uses `chore: release master`)",
  },
  {
    re: /\.changes\/README\.md\b/gi,
    allowNegated: false,
    message: () => "superseded release doc `.changes/README.md` (releases use Conventional Commit PR titles via release-please, design#192)",
  },
  {
    re: new RegExp(
      `\\b(?:bump(?:ing)?|edit(?:ing)?|update|updating|increment(?:ing)?|set(?:ting)?|change|changing)${WS}` +
        `(?:the${WS})?(?:\`version\`|version\\b)` +
        `(?:${WS}in${WS}(?:\`(?:[\\w/*.-]+\\/)?package\\.json\`|(?:[\\w/*.-]+\\/)?package\\.json\\b)|${WS}by${WS}hand\\b)`,
      "gi",
    ),
    allowNegated: true,
    message: (matched) =>
      `superseded release instruction "${matched}" (never hand-edit \`version\`; release-please bumps versions from Conventional Commit PR titles, design#192)`,
  },
  {
    re: new RegExp(
      `\\b(?:add(?:ing)?|create|creating|write|writing|commit(?:ting)?|include|including)${WS}` +
        `(?:(?:a|an|new)${WS})?(?:(?:\`\\.changes\\/?\`|\\.changes\\/?)${WS}files?\\b|change${WS}files?\\b)`,
      "gi",
    ),
    allowNegated: true,
    message: (matched) =>
      `superseded release instruction "${matched}" (\`.changes/\` files were replaced by release-please Conventional Commit PR titles, design#192)`,
  },
];

const NEGATION_OR_AUTOMATED =
  /\b(?:never|don['’]t(?!\s+forget\b)|do\s+not(?!\s+forget\b)|not|no|refuses?|forbids?|rejects?|without|stop|avoid|release-please|release\s+pr)\b/i;

function stripInlineMarkdown(text) {
  return text
    .replace(/\[([^\][]+)\]\([^)[]*\)/g, "$1") // a `[` inside a link ends it, which keeps the scan linear
    .replace(/[`*_]/g, "");
}

function singularize(word) {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:ch|sh|x)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

function normalizeWords(text) {
  const tokens = (stripInlineMarkdown(text).toLowerCase().match(/[a-z0-9]+/g) ?? []).map(singularize);
  const filtered = tokens.filter((t) => !ARTICLES.has(t));
  return filtered.length ? filtered : tokens;
}

/** The heading text before a closing `#` sequence (`## Usage ##` → `Usage`); a `#` without a space before it stays. */
function withoutClosingHashes(text) {
  const t = text.replace(/^[ \t]*/, "").trimEnd();
  let i = t.length;
  while (i > 0 && t[i - 1] === "#") i--;
  return i > 0 && i < t.length && (t[i - 1] === " " || t[i - 1] === "\t") ? t.slice(0, i) : t;
}

/** The lead of `Lead (qualifier)`: the text before the first `(` after which only the final `)` closes, else null.
 * The same split as `/^(.+?)\s*\(([^)]+)\)\s*$/` without its polynomial backtracking (lint-regex). */
function parenLead(raw) {
  const t = raw.trimEnd();
  if (!t.endsWith(")")) return null;
  const open = t.indexOf("(", Math.max(t.lastIndexOf(")", t.length - 2) + 1, 1));
  return open < 0 || open > t.length - 3 ? null : t.slice(0, open);
}

function parseHeading(line, raw) {
  const fullWords = normalizeWords(raw);
  const fullKey = fullWords.join(" ");
  let hasQualifier = false;
  let lead = raw;
  const split = /^(.+?)(?::|\s[—–-]\s)(?=.)/.exec(raw)?.[1] ?? parenLead(raw);
  if (split !== null) {
    const leadWords = normalizeWords(split);
    if (leadWords.length) {
      hasQualifier = true;
      lead = split.trim();
    }
  }
  const leadKey = hasQualifier ? normalizeWords(lead).join(" ") : fullKey;
  const digits = fullKey.replace(/[^0-9]/g, "");
  return { line, raw, fullKey, leadKey, hasQualifier, digits };
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Extract `##` ATX headings outside fenced code blocks. */
export function extractH2Headings(source) {
  const lines = source.split(/\r?\n/);
  const headings = [];
  let fenceChar = null;
  let fenceLen = 0;

  lines.forEach((line, i) => {
    if (fenceChar) {
      const close = FENCE_CLOSE.exec(line);
      if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      return;
    }
    const open = FENCE_OPEN.exec(line);
    if (open) {
      fenceChar = open[1][0];
      fenceLen = open[1].length;
      return;
    }
    const m = H2.exec(line);
    if (m) headings.push(parseHeading(i + 1, withoutClosingHashes(m[1]).trim()));
  });

  return headings;
}

function headingMatchKind(a, b) {
  if (!a.fullKey || !b.fullKey) return null;
  if (a.fullKey === b.fullKey) return "duplicate";
  if ((!a.hasQualifier && b.hasQualifier && a.fullKey === b.leadKey) ||
      (a.hasQualifier && !b.hasQualifier && b.fullKey === a.leadKey)) {
    return "near-duplicate";
  }
  const minLen = Math.min(a.fullKey.length, b.fullKey.length);
  const maxDist = minLen >= 10 ? 2 : minLen >= 5 ? 1 : 0;
  if (
    maxDist > 0 &&
    a.digits === b.digits &&
    Math.abs(a.fullKey.length - b.fullKey.length) <= maxDist &&
    levenshtein(a.fullKey, b.fullKey) <= maxDist
  ) {
    return "near-duplicate";
  }
  return null;
}

function lineNumberAt(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** The text of the clause immediately preceding `index` (back to paragraph/list/table/heading break or clause punctuation). */
function precedingClause(source, index) {
  const before = source.slice(Math.max(0, index - 300), index);
  const parts = before.split(/\r?\n[ \t]*\r?\n|\r?\n[ \t]*(?:#+[ \t]|(?:[-*+]|\d+\.)[ \t]+|[|>])|[|]|[.;:!?](?:\s|$)/);
  return parts.at(-1) ?? "";
}

/** → [[line, message]], sorted by line and source position: duplicate/near-duplicate `##` headings and superseded release instructions. */
export function readmeProblems(source) {
  const out = [];
  const headings = extractH2Headings(source);
  for (let i = 1; i < headings.length; i++) {
    for (let j = 0; j < i; j++) {
      const kind = headingMatchKind(headings[j], headings[i]);
      if (kind) {
        out.push([
          headings[i].line,
          0,
          `${kind} \`##\` heading \`${headings[i].raw}\` overlaps \`${headings[j].raw}\` (line ${headings[j].line})`,
        ]);
        break;
      }
    }
  }

  for (const rule of SUPERSEDED_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(source)) !== null) {
      if (rule.allowNegated && NEGATION_OR_AUTOMATED.test(precedingClause(source, m.index))) continue;
      const matched = m[0].replace(/\s+/g, " ").trim();
      out.push([lineNumberAt(source, m.index), m.index, rule.message(matched)]);
    }
  }

  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([line, , msg]) => [line, msg]);
}

/** README.md and packages/<pkg>/README.md under <root>, sorted; [] when <root> doesn't exist. */
export function readmeFiles(root) {
  if (!existsSync(root)) return [];
  const files = [];
  const top = join(root, "README.md");
  if (existsSync(top)) files.push(top);
  const packagesDir = join(root, "packages");
  if (existsSync(packagesDir)) {
    const entries = readdirSync(packagesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const pkg of entries) {
      const p = join(packagesDir, pkg, "README.md");
      if (existsSync(p)) files.push(p);
    }
  }
  return files;
}

/** → ["<file>:<line>: <problem>"] for each README path given. */
export function lintReadmes(paths) {
  return paths.flatMap((p) => readmeProblems(readFileSync(p, "utf8")).map(([line, msg]) => `${p}:${line}: ${msg}`));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const targets = args.length ? args : [fileURLToPath(new URL("..", import.meta.url))];
  const found = lintReadmes(targets.flatMap((t) => (statSync(t).isDirectory() ? readmeFiles(t) : [t])));
  console.log(found.join("\n") || "lint-readmes: ok");
  process.exitCode = found.length ? 1 : 0;
}
