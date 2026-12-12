// UI coverage (design#89): how much of an app's markup is @angleos/ui. Every element of its .tsx, .jsx and .astro files
// is resolved through its import into a bucket, `ui`, `raw`, `shadow` or `bypass`, or left out as neutral (icons,
// framework glue, the app's own components, what `raw-element` allows, the exceptions file). Coverage is
// ui / (ui + raw + shadow + bypass); the committed baseline makes it a ratchet: a run fails when an app drops below it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { collectSourceFiles } from "./files.js";
import { ADVISORY_EXTENSIONS, rawElementAllowed, suggestion } from "./layout.js";
import { type ImportBinding, type MarkupElement, loadTs, parseElements, parseImports } from "./markup.js";

export const COVERAGE_BUCKETS = ["ui", "raw", "shadow", "bypass"] as const;
export type CoverageBucket = (typeof COVERAGE_BUCKETS)[number];
export type CoverageCounts = Record<CoverageBucket, number>;

export type CoverageElement = {
  bucket: CoverageBucket;
  /** The tag as written: `div`, `Button`, `DialogPrimitive.Root`. */
  tag: string;
  line: number;
  /** The module the tag comes from, when imported. */
  from?: string;
};

export type CoverageException = {
  /** Files it covers, relative to the app's root: `src/components/terminal/**`, `src/app/dev/**`. */
  glob: string;
  /** Why these elements stay outside @angleos/ui. Required. */
  reason: string;
  /** Only these tags in the matched files (`["div"]` for an xterm host node); every element when absent. */
  tags?: string[];
};

export type ClassifyOptions = {
  /** Component names @angleos/ui exports (defaults to this package's), for `shadow`. */
  uiExports?: ReadonlySet<string>;
  /** Packages whose components are primitives @angleos/ui wraps (defaults to {@link BYPASS_MODULES}). */
  bypassModules?: readonly string[];
};

/** Primitives @angleos/ui wraps: imported directly, they bypass it. A `/`-ended entry is a scope. */
export const BYPASS_MODULES = ["radix-ui", "@radix-ui/", "cmdk", "sonner", "vaul"] as const;

/** The coverage report's file names, in each app's root. */
export const COVERAGE_EXCEPTIONS_FILE = "ui-coverage.exceptions.json";
export const COVERAGE_BASELINE_FILE = "ui-coverage.baseline.json";

// Never app markup: tests, fixtures, dependencies, build output and static files.
const IGNORE_DIRS = [
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".git",
  ".expo",
  ".astro",
  ".turbo",
  "storybook-static",
  "coverage",
  "e2e",
  "__tests__",
  "__mocks__",
  "test",
  "tests",
  "fixtures",
  "vendor",
  "public",
  "scripts",
];
const GENERATED = /@generated|DO NOT EDIT/;

// React Native's own components are its raw elements, except the status bar, which draws nothing of the app's.
const NATIVE_NEUTRAL = new Set(["StatusBar"]);

const isUiModule = (from: string) => from === "@angleos/ui" || from.startsWith("@angleos/ui/");
// The app's own modules: relative paths and the usual source aliases (`@/`, `~/`, `#`), never a package.
const isAppModule = (from: string) => /^(?:\.|\/|~\/|@\/|#)/.test(from);
const inModules = (from: string, modules: readonly string[]) =>
  modules.some((m) => (m.endsWith("/") ? from.startsWith(m) : from === m || from.startsWith(`${m}/`)));

let defaultUiExports: Set<string> | undefined;
let defaultNativeExports: Set<string> | undefined;

/**
 * The component names this package's entry points export (`.`, `/marketing`, `/docs`, `/ai`), read from their built
 * `.d.ts` export lists without a type checker (which would load React's and Radix's types).
 */
export function uiExportNames(): Set<string> {
  defaultUiExports ??= exportedComponents([
    "../index.d.ts",
    "../marketing/index.d.ts",
    "../docs/index.d.ts",
    "../ai/index.d.ts",
  ]);
  return defaultUiExports;
}

/** The component names the React Native build exports (`react-native` condition, design#78): a subset of the web's. */
export function nativeExportNames(): Set<string> {
  defaultNativeExports ??= exportedComponents(["../native/index.d.ts"]);
  return defaultNativeExports;
}

function exportedComponents(entries: string[]): Set<string> {
  const ts = loadTs();
  const names = new Set<string>();
  const seen = new Set<string>();
  const read = (path: string) => {
    if (seen.has(path) || !existsSync(path)) return;
    seen.add(path);
    const sf = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, false);
    for (const st of sf.statements) {
      if (ts.isExportDeclaration(st) && !st.isTypeOnly) {
        if (st.exportClause && ts.isNamedExports(st.exportClause)) {
          for (const el of st.exportClause.elements) if (!el.isTypeOnly) names.add(el.name.text);
        } else if (!st.exportClause && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
          read(join(dirname(path), st.moduleSpecifier.text.replace(/\.js$/, ".d.ts")));
        }
      } else if (
        (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isVariableStatement(st)) &&
        st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      ) {
        if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) names.add(d.name.getText(sf));
        else if (st.name) names.add(st.name.text);
      }
    }
  };
  for (const entry of entries) read(fileURLToPath(new URL(entry, import.meta.url)));
  return new Set([...names].filter((n) => /^[A-Z]/.test(n)));
}

/**
 * Sorts one file's elements into buckets, leaving out the neutral ones. `ui`: imported from @angleos/ui or a subpath.
 * `raw`: a platform element (`div`, `motion.div`, React Native's `View`) that `raw-element` doesn't allow. `shadow`: one
 * of the app's own components with an @angleos/ui component's name. `bypass`: a primitive imported from a package
 * @angleos/ui wraps (radix-ui, cmdk, sonner, vaul).
 */
export function classifyElements(source: string, file: string, options: ClassifyOptions = {}): CoverageElement[] {
  const imports = parseImports(source, file);
  const out: CoverageElement[] = [];
  for (const el of parseElements(source, file)) {
    const bucket = elementBucket(el, imports, options);
    if (!bucket) continue;
    const root = el.name.split(".")[0] ?? el.name;
    const from = imports.get(root)?.from;
    out.push({ bucket, tag: el.name, line: el.line, ...(from ? { from } : {}) });
  }
  return out;
}

/** One element's bucket, given its file's imports ({@link parseImports}); undefined when it isn't counted. */
export function elementBucket(
  el: MarkupElement,
  imports: ReadonlyMap<string, ImportBinding>,
  options: ClassifyOptions = {},
): CoverageBucket | undefined {
  const uiExports = options.uiExports ?? uiExportNames();
  const bypass = options.bypassModules ?? BYPASS_MODULES;
  if (el.intrinsic) return rawElementAllowed(el) ? undefined : "raw";
  const [root = el.name, ...members] = el.name.split(".");
  const binding = imports.get(root);
  if (binding && isUiModule(binding.from)) return "ui";
  // `motion.div`, `styled.span`: a platform element under another name.
  const last = members[members.length - 1];
  if (last && /^[a-z][a-z0-9]*$/.test(last)) return rawElementAllowed(el) ? undefined : "raw";
  if (!binding) return members.length === 0 && uiExports.has(root) ? "shadow" : undefined;
  if (binding.from === "react-native") return NATIVE_NEUTRAL.has(binding.imported) ? undefined : "raw";
  if (inModules(binding.from, bypass)) return "bypass";
  if (isAppModule(binding.from)) {
    const name = binding.imported === "default" || binding.imported === "*" ? root : binding.imported;
    if (members.length === 0 && uiExports.has(name)) return "shadow";
  }
  return undefined;
}

export const emptyCounts = (): CoverageCounts => ({ ui: 0, raw: 0, shadow: 0, bypass: 0 });
const total = (c: CoverageCounts) => c.ui + c.raw + c.shadow + c.bypass;
/** ui / (ui + raw + shadow + bypass), as a percentage; 100 when nothing is counted. */
export const coverageOf = (c: CoverageCounts): number => (total(c) === 0 ? 100 : (c.ui / total(c)) * 100);
/** A percentage to the 0.1 point the baseline is kept at. */
export const roundCoverage = (n: number): number => Math.round(n * 10) / 10;

/** Whether a POSIX path matches a glob: `**` any directories, `*` and `?` within one segment, `{a,b}` either. */
export function matchesGlob(path: string, glob: string): boolean {
  let re = "";
  let braces = 0;
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i] as string;
    if (ch === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      re += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (ch === "*") re += "[^/]*";
    else if (ch === "?") re += "[^/]";
    else if (ch === "{") {
      braces += 1;
      re += "(?:";
    } else if (ch === "}" && braces > 0) {
      braces -= 1;
      re += ")";
    } else if (ch === "," && braces > 0) re += "|";
    else re += ch.replace(/[.+^$()|[\]\\{}]/g, "\\$&");
  }
  return new RegExp(`^${re}$`).test(path);
}

/** Reads and checks an app's exceptions file: an array of `{ glob, reason, tags? }`, each with a reason. */
export function readExceptions(root: string): CoverageException[] {
  const path = join(root, COVERAGE_EXCEPTIONS_FILE);
  if (!existsSync(path)) return [];
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(data)) throw new Error(`${path}: expected an array of { "glob", "reason" } entries.`);
  return data.map((e: unknown, i) => {
    const entry = e as Partial<CoverageException> | null;
    if (typeof entry?.glob !== "string" || !entry.glob.trim())
      throw new Error(`${path}: entry ${i + 1} has no "glob".`);
    if (typeof entry.reason !== "string" || !entry.reason.trim())
      throw new Error(`${path}: entry ${i + 1} (${entry.glob}) has no "reason". Say why it stays outside @angleos/ui.`);
    if (entry.tags !== undefined && !(Array.isArray(entry.tags) && entry.tags.every((t) => typeof t === "string")))
      throw new Error(`${path}: entry ${i + 1} (${entry.glob}): "tags" must be an array of tag names.`);
    return { glob: entry.glob, reason: entry.reason, ...(entry.tags ? { tags: entry.tags } : {}) };
  });
}

/** The app's committed baseline (a percentage), or undefined when it has none yet. */
export function readBaseline(root: string): number | undefined {
  const path = join(root, COVERAGE_BASELINE_FILE);
  if (!existsSync(path)) return undefined;
  const data = JSON.parse(readFileSync(path, "utf8")) as { coverage?: unknown };
  if (typeof data.coverage !== "number") throw new Error(`${path}: expected { "coverage": <percentage> }.`);
  return data.coverage;
}

export function writeBaseline(root: string, coverage: number): void {
  writeFileSync(join(root, COVERAGE_BASELINE_FILE), `${JSON.stringify({ coverage: roundCoverage(coverage) }, null, 2)}\n`);
}

export type FileCoverage = { file: string; counts: CoverageCounts; elements: CoverageElement[] };
export type DirectoryCoverage = { dir: string; coverage: number; counts: CoverageCounts; files: number };
export type UiVersion = {
  /** The `@angleos/ui` range in the app's package.json, when it depends on it. */
  declared?: string;
  /** The newest release this run knows of. */
  latest: string;
  /** Whether the declared range reaches `latest`; undefined for a range this can't read (`file:`, `workspace:`). */
  current?: boolean;
};

export type AppCoverage = {
  name: string;
  root: string;
  coverage: number;
  counts: CoverageCounts;
  /** Files with counted elements, and those of them with no `raw`, `shadow` or `bypass`. */
  files: { counted: number; clean: number };
  directories: DirectoryCoverage[];
  /** Every scanned file with counted elements, busiest in `raw` first. */
  fileCoverage: FileCoverage[];
  exceptions: (CoverageException & { matched: number })[];
  baseline?: number;
  /** `dropped` fails the run: coverage below the baseline at 0.1 point. */
  status: "new" | "held" | "raised" | "dropped";
  ui: UiVersion;
};

export type MeasureOptions = ClassifyOptions & {
  /** Path segments a directory row keeps (defaults to 3: `src/components/chat`). */
  depth?: number;
  /** The release `ui.latest` compares against (defaults to this package's version). */
  latest?: string;
};

const packageVersion = (): string =>
  (JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8")) as { version: string }).version;

const parseVersion = (v: string) => v.match(/(\d+)\.(\d+)\.(\d+)/)?.slice(1, 4).map(Number) as [number, number, number] | undefined;

/** Whether a caret, tilde, exact or `>=` range admits `version`; undefined for anything else. */
export function rangeAdmits(range: string, version: string): boolean | undefined {
  const m = range.trim().match(/^(\^|~|>=|=)?v?(\d+\.\d+\.\d+)$/);
  const want = parseVersion(version);
  const base = m && parseVersion(m[2] ?? "");
  if (!m || !want || !base) return undefined;
  const cmp = want[0] - base[0] || want[1] - base[1] || want[2] - base[2];
  if (cmp < 0) return false;
  switch (m[1]) {
    case ">=":
      return true;
    case "~":
      return want[0] === base[0] && want[1] === base[1];
    case "^":
      return base[0] > 0 ? want[0] === base[0] : base[1] > 0 ? want[1] === base[1] : want[2] === base[2];
    default:
      return cmp === 0;
  }
}

function readPackage(root: string): { name?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> } {
  const path = join(root, "package.json");
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

/** Measures one app: every .tsx, .jsx and .astro file under `root`, outside tests, stories, fixtures and build output. */
export function measureAppCoverage(root: string, options: MeasureOptions = {}): AppCoverage {
  const exceptions = readExceptions(root).map((e) => ({ ...e, matched: 0 }));
  const baseline = readBaseline(root);
  const pkg = readPackage(root);
  const depth = options.depth ?? 3;

  const fileCoverage: FileCoverage[] = [];
  for (const file of collectSourceFiles(root, { extensions: ADVISORY_EXTENSIONS, ignoreDirs: IGNORE_DIRS })) {
    const source = readFileSync(join(root, file), "utf8");
    if (GENERATED.test(source.split("\n", 5).join("\n"))) continue;
    const rules = exceptions.filter((e) => matchesGlob(file, e.glob));
    const elements = classifyElements(source, file, options).filter((el) => {
      const rule = rules.find((e) => !e.tags || e.tags.includes(el.tag));
      if (rule) rule.matched += 1;
      return !rule;
    });
    if (elements.length === 0) continue;
    const counts = emptyCounts();
    for (const el of elements) counts[el.bucket] += 1;
    fileCoverage.push({ file, counts, elements });
  }
  fileCoverage.sort((a, b) => b.counts.raw - a.counts.raw || a.file.localeCompare(b.file));

  const counts = emptyCounts();
  const dirs = new Map<string, DirectoryCoverage>();
  for (const f of fileCoverage) {
    const dir = posix.dirname(f.file).split("/").slice(0, depth).join("/");
    const row = dirs.get(dir) ?? { dir, coverage: 0, counts: emptyCounts(), files: 0 };
    dirs.set(dir, row);
    row.files += 1;
    for (const b of COVERAGE_BUCKETS) {
      counts[b] += f.counts[b];
      row.counts[b] += f.counts[b];
    }
  }
  for (const row of dirs.values()) row.coverage = coverageOf(row.counts);

  const coverage = coverageOf(counts);
  const rounded = roundCoverage(coverage);
  const kept = baseline === undefined ? undefined : roundCoverage(baseline);
  const status = kept === undefined ? "new" : rounded < kept ? "dropped" : rounded > kept ? "raised" : "held";
  const latest = options.latest ?? packageVersion();
  const declared = pkg.dependencies?.["@angleos/ui"] ?? pkg.devDependencies?.["@angleos/ui"];
  const current = declared === undefined ? undefined : rangeAdmits(declared, latest);

  return {
    name: pkg.name ?? basename(resolve(root)),
    root,
    coverage,
    counts,
    files: { counted: fileCoverage.length, clean: fileCoverage.filter((f) => total(f.counts) === f.counts.ui).length },
    directories: [...dirs.values()].sort((a, b) => a.dir.localeCompare(b.dir)),
    fileCoverage,
    exceptions,
    ...(baseline !== undefined ? { baseline } : {}),
    status,
    ui: { ...(declared ? { declared } : {}), latest, ...(current !== undefined ? { current } : {}) },
  };
}

/** The lines each file of a unified diff (`git diff --unified=0`) adds, by its new path. */
export function parseAddedLines(diff: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  let lines: Set<number> | undefined;
  for (const line of diff.split("\n")) {
    const file = line.match(/^\+\+\+ (?:b\/)?(.+)$/);
    if (file) {
      lines = file[1] === "/dev/null" ? undefined : (out.get(file[1] ?? "") ?? new Set());
      if (lines) out.set(file[1] ?? "", lines);
      continue;
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (hunk && lines) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      for (let n = start; n < start + count; n += 1) lines.add(n);
    }
  }
  return out;
}

export type NewElement = CoverageElement & { file: string };

/** The `raw`, `shadow` and `bypass` elements on added lines (`added` from {@link parseAddedLines}, paths as the app's). */
export function newElements(app: AppCoverage, added: ReadonlyMap<string, ReadonlySet<number>>): NewElement[] {
  return app.fileCoverage.flatMap((f) =>
    f.elements.filter((el) => el.bucket !== "ui" && added.get(f.file)?.has(el.line)).map((el) => ({ ...el, file: f.file })),
  );
}

/** The report's JSON (`ui-coverage.json`): per app, its totals, directories and the 25 files with the most `raw`. */
export function coverageJson(apps: readonly AppCoverage[], added?: ReadonlyMap<AppCoverage, NewElement[]>) {
  return {
    tool: "@angleos/ui coverage",
    apps: apps.map((a) => ({
      name: a.name,
      root: a.root,
      coverage: roundCoverage(a.coverage),
      baseline: a.baseline ?? null,
      status: a.status,
      counts: a.counts,
      files: a.files,
      ui: a.ui,
      directories: a.directories.map((d) => ({ ...d, coverage: roundCoverage(d.coverage) })),
      topFiles: a.fileCoverage.slice(0, 25).map((f) => ({ file: f.file, coverage: roundCoverage(coverageOf(f.counts)), counts: f.counts })),
      exceptions: a.exceptions,
      ...(added ? { new: (added.get(a) ?? []).map(({ file, line, tag, bucket, from }) => ({ file, line, tag, bucket, ...(from ? { from } : {}) })) } : {}),
    })),
  };
}

const pct = (n: number) => `${roundCoverage(n).toFixed(1)}%`;
const num = (n: number) => n.toLocaleString("en-US");

function statusCell(a: AppCoverage): string {
  const rounded = roundCoverage(a.coverage);
  if (a.baseline === undefined) return "no baseline yet";
  if (a.status === "dropped") return `**dropped ${(a.baseline - rounded).toFixed(1)} below ${a.baseline.toFixed(1)}%**`;
  if (a.status === "raised") return `up from ${a.baseline.toFixed(1)}%: run \`--update\``;
  return `holds at ${a.baseline.toFixed(1)}%`;
}

function versionCell(ui: UiVersion): string {
  if (!ui.declared) return "not a dependency";
  if (ui.current === undefined) return `\`${ui.declared}\``;
  return ui.current ? `\`${ui.declared}\`` : `\`${ui.declared}\`, behind ${ui.latest}`;
}

/** What to use instead of a `raw`, `shadow` or `bypass` element. */
export function replacementFor(el: CoverageElement): string {
  if (el.bucket === "shadow") return `\`${el.tag}\` from @angleos/ui`;
  if (el.bucket === "bypass") return "the @angleos/ui component that wraps it";
  if (el.from === "react-native") return "the @angleos/ui component, from its React Native build (design#78)";
  return suggestion(el.tag.split(".").pop() ?? el.tag);
}

/** The new `raw`, `shadow` and `bypass` elements as Markdown, for a pull request comment. */
export function formatNewElements(apps: readonly AppCoverage[], added: ReadonlyMap<AppCoverage, NewElement[]>, limit = 50): string {
  const all = apps.flatMap((a) => (added.get(a) ?? []).map((el) => ({ ...el, app: a })));
  const out = ["### UI coverage: new elements outside @angleos/ui", ""];
  if (all.length === 0) return [...out, "None in the changed lines.", ""].join("\n");
  out.push(
    `${num(all.length)} in the changed lines. They don't fail the build; coverage does, when it drops below the baseline.`,
    "",
    "| File | Element | Bucket | Use |",
    "|---|---|---|---|",
  );
  for (const el of all.slice(0, limit)) {
    const file = apps.length > 1 ? posix.join(el.app.root, el.file) : el.file;
    out.push(`| \`${file}:${el.line}\` | \`<${el.tag}>\` | ${el.bucket} | ${replacementFor(el)} |`);
  }
  if (all.length > limit) out.push("", `And ${num(all.length - limit)} more in \`ui-coverage.json\`.`);
  return [...out, ""].join("\n");
}

const countsCells = (c: CoverageCounts) => COVERAGE_BUCKETS.map((b) => num(c[b])).join(" | ");

/** The report as Markdown, for `$GITHUB_STEP_SUMMARY`: a row per app, then each app's directories, files and exceptions. */
export function formatCoverageSummary(apps: readonly AppCoverage[], added?: ReadonlyMap<AppCoverage, NewElement[]>): string {
  const out = [
    "## UI coverage",
    "",
    "Coverage is `ui / (ui + raw + shadow + bypass)`: `raw` is a platform element (`div`, React Native's `View`), " +
      "`shadow` an app component named like an @angleos/ui one, `bypass` a primitive imported from a package @angleos/ui " +
      "wraps. Icons, framework components, the app's own components and its exceptions file aren't counted.",
    "",
    "| App | Coverage | Baseline | ui | raw | shadow | bypass | Clean files | @angleos/ui |",
    "|---|---:|---|---:|---:|---:|---:|---:|---|",
  ];
  for (const a of apps) {
    out.push(
      `| ${a.name} | ${pct(a.coverage)} | ${statusCell(a)} | ${countsCells(a.counts)} | ${num(a.files.clean)} of ${num(a.files.counted)} | ${versionCell(a.ui)} |`,
    );
  }
  for (const a of apps) {
    out.push(
      "",
      `<details><summary>${a.name}: ${a.directories.length} directories</summary>`,
      "",
      "| Directory | Coverage | ui | raw | shadow | bypass | Files |",
      "|---|---:|---:|---:|---:|---:|---:|",
    );
    for (const d of a.directories) out.push(`| \`${d.dir}\` | ${pct(d.coverage)} | ${countsCells(d.counts)} | ${num(d.files)} |`);
    out.push("", "</details>");
    const top = a.fileCoverage.filter((f) => f.counts.raw > 0).slice(0, 25);
    if (top.length) {
      out.push(
        "",
        `<details><summary>${a.name}: the ${top.length} files with the most raw elements</summary>`,
        "",
        "| File | Coverage | ui | raw | shadow | bypass |",
        "|---|---:|---:|---:|---:|---:|",
      );
      for (const f of top) out.push(`| \`${f.file}\` | ${pct(coverageOf(f.counts))} | ${countsCells(f.counts)} |`);
      out.push("", "</details>");
    }
    if (a.exceptions.length) {
      out.push("", `<details><summary>${a.name}: ${a.exceptions.length} exceptions</summary>`, "", "| Glob | Tags | Elements | Reason |", "|---|---|---:|---|");
      for (const e of a.exceptions)
        out.push(`| \`${e.glob}\` | ${e.tags?.map((t) => `\`${t}\``).join(", ") ?? "all"} | ${e.matched ? num(e.matched) : "none: remove it?"} | ${e.reason} |`);
      out.push("", "</details>");
    }
  }
  if (added) out.push("", formatNewElements(apps, added).trimEnd());
  return [...out, ""].join("\n");
}
