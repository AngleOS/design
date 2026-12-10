// Types for react-compiler.mjs, which vitest.config.ts and .storybook/main.ts import.
import type { Plugin } from "vite";

export declare const compilerOptions: { target: "19"; panicThreshold: "none" };
export declare function isClientModule(code: string): boolean;
export declare function compileModule(
  code: string,
  filename: string,
  options?: { jsx?: "automatic" | false; sourceMaps?: boolean },
): Promise<{ code: string; map: unknown; events: unknown[] }>;
export interface CompilerReport {
  files: number;
  compiled: number;
  skipped: { file: string; line: number | null; reason: string }[];
}
export declare function compileClientModules(options: { src: string; dist: string; write?: boolean }): Promise<CompilerReport>;
export declare function reactCompiler(): Plugin;
