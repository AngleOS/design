#!/usr/bin/env node
// Stale-reference check for AngleOS/design (AngleOS/projects#2090):
// Reads `git diff <base>...<head>` (default `origin/master...HEAD`) and collects tokens the diff removes or replaces:
//   1. Versioned names (e.g. `<Tool> 13.8`, `<pkg> 8.4.2`, `<Tool> v4`, and bumped `package.json` dependencies).
//   2. Repo-relative paths (deleted/renamed files and repo-relative or `../`-resolved file paths removed from lines).
//   3. Workflow job names (jobs removed or renamed under `jobs:` in `.github/workflows/*.yml`).
//
// Then scans the tree at `<head>` across unchanged target files:
//   - `README.md`
//   - `packages/*/README.md`
//   - `.github/**`
//   - `scripts/**` (comments only)
//   - `kb/**` (excluding `kb/memory/**`)
//
// Prints `<file>:<line>: <problem>` for each surviving reference and exits 1, unless the PR body lists the token under
// `Stale-ref ok:` (local pre-push runs also honor `Stale-ref ok:` in branch commit messages or an open PR body via
// `gh`). Uses Node built-ins only.
//
//   node scripts/check-stale-refs.mjs [--repo <dir>] [--base <ref>] [--head <ref>]
//                                     [--pr-body <text> | --pr-body-file <path>] [--force]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, extname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

const MAX_BUFFER = 32 * 1024 * 1024;
const MAX_BLOB_BYTES = 2 * 1024 * 1024;
const MAX_BATCH_BYTES = 8 * 1024 * 1024;
const BATCH_HEADER_OVERHEAD = 128;
const BATCH_CHECK_CHUNK = 1000;

// Known binary asset extensions skipped before calling `git cat-file --batch`.
const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp", ".ico", ".icns", ".tif", ".tiff", ".heic", ".heif",
  ".pdf", ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp4", ".webm", ".mov", ".m4v", ".mp3", ".wav", ".ogg", ".flac",
  ".zip", ".tar", ".gz", ".tgz", ".7z", ".bz2", ".xz",
  ".psd", ".ai", ".sketch", ".fig", ".dmg", ".exe", ".dll", ".so", ".dylib", ".wasm",
]);

// Words that frequently precede a decimal number in prose/code without forming a product/tool version.
const VERSION_STOPWORDS = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "from", "by", "for", "with", "as", "is", "was", "are", "were",
  "be", "been", "being", "has", "have", "had", "than", "over", "under", "above", "below", "about", "around",
  "roughly", "nearly", "between", "within", "since", "until", "after", "before", "plus", "minus", "times", "equals",
  "and", "or", "not", "no", "vs", "per", "into", "onto", "up", "down", "out", "off", "all", "any", "each", "every",
  "version", "ver", "v", "release", "releases", "tag", "tags", "branch", "commit", "commits", "pr", "issue", "sha",
  "line", "lines", "col", "column", "row", "rows", "section", "chapter", "part", "step", "phase", "round", "page",
  "pages", "table", "figure", "item", "items", "level", "tier", "group", "index", "offset", "count", "total", "sum",
  "score", "scores", "scoring", "budget", "budgets", "threshold", "thresholds", "limit", "limits", "cap", "caps",
  "min", "max", "avg", "mean", "median", "delta", "ratio", "scale", "zoom", "opacity", "alpha", "factor", "weight",
  "rate", "size", "width", "height", "length", "depth", "radius", "margin", "padding", "gap", "spacing", "font",
  "delay", "duration", "timeout", "interval", "takes", "took", "uses", "used", "using", "returns", "return", "exit",
  "code", "status", "http", "https", "port", "host", "ip", "error", "errors", "warning", "warnings", "test", "tests",
  "check", "checks", "run", "runs", "build", "builds", "lcp", "cls", "tbt", "fcp", "inp", "ttfb", "p50", "p75", "p90",
  "p95", "p99", "dpi", "tac", "kb", "mb", "gb", "gib", "mib", "px", "rem", "em", "pt", "ms", "sec", "s", "src", "lib",
  "dist", "bin", "true", "false", "null", "undefined", "default", "defaults", "set", "sets", "setting", "bump",
  "bumped", "bumping", "update", "updated", "updating", "upgrade", "upgraded", "upgrading", "from", "target",
  "targeting", "expect", "expects", "expected", "assert", "equal", "equals", "match", "matches", "less", "more",
  "least", "most", "only", "just", "still", "now", "then", "also", "both", "either", "neither",
]);

// Runtime / platform names that commonly appear with a bare integer major version (e.g. `Node 22` → `Node 24`).
// Only emitted when replaced with a different integer version of the same name in the diff.
const INTEGER_VERSION_NAMES = new Set([
  "node", "nodejs", "react", "next", "nextjs", "tailwind", "tailwindcss", "chrome", "chromium", "typescript",
  "storybook", "astro", "python", "go", "ubuntu", "macos", "ios", "debian", "alpine", "postgres", "postgresql",
  "redis", "nginx", "vite", "vitest", "esbuild", "eslint", "prettier", "playwright", "lighthouse",
]);

// Generic basenames that should never match standalone without their directory path.
const GENERIC_BASENAMES = new Set([
  "index", "readme", "package", "package-lock", "tsconfig", "config", "types", "utils", "util", "helpers", "helper",
  "styles", "style", "main", "app", "page", "layout", "theme", "themes", "tokens", "schema", "manifest", "changelog",
  "license", "action", "setup", "constants", "errors", "client", "server", "cli", "mod", "lib", "init", "test",
  "spec", "ci", "deploy", "release", "build", "publish",
]);

const KNOWN_REPO_PREFIX = /^(?:\.github|\.angle|scripts|packages|tests|kb)\//;
const DIFF_IGNORE_FILE = /^(?:package-lock\.json|packages\/brand\/dist\/|kb\/memory\/|kb\/decisions\/|.*\/CHANGELOG\.md$|CHANGELOG\.md$)/;
const PACKAGE_JSON_FILE = /^(?:packages\/[^/]+\/)?package\.json$/;
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const LINE_BREAK = /[\n\r\u2028\u2029]/;

/** `line` with each URL (`scheme://…`, as `/\b[a-z][a-z0-9+.-]*:\/\/[^\s<>)"'`]+/gi` matches) replaced by a space. Found
 * from each `://` back to its scheme, since that regex backtracks polynomially (scripts/lint-regex.mjs). */
function withoutUrls(line) {
  let out = "";
  let from = 0; // where the last URL ended
  for (let q = line.indexOf("://", 1); q >= 0; ) {
    let run = q; // start of the scheme characters before `://`
    while (run > from && /[a-z0-9+.-]/i.test(line[run - 1])) run--;
    let start = -1;
    for (let i = run; i < q && start < 0; i++) {
      if (/[a-z]/i.test(line[i]) && (i === 0 || !/\w/.test(line[i - 1]))) start = i;
    }
    let end = q + 3;
    while (end < line.length && !/[\s<>)"'`]/.test(line[end])) end++;
    if (start >= 0 && end > q + 3) {
      out += `${line.slice(from, start)} `;
      from = end;
      q = line.indexOf("://", end);
    } else q = line.indexOf("://", q + 1);
  }
  return out + line.slice(from);
}

/** Each match of the global regex `re` in `text` for which `ok(m)` holds; a rejected match is retried from the next
 * character, as a lookbehind or lookahead in `re` would, which lint-regex's checker can't prove linear. */
function* matchesWhere(re, text, ok) {
  re.lastIndex = 0;
  for (let m; (m = re.exec(text)) !== null; ) {
    if (ok(m)) yield m;
    else re.lastIndex = m.index + 1;
  }
}

/** Whether a version token that ends at `end` stands alone: no `[0-9A-Za-z_-]` or `.<digit>` follows it. */
const versionEnds = (text, end) => !/[0-9A-Za-z_-]/.test(text[end] ?? "") && !(text[end] === "." && /\d/.test(text[end + 1] ?? ""));
/** Whether a name token starting at `start` stands alone: no `[A-Za-z0-9_/@$]` precedes it. */
const nameStarts = (text, start) => start === 0 || !/[A-Za-z0-9_/@$]/.test(text[start - 1]);
const UNIT_SUFFIX = /^(?:px|rem|em|pt|vh|vw|%|ms|s|m|h|kb|mb|gb|gib|mib|dpi|x|in|mm|cm)\b/i;

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function git(repoRoot, args, { allowFail = false, encoding = "utf8", input = undefined, maxBuffer = MAX_BUFFER } = {}) {
  try {
    return execFileSync("git", ["-C", repoRoot, ...args], {
      encoding,
      input,
      maxBuffer,
      stdio: [input !== undefined ? "pipe" : "ignore", "pipe", "pipe"],
    });
  } catch (err) {
    if (allowFail) return encoding ? "" : Buffer.alloc(0);
    const stderr = err.stderr ? String(err.stderr).trim() : "";
    throw new Error(`git ${args.join(" ")} failed${stderr ? `: ${stderr}` : ""}`);
  }
}

export function defaultBase(repoRoot = REPO_ROOT, env = process.env) {
  const candidates = [];
  if (env.GITHUB_BASE_REF) candidates.push(`origin/${env.GITHUB_BASE_REF}`, env.GITHUB_BASE_REF);
  const sym = git(repoRoot, ["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"], { allowFail: true }).trim();
  if (sym) candidates.push(sym);
  candidates.push("origin/master", "master");
  for (const ref of candidates) {
    if (git(repoRoot, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { allowFail: true }).trim()) {
      return ref;
    }
  }
  return "";
}

function verifyCommitRef(repoRoot, ref, label) {
  const sha = git(repoRoot, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { allowFail: true }).trim();
  if (!sha) throw new Error(`invalid ${label} ref: ${ref}`);
  return sha;
}

/** Whether a repo-relative path is in the stale-ref target scan set (`README.md`, `packages/STAR/README.md`,
 * `.github/**`, `scripts/**`, or `kb/**` excluding `kb/memory/**`). */
export function isTargetFile(filePath) {
  if (filePath === "README.md") return true;
  if (/^packages\/[^/]+\/README\.md$/.test(filePath)) return true;
  if (filePath.startsWith(".github/")) return true;
  if (filePath.startsWith("scripts/")) return true;
  if (filePath.startsWith("kb/") && !filePath.startsWith("kb/memory/")) return true;
  return false;
}

/** Extract `[lineNumber, text]` comment entries from a script source file.
 * Supports JS/TS (`//` and `/* ... *\/`) and Python/shell (`#`). Markdown/text files return all lines; JSON returns []. */
export function extractScriptCommentLines(filePath, source) {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".json") return [];
  if (ext === ".md" || ext === ".txt") {
    return source.split(/\r?\n/).map((line, i) => [i + 1, line]);
  }
  if (ext === ".py" || ext === ".sh" || ext === ".bash" || ext === ".zsh" || ext === ".toml" || ext === ".yml" || ext === ".yaml") {
    const out = [];
    const lines = source.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let inSingle = false;
      let inDouble = false;
      let escaped = false;
      for (let j = 0; j < line.length; j++) {
        const ch = line[j];
        if (escaped) {
          escaped = false;
          continue;
        }
        if ((inSingle || inDouble) && ch === "\\") {
          escaped = true;
          continue;
        }
        if (!inDouble && ch === "'") inSingle = !inSingle;
        else if (!inSingle && ch === '"') inDouble = !inDouble;
        else if (!inSingle && !inDouble && ch === "#") {
          out.push([i + 1, line.slice(j)]);
          break;
        }
      }
    }
    return out;
  }

  // JS / MJS / CJS / TS / MTS / CTS / JSX / TSX
  const byLine = new Map();
  const append = (lineNo, text) => {
    const prev = byLine.get(lineNo);
    byLine.set(lineNo, prev ? `${prev} ${text}` : text);
  };

  let state = "code"; // code | single | double | template | regex | lineComment | blockComment
  let escaped = false;
  let inCharClass = false;
  let canStartRegex = true;
  let wordBuf = "";
  let lineNo = 1;
  let commentStart = -1;
  const REGEX_KEYWORDS = new Set([
    "return", "case", "throw", "in", "of", "typeof", "void", "delete", "yield", "await", "else", "do",
  ]);
  const REGEX_PREFIX_CHARS = new Set([
    "(", "[", "{", ",", ";", ":", "=", "!", "&", "|", "?", "~", "^", "+", "-", "*", "%", "<", ">",
  ]);

  const flushWord = () => {
    if (!wordBuf) return;
    canStartRegex = REGEX_KEYWORDS.has(wordBuf);
    wordBuf = "";
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === "lineComment") {
      if (ch === "\n") {
        append(lineNo, source.slice(commentStart, i));
        lineNo++;
        state = "code";
      }
      continue;
    }

    if (state === "blockComment") {
      if (ch === "*" && next === "/") {
        append(lineNo, source.slice(commentStart, i + 2));
        i++;
        state = "code";
      } else if (ch === "\n") {
        append(lineNo, source.slice(commentStart, i));
        lineNo++;
        commentStart = i + 1;
      }
      continue;
    }

    if (state === "regex") {
      if (ch === "\n") {
        lineNo++;
        escaped = false;
        inCharClass = false;
        state = "code";
        canStartRegex = true;
        continue;
      }
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === "[") {
        inCharClass = true;
        continue;
      }
      if (ch === "]" && inCharClass) {
        inCharClass = false;
        continue;
      }
      if (ch === "/" && !inCharClass) {
        state = "code";
        canStartRegex = false;
      }
      continue;
    }

    if (state === "single" || state === "double" || state === "template") {
      if (ch === "\n") {
        lineNo++;
        escaped = false;
        if (state !== "template") {
          state = "code";
          canStartRegex = false;
        }
        continue;
      }
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if ((state === "single" && ch === "'") || (state === "double" && ch === '"') || (state === "template" && ch === "`")) {
        state = "code";
        canStartRegex = false;
      }
      continue;
    }

    // state === "code"
    if (/[A-Za-z0-9_$]/.test(ch)) {
      wordBuf += ch;
      continue;
    }
    flushWord();

    if (ch === "\n") {
      lineNo++;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r") {
      continue;
    }
    if (ch === "'") {
      state = "single";
      continue;
    }
    if (ch === '"') {
      state = "double";
      continue;
    }
    if (ch === "`") {
      state = "template";
      continue;
    }
    if (ch === "/" && next === "/") {
      state = "lineComment";
      commentStart = i;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      state = "blockComment";
      commentStart = i;
      i++;
      continue;
    }
    if (ch === "/" && canStartRegex) {
      state = "regex";
      escaped = false;
      inCharClass = false;
      continue;
    }
    if (REGEX_PREFIX_CHARS.has(ch)) {
      canStartRegex = true;
    } else {
      canStartRegex = false;
    }
  }
  if (state === "lineComment" || state === "blockComment") {
    append(lineNo, source.slice(commentStart));
  }

  return [...byLine.entries()].sort((a, b) => a[0] - b[0]);
}

/** Return `[lineNo, text]` lines to scan for a target file (`scripts/**` → comments only; others → all lines). */
export function scannableLines(filePath, source) {
  if (filePath.startsWith("scripts/")) return extractScriptCommentLines(filePath, source);
  return source.split(/\r?\n/).map((line, i) => [i + 1, line]);
}

/** List all tracked files in `ref` via `git ls-tree`. */
function listTreeFiles(repoRoot, ref) {
  const out = git(repoRoot, ["ls-tree", "-r", "-z", "--name-only", ref], { allowFail: true });
  return out ? out.split("\0").filter(Boolean) : [];
}

/** Batch-read UTF-8 contents of `paths` at git `ref`. Skips binary extensions and oversized blobs via
 * `git cat-file --batch-check` before streaming text blobs in bounded `git cat-file --batch` chunks so large binary
 * assets or many files never exceed `maxBuffer`. */
export function readTreeFiles(
  repoRoot,
  ref,
  paths,
  { maxBlobBytes = MAX_BLOB_BYTES, maxBatchBytes = MAX_BATCH_BYTES, maxBuffer = MAX_BUFFER } = {},
) {
  const result = new Map();
  if (!paths.length) return result;

  const candidates = paths.filter((p) => !p.includes("\n") && !BINARY_EXTS.has(extname(p).toLowerCase()));
  if (!candidates.length) return result;

  const effectiveMaxBlob = Math.min(maxBlobBytes, Math.max(0, maxBatchBytes - BATCH_HEADER_OVERHEAD));
  if (effectiveMaxBlob <= 0) return result;

  // 1. Query object type and size via --batch-check in bounded chunks; keep only text-sized blobs.
  const toRead = []; // { path, size }
  const checkMaxBuffer = Math.max(maxBuffer, 1024 * 1024);
  for (let start = 0; start < candidates.length; start += BATCH_CHECK_CHUNK) {
    const slice = candidates.slice(start, start + BATCH_CHECK_CHUNK);
    const input = slice.map((p) => `${ref}:${p}\n`).join("");
    const out = git(repoRoot, ["cat-file", "--batch-check=%(objecttype) %(objectsize)"], {
      input,
      maxBuffer: checkMaxBuffer,
    });
    const lines = out.split(/\r?\n/);
    for (let i = 0; i < slice.length && i < lines.length; i++) {
      const m = /^blob (\d+)$/.exec(lines[i]);
      if (!m) continue;
      const size = Number.parseInt(m[1], 10);
      if (size > 0 && size <= effectiveMaxBlob) {
        toRead.push({ path: slice[i], size });
      }
    }
  }
  if (!toRead.length) return result;

  // 2. Pack kept blobs into batches whose combined header + payload bytes fit within maxBatchBytes.
  const flushBatch = (batchPaths) => {
    if (!batchPaths.length) return;
    const input = batchPaths.map((p) => `${ref}:${p}\n`).join("");
    const buf = git(repoRoot, ["cat-file", "--batch"], { encoding: null, input, maxBuffer });
    let offset = 0;
    let idx = 0;
    while (offset < buf.length && idx < batchPaths.length) {
      const nl = buf.indexOf(10, offset);
      if (nl < 0) break;
      const header = buf.subarray(offset, nl).toString("utf8");
      offset = nl + 1;
      const filePath = batchPaths[idx++];
      if (header.endsWith(" missing")) continue;
      const m = /^[0-9a-f]{40,} blob (\d+)$/.exec(header);
      if (!m) break;
      const size = Number.parseInt(m[1], 10);
      if (!Number.isFinite(size) || size < 0) break;
      const contentBuf = buf.subarray(offset, offset + size);
      offset += size + 1; // trailing LF after object payload
      // Defense-in-depth: skip extensionless binary blobs (NUL byte in first 4 KiB).
      const probe = contentBuf.subarray(0, Math.min(contentBuf.length, 4096));
      if (probe.includes(0)) continue;
      result.set(filePath, contentBuf.toString("utf8"));
    }
  };

  let batch = [];
  let batchBytes = 0;
  for (const { path: filePath, size } of toRead) {
    const needed = size + BATCH_HEADER_OVERHEAD;
    if (batch.length && batchBytes + needed > maxBatchBytes) {
      flushBatch(batch);
      batch = [];
      batchBytes = 0;
    }
    batch.push(filePath);
    batchBytes += needed;
  }
  flushBatch(batch);
  return result;
}

/** Parse top-level `jobs:` keys from a GitHub Actions workflow YAML file (indentation-based, matching lint-workflows.mjs). */
export function extractWorkflowJobs(source) {
  if (!source) return new Set();
  const lines = source.split(/\r?\n/);
  const key = (line) => {
    const m = /^( *)(?:'([A-Za-z0-9_.-]+)'|"([A-Za-z0-9_.-]+)"|([A-Za-z0-9_.-]+)):(\s|$)/.exec(line);
    return m ? [m[1].length, m[2] ?? m[3] ?? m[4]] : null;
  };
  const top = lines.findIndex((l) => key(l)?.join() === "0,jobs");
  if (top < 0) return new Set();
  const jobs = new Set();
  let jobIndent = null;
  for (let i = top + 1; i < lines.length; i++) {
    const k = key(lines[i]);
    if (!k) continue;
    const [indent, name] = k;
    if (indent === 0) break;
    jobIndent ??= indent;
    if (indent === jobIndent) jobs.add(name);
  }
  return jobs;
}

/** [a, b] from `diff --git a/<a> b/<b>`, splitting at the first ` b/` that leaves <b> non-empty; null when the line
 * has a line break. What `/^diff --git a\/(.+?) b\/(.+)$/` captures, without its polynomial backtracking. */
function diffGitPaths(line) {
  const prefix = "diff --git a/";
  if (!line.startsWith(prefix) || LINE_BREAK.test(line)) return null;
  const rest = line.slice(prefix.length);
  for (let i = rest.indexOf(" b/", 1); i >= 0; i = rest.indexOf(" b/", i + 1)) {
    if (i + 3 < rest.length) return [rest.slice(0, i), rest.slice(i + 3)];
  }
  return null;
}

/** Parse unified diff text into per-file `{ file, removed: string[], added: string[] }`. */
export function parseUnifiedDiff(diffText) {
  const files = [];
  let current = null;
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("diff --git ")) {
      const [oldFile, file] = diffGitPaths(line) ?? ["", ""];
      current = { oldFile, file, removed: [], added: [] };
      files.push(current);
      continue;
    }
    if (!current) continue;
    if (line.startsWith("--- ") || line.startsWith("+++ ")) continue;
    if (line.startsWith("-")) current.removed.push(line.slice(1));
    else if (line.startsWith("+")) current.added.push(line.slice(1));
  }
  return files;
}

const SCOPED_NAME = /@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*/y;
const PLAIN_NAME = /[A-Za-z][A-Za-z0-9._-]{1,30}/y;
const VERSION_AFTER_NAME = /(?:([ \t]+)|@)(v?\d+\.\d+(?:\.\d+)?|v\d+)/y;

/** Each match, as [text, name, blanks or undefined, version] with `index`, of
 * `/(?<![A-Za-z0-9_/@$])(@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[A-Za-z][A-Za-z0-9._-]{1,30})(?:([ \t]+)|@)(v?\d+\.\d+(?:\.\d+)?|v\d+)(?![0-9A-Za-z_-]|\.\d)/g`.
 * That regex takes lint-regex's checker over a minute, so it runs here as a start character, then the name, then the
 * version, each read greedily: a shorter name or version would leave a name or version character next, which the
 * separator and the lookahead reject. */
function* versionedNames(text) {
  const starts = /[A-Za-z@]/g;
  for (let s; (s = starts.exec(text)) !== null; ) {
    if (!nameStarts(text, s.index)) continue;
    const nameRe = s[0] === "@" ? SCOPED_NAME : PLAIN_NAME;
    nameRe.lastIndex = s.index;
    if (!nameRe.exec(text)) continue;
    VERSION_AFTER_NAME.lastIndex = nameRe.lastIndex;
    const v = VERSION_AFTER_NAME.exec(text);
    const end = VERSION_AFTER_NAME.lastIndex;
    if (!v || !versionEnds(text, end)) continue;
    yield Object.assign([text.slice(s.index, end), text.slice(s.index, nameRe.lastIndex), v[1], v[2]], { index: s.index });
    starts.lastIndex = end;
  }
}

/** Extract versioned-name tokens (`{ key, display, name, version, bareInt }`) from a line of prose/code/comments. */
export function extractVersionTokensFromLine(line) {
  const tokens = [];
  const stripped = withoutUrls(line);

  // Pattern A: `<Name> v?<major>.<minor>[.<patch>]` or `<Name> v<major>` or `<Name>@<major>.<minor>[.<patch>]`
  for (const m of versionedNames(stripped)) {
    const name = m[1];
    const sep = m[2] ? " " : "@";
    const rawVer = m[3];
    const after = stripped.slice(m.index + m[0].length);
    // Reject measurements/units (e.g. `LCP 2.0 s`, `height 3.66"`, `margin 1.5rem`, `scale 1.5x`).
    if (/^[ \t]*(?:"|”|%)/.test(after)) continue;
    const unitAfter = /^[ \t]+([A-Za-z%]+)/.exec(after);
    if (unitAfter && UNIT_SUFFIX.test(unitAfter[1])) continue;
    if (VERSION_STOPWORDS.has(name.toLowerCase())) continue;
    // Reject file extensions like `foo.mjs` followed by nothing, or names ending in `.` or `-`.
    if (/[._-]$/.test(name)) continue;
    if (/\.(?:mjs|cjs|js|ts|tsx|jsx|json|yml|yaml|md|py|sh|css|html|svg|png)$/i.test(name)) continue;

    const normVer = rawVer.replace(/^v/i, "");
    const key = `${name.toLowerCase()} ${normVer}`;
    const display = sep === "@" ? `${name}@${rawVer}` : `${name} ${rawVer}`;
    tokens.push({ key, display, name: name.toLowerCase(), version: normVer, hasV: /^v/i.test(rawVer), bareInt: false });
  }

  // Pattern B: known runtime/tool name + integer major >= 2 (e.g. `Node 22`, `React 19`, `Tailwind 4`).
  // nameStarts/versionEnds stand in for a lookbehind and lookahead: the greedy match is the only one they can pass.
  const intRe = /([A-Za-z][A-Za-z0-9._-]{1,24})[ \t]+(\d{1,3})/g;
  const standsAlone = (m) => nameStarts(stripped, m.index) && versionEnds(stripped, m.index + m[0].length);
  for (const m of matchesWhere(intRe, stripped, standsAlone)) {
    const name = m[1];
    const ver = m[2];
    if (!INTEGER_VERSION_NAMES.has(name.toLowerCase())) continue;
    if (Number.parseInt(ver, 10) < 2) continue;
    const after = stripped.slice(m.index + m[0].length);
    if (/^[ \t]*(?:"|”|%)/.test(after)) continue;
    const unitAfter = /^[ \t]+([A-Za-z%]+)/.exec(after);
    if (unitAfter && UNIT_SUFFIX.test(unitAfter[1])) continue;
    const key = `${name.toLowerCase()} ${ver}`;
    tokens.push({ key, display: `${name} ${ver}`, name: name.toLowerCase(), version: ver, hasV: false, bareInt: true });
  }

  return tokens;
}

/** Extract dependency version entries (`Map<pkgLower, Set<cleanVersion>>`) from `package.json` diff lines. */
function extractPackageJsonDeps(lines) {
  const deps = new Map();
  const re = /^\s*"(@?[A-Za-z0-9._/-]+)"\s*:\s*"([^"]+)"/;
  for (const line of lines) {
    const m = re.exec(line);
    if (!m) continue;
    const pkg = m[1];
    const spec = m[2].trim();
    if (pkg === "version" || pkg === "node" || pkg === "npm") continue;
    // Strip npm alias prefix (`npm:pkg@ver`) or range prefix (`^`, `~`, `>=`, `=`).
    const clean = spec.replace(/^npm:[^@]+@/, "").replace(/^[~^>=<\s]+/, "");
    const vm = /^(\d+\.\d+(?:\.\d+)?)/.exec(clean);
    if (!vm) continue;
    const pkgKey = pkg.toLowerCase();
    if (!deps.has(pkgKey)) deps.set(pkgKey, new Set());
    deps.get(pkgKey).add(vm[1]);
  }
  return deps;
}

/** Normalize a candidate path token relative to `sourceFile`, returning repo-relative POSIX path or null. */
function normalizeCandidatePath(raw, sourceFile, knownPaths) {
  let cleaned = raw
    .replace(/\\\//g, "/")
    .replace(/\\\./g, ".")
    .replace(/^['"`(\[<]+/, "");
  while (cleaned && "'\"`)]>.,;:!?".includes(cleaned.at(-1))) cleaned = cleaned.slice(0, -1);
  if (!cleaned || cleaned.includes("*") || cleaned.includes("?") || cleaned.includes("://")) return null;
  if (cleaned.startsWith("@") || cleaned.startsWith("/")) return null;

  let resolved;
  if (cleaned.startsWith("./") || cleaned.startsWith("../")) {
    const baseDir = posix.dirname(sourceFile);
    resolved = posix.normalize(baseDir === "." ? cleaned : posix.join(baseDir, cleaned));
    if (resolved.startsWith("../") || resolved === "..") return null;
  } else {
    resolved = posix.normalize(cleaned);
  }
  resolved = resolved.replace(/^\.\//, "");
  if (!resolved.includes("/")) return null;

  if (knownPaths.has(resolved)) return resolved;
  if (KNOWN_REPO_PREFIX.test(resolved) && /\.[A-Za-z0-9]{1,8}$/.test(resolved)) return resolved;
  return null;
}

/** Extract repo-relative paths referenced on a line in `sourceFile`. */
export function extractPathTokensFromLine(line, sourceFile, knownPaths) {
  const found = new Set();
  const stripped = withoutUrls(line);

  // 1. Delimited spans (quotes, backticks, markdown link targets) — handles spaces in paths (e.g. `kb/Email signature.md`).
  // A link target is read on from `](` by LINK_TARGET (one regex for both backtracks polynomially, lint-regex).
  const delimRe = /"([^"\n]+)"|'([^'\n]+)'|`([^`\n]+)`|\]\(/g;
  const LINK_TARGET = /([^)\s][^)#\n]*)(?:#[^)\n]*)?\)/y;
  let m;
  while ((m = delimRe.exec(stripped)) !== null) {
    let link = null;
    if (m[0] === "](") {
      LINK_TARGET.lastIndex = delimRe.lastIndex;
      link = LINK_TARGET.exec(stripped);
      delimRe.lastIndex = link ? LINK_TARGET.lastIndex : m.index + 1;
      if (!link) continue;
    }
    const inner = (m[1] ?? m[2] ?? m[3] ?? link?.[1] ?? "").trim();
    if (!inner || !inner.includes("/")) continue;
    const direct = normalizeCandidatePath(inner, sourceFile, knownPaths);
    if (direct) found.add(direct);
  }

  // 2. General path-like tokens (including regex-escaped `\.github\/workflows\/...` and `../../../...`).
  // The second branch steps over a run that a path can't start inside (one a `[A-Za-z0-9_@/-]` precedes), plus the
  // character after it, in place of a lookbehind lint-regex's checker can't prove linear.
  const tokenRe = /((?:\.\.\/|\.\/|\\?\.[A-Za-z0-9_-]+\\?\/|[A-Za-z0-9_-]+\\?\/)(?:[A-Za-z0-9_./-]|\\\.|\\\/)+)|[A-Za-z0-9_@/-]+[^A-Za-z0-9_@/-]?/g;
  while ((m = tokenRe.exec(stripped)) !== null) {
    if (m[1] === undefined) continue;
    const candidate = normalizeCandidatePath(m[1], sourceFile, knownPaths);
    if (candidate) found.add(candidate);
  }

  return [...found];
}

/** `text` up to a ` — reason` / ` -- reason` / ` - reason` with no line break after its second blank run, as
 * `text.replace(/\s+(?:—|–|--|-)\s+.*$/, "")` does without its polynomial backtracking (lint-regex). */
function withoutDashReason(text) {
  const lastBreak = Math.max(...["\n", "\r", "\u2028", "\u2029"].map((c) => text.lastIndexOf(c)));
  const blanks = /\s+/g;
  const dash = /(?:—|–|--|-)\s+/y;
  for (let m; (m = blanks.exec(text)) !== null; ) {
    dash.lastIndex = blanks.lastIndex;
    if (dash.exec(text) && dash.lastIndex > lastBreak) return text.slice(0, m.index);
  }
  return text;
}

/** `text` without a trailing ` (reason)`, as `text.replace(/\s+\([^)]*\)\s*$/, "")` does without its polynomial
 * backtracking (lint-regex): the first `(` after a blank with no `)` between it and the final `)`. */
function withoutParenReason(text) {
  const end = text.trimEnd();
  if (!end.endsWith(")")) return text;
  for (let o = end.indexOf("(", end.lastIndexOf(")", end.length - 2) + 1); o >= 0 && o < end.length - 1; o = end.indexOf("(", o + 1)) {
    if (o === 0 || !/\s/.test(end[o - 1])) continue;
    let p = o - 1;
    while (p > 0 && /\s/.test(end[p - 1])) p--;
    return text.slice(0, p);
  }
  return text;
}

/** `/^[ \t]*(`{3,}|~{3,})/`'s match for an opening fence, else null: a backtick fence's info string can't hold a
 * backtick (before a line break), checked here in place of a lookahead lint-regex's checker can't prove linear. */
function fenceOpen(line) {
  const m = /^[ \t]*(`{3,}|~{3,})/.exec(line);
  if (!m || m[1][0] !== "`") return m;
  const rest = line.slice(m[0].length);
  const eol = rest.search(LINE_BREAK);
  return (eol < 0 ? rest : rest.slice(0, eol)).includes("`") ? null : m;
}

/** Parse `Stale-ref ok:` exemptions from a PR body (outside fenced code blocks). Returns a lowercase Set of exempted
 * tokens. */
export function parseStaleRefExemptions(prBody) {
  const exempt = new Set();
  if (typeof prBody !== "string" || !prBody.trim()) return exempt;

  const lines = prBody.split(/\r?\n/);
  let fenceChar = null;
  let fenceLen = 0;
  let inListBlock = false;

  const addRawItem = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    // If item starts with backticked token, extract that exact token.
    const bt = /^`([^`]+)`/.exec(trimmed);
    if (bt) {
      const tok = bt[1].trim();
      if (tok) exempt.add(tok.toLowerCase());
      return;
    }
    // Strip trailing rationale (` — reason`, ` -- reason`, ` - reason`, ` (reason)`).
    const stripped = withoutParenReason(withoutDashReason(trimmed))
      .replace(/^['"]|['"]$/g, "")
      .trim();
    if (stripped) exempt.add(stripped.toLowerCase());
  };

  const splitCommaItems = (text) => {
    const items = [];
    let cur = "";
    let inTick = false;
    let parenDepth = 0;
    for (const ch of text) {
      if (ch === "`") inTick = !inTick;
      else if (!inTick && ch === "(") parenDepth++;
      else if (!inTick && ch === ")" && parenDepth > 0) parenDepth--;
      if (ch === "," && !inTick && parenDepth === 0) {
        items.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) items.push(cur);
    return items;
  };

  for (const line of lines) {
    if (fenceChar) {
      const close = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line);
      if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }
    const open = fenceOpen(line);
    if (open) {
      fenceChar = open[1][0];
      fenceLen = open[1].length;
      inListBlock = false;
      continue;
    }

    const header = /^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*|__)?stale-ref\s+ok(?:\*\*|__)?:(.*)$/i.exec(line);
    if (header) {
      const rest = header[1].trim();
      if (rest) {
        for (const item of splitCommaItems(rest)) addRawItem(item);
        inListBlock = false;
      } else {
        inListBlock = true;
      }
      continue;
    }

    if (inListBlock) {
      const bullet = /^[ \t]*(?:[-*+]|\d+\.)[ \t](.+)$/.exec(line); // addRawItem trims the blanks after the first
      if (bullet) {
        addRawItem(bullet[1]);
      } else if (line.trim() !== "") {
        inListBlock = false;
      }
    }
  }

  return exempt;
}

function isTokenExempt(token, exemptSet) {
  if (!exemptSet.size) return false;
  if (exemptSet.has(token.display.toLowerCase())) return true;
  if (exemptSet.has(token.key.toLowerCase())) return true;
  if (token.kind === "path" && token.uniqueBasename && exemptSet.has(token.uniqueBasename.toLowerCase())) {
    return true;
  }
  return false;
}

/** Build a RegExp matching a versioned-name token on a line. */
function versionMatcher(token) {
  // Treat `-` and whitespace interchangeably in hyphenated names (e.g. `react-doctor@0.9.23` ↔ `React Doctor 0.9.23`).
  const escapedName = escapeRegExp(token.name).replace(/-+/g, "[-\\s]+");
  const escapedVer = escapeRegExp(token.version);
  // Match `<name> v?<version>` or `<name>@v?<version>` (case-insensitive on name).
  return new RegExp(
    `(?<![A-Za-z0-9_/@$])${escapedName}(?:[ \\t]+|@)${token.hasV ? "v" : "v?"}${escapedVer}(?![0-9A-Za-z_-]|\\.\\d)`,
    "i",
  );
}

/** Build a RegExp matching a repo-relative path token (including regex-escaped `\.` / `\/` and optional unique basename). */
function pathMatcher(token) {
  const escapedPath = escapeRegExp(token.path)
    .replace(/\\\./g, "\\\\?\\.")
    .replace(/\//g, "\\\\?\\/");
  const parts = [`(?<![A-Za-z0-9_-])${escapedPath}(?![A-Za-z0-9_./-])`];
  if (token.uniqueBasename) {
    const escapedBase = escapeRegExp(token.uniqueBasename).replace(/\\\./g, "\\\\?\\.");
    parts.push(`(?<![A-Za-z0-9_./-])${escapedBase}(?![A-Za-z0-9_./-])`);
  }
  return new RegExp(parts.join("|"));
}

/** Build a RegExp matching a removed workflow job name on a line. */
function jobMatcher(token) {
  const j = escapeRegExp(token.job);
  const isCompound = /[-_]/.test(token.job);
  if (isCompound) {
    return new RegExp(`(?<![A-Za-z0-9_@/-])${j}(?![A-Za-z0-9_/-])`);
  }
  // Single-word job names (e.g. `email`, `build`, `repo`): require backticks, job/workflow phrasing, or YAML needs/outputs syntax.
  return new RegExp(
    [
      `\`${j}\``,
      `(?<![A-Za-z0-9_@/-])${j}(?![A-Za-z0-9_/-])\\s+(?:CI\\s+)?jobs?\\b`,
      `\\bjobs?\\s+${j}(?![A-Za-z0-9_/-])`,
      `\\bneeds:\\s*(?:\\[[^\\]]*(?<![A-Za-z0-9_-])${j}(?![A-Za-z0-9_-])|${j}(?![A-Za-z0-9_-]))`,
      `\\b(?:needs|outputs)\\.${j}(?![A-Za-z0-9_-])`,
    ].join("|"),
  );
}

function tokenMatcher(token) {
  if (token.kind === "version") return versionMatcher(token);
  if (token.kind === "path") return pathMatcher(token);
  if (token.kind === "job") return jobMatcher(token);
  throw new Error(`unknown token kind: ${token.kind}`);
}

/** Determine whether a basename uniquely identifies `filePath` in the repo at `head`. */
function uniqueBasenameFor(filePath, headFiles, baseFiles) {
  if (!filePath.includes("/")) return null;
  const base = basename(filePath);
  const dot = base.indexOf(".");
  if (dot <= 0) return null;
  const stem = base.slice(0, dot).toLowerCase();
  if (GENERIC_BASENAMES.has(stem)) return null;
  for (const f of headFiles) {
    if (f !== filePath && basename(f) === base) return null;
  }
  for (const f of baseFiles) {
    if (f !== filePath && basename(f) === base) return null;
  }
  return base;
}

/** Fetch live PR body from GitHub REST API so re-running CI after `gh pr edit` sees updated `Stale-ref ok:` lines. */
export async function fetchPullRequestBody({
  repo,
  prNumber,
  token = "",
  apiBase = process.env.GITHUB_API_URL || "https://api.github.com",
  log = () => {},
} = {}) {
  if (!repo || !prNumber) return null;
  const num = String(prNumber).trim();
  if (!/^\d+$/.test(num)) return null;
  let base = apiBase;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const url = `${base}/repos/${repo}/pulls/${num}`;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "angleos-design-check-stale-refs",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      log(`check-stale-refs: could not fetch live PR #${num} body from ${base} (HTTP ${res.status}); falling back to PR_BODY`);
      await res.body?.cancel();
      return null;
    }
    const data = await res.json();
    return typeof data?.body === "string" ? data.body : "";
  } catch (err) {
    log(
      `check-stale-refs: could not fetch live PR #${num} body (${err instanceof Error ? err.message : String(err)}); ` +
        `falling back to PR_BODY`,
    );
    return null;
  }
}

/** Parse `owner/repo` from `git remote get-url origin` when it points to github.com, else `""`. */
export function originGitHubRepo(repoRoot = REPO_ROOT) {
  const url = git(repoRoot, ["remote", "get-url", "origin"], { allowFail: true }).trim();
  if (!url) return "";
  const m = /(?:^|[@/])github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(url);
  return m ? m[1] : "";
}

/** Read an open PR's body for the current branch via `gh` (used only on local/pre-push runs when findings remain
 * after checking commit messages). Never throws if `gh` is unavailable, offline, or unauthenticated. */
export function fetchLocalPullRequestBody({ repoRoot = REPO_ROOT, head = "HEAD", branch = "" } = {}) {
  let resolvedBranch = branch;
  if (!resolvedBranch) {
    if (head === "HEAD") {
      resolvedBranch = git(repoRoot, ["symbolic-ref", "-q", "--short", "HEAD"], { allowFail: true }).trim();
    } else {
      const abbrev = git(repoRoot, ["rev-parse", "--abbrev-ref", head], { allowFail: true }).trim();
      if (abbrev && abbrev !== "HEAD") resolvedBranch = abbrev;
    }
  }
  if (!resolvedBranch) return "";
  const ghRepo = originGitHubRepo(repoRoot);
  if (!ghRepo) return "";
  try {
    const out = execFileSync(
      "gh",
      ["pr", "list", "-R", ghRepo, "--head", resolvedBranch, "--state", "open", "--limit", "1", "--json", "body"],
      { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "pipe"] },
    );
    const prs = JSON.parse(out);
    if (Array.isArray(prs) && typeof prs[0]?.body === "string") return prs[0].body;
    return "";
  } catch {
    return "";
  }
}

/** Collect removed/replaced versioned names, repo-relative paths, and workflow job names from `mergeBase..head`. */
export function collectRemovedTokens({ repoRoot = REPO_ROOT, mergeBase, head = "HEAD", readOptions = {} }) {
  const headFiles = listTreeFiles(repoRoot, head);
  const headFileSet = new Set(headFiles);
  const baseFiles = listTreeFiles(repoRoot, mergeBase);
  const knownPaths = new Set([...baseFiles, ...headFiles]);

  // Collect changed files (including both old and new paths on rename).
  const nameStatusRaw = git(repoRoot, ["diff", "--name-status", "-z", mergeBase, head]);
  const changedFiles = new Set();
  const deletedOrRenamedOldPaths = new Map(); // oldPath -> source label
  if (nameStatusRaw) {
    const parts = nameStatusRaw.split("\0");
    for (let i = 0; i < parts.length; ) {
      const status = parts[i++];
      if (!status) break;
      if (status.startsWith("R") || status.startsWith("C")) {
        const oldPath = parts[i++];
        const newPath = parts[i++];
        if (oldPath) changedFiles.add(oldPath);
        if (newPath) changedFiles.add(newPath);
        if (status.startsWith("R") && oldPath && !DIFF_IGNORE_FILE.test(oldPath)) {
          deletedOrRenamedOldPaths.set(oldPath, `${oldPath} → ${newPath}`);
        }
      } else {
        const p = parts[i++];
        if (p) changedFiles.add(p);
        if (status === "D" && p && !DIFF_IGNORE_FILE.test(p)) {
          deletedOrRenamedOldPaths.set(p, `deleted ${p}`);
        }
      }
    }
  }

  const diffText = git(repoRoot, ["diff", "--unified=0", "--no-renames", mergeBase, head]);
  const diffFiles = parseUnifiedDiff(diffText).filter((d) => d.file && !DIFF_IGNORE_FILE.test(d.file));

  // Read HEAD content of modified files (so we know whether a removed token still appears elsewhere in the same file).
  const modifiedExisting = diffFiles.map((d) => d.file).filter((f) => headFileSet.has(f));
  const modifiedHeadContents = readTreeFiles(repoRoot, head, modifiedExisting, readOptions);

  // Track everything added on `+` lines across the whole diff, so tokens moved across files aren't treated as retired.
  const addedVersionKeys = new Set();
  const addedVersionByName = new Map(); // nameLower -> Set<version>
  const addedPaths = new Set();

  const recordAddedVersion = (tok) => {
    addedVersionKeys.add(tok.key);
    if (!addedVersionByName.has(tok.name)) addedVersionByName.set(tok.name, new Set());
    addedVersionByName.get(tok.name).add(tok.version);
  };

  for (const df of diffFiles) {
    for (const line of df.added) {
      for (const tok of extractVersionTokensFromLine(line)) recordAddedVersion(tok);
      for (const p of extractPathTokensFromLine(line, df.file, knownPaths)) addedPaths.add(p);
    }
    if (PACKAGE_JSON_FILE.test(df.file)) {
      const addedDeps = extractPackageJsonDeps(df.added);
      for (const [pkg, vers] of addedDeps) {
        for (const v of vers) {
          recordAddedVersion({ key: `${pkg} ${v}`, name: pkg, version: v });
          const mm = /^(\d+\.\d+)\./.exec(v);
          if (mm) recordAddedVersion({ key: `${pkg} ${mm[1]}`, name: pkg, version: mm[1] });
        }
      }
    }
  }

  // 1. Versioned names
  const versionTokens = new Map(); // key -> token
  const addVersionToken = (tok, sourceFile, { replaced = false, preferDisplay = false } = {}) => {
    if (addedVersionKeys.has(tok.key)) return;
    const existing = versionTokens.get(tok.key);
    if (existing) {
      existing.removedIn.add(sourceFile);
      existing.replaced = existing.replaced || replaced;
      if (preferDisplay && !existing.hasProseDisplay) {
        existing.display = tok.display;
        existing.hasProseDisplay = true;
      }
      return;
    }
    versionTokens.set(tok.key, {
      kind: "version",
      key: tok.key,
      display: tok.display,
      name: tok.name,
      version: tok.version,
      hasV: Boolean(tok.hasV),
      replaced,
      hasProseDisplay: preferDisplay,
      removedIn: new Set([sourceFile]),
    });
  };

  for (const df of diffFiles) {
    const headText = modifiedHeadContents.get(df.file) ?? "";
    const fileAddedKeys = new Set();
    const fileAddedByName = new Map();
    for (const line of df.added) {
      for (const tok of extractVersionTokensFromLine(line)) {
        fileAddedKeys.add(tok.key);
        if (!fileAddedByName.has(tok.name)) fileAddedByName.set(tok.name, new Set());
        fileAddedByName.get(tok.name).add(tok.version);
      }
    }

    for (const line of df.removed) {
      for (const tok of extractVersionTokensFromLine(line)) {
        if (fileAddedKeys.has(tok.key) || addedVersionKeys.has(tok.key)) continue;
        const newVers = fileAddedByName.get(tok.name) ?? addedVersionByName.get(tok.name);
        const replaced = Boolean(newVers && [...newVers].some((v) => v !== tok.version));
        if (tok.bareInt && !replaced) continue;
        // If not explicitly replaced and still present in the edited file's HEAD, it wasn't removed from the file.
        if (!replaced && headText && versionMatcher(tok).test(headText)) continue;
        addVersionToken(tok, df.file, { replaced, preferDisplay: true });
      }
    }

    if (PACKAGE_JSON_FILE.test(df.file)) {
      const removedDeps = extractPackageJsonDeps(df.removed);
      const addedDeps = extractPackageJsonDeps(df.added);
      for (const [pkg, oldVers] of removedDeps) {
        const newVers = addedDeps.get(pkg) ?? new Set();
        for (const oldVer of oldVers) {
          if (newVers.has(oldVer)) continue;
          const replaced = newVers.size > 0;
          addVersionToken(
            { key: `${pkg} ${oldVer}`, display: `${pkg} ${oldVer}`, name: pkg, version: oldVer, hasV: false },
            df.file,
            { replaced, preferDisplay: false },
          );
          const oldMM = /^(\d+\.\d+)\./.exec(oldVer)?.[1];
          if (oldMM) {
            const newHasSameMM = [...newVers].some((v) => v === oldMM || v.startsWith(`${oldMM}.`));
            if (!newHasSameMM) {
              addVersionToken(
                { key: `${pkg} ${oldMM}`, display: `${pkg} ${oldMM}`, name: pkg, version: oldMM, hasV: false },
                df.file,
                { replaced, preferDisplay: false },
              );
            }
          }
        }
      }
    }
  }

  // 2. Repo-relative paths
  const pathTokens = new Map(); // path -> token
  const addPathToken = (p, sourceLabel, { deleted = false } = {}) => {
    if (addedPaths.has(p)) return;
    const existing = pathTokens.get(p);
    if (existing) {
      existing.removedIn.add(sourceLabel);
      existing.deleted = existing.deleted || deleted;
      return;
    }
    pathTokens.set(p, {
      kind: "path",
      key: p,
      display: p,
      path: p,
      deleted: deleted || !headFileSet.has(p),
      uniqueBasename: uniqueBasenameFor(p, headFiles, baseFiles),
      removedIn: new Set([sourceLabel]),
    });
  };

  for (const [oldPath, label] of deletedOrRenamedOldPaths) {
    addPathToken(oldPath, label, { deleted: true });
  }

  for (const df of diffFiles) {
    const headText = modifiedHeadContents.get(df.file) ?? "";
    const fileAddedPaths = new Set();
    for (const line of df.added) {
      for (const p of extractPathTokensFromLine(line, df.file, knownPaths)) fileAddedPaths.add(p);
    }
    for (const line of df.removed) {
      for (const p of extractPathTokensFromLine(line, df.file, knownPaths)) {
        if (fileAddedPaths.has(p) || addedPaths.has(p)) continue;
        if (p === df.file) continue;
        const candidate = {
          kind: "path",
          key: p,
          display: p,
          path: p,
          deleted: !headFileSet.has(p),
          uniqueBasename: uniqueBasenameFor(p, headFiles, baseFiles),
        };
        if (headText && pathMatcher(candidate).test(headText)) continue;
        addPathToken(p, df.file, { deleted: !headFileSet.has(p) });
      }
    }
  }

  // 3. Workflow job names (removed or renamed under `jobs:` in `.github/workflows/*.yml`)
  const jobTokens = new Map(); // job -> token
  const changedWorkflows = [...changedFiles].filter((f) => WORKFLOW_FILE.test(f));
  if (changedWorkflows.length) {
    const allHeadWorkflows = headFiles.filter((f) => WORKFLOW_FILE.test(f));
    const headWorkflowContents = readTreeFiles(repoRoot, head, allHeadWorkflows, readOptions);
    const baseWorkflowContents = readTreeFiles(repoRoot, mergeBase, changedWorkflows, readOptions);

    const remainingWorkflowJobs = new Map(); // job -> Set<workflowFile>
    for (const [wf, content] of headWorkflowContents) {
      for (const job of extractWorkflowJobs(content)) {
        if (!remainingWorkflowJobs.has(job)) remainingWorkflowJobs.set(job, new Set());
        remainingWorkflowJobs.get(job).add(wf);
      }
    }

    for (const wf of changedWorkflows) {
      const baseJobs = extractWorkflowJobs(baseWorkflowContents.get(wf) ?? "");
      const headJobs = extractWorkflowJobs(headWorkflowContents.get(wf) ?? "");
      for (const job of baseJobs) {
        if (headJobs.has(job)) continue;
        // Skip if another workflow still defines a job with the exact same name (e.g. `publish`, `verdaccio`).
        if (remainingWorkflowJobs.has(job)) continue;
        if (!jobTokens.has(job)) {
          jobTokens.set(job, {
            kind: "job",
            key: job,
            display: job,
            job,
            removedIn: new Set([wf]),
          });
        } else {
          jobTokens.get(job).removedIn.add(wf);
        }
      }
    }
  }

  // Filter tokens that legitimately remain in active non-target code/test files:
  // - Non-deleted paths still referenced by unchanged non-target files (e.g. a shared script still imported by other tests)
  // - Non-replaced removed version mentions still cited in unchanged non-target code files
  const needsCodeCheck = [
    ...[...pathTokens.values()].filter((t) => !t.deleted),
    ...[...versionTokens.values()].filter((t) => !t.replaced),
  ];

  if (needsCodeCheck.length) {
    const nonTargetFiles = headFiles.filter(
      (f) => !isTargetFile(f) && !DIFF_IGNORE_FILE.test(f) && !f.startsWith("kb/"),
    );
    const nonTargetContents = readTreeFiles(repoRoot, head, nonTargetFiles, readOptions);
    for (const tok of needsCodeCheck) {
      const re = tokenMatcher(tok);
      let stillUsedInCode = false;
      for (const [file, content] of nonTargetContents) {
        if (tok.kind === "path" && file === tok.path) continue;
        if (re.test(content)) {
          stillUsedInCode = true;
          break;
        }
      }
      if (stillUsedInCode) {
        if (tok.kind === "path") pathTokens.delete(tok.key);
        else if (tok.kind === "version") versionTokens.delete(tok.key);
      }
    }
  }

  return {
    changedFiles,
    headFiles,
    tokens: [...versionTokens.values(), ...pathTokens.values(), ...jobTokens.values()],
  };
}

/** Run the stale-reference check against `repoRoot` for `base...head`. */
export async function checkStaleRefs({
  repoRoot = REPO_ROOT,
  base,
  head = "HEAD",
  prBody = undefined,
  prBodyEnv = process.env.PR_BODY || "",
  prNumber = "",
  repo = "",
  githubToken = "",
  githubApiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  branch = "",
  force = false,
  readOptions = {},
  fetchLocalPrBody = fetchLocalPullRequestBody,
  log = () => {},
} = {}) {
  if (!force && branch && (branch.startsWith("agentd/train/") || branch.startsWith("release-please--"))) {
    return { skipped: true, reason: `automated branch (${branch})`, tokens: [], findings: [], exempt: new Set() };
  }

  const resolvedBase = base !== undefined ? base : defaultBase(repoRoot);
  if (!resolvedBase) {
    throw new Error("could not resolve base ref (pass --base <ref>)");
  }
  const baseSha = verifyCommitRef(repoRoot, resolvedBase, "base");
  const headSha = verifyCommitRef(repoRoot, head, "head");
  const mergeBase = git(repoRoot, ["merge-base", baseSha, headSha], { allowFail: true }).trim();
  if (!mergeBase) {
    throw new Error(`no merge-base between ${resolvedBase} and ${head}`);
  }
  if (mergeBase === headSha) {
    return { skipped: false, tokens: [], findings: [], exempt: new Set() };
  }

  const { changedFiles, headFiles, tokens } = collectRemovedTokens({ repoRoot, mergeBase, head: headSha, readOptions });
  if (!tokens.length) {
    return { skipped: false, tokens: [], findings: [], exempt: new Set() };
  }

  const targetFiles = headFiles.filter((f) => isTargetFile(f) && !changedFiles.has(f)).sort();
  const targetContents = readTreeFiles(repoRoot, headSha, targetFiles, readOptions);
  const compiled = tokens.map((t) => ({ token: t, re: tokenMatcher(t) }));

  const rawFindings = [];
  for (const file of targetFiles) {
    const content = targetContents.get(file);
    if (!content) continue;
    const lines = scannableLines(file, content);
    for (const [lineNo, text] of lines) {
      for (const { token, re } of compiled) {
        if (token.kind === "path" && file === token.path) continue;
        if (re.test(text)) {
          rawFindings.push({
            file,
            line: lineNo,
            kind: token.kind,
            token: token.display,
            tokenObj: token,
            removedIn: [...token.removedIn].sort(),
          });
        }
      }
    }
  }

  if (!rawFindings.length) {
    return { skipped: false, tokens, findings: [], exempt: new Set() };
  }

  const exempt = new Set();
  const addExemptionsFrom = (text) => {
    for (const item of parseStaleRefExemptions(text)) exempt.add(item);
  };

  if (prBody !== undefined) {
    addExemptionsFrom(prBody);
  } else if (prNumber) {
    const liveBody = await fetchPullRequestBody({ repo, prNumber, token: githubToken, apiBase: githubApiUrl, log });
    addExemptionsFrom(liveBody !== null ? liveBody : prBodyEnv);
  } else if (prBodyEnv) {
    addExemptionsFrom(prBodyEnv);
  } else {
    // Local / pre-push run (no PR_NUMBER or PR_BODY): honor Stale-ref ok: from branch commit messages first,
    // and fall back to the open PR body via `gh` only when findings still remain.
    const commitMsgs = git(repoRoot, ["log", "--format=%B", `${mergeBase}..${headSha}`], { allowFail: true });
    addExemptionsFrom(commitMsgs);
    if (rawFindings.some((f) => !isTokenExempt(f.tokenObj, exempt))) {
      addExemptionsFrom(fetchLocalPrBody({ repoRoot, head, branch }));
    }
  }

  const findings = rawFindings
    .filter((f) => !isTokenExempt(f.tokenObj, exempt))
    .map(({ tokenObj: _tokenObj, ...f }) => f);

  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.token.localeCompare(b.token));
  return { skipped: false, tokens, findings, exempt };
}

function formatSourceList(items, max = 3) {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} (+${items.length - max} more)` : shown;
}

/** Format findings as `<file>:<line>: ...` strings. */
export function formatFindings(findings) {
  return findings.map(
    (f) => `${f.file}:${f.line}: stale ${f.kind} reference \`${f.token}\` (removed in ${formatSourceList(f.removedIn)})`,
  );
}

/** Parse CLI arguments, failing loudly on any unknown flag or missing value. */
export function parseArgs(argv) {
  const opts = {
    repoRoot: REPO_ROOT,
    base: undefined,
    head: "HEAD",
    prBody: undefined,
    prBodyFile: undefined,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--force") {
      opts.force = true;
    } else if (arg === "--repo" || arg === "--base" || arg === "--head" || arg === "--pr-body" || arg === "--pr-body-file") {
      if (i + 1 >= argv.length) throw new Error(`missing value for ${arg}`);
      const val = argv[++i];
      if (arg === "--repo") opts.repoRoot = resolve(val);
      else if (arg === "--base") opts.base = val;
      else if (arg === "--head") opts.head = val;
      else if (arg === "--pr-body") opts.prBody = val;
      else if (arg === "--pr-body-file") opts.prBodyFile = resolve(val);
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (opts.prBody !== undefined && opts.prBodyFile !== undefined) {
    throw new Error("cannot pass both --pr-body and --pr-body-file");
  }
  return opts;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const prBody = opts.prBodyFile !== undefined ? readFileSync(opts.prBodyFile, "utf8") : opts.prBody;
    const res = await checkStaleRefs({
      repoRoot: opts.repoRoot,
      base: opts.base,
      head: opts.head,
      prBody,
      prNumber: process.env.PR_NUMBER || "",
      repo: process.env.GITHUB_REPOSITORY || "",
      githubToken: process.env.GITHUB_TOKEN || "",
      githubApiUrl: process.env.GITHUB_API_URL || "https://api.github.com",
      branch: process.env.GITHUB_HEAD_REF || "",
      force: opts.force,
      log: (msg) => process.stderr.write(`${msg}\n`),
    });
    if (res.skipped) {
      console.log(`check-stale-refs: skipped (${res.reason})`);
      process.exitCode = 0;
    } else if (res.findings.length) {
      console.log(formatFindings(res.findings).join("\n"));
      process.stderr.write(
        "\nUpdate the surviving references above, or list intentional exceptions under `Stale-ref ok: <token>` in the PR body (or in a branch commit message for local pre-push).\n",
      );
      process.exitCode = 1;
    } else {
      console.log("check-stale-refs: ok");
      process.exitCode = 0;
    }
  } catch (err) {
    process.stderr.write(`check-stale-refs: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 2;
  }
}
