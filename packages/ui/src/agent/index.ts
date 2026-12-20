// @angleos/ui/agent: what a site gives AI agents. /llms.txt and /llms-full.txt, the ARD manifest at
// /.well-known/ard.json, their response headers, and WebMCP tools: imperative (registerWebMcpTool, useWebMcpTool) and
// declarative (webMcpFormProps on a <form>). No Node APIs, and nothing runs on import; writeAgentFiles() is in
// @angleos/ui/agent/build. Each builder checks its output against the Lighthouse audit it's for and throws
// AgentFileError when it would fail.
export {
  AgentFileError,
  assertLlmsTxt,
  buildLlmsFullTxt,
  buildLlmsTxt,
  checkLlmsTxt,
  LLMS_FULL_TXT_PATH,
  LLMS_TXT_CONTENT_TYPE,
  LLMS_TXT_PATH,
  markdownLink,
  type LlmsFullSection,
  type LlmsFullTxtInput,
  type LlmsLink,
  type LlmsSection,
  type LlmsTxtInput,
  type LlmsTxtResponse,
} from "./llms-txt.js";
export {
  ARD_CONTENT_TYPE,
  ARD_LINK_HEADER,
  ARD_PATH,
  ARD_SPEC_VERSION,
  ardAgentmapLine,
  ardIdentifier,
  ardLinkProps,
  ardLinkTag,
  assertArdManifest,
  buildArdManifest,
  checkArdManifest,
  serializeArdManifest,
  type ArdEntry,
  type ArdEntryInput,
  type ArdIssue,
  type ArdManifest,
  type ArdManifestInput,
  type ArdTrustManifest,
} from "./ard.js";
export {
  agentFiles,
  agentHeaderRules,
  headersFile,
  nextHeaders,
  type AgentConfig,
  type AgentFile,
  type AgentHeaderOptions,
  type HeaderRule,
} from "./files.js";
export {
  getModelContext,
  registerWebMcpTool,
  WEBMCP_MAX_TOOLS,
  webMcpFormProps,
  webMcpParamProps,
  webMcpToolCount,
  type ModelContext,
  type WebMcpFormOptions,
  type WebMcpInputSchema,
  type WebMcpTool,
} from "./webmcp.js";
export { useWebMcpTool } from "./use-webmcp-tool.js";
