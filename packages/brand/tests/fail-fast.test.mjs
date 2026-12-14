// Fail-fast negative contract tests for @angleos/brand CLIs and asset/option lookups (AngleOS/projects#1481).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fills, heightAt, hex, logoDataUri, logoParts, logoSvg, place } from "@angleos/brand";
import { colourwayPairs as angleGamesColourwayPairs, themePairs as angleGamesThemePairs } from "@angleos/brand/angle-games";
import { themeTres } from "@angleos/brand/angle-games/godot";
import { angleBrand, createBrand } from "@angleos/brand/manifest";
import { angleGamesLogoSvg, ogLogo, ogMotif, ogPreset, ogTheme } from "@angleos/brand/og";

const root = new URL("..", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const saltmarshDir = join(root, "tests/fixtures/saltmarsh");
const saltmarshManifest = JSON.parse(readFileSync(join(saltmarshDir, "brand.json"), "utf8"));

const INVALID_KEYS = ["__invalid__", "invalid", "toString", "constructor", ""];

function runBin(binRelPath, args) {
  return spawnSync(process.execPath, [join(root, binRelPath), ...args], { encoding: "utf8" });
}

test("every exported @angleos/brand CLI binary exits non-zero on unknown options and subcommands", () => {
  const bins = Object.entries(pkg.bin);
  assert.ok(bins.length > 0, "package.json declares bin entries");

  for (const [name, relPath] of bins) {
    assert.ok(existsSync(join(root, relPath)), `${name} -> ${relPath} exists`);
    for (const args of [["--__invalid__"], ["__invalid__"], ["toString"], ["constructor"]]) {
      const res = runBin(relPath, args);
      assert.notEqual(res.status, 0, `${name} ${args.join(" ")} must exit non-zero`);
    }
  }
});

test("angle-brand CLI rejects unknown/prototype sets, extra unknown flags, and invalid subcommand option values", () => {
  const tmp = mkdtempSync(join(tmpdir(), "angle-brand-fail-fast-"));
  try {
    // Unknown and prototype set names must fail without creating the target directory.
    for (const badSet of ["__invalid__", "invalid", "toString", "constructor"]) {
      const outDir = join(tmp, `set-${badSet}`);
      const res = runBin("lib/cli.js", [badSet, outDir]);
      assert.notEqual(res.status, 0, `angle-brand ${badSet} must exit non-zero`);
      assert.equal(existsSync(outDir), false, `angle-brand ${badSet} must not create output dir`);
    }

    // Extra trailing/unknown flags on a valid copy command must fail instead of being silently ignored.
    const extraDir = join(tmp, "web-extra");
    const extraRes = runBin("lib/cli.js", ["web", extraDir, "--__invalid__"]);
    assert.notEqual(extraRes.status, 0, "angle-brand web <dir> --__invalid__ must exit non-zero");
    assert.equal(existsSync(extraDir), false, "extra unknown flag must not create output dir");

    // Subcommand flag validation
    const baseSig = ["signature", "--name", "Ada Example", "--email", "ada@example.com"];
    for (const args of [
      [...baseSig, "--__invalid__"],
      [...baseSig, "--logo", "__invalid__"],
      [...baseSig, "--logo", "toString"],
      [...baseSig, "--logo", ""],
      ["angle-games-godot", join(tmp, "godot"), "--__invalid__"],
      ["angle-games-godot", join(tmp, "godot"), "--res", "not-a-res-path"],
      ["init", "--__invalid__"],
      ["publish", "--__invalid__"],
      ["print", "--__invalid__"],
      ["print", "toString"],
    ]) {
      const res = runBin("lib/cli.js", args);
      assert.notEqual(res.status, 0, `angle-brand ${args.join(" ")} must exit non-zero`);
    }

    // brand / angle-brand-manifest subcommand unknown flags
    for (const args of [["init", "--__invalid__"], ["publish", "--__invalid__"]]) {
      const res = runBin("lib/manifest-cli.js", args);
      assert.notEqual(res.status, 0, `brand ${args.join(" ")} must exit non-zero`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("brand asset and option lookups throw on unknown and prototype colourway, lockup, palette, and theme keys", () => {
  const anglePrint = angleBrand().toPrint();
  const saltmarshPrint = createBrand(saltmarshManifest, { baseDir: saltmarshDir }).toPrint();

  for (const bad of INVALID_KEYS) {
    assert.throws(() => fills({ colourway: bad }), /no colourway/i, `fills colourway=${JSON.stringify(bad)}`);
    assert.throws(() => logoParts({ lockup: bad }), /no lockup/i, `logoParts lockup=${JSON.stringify(bad)}`);
    assert.throws(() => logoParts({ colourway: bad }), /no colourway/i, `logoParts colourway=${JSON.stringify(bad)}`);
    assert.throws(() => logoSvg({ lockup: bad }), /no lockup/i, `logoSvg lockup=${JSON.stringify(bad)}`);
    assert.throws(() => logoSvg({ colourway: bad }), /no colourway/i, `logoSvg colourway=${JSON.stringify(bad)}`);
    assert.throws(() => logoDataUri({ lockup: bad }), /no lockup/i, `logoDataUri lockup=${JSON.stringify(bad)}`);
    assert.throws(() => logoDataUri({ colourway: bad }), /no colourway/i, `logoDataUri colourway=${JSON.stringify(bad)}`);

    assert.throws(() => hex(bad), /no palette colour/i, `hex(${JSON.stringify(bad)})`);
    assert.throws(
      () => place(bad, { cx: 50, cy: 50, width: 100, mark: "#000000" }),
      /no lockup/i,
      `place(${JSON.stringify(bad)})`,
    );
    assert.throws(() => heightAt(bad, 100), /no lockup/i, `heightAt(${JSON.stringify(bad)})`);

    assert.throws(() => angleGamesThemePairs(bad), /no theme/i, `angleGames.themePairs(${JSON.stringify(bad)})`);
    assert.throws(() => angleGamesColourwayPairs(bad), /no colourway/i, `angleGames.colourwayPairs(${JSON.stringify(bad)})`);
    assert.throws(() => themeTres(bad), /no theme/i, `themeTres(${JSON.stringify(bad)})`);

    assert.throws(() => angleGamesLogoSvg({ colourway: bad }), /no Angle Games colourway/i);
    assert.throws(() => angleGamesLogoSvg({ lockup: bad }), /no Angle Games lockup/i);

    assert.throws(() => ogTheme(bad), /no UI colourway/i);
    assert.throws(() => ogLogo({ colourway: bad }), /no UI colourway/i);
    assert.throws(() => ogLogo({ lockup: bad }), /no lockup/i);
    assert.throws(() => ogLogo({ brand: bad }), /no brand/i);
    assert.throws(() => ogLogo({ brand: "angle-games", lockup: bad }), /no Angle Games lockup/i);
    assert.throws(() => ogMotif({ colourway: bad }), /no UI colourway/i);
    assert.throws(() => ogPreset({ colourway: bad }), /no UI colourway/i);
    assert.throws(() => ogPreset({ lockup: bad }), /no lockup/i);

    assert.throws(() => anglePrint.logoSvg({ colourway: bad }), /unapproved colourway/i);
    assert.throws(() => anglePrint.logoSvg({ lockup: bad }), /no lockup/i);
    assert.throws(() => saltmarshPrint.logoSvg({ colourway: bad }), /unapproved colourway/i);
    assert.throws(() => saltmarshPrint.logoSvg({ lockup: bad }), /no lockup/i);
  }

  // Client brand missing slots must fail loudly rather than substituting horizontal/light.
  assert.throws(() => saltmarshPrint.logoSvg({ lockup: "icon", colourway: "dark" }), /no SVG asset/i);
  assert.throws(() => saltmarshPrint.logoSvg({ lockup: "vertical", colourway: "light" }), /no lockup/i);
});
