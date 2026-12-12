// Summary builder and Markdown formatter (mobile and desktop side by side with baseline deltas, design#233).
import { CATEGORIES } from "./presets.mjs";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Normalizes a URL to a stable comparison key across runs: loopback URLs compare by pathname + search so ephemeral
 * local server ports still match previous default-branch runs; remote URLs keep origin + pathname + search.
 */
export function urlKey(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const pathPart = `${u.pathname}${u.search}`;
    if (LOOPBACK_HOSTS.has(u.hostname)) return pathPart || "/";
    return `${u.origin}${pathPart}`;
  } catch {
    return rawUrl;
  }
}

const CHECK_SEVERITY = { off: 0, pass: 1, warn: 2, fail: 3 };

function mergeCheck(a, b) {
  if (!a) return b;
  if (!b) return a;
  const sa = CHECK_SEVERITY[a.status] ?? 1;
  const sb = CHECK_SEVERITY[b.status] ?? 1;
  if (sb > sa) return b;
  if (sa > sb) return a;
  if (a.detail === b.detail) return a;
  return { status: a.status, detail: `${a.detail}; ${b.detail}` };
}

function mergeAgentReadiness(a, b) {
  if (!a) return b;
  if (!b) return a;
  const imperative = [...new Set([...(a.tools?.imperative ?? []), ...(b.tools?.imperative ?? [])])];
  const declarative = [...new Set([...(a.tools?.declarative ?? []), ...(b.tools?.declarative ?? [])])];
  const all = [...new Set([...imperative, ...declarative, ...(a.tools?.all ?? []), ...(b.tools?.all ?? [])])];
  return {
    passed: a.passed && b.passed,
    tools: {
      supported: Boolean(a.tools?.supported) && Boolean(b.tools?.supported),
      imperative,
      declarative,
      all,
    },
    checks: {
      llmsTxt: mergeCheck(a.checks?.llmsTxt, b.checks?.llmsTxt),
      ard: mergeCheck(a.checks?.ard, b.checks?.ard),
      webMcpForms: mergeCheck(a.checks?.webMcpForms, b.checks?.webMcpForms),
      webMcpSchema: mergeCheck(a.checks?.webMcpSchema, b.checks?.webMcpSchema),
    },
    failures: [...(a.failures ?? []), ...(b.failures ?? [])],
    warnings: [...(a.warnings ?? []), ...(b.warnings ?? [])],
  };
}

/**
 * Builds the compact, machine-readable `summary.json` saved alongside HTML/JSON reports and reused as `--baseline`.
 */
export function buildSummary(evaluations, meta = {}) {
  const byKey = new Map();
  for (const ev of evaluations) {
    const key = urlKey(ev.url);
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        url: ev.url,
        mobile: null,
        desktop: null,
        agentReadiness: null,
      });
    }
    const entry = byKey.get(key);
    entry[ev.formFactor] = {
      passed: ev.passed,
      performanceUnmeasured: ev.performanceUnmeasured ?? false,
      benchmarkIndex: ev.benchmarkIndex,
      cpuSlowdownMultiplier: ev.cpuSlowdownMultiplier,
      categories: ev.categories,
      metrics: ev.metrics,
      insights: ev.insights,
      failures: ev.failures,
      warnings: ev.warnings,
    };
    entry.agentReadiness = mergeAgentReadiness(entry.agentReadiness, ev.agentReadiness);
  }

  const urls = [...byKey.values()];
  const failures = evaluations.flatMap((e) => e.failures);
  const warnings = evaluations.flatMap((e) => e.warnings);

  return {
    version: 1,
    generatedAt: meta.generatedAt ?? new Date().toISOString(),
    commit: meta.commit ?? process.env.GITHUB_SHA ?? null,
    ref: meta.ref ?? process.env.GITHUB_REF_NAME ?? null,
    preset: meta.preset ?? "site",
    blocking: Boolean(meta.blocking),
    passed: failures.length === 0,
    failureCount: failures.length,
    warningCount: warnings.length,
    urls,
  };
}

function fmtScore(score) {
  return Number.isFinite(score) ? String(Math.round(score * 100)) : "?";
}

function fmtScoreDelta(curr, prev) {
  if (!Number.isFinite(curr)) return "?";
  const c = Math.round(curr * 100);
  if (!Number.isFinite(prev)) return String(c);
  const d = c - Math.round(prev * 100);
  if (d === 0) return `${c} (0)`;
  return `${c} (${d > 0 ? `+${d}` : d})`;
}

function fmtMs(val, asSeconds = false) {
  if (!Number.isFinite(val)) return "?";
  return asSeconds ? `${(val / 1000).toFixed(2)}s` : `${Math.round(val)}ms`;
}

function fmtMsDelta(curr, prev, asSeconds = false) {
  if (!Number.isFinite(curr)) return "?";
  const base = fmtMs(curr, asSeconds);
  if (!Number.isFinite(prev)) return base;
  const diff = curr - prev;
  if (asSeconds) {
    const ds = Number((diff / 1000).toFixed(2));
    if (ds === 0) return `${base} (0)`;
    return `${base} (${ds > 0 ? `+${ds.toFixed(2)}s` : `${ds.toFixed(2)}s`})`;
  }
  const dm = Math.round(diff);
  if (dm === 0) return `${base} (0)`;
  return `${base} (${dm > 0 ? `+${dm}ms` : `${dm}ms`})`;
}

function fmtClsDelta(curr, prev) {
  if (!Number.isFinite(curr)) return "?";
  const base = curr.toFixed(3);
  if (!Number.isFinite(prev)) return base;
  const d = Number((curr - prev).toFixed(3));
  if (d === 0) return `${base} (0)`;
  return `${base} (${d > 0 ? `+${d.toFixed(3)}` : d.toFixed(3)})`;
}

function pairCell(mobileVal, desktopVal, hasMobile, hasDesktop) {
  if (hasMobile && hasDesktop) return `${mobileVal} / ${desktopVal}`;
  if (hasMobile) return mobileVal;
  if (hasDesktop) return desktopVal;
  return "—";
}

/**
 * Formats a Markdown job summary showing Mobile / Desktop side by side with deltas against a baseline `summary.json`.
 */
export function formatSummaryMarkdown(summary, { baseline = null } = {}) {
  const baselineByKey = new Map((baseline?.urls ?? []).map((u) => [u.key ?? urlKey(u.url), u]));
  const hasBaseline = baselineByKey.size > 0;
  const mode = summary.blocking ? "blocking" : "report-only";
  const verdict = summary.passed ? "passed" : summary.blocking ? "failed" : "failed (report-only)";
  const lines = [];

  lines.push(`## Lighthouse gate (${summary.preset}, ${mode})`);
  lines.push("");
  const metaParts = [
    `Status: **${verdict}**`,
    `Failures: ${summary.failureCount}`,
    `Warnings: ${summary.warningCount}`,
  ];
  if (hasBaseline) {
    const baseCommit = baseline.commit ? baseline.commit.slice(0, 7) : "previous default-branch run";
    metaParts.push(`Delta vs \`${baseCommit}\``);
  }
  lines.push(metaParts.join(" · "));
  lines.push("");

  // Side-by-side Mobile / Desktop scores & CWV table
  const hasMobile = summary.urls.some((u) => u.mobile);
  const hasDesktop = summary.urls.some((u) => u.desktop);
  const ffLabel = hasMobile && hasDesktop ? "M / D" : hasMobile ? "Mobile" : "Desktop";

  lines.push(`### Scores and Core Web Vitals (${ffLabel})`);
  lines.push("");
  lines.push(
    `| URL | Perf (${ffLabel}) | A11y (${ffLabel}) | BP (${ffLabel}) | SEO (${ffLabel}) | Agentic (${ffLabel}) | LCP (${ffLabel}) | CLS (${ffLabel}) | TBT (${ffLabel}) |`,
  );
  lines.push("|---|---|---|---|---|---|---|---|---|");

  for (const entry of summary.urls) {
    const prev = baselineByKey.get(entry.key);
    const m = entry.mobile;
    const d = entry.desktop;
    const pm = prev?.mobile;
    const pd = prev?.desktop;

    const catCells = CATEGORIES.map((cat) =>
      pairCell(
        m ? (hasBaseline ? fmtScoreDelta(m.categories?.[cat], pm?.categories?.[cat]) : fmtScore(m.categories?.[cat])) : "—",
        d ? (hasBaseline ? fmtScoreDelta(d.categories?.[cat], pd?.categories?.[cat]) : fmtScore(d.categories?.[cat])) : "—",
        hasMobile,
        hasDesktop,
      ),
    );

    const lcpCell = pairCell(
      m ? (hasBaseline ? fmtMsDelta(m.metrics?.["largest-contentful-paint"], pm?.metrics?.["largest-contentful-paint"], true) : fmtMs(m.metrics?.["largest-contentful-paint"], true)) : "—",
      d ? (hasBaseline ? fmtMsDelta(d.metrics?.["largest-contentful-paint"], pd?.metrics?.["largest-contentful-paint"], true) : fmtMs(d.metrics?.["largest-contentful-paint"], true)) : "—",
      hasMobile,
      hasDesktop,
    );
    const clsCell = pairCell(
      m ? (hasBaseline ? fmtClsDelta(m.metrics?.["cumulative-layout-shift"], pm?.metrics?.["cumulative-layout-shift"]) : (Number.isFinite(m.metrics?.["cumulative-layout-shift"]) ? m.metrics["cumulative-layout-shift"].toFixed(3) : "?")) : "—",
      d ? (hasBaseline ? fmtClsDelta(d.metrics?.["cumulative-layout-shift"], pd?.metrics?.["cumulative-layout-shift"]) : (Number.isFinite(d.metrics?.["cumulative-layout-shift"]) ? d.metrics["cumulative-layout-shift"].toFixed(3) : "?")) : "—",
      hasMobile,
      hasDesktop,
    );
    const tbtCell = pairCell(
      m ? (hasBaseline ? fmtMsDelta(m.metrics?.["total-blocking-time"], pm?.metrics?.["total-blocking-time"], false) : fmtMs(m.metrics?.["total-blocking-time"], false)) : "—",
      d ? (hasBaseline ? fmtMsDelta(d.metrics?.["total-blocking-time"], pd?.metrics?.["total-blocking-time"], false) : fmtMs(d.metrics?.["total-blocking-time"], false)) : "—",
      hasMobile,
      hasDesktop,
    );

    lines.push(`| \`${entry.key}\` | ${catCells.join(" | ")} | ${lcpCell} | ${clsCell} | ${tbtCell} |`);
  }

  // Explicit agent-readiness table
  lines.push("");
  lines.push("### Agent readiness");
  lines.push("");
  lines.push("| URL | /llms.txt | /.well-known/ard.json | WebMCP forms | WebMCP tools | Schema validity |");
  lines.push("|---|---|---|---|---|---|");
  for (const entry of summary.urls) {
    const ar = entry.agentReadiness;
    if (!ar) {
      lines.push(`| \`${entry.key}\` | — | — | — | — | — |`);
      continue;
    }
    const fmtCheck = (c) => (c ? `**${c.status}** (${c.detail})` : "—");
    const toolsText = ar.tools?.all?.length ? ar.tools.all.join(", ") : "none";
    lines.push(
      `| \`${entry.key}\` | ${fmtCheck(ar.checks?.llmsTxt)} | ${fmtCheck(ar.checks?.ard)} | ${fmtCheck(ar.checks?.webMcpForms)} | ${toolsText} | ${fmtCheck(ar.checks?.webMcpSchema)} |`,
    );
  }

  // Insights & unused JS warnings/failures
  const insightRows = [];
  for (const entry of summary.urls) {
    for (const ff of ["mobile", "desktop"]) {
      const r = entry[ff];
      if (!r?.insights) continue;
      for (const [id, info] of Object.entries(r.insights)) {
        if (info.status === "warn" || info.status === "fail") {
          insightRows.push(`| \`${entry.key}\` | ${ff} | \`${id}\` | ${info.status} | ${info.displayValue} | ${info.threshold} |`);
        }
      }
    }
  }
  if (insightRows.length > 0) {
    lines.push("");
    lines.push("### Insights and unused JavaScript");
    lines.push("");
    lines.push("| URL | Form factor | Audit | Level | Measured | Budget |");
    lines.push("|---|---|---|---|---|---|");
    lines.push(...insightRows);
  }

  // Failures list
  const allFailures = summary.urls.flatMap((u) => [
    ...(u.mobile?.failures ?? []),
    ...(u.desktop?.failures ?? []),
  ]);
  if (allFailures.length > 0) {
    lines.push("");
    lines.push("### Assertion failures");
    lines.push("");
    for (const f of allFailures) {
      lines.push(`- \`${urlKey(f.url)}\` (${f.formFactor ?? "page"}) \`${f.id}\`: ${f.message}`);
    }
  }

  // Runner telemetry
  const runnerNotes = [];
  for (const u of summary.urls) {
    for (const ff of ["mobile", "desktop"]) {
      const r = u[ff];
      if (!r) continue;
      const bi = r.benchmarkIndex ?? "?";
      const mult = r.cpuSlowdownMultiplier ?? "?";
      runnerNotes.push(`\`${u.key}\` ${ff}: benchmarkIndex ${bi}, CPU slowdown ${mult}x${r.performanceUnmeasured ? " (unmeasured)" : ""}`);
    }
  }
  if (runnerNotes.length > 0) {
    lines.push("");
    lines.push(`Runner: ${runnerNotes.join(" · ")}`);
  }

  return `${lines.join("\n")}\n`;
}
