// Shared Lighthouse presets, budgets, insight thresholds and config builders for Angle web surfaces (design#233).
import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const CATEGORIES = ["performance", "accessibility", "best-practices", "seo", "agentic-browsing"];
export const FORM_FACTORS = ["mobile", "desktop"];
export const PRESET_NAMES = ["site", "app", "docs"];

/** Desktop emulation & throttling matching Lighthouse 13's built-in desktop-config.js. */
export const DESKTOP_SETTINGS = Object.freeze({
  formFactor: "desktop",
  throttling: {
    rttMs: 40,
    throughputKbps: 10240,
    cpuSlowdownMultiplier: 1,
    requestLatencyMs: 0,
    downloadThroughputKbps: 0,
    uploadThroughputKbps: 0,
  },
  screenEmulation: {
    mobile: false,
    width: 1350,
    height: 940,
    deviceScaleFactor: 1,
    disabled: false,
  },
  emulatedUserAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
});

const DEFAULT_METRICS = Object.freeze({
  "largest-contentful-paint": 2000, // 2.0 s
  "cumulative-layout-shift": 0.05,
  "total-blocking-time": 150, // 150 ms
});

const DEFAULT_BUDGETS = Object.freeze({
  mobile: {
    categories: {
      performance: 0.95,
      accessibility: 1,
      "best-practices": 1,
      seo: 1,
      "agentic-browsing": 1,
    },
    metrics: { ...DEFAULT_METRICS },
  },
  desktop: {
    categories: {
      performance: 1,
      accessibility: 1,
      "best-practices": 1,
      seo: 1,
      "agentic-browsing": 1,
    },
    metrics: { ...DEFAULT_METRICS },
  },
});

/**
 * Default insight & unused-JS assertions. They start as warnings so every surface sees its gaps immediately without
 * breaking unrelated PRs; repos tighten individual rules to `level: "error"` (or tighter thresholds) via configPath.
 */
const DEFAULT_INSIGHTS = Object.freeze({
  "network-dependency-tree-insight": { level: "warn", minScore: 1 },
  "render-blocking-insight": { level: "warn", maxNumericValue: 150, unit: "ms" },
  "cache-insight": { level: "warn", maxNumericValue: 50 * 1024, unit: "byte" },
  "image-delivery-insight": { level: "warn", maxNumericValue: 50 * 1024, unit: "byte" },
  "legacy-javascript-insight": { level: "warn", maxNumericValue: 16 * 1024, unit: "byte" },
  "unused-javascript": { level: "warn", maxNumericValue: 100 * 1024, unit: "byte" },
});

const DEFAULT_AGENT_READINESS = Object.freeze({
  llmsTxt: { level: "error", path: "/llms.txt" },
  ard: { level: "error", path: "/.well-known/ard.json" },
  webMcpForms: { level: "error" },
  webMcpSchema: { level: "error" },
  requiredTools: [],
});

const PRESET_DEFINITIONS = {
  site: {
    skipAudits: [],
  },
  docs: {
    skipAudits: [],
  },
  app: {
    // Deliberate `noindex` on sign-in and private app shells would otherwise drop SEO to ~0.63.
    skipAudits: ["is-crawlable"],
  },
};

function mergeBudgets(base, override) {
  if (!override) return structuredClone(base);
  const out = structuredClone(base);
  for (const ff of FORM_FACTORS) {
    if (!override[ff]) continue;
    if (override[ff].categories) Object.assign(out[ff].categories, override[ff].categories);
    if (override[ff].metrics) Object.assign(out[ff].metrics, override[ff].metrics);
  }
  return out;
}

function mergeInsights(base, override) {
  const out = structuredClone(base);
  if (!override) return out;
  for (const [id, rule] of Object.entries(override)) {
    if (rule === "off") {
      out[id] = { ...(out[id] ?? {}), level: "off" };
    } else if (rule && typeof rule === "object") {
      out[id] = { ...(out[id] ?? {}), ...rule };
    }
  }
  return out;
}

function mergeAgentReadiness(base, override) {
  const out = structuredClone(base);
  if (!override) return out;
  for (const key of ["llmsTxt", "ard", "webMcpForms", "webMcpSchema"]) {
    if (override[key] === "off") out[key] = { ...out[key], level: "off" };
    else if (override[key] && typeof override[key] === "object") out[key] = { ...out[key], ...override[key] };
  }
  if (Array.isArray(override.requiredTools)) out.requiredTools = [...override.requiredTools];
  return out;
}

/**
 * Returns the resolved gate configuration for a preset (`site` | `app` | `docs`), merged with optional overrides.
 */
export function getPreset(name = "site", overrides = {}) {
  if (!PRESET_NAMES.includes(name)) {
    throw new Error(`Unknown preset "${name}". Expected one of: ${PRESET_NAMES.join(", ")}`);
  }
  const def = PRESET_DEFINITIONS[name];
  const skipAudits = [...new Set([...def.skipAudits, ...(overrides.skipAudits ?? [])])];
  const ignoredConsolePatterns = [...(overrides.ignoredConsolePatterns ?? [])];
  const extraChromeFlags = [...(overrides.extraChromeFlags ?? [])];

  return {
    name,
    categories: [...CATEGORIES],
    skipAudits,
    ignoredConsolePatterns,
    extraChromeFlags,
    budgets: mergeBudgets(DEFAULT_BUDGETS, overrides.budgets),
    insights: mergeInsights(DEFAULT_INSIGHTS, overrides.insights),
    agentReadiness: mergeAgentReadiness(DEFAULT_AGENT_READINESS, overrides.agentReadiness),
  };
}

/**
 * Builds the Lighthouse 13 config object for a single form factor (`mobile` | `desktop`).
 */
export function buildLighthouseConfig(preset, formFactor = "mobile", { cpuSlowdownMultiplier } = {}) {
  if (!FORM_FACTORS.includes(formFactor)) {
    throw new Error(`Unknown form factor "${formFactor}". Expected one of: ${FORM_FACTORS.join(", ")}`);
  }
  const settings = {
    onlyCategories: [...preset.categories],
    ...(preset.skipAudits.length > 0 ? { skipAudits: [...preset.skipAudits] } : {}),
  };

  if (formFactor === "desktop") {
    Object.assign(settings, structuredClone(DESKTOP_SETTINGS));
  } else if (Number.isFinite(cpuSlowdownMultiplier) && cpuSlowdownMultiplier > 0) {
    settings.throttling = { cpuSlowdownMultiplier };
  }

  const config = {
    extends: "lighthouse:default",
    settings,
  };

  if (preset.ignoredConsolePatterns?.length > 0) {
    config.audits = [
      {
        path: "errors-in-console",
        options: { ignoredPatterns: [...preset.ignoredConsolePatterns] },
      },
    ];
  }

  return config;
}

/**
 * Loads optional per-repo overrides from a JSON or ESM/CJS config file.
 */
export async function loadConfigOverrides(configPath, cwd = process.cwd()) {
  if (!configPath) return {};
  const abs = resolve(cwd, configPath);
  if (extname(abs) === ".json") {
    return JSON.parse(readFileSync(abs, "utf8"));
  }
  const mod = await import(pathToFileURL(abs).href);
  return mod.default ?? mod;
}
