#!/usr/bin/env node
// Verifies the design#208 / design#215 no-bloat invariants across all @angleos/* workspace packages:
//   1. npm pack inspection: no non-Angle client brand file or test fixture ships in any @angleos/* tarball.
//   2. Runtime dependencies: no new runtime dependency in @angleos/brand, @angleos/ui or @angleos/email.
//   3. Subpath isolation: nothing in the main entries of brand, ui or email imports @angleos/brand/manifest.
//   4. Bundle size: bundling a fixture app importing @angleos/ui and @angleos/email (without the manifest subpath)
//      produces zero bytes of increase over scripts/no-bloat-baseline.json and bundles no manifest code.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
export const BASELINE_PATH = join(repoRoot, "scripts/no-bloat-baseline.json");

export const FIXTURE_ENTRY = `
import { Button, Card, Heading, Text } from "@angleos/ui";
import { SiteHeader } from "@angleos/ui/marketing";
import { angleTheme, createTheme, renderEmail, welcome } from "@angleos/email";
console.log(Button, Card, Heading, Text, SiteHeader, angleTheme, createTheme, renderEmail, welcome);
`;

// Disallowed in ANY @angleos/* published tarball: client brands, test fixtures, Storybook demos.
const BANNED_PACK_PATTERNS = [
  { re: /(?:^|\/)saltmarsh(?:\/|[._-]|$)/i, reason: "Saltmarsh test fixture brand" },
  { re: /(?:^|\/)demo-theme\.css$/i, reason: "Storybook demo theme" },
  { re: /(?:^|\/)brand\.json$/i, reason: "client brand.json manifest" },
  { re: /(?:^|\/)fixtures\//i, reason: "test fixtures directory" },
  { re: /(?:^|\/)brands\//i, reason: "client brands directory" },
  { re: /(?:^|\/)\.storybook\//i, reason: "Storybook wiring" },
  { re: /(?:^|\/)tests\//i, reason: "test files" },
];

// Explicit allow-list for @angleos/brand: only Angle, Angle Games (D-20261211), and the optional manifest/schema files.
const BRAND_ALLOWED_PREFIXES = [
  "package.json",
  "README.md",
  "TRADEMARKS.md",
  "LICENSE",
  "lib/",
  "fonts/geist/",
  "fonts/michroma/",
  "fonts/nunito/",
  "dist/logo/",
  "dist/app-icon/",
  "dist/avatar/",
  "dist/email/",
  "dist/keycloak/",
  "dist/fonts/",
  "dist/social/",
  "dist/tokens/",
  "dist/angle-games/",
  "dist/schemas/",
  "dist/manifest/",
  "dist/DESIGN.md",
];

const MANIFEST_LEAK_MARKERS = [
  "validateBrandManifest",
  "BrandManifestError",
  "brand-manifest-v1",
  "DEFAULT_CLIENT_CDN_BASE",
  "extractSiteBrand",
  "buildBrandTemplate",
  "planBrandPublish",
  "BrandPublishError",
  "runManifestCli",
];

/** Inspects packed tarball file paths for one @angleos/* package. Returns violation messages (empty = ok). */
export function inspectPackFiles(pkgName, paths) {
  const violations = [];
  for (const p of paths) {
    for (const { re, reason } of BANNED_PACK_PATTERNS) {
      if (re.test(p)) violations.push(`${pkgName}: banned file "${p}" (${reason})`);
    }
    if (pkgName === "@angleos/brand") {
      const allowed = BRAND_ALLOWED_PREFIXES.some((prefix) => (prefix.endsWith("/") ? p.startsWith(prefix) : p === prefix));
      if (!allowed) violations.push(`${pkgName}: unexpected file "${p}" outside the Angle allow-list`);
    }
  }
  return violations;
}

/** Runs `npm pack --dry-run --json --ignore-scripts` on every workspace package and inspects every packed file. */
export function checkAllPackedTarballs(rootDir = repoRoot) {
  const packagesDir = join(rootDir, "packages");
  const pkgDirs = readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(packagesDir, d.name, "package.json")))
    .map((d) => join(packagesDir, d.name))
    .sort();

  const summary = [];
  const violations = [];
  for (const dir of pkgDirs) {
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: dir, encoding: "utf8" }),
    );
    const paths = pack.files.map((f) => f.path);
    violations.push(...inspectPackFiles(pkg.name, paths));
    summary.push({ name: pkg.name, files: paths.length, unpackedSize: pack.unpackedSize });
  }
  if (violations.length) {
    throw new Error(`npm pack inspection failed:\n  - ${violations.join("\n  - ")}`);
  }
  return summary;
}

/** Fails if any tracked package adds a new runtime dependency beyond `baseline.runtimeDependencies`. */
export function checkRuntimeDependencies(rootDir = repoRoot, baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"))) {
  const packagesDir = join(rootDir, "packages");
  const violations = [];
  for (const [pkgName, allowedDeps] of Object.entries(baseline.runtimeDependencies)) {
    const shortName = pkgName.replace(/^@angleos\//, "");
    const pkgJson = JSON.parse(readFileSync(join(packagesDir, shortName, "package.json"), "utf8"));
    const current = Object.keys(pkgJson.dependencies ?? {}).sort();
    const allowedSet = new Set(allowedDeps);
    const added = current.filter((d) => !allowedSet.has(d));
    if (added.length) {
      violations.push(`${pkgName}: new runtime dependency(ies) not in baseline: ${added.join(", ")}`);
    }
  }
  if (violations.length) {
    throw new Error(`Runtime dependency check failed:\n  - ${violations.join("\n  - ")}`);
  }
}

function walkJsFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsFiles(full));
    else if (entry.isFile() && /\.[cm]?js$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** Fails if any main entry of @angleos/brand, @angleos/ui or @angleos/email imports the manifest subpath or validator. */
export function checkNoMainEntryImportsManifest(rootDir = repoRoot) {
  const violations = [];
  const brandMainFiles = [
    "lib/index.js",
    "lib/brand.js",
    "lib/marks.js",
    "lib/svg.js",
    "lib/theme.js",
    "lib/react.js",
    "lib/og.js",
    "lib/signature.js",
    "lib/fonts.js",
  ];
  for (const rel of brandMainFiles) {
    const full = join(rootDir, "packages/brand", rel);
    if (!existsSync(full)) continue;
    const src = readFileSync(full, "utf8");
    if (/(?:from|\bimport(?:\s*\()?)\s*["'][^"']*(?:manifest|angle-design)/.test(src)) {
      violations.push(`packages/brand/${rel} imports the optional manifest subpath`);
    }
  }
  // Also keep the manifest runtime loader (lib/manifest.js) isolated from the CLI / website-extraction / publish subpaths.
  const manifestRuntime = join(rootDir, "packages/brand/lib/manifest.js");
  if (existsSync(manifestRuntime)) {
    const src = readFileSync(manifestRuntime, "utf8");
    if (/(?:from|\bimport(?:\s*\()?)\s*["'][^"']*manifest-(?:init|publish|cli)/.test(src)) {
      violations.push("packages/brand/lib/manifest.js imports the manifest init/publish/CLI module");
    }
  }
  for (const pkg of ["ui", "email"]) {
    for (const file of walkJsFiles(join(rootDir, "packages", pkg, "dist"))) {
      const src = readFileSync(file, "utf8");
      if (/@angleos\/brand\/manifest|dist\/manifest\/validator|manifest-(?:init|publish|cli)/.test(src)) {
        violations.push(`${file} imports @angleos/brand/manifest`);
      }
    }
  }
  if (violations.length) {
    throw new Error(`Subpath isolation check failed:\n  - ${violations.join("\n  - ")}`);
  }
}

/** Bundles a fixture app importing @angleos/ui and @angleos/email (without the manifest subpath) via Vite. */
export async function measureFixtureBundle(rootDir = repoRoot, { entryCode = FIXTURE_ENTRY } = {}) {
  const entry = "\0fixture-app";
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root: rootDir,
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      write: false,
      minify: true,
      rollupOptions: {
        input: entry,
        external: [/^node:/, /^react($|\/)/, /^react-dom($|\/)/, /^react-email($|\/)/],
      },
    },
    plugins: [
      {
        name: "no-bloat-fixture",
        resolveId: (id) => (id === entry ? id : null),
        load: (id) => (id === entry ? entryCode : null),
      },
    ],
  });
  const chunks = (Array.isArray(result) ? result : [result])
    .flatMap((output) => output.output)
    .filter((c) => c.type === "chunk");
  const code = chunks.map((c) => c.code).join("\n");
  return {
    rawBytes: Buffer.byteLength(code),
    gzipBytes: gzipSync(code, { level: 9 }).length,
    code,
  };
}

/** Checks that the fixture bundle has no manifest leak and does not exceed `baseline.bundle`. */
export async function checkBundleSize(
  rootDir = repoRoot,
  baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")),
  opts = {},
) {
  const measured = await measureFixtureBundle(rootDir, opts);
  const violations = [];
  for (const marker of MANIFEST_LEAK_MARKERS) {
    if (measured.code.includes(marker)) {
      violations.push(`manifest symbol "${marker}" leaked into the ui+email bundle`);
    }
  }
  if (measured.rawBytes > baseline.bundle.rawBytes) {
    violations.push(
      `bundle raw size increased: ${measured.rawBytes} B > baseline ${baseline.bundle.rawBytes} B (+${measured.rawBytes - baseline.bundle.rawBytes} B)`,
    );
  }
  if (measured.gzipBytes > baseline.bundle.gzipBytes) {
    violations.push(
      `bundle gzip size increased: ${measured.gzipBytes} B > baseline ${baseline.bundle.gzipBytes} B (+${measured.gzipBytes - baseline.bundle.gzipBytes} B)`,
    );
  }
  if (violations.length) {
    throw new Error(
      `Bundle size check failed:\n  - ${violations.join("\n  - ")}\n  If an intentional @angleos/ui or @angleos/email change grew the bundle (with no manifest leak), run: node scripts/check-no-bloat.mjs --update`,
    );
  }
  return measured;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  if (process.argv.includes("--update")) {
    checkNoMainEntryImportsManifest(repoRoot);
    const measured = await measureFixtureBundle(repoRoot);
    for (const marker of MANIFEST_LEAK_MARKERS) {
      if (measured.code.includes(marker)) {
        throw new Error(`Refusing to update baseline: manifest symbol "${marker}" leaked into the ui+email bundle`);
      }
    }
    const next = { ...baseline, bundle: { rawBytes: measured.rawBytes, gzipBytes: measured.gzipBytes } };
    writeFileSync(BASELINE_PATH, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`updated ${BASELINE_PATH}: ${measured.rawBytes} B raw / ${measured.gzipBytes} B gzip`);
  } else {
    const packed = checkAllPackedTarballs(repoRoot);
    checkRuntimeDependencies(repoRoot, baseline);
    checkNoMainEntryImportsManifest(repoRoot);
    const bundle = await checkBundleSize(repoRoot, baseline);
    console.log(
      `no-bloat ok: ${packed.map((p) => `${p.name} (${p.files} files)`).join(", ")}; ` +
        `ui+email bundle ${bundle.rawBytes} B raw / ${bundle.gzipBytes} B gzip ` +
        `(baseline ${baseline.bundle.rawBytes} B / ${baseline.bundle.gzipBytes} B)`,
    );
  }
}
