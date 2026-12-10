// The React Compiler pass (scripts/react-compiler.mjs, design#145): which dist/ modules ship compiled, and which
// functions the compiler leaves alone. Runs against dist/, so after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { compileClientModules, isClientModule, reactCompiler } from "../scripts/react-compiler.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const runtime = /from "react\/compiler-runtime"/;
const modules = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? modules(join(dir, e.name)) : e.name.endsWith(".js") ? [join(dir, e.name)] : [],
  );

// The functions the compiler can't prove safe, which run as written. A new one fails here: rewrite it so the compiler
// takes it (react.dev/reference/eslint-plugin-react-hooks names the rule; React Doctor's scan flags it on the PR as
// "React Compiler can't optimize this"), or add it with its reason.
const SKIPPED = [
  // A swipe handler's ref, and the latest-value refs these hooks keep for their effects.
  "components/bottom-sheet.tsx:43 Cannot access refs during render",
  "components/code-block.tsx:250 Cannot access refs during render",
  "components/responsive-dialog.tsx:41 Cannot access refs during render",
  "hooks/use-back-closes.ts:16 Cannot access refs during render",
  // Compiler limits, not bugs: an optional chain inside try/catch, and a module-level counter.
  "hooks/use-save.ts:14 Support value blocks (conditional, logical, optional chaining, etc) within a try/catch statement",
  "hooks/use-visible-height.ts:14 (BuildHIR::lowerExpression) Support UpdateExpression where argument is a global",
];

test("the compiler compiles every client module's components and hooks but the listed ones", async () => {
  const report = await compileClientModules({ src: join(root, "src"), dist, write: false });
  assert.ok(report.files > 50 && report.compiled > 150, `${report.compiled} functions in ${report.files} modules`);
  assert.deepEqual(report.skipped.map((s) => `${s.file}:${s.line} ${s.reason}`), SKIPPED);
});

// A module without "use client" can render as a React Server Component, where `react/compiler-runtime` throws (React's
// server build has no client internals), or be called as a plain function, as Satori calls the og cards.
test("only client modules ship compiled; server-safe, og and React Native modules ship as tsc wrote them", () => {
  const compiled = [];
  const plain = [];
  for (const file of modules(dist)) {
    const rel = relative(dist, file);
    const source = ["tsx", "ts"].map((ext) => join(root, "src", rel.replace(/\.js$/, `.${ext}`))).find((p) => {
      try {
        readFileSync(p);
        return true;
      } catch {
        return false;
      }
    });
    if (!source) continue;
    const ships = runtime.test(readFileSync(file, "utf8"));
    if (isClientModule(readFileSync(source, "utf8"))) compiled.push([rel, ships]);
    else plain.push([rel, ships]);
  }
  assert.deepEqual(plain.filter(([, ships]) => ships).map(([rel]) => rel), [], "compiled modules without \"use client\"");
  // A client module with nothing for the compiler (constants, a context) has no runtime import, so count rather than
  // require each one.
  assert.ok(compiled.filter(([, ships]) => ships).length >= 50, "client modules ship compiled");
  for (const rel of ["components/sidebar.js", "components/dialog.js", "marketing/site-header.js"])
    assert.ok(compiled.some(([r, ships]) => r === rel && ships), `${rel} ships compiled`);
  for (const rel of ["components/button.js", "components/card.js", "og/og-card.js", "native/stack.js", "marketing/hero.js"])
    assert.ok(plain.some(([r, ships]) => r === rel && !ships), `${rel} ships uncompiled`);
});

test("the Vite plugin compiles client modules under src/ and leaves everything else", async () => {
  const plugin = reactCompiler();
  const client = '"use client";\nimport { useState } from "react";\nexport function Count() {\n  const [n, setN] = useState(0);\n  return <button onClick={() => setN(n + 1)}>{n}</button>;\n}\n';
  const out = await plugin.transform(client, join(root, "src/components/count.tsx"));
  assert.match(out.code, runtime);
  assert.match(out.code, /<button/, "JSX is left to Vite");
  assert.equal(await plugin.transform(client.replace('"use client";\n', ""), join(root, "src/components/count.tsx")), null);
  assert.equal(await plugin.transform(client, join(root, "src/components/count.stories.tsx")), null);
  assert.equal(await plugin.transform(client, join(root, "src/native/count.tsx")), null);
});

test("a \"use client\" directive counts after comments, not after code", () => {
  assert.ok(isClientModule('// A comment.\n/* Another. */\n"use client";\n'));
  assert.ok(isClientModule("'use client'\n"));
  assert.ok(!isClientModule('import x from "y";\n"use client";\n'));
});
