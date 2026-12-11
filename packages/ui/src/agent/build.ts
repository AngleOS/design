// @angleos/ui/agent/build: writeAgentFiles(), for a site's build in Node. Its own entry, so @angleos/ui/agent stays
// free of Node APIs and safe in a browser bundle.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agentFiles, type AgentConfig } from "./files.js";

/**
 * Builds and checks the agent files, then writes them under `outDir` (a static build's output, or Next's `public/`):
 * llms.txt, and llms-full.txt and .well-known/ard.json when configured. Returns the paths written. Throws
 * AgentFileError before writing anything if a file would fail its Lighthouse audit.
 */
export async function writeAgentFiles(outDir: string | URL, config: AgentConfig): Promise<string[]> {
  const root = outDir instanceof URL ? fileURLToPath(outDir) : outDir;
  const files = agentFiles(config);
  const written: string[] = [];
  for (const file of files) {
    const target = join(root, file.path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.body);
    written.push(target);
  }
  return written;
}
