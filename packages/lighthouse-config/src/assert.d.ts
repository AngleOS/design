import type { FormFactor, GatePreset } from "./presets.d.ts";

export interface FileProbeResult {
  url: string;
  ok: boolean;
  status: number | null;
  contentType: string;
  reason: string;
}

export interface OriginProbeResult {
  origin: string;
  llmsTxt: FileProbeResult;
  ard: FileProbeResult;
}

export interface WebMcpToolsResult {
  supported: boolean;
  imperative: string[];
  declarative: string[];
  all: string[];
}

export interface Finding {
  id: string;
  url: string;
  formFactor?: FormFactor;
  message: string;
}

export interface AgentReadinessEvaluation {
  passed: boolean;
  tools: WebMcpToolsResult;
  checks: {
    llmsTxt: { status: string; detail: string };
    ard: { status: string; detail: string };
    webMcpForms: { status: string; detail: string };
    webMcpSchema: { status: string; detail: string };
  };
  failures: Finding[];
  warnings: Finding[];
}

export interface LhrEvaluation {
  url: string;
  formFactor: FormFactor;
  passed: boolean;
  performanceUnmeasured: boolean;
  benchmarkIndex: number | null;
  cpuSlowdownMultiplier: number | null;
  categories: Record<string, number | null>;
  metrics: Record<string, number | null>;
  insights: Record<string, { status: string; level: string; numericValue: number | null; score?: number | null; displayValue: string; threshold: string }>;
  agentReadiness: AgentReadinessEvaluation;
  failures: Finding[];
  warnings: Finding[];
}

export declare function probeOriginAgentFiles(
  origin: string,
  options?: { fetchImpl?: typeof fetch; llmsPath?: string; ardPath?: string; timeoutMs?: number },
): Promise<OriginProbeResult>;
export declare function extractWebMcpTools(lhr: Record<string, unknown>): WebMcpToolsResult;
export declare function evaluateAgentReadiness(args: {
  url: string;
  lhr: Record<string, unknown>;
  originProbe?: OriginProbeResult;
  config: GatePreset["agentReadiness"];
}): AgentReadinessEvaluation;
export declare function evaluateLhr(args: {
  url: string;
  formFactor: FormFactor;
  lhr: Record<string, unknown>;
  preset: GatePreset;
  originProbe?: OriginProbeResult;
  performanceUnmeasured?: boolean;
}): LhrEvaluation;
