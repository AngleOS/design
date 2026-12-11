// The agent files a site serves (llms.txt, llms-full.txt, ard.json) and the response headers they need, for any
// host: agentFiles() for a server route or endpoint to return, headersFile() for a static host's `_headers` file, and
// nextHeaders() for next.config's `headers()`. writeAgentFiles() in @angleos/ui/agent/build writes them to disk.
import { ARD_CONTENT_TYPE, ARD_LINK_HEADER, ARD_PATH, buildArdManifest, serializeArdManifest, type ArdManifestInput } from "./ard.js";
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  LLMS_FULL_TXT_PATH,
  LLMS_TXT_CONTENT_TYPE,
  LLMS_TXT_PATH,
  type LlmsFullTxtInput,
  type LlmsTxtInput,
} from "./llms-txt.js";

export interface AgentConfig {
  llms: LlmsTxtInput;
  llmsFull?: LlmsFullTxtInput;
  ard?: ArdManifestInput;
}

export interface HeaderRule {
  /** A path, or `/*` for every path. */
  path: string;
  headers: Record<string, string>;
}

export interface AgentFile extends HeaderRule {
  body: string;
}

export interface AgentHeaderOptions {
  /** Send `Link: </.well-known/ard.json>; rel="ard"` with every response, as well as any `<link rel="ard">`. */
  linkHeader?: boolean;
}

const fileHeaders: Record<string, Record<string, string>> = {
  [LLMS_TXT_PATH]: { "Content-Type": LLMS_TXT_CONTENT_TYPE },
  [LLMS_FULL_TXT_PATH]: { "Content-Type": LLMS_TXT_CONTENT_TYPE },
  // Agents and registries read the manifest from other origins, browsers included.
  [ARD_PATH]: { "Content-Type": ARD_CONTENT_TYPE, "Access-Control-Allow-Origin": "*" },
};

/** Each file's response headers: a non-HTML type for llms.txt, and JSON readable from any origin for ard.json. */
export function agentHeaderRules({ linkHeader = false }: AgentHeaderOptions = {}): HeaderRule[] {
  return [
    ...Object.entries(fileHeaders).map(([path, headers]) => ({ path, headers: { ...headers } })),
    ...(linkHeader ? [{ path: "/*", headers: { Link: ARD_LINK_HEADER } }] : []),
  ];
}

/** The files, built and checked: llms.txt, then llms-full.txt and ard.json when configured. */
export function agentFiles(config: AgentConfig): AgentFile[] {
  const file = (path: string, body: string): AgentFile => ({ path, body, headers: { ...fileHeaders[path] } });
  return [
    file(LLMS_TXT_PATH, buildLlmsTxt(config.llms)),
    ...(config.llmsFull ? [file(LLMS_FULL_TXT_PATH, buildLlmsFullTxt(config.llmsFull))] : []),
    ...(config.ard ? [file(ARD_PATH, serializeArdManifest(buildArdManifest(config.ard)))] : []),
  ];
}

/** Rules in the `_headers` file format several static hosts read: a path, then its headers indented. */
export function headersFile(rules: readonly HeaderRule[] = agentHeaderRules()): string {
  return rules.map(({ path, headers }) => [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join("\n")).join("\n\n") + "\n";
}

/** The same rules for Next's `headers()` in next.config, where every path is `/:path*`. */
export function nextHeaders(rules: readonly HeaderRule[] = agentHeaderRules()) {
  return rules.map(({ path, headers }) => ({
    source: path === "/*" ? "/:path*" : path,
    headers: Object.entries(headers).map(([key, value]) => ({ key, value })),
  }));
}
