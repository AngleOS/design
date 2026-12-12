// Builds Storybook and wraps storybook-static/index.html with the static Angle Design Welcome landing page
// (welcome-page.mjs, design#234). Forwards all CLI flags (e.g. `--quiet`) to `storybook build`.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHybridIndexHtml } from "./welcome-page.mjs";

const uiRoot = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);

const sbPkgPath = fileURLToPath(import.meta.resolve("storybook/package.json"));
const sbPkg = JSON.parse(readFileSync(sbPkgPath, "utf8"));
const sbBin = join(dirname(sbPkgPath), typeof sbPkg.bin === "string" ? sbPkg.bin : sbPkg.bin.storybook);
const res = spawnSync(process.execPath, [sbBin, "build", ...args], {
  cwd: uiRoot,
  stdio: "inherit",
});
if (res.status !== 0) process.exit(res.status ?? 1);

// Locate --output-dir / -o if passed, otherwise default storybook-static/.
let outDir = join(uiRoot, "storybook-static");
for (let i = 0; i < args.length; i++) {
  if ((args[i] === "-o" || args[i] === "--output-dir") && args[i + 1]) {
    outDir = join(uiRoot, args[i + 1]);
  } else if (args[i].startsWith("--output-dir=")) {
    outDir = join(uiRoot, args[i].slice("--output-dir=".length));
  }
}

const indexHtmlPath = join(outDir, "index.html");
const indexJsonPath = join(outDir, "index.json");
const darkLockupPath = join(outDir, "angle/design/angle-design-dark.svg");
const lightLockupPath = join(outDir, "angle/design/angle-design-light.svg");

for (const file of [indexHtmlPath, indexJsonPath, darkLockupPath, lightLockupPath]) {
  if (!existsSync(file)) {
    console.error(`build-storybook: expected ${file} after storybook build`);
    process.exit(1);
  }
}

const stockHtml = readFileSync(indexHtmlPath, "utf8");
const indexJson = JSON.parse(readFileSync(indexJsonPath, "utf8"));
const darkLockupSvg = readFileSync(darkLockupPath, "utf8");
const lightLockupSvg = readFileSync(lightLockupPath, "utf8");

const hybrid = renderHybridIndexHtml({
  stockHtml,
  indexJson,
  darkLockupSvg,
  lightLockupSvg,
  title: "Angle Design",
});
writeFileSync(indexHtmlPath, hybrid, "utf8");
