// The React Compiler pass (design#145). `npm run build` runs this after tsc: each source module that starts with
// "use client" is compiled again, through Babel with babel-plugin-react-compiler, and its dist/ file replaced, so its
// components and hooks memoize their own work for every consumer, compiler or not. Every other module keeps tsc's
// output: a module without "use client" may render as a React Server Component, whose React build has no compiler
// runtime (`react/compiler-runtime` throws there), or be called as a plain function, as Satori calls the og cards.
// The React Native build has no client modules, so it stays as tsc writes it.
//
// vitest.config.ts and .storybook/main.ts run the same pass (`reactCompiler()`), so the tests and stories exercise the
// code that ships. tests/react-compiler.test.mjs lists the functions the compiler skips.
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { transformAsync } from "@babel/core";

// `target: "19"` imports the runtime from `react/compiler-runtime`, in every React 19 (the peer range), so the
// package needs no runtime dependency. `panicThreshold: "none"` leaves a function the compiler can't prove safe as
// tsc wrote it, rather than failing the build.
export const compilerOptions = { target: "19", panicThreshold: "none" };

const directive = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/;
/** Whether a module's source starts with the "use client" directive (comments before it allowed). */
export const isClientModule = (code) => directive.test(code);

const library = (file) =>
  /\.tsx?$/.test(file) && !/\.(stories|test)\.tsx?$|\.d\.ts$|\/test-setup\.ts$/.test(file) && !/\/native\//.test(file);

/** Compiles one TypeScript module: types stripped, components and hooks compiled, JSX kept or lowered. */
export async function compileModule(code, filename, { jsx = "automatic", sourceMaps = false } = {}) {
  const events = [];
  const logger = {
    logEvent(_file, event) {
      if (event.kind !== "Timing") events.push(event);
    },
  };
  const result = await transformAsync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceMaps,
    // Plugins run before presets: the compiler sees the TypeScript source, then the types and JSX go.
    plugins: [
      ["babel-plugin-react-compiler", { ...compilerOptions, logger }],
      ...(jsx ? [["@babel/plugin-transform-react-jsx", { runtime: jsx }]] : []),
    ],
    // As tsconfig.json's verbatimModuleSyntax: an import goes only when it says `type`.
    presets: [["@babel/preset-typescript", { onlyRemoveTypeImports: true, allowDeclareFields: true }]],
  });
  return { code: result.code, map: result.map, events };
}

/** What the compiler did with one module: the functions it compiled and those it skipped, with why. */
function summarize(file, events) {
  const compiled = [];
  const skipped = [];
  for (const event of events) {
    const name = event.fnName ?? `<anonymous>:${event.fnLoc?.start?.line ?? "?"}`;
    if (event.kind === "CompileSuccess") compiled.push(name);
    else if (event.kind === "CompileError" || event.kind === "CompileSkip" || event.kind === "PipelineError") {
      const reason = event.detail?.options?.reason ?? event.detail?.reason ?? event.reason ?? event.data ?? event.kind;
      skipped.push({ file, line: event.fnLoc?.start?.line ?? null, reason: String(reason).split("\n")[0] });
    }
  }
  return { compiled, skipped };
}

async function* sources(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (library(path)) yield path;
  }
}

/** Compiles every client module under src/ into dist/, over tsc's output. Returns what it compiled and skipped. */
export async function compileClientModules({ src, dist, write = true }) {
  const report = { files: 0, compiled: 0, skipped: [] };
  for await (const path of sources(src)) {
    const code = await readFile(path, "utf8");
    if (!isClientModule(code)) continue;
    const file = relative(src, path).split("\\").join("/");
    // Only what tsc shipped: tsconfig.build.json leaves out Storybook-only modules such as src/foundations/.
    const target = join(dist, file.replace(/\.tsx?$/, ".js"));
    if (!existsSync(target)) continue;
    const out = await compileModule(code, path);
    if (write) await writeFile(target, out.code + "\n");
    const { compiled, skipped } = summarize(file, out.events);
    report.files++;
    report.compiled += compiled.length;
    // One entry per function: the compiler can report a function's errors one by one.
    for (const skip of skipped)
      if (!report.skipped.some((s) => s.file === skip.file && s.line === skip.line)) report.skipped.push(skip);
  }
  return report;
}

/** The pass as a Vite plugin, for Vitest and Storybook: client modules under src/ compiled, their JSX left to Vite. */
export function reactCompiler() {
  return {
    name: "angleos-react-compiler",
    enforce: "pre",
    // Pre-bundled up front: found mid-run, Vite reloads the page and Vitest reruns the test.
    config: () => ({ optimizeDeps: { include: ["react/compiler-runtime"] } }),
    async transform(code, id) {
      const file = id.split("?")[0];
      if (!file.includes("/src/") || !library(file) || !isClientModule(code)) return null;
      const out = await compileModule(code, file, { jsx: false, sourceMaps: true });
      return { code: out.code, map: out.map };
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const report = await compileClientModules({ src: join(root, "src"), dist: join(root, "dist") });
  console.log(
    `React Compiler: ${report.compiled} components and hooks in ${report.files} client modules; ${report.skipped.length} skipped, which run uncompiled:`,
  );
  for (const skip of report.skipped) console.log(`  ${skip.file}:${skip.line} ${skip.reason}`);
}
