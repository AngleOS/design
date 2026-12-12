import type { LhrEvaluation } from "./assert.d.ts";
import type { PresetName } from "./presets.d.ts";

export interface GateSummary {
  version: number;
  generatedAt: string;
  commit: string | null;
  ref: string | null;
  preset: PresetName | string;
  blocking: boolean;
  passed: boolean;
  failureCount: number;
  warningCount: number;
  urls: Array<{
    key: string;
    url: string;
    mobile: Omit<LhrEvaluation, "url" | "formFactor" | "agentReadiness"> | null;
    desktop: Omit<LhrEvaluation, "url" | "formFactor" | "agentReadiness"> | null;
    agentReadiness: LhrEvaluation["agentReadiness"] | null;
  }>;
}

export declare function urlKey(rawUrl: string): string;
export declare function buildSummary(
  evaluations: LhrEvaluation[],
  meta?: { generatedAt?: string; commit?: string | null; ref?: string | null; preset?: string; blocking?: boolean },
): GateSummary;
export declare function formatSummaryMarkdown(summary: GateSummary, options?: { baseline?: GateSummary | null }): string;
