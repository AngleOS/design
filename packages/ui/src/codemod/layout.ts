// `angleos-ui codemod layout` (design#77): moves an app's hand-written flex and grid boxes onto the layout layer
// (VStack, HStack, Wrap, Stack, Grid) and its `@/components/shell/*` imports onto @angleos/ui. It converts only what
// maps exactly or onto the nearest step of the spacing scale, reports each snap, and leaves the rest alone and listed.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type ImportDeclaration,
  type JsxOpeningElement,
  type JsxSelfClosingElement,
  Node,
  Project,
  SyntaxKind,
  ts,
} from "ts-morph";
import { collectSourceFiles } from "../checks/files.js";
import { baseUtility } from "../checks/layout.js";
import { breakpoints, type Breakpoint, type Space, space } from "../lib/space.js";

type Component = "VStack" | "HStack" | "Wrap" | "Stack" | "Grid";

export type LayoutConversion = { line: number; from: string; to: string };
export type LayoutSnap = { line: number; token: string; to: Space; fromPx: number; toPx: number };
export type LayoutSkip = { line: number; reason: string; snippet: string };
export type ImportMove = { line: number; from: string; names: string[] };

export type LayoutCodemodResult = {
  file: string;
  /** The file's new text; the same as its input when nothing changed. */
  output: string;
  changed: boolean;
  conversions: LayoutConversion[];
  snaps: LayoutSnap[];
  skipped: LayoutSkip[];
  imports: ImportMove[];
};

export type LayoutCodemodOptions = {
  /** The names @angleos/ui exports (defaults to this package's own), for the `@/components/shell/*` rewrite. */
  uiExports?: ReadonlySet<string>;
};

const LAYOUT_TAGS = new Set([
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "ul",
  "ol",
  "li",
  "dl",
  "form",
  "fieldset",
  "figure",
]);
const SHELL_PREFIX = "@/components/shell/";

// Tailwind's spacing step (×4 px) for each step of the scale.
const STEPS: [number, Space][] = [
  [0, "none"],
  [1, "2xs"],
  [2, "xs"],
  [3, "sm"],
  [4, "md"],
  [6, "lg"],
  [8, "xl"],
  [12, "2xl"],
  [16, "3xl"],
];

/**
 * The scale step for a Tailwind spacing value (`4`, `0.5`, `px`, `[10px]`, `[1.5rem]`), snapped to the nearest step
 * when off the scale. `undefined` for anything else (`[var(--gap)]`).
 */
export function spaceForTailwind(value: string): { space: Space; snapped: boolean; px: number } | undefined {
  const arbitrary = value.match(/^\[(\d+(?:\.\d+)?)(px|rem)\]$/);
  const n = arbitrary
    ? (Number(arbitrary[1]) * (arbitrary[2] === "rem" ? 16 : 1)) / 4
    : value === "px"
      ? 0.25
      : /^\d+(?:\.\d+)?$/.test(value)
        ? Number(value)
        : undefined;
  if (n === undefined) return undefined;
  const exact = STEPS.find(([step]) => step === n);
  if (exact) return { space: exact[1], snapped: false, px: n * 4 };
  // Nearest step; a tie goes to the larger one, and a gap that was there never snaps to none.
  let best: [number, Space] = STEPS[1] as [number, Space];
  for (const step of STEPS.slice(1)) if (Math.abs(step[0] - n) <= Math.abs(best[0] - n)) best = step;
  return { space: best[1], snapped: true, px: n * 4 };
}

const pxOf = (s: Space) => Number.parseFloat(space[s]) * (space[s].endsWith("rem") ? 16 : 1);

type Responsive<T> = Partial<Record<Breakpoint, T>>;

type Plan =
  | { kind: "convert"; component: Component; props: string[]; leftover: string[]; snaps: Omit<LayoutSnap, "line">[] }
  | { kind: "skip"; reason: string };

const ALIGN = new Set(["start", "center", "end", "stretch", "baseline"]);
const JUSTIFY = new Set(["start", "center", "end", "between", "around", "evenly"]);
const JUSTIFY_ITEMS = new Set(["start", "center", "end", "stretch"]);

function formatResponsive<T extends string | number>(name: string, value: Responsive<T>): string {
  const keys = breakpoints.filter((b) => value[b] !== undefined);
  const lit = (v: T) => (typeof v === "number" ? String(v) : `"${v}"`);
  if (keys.length === 1 && keys[0] === "base") {
    const v = value.base as T;
    return typeof v === "number" ? `${name}={${v}}` : `${name}="${v}"`;
  }
  return `${name}={{ ${keys.map((b) => `${b}: ${lit(value[b] as T)}`).join(", ")} }}`;
}

/** Works out the layout component and props for a box's classes, or why it can't. `undefined`: not a flex/grid box. */
export function planLayout(classes: readonly string[]): Plan | undefined {
  let display: "flex" | "grid" | undefined;
  let wrap = false;
  const direction: Responsive<"row" | "column"> = {};
  const gap: Responsive<Space> = {};
  const padding: Responsive<Space> = {};
  const paddingX: Responsive<Space> = {};
  const paddingY: Responsive<Space> = {};
  const columns: Responsive<number> = {};
  let align: string | undefined;
  let justify: string | undefined;
  let justifyItems: string | undefined;
  let gridOnly: string | undefined;
  const leftover: string[] = [];
  const snaps: Omit<LayoutSnap, "line">[] = [];
  let problem: string | undefined;
  let responsiveDisplay: string | undefined;
  let inline: string | undefined;

  const set = <T>(target: Responsive<T>, bp: Breakpoint, value: T, token: string) => {
    if (target[bp] !== undefined) problem ??= `conflicting classes (${token})`;
    target[bp] = value;
  };

  for (const token of classes) {
    const m = token.match(/^(?:(sm|md|lg|xl):)?([^:]+)$/);
    const bp = (m?.[1] ?? "base") as Breakpoint;
    const u = m?.[2] ?? token.slice(token.lastIndexOf(":") + 1);
    const layoutish =
      /^(?:flex|grid|inline-flex|inline-grid|flex-(?:row|col|wrap|nowrap).*|gap-.+|p[xy]?-.+|items-.+|justify-.+|grid-cols-.+|grid-rows-.+|grid-flow-.+|auto-(?:cols|rows)-.+)$/.test(
        u.replace(/^!|!$/g, ""),
      );
    if (!m || /^!|!$/.test(u)) {
      if (layoutish) problem ??= `a variant or "!" on a layout class (${token})`;
      else leftover.push(token);
      continue;
    }
    const spacing = u.match(/^(gap|p|px|py)-(.+)$/);
    if (u === "flex" || u === "grid") {
      if (bp !== "base") responsiveDisplay ??= token;
      else display = u;
    } else if (u === "inline-flex" || u === "inline-grid") {
      inline ??= token;
    } else if (u === "flex-col" || u === "flex-row") {
      set(direction, bp, u === "flex-col" ? "column" : "row", token);
    } else if (u === "flex-wrap" && bp === "base") {
      wrap = true;
    } else if (/^flex-(?:row|col|wrap|nowrap)/.test(u)) {
      problem ??= `no matching prop (${token})`;
    } else if (/^gap-[xy]-/.test(u)) {
      problem ??= `no prop for gap-x or gap-y (${token})`;
    } else if (spacing) {
      const step = spaceForTailwind(spacing[2] ?? "");
      if (!step) {
        problem ??= `a value with no step on the scale (${token})`;
        continue;
      }
      const target = { gap, p: padding, px: paddingX, py: paddingY }[spacing[1] as "gap" | "p" | "px" | "py"];
      set(target, bp, step.space, token);
      if (step.snapped) snaps.push({ token, to: step.space, fromPx: step.px, toPx: pxOf(step.space) });
    } else if (u.startsWith("items-")) {
      const v = u.slice(6);
      if (bp !== "base" || !ALIGN.has(v)) problem ??= `no matching prop (${token})`;
      else align = v;
    } else if (u.startsWith("justify-items-")) {
      const v = u.slice(14);
      if (bp !== "base" || !JUSTIFY_ITEMS.has(v)) problem ??= `no matching prop (${token})`;
      else justifyItems = v;
    } else if (u.startsWith("justify-") && !u.startsWith("justify-self-")) {
      const v = u.slice(8);
      if (bp !== "base" || !JUSTIFY.has(v)) problem ??= `no matching prop (${token})`;
      else justify = v;
    } else if (u.startsWith("grid-cols-")) {
      const n = Number(u.slice(10));
      if (!Number.isInteger(n) || n < 1 || n > 12) problem ??= `no matching prop (${token})`;
      else set(columns, bp, n, token);
    } else if (/^(?:grid-rows-|grid-flow-|auto-cols-|auto-rows-)/.test(u)) {
      gridOnly ??= token;
    } else {
      leftover.push(token);
    }
  }

  if (inline) return { kind: "skip", reason: `no inline layout component (${inline})` };
  if (responsiveDisplay) return { kind: "skip", reason: `display changes at a breakpoint (${responsiveDisplay})` };
  if (!display) return undefined;
  if (problem) return { kind: "skip", reason: problem };

  const spacingProps = [
    ...(Object.keys(gap).length ? [formatResponsive("gap", gap)] : []),
    ...(Object.keys(padding).length ? [formatResponsive("padding", padding)] : []),
    ...(Object.keys(paddingX).length ? [formatResponsive("paddingX", paddingX)] : []),
    ...(Object.keys(paddingY).length ? [formatResponsive("paddingY", paddingY)] : []),
  ];
  const plan = (component: Component, props: string[]): Plan => ({ kind: "convert", component, props, leftover, snaps });

  if (display === "grid") {
    if (gridOnly) return { kind: "skip", reason: `no matching prop (${gridOnly})` };
    // A class that means something only on a grid (`place-items-center`, `content-start`) would stop working on a stack.
    const gridClass = leftover.find((c) => /^(?:place-(?:items|content)|content)-/.test(baseUtility(c)));
    if (gridClass) return { kind: "skip", reason: `a class only a grid reads (${gridClass})` };
    if (justify) return { kind: "skip", reason: `justify-* on a grid, where Grid's justify sets justify-items (justify-${justify})` };
    if (Object.keys(direction).length || wrap) return { kind: "skip", reason: "flex classes on a grid" };
    const cols = Object.keys(columns);
    const single = cols.length === 0 || (cols.length === 1 && columns.base === 1);
    if (single && !align && !justifyItems) return plan("VStack", spacingProps);
    if (align === "baseline") return { kind: "skip", reason: "items-baseline on a grid" };
    return plan("Grid", [
      ...(cols.length && !single ? [formatResponsive("columns", columns)] : []),
      ...spacingProps,
      ...(align ? [`align="${align}"`] : []),
      ...(justifyItems ? [`justify="${justifyItems}"`] : []),
    ]);
  }

  if (Object.keys(columns).length || justifyItems || gridOnly) return { kind: "skip", reason: "grid classes on a flex box" };
  const flexProps = (defaultAlign: boolean) => [
    ...spacingProps,
    // HStack and Wrap centre their children; a flex row that didn't say so stretched them.
    ...(align ? [`align="${align}"`] : defaultAlign ? [`align="stretch"`] : []),
    ...(justify ? [`justify="${justify}"`] : []),
  ];
  const dirs = Object.keys(direction) as Breakpoint[];
  if (wrap) {
    if (dirs.some((b) => direction[b] === "column")) return { kind: "skip", reason: "flex-wrap on a column" };
    return plan("Wrap", flexProps(true));
  }
  if (dirs.length === 0 || (dirs.length === 1 && direction.base === "row")) return plan("HStack", flexProps(true));
  if (dirs.length === 1 && direction.base === "column") return plan("VStack", flexProps(false));
  return plan("Stack", [formatResponsive("direction", { base: "row", ...direction }), ...flexProps(false)]);
}

let defaultExports: Set<string> | undefined;

/** The names this package's main entry exports, read from its built `index.d.ts`. */
export function packageExports(): Set<string> {
  if (defaultExports) return defaultExports;
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
  });
  const index = project.addSourceFileAtPath(fileURLToPath(new URL("../index.d.ts", import.meta.url)));
  project.resolveSourceFileDependencies();
  defaultExports = new Set(index.getExportedDeclarations().keys());
  return defaultExports;
}

type Edit = { start: number; end: number; text: string };

function staticClassName(el: JsxOpeningElement | JsxSelfClosingElement): { classes: string[] } | { dynamic: string[] } | undefined {
  const attr = el.getAttribute("className");
  if (!attr || !Node.isJsxAttribute(attr)) return undefined;
  const init = attr.getInitializer();
  if (!init) return undefined;
  if (Node.isStringLiteral(init)) return { classes: init.getLiteralText().split(/\s+/).filter(Boolean) };
  const expr = Node.isJsxExpression(init) ? init.getExpression() : undefined;
  if (expr && (Node.isStringLiteral(expr) || Node.isNoSubstitutionTemplateLiteral(expr)))
    return { classes: expr.getLiteralText().split(/\s+/).filter(Boolean) };
  const literals = init
    .getDescendants()
    .filter((d) => Node.isStringLiteral(d) || Node.isNoSubstitutionTemplateLiteral(d))
    .flatMap((d) => (d as Node & { getLiteralText(): string }).getLiteralText().split(/\s+/));
  return { dynamic: literals };
}

/** Converts one .tsx/.jsx source; writes nothing. */
export function transformLayout(source: string, file: string, options: LayoutCodemodOptions = {}): LayoutCodemodResult {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { jsx: ts.JsxEmit.Preserve } });
  const sf = project.createSourceFile(file.endsWith(".jsx") ? "file.jsx" : "file.tsx", source);
  const edits: Edit[] = [];
  const result: LayoutCodemodResult = { file, output: source, changed: false, conversions: [], snaps: [], skipped: [], imports: [] };
  const lines = source.split("\n");
  const lineOf = (node: Node) => node.getStartLineNumber();
  const snippet = (line: number) => (lines[line - 1] ?? "").trim();

  // Names already bound in the file by something other than @angleos/ui: a box doesn't become one of those.
  const imports = sf.getImportDeclarations();
  const ui = imports.find((d) => d.getModuleSpecifierValue() === "@angleos/ui" && !d.isTypeOnly() && !d.getNamespaceImport());
  const uiBound = new Set(ui?.getNamedImports().map((s) => s.getAliasNode()?.getText() ?? s.getName()) ?? []);
  const taken = new Set<string>();
  for (const d of imports) {
    if (d === ui) continue;
    for (const s of d.getNamedImports()) taken.add(s.getAliasNode()?.getText() ?? s.getName());
    const def = d.getDefaultImport()?.getText();
    if (def) taken.add(def);
  }
  for (const d of sf.getDescendantsOfKind(SyntaxKind.Identifier)) {
    const parent = d.getParent();
    if (parent && (Node.isFunctionDeclaration(parent) || Node.isVariableDeclaration(parent) || Node.isClassDeclaration(parent)) && parent.getNameNode() === d)
      taken.add(d.getText());
  }

  const needed = new Set<string>();
  const elements = [
    ...sf.getDescendantsOfKind(SyntaxKind.JsxOpeningElement),
    ...sf.getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement),
  ].sort((a, b) => a.getStart() - b.getStart());

  for (const el of elements) {
    const tag = el.getTagNameNode().getText();
    if (!LAYOUT_TAGS.has(tag)) continue;
    const line = lineOf(el);
    const cls = staticClassName(el);
    if (!cls) continue;
    if ("dynamic" in cls) {
      if (planLayout(cls.dynamic.filter((c) => c === "flex" || c === "grid")))
        result.skipped.push({ line, reason: "className is an expression", snippet: snippet(line) });
      continue;
    }
    const plan = planLayout(cls.classes);
    if (!plan) continue;
    if (plan.kind === "skip") {
      result.skipped.push({ line, reason: plan.reason, snippet: snippet(line) });
      continue;
    }
    const component = plan.component;
    if (taken.has(component) && !uiBound.has(component)) {
      result.skipped.push({ line, reason: `the name is taken in this file (${component})`, snippet: snippet(line) });
      continue;
    }

    const tagNode = el.getTagNameNode();
    edits.push({ start: tagNode.getStart(), end: tagNode.getEnd(), text: tag === "div" ? component : `${component} as="${tag}"` });
    if (Node.isJsxOpeningElement(el)) {
      const closing = el.getParentIfKindOrThrow(SyntaxKind.JsxElement).getClosingElement().getTagNameNode();
      edits.push({ start: closing.getStart(), end: closing.getEnd(), text: component });
    }
    const attr = el.getAttributeOrThrow("className");
    const props = [...plan.props, ...(plan.leftover.length ? [`className="${plan.leftover.join(" ")}"`] : [])];
    if (props.length) edits.push({ start: attr.getStart(), end: attr.getEnd(), text: props.join(" ") });
    else edits.push({ start: attr.getFullStart(), end: attr.getEnd(), text: "" });

    needed.add(component);
    result.conversions.push({ line, from: `<${tag} className="${cls.classes.join(" ")}">`, to: `<${component}${tag === "div" ? "" : ` as="${tag}"`}${props.length ? ` ${props.join(" ")}` : ""}>` });
    for (const s of plan.snaps) result.snaps.push({ line, ...s });
  }

  // `@/components/shell/*` imports whose names all come from @angleos/ui now.
  const exportsSet = options.uiExports ?? packageExports();
  const moved: ImportDeclaration[] = [];
  const movedSpecifiers: string[] = [];
  for (const d of imports) {
    const from = d.getModuleSpecifierValue();
    if (!from.startsWith(SHELL_PREFIX)) continue;
    const line = lineOf(d);
    const named = d.getNamedImports();
    if (d.getDefaultImport() || d.getNamespaceImport() || named.length === 0) {
      result.skipped.push({ line, reason: `not a named import (${from})`, snippet: snippet(line) });
      continue;
    }
    const missing = named.map((s) => s.getName()).filter((n) => !exportsSet.has(n));
    if (missing.length) {
      result.skipped.push({ line, reason: `@angleos/ui has no such export (${missing.join(", ")} from ${from})`, snippet: snippet(line) });
      continue;
    }
    moved.push(d);
    const typeOnly = d.isTypeOnly();
    movedSpecifiers.push(...named.map((s) => (typeOnly && !s.isTypeOnly() ? `type ${s.getText()}` : s.getText())));
    result.imports.push({ line, from, names: named.map((s) => s.getName()) });
  }

  const bare = (specifier: string) => specifier.replace(/^type\s+/, "");
  const additions = [...needed, ...movedSpecifiers]
    .filter((spec, i, all) => !uiBound.has(spec) && all.indexOf(spec) === i)
    .sort((a, b) => bare(a).localeCompare(bare(b)));
  if (additions.length) {
    if (ui) {
      const existing = ui.getNamedImports().map((s) => s.getText());
      const clause = ui.getImportClauseOrThrow().getNamedBindingsOrThrow();
      edits.push({ start: clause.getStart(), end: clause.getEnd(), text: `{ ${[...existing, ...additions].join(", ")} }` });
    } else {
      const statement = `import { ${additions.join(", ")} } from "@angleos/ui";`;
      const first = moved[0];
      const last = imports[imports.length - 1];
      if (first) edits.push({ start: first.getStart(), end: first.getEnd(), text: statement });
      else if (last) edits.push({ start: last.getEnd(), end: last.getEnd(), text: `\n${statement}` });
      else {
        // After any directive prologue ("use client").
        const directives = sf.getStatements().filter((s) => Node.isExpressionStatement(s) && Node.isStringLiteral(s.getExpression()));
        const at = directives.at(-1)?.getEnd() ?? 0;
        edits.push({ start: at, end: at, text: at ? `\n\n${statement}` : `${statement}\n\n` });
      }
    }
  }
  for (const d of moved) {
    if (!ui && d === moved[0] && additions.length) continue;
    const end = source[d.getEnd()] === "\n" ? d.getEnd() + 1 : d.getEnd();
    edits.push({ start: d.getStart(), end, text: "" });
  }

  result.skipped.sort((a, b) => a.line - b.line);
  edits.sort((a, b) => b.start - a.start);
  let output = source;
  for (const e of edits) output = output.slice(0, e.start) + e.text + output.slice(e.end);
  result.output = output;
  result.changed = output !== source;
  return result;
}

/** Converts every .tsx/.jsx file under `paths` (files or directories), writing them unless `dryRun`. */
export function runLayoutCodemod(paths: readonly string[], options: LayoutCodemodOptions & { dryRun?: boolean } = {}): LayoutCodemodResult[] {
  const files = paths.flatMap((p) =>
    statSync(p).isDirectory() ? collectSourceFiles(p, { extensions: [".tsx", ".jsx"] }).map((f) => join(p, f)) : [p],
  );
  return files.map((file) => {
    const result = transformLayout(readFileSync(file, "utf8"), file, options);
    if (result.changed && !options.dryRun) writeFileSync(file, result.output);
    return result;
  });
}

const tally = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The codemod's report, in Markdown: what it converted, snapped, moved and left alone, file by file. */
export function formatCodemodReport(results: readonly LayoutCodemodResult[], options: { dryRun?: boolean } = {}): string {
  const changed = results.filter((r) => r.changed);
  const conversions = results.flatMap((r) => r.conversions.map((c) => ({ ...c, file: r.file })));
  const snaps = results.flatMap((r) => r.snaps.map((s) => ({ ...s, file: r.file })));
  const skipped = results.flatMap((r) => r.skipped.map((s) => ({ ...s, file: r.file })));
  const imports = results.flatMap((r) => r.imports.map((i) => ({ ...i, file: r.file })));
  const byComponent = new Map<string, number>();
  for (const c of conversions) {
    const name = c.to.match(/^<(\w+)/)?.[1] ?? "";
    byComponent.set(name, (byComponent.get(name) ?? 0) + 1);
  }

  const out = [
    `## Layout codemod${options.dryRun ? " (dry run)" : ""}`,
    "",
    `${tally(results.length, "file")} read, ${tally(changed.length, "file")} ${options.dryRun ? "would change" : "changed"}.`,
    "",
    "| | Count |",
    "|---|---:|",
    ...[...byComponent.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => `| Boxes to \`${name}\` | ${n} |`),
    `| Shell imports moved to \`@angleos/ui\` | ${imports.length} |`,
    `| Values snapped to the scale | ${snaps.length} |`,
    `| Left alone | ${skipped.length} |`,
  ];

  if (snaps.length) {
    out.push("", "### Snapped to the scale", "", "Off the scale, so each moved to the nearest step: check these by eye.", "", "| Where | Class | Now | Change |", "|---|---|---|---|");
    for (const s of snaps) out.push(`| \`${s.file}:${s.line}\` | \`${s.token}\` | \`${s.to}\` | ${s.fromPx} px → ${s.toPx} px |`);
  }
  if (skipped.length) {
    const reasons = new Map<string, number>();
    for (const s of skipped) {
      const key = s.reason.replace(/\s*\(.*\)$/, "");
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    }
    out.push("", "### Left alone", "", "| Reason | Count |", "|---|---:|");
    for (const [reason, n] of [...reasons.entries()].sort((a, b) => b[1] - a[1])) out.push(`| ${reason} | ${n} |`);
    out.push("", "<details><summary>Every one</summary>", "", "| Where | Why | Code |", "|---|---|---|");
    for (const s of skipped) out.push(`| \`${s.file}:${s.line}\` | ${s.reason} | \`${s.snippet.replaceAll("|", "\\|").replaceAll("`", "'")}\` |`);
    out.push("", "</details>");
  }
  if (imports.length) {
    out.push("", "### Imports moved to `@angleos/ui`", "");
    for (const i of imports) out.push(`- \`${i.file}:${i.line}\`: ${i.names.join(", ")} from \`${i.from}\``);
  }
  if (changed.length) {
    out.push("", "### Files", "", "| File | Boxes | Imports |", "|---|---:|---:|");
    for (const r of changed) out.push(`| \`${r.file}\` | ${r.conversions.length} | ${r.imports.length} |`);
  }
  return [...out, ""].join("\n");
}
