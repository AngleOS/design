// The element tree the advisory layout rules read (layout.ts): every element of a .tsx/.jsx file (TypeScript's parser,
// through ts-morph) or an .astro template (a small HTML scanner), with its static classes and attributes.
import { createRequire } from "node:module";
import { basename } from "node:path";
import type { ts as TypeScript } from "ts-morph";

export type MarkupElement = {
  /** The tag as written: `div`, `VStack`, `motion.div`. */
  name: string;
  /** A lower-case tag of the platform (`div`, `svg`), not a component. */
  intrinsic: boolean;
  line: number;
  /** Every class written as a literal in `className`, `class` or `class:list`, split on whitespace. */
  classes: string[];
  /** Whether it has a `className` (or `class`) attribute at all. */
  hasClassAttr: boolean;
  /** Attribute name → its value when a string literal, `true` otherwise. */
  attrs: Map<string, string | true>;
  /** Whether it spreads props (`{...props}`). */
  spread: boolean;
  /** The `style` attribute's source (`styles.card`, `{ padding: 16 }`): React Native's styling, as `classes` is the web's. */
  style?: string;
  /** Child elements in source order, through fragments, conditions and `.map()` callbacks. */
  children: MarkupElement[];
  parent?: MarkupElement;
  /** The function or variable it's written in (`PageSkeleton`), or the file's name for Astro. */
  owner?: string;
};

let tsModule: typeof TypeScript | undefined;

// Loaded on first use, so importing @angleos/ui/checks for its theme checks doesn't load a compiler.
export function loadTs(): typeof TypeScript {
  tsModule ??= (createRequire(import.meta.url)("ts-morph") as typeof import("ts-morph")).ts;
  return tsModule;
}

function splitClasses(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/** Parses a .tsx/.jsx source into its elements, in source order (parents before children). */
export function parseJsxElements(source: string, file: string): MarkupElement[] {
  const ts = loadTs();
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const all: MarkupElement[] = [];

  const lineOf = (node: TypeScript.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

  const literalClasses = (expr: TypeScript.Node): string[] => {
    const out: string[] = [];
    const visit = (node: TypeScript.Node) => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(...splitClasses(node.text));
      else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))
        out.push(...splitClasses(node.text));
      else if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) return;
      ts.forEachChild(node, visit);
    };
    visit(expr);
    return out;
  };

  const open = (
    node: TypeScript.JsxOpeningElement | TypeScript.JsxSelfClosingElement,
    parent: MarkupElement | undefined,
    owner: string | undefined,
  ): MarkupElement => {
    const name = node.tagName.getText(sf);
    const el: MarkupElement = {
      name,
      intrinsic: /^[a-z][\w-]*$/.test(name),
      line: lineOf(node),
      classes: [],
      hasClassAttr: false,
      attrs: new Map(),
      spread: false,
      children: [],
      ...(parent ? { parent } : {}),
      ...(owner ? { owner } : {}),
    };
    for (const attr of node.attributes.properties) {
      if (ts.isJsxSpreadAttribute(attr)) {
        el.spread = true;
        continue;
      }
      const attrName = attr.name.getText(sf);
      const init = attr.initializer;
      let value: string | true = true;
      if (init && ts.isStringLiteral(init)) value = init.text;
      else if (init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression))
        value = init.expression.text;
      el.attrs.set(attrName, value);
      if (attrName === "style" && init) el.style = ts.isJsxExpression(init) && init.expression ? init.expression.getText(sf) : init.getText(sf);
      if ((attrName === "className" || attrName === "class") && init) {
        el.hasClassAttr = true;
        el.classes.push(...literalClasses(init));
      }
    }
    all.push(el);
    parent?.children.push(el);
    return el;
  };

  const ownerName = (node: TypeScript.Node): string | undefined => {
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isClassDeclaration(node)) && node.name)
      return node.name.getText(sf);
    if (ts.isVariableDeclaration(node) && node.initializer) return node.name.getText(sf);
    return undefined;
  };

  const walk = (node: TypeScript.Node, parent: MarkupElement | undefined, owner: string | undefined) => {
    owner = ownerName(node) ?? owner;
    if (ts.isJsxElement(node)) {
      const el = open(node.openingElement, parent, owner);
      // JSX passed in an attribute (`icon={<Plus />}`) sits under the element but isn't one of its children.
      for (const attr of node.openingElement.attributes.properties) walk(attr, detached(el), owner);
      for (const child of node.children) walk(child, el, owner);
      return;
    }
    if (ts.isJsxSelfClosingElement(node)) {
      const el = open(node, parent, owner);
      for (const attr of node.attributes.properties) walk(attr, detached(el), owner);
      return;
    }
    ts.forEachChild(node, (child) => walk(child, parent, owner));
  };

  walk(sf, undefined, undefined);
  return all;
}

// A stand-in parent that passes ancestry (inside an <svg>, inside a Skeleton) but collects no children.
function detached(el: MarkupElement): MarkupElement {
  return { ...el, children: [], parent: el.parent, name: el.name };
}

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (source.charCodeAt(i) === 10) line += 1;
  return line;
}

function skipQuoted(source: string, start: number): number {
  const quote = source[start];
  let i = start + 1;
  while (i < source.length && source[i] !== quote) i += source[i] === "\\" ? 2 : 1;
  return i + 1;
}

function skipBraces(source: string, start: number): number {
  let depth = 0;
  let i = start;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipQuoted(source, i);
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  return i;
}

/** Parses an .astro file's template (after its `---` frontmatter) into its elements, in source order. */
export function parseAstroElements(source: string, file: string): MarkupElement[] {
  const owner = basename(file).replace(/\.[^.]+$/, "");
  const frontmatter = source.match(/^\s*---\r?\n[\s\S]*?\r?\n---/);
  let i = frontmatter ? frontmatter[0].length : 0;
  const all: MarkupElement[] = [];
  const stack: MarkupElement[] = [];
  const n = source.length;

  while (i < n) {
    if (source.startsWith("<!--", i)) {
      const end = source.indexOf("-->", i + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (source[i] !== "<") {
      i += 1;
      continue;
    }
    const close = source.slice(i).match(/^<\/([A-Za-z][\w.:-]*)\s*>/);
    if (close) {
      const at = stack.map((e) => e.name).lastIndexOf(close[1] ?? "");
      if (at !== -1) stack.length = at;
      i += close[0].length;
      continue;
    }
    const tag = source.slice(i).match(/^<([A-Za-z][\w.:-]*)/);
    if (!tag) {
      i += 1;
      continue;
    }
    const name = tag[1] ?? "";
    const tagStart = i;
    let j = i + tag[0].length;
    const attrStart = j;
    while (j < n && source[j] !== ">") {
      const ch = source[j];
      if (ch === '"' || ch === "'" || ch === "`") j = skipQuoted(source, j);
      else if (ch === "{") j = skipBraces(source, j);
      else j += 1;
    }
    const attrText = source.slice(attrStart, j);
    const selfClosing = attrText.trimEnd().endsWith("/");
    i = j + 1;

    const parent = stack[stack.length - 1];
    const el: MarkupElement = {
      name,
      intrinsic: /^[a-z][\w-]*$/.test(name),
      line: lineAt(source, tagStart),
      classes: [],
      hasClassAttr: false,
      attrs: new Map(),
      spread: false,
      children: [],
      ...(parent ? { parent } : {}),
      owner,
    };
    for (const m of attrText.matchAll(/\{\s*\.\.\.[^}]*\}|([^\s=/>{}"']+)(?:\s*=\s*("[^"]*"|'[^']*'|\{[\s\S]*?\}(?=\s|\/?$)|[^\s>]+))?/g)) {
      if (!m[1]) {
        el.spread = true;
        continue;
      }
      const raw = m[2];
      const quoted = raw && /^["']/.test(raw) ? raw.slice(1, -1) : undefined;
      el.attrs.set(m[1], quoted ?? true);
      if (m[1] === "class" || m[1] === "className" || m[1] === "class:list") {
        el.hasClassAttr = true;
        if (quoted !== undefined) el.classes.push(...splitClasses(quoted));
        else if (raw) for (const s of raw.matchAll(/(["'`])((?:(?!\1)[^\\]|\\.)*)\1/g)) el.classes.push(...splitClasses(s[2] ?? ""));
      }
    }
    all.push(el);
    parent?.children.push(el);

    const lower = name.toLowerCase();
    if (selfClosing || VOID_ELEMENTS.has(lower)) continue;
    if (lower === "script" || lower === "style") {
      const end = source.toLowerCase().indexOf(`</${lower}`, i);
      i = end === -1 ? n : end;
      continue;
    }
    stack.push(el);
  }
  return all;
}

export type ImportBinding = {
  /** The module specifier: `@angleos/ui`, `react-native`, `@/components/shell/page`. */
  from: string;
  /** The exported name it binds: `Page` for `import { Page as AppPage }`, `default`, or `*` for a namespace. */
  imported: string;
};

/**
 * The names a file imports (an .astro file's from its frontmatter), local name → where it comes from. Type-only
 * imports are left out: they never name an element.
 */
export function parseImports(source: string, file: string): Map<string, ImportBinding> {
  const ts = loadTs();
  let code = source;
  if (file.endsWith(".astro")) code = source.match(/^\s*---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const out = new Map<string, ImportBinding>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const clause = st.importClause;
    if (!clause || clause.isTypeOnly) continue;
    const from = st.moduleSpecifier.text;
    if (clause.name) out.set(clause.name.text, { from, imported: "default" });
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) out.set(bindings.name.text, { from, imported: "*" });
    else if (bindings)
      for (const el of bindings.elements)
        if (!el.isTypeOnly) out.set(el.name.text, { from, imported: (el.propertyName ?? el.name).text });
  }
  return out;
}

/** Parses a source file's elements by its extension (`.astro`, else TSX). */
export function parseElements(source: string, file: string): MarkupElement[] {
  return file.endsWith(".astro") ? parseAstroElements(source, file) : parseJsxElements(source, file);
}
