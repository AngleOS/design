export type CategoryId = "performance" | "accessibility" | "best-practices" | "seo" | "agentic-browsing";
export type FormFactor = "mobile" | "desktop";
export type PresetName = "site" | "app" | "docs";
export type AssertionLevel = "error" | "warn" | "off";

export interface FormFactorBudget {
  categories: Record<CategoryId, number>;
  metrics: Record<string, number>;
}

export interface InsightRule {
  level: AssertionLevel;
  minScore?: number;
  maxNumericValue?: number;
  unit?: "ms" | "byte";
}

export interface AgentReadinessConfig {
  llmsTxt: { level: AssertionLevel; path: string };
  ard: { level: AssertionLevel; path: string };
  webMcpForms: { level: AssertionLevel };
  webMcpSchema: { level: AssertionLevel };
  requiredTools: string[];
}

export interface GatePreset {
  name: PresetName;
  categories: CategoryId[];
  skipAudits: string[];
  ignoredConsolePatterns: string[];
  extraChromeFlags: string[];
  budgets: Record<FormFactor, FormFactorBudget>;
  insights: Record<string, InsightRule>;
  agentReadiness: AgentReadinessConfig;
}

export interface PresetOverrides {
  skipAudits?: string[];
  ignoredConsolePatterns?: string[];
  extraChromeFlags?: string[];
  budgets?: Partial<Record<FormFactor, Partial<FormFactorBudget>>>;
  insights?: Record<string, Partial<InsightRule> | "off">;
  agentReadiness?: Partial<{
    llmsTxt: Partial<AgentReadinessConfig["llmsTxt"]> | "off";
    ard: Partial<AgentReadinessConfig["ard"]> | "off";
    webMcpForms: Partial<AgentReadinessConfig["webMcpForms"]> | "off";
    webMcpSchema: Partial<AgentReadinessConfig["webMcpSchema"]> | "off";
    requiredTools: string[];
  }>;
}

export declare const CATEGORIES: CategoryId[];
export declare const FORM_FACTORS: FormFactor[];
export declare const PRESET_NAMES: PresetName[];
export declare const DESKTOP_SETTINGS: Readonly<Record<string, unknown>>;

export declare function getPreset(name?: PresetName, overrides?: PresetOverrides): GatePreset;
export declare function buildLighthouseConfig(
  preset: GatePreset,
  formFactor?: FormFactor,
  options?: { cpuSlowdownMultiplier?: number },
): Record<string, unknown>;
export declare function loadConfigOverrides(configPath?: string, cwd?: string): Promise<PresetOverrides>;
