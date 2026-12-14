import type { FormFactor, PresetName } from "./presets.d.ts";
import type { GateSummary } from "./summary.d.ts";

export interface RunGateOptions {
  urls?: string | string[];
  baseUrl?: string;
  serveCommand?: string;
  serveDir?: string;
  readyUrl?: string;
  readyPattern?: string;
  readyTimeoutMs?: number;
  preset?: PresetName;
  blocking?: boolean;
  formFactors?: FormFactor[];
  runs?: number;
  outputDir?: string;
  baselinePath?: string;
  configPath?: string;
  chromePath?: string;
  extraChromeFlags?: string[];
  cwd?: string;
  log?: (msg: string) => void;
}

export interface RunGateResult {
  passed: boolean;
  blocking: boolean;
  exitCode: number;
  outputDir: string;
  summary: GateSummary;
  markdown: string;
}

export interface BuildChromeLaunchArgsOptions {
  port: number;
  userDataDir: string;
  extraChromeFlags?: string[];
}

export declare const SLOW_CPU: number;
export declare const DEFAULT_CHROME_FLAGS: readonly string[];
export declare function buildChromeLaunchArgs(options: BuildChromeLaunchArgsOptions): string[];
export declare function splitChromeFlags(raw: string): string[];
export declare function cpuSlowdown(benchmarkIndex: number): number;
export declare function resolveUrls(args: { urls?: string | string[]; baseUrl?: string; cwd?: string }): string[];
export declare function findChrome(explicitPath?: string): string;
export declare function parseHeadersFile(text: string): Array<{ pattern: string; headers: Record<string, string> }>;
export declare function startStaticServer(
  dir: string,
  options?: { port?: number; host?: string },
): Promise<{ baseUrl: string; port: number; close: () => Promise<void> }>;
export declare function startServeCommand(
  command: string,
  options?: { cwd?: string; readyUrl?: string; readyPattern?: string; timeoutMs?: number; env?: NodeJS.ProcessEnv },
): Promise<{ close: () => Promise<void> }>;
export declare function runGate(options?: RunGateOptions): Promise<RunGateResult>;
