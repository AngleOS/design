import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const src = join(import.meta.dirname, "..");

// navigator.clipboard is missing on a page served over plain HTTP (a self-hosted install), so a direct call throws
// there and tells a screen reader nothing; useCopy and writeText fall back to the copy command and announce "Copied".
it("leaves writing to the clipboard to use-copy", () => {
  const writers = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path) && !/\.(test|stories)\.tsx?$/.test(path))
    .filter((path) => readFileSync(join(src, path), "utf8").includes("clipboard.writeText"));
  expect(writers).toEqual(["components/use-copy.ts"]);
});
