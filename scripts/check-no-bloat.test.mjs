// Tests for scripts/check-no-bloat.mjs (design#215): verifies all checks pass on the workspace AND proves they fail
// when a client fixture file is added to `files`, when a runtime dependency is added, or when a main entry imports
// `@angleos/brand/manifest`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BASELINE_PATH,
  FIXTURE_ENTRY,
  checkAllPackedTarballs,
  checkBundleSize,
  checkNoMainEntryImportsManifest,
  checkRuntimeDependencies,
  inspectPackFiles,
} from "./check-no-bloat.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));

test("npm pack inspection passes for every @angleos/* package and contains no client fixture files", () => {
  const packed = checkAllPackedTarballs(repoRoot);
  const names = packed.map((p) => p.name).sort();
  assert.deepEqual(names, ["@angleos/brand", "@angleos/email", "@angleos/lighthouse-config", "@angleos/print", "@angleos/seo", "@angleos/ui"]);
});

test("npm pack inspection fails when a client fixture file is added to package files", () => {
  const tmp = mkdtempSync(join(tmpdir(), "no-bloat-pack-"));
  try {
    mkdirSync(join(tmp, "tests/fixtures/saltmarsh"), { recursive: true });
    writeFileSync(join(tmp, "tests/fixtures/saltmarsh/brand.json"), '{"slug":"saltmarsh"}\n');
    writeFileSync(
      join(tmp, "package.json"),
      JSON.stringify({ name: "@angleos/brand", version: "0.0.0-test", files: ["tests/fixtures/saltmarsh/"] }),
    );
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: tmp, encoding: "utf8" }),
    );
    const violations = inspectPackFiles("@angleos/brand", pack.files.map((f) => f.path));
    assert.ok(violations.length > 0, "expected pack inspection to reject packed Saltmarsh fixture");
    assert.match(violations.join("\n"), /saltmarsh|brand\.json|fixtures|allow-list/i);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // Also fails for any non-Angle client file added to @angleos/ui or @angleos/email
  assert.ok(inspectPackFiles("@angleos/ui", ["dist/index.js", "brands/acme/logo.svg"]).length > 0);
  assert.ok(inspectPackFiles("@angleos/email", ["dist/index.js", "dist/saltmarsh-logo.png"]).length > 0);
});

test("runtime dependency check passes for @angleos/brand, @angleos/ui and @angleos/email, and fails on any new dependency", () => {
  assert.doesNotThrow(() => checkRuntimeDependencies(repoRoot, baseline));

  const tmp = mkdtempSync(join(tmpdir(), "no-bloat-deps-"));
  try {
    for (const pkg of ["brand", "ui", "email"]) {
      mkdirSync(join(tmp, "packages", pkg), { recursive: true });
      const orig = JSON.parse(readFileSync(join(repoRoot, "packages", pkg, "package.json"), "utf8"));
      if (pkg === "ui") orig.dependencies = { ...orig.dependencies, ajv: "^8.20.0" };
      writeFileSync(join(tmp, "packages", pkg, "package.json"), JSON.stringify(orig));
    }
    assert.throws(() => checkRuntimeDependencies(tmp, baseline), /new runtime dependency\(ies\) not in baseline: ajv/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("subpath isolation passes on the workspace and fails when a main entry imports @angleos/brand/manifest", () => {
  assert.doesNotThrow(() => checkNoMainEntryImportsManifest(repoRoot));

  const tmp = mkdtempSync(join(tmpdir(), "no-bloat-isolation-"));
  try {
    mkdirSync(join(tmp, "packages/brand/lib"), { recursive: true });
    writeFileSync(join(tmp, "packages/brand/lib/index.js"), 'export * from "./manifest.js";\n');
    assert.throws(() => checkNoMainEntryImportsManifest(tmp), /imports the optional manifest subpath/);

    // Bare side-effect import is caught too
    writeFileSync(join(tmp, "packages/brand/lib/index.js"), 'import "./manifest.js";\n');
    assert.throws(() => checkNoMainEntryImportsManifest(tmp), /imports the optional manifest subpath/);

    // Runtime manifest loader importing the CLI / init / publish module is caught too
    writeFileSync(join(tmp, "packages/brand/lib/index.js"), 'export const x = 1;\n');
    writeFileSync(join(tmp, "packages/brand/lib/manifest.js"), 'import "./manifest-cli.js";\n');
    assert.throws(() => checkNoMainEntryImportsManifest(tmp), /imports the manifest init\/publish\/CLI module/);
    writeFileSync(join(tmp, "packages/brand/lib/manifest.js"), 'import "./manifest-publish.js";\n');
    assert.throws(() => checkNoMainEntryImportsManifest(tmp), /imports the manifest init\/publish\/CLI module/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("fixture bundle importing @angleos/ui and @angleos/email matches baseline with zero bloat, and fails if the manifest subpath is imported", async () => {
  const measured = await checkBundleSize(repoRoot, baseline);
  assert.ok(measured.rawBytes <= baseline.bundle.rawBytes);
  assert.ok(measured.gzipBytes <= baseline.bundle.gzipBytes);

  // Simulating a main entry importing the optional manifest subpath increases bundle size and leaks manifest symbols
  const leakyEntry = `${FIXTURE_ENTRY}\nimport { createBrand, validateBrandManifest } from "@angleos/brand/manifest";\nconsole.log(createBrand, validateBrandManifest);\n`;
  await assert.rejects(
    () => checkBundleSize(repoRoot, baseline, { entryCode: leakyEntry }),
    /Bundle size check failed/,
  );
});

test("CLI runs when invoked through a symlink instead of silently exiting 0", () => {
  const tmp = mkdtempSync(join(tmpdir(), "no-bloat-symlink-"));
  try {
    const link = join(tmp, "check-no-bloat");
    symlinkSync(join(repoRoot, "scripts/check-no-bloat.mjs"), link);
    const res = spawnSync(process.execPath, [link], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /^no-bloat ok:/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
