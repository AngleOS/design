// Client brand CDN publisher (`brand publish` in lib/manifest-publish.js + lib/manifest-cli.js) and reusable workflow
// (.github/workflows/publish-client-brand.yml): stable content hashing, publish.public allow-list enforcement,
// symlink/extension rejection, dry-run and staged upload verification (never staging private or unlisted files),
// resolved manifest -> createBrand().toEmailTheme(), and stubbed-rclone execution of the reusable workflow's upload
// step (copy only, --no-traverse, immutable headers, optional session_token, non-deletion on republish, S3 portability).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BrandManifestError, createBrand } from "@angleos/brand/manifest";
import { runManifestCli } from "@angleos/brand/manifest/cli";
import { initBrand } from "@angleos/brand/manifest/init";
import {
  BrandPublishError,
  CLIENT_CDN_BASE,
  IMMUTABLE_CACHE_CONTROL,
  contentTypeForAsset,
  hashBytes,
  hashFilename,
  isWithinPublicPaths,
  planBrandPublish,
  stageBrandPublish,
  verifyStagedPublish,
} from "@angleos/brand/manifest/publish";
import { lintWorkflows } from "../../../scripts/lint-workflows.mjs";

const brandRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const cliPath = join(brandRoot, "lib/manifest-cli.js");
const angleBrandCliPath = join(brandRoot, "lib/cli.js");
const workflowPath = join(repoRoot, ".github/workflows/publish-client-brand.yml");
const saltmarshFixture = join(brandRoot, "tests/fixtures/saltmarsh");

function withTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "brand-publish-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function copyFixtureWithPrivateFiles(destDir) {
  cpSync(saltmarshFixture, destDir, { recursive: true });
  mkdirSync(join(destDir, "private"), { recursive: true });
  mkdirSync(join(destDir, "unreleased"), { recursive: true });
  writeFileSync(join(destDir, "private/draft-logo.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n");
  writeFileSync(join(destDir, "private/secret-deck.png"), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  writeFileSync(join(destDir, "unreleased/v2-mark.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n");
  writeFileSync(join(destDir, "guidelines.pdf"), "%PDF-1.4 confidential\n");
  writeFileSync(join(destDir, "notes.md"), "# Internal notes\n");
  writeFileSync(join(destDir, "logo/.DS_Store"), "finder metadata\n");
}

function listAllFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(relative(dir, full).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

/** Extracts the bash script body of a named step from `.github/workflows/publish-client-brand.yml`. */
function extractWorkflowStepRun(source, stepName) {
  const lines = source.split(/\r?\n/);
  const stepIdx = lines.findIndex((l) => l.trim() === `- name: ${stepName}`);
  assert.ok(stepIdx >= 0, `workflow step "${stepName}" not found`);
  let runIdx = -1;
  for (let i = stepIdx + 1; i < lines.length; i++) {
    if (/^\s*-\s+name:/.test(lines[i])) break;
    if (/^\s*run:\s*\|\s*$/.test(lines[i])) {
      runIdx = i;
      break;
    }
  }
  assert.ok(runIdx >= 0, `workflow step "${stepName}" has no multiline run: | block`);
  const runIndent = lines[runIdx].match(/^(\s*)/)[1].length;
  const body = [];
  for (let i = runIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") {
      body.push("");
      continue;
    }
    const indent = line.match(/^(\s*)/)[1].length;
    if (indent <= runIndent) break;
    body.push(line.slice(runIndent + 2));
  }
  return body.join("\n").trim() + "\n";
}

test("content hashing is stable and inserts the 8-char SHA-256 hex digest before the extension", () => {
  const sample = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 10\"/>\n");
  const a = hashBytes(sample);
  const b = hashBytes(sample);
  assert.deepEqual(a, b);
  assert.match(a.sha256, /^[0-9a-f]{64}$/);
  assert.equal(a.shortHash, a.sha256.slice(0, 8));
  assert.equal(hashFilename("logo/acme-horizontal.svg", a.shortHash), `logo/acme-horizontal.${a.shortHash}.svg`);
  assert.equal(hashFilename("acme.png", "3f9a1c2e"), "acme.3f9a1c2e.png");

  assert.throws(() => hashFilename("../escape.svg", "3f9a1c2e"), BrandPublishError);
  assert.throws(() => hashFilename("/abs.svg", "3f9a1c2e"), BrandPublishError);
  assert.throws(() => hashFilename("logo/.hidden.svg", "3f9a1c2e"), BrandPublishError);
  assert.throws(() => hashFilename("logo/no-ext", "3f9a1c2e"), BrandPublishError);
  assert.throws(() => hashFilename("logo/a.svg", "not-hex!"), BrandPublishError);

  // Two plans over the same fixture produce identical hashes and byte-for-byte identical resolved manifests.
  const plan1 = planBrandPublish({ baseDir: saltmarshFixture });
  const plan2 = planBrandPublish({ baseDir: saltmarshFixture });
  assert.equal(JSON.stringify(plan1.resolvedManifest), JSON.stringify(plan2.resolvedManifest));
  assert.equal(plan1.cdnBase, `${CLIENT_CDN_BASE}saltmarsh/`);

  // Changing one byte of one file changes ONLY that file's hash.
  withTmp((tmp) => {
    const dir = join(tmp, "brand");
    cpSync(saltmarshFixture, dir, { recursive: true });
    const before = planBrandPublish({ baseDir: dir });
    const logoPath = join(dir, "logo/saltmarsh-horizontal.svg");
    writeFileSync(logoPath, readFileSync(logoPath, "utf8") + " ");
    const after = planBrandPublish({ baseDir: dir });

    assert.notEqual(
      before.resolvedManifest.urls["logo/saltmarsh-horizontal.svg"],
      after.resolvedManifest.urls["logo/saltmarsh-horizontal.svg"],
    );
    assert.equal(
      before.resolvedManifest.urls["email/saltmarsh-email-light.png"],
      after.resolvedManifest.urls["email/saltmarsh-email-light.png"],
    );
  });
});

test("rejects manifests referencing paths outside publish.public, symlink escapes, and unsupported file extensions", () => {
  assert.equal(isWithinPublicPaths("logo/a.svg", ["logo/"]), true);
  assert.equal(isWithinPublicPaths("logos/a.svg", ["logo/"]), false);
  assert.equal(isWithinPublicPaths("logo/../private/a.svg", ["logo/"]), false);
  assert.equal(isWithinPublicPaths("logo/.DS_Store", ["logo/"]), false);
  assert.equal(contentTypeForAsset("logo/a.svg"), "image/svg+xml");
  assert.throws(() => contentTypeForAsset("logo/master.psd"), BrandPublishError);

  withTmp((tmp) => {
    const dir = join(tmp, "brand");
    copyFixtureWithPrivateFiles(dir);
    const baseManifest = JSON.parse(readFileSync(join(dir, "brand.json"), "utf8"));

    // 1. Horizontal logo outside publish.public
    const badLogo = structuredClone(baseManifest);
    badLogo.logos.horizontal = "private/draft-logo.svg";
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: badLogo }),
      (err) => err instanceof BrandPublishError && /\/logos\/horizontal.*outside publish\.public/.test(err.message),
    );

    // 2. Email logo outside publish.public
    const badEmail = structuredClone(baseManifest);
    badEmail.logos.email.light = "private/secret-deck.png";
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: badEmail }),
      (err) => err instanceof BrandPublishError && /\/logos\/email\/light.*outside publish\.public/.test(err.message),
    );

    // 3. Font file outside publish.public
    mkdirSync(join(dir, "private-fonts"), { recursive: true });
    writeFileSync(join(dir, "private-fonts/custom.woff2"), Buffer.from("wOF2"));
    const badFont = structuredClone(baseManifest);
    badFont.fonts[0].files = ["private-fonts/custom.woff2"];
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: badFont }),
      (err) => err instanceof BrandPublishError && /\/fonts\/0\/files\/0.*outside publish\.public/.test(err.message),
    );

    // 4. Empty publish.public
    const emptyPublic = structuredClone(baseManifest);
    emptyPublic.publish.public = [];
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: emptyPublic }),
      (err) => err instanceof BrandPublishError && /at least one/.test(err.message),
    );

    // 5. Directory entry without trailing slash
    const missingSlash = structuredClone(baseManifest);
    missingSlash.publish.public = ["logo", "email/"];
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: missingSlash }),
      (err) => err instanceof BrandPublishError && /trailing "\/"|outside publish\.public/.test(err.message),
    );

    // 6. Path traversal in publish.public (rejected by schema)
    const traversal = structuredClone(baseManifest);
    traversal.publish.public = ["../outside/", "logo/", "email/"];
    assert.throws(
      () => planBrandPublish({ baseDir: dir, manifest: traversal }),
      (err) => err instanceof BrandPublishError && /Invalid brand manifest/.test(err.message),
    );

    // 7. Symlink inside publish.public escaping to private/ (both directory entry and single-file entry)
    const symlinkDir = join(tmp, "brand-symlink");
    copyFixtureWithPrivateFiles(symlinkDir);
    symlinkSync(join(symlinkDir, "private/draft-logo.svg"), join(symlinkDir, "logo/leak.svg"));
    assert.throws(
      () => planBrandPublish({ baseDir: symlinkDir }),
      (err) => err instanceof BrandPublishError && /Symlink escapes/.test(err.message),
    );
    const singleFileSymlinkManifest = structuredClone(baseManifest);
    singleFileSymlinkManifest.publish.public = ["logo/leak.svg", "logo/", "email/"];
    assert.throws(
      () => planBrandPublish({ baseDir: symlinkDir, manifest: singleFileSymlinkManifest }),
      (err) => err instanceof BrandPublishError && /Symlink escapes/.test(err.message),
    );

    // 7b. Symlinked publish.public directory entry pointing to private/ or baseDir (.) or via symlinked parent segment
    const symlinkDirEntry = join(tmp, "brand-symlink-dir");
    copyFixtureWithPrivateFiles(symlinkDirEntry);
    rmSync(join(symlinkDirEntry, "logo"), { recursive: true, force: true });
    symlinkSync(join(symlinkDirEntry, "private"), join(symlinkDirEntry, "logo"));
    assert.throws(
      () => planBrandPublish({ baseDir: symlinkDirEntry }),
      (err) => err instanceof BrandPublishError && /Symlink escapes/.test(err.message),
    );

    const symlinkDotDir = join(tmp, "brand-symlink-dot");
    copyFixtureWithPrivateFiles(symlinkDotDir);
    rmSync(join(symlinkDotDir, "logo"), { recursive: true, force: true });
    symlinkSync(symlinkDotDir, join(symlinkDotDir, "logo"));
    assert.throws(
      () => planBrandPublish({ baseDir: symlinkDotDir }),
      (err) => err instanceof BrandPublishError && /Symlink escapes/.test(err.message),
    );

    const symlinkParentDir = join(tmp, "brand-symlink-parent");
    copyFixtureWithPrivateFiles(symlinkParentDir);
    mkdirSync(join(symlinkParentDir, "private/logo"), { recursive: true });
    writeFileSync(join(symlinkParentDir, "private/logo/leak.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>\n');
    symlinkSync(join(symlinkParentDir, "private"), join(symlinkParentDir, "assets"));
    const nestedPublicManifest = structuredClone(baseManifest);
    nestedPublicManifest.publish.public = ["logo/", "email/", "assets/logo/"];
    assert.throws(
      () => planBrandPublish({ baseDir: symlinkParentDir, manifest: nestedPublicManifest }),
      (err) => err instanceof BrandPublishError && /Symlink escapes/.test(err.message),
    );

    // 8. Unsupported source file extension accidentally placed inside publish.public
    const psdDir = join(tmp, "brand-psd");
    copyFixtureWithPrivateFiles(psdDir);
    writeFileSync(join(psdDir, "logo/master.psd"), "8BPS");
    assert.throws(
      () => planBrandPublish({ baseDir: psdDir }),
      (err) => err instanceof BrandPublishError && /Unsupported file extension.*logo\/master\.psd/.test(err.message),
    );

    // 9. Rejects cdnBase with query string, fragment, or non-https protocol
    assert.throws(
      () => planBrandPublish({ baseDir: dir, cdnBase: "http://cdn.anglehq.net/brands/saltmarsh/" }),
      (err) => err instanceof BrandPublishError && /must use https:/.test(err.message),
    );
    assert.throws(
      () => planBrandPublish({ baseDir: dir, cdnBase: "https://cdn.anglehq.net/brands/saltmarsh/?v=1" }),
      (err) => err instanceof BrandPublishError && /query string or fragment/.test(err.message),
    );
  });
});

test("dry-run and staged publish never include private or unlisted files, and verifyStagedPublish blocks stray files", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "brand-publish-test-"));
  try {
    const dir = join(tmp, "brand");
    copyFixtureWithPrivateFiles(dir);
    const stageDir = join(tmp, "stage");
    const planDir = join(tmp, "plan");
    const outPath = join(tmp, "brand.resolved.json");

    // Dry run via CLI writes nothing to disk and reports only publish.public files.
    const dryOutLines = [];
    const dryErrLines = [];
    const dryCode = await runManifestCli(
      ["publish", "--manifest", join(dir, "brand.json"), "--stage", stageDir, "--plan-dir", planDir, "--out", outPath, "--dry-run"],
      { log: (s) => dryOutLines.push(s), error: (s) => dryErrLines.push(s), cwd: tmp },
    );
    const dryOut = dryOutLines.join("\n");
    const dryErr = dryErrLines.join("\n");
    assert.equal(dryCode, 0, dryErr);
    assert.equal(existsSync(stageDir), false, "dry-run must not create stageDir");
    assert.equal(existsSync(planDir), false, "dry-run must not create planDir");
    assert.equal(existsSync(outPath), false, "dry-run must not write resolved manifest");
    assert.match(dryOut, /logo\/saltmarsh-horizontal\.[0-9a-f]{8}\.svg/);
    assert.match(dryOut, /email\/saltmarsh-email-light\.[0-9a-f]{8}\.png/);
    for (const forbidden of ["private", "unreleased", "guidelines.pdf", "notes.md", ".DS_Store", "theme.css", "brand.json"]) {
      assert.ok(!dryOut.includes(forbidden), `dry-run output leaked unlisted file "${forbidden}"`);
    }

    // Staged run via CLI stages ONLY hashed publish.public files, writes TSV plan, and writes resolved manifest.
    const stageOutLines = [];
    const stageErrLines = [];
    const stageCode = await runManifestCli(
      ["brand", "publish", "--manifest", join(dir, "brand.json"), "--stage", stageDir, "--plan-dir", planDir, "--out", outPath],
      { log: (s) => stageOutLines.push(s), error: (s) => stageErrLines.push(s), cwd: tmp },
    );
    const stageErr = stageErrLines.join("\n");
    assert.equal(stageCode, 0, stageErr);

    const stagedFiles = listAllFiles(stageDir);
    assert.equal(stagedFiles.length, 7); // 5 SVGs in logo/ + 2 PNGs in email/
    for (const f of stagedFiles) {
      assert.match(f, /^(?:logo|email)\/saltmarsh-[a-z-]+\.[0-9a-f]{8}\.(?:svg|png)$/);
    }
    for (const forbidden of ["private", "unreleased", "guidelines", "notes", "DS_Store", "theme.css", "brand.json"]) {
      assert.ok(!stagedFiles.some((f) => f.includes(forbidden)), `staged dir leaked "${forbidden}"`);
    }

    // Check TSV plan lines and rclone list files.
    const planLines = stageOutLines;
    assert.equal(planLines.length, 2); // image/png and image/svg+xml
    const listedFiles = [];
    for (const line of planLines) {
      const [listFile, cacheControl, contentType] = line.split("\t");
      assert.equal(cacheControl, IMMUTABLE_CACHE_CONTROL);
      assert.ok(contentType === "image/png" || contentType === "image/svg+xml");
      const entries = readFileSync(listFile, "utf8").trim().split("\n");
      listedFiles.push(...entries);
    }
    assert.deepEqual(listedFiles.sort(), stagedFiles);

    // Belt-and-suspenders: verifyStagedPublish throws if an unexpected file sits in stageDir, and re-staging into a
    // non-empty stageDir is refused.
    const plan = planBrandPublish({ baseDir: dir });
    assert.doesNotThrow(() => verifyStagedPublish(stageDir, plan));
    writeFileSync(join(stageDir, "private-leak.txt"), "oops");
    assert.throws(() => verifyStagedPublish(stageDir, plan), /unexpected staged file.*private-leak\.txt/);
    assert.throws(() => stageBrandPublish(plan, { stageDir }), /must be empty/);

    // CLI exits 1 when manifest references a path outside publish.public.
    const badManifestPath = join(tmp, "bad-brand.json");
    const bad = JSON.parse(readFileSync(join(dir, "brand.json"), "utf8"));
    bad.logos.horizontal = "private/draft-logo.svg";
    writeFileSync(badManifestPath, JSON.stringify(bad, null, 2));
    const badErrLines = [];
    const badCode = await runManifestCli(["publish", "--manifest", badManifestPath, "--dir", dir, "--dry-run"], {
      log: () => {},
      error: (s) => badErrLines.push(s),
      cwd: tmp,
    });
    assert.equal(badCode, 1);
    assert.match(badErrLines.join("\n"), /outside publish\.public/);

    // Also works through `angle-brand publish` delegation and a symlinked `brand` bin.
    const angleBrandOut = execFileSync(
      process.execPath,
      [angleBrandCliPath, "publish", "--manifest", join(dir, "brand.json"), "--dry-run"],
      { encoding: "utf8" },
    );
    assert.match(angleBrandOut, /brand publish \(dry-run\): saltmarsh/);
    const brandBinLink = join(tmp, "brand-bin");
    symlinkSync(cliPath, brandBinLink);
    const symlinkOut = execFileSync(
      brandBinLink,
      ["publish", "--manifest", join(dir, "brand.json"), "--dry-run", "--json"],
      { encoding: "utf8" },
    );
    assert.equal(JSON.parse(symlinkOut).slug, "saltmarsh");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("resolved manifest's hashed CDN URLs feed createBrand().toEmailTheme()", () => {
  withTmp((tmp) => {
    const outPath = join(tmp, "brand.resolved.json");
    const stdout = execFileSync(
      process.execPath,
      [cliPath, "publish", "--manifest", join(saltmarshFixture, "brand.json"), "--out", outPath],
      { encoding: "utf8" },
    );
    assert.match(stdout, /saltmarsh/);
    const resolvedManifest = JSON.parse(readFileSync(outPath, "utf8"));
    const manifest = JSON.parse(readFileSync(join(saltmarshFixture, "brand.json"), "utf8"));

    assert.equal(resolvedManifest.version, 1);
    assert.equal(resolvedManifest.slug, "saltmarsh");
    assert.match(
      resolvedManifest.logos.email.light,
      /^https:\/\/cdn\.anglehq\.net\/brands\/saltmarsh\/email\/saltmarsh-email-light\.[0-9a-f]{8}\.png$/,
    );
    assert.match(
      resolvedManifest.logos.email.dark,
      /^https:\/\/cdn\.anglehq\.net\/brands\/saltmarsh\/email\/saltmarsh-email-dark\.[0-9a-f]{8}\.png$/,
    );

    // Pass resolvedManifest at createBrand() time.
    const brandWithResolved = createBrand(manifest, { baseDir: saltmarshFixture, resolvedManifest });
    const emailTheme = brandWithResolved.toEmailTheme();
    assert.equal(emailTheme.logo.src, resolvedManifest.logos.email.light);
    assert.equal(emailTheme.logo.darkSrc, resolvedManifest.logos.email.dark);

    // Also works when passed directly to toEmailTheme({ resolvedManifest }).
    const brandPlain = createBrand(manifest, { baseDir: saltmarshFixture });
    assert.equal(
      brandPlain.toEmailTheme().logo.src,
      "https://cdn.anglehq.net/brands/saltmarsh/email/saltmarsh-email-light.png",
    );
    const emailFromOption = brandPlain.toEmailTheme({ resolvedManifest });
    assert.equal(emailFromOption.logo.src, resolvedManifest.logos.email.light);
    assert.equal(emailFromOption.logo.darkSrc, resolvedManifest.logos.email.dark);

    // Rejects wrong slug, missing email logo entry, or non-https URL in resolvedManifest.
    assert.throws(
      () => createBrand(manifest, { baseDir: saltmarshFixture, resolvedManifest: { ...resolvedManifest, slug: "other" } }),
      (err) => err instanceof BrandManifestError && /slug.*other.*saltmarsh/.test(err.message),
    );
    const missingLight = structuredClone(resolvedManifest);
    delete missingLight.urls["email/saltmarsh-email-light.png"];
    assert.throws(
      () => createBrand(manifest, { baseDir: saltmarshFixture, resolvedManifest: missingLight }),
      (err) => err instanceof BrandManifestError && /missing URL for "email\/saltmarsh-email-light\.png"/.test(err.message),
    );
    const httpUrl = structuredClone(resolvedManifest);
    httpUrl.urls["email/saltmarsh-email-light.png"] = "http://cdn.anglehq.net/brands/saltmarsh/email/a.png";
    assert.throws(
      () => createBrand(manifest, { baseDir: saltmarshFixture, resolvedManifest: httpUrl }),
      (err) => err instanceof BrandManifestError && /must use https:/.test(err.message),
    );
  });
});

test("reusable workflow passes lint-workflows and stubbed rclone proves copy-only, immutable headers, session_token, S3 portability, and no deletes on republish", () => {
  assert.deepEqual(lintWorkflows([workflowPath]), []);

  const wfSource = readFileSync(workflowPath, "utf8");
  assert.match(wfSource, /workflow_call:/);
  assert.doesNotMatch(wfSource, /\brclone\s+(?:sync|delete|deletefile|purge)\b/);
  // Never name custom env vars RCLONE_* (design#60).
  assert.doesNotMatch(wfSource, /^\s+RCLONE_(?!CONFIG_R2_)/m);

  // Fallback CLI install must resolve @angleos/* from packages.anglehq.net (mirrors every release; works before and after design#92).
  const cliInstallScript = extractWorkflowStepRun(wfSource, "Locate or install brand CLI");
  assert.match(cliInstallScript, /--@angleos:registry=https:\/\/packages\.anglehq\.net\//);
  withTmp((tmp) => {
    const repoDir = join(tmp, "caller-repo");
    const runnerTemp = join(tmp, "runner-temp");
    const binDir = join(tmp, "bin");
    const npmLog = join(tmp, "npm-args.json");
    const ghOutput = join(tmp, "github-output");
    mkdirSync(repoDir, { recursive: true });
    mkdirSync(runnerTemp, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(ghOutput, "");
    const stubNpm = join(binDir, "npm");
    writeFileSync(
      stubNpm,
      `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
fs.writeFileSync(process.env.NPM_LOG, JSON.stringify(args));
const prefixIdx = args.indexOf("--prefix");
const prefixDir = args[prefixIdx + 1];
const binPath = path.join(prefixDir, "node_modules/.bin/angle-brand-manifest");
fs.mkdirSync(path.dirname(binPath), { recursive: true });
fs.writeFileSync(binPath, "#!/bin/sh\\nexit 0\\n");
fs.chmodSync(binPath, 0o755);
`,
    );
    chmodSync(stubNpm, 0o755);
    execFileSync("bash", ["-c", cliInstallScript], {
      cwd: repoDir,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        RUNNER_TEMP: runnerTemp,
        GITHUB_OUTPUT: ghOutput,
        BRAND_PACKAGE: "@angleos/brand",
        NPM_LOG: npmLog,
      },
      encoding: "utf8",
    });
    const npmArgs = JSON.parse(readFileSync(npmLog, "utf8"));
    assert.equal(npmArgs[0], "install");
    assert.ok(npmArgs.includes("--ignore-scripts"));
    assert.ok(npmArgs.includes("--@angleos:registry=https://packages.anglehq.net/"));
    assert.equal(npmArgs.at(-1), "@angleos/brand");
    assert.match(readFileSync(ghOutput, "utf8"), /bin=.*brand-cli\/node_modules\/\.bin\/angle-brand-manifest/);
  });

  const uploadScript = extractWorkflowStepRun(wfSource, "Upload hashed public assets (rclone copy only, no deletes)");

  withTmp((tmp) => {
    const brandDir = join(tmp, "brand");
    copyFixtureWithPrivateFiles(brandDir);

    // Stub rclone binary that asserts `copy`, records every invocation + RCLONE_CONFIG_R2_* env vars, and copies
    // `--files-from-raw` files into a mock S3 bucket directory without deleting anything.
    const binDir = join(tmp, "bin");
    const mockS3 = join(tmp, "mock-s3");
    const logFile = join(tmp, "rclone-calls.jsonl");
    mkdirSync(binDir, { recursive: true });
    mkdirSync(mockS3, { recursive: true });
    const stubRclone = join(binDir, "rclone");
    writeFileSync(
      stubRclone,
      `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
if (args[0] !== "copy") {
  console.error("FORBIDDEN rclone command: " + args[0]);
  process.exit(99);
}
const src = args[1];
const dest = args[2]; // r2:<bucket>/<prefix>
const filesFromIdx = args.indexOf("--files-from-raw");
const filesFrom = args[filesFromIdx + 1];
const headers = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--header-upload") headers.push(args[i + 1]);
}
const rcloneEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => k.startsWith("RCLONE_")).sort(),
);
const rels = fs.readFileSync(filesFrom, "utf8").trim().split("\\n").filter(Boolean);
const remotePath = dest.replace(/^r2:/, "");
for (const rel of rels) {
  const target = path.join(process.env.MOCK_S3_DIR, remotePath, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(src, rel), target);
}
fs.appendFileSync(process.env.RCLONE_LOG, JSON.stringify({ cmd: args[0], src, dest, rels, headers, args, env: rcloneEnv }) + "\\n");
`,
    );
    chmodSync(stubRclone, 0o755);

    const runWorkflowUpload = (runnerTemp, extraEnv) => {
      const env = {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        RUNNER_TEMP: runnerTemp,
        MOCK_S3_DIR: mockS3,
        RCLONE_LOG: logFile,
        RCLONE_CONFIG_R2_TYPE: "s3",
        RCLONE_CONFIG_R2_ACCESS_KEY_ID: "scoped-ak",
        RCLONE_CONFIG_R2_SECRET_ACCESS_KEY: "scoped-sk",
        RCLONE_CONFIG_R2_ENDPOINT: "https://account.r2.cloudflarestorage.com",
        RCLONE_CONFIG_R2_NO_CHECK_BUCKET: "true",
        ...extraEnv,
      };
      execFileSync("bash", ["-c", uploadScript], { env, encoding: "utf8" });
    };

    // Publish #1: Cloudflare R2 temporary credentials (with session_token) to default angle-cdn/brands/saltmarsh.
    const temp1 = join(tmp, "runner-1");
    mkdirSync(temp1, { recursive: true });
    const planOut1 = execFileSync(
      process.execPath,
      [
        cliPath,
        "publish",
        "--manifest", join(brandDir, "brand.json"),
        "--stage", join(temp1, "brand-stage"),
        "--plan-dir", join(temp1, "brand-plan"),
        "--out", join(temp1, "brand.resolved.json"),
      ],
      { encoding: "utf8" },
    );
    writeFileSync(join(temp1, "brand.plan"), planOut1);
    runWorkflowUpload(temp1, {
      BUCKET: "angle-cdn",
      PREFIX: "brands/saltmarsh",
      RCLONE_CONFIG_R2_PROVIDER: "Cloudflare",
      S3_REGION: "",
      SESSION_TOKEN: "r2-temp-session-token-123",
    });

    const resolved1 = JSON.parse(readFileSync(join(temp1, "brand.resolved.json"), "utf8"));
    const firstLightHashed = resolved1.assets["email/saltmarsh-email-light.png"].hashedPath;
    const calls1 = readFileSync(logFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(calls1.length, 2);
    for (const c of calls1) {
      assert.equal(c.cmd, "copy");
      assert.equal(c.dest, "r2:angle-cdn/brands/saltmarsh");
      assert.ok(c.args.includes("--no-traverse"));
      assert.ok(c.args.includes("--checksum"));
      assert.ok(c.args.includes("--s3-no-check-bucket"));
      assert.ok(c.headers.includes(`Cache-Control: ${IMMUTABLE_CACHE_CONTROL}`));
      assert.equal(c.env.RCLONE_CONFIG_R2_SESSION_TOKEN, "r2-temp-session-token-123");
      assert.equal(c.env.RCLONE_CONFIG_R2_PROVIDER, "Cloudflare");
      assert.equal(c.env.RCLONE_CONFIG_R2_REGION, undefined);
    }

    const bucket1Files = listAllFiles(join(mockS3, "angle-cdn/brands/saltmarsh"));
    assert.equal(bucket1Files.length, 7);
    assert.ok(bucket1Files.includes(firstLightHashed));
    for (const forbidden of ["private", "unreleased", "guidelines", "notes", "DS_Store", "theme.css", "brand.json"]) {
      assert.ok(!bucket1Files.some((f) => f.includes(forbidden)), `bucket leaked "${forbidden}"`);
    }

    // Publish #2 (republish after modifying email logo): earlier hashed file MUST NOT be deleted!
    const emailLightFile = join(brandDir, "email/saltmarsh-email-light.png");
    writeFileSync(emailLightFile, Buffer.concat([readFileSync(emailLightFile), Buffer.from("v2")]));

    const temp2 = join(tmp, "runner-2");
    mkdirSync(temp2, { recursive: true });
    const planOut2 = execFileSync(
      process.execPath,
      [
        cliPath,
        "publish",
        "--manifest", join(brandDir, "brand.json"),
        "--stage", join(temp2, "brand-stage"),
        "--plan-dir", join(temp2, "brand-plan"),
        "--out", join(temp2, "brand.resolved.json"),
      ],
      { encoding: "utf8" },
    );
    writeFileSync(join(temp2, "brand.plan"), planOut2);
    runWorkflowUpload(temp2, {
      BUCKET: "angle-cdn",
      PREFIX: "brands/saltmarsh",
      RCLONE_CONFIG_R2_PROVIDER: "Cloudflare",
      S3_REGION: "",
      SESSION_TOKEN: "",
    });

    const resolved2 = JSON.parse(readFileSync(join(temp2, "brand.resolved.json"), "utf8"));
    const secondLightHashed = resolved2.assets["email/saltmarsh-email-light.png"].hashedPath;
    assert.notEqual(secondLightHashed, firstLightHashed);

    const bucketAfterRepublish = listAllFiles(join(mockS3, "angle-cdn/brands/saltmarsh"));
    assert.ok(bucketAfterRepublish.includes(firstLightHashed), "republishing deleted earlier hashed email logo!");
    assert.ok(bucketAfterRepublish.includes(secondLightHashed), "republishing did not add new hashed email logo");
    assert.equal(bucketAfterRepublish.length, 8);

    // Publish #3: non-R2 S3 provider (Minio + region, custom bucket/prefix, no session_token).
    const temp3 = join(tmp, "runner-3");
    mkdirSync(temp3, { recursive: true });
    const planOut3 = execFileSync(
      process.execPath,
      [
        cliPath,
        "publish",
        "--manifest", join(brandDir, "brand.json"),
        "--cdn-base", "https://assets.saltmarsh.example/clients/saltmarsh/",
        "--stage", join(temp3, "brand-stage"),
        "--plan-dir", join(temp3, "brand-plan"),
        "--out", join(temp3, "brand.resolved.json"),
      ],
      { encoding: "utf8" },
    );
    writeFileSync(join(temp3, "brand.plan"), planOut3);
    runWorkflowUpload(temp3, {
      BUCKET: "custom-s3-bucket",
      PREFIX: "clients/saltmarsh",
      RCLONE_CONFIG_R2_PROVIDER: "Minio",
      RCLONE_CONFIG_R2_ENDPOINT: "https://s3.saltmarsh.example",
      S3_REGION: "us-east-1",
      SESSION_TOKEN: "",
    });

    const allCalls = readFileSync(logFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const minioCalls = allCalls.slice(-2);
    for (const c of minioCalls) {
      assert.equal(c.dest, "r2:custom-s3-bucket/clients/saltmarsh");
      assert.equal(c.env.RCLONE_CONFIG_R2_PROVIDER, "Minio");
      assert.equal(c.env.RCLONE_CONFIG_R2_REGION, "us-east-1");
      assert.equal(c.env.RCLONE_CONFIG_R2_SESSION_TOKEN, undefined);
    }
    assert.equal(listAllFiles(join(mockS3, "custom-s3-bucket/clients/saltmarsh")).length, 7);
  });
});

test("brand/ folders scaffolded by initBrand (template and --from-url with extensionless LICENSE) publish cleanly", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "brand-init-publish-"));
  try {
    // 1. Template mode: initBrand() -> planBrandPublish() -> stageBrandPublish()
    const tplDir = join(tmp, "harbor-tpl");
    await initBrand({ outDir: tplDir, name: "Harbor Co" });
    const tplPlan = planBrandPublish({ baseDir: tplDir });
    const tplStage = join(tmp, "tpl-stage");
    stageBrandPublish(tplPlan, { stageDir: tplStage });
    const tplLogical = tplPlan.files.map((f) => f.logicalPath).sort();
    assert.deepEqual(tplLogical, ["email/harbor-co-email-light.png", "logo/harbor-co-horizontal.svg"]);
    assert.equal(listAllFiles(tplStage).length, 2);

    // 2. --from-url mode where a hosted open font serves an extensionless `LICENSE` file
    const mockFetch = async (url) => {
      const u = new URL(String(url));
      if (u.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\n", { status: 200 });
      if (u.pathname === "/") {
        return new Response(
          `<!doctype html><html><head><title>Cove Studio</title><style>
            @font-face { font-family: "Cove Sans"; font-weight: 400; src: url("/fonts/cove-400.woff2") format("woff2"); }
            body { font-family: "Cove Sans", sans-serif; color: #111827; background: #FFFFFF; }
          </style></head><body><header><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32"><rect width="120" height="32" fill="#1D4ED8"/></svg></header></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (u.pathname === "/fonts/cove-400.woff2") {
        return new Response(Buffer.from("wOF2fakefontbytes"), { status: 200, headers: { "content-type": "font/woff2" } });
      }
      if (u.pathname === "/fonts/LICENSE") {
        return new Response("SIL Open Font License, Version 1.1\n", { status: 200, headers: { "content-type": "text/plain" } });
      }
      return new Response("Not Found", { status: 404 });
    };

    const urlDir = join(tmp, "cove-url");
    await initBrand({ outDir: urlDir, fromUrl: "https://cove.example/", fetch: mockFetch, rasterizeSvg: false });
    assert.ok(existsSync(join(urlDir, "fonts/CoveSans-LICENSE.txt")), "extensionless LICENSE saved as .txt");
    const urlPlan = planBrandPublish({ baseDir: urlDir });
    const urlStage = join(tmp, "url-stage");
    stageBrandPublish(urlPlan, { stageDir: urlStage });
    const urlLogical = urlPlan.files.map((f) => f.logicalPath).sort();
    assert.deepEqual(urlLogical, [
      "email/cove-studio-email-light.png",
      "fonts/CoveSans-400.woff2",
      "fonts/CoveSans-LICENSE.txt",
      "logo/cove-studio-horizontal.svg",
    ]);
    const licenseAsset = urlPlan.files.find((f) => f.logicalPath === "fonts/CoveSans-LICENSE.txt");
    assert.equal(licenseAsset?.contentType, "text/plain; charset=utf-8");
    assert.equal(listAllFiles(urlStage).length, 4);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
