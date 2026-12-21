// Shared CLI entry guard for scripts/*.mjs (design#422): compares real paths so invoking a script through a symlink
// (macOS's /var/folders tmpdir, a bin/ link) runs its CLI instead of silently exiting 0 as if it were imported.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Whether `metaUrl` is the entry script. `argv[1]` can name it through a symlink, and a lint that mistakes itself
 * for an import exits 0 without checking anything, so both sides are resolved with `realpathSync`. */
export function isEntry(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}
