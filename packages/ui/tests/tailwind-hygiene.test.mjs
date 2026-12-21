// Tailwind cascade & tailwind-merge hygiene checks for @angleos/ui (AngleOS/projects#2092).
// Enforces the five static rules from kb/memory/review_tailwind_cascade_and_merge.md over packages/ui/src/**/*.tsx
// and packages/ui/styles.css:
//   1. No raw `:hover` inside `[...]` of an arbitrary variant (use `[&>x]:hover:` so Tailwind wraps it in
//      `@media (hover: hover)`).
//   2. Every `@utility <name>` in styles.css preserves `bg-background`, `p-2`, and `w-full` through `cn()` so custom
//      utilities never collide with tailwind-merge class groups.
//   3. No descendant (`[&_x]:`, `[&>x]:`) or element-list / `:where()` / `:is()` (`[a,b]:`, `[&:where(...)]:`)
//      arbitrary variant that overlaps a component's `*ClassName` / `className` prop unless the line carries
//      `// specificity-ok: <reason>`.
//   4. No new `@layer components` blocks or rules in styles.css (exact existing slot selectors are allowlisted).
//   5. No ancestor-settable public `--*` custom property declared directly on a component (in styles.css, TSX class
//      strings, inline `style`, or `setProperty`); store internal defaults in `--_*` and read `var(--pub, var(--_int))`.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { cn } from "../dist/lib/utils.js";
import { selectors } from "./css-rules.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const srcDir = join(root, "src");
const stylesPath = join(root, "styles.css");
const readmePath = join(root, "README.md");

const CUSTOM_PROP_RE = /^--[a-z][a-z0-9-]*$/;
const SUB_CLASSNAME_PROP_RE = /^[a-z][A-Za-z]*ClassName$/;
const SPECIFICITY_OK_RE = /\/\/\s*specificity-ok:\s*\S/;

/**
 * Public custom properties documented in packages/ui/README.md as settable by callers on an ancestor ground/wrapper.
 * Declaring any of these directly on the component element itself overrides the inherited ancestor value.
 */
const ANCESTOR_SETTABLE_PROPS = [
  "--scroller-surface",
  "--toaster-top",
];

/**
 * Exact existing `@layer components` selectors in packages/ui/styles.css that pre-date rule 4.
 * Every new rule added inside `@layer components` — even inside one of these four slot families — fails loudly so a
 * state override like `[data-slot="toaster"][data-state="x"]` or `[data-slot="site-header"][data-over-hero="top"]`
 * can never silently lose to `@layer utilities`.
 */
const EXISTING_LAYER_COMPONENT_ALLOWLIST = [
  {
    name: "toaster-deck",
    reason:
      "Toaster/toast popover deck UA reset and geometry intentionally sit below @layer utilities so caller className utilities override them.",
    selectors: [
      '[data-slot="toaster"]',
      '[data-slot="toaster"]:not(:popover-open):not(:has(li))',
      '[data-slot="toaster"] > ol',
      '[data-slot="toaster"][data-expanded] > ol',
      '[data-slot="toast"]',
      '[data-slot="toast"][data-front]',
      '[data-expanded] [data-slot="toast"]',
      '[data-slot="toast"] > [data-slot="toast-body"]',
      '[data-slot="toaster"]:not([data-expanded]) [data-slot="toast"]:not([data-front]) > [data-slot="toast-body"]',
      '[data-slot="toast"]::after',
      '[data-slot="toast"][data-beyond]',
      '[data-slot="toast"][data-leaving]',
      '[data-slot="toast"][data-leaving="fade"]',
      '[data-slot="toast"][data-swiping]',
    ],
  },
  {
    name: "message-scroller",
    reason:
      "MessageScroller pseudo-element edge fades, internal --_scroller-surface defaults, and follow-scrollbar hiding have no competing utility classes.",
    selectors: [
      '[data-slot="message-scroller"][data-fade-edges]',
      '[data-slot="sidebar"] [data-slot="message-scroller"][data-fade-edges]',
      ':is([data-slot="popover-content"], [data-slot="dialog-content"], [data-slot="sheet-content"]) [data-slot="message-scroller"][data-fade-edges]',
      '[data-slot="card"] [data-slot="message-scroller"][data-fade-edges]',
      '[data-slot="message-scroller"][data-fade-edges]::before',
      '[data-slot="message-scroller"][data-fade-edges]::after',
      '[data-slot="message-scroller"][data-fade-edges][data-scrollable~="start"]:not([data-pending-scroll])::before',
      '[data-slot="message-scroller"][data-fade-edges][data-scrollable~="end"]:not([data-pending-scroll])::after',
      '[data-slot="message-scroller-viewport"][data-hide-scrollbar-following][data-autoscrolling]',
    ],
  },
  {
    name: "attachment-group",
    reason: "AttachmentGroup scroll edge mask-image rules have no competing mask utility classes on the element.",
    selectors: [
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="start"]',
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="end"]',
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="start end"]',
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="start"]:where([dir="rtl"], [dir="rtl"] *)',
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="end"]:where([dir="rtl"], [dir="rtl"] *)',
      '[data-slot="attachment-group"][data-fade-edges][data-scrollable="start end"]:where([dir="rtl"], [dir="rtl"] *)',
    ],
  },
  {
    name: "color-scheme-toggle",
    reason:
      "ColorSchemeToggle syncs glyph opacity strictly to :root.dark; its Moon/Sun icons carry no Tailwind opacity utilities.",
    selectors: [
      '[data-slot="color-scheme-toggle"] [data-scheme-glyph="moon"]',
      '[data-slot="color-scheme-toggle"] [data-scheme-glyph="sun"]',
      ':root.dark [data-slot="color-scheme-toggle"] [data-scheme-glyph="moon"]',
      ':root.dark [data-slot="color-scheme-toggle"] [data-scheme-glyph="sun"]',
    ],
  },
];

function assertString(value, label) {
  if (typeof value !== "string") {
    throw new TypeError(`Expected ${label} to be a string, got ${typeof value}`);
  }
}

function assertAllowedOptionKeys(options, allowed, caller) {
  if (options === undefined) return;
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError(`${caller}: options must be an object`);
  }
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(options)) {
    if (!allowedSet.has(key)) {
      throw new Error(`${caller}: unknown option "${key}"`);
    }
  }
}

function assertCustomPropList(props, caller) {
  if (!Array.isArray(props) || props.length === 0) {
    throw new TypeError(`${caller}: ancestorProps must be a non-empty array of CSS custom property names`);
  }
  for (const prop of props) {
    if (typeof prop !== "string" || !CUSTOM_PROP_RE.test(prop)) {
      throw new Error(`${caller}: invalid CSS custom property name ${JSON.stringify(prop)}`);
    }
  }
  return new Set(props);
}

/** Recursively lists non-test, non-story `.tsx` source files under `dir`. */
function collectTsxFiles(dir) {
  const out = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".tsx") && !/\.(?:test|spec|stories)\.tsx$/.test(entry.name)) {
        out.push(full);
      }
    }
  };
  walk(dir);
  out.sort();
  return out;
}

/** Strips CSS block comments while preserving newlines so reported line numbers stay accurate. */
function stripCssComments(css) {
  assertString(css, "css");
  let out = "";
  let i = 0;
  let quote = null;
  while (i < css.length) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < css.length) {
        out += css[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) {
        throw new SyntaxError("Unclosed CSS block comment");
      }
      const comment = css.slice(i, end + 2);
      out += comment.replace(/[^\n]/g, " ");
      i = end + 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function lineAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

/**
 * Walks top-level and nested CSS blocks in raw CSS (including Tailwind v4 directives like `@utility` and `@layer`).
 * Throws SyntaxError on unbalanced `{` / `}` braces or unclosed comments.
 */
function parseCssBlocks(css, filePath) {
  const clean = stripCssComments(css);
  const rules = [];
  const atBlocks = [];

  const walk = (start, end, atStack) => {
    let i = start;
    let stmtStart = start;
    let quote = null;
    while (i < end) {
      const ch = clean[i];
      if (quote) {
        if (ch === "\\" && i + 1 < end) {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        i++;
        continue;
      }
      if (ch === ";") {
        stmtStart = i + 1;
        i++;
        continue;
      }
      if (ch === "}") {
        throw new SyntaxError(`${filePath}:${lineAt(clean, i)}: unexpected closing brace "}"`);
      }
      if (ch === "{") {
        const rawPrelude = clean.slice(stmtStart, i);
        const leadingSpaces = rawPrelude.length - rawPrelude.trimStart().length;
        const preludeLine = lineAt(clean, stmtStart + leadingSpaces);
        const prelude = rawPrelude.replace(/\s+/g, " ").trim();

        let depth = 1;
        let j = i + 1;
        let innerQuote = null;
        while (j < end && depth > 0) {
          const innerCh = clean[j];
          if (innerQuote) {
            if (innerCh === "\\" && j + 1 < end) {
              j += 2;
              continue;
            }
            if (innerCh === innerQuote) innerQuote = null;
            j++;
            continue;
          }
          if (innerCh === '"' || innerCh === "'") {
            innerQuote = innerCh;
            j++;
            continue;
          }
          if (innerCh === "{") depth++;
          else if (innerCh === "}") depth--;
          j++;
        }
        if (depth !== 0) {
          throw new SyntaxError(`${filePath}:${preludeLine}: unclosed "{" for "${prelude}"`);
        }

        const bodyStart = i + 1;
        const bodyEnd = j - 1;
        if (prelude.startsWith("@")) {
          const entry = { prelude, line: preludeLine, at: [...atStack], body: clean.slice(bodyStart, bodyEnd) };
          atBlocks.push(entry);
          // Recurse into grouping at-rules (@layer, @media, @supports, @starting-style, @container).
          if (/^@(?:layer|media|supports|starting-style|container)\b/.test(prelude)) {
            walk(bodyStart, bodyEnd, [...atStack, prelude]);
          }
        } else if (prelude.length > 0) {
          // Extract direct declarations and recurse into nested CSS rules / at-rules so CSS nesting cannot hide
          // declarations or selectors from rules 4 and 5.
          const effectiveSelector = atStack.length && !atStack.at(-1).startsWith("@")
            ? `${atStack.at(-1)} ${prelude}`
            : prelude;
          const declarations = [];
          let k = bodyStart;
          let declStart = bodyStart;
          let nestedQuote = null;
          while (k < bodyEnd) {
            const c = clean[k];
            if (nestedQuote) {
              if (c === "\\" && k + 1 < bodyEnd) {
                k += 2;
                continue;
              }
              if (c === nestedQuote) nestedQuote = null;
              k++;
              continue;
            }
            if (c === '"' || c === "'") {
              nestedQuote = c;
              k++;
              continue;
            }
            if (c === "{") {
              // Find matching close brace of nested block and recurse into it.
              let d = 1;
              let m = k + 1;
              let q2 = null;
              while (m < bodyEnd && d > 0) {
                const nc = clean[m];
                if (q2) {
                  if (nc === "\\" && m + 1 < bodyEnd) {
                    m += 2;
                    continue;
                  }
                  if (nc === q2) q2 = null;
                  m++;
                  continue;
                }
                if (nc === '"' || nc === "'") {
                  q2 = nc;
                  m++;
                  continue;
                }
                if (nc === "{") d++;
                else if (nc === "}") d--;
                m++;
              }
              if (d !== 0) {
                throw new SyntaxError(`${filePath}:${lineAt(clean, k)}: unclosed nested "{"`);
              }
              walk(declStart, m, [...atStack, effectiveSelector]);
              declStart = m;
              k = m;
              continue;
            }
            if (c === ";" || k === bodyEnd - 1) {
              const endIdx = c === ";" ? k : k + 1;
              const rawDecl = clean.slice(declStart, endIdx).trim();
              const colon = rawDecl.indexOf(":");
              if (colon > 0) {
                const prop = rawDecl.slice(0, colon).trim();
                const value = rawDecl.slice(colon + 1).trim();
                const declLeading = clean.slice(declStart, endIdx).length - clean.slice(declStart, endIdx).trimStart().length;
                declarations.push({ property: prop, value, line: lineAt(clean, declStart + declLeading) });
              }
              declStart = k + 1;
            }
            k++;
          }
          rules.push({ selector: effectiveSelector, line: preludeLine, at: [...atStack], declarations });
        }

        stmtStart = j;
        i = j;
        continue;
      }
      i++;
    }
  };

  walk(0, clean.length, []);
  return { rules, atBlocks };
}

/** Splits a Tailwind token into `{ variants, utility }` by top-level `:` outside `[...]` and `(...)`. */
function splitVariants(token) {
  const parts = [];
  let start = 0;
  let bracketDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === ":" && bracketDepth === 0 && parenDepth === 0) {
      parts.push(token.slice(start, i));
      start = i + 1;
    }
  }
  const utility = token.slice(start);
  return { variants: parts, utility };
}

/** Extracts top-level `[...]` contents from a variant segment (preserving nested brackets like `[&>[data-slot=x]:hover]`). */
function extractBracketGroups(segment) {
  const groups = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (ch === "[") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (ch === "]" && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        groups.push(segment.slice(start, i));
        start = -1;
      }
    }
  }
  return groups;
}

/** Collects `{ text, line, openTail }` entries for every string literal / template chunk under `rootNode` (skipping imports). */
function collectStringChunks(sf, rootNode) {
  const chunks = [];
  const pushLines = (text, startPos, openTail) => {
    const baseLine = sf.getLineAndCharacterOfPosition(startPos).line + 1;
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim()) {
        chunks.push({ text: lines[i], line: baseLine + i, openTail: openTail && i === lines.length - 1 });
      }
    }
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateTail(node)) {
      pushLines(node.text, node.getStart(sf), false);
      return;
    }
    if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node)) {
      pushLines(node.text, node.getStart(sf), true);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(rootNode);
  return chunks;
}

// ---------------------------------------------------------------------------
// Rule 1: Raw `:hover` inside `[...]` of an arbitrary variant
// ---------------------------------------------------------------------------

function findRawHoverInVariants(source, filePath) {
  assertString(source, "source");
  assertString(filePath, "filePath");
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations = [];

  for (const { text, line, openTail } of collectStringChunks(sf, sf)) {
    for (const token of text.split(/\s+/)) {
      if (!token.includes("[") || !token.includes(":hover")) continue;
      const { variants, utility } = splitVariants(token);
      if (variants.length === 0 || (!utility && !openTail)) continue;
      for (const seg of variants) {
        for (const inner of extractBracketGroups(seg)) {
          // Ignore `@media(hover:hover)` / `@media(any-hover:hover)` feature values; flag pseudo-class `:hover`.
          const normalized = inner.replace(/\s+/g, "");
          if (/(?<!hover):hover(?![a-zA-Z0-9_-])/i.test(normalized)) {
            violations.push({
              rule: "no-raw-hover-in-arbitrary-variant",
              file: filePath,
              line,
              token,
              message:
                `Raw ":hover" inside arbitrary variant "${seg}" in "${token}" bypasses @media (hover: hover) on touch devices; ` +
                `put hover outside the brackets (e.g. "[&>x]:hover:...").`,
            });
          }
        }
      }
    }
  }
  return violations;
}

// ---------------------------------------------------------------------------
// Rule 2: `@utility <name>` vs `cn("bg-background p-2 w-full", "<name>")`
// ---------------------------------------------------------------------------

function checkUtilityTwMerge(css, filePath) {
  assertString(css, "css");
  assertString(filePath, "filePath");
  const { atBlocks } = parseCssBlocks(css, filePath);
  const utilities = [];
  const violations = [];
  const probes = ["bg-background", "p-2", "w-full"];

  for (const block of atBlocks) {
    const match = /^@utility\s+([^\s{]+)$/.exec(block.prelude);
    if (!match) continue;
    const name = match[1];
    utilities.push({ name, line: block.line });
    const samples = name.endsWith("-*") ? [name.replace(/\*$/, "4"), name.replace(/\*$/, "sample")] : [name];
    for (const sample of samples) {
      const merged = cn("bg-background p-2 w-full", sample);
      const present = new Set(merged.split(/\s+/).filter(Boolean));
      const missing = probes.filter((probe) => !present.has(probe));
      if (missing.length > 0 || !present.has(sample)) {
        violations.push({
          rule: "no-utility-twmerge-collision",
          file: filePath,
          line: block.line,
          utility: name,
          sample,
          merged,
          message:
            `@utility ${name} (tested as "${sample}") collides with tailwind-merge: ` +
            `cn("bg-background p-2 w-full", "${sample}") produced "${merged}"` +
            (missing.length > 0 ? ` (stripped ${missing.join(", ")})` : ` (dropped "${sample}")`) +
            `. Rename it out of conflicting Tailwind prefixes (e.g. pattern-* instead of bg-*).`,
        });
      }
    }
  }
  return { utilities, violations };
}

// ---------------------------------------------------------------------------
// Rule 3: Descendant (`[&_x]:`, `[&>x]:`) or element-list / `:where()` / `:is()`
// (`[a,b]:`, `[&:where(a,b)]:`) arbitrary variants overlapping a component's
// `*ClassName` / `className` prop
// ---------------------------------------------------------------------------

function classifyHighSpecificityVariant(seg) {
  if (!seg.startsWith("[") || !seg.endsWith("]")) return null;
  const inner = seg.slice(1, -1).trim();
  if (!inner || inner.startsWith("@") || inner.startsWith("--")) return null;

  // Descendant / child arbitrary variant: `[&_tr]`, `[&>tr]`, `[&_a]`, `[&_tr>td]`, etc.
  if (/(?:^|[^\w-])&(?:\s|_|>)/.test(inner)) {
    return "descendant";
  }

  // Element-list or self `:where()`/`:is()` arbitrary variant: `[button,a]`, `[input,textarea]`, `[&:is(button,a)]`,
  // `[&:where(button,a)]`, `[&:where(button)]`, etc. Even `:where(...)` (which stays at (0,1,0) specificity) is
  // emitted by Tailwind v4 after plain utilities and static variants like `pointer-coarse:*`, and tailwind-merge keeps
  // both classes because their modifiers differ — so a caller's `className` still loses.
  if (inner.includes(",") || /^&?:(?:where|is)\(/i.test(inner)) {
    return "element-list";
  }

  return null;
}

function collectPropsFromTypeNode(typeNode, typeDefs, visited, out) {
  if (!typeNode) return;
  if (ts.isTypeLiteralNode(typeNode)) {
    for (const member of typeNode.members) {
      if (ts.isPropertySignature(member) && member.name) {
        const name = ts.isIdentifier(member.name) || ts.isStringLiteral(member.name) ? member.name.text : null;
        if (name === "className") out.acceptsClassName = true;
        else if (name && SUB_CLASSNAME_PROP_RE.test(name)) out.subClassNameProps.add(name);
      }
    }
    return;
  }
  if (ts.isIntersectionTypeNode(typeNode) || ts.isUnionTypeNode(typeNode)) {
    for (const part of typeNode.types) collectPropsFromTypeNode(part, typeDefs, visited, out);
    return;
  }
  if (ts.isParenthesizedTypeNode(typeNode)) {
    collectPropsFromTypeNode(typeNode.type, typeDefs, visited, out);
    return;
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const typeName = ts.isIdentifier(typeNode.typeName)
      ? typeNode.typeName.text
      : ts.isQualifiedName(typeNode.typeName)
        ? typeNode.typeName.right.text
        : "";
    if (/^(?:ComponentProps|ComponentPropsWithoutRef|ComponentPropsWithRef|HTMLAttributes|SVGAttributes)$/.test(typeName)) {
      out.acceptsClassName = true;
    }
    if ((typeName === "Omit" || typeName === "Pick" || typeName === "Partial" || typeName === "Required") && typeNode.typeArguments?.[0]) {
      collectPropsFromTypeNode(typeNode.typeArguments[0], typeDefs, visited, out);
      return;
    }
    if (typeName && typeDefs.has(typeName) && !visited.has(typeName)) {
      visited.add(typeName);
      const decl = typeDefs.get(typeName);
      if (ts.isTypeAliasDeclaration(decl)) {
        collectPropsFromTypeNode(decl.type, typeDefs, visited, out);
      } else if (ts.isInterfaceDeclaration(decl)) {
        for (const member of decl.members) {
          if (ts.isPropertySignature(member) && member.name) {
            const name = ts.isIdentifier(member.name) || ts.isStringLiteral(member.name) ? member.name.text : null;
            if (name === "className") out.acceptsClassName = true;
            else if (name && SUB_CLASSNAME_PROP_RE.test(name)) out.subClassNameProps.add(name);
          }
        }
        for (const clause of decl.heritageClauses ?? []) {
          for (const expr of clause.types) {
            const baseName = ts.isIdentifier(expr.expression) ? expr.expression.text : "";
            if (/^(?:ComponentProps|HTMLAttributes|SVGAttributes)$/.test(baseName)) out.acceptsClassName = true;
            if (baseName && typeDefs.has(baseName) && !visited.has(baseName)) {
              visited.add(baseName);
              const baseDecl = typeDefs.get(baseName);
              if (ts.isTypeAliasDeclaration(baseDecl)) collectPropsFromTypeNode(baseDecl.type, typeDefs, visited, out);
            }
          }
        }
      }
    }
  }
}

function inspectComponentProps(fnNode, typeDefs) {
  const out = { acceptsClassName: false, subClassNameProps: new Set() };
  const param = fnNode.parameters?.[0];
  if (!param) return out;

  if (ts.isObjectBindingPattern(param.name)) {
    for (const el of param.name.elements) {
      if (el.dotDotDotToken) {
        out.acceptsClassName = true;
        continue;
      }
      const propName = el.propertyName
        ? ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName)
          ? el.propertyName.text
          : null
        : ts.isIdentifier(el.name)
          ? el.name.text
          : null;
      if (propName === "className") out.acceptsClassName = true;
      else if (propName && SUB_CLASSNAME_PROP_RE.test(propName)) out.subClassNameProps.add(propName);
    }
  } else if (ts.isIdentifier(param.name) && fnNode.body) {
    const paramId = param.name.text;
    const scanAccess = (node) => {
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === paramId) {
        const name = node.name.text;
        if (name === "className") out.acceptsClassName = true;
        else if (SUB_CLASSNAME_PROP_RE.test(name)) out.subClassNameProps.add(name);
      }
      ts.forEachChild(node, scanAccess);
    };
    scanAccess(fnNode.body);
  }

  if (param.type) {
    collectPropsFromTypeNode(param.type, typeDefs, new Set(), out);
  }
  return out;
}

function unwrapComponentFunction(expr) {
  if (!expr) return null;
  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) return expr;
  if (ts.isCallExpression(expr) && expr.arguments.length > 0) {
    const callee = ts.isIdentifier(expr.expression)
      ? expr.expression.text
      : ts.isPropertyAccessExpression(expr.expression)
        ? expr.expression.name.text
        : "";
    if (callee === "forwardRef" || callee === "memo") {
      return unwrapComponentFunction(expr.arguments[0]);
    }
  }
  return null;
}

function collectReferencedIds(node) {
  const ids = new Set();
  const visit = (n) => {
    if (ts.isIdentifier(n)) ids.add(n.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return ids;
}

function findSpecificityVariants(source, filePath) {
  assertString(source, "source");
  assertString(filePath, "filePath");
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const sourceLines = source.split("\n");

  const typeDefs = new Map();
  const topConsts = new Map();
  const components = [];

  for (const stmt of sf.statements) {
    if (ts.isTypeAliasDeclaration(stmt) || ts.isInterfaceDeclaration(stmt)) {
      typeDefs.set(stmt.name.text, stmt);
    } else if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body) {
      components.push({ name: stmt.name.text, fn: stmt });
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        const unwrapped = unwrapComponentFunction(decl.initializer);
        if (unwrapped && unwrapped.body) {
          components.push({ name: decl.name.text, fn: unwrapped });
        } else {
          topConsts.set(decl.name.text, decl.initializer);
        }
      }
    }
  }

  const violations = [];
  const seen = new Set();

  for (const { name, fn } of components) {
    const { acceptsClassName, subClassNameProps } = inspectComponentProps(fn, typeDefs);
    if (!acceptsClassName && subClassNameProps.size === 0) continue;

    // Gather string chunks inside the component body plus any referenced top-level const/cva initializers.
    const nodesToScan = [fn.body];
    const visitedConsts = new Set();
    const queue = [...collectReferencedIds(fn.body)];
    while (queue.length > 0) {
      const id = queue.pop();
      if (visitedConsts.has(id) || !topConsts.has(id)) continue;
      visitedConsts.add(id);
      const init = topConsts.get(id);
      nodesToScan.push(init);
      for (const nestedId of collectReferencedIds(init)) queue.push(nestedId);
    }

    for (const node of nodesToScan) {
      for (const { text, line, openTail } of collectStringChunks(sf, node)) {
        const lineText = sourceLines[line - 1] ?? "";
        if (SPECIFICITY_OK_RE.test(lineText)) continue;

        for (const token of text.split(/\s+/)) {
          if (!token.includes("[")) continue;
          const { variants, utility } = splitVariants(token);
          if (variants.length === 0 || (!utility && !openTail)) continue;
          for (const seg of variants) {
            const kind = classifyHighSpecificityVariant(seg);
            if (!kind) continue;
            if (kind === "descendant" && subClassNameProps.size === 0) continue;
            const key = `${line}:${token}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const propList =
              kind === "descendant"
                ? [...subClassNameProps].sort().join(", ")
                : [...(acceptsClassName ? ["className"] : []), ...[...subClassNameProps].sort()].join(", ");

            violations.push({
              rule: "no-high-specificity-arbitrary-variant",
              file: filePath,
              line,
              component: name,
              kind,
              token,
              message:
                kind === "descendant"
                  ? `Component ${name} accepts ${propList} and uses descendant variant "${seg}" in "${token}" (0,1,1 specificity beats caller overrides); ` +
                    `move the default onto the child's cn(..., ${[...subClassNameProps][0]}) or add "// specificity-ok: <reason>".`
                  : `Component ${name} accepts ${propList} and uses element-list arbitrary variant "${seg}" in "${token}" ` +
                    `(Tailwind v4 emits arbitrary variants after plain utilities and static variants, and tailwind-merge keeps both, so caller overrides lose); ` +
                    `apply conditional plain utilities merged with cn() (for example under asChild) or add "// specificity-ok: <reason>".`,
            });
          }
        }
      }
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// Rule 4: `@layer components` in `styles.css`
// ---------------------------------------------------------------------------

function findLayerComponentsViolations(css, filePath, options = {}) {
  assertString(css, "css");
  assertString(filePath, "filePath");
  assertAllowedOptionKeys(options, ["allowedSelectors"], "findLayerComponentsViolations");
  const allowedSelectors = options.allowedSelectors ?? [];
  if (!Array.isArray(allowedSelectors)) {
    throw new TypeError("findLayerComponentsViolations: allowedSelectors must be an array");
  }
  const exactAllowed = new Set();
  for (const entry of allowedSelectors) {
    if (
      !entry ||
      typeof entry.name !== "string" ||
      typeof entry.reason !== "string" ||
      !entry.reason.trim() ||
      !Array.isArray(entry.selectors) ||
      entry.selectors.length === 0 ||
      entry.selectors.some((s) => typeof s !== "string" || !s.trim())
    ) {
      throw new TypeError(
        "findLayerComponentsViolations: each allowedSelectors entry must have { name, reason, selectors: string[] }",
      );
    }
    for (const sel of entry.selectors) {
      exactAllowed.add(sel);
    }
  }

  const { rules, atBlocks } = parseCssBlocks(css, filePath);
  const violations = [];
  const matchedAllowlist = new Set();

  const componentRules = rules.filter((r) => r.at.some((a) => /^@layer\s+components\b/.test(a)));
  const componentBlocks = atBlocks.filter((b) => /^@layer\s+components\b/.test(b.prelude));

  if (componentBlocks.length > 0 && componentRules.length === 0) {
    for (const block of componentBlocks) {
      violations.push({
        rule: "no-layer-components",
        file: filePath,
        line: block.line,
        selector: "(empty @layer components)",
        message: `@layer components loses to @layer utilities in Tailwind v4; use @utility or utility classes instead.`,
      });
    }
    return { violations, matchedAllowlist };
  }

  for (const rule of componentRules) {
    for (const part of selectors(rule.selector)) {
      if (exactAllowed.has(part)) {
        matchedAllowlist.add(part);
      } else {
        violations.push({
          rule: "no-layer-components",
          file: filePath,
          line: rule.line,
          selector: part,
          message:
            `Rule "${part}" sits inside @layer components, which always loses to @layer utilities in Tailwind v4; ` +
            `use utility classes or @utility instead.`,
        });
      }
    }
  }

  return { violations, matchedAllowlist };
}

// ---------------------------------------------------------------------------
// Rule 5: Ancestor-settable public `--*` custom properties declared directly
// on a component (in styles.css or TSX class strings / inline style)
// ---------------------------------------------------------------------------

function isRootOnlySelector(selectorList) {
  return selectors(selectorList).every((s) => /^(?::root|\.dark|:root\.dark|html)$/.test(s));
}

function findAncestorCustomPropViolationsInCss(css, filePath, ancestorProps = ANCESTOR_SETTABLE_PROPS) {
  assertString(css, "css");
  assertString(filePath, "filePath");
  const propSet = assertCustomPropList(ancestorProps, "findAncestorCustomPropViolationsInCss");
  const { rules } = parseCssBlocks(css, filePath);
  const violations = [];

  for (const rule of rules) {
    if (isRootOnlySelector(rule.selector)) continue;
    for (const decl of rule.declarations) {
      if (propSet.has(decl.property)) {
        violations.push({
          rule: "no-self-declared-ancestor-custom-prop",
          file: filePath,
          line: decl.line,
          property: decl.property,
          selector: rule.selector,
          message:
            `Rule "${rule.selector}" declares ancestor-settable property "${decl.property}" directly on the element, ` +
            `which overrides values callers set on an ancestor; store the default in an internal "--_*" property and read var(${decl.property}, var(--_...)).`,
        });
      }
    }
  }
  return violations;
}

function findAncestorCustomPropViolationsInTsx(source, filePath, ancestorProps = ANCESTOR_SETTABLE_PROPS) {
  assertString(source, "source");
  assertString(filePath, "filePath");
  const propSet = assertCustomPropList(ancestorProps, "findAncestorCustomPropViolationsInTsx");
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations = [];

  // 1. Class strings: `[--scroller-surface:...]` or `<variant>:[--scroller-surface:...]`
  for (const { text, line } of collectStringChunks(sf, sf)) {
    for (const token of text.split(/\s+/)) {
      if (!token.includes("[--")) continue;
      const { utility } = splitVariants(token);
      const match = /^\[(--[a-z][a-z0-9-]*):/.exec(utility);
      if (match && propSet.has(match[1])) {
        violations.push({
          rule: "no-self-declared-ancestor-custom-prop",
          file: filePath,
          line,
          property: match[1],
          token,
          message:
            `Class "${token}" declares ancestor-settable property "${match[1]}" on the component itself, ` +
            `overriding values callers set on an ancestor; use an internal "--_*" property and read var(${match[1]}, var(--_...)).`,
        });
      }
    }
  }

  // 2. Inline style objects (`{ "--scroller-surface": ... }`) and `setProperty("--scroller-surface", ...)`
  const visit = (node) => {
    if (ts.isPropertyAssignment(node)) {
      let propName = null;
      if (ts.isStringLiteral(node.name) || ts.isNoSubstitutionTemplateLiteral(node.name)) {
        propName = node.name.text;
      } else if (
        ts.isComputedPropertyName(node.name) &&
        (ts.isStringLiteral(node.name.expression) || ts.isNoSubstitutionTemplateLiteral(node.name.expression))
      ) {
        propName = node.name.expression.text;
      }
      if (propName && propSet.has(propName)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        violations.push({
          rule: "no-self-declared-ancestor-custom-prop",
          file: filePath,
          line,
          property: propName,
          message:
            `Inline style declares ancestor-settable property "${propName}" on the component itself, ` +
            `overriding values callers set on an ancestor; use an internal "--_*" property and read var(${propName}, var(--_...)).`,
        });
      }
    } else if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "setProperty" &&
      node.arguments.length >= 1
    ) {
      const arg0 = node.arguments[0];
      if ((ts.isStringLiteral(arg0) || ts.isNoSubstitutionTemplateLiteral(arg0)) && propSet.has(arg0.text)) {
        const line = sf.getLineAndCharacterOfPosition(arg0.getStart(sf)).line + 1;
        violations.push({
          rule: "no-self-declared-ancestor-custom-prop",
          file: filePath,
          line,
          property: arg0.text,
          message:
            `setProperty("${arg0.text}", ...) declares ancestor-settable property "${arg0.text}" on the component itself, ` +
            `overriding values callers set on an ancestor.`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  return violations;
}

// ===========================================================================
// Live codebase checks
// ===========================================================================

test("rule 1: packages/ui/src/**/*.tsx contains no raw :hover inside arbitrary variants", () => {
  const files = collectTsxFiles(srcDir);
  assert.ok(files.length > 50, `expected >50 tsx files under src/, found ${files.length}`);
  const violations = files.flatMap((file) => findRawHoverInVariants(readFileSync(file, "utf8"), relative(root, file)));
  assert.deepEqual(
    violations,
    [],
    violations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );
});

test("rule 2: every @utility in styles.css preserves bg-background, p-2, and w-full through cn()", () => {
  const css = readFileSync(stylesPath, "utf8");
  const { utilities, violations } = checkUtilityTwMerge(css, "styles.css");
  assert.ok(utilities.length > 0, "styles.css must define at least one @utility");
  assert.deepEqual(
    violations,
    [],
    violations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );
});

test("rule 3: packages/ui/src/**/*.tsx contains no un-exempted descendant or element-list variants overlapping *ClassName props", () => {
  const files = collectTsxFiles(srcDir);
  const violations = files.flatMap((file) => findSpecificityVariants(readFileSync(file, "utf8"), relative(root, file)));
  assert.deepEqual(
    violations,
    [],
    violations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );
});

test("rule 4: packages/ui/styles.css contains no un-exempted @layer components rules and no stale exemptions", () => {
  const css = readFileSync(stylesPath, "utf8");
  const { violations, matchedAllowlist } = findLayerComponentsViolations(css, "styles.css", {
    allowedSelectors: EXISTING_LAYER_COMPONENT_ALLOWLIST,
  });
  assert.deepEqual(
    violations,
    [],
    violations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );
  // Keep the allowlist honest: fail if any exempted selector is removed from styles.css without removing its exemption.
  for (const entry of EXISTING_LAYER_COMPONENT_ALLOWLIST) {
    for (const sel of entry.selectors) {
      assert.ok(
        matchedAllowlist.has(sel),
        `Stale @layer components allowlist selector "${sel}" (${entry.name}) matched no rules in styles.css`,
      );
    }
  }
});

test("rule 5: ancestor-settable public custom properties are documented in README.md and never declared on components themselves", () => {
  const readme = readFileSync(readmePath, "utf8");
  for (const prop of ANCESTOR_SETTABLE_PROPS) {
    assert.ok(readme.includes(prop), `Expected ancestor-settable property ${prop} to be documented in README.md`);
  }

  const cssViolations = findAncestorCustomPropViolationsInCss(readFileSync(stylesPath, "utf8"), "styles.css");
  assert.deepEqual(
    cssViolations,
    [],
    cssViolations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );

  const files = collectTsxFiles(srcDir);
  const tsxViolations = files.flatMap((file) =>
    findAncestorCustomPropViolationsInTsx(readFileSync(file, "utf8"), relative(root, file)),
  );
  assert.deepEqual(
    tsxViolations,
    [],
    tsxViolations.map((v) => `${v.file}:${v.line}: ${v.message}`).join("\n"),
  );
});

// ===========================================================================
// Negative fixtures (one per rule) + safe forms & fail-fast invalid inputs
// ===========================================================================

test("negative fixture — rule 1 rejects raw :hover inside arbitrary variants and accepts external hover: and @media(hover:hover)", () => {
  const bad = [
    'export const A = () => <p className="[&>a:hover]:text-primary" />;',
    'export const B = () => <div className="dark:[&>[data-slot=bubble-content]:is(button,a):hover]:bg-primary/80" />;',
    'export const C = () => <div className="has-[>a:hover]:bg-muted" />;',
  ].join("\n");
  const hits = findRawHoverInVariants(bad, "fixture-hover.tsx");
  assert.equal(hits.length, 3);
  assert.deepEqual(
    hits.map((h) => h.line),
    [1, 2, 3],
  );
  assert.match(hits[0].message, /\[&>x\]:hover:/);

  const ok = [
    '// "[&>a:hover]:text-primary" in a comment is ignored',
    'export const A = () => <p className="[&>a]:hover:text-primary" />;',
    'export const B = () => <div className="[@media(hover:hover)]:bg-muted data-[state=hover]:text-primary" />;',
  ].join("\n");
  assert.deepEqual(findRawHoverInVariants(ok, "fixture-hover-ok.tsx"), []);
});

test("negative fixture — rule 2 rejects @utility names that strip bg-background, p-2, or w-full in cn()", () => {
  const badCss = `
    @utility bg-grid {
      background-image: linear-gradient(to right, var(--border) 1px, transparent 1px);
    }
    @utility bg-hatch {
      background-image: repeating-linear-gradient(-45deg, var(--border) 0 1px, transparent 1px 6px);
    }
    @utility w-* {
      width: calc(var(--spacing) * --value(integer));
    }
    @utility p-* {
      padding: calc(var(--spacing) * --value(integer));
    }
  `;
  const { utilities, violations } = checkUtilityTwMerge(badCss, "fixture-utilities.css");
  assert.equal(utilities.length, 4);
  assert.ok(violations.some((v) => v.utility === "bg-grid" && v.message.includes("bg-background")));
  assert.ok(violations.some((v) => v.utility === "bg-hatch" && v.message.includes("bg-background")));
  assert.ok(violations.some((v) => v.utility === "w-*" && v.message.includes("w-full")));
  assert.ok(violations.some((v) => v.utility === "p-*" && v.message.includes("p-2")));

  const okCss = `
    @utility pattern-grid {
      background-image: linear-gradient(to right, var(--border) 1px, transparent 1px);
    }
    @utility p-safe-* {
      padding: max(calc(var(--spacing) * --value(integer)), var(--safe-top));
    }
  `;
  assert.deepEqual(checkUtilityTwMerge(okCss, "fixture-utilities-ok.css").violations, []);
});

test("negative fixture — rule 3 rejects un-exempted descendant/element-list/:where variants overlapping *ClassName props and honours // specificity-ok:", () => {
  // Mirrors design#348 ([&_tr]:border-b vs rowClassName) and design#291 ([button,a]:duration-150 and [&:where(button,a)]:duration-* vs className).
  const bad = `
    type HeaderProps = { className?: string; rowClassName?: string };
    export function BadTableHeader({ className, rowClassName }: HeaderProps) {
      return (
        <thead className={cn("text-sm [&_tr]:border-b [&_tr]:border-border", className)}>
          <tr className={cn("border-b border-border", rowClassName)} />
        </thead>
      );
    }
    export function BadBubble({ className }: { className?: string }) {
      return <div className={cn("[button,a]:duration-150", className)} />;
    }
    export function BadWhereBubble({ className }: { className?: string }) {
      return <div className={cn("[&:where(button)]:text-left [&:where(button,a)]:duration-(--duration-fast)", className)} />;
    }
    export function BadEmptyExemption({ rowClassName }: { rowClassName?: string }) {
      return <div className="[&_tr]:border-b" />; // specificity-ok:
    }
  `;
  const hits = findSpecificityVariants(bad, "fixture-specificity.tsx");
  assert.ok(hits.some((h) => h.component === "BadTableHeader" && h.token === "[&_tr]:border-b"));
  assert.ok(hits.some((h) => h.component === "BadTableHeader" && h.token === "[&_tr]:border-border"));
  assert.ok(hits.some((h) => h.component === "BadBubble" && h.token === "[button,a]:duration-150"));
  assert.ok(hits.some((h) => h.component === "BadWhereBubble" && h.token === "[&:where(button)]:text-left"));
  assert.ok(hits.some((h) => h.component === "BadWhereBubble" && h.token === "[&:where(button,a)]:duration-(--duration-fast)"));
  assert.ok(hits.some((h) => h.component === "BadEmptyExemption" && h.token === "[&_tr]:border-b"));
  const whereHit = hits.find((h) => h.component === "BadWhereBubble" && h.token === "[&:where(button,a)]:duration-(--duration-fast)");
  assert.match(whereHit.message, /cn\(\)/);

  // Safe forms: conditional plain utilities merged with cn(), descendant variant in component with no sub-element *ClassName, or explicit reason.
  const ok = `
    export function GoodBubble({ asChild, className }: { asChild?: boolean; className?: string }) {
      return <div className={cn(asChild && "text-left duration-(--duration-fast)", className)} />;
    }
    export function IconButton({ className }: { className?: string }) {
      return <button className={cn("[&_svg]:size-4", className)} />;
    }
    export function ExemptTableHeader({ rowClassName }: { rowClassName?: string }) {
      return (
        <thead className="[&_svg]:size-4"> {/* // specificity-ok: targets icon SVG, not rowClassName */}
          <tr className={rowClassName} />
        </thead>
      );
    }
  `;
  assert.deepEqual(findSpecificityVariants(ok, "fixture-specificity-ok.tsx"), []);
});

test("negative fixture — rule 4 rejects @layer components blocks and new rules added inside @layer components (even in allowlisted families)", () => {
  // Mirrors design#315: adding [data-slot="site-header"][data-over-hero="top"] or a new state rule in an allowlisted family.
  const bad = `
    @layer components {
      [data-slot="site-header"][data-over-hero="top"] {
        background-color: var(--background);
        border-bottom-color: transparent;
      }
      [data-slot="toaster"][data-state="x"] {
        opacity: 0.5;
      }
      [data-slot="message-scroller"][data-state="x"] {
        opacity: 0.5;
      }
    }
  `;
  const strict = findLayerComponentsViolations(bad, "fixture-layer.css");
  assert.equal(strict.violations.length, 3);
  assert.equal(strict.violations[0].selector, '[data-slot="site-header"][data-over-hero="top"]');

  // Even with the real styles.css allowlist, every new selector (including inside allowlisted slot families) fails.
  const withAllowlist = findLayerComponentsViolations(bad, "fixture-layer.css", {
    allowedSelectors: EXISTING_LAYER_COMPONENT_ALLOWLIST,
  });
  assert.deepEqual(
    withAllowlist.violations.map((v) => v.selector),
    [
      '[data-slot="site-header"][data-over-hero="top"]',
      '[data-slot="toaster"][data-state="x"]',
      '[data-slot="message-scroller"][data-state="x"]',
    ],
  );

  // Empty @layer components block also fails.
  const empty = findLayerComponentsViolations("@layer components { }", "fixture-empty-layer.css");
  assert.equal(empty.violations.length, 1);

  const ok = `
    @utility header-surface {
      background-color: var(--background);
    }
  `;
  assert.deepEqual(findLayerComponentsViolations(ok, "fixture-layer-ok.css").violations, []);
});

test("negative fixture — rule 5 rejects ancestor-settable custom properties declared on components in CSS or TSX", () => {
  // Mirrors design#271: declaring --scroller-surface directly on [data-slot="message-scroller"] (flat or nested).
  const badCss = `
    @layer components {
      [data-slot="message-scroller"][data-fade-edges] {
        --scroller-surface: var(--background);
      }
    }
    :root {
      & [data-slot="message-scroller"] {
        --scroller-surface: var(--card);
      }
    }
  `;
  const cssHits = findAncestorCustomPropViolationsInCss(badCss, "fixture-vars.css");
  assert.equal(cssHits.length, 2);
  assert.deepEqual(
    cssHits.map((h) => h.property),
    ["--scroller-surface", "--scroller-surface"],
  );

  const okCss = `
    :root { --toaster-top: 4rem; }
    [data-slot="message-scroller"][data-fade-edges] {
      --_scroller-surface: var(--background);
      background: linear-gradient(to bottom, var(--scroller-surface, var(--_scroller-surface)), transparent);
    }
  `;
  assert.deepEqual(findAncestorCustomPropViolationsInCss(okCss, "fixture-vars-ok.css"), []);

  const badTsx = `
    export function BadScroller() {
      const ref = { current: null as HTMLDivElement | null };
      ref.current?.style.setProperty("--toaster-top", "4rem");
      return (
        <div
          className="[--scroller-surface:var(--background)]"
          style={{ "--scroller-surface": "var(--card)" } as React.CSSProperties}
        />
      );
    }
  `;
  const tsxHits = findAncestorCustomPropViolationsInTsx(badTsx, "fixture-vars.tsx");
  assert.equal(tsxHits.length, 3);
  assert.deepEqual(
    tsxHits.map((h) => h.property).sort(),
    ["--scroller-surface", "--scroller-surface", "--toaster-top"],
  );

  const okTsx = `
    export function GoodScroller() {
      return <div className="bg-[var(--scroller-surface,var(--_scroller-surface))]" />;
    }
  `;
  assert.deepEqual(findAncestorCustomPropViolationsInTsx(okTsx, "fixture-vars-ok.tsx"), []);
});

test("fail-fast contract: checkers throw on unparseable CSS, unknown options, and invalid/prototype property names", () => {
  assert.throws(() => parseCssBlocks("@layer components { .x { color: red;", "broken.css"), /unclosed/i);
  assert.throws(() => parseCssBlocks("/* unclosed comment", "broken.css"), /unclosed/i);
  assert.throws(() => parseCssBlocks("}", "broken.css"), /unexpected closing brace/i);
  assert.throws(
    () => findLayerComponentsViolations("", "ok.css", { unknownOption: true }),
    /unknown option/i,
  );
  for (const badProp of ["toString", "constructor", "__proto__", "color", ""]) {
    assert.throws(
      () => findAncestorCustomPropViolationsInCss("", "ok.css", [badProp]),
      /invalid CSS custom property name/i,
    );
    assert.throws(
      () => findAncestorCustomPropViolationsInTsx("", "ok.tsx", [badProp]),
      /invalid CSS custom property name/i,
    );
  }
});
