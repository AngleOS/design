// consumers.json is read by design-sync (AngleOS/projects lib/angleops/designsync.py, parse_consumers), which logs and
// skips an entry it can't use: these are its rules, so a bad entry fails here instead of silently never syncing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";

const root = new URL("..", import.meta.url);
const { consumers } = JSON.parse(readFileSync(new URL("consumers.json", root), "utf8"));

// designsync.MODES: a new mode there is added here with it. `generate` (AngleOS/projects#983): public filmkit commits
// only what its own generator makes from the release, never the private package.
const MODES = ["registry", "vendor", "generate"];
// designsync.GENERATORS: the packages a consumer's generator takes.
const GENERATORS = ["brand"];
const SAFE_PART = /^[A-Za-z0-9@._+-]+$/;

function safePath(path) {
  return typeof path === "string" && path !== "" && !posix.isAbsolute(path) &&
    path.split("/").filter(Boolean).every((p) => SAFE_PART.test(p) && p !== "." && p !== "..");
}

// What's wrong with one entry for design-sync, or "" when it takes it.
function problem(e) {
  const repo = String(e.repo ?? "").replace(/^AngleOS\//, "");
  const pkg = e.package ?? "brand";
  const mode = e.mode ?? "registry";
  if (!/^[A-Za-z0-9._-]+$/.test(repo)) return "repo";
  if (!/^[a-z][a-z0-9-]*$/.test(pkg)) return "package";
  if (!existsSync(new URL(`packages/${pkg}/package.json`, root))) return `no packages/${pkg}`;
  if (!MODES.includes(mode)) return `mode is not one of ${MODES.join(", ")}`;
  if (mode === "generate") {
    if (!GENERATORS.includes(pkg)) return `no generator for ${pkg}`;
    return e.path === undefined && e.tarballs === undefined ? "" : "path and tarballs are not for generate mode";
  }
  if (mode === "vendor") {
    if (e.tarballs !== undefined) return "tarballs is for registry mode only";
    return e.path === undefined || safePath(e.path) ? "" : "path";
  }
  // design-sync ignores `path` in registry mode (D-007): one left here only misleads.
  if (e.path !== undefined) return `path is for "mode": "vendor" only`;
  if (e.registry !== undefined && !/^https?:\/\/[^\s'"<>]+$/.test(e.registry)) return "registry";
  // Directories whose file:<dir>/angleos-<package>-<version>.tgz pins design-sync keeps current (design#52).
  if (e.tarballs !== undefined && !(Array.isArray(e.tarballs) && e.tarballs.every(safePath))) return "tarballs";
  return "";
}

test("every consumer in consumers.json is one design-sync accepts, listed once", () => {
  assert.ok(Array.isArray(consumers) && consumers.length > 0);
  const seen = new Set();
  for (const e of consumers) {
    assert.equal(problem(e), "", JSON.stringify(e));
    const key = `${String(e.repo).replace(/^AngleOS\//, "")} ${e.package ?? "brand"}`;
    assert.ok(!seen.has(key), `${key}: listed twice`);
    seen.add(key);
  }
});

test("the rules take design-sync's good entries and catch its skipped ones", () => {
  for (const ok of [
    { repo: "angle-ai" },
    { repo: "AngleOS/angle-ai", package: "ui", registry: "https://npm.ca-server/" },
    { repo: "client", package: "brand", mode: "vendor", path: "vendor/angle-brand" },
    { repo: "client", package: "brand", mode: "vendor" },
    { repo: "angle-ai", tarballs: ["apps/mobile/vendor"] },
    { repo: "filmkit", package: "brand", mode: "generate" },
  ]) assert.equal(problem(ok), "", JSON.stringify(ok));
  for (const [bad, why] of [
    [{ repo: "angle-ai", path: "vendor/angle-brand" }, "path is for"],
    [{ repo: "client", mode: "vendor", path: "../escape" }, "path"],
    [{ repo: "client", mode: "vendor", path: "/abs" }, "path"],
    [{ repo: "client", mode: "copy" }, "mode"],
    [{ repo: "angle-ai", package: "icons" }, "no packages/icons"],
    [{ repo: "a b" }, "repo"],
    [{ repo: "angle-ai", registry: "ftp://x" }, "registry"],
    [{ repo: "angle-ai", tarballs: ["../vendor"] }, "tarballs"],
    [{ repo: "angle-ai", tarballs: "apps/mobile/vendor" }, "tarballs"],
    [{ repo: "client", mode: "vendor", tarballs: ["vendor"] }, "tarballs is for registry"],
    [{ repo: "filmkit", package: "ui", mode: "generate" }, "no generator for ui"],
    [{ repo: "filmkit", mode: "generate", path: "themes/angle" }, "path and tarballs are not for generate"],
  ]) assert.match(problem(bad), new RegExp(`^${why}`), JSON.stringify(bad));
});
