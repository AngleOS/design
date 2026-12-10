// design#147: what each overlay adds to a consumer's bundle, built the way tests/bundle.test.mjs builds one (Vite,
// React and React DOM external), minified, then gzipped and brotli'd. Run from packages/ui after `npm run build`:
//   node .storybook/labs/measure-bundles.mjs
import { brotliCompressSync, gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../..", import.meta.url));
const entry = "\0entry";

async function bundle(code) {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    build: {
      write: false,
      minify: true,
      cssMinify: true,
      rollupOptions: { input: entry, external: [/^react($|\/)/, /^react-dom($|\/)/] },
    },
    plugins: [{ name: "entry", resolveId: (id) => (id === entry ? id : null), load: (id) => (id === entry ? code : null) }],
  });
  const chunks = (Array.isArray(result) ? result : [result]).flatMap((output) => output.output);
  const js = chunks.filter((c) => c.type === "chunk").map((c) => c.code).join("\n");
  const css = chunks.filter((c) => c.fileName.endsWith(".css")).map((c) => String(c.source)).join("\n");
  return { js, css };
}

const size = (text) => ({
  min: Buffer.byteLength(text),
  gzip: gzipSync(text, { level: 9 }).length,
  brotli: brotliCompressSync(text).length,
});

const ui = (names) => `import { ${names.join(", ")} } from "@angleos/ui"; console.log(${names.join(", ")});`;
const lab = (file, names) => `import { ${names.join(", ")} } from "./.storybook/labs/${file}"; console.log(${names.join(", ")});`;

const cases = [
  // Every @angleos/ui component's classes go through cn (clsx + tailwind-merge): an app pays it once.
  ["cn alone (@angleos/ui)", ui(["cn"])],
  ["Tooltip (Radix, @angleos/ui)", ui(["Tooltip", "TooltipContent", "TooltipProvider", "TooltipTrigger"])],
  ["CssTooltip (popover + anchor positioning)", lab("css-tooltip.tsx", ["CssTooltip"])],
  ["LabTooltip (CSS, Radix fallback)", lab("lab-tooltip.tsx", ["LabTooltip"])],
  ["Popover + DropdownMenu (Radix)", ui(["Popover", "PopoverContent", "DropdownMenu", "DropdownMenuContent"])],
  [
    "Popover + DropdownMenu + Tooltip (Radix)",
    ui(["Popover", "PopoverContent", "DropdownMenu", "DropdownMenuContent", "Tooltip", "TooltipContent", "TooltipProvider"]),
  ],
  // The prototype measured here became Toaster (design#174); findings.tsx keeps its and sonner's 2026-12-10 numbers.
  ["Toaster + toast (popover, @angleos/ui)", ui(["Toaster", "toast"])],
];

console.log("| Bundle | JS min | JS gzip | JS brotli | CSS min | CSS gzip |");
console.log("| --- | ---: | ---: | ---: | ---: | ---: |");
for (const [name, code] of cases) {
  const { js, css } = await bundle(code);
  const j = size(js);
  const c = size(css);
  console.log(`| ${name} | ${j.min} | ${j.gzip} | ${j.brotli} | ${c.min} | ${c.gzip} |`);
}
