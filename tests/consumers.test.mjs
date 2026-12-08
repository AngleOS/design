// consumers.json is read by design-sync (AngleOS/projects lib/angleops/designsync.py, parse_consumers), which logs and
// skips an entry it can't use: these are its rules, so a bad entry fails here instead of silently never syncing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";

const root = new URL("..", import.meta.url);
const { consumers } = JSON.parse(readFileSync(new URL("consumers.json", root), "utf8"));

const MODES = ["registry", "vendor"];
const SAFE_PART = /^[A-Za-z0-9@._+-]+$/;

function safePath(path) {
  return typeof path === "string" && path !== "" && !posix.isAbsolute(path) &&
    path.split("/").filter(Boolean).every((p) => SAFE_PART.test(p) && p !== "." && p !== "..");
}

test("consumers.json lists consumers", () => {
  assert.ok(Array.isArray(consumers) && consumers.length > 0);
});

test("every consumer is one design-sync accepts", () => {
  const seen = new Set();
  for (const e of consumers) {
    const repo = String(e.repo ?? "").replace(/^AngleOS\//, "");
    const pkg = e.package ?? "brand";
    const mode = e.mode ?? "registry";
    const at = JSON.stringify(e);
    assert.match(repo, /^[A-Za-z0-9._-]+$/, `${at}: repo`);
    assert.match(pkg, /^[a-z][a-z0-9-]*$/, `${at}: package`);
    assert.ok(existsSync(new URL(`packages/${pkg}/package.json`, root)), `${at}: no packages/${pkg}`);
    assert.ok(MODES.includes(mode), `${at}: mode is one of ${MODES.join(", ")}`);
    if (mode === "vendor") {
      assert.ok(e.path === undefined || safePath(e.path), `${at}: path is a plain relative path`);
      assert.equal(e.tarballs, undefined, `${at}: tarballs is for registry mode only`);
    } else {
      // design-sync ignores `path` in registry mode (D-007): one left here only misleads.
      assert.equal(e.path, undefined, `${at}: path is for "mode": "vendor" only`);
      assert.ok(e.registry === undefined || /^https?:\/\/[^\s'"<>]+$/.test(e.registry), `${at}: registry`);
      // file:<dir>/angleos-<package>-<version>.tgz pins design-sync keeps current in these dirs (design#52)
      assert.ok(e.tarballs === undefined || (Array.isArray(e.tarballs) && e.tarballs.every(safePath)),
        `${at}: tarballs is a list of plain relative paths`);
    }
    assert.ok(!seen.has(`${repo} ${pkg}`), `${at}: listed twice`);
    seen.add(`${repo} ${pkg}`);
  }
});
