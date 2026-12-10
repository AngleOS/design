// Bundles a snippet that imports the package, built the way an Astro or Vite site builds it, against dist/ (so after
// `npm run build`). React stays out: every consumer has its own. bundle.test.mjs and size.test.mjs use it.
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const entry = "\0entry";

/** The chunks Vite writes for `code`: the entry and what it imports, and the chunks it loads lazily. */
export async function bundle(code, { minify = false } = {}) {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    define: minify ? { "process.env.NODE_ENV": '"production"' } : {},
    build: {
      write: false,
      minify,
      rollupOptions: { input: entry, external: [/^react($|\/)/, /^react-dom($|\/)/] },
    },
    plugins: [{ name: "entry", resolveId: (id) => (id === entry ? id : null), load: (id) => (id === entry ? code : null) }],
  });
  return (Array.isArray(result) ? result : [result]).flatMap((output) => output.output).filter((c) => c.type === "chunk");
}

/** The code a page loads up front for `code`: the entry chunk and every chunk it imports statically, not lazily. */
export async function eagerCode(code, options) {
  const chunks = await bundle(code, options);
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const eager = new Set();
  const visit = (chunk) => {
    if (!chunk || eager.has(chunk)) return;
    eager.add(chunk);
    for (const name of chunk.imports) visit(byName.get(name));
  };
  visit(chunks.find((chunk) => chunk.isEntry));
  return [...eager].map((chunk) => chunk.code).join("\n");
}
