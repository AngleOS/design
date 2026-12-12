// Assertion evaluation for Lighthouse budgets, insights and explicit agent-readiness checks (design#233).
//
// Plain Lighthouse category scores hide missing agent-readiness files: `llms-txt`, `ard-schema` and
// `webmcp-form-coverage` all report `scoreDisplayMode: "notApplicable"` when files or forms are absent, and Lighthouse
// treats "not applicable" as passing so Agentic Browsing still scores 100. Furthermore, `webmcp-form-coverage` returns
// `score: 1` with `scoreDisplayMode: "informative"` and a populated `details.items` table when forms lack annotations.
// Every agent-readiness check here inspects both direct HTTP probes and the underlying audit display mode and details.

const HTML_CONTENT_TYPE = /\b(?:text\/html|application\/xhtml\+xml)\b/i;
const HTML_DOCUMENT_START = /^\s*(?:<!doctype\s+html\b|<html\b|<head\b|<body\b)/i;

/**
 * Fetches `/llms.txt` and `/.well-known/ard.json` from an origin directly to verify status codes and content types
 * independently of Lighthouse's vacuous "not applicable" scoring.
 */
export async function probeOriginAgentFiles(
  origin,
  { fetchImpl = globalThis.fetch, llmsPath = "/llms.txt", ardPath = "/.well-known/ard.json", timeoutMs = 10_000 } = {},
) {
  const base = new URL(origin).origin;
  const llmsTxt = await probeLlmsTxt(new URL(llmsPath, base).href, { fetchImpl, timeoutMs });
  const ard = await probeArd(new URL(ardPath, base).href, { fetchImpl, timeoutMs });
  return { origin: base, llmsTxt, ard };
}

async function fetchWithTimeout(url, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      redirect: "follow",
      headers: { Accept: "text/plain, text/markdown, application/json;q=0.9, */*;q=0.1" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function probeLlmsTxt(url, { fetchImpl, timeoutMs }) {
  try {
    const res = await fetchWithTimeout(url, fetchImpl, timeoutMs);
    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    if (res.status !== 200) {
      return { url, ok: false, status: res.status, contentType, reason: `HTTP ${res.status} (expected 200)` };
    }
    if (HTML_CONTENT_TYPE.test(contentType)) {
      return { url, ok: false, status: res.status, contentType, reason: `returned HTML content-type (${contentType})` };
    }
    if (HTML_DOCUMENT_START.test(body)) {
      return { url, ok: false, status: res.status, contentType, reason: "body looks like an HTML fallback document" };
    }
    if (body.trim().length === 0) {
      return { url, ok: false, status: res.status, contentType, reason: "body is empty" };
    }
    return { url, ok: true, status: res.status, contentType, reason: "200 non-HTML" };
  } catch (err) {
    return { url, ok: false, status: null, contentType: "", reason: `fetch failed: ${err.message}` };
  }
}

async function probeArd(url, { fetchImpl, timeoutMs }) {
  try {
    const res = await fetchWithTimeout(url, fetchImpl, timeoutMs);
    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    if (res.status !== 200) {
      return { url, ok: false, status: res.status, contentType, reason: `HTTP ${res.status} (expected 200)` };
    }
    if (HTML_CONTENT_TYPE.test(contentType) || HTML_DOCUMENT_START.test(body)) {
      return { url, ok: false, status: res.status, contentType, reason: `returned HTML instead of JSON (${contentType || "html body"})` };
    }
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch (err) {
      return { url, ok: false, status: res.status, contentType, reason: `invalid JSON: ${err.message}` };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { url, ok: false, status: res.status, contentType, reason: "JSON root must be an object" };
    }
    return { url, ok: true, status: res.status, contentType, reason: "200 JSON" };
  } catch (err) {
    return { url, ok: false, status: null, contentType: "", reason: `fetch failed: ${err.message}` };
  }
}

/**
 * Extracts registered WebMCP tools from a Lighthouse report, split into imperative and declarative tables.
 */
export function extractWebMcpTools(lhr) {
  const audit = lhr?.audits?.["webmcp-registered-tools"];
  if (!audit || audit.scoreDisplayMode === "notApplicable") {
    return { supported: false, imperative: [], declarative: [], all: [] };
  }
  const sections = audit.details?.items ?? [];
  const imperative = [];
  const declarative = [];
  for (const section of sections) {
    const table = section?.value;
    const headings = table?.headings ?? [];
    const items = table?.items ?? [];
    const isImperative = headings.some((h) => h.key === "source");
    const isDeclarative = headings.some((h) => h.key === "element");
    for (const row of items) {
      if (!row?.tool) continue;
      if (isImperative) imperative.push(row.tool);
      else if (isDeclarative) declarative.push(row.tool);
      else imperative.push(row.tool);
    }
  }
  return {
    supported: true,
    imperative,
    declarative,
    all: [...new Set([...imperative, ...declarative])],
  };
}

function recordFinding(level, listErrors, listWarnings, finding) {
  if (level === "off") return;
  if (level === "warn") listWarnings.push(finding);
  else listErrors.push(finding);
}

/**
 * Evaluates explicit agent-readiness assertions for a single URL's Lighthouse report and origin HTTP probe.
 */
export function evaluateAgentReadiness({ url, lhr, originProbe, config }) {
  const failures = [];
  const warnings = [];
  const audits = lhr?.audits ?? {};
  const tools = extractWebMcpTools(lhr);

  // 1. /llms.txt HTTP probe + Lighthouse `llms-txt` audit
  const llmsCfg = config.llmsTxt ?? { level: "error", path: "/llms.txt" };
  const llmsAudit = audits["llms-txt"];
  let llmsStatus = "pass";
  let llmsDetail = "200 non-HTML, audit pass";
  if (llmsCfg.level !== "off") {
    const reasons = [];
    if (!originProbe?.llmsTxt?.ok) {
      reasons.push(`${llmsCfg.path} ${originProbe?.llmsTxt?.reason ?? "probe failed"}`);
    }
    if (!llmsAudit) {
      reasons.push("Lighthouse llms-txt audit missing");
    } else if (llmsAudit.errorMessage) {
      reasons.push(`llms-txt audit error: ${llmsAudit.errorMessage}`);
    } else if (llmsAudit.scoreDisplayMode === "notApplicable") {
      reasons.push("llms-txt audit was not applicable (file missing or unreachable)");
    } else if (llmsAudit.score !== 1) {
      reasons.push(`llms-txt audit scored ${llmsAudit.score} (expected 1)`);
    }
    if (reasons.length > 0) {
      llmsStatus = llmsCfg.level === "warn" ? "warn" : "fail";
      llmsDetail = reasons.join("; ");
      recordFinding(llmsCfg.level, failures, warnings, {
        id: "agent-readiness:llms-txt",
        url,
        message: `llms.txt failed: ${llmsDetail}`,
      });
    }
  } else {
    llmsStatus = "off";
    llmsDetail = "skipped";
  }

  // 2. /.well-known/ard.json HTTP probe + Lighthouse `ard-schema` audit
  const ardCfg = config.ard ?? { level: "error", path: "/.well-known/ard.json" };
  const ardAudit = audits["ard-schema"];
  let ardStatus = "pass";
  let ardDetail = "200 JSON, schema valid";
  if (ardCfg.level !== "off") {
    const reasons = [];
    if (!originProbe?.ard?.ok) {
      reasons.push(`${ardCfg.path} ${originProbe?.ard?.reason ?? "probe failed"}`);
    }
    if (!ardAudit) {
      reasons.push("Lighthouse ard-schema audit missing");
    } else if (ardAudit.errorMessage) {
      reasons.push(`ard-schema audit error: ${ardAudit.errorMessage}`);
    } else if (ardAudit.scoreDisplayMode === "notApplicable") {
      reasons.push("ard-schema audit was not applicable (manifest missing or unreachable)");
    } else if (ardAudit.score !== 1) {
      reasons.push(`ard-schema audit scored ${ardAudit.score} (expected 1)`);
    }
    if (reasons.length > 0) {
      ardStatus = ardCfg.level === "warn" ? "warn" : "fail";
      ardDetail = reasons.join("; ");
      recordFinding(ardCfg.level, failures, warnings, {
        id: "agent-readiness:ard-schema",
        url,
        message: `ARD manifest failed: ${ardDetail}`,
      });
    }
  } else {
    ardStatus = "off";
    ardDetail = "skipped";
  }

  // 3. WebMCP form coverage (every page with a <form> has webmcp-form-coverage applicable & passing, or an imperative tool)
  const formCfg = config.webMcpForms ?? { level: "error" };
  const formAudit = audits["webmcp-form-coverage"];
  let formsStatus = "pass";
  let formsDetail = "no forms";
  if (formCfg.level !== "off") {
    if (!tools.supported) {
      formsStatus = formCfg.level === "warn" ? "warn" : "fail";
      formsDetail = "WebMCP unsupported in browser";
      recordFinding(formCfg.level, failures, warnings, {
        id: "agent-readiness:webmcp-support",
        url,
        message: "WebMCP audits were not applicable (launch Chrome with --enable-features=WebMCP)",
      });
    } else if (!formAudit || formAudit.scoreDisplayMode === "notApplicable") {
      formsStatus = "pass";
      formsDetail = "no forms";
    } else if (formAudit.errorMessage) {
      formsStatus = formCfg.level === "warn" ? "warn" : "fail";
      formsDetail = `audit error: ${formAudit.errorMessage}`;
      recordFinding(formCfg.level, failures, warnings, {
        id: "agent-readiness:webmcp-form-coverage",
        url,
        message: `webmcp-form-coverage error: ${formAudit.errorMessage}`,
      });
    } else if (formAudit.scoreDisplayMode === "binary" && formAudit.score === 1 && !(formAudit.details?.items?.length > 0)) {
      formsStatus = "pass";
      formsDetail = "all forms annotated";
    } else {
      const missingCount = formAudit.details?.items?.length ?? 1;
      if (tools.imperative.length > 0) {
        formsStatus = "pass";
        formsDetail = `${missingCount} unannotated form(s), covered by ${tools.imperative.length} imperative tool(s)`;
      } else {
        formsStatus = formCfg.level === "warn" ? "warn" : "fail";
        formsDetail = `${missingCount} form(s) missing WebMCP annotations and no imperative tool registered`;
        recordFinding(formCfg.level, failures, warnings, {
          id: "agent-readiness:webmcp-form-coverage",
          url,
          message: `webmcp-form-coverage failed: ${formsDetail}`,
        });
      }
    }
  } else {
    formsStatus = "off";
    formsDetail = "skipped";
  }

  // 4. WebMCP schema validity
  const schemaCfg = config.webMcpSchema ?? { level: "error" };
  const schemaAudit = audits["webmcp-schema-validity"];
  let schemaStatus = "pass";
  let schemaDetail = "valid";
  if (schemaCfg.level !== "off") {
    if (!schemaAudit || schemaAudit.scoreDisplayMode === "notApplicable") {
      schemaStatus = "pass";
      schemaDetail = tools.all.length === 0 ? "no tools" : "n/a";
    } else if (schemaAudit.errorMessage || schemaAudit.score !== 1) {
      schemaStatus = schemaCfg.level === "warn" ? "warn" : "fail";
      schemaDetail = schemaAudit.errorMessage ?? `score ${schemaAudit.score}`;
      recordFinding(schemaCfg.level, failures, warnings, {
        id: "agent-readiness:webmcp-schema-validity",
        url,
        message: `webmcp-schema-validity failed: ${schemaDetail}`,
      });
    }
  } else {
    schemaStatus = "off";
    schemaDetail = "skipped";
  }

  // 5. Optional required WebMCP tools list
  const requiredTools = config.requiredTools ?? [];
  if (requiredTools.length > 0) {
    const missing = requiredTools.filter((name) => !tools.all.includes(name));
    if (missing.length > 0) {
      failures.push({
        id: "agent-readiness:webmcp-required-tools",
        url,
        message: `Missing required WebMCP tool(s): ${missing.join(", ")} (found: ${tools.all.join(", ") || "none"})`,
      });
    }
  }

  return {
    passed: failures.length === 0,
    tools,
    checks: {
      llmsTxt: { status: llmsStatus, detail: llmsDetail },
      ard: { status: ardStatus, detail: ardDetail },
      webMcpForms: { status: formsStatus, detail: formsDetail },
      webMcpSchema: { status: schemaStatus, detail: schemaDetail },
    },
    failures,
    warnings,
  };
}

function formatMetricValue(id, value) {
  if (!Number.isFinite(value)) return "?";
  if (id === "cumulative-layout-shift") return value.toFixed(3);
  if (id === "largest-contentful-paint") return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

function resolveInsightNumericValue(audit, rule) {
  if (rule.unit === "byte") {
    if (audit?.numericUnit === "byte" && Number.isFinite(audit.numericValue)) return audit.numericValue;
    if (Number.isFinite(audit?.details?.overallSavingsBytes)) return audit.details.overallSavingsBytes;
    if (Number.isFinite(audit?.details?.debugData?.wastedBytes)) return audit.details.debugData.wastedBytes;
    return null;
  }
  return Number.isFinite(audit?.numericValue) ? audit.numericValue : null;
}

function formatInsightValue(audit, unit, resolvedValue) {
  if (Number.isFinite(resolvedValue)) {
    if (unit === "byte" || audit?.numericUnit === "byte") return `${(resolvedValue / 1024).toFixed(1)} KiB`;
    if (unit === "ms" || audit?.numericUnit === "millisecond") return `${Math.round(resolvedValue)} ms`;
    return String(resolvedValue);
  }
  return audit?.displayValue ?? (audit?.score === 0 ? "fail" : "pass");
}

function formatThreshold(rule) {
  if (Number.isFinite(rule.maxNumericValue)) {
    if (rule.unit === "byte") return `<= ${(rule.maxNumericValue / 1024).toFixed(0)} KiB`;
    if (rule.unit === "ms") return `<= ${rule.maxNumericValue} ms`;
    return `<= ${rule.maxNumericValue}`;
  }
  if (Number.isFinite(rule.minScore)) return `score >= ${rule.minScore}`;
  return "";
}

/**
 * Evaluates a single Lighthouse report against category budgets, Core Web Vitals, insights and agent-readiness rules.
 */
export function evaluateLhr({ url, formFactor, lhr, preset, originProbe, performanceUnmeasured = false }) {
  const failures = [];
  const warnings = [];
  const budget = preset.budgets[formFactor];

  // Category scores
  const categories = {};
  for (const catId of preset.categories) {
    const score = lhr?.categories?.[catId]?.score ?? null;
    categories[catId] = score;
    const minScore = budget.categories[catId];
    if (minScore === undefined || minScore === null) continue;
    if (catId === "performance" && performanceUnmeasured) {
      warnings.push({
        id: `categories:${catId}`,
        url,
        formFactor,
        message: `${formFactor} performance left unmeasured due to slow runner CPU (score ${score === null ? "?" : Math.round(score * 100)})`,
      });
      continue;
    }
    if (!Number.isFinite(score) || score < minScore) {
      failures.push({
        id: `categories:${catId}`,
        url,
        formFactor,
        message: `${formFactor} ${catId} score ${score === null ? "?" : Math.round(score * 100)} < ${Math.round(minScore * 100)}`,
      });
    }
  }

  // Core Web Vitals / metrics
  const metrics = {};
  for (const [metricId, maxVal] of Object.entries(budget.metrics)) {
    const audit = lhr?.audits?.[metricId];
    const value = audit?.numericValue ?? null;
    metrics[metricId] = value;
    if (maxVal === undefined || maxVal === null) continue;
    if (performanceUnmeasured && metricId !== "cumulative-layout-shift") continue;
    if (!Number.isFinite(value) || value > maxVal) {
      failures.push({
        id: `metrics:${metricId}`,
        url,
        formFactor,
        message: `${formFactor} ${metricId} ${formatMetricValue(metricId, value)} > ${formatMetricValue(metricId, maxVal)}`,
      });
    }
  }

  // Insight & unused-JS assertions
  const insights = {};
  for (const [auditId, rule] of Object.entries(preset.insights)) {
    const audit = lhr?.audits?.[auditId];
    const level = rule.level ?? "warn";
    if (!audit || audit.scoreDisplayMode === "notApplicable") {
      insights[auditId] = { status: "pass", level, numericValue: 0, displayValue: "n/a", threshold: formatThreshold(rule) };
      continue;
    }
    const numericValue = resolveInsightNumericValue(audit, rule);
    let violated = false;
    if (Number.isFinite(rule.maxNumericValue) && numericValue !== null) {
      violated = numericValue > rule.maxNumericValue;
    } else if (Number.isFinite(rule.minScore) && Number.isFinite(audit.score)) {
      violated = audit.score < rule.minScore;
    } else if (audit.score === 0) {
      violated = true;
    }

    const displayValue = formatInsightValue(audit, rule.unit, numericValue);
    const threshold = formatThreshold(rule);
    const status = !violated ? "pass" : level === "off" ? "off" : level === "warn" ? "warn" : "fail";
    insights[auditId] = { status, level, numericValue, score: audit.score, displayValue, threshold };

    if (violated && level !== "off") {
      recordFinding(level, failures, warnings, {
        id: `insight:${auditId}`,
        url,
        formFactor,
        message: `${formFactor} ${auditId} ${displayValue} (budget ${threshold})`,
      });
    }
  }

  // Explicit agent-readiness checks
  const agentReadiness = evaluateAgentReadiness({
    url,
    lhr,
    originProbe,
    config: preset.agentReadiness,
  });
  for (const f of agentReadiness.failures) failures.push({ ...f, formFactor });
  for (const w of agentReadiness.warnings) warnings.push({ ...w, formFactor });

  return {
    url,
    formFactor,
    passed: failures.length === 0,
    performanceUnmeasured,
    benchmarkIndex: Number.isFinite(lhr?.environment?.benchmarkIndex) ? Math.round(lhr.environment.benchmarkIndex) : null,
    cpuSlowdownMultiplier: lhr?.configSettings?.throttling?.cpuSlowdownMultiplier ?? null,
    categories,
    metrics,
    insights,
    agentReadiness,
    failures,
    warnings,
  };
}
