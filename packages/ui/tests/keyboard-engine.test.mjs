// Source-invariant test (design#131, design#148, AngleOS/projects#1482): every React component in
// packages/ui/src/components/ that renders a raw <input> or <textarea> must call useKeyboardEngine() (or
// useKeyboard(), which delegates to it) so phones keep the focused field above the software keyboard — unless
// explicitly listed in EXEMPT for a non-text input (such as haptic.tsx's hidden iOS switch).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const componentsDir = join(root, "src/components");

const KEYBOARD_HOOKS = new Set(["useKeyboardEngine", "useKeyboard"]);
const INPUT_TAGS = new Set(["input", "textarea"]);

// Non-text inputs in src/components/ that intentionally do not open a software keyboard, keyed by "<file>:<component>".
// Every entry must still match a real component in src/components/ so stale exemptions fail immediately.
const EXEMPT = new Map([
  ["haptic.tsx:Haptic", "hidden <input type=\"checkbox\" switch> for iOS haptic tick, not a text input"],
]);

function isFunctionNode(node) {
  return ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);
}

function functionName(node) {
  if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) && node.name) return node.name.text;
  // Walk past wrappers like `const Foo = forwardRef((props, ref) => ...)` or `const Foo = memo(() => ...)`.
  let cur = node.parent;
  while (cur && (ts.isCallExpression(cur) || ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur))) {
    cur = cur.parent;
  }
  if (cur && ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name)) return cur.name.text;
  if (cur && ts.isPropertyAssignment(cur) && ts.isIdentifier(cur.name)) return cur.name.text;
  return "<anonymous>";
}

/** True when `fn`'s own body (without descending into nested functions) calls `useKeyboardEngine()` or `useKeyboard()`. */
function bodyCallsKeyboardHook(fn) {
  if (!fn.body) return false;
  let found = false;
  function visit(node) {
    if (found) return;
    if (node !== fn && isFunctionNode(node)) return;
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const callee = ts.isIdentifier(expr)
        ? expr.text
        : ts.isPropertyAccessExpression(expr)
          ? expr.name.text
          : null;
      if (callee && KEYBOARD_HOOKS.has(callee)) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(fn.body);
  return found;
}

/**
 * Inspect a TSX module and return every `<input>` / `<textarea>` JSX element rendered by a component that calls
 * neither `useKeyboardEngine()` nor `useKeyboard()`, plus every component key found (so callers can verify coverage
 * and detect stale exemptions).
 */
export function scanKeyboardEngine(source, fileName = "component.tsx", exempt = EXEMPT) {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations = [];
  const foundKeys = new Set();
  const matchedExemptions = new Set();

  function visit(node, enclosingFns) {
    const nextFns = isFunctionNode(node) ? [...enclosingFns, node] : enclosingFns;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = ts.isIdentifier(node.tagName) ? node.tagName.text : null;
      if (tag && INPUT_TAGS.has(tag)) {
        // Outermost enclosing function is the React component (handles `<input>` inside `.map()` or inline helpers).
        const componentFn = nextFns[0];
        const component = componentFn ? functionName(componentFn) : "<module>";
        const key = `${fileName}:${component}`;
        foundKeys.add(key);
        if (exempt.has(key)) {
          matchedExemptions.add(key);
        } else if (!nextFns.some(bodyCallsKeyboardHook)) {
          const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          violations.push(`${fileName}:${line + 1}: ${component} renders <${tag}> without calling useKeyboardEngine()`);
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, nextFns));
  }

  visit(sf, []);
  return { violations, foundKeys, matchedExemptions };
}

test("scanner catches <input> and <textarea> components missing useKeyboardEngine() and ignores comments", () => {
  const missingTextarea = `
    export function NoteBox() {
      return <textarea aria-label="Note" />;
    }
  `;
  assert.equal(scanKeyboardEngine(missingTextarea, "note.tsx", new Map()).violations.length, 1);

  const missingInput = `
    export const SearchBox = () => <input type="text" />;
  `;
  assert.equal(scanKeyboardEngine(missingInput, "search.tsx", new Map()).violations.length, 1);

  // Calling useKeyboardEngine() in a sibling component must not mask a component that omitted it.
  const siblingOnly = `
    export function Other() {
      useKeyboardEngine();
      return <div />;
    }
    export function BareComposer() {
      return <textarea />;
    }
  `;
  const siblingResult = scanKeyboardEngine(siblingOnly, "sibling.tsx", new Map());
  assert.equal(siblingResult.violations.length, 1);
  assert.match(siblingResult.violations[0], /BareComposer renders <textarea>/);

  // Direct call, useKeyboard() alias, and nested `.map()` inside a component that calls useKeyboardEngine() all pass.
  const valid = `
    export function Field() {
      useKeyboardEngine();
      return <div>{[0].map((i) => <input key={i} />)}</div>;
    }
    export function Box() {
      useKeyboard();
      return <textarea />;
    }
    // <input> and <textarea> in comments or strings are not JSX elements.
    export const selector = "input, textarea";
  `;
  assert.deepEqual(scanKeyboardEngine(valid, "valid.tsx", new Map()).violations, []);
});

test("omitting useKeyboardEngine() from composer.tsx fails the invariant (design#148 regression)", () => {
  const composerSource = readFileSync(join(componentsDir, "composer.tsx"), "utf8");
  const withoutHook = composerSource.replace(/\buseKeyboardEngine\(\);/, "");
  assert.notEqual(withoutHook, composerSource, "composer.tsx must call useKeyboardEngine()");
  const { violations } = scanKeyboardEngine(withoutHook, "composer.tsx");
  assert.equal(violations.length, 1);
  assert.match(violations[0], /composer\.tsx:\d+: ComposerInput renders <textarea> without calling useKeyboardEngine\(\)/);
});

test("every <input> and <textarea> component in packages/ui/src/components/ calls useKeyboardEngine() or is explicitly exempt", () => {
  const files = readdirSync(componentsDir)
    .filter((f) => f.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(f))
    .sort();
  assert.ok(files.length >= 20, `expected component files in src/components/, found ${files.length}`);

  const allViolations = [];
  const allFound = new Set();
  const allExempt = new Set();

  for (const file of files) {
    const source = readFileSync(join(componentsDir, file), "utf8");
    const { violations, foundKeys, matchedExemptions } = scanKeyboardEngine(source, file);
    allViolations.push(...violations);
    for (const k of foundKeys) allFound.add(k);
    for (const k of matchedExemptions) allExempt.add(k);
  }

  // Confirm the real text-input components were actually inspected.
  for (const expected of ["input.tsx:Input", "textarea.tsx:Textarea", "composer.tsx:ComposerInput", "haptic.tsx:Haptic"]) {
    assert.ok(allFound.has(expected), `expected scanner to find ${expected}`);
  }
  assert.deepEqual(allViolations, []);
  // Every exemption must correspond to a real component still in src/components/.
  assert.deepEqual([...allExempt].sort(), [...EXEMPT.keys()].sort());
});
