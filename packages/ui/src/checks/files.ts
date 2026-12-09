import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import type { PathMatcher, SourceCheckOptions } from "./types.js";

const DEFAULT_EXTENSIONS = [".ts", ".tsx"];
const DEFAULT_IGNORE_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".git",
  "storybook-static",
  "coverage",
]);

const TEST_FILE = /\.(?:test|spec)\.[^.]+$/;
const STORY_FILE = /\.stories\.[^.]+$/;

function toPosixPath(filePath: string): string {
  return filePath.replaceAll("\\", "/");
}

export function isAllowed(relativePath: string, allow: readonly PathMatcher[] | undefined): boolean {
  if (!allow || allow.length === 0) return false;
  return allow.some((matcher) => {
    if (typeof matcher === "string") return relativePath.startsWith(matcher) || relativePath === matcher;
    if (matcher instanceof RegExp) return matcher.test(relativePath);
    return matcher(relativePath);
  });
}

/**
 * Walks `rootDir` recursively and returns sorted POSIX-normalized paths relative to `rootDir` that match the
 * configured extensions and are not ignored or exempted by `allow`.
 */
export function collectSourceFiles(rootDir: string, options: SourceCheckOptions = {}): string[] {
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  const includeTests = options.includeTests ?? false;
  const includeStories = options.includeStories ?? false;
  const ignoreDirs = options.ignoreDirs ? new Set(options.ignoreDirs) : DEFAULT_IGNORE_DIRS;
  const results: string[] = [];

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!ignoreDirs.has(entry.name)) walk(join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      if (!extensions.some((ext) => entry.name.endsWith(ext))) continue;
      if (!includeTests && TEST_FILE.test(entry.name)) continue;
      if (!includeStories && STORY_FILE.test(entry.name)) continue;

      const rel = toPosixPath(relative(rootDir, join(dir, entry.name)));
      if (!isAllowed(rel, options.allow)) results.push(rel);
    }
  };

  walk(rootDir);
  results.sort();
  return results;
}
