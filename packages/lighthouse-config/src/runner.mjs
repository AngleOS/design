// Lighthouse runner: Chrome discovery, CPU slowdown calibration, local/remote server management, report generation (design#233).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import lighthouse from "lighthouse";
import { evaluateLhr, probeOriginAgentFiles } from "./assert.mjs";
import { buildLighthouseConfig, FORM_FACTORS, getPreset, loadConfigOverrides } from "./presets.mjs";
import { buildSummary, formatSummaryMarkdown, urlKey } from "./summary.mjs";

/** Below this benchmarkIndex Lighthouse warns that the CPU is slower than a reference phone. */
export const SLOW_CPU = 1000;

/**
 * Splits a string of Chrome flags into argv tokens while preserving spaces inside quoted values and inside
 * `--flag=value with spaces` forms (e.g. `--host-resolver-rules=MAP *.ca-server 127.0.0.1 --ignore-certificate-errors`).
 */
export function splitChromeFlags(raw) {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  const tokens = [];
  let cur = "";
  let quote = null;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      // Split only when the next non-whitespace token starts a new `--flag` (or when current token has no `=`).
      let j = i;
      while (j < trimmed.length && /\s/.test(trimmed[j])) j++;
      const nextStartsFlag = trimmed.slice(j).startsWith("--");
      if (cur && (nextStartsFlag || !cur.includes("="))) {
        tokens.push(cur);
        cur = "";
      } else if (cur) {
        cur += " ";
      }
      i = j - 1;
      continue;
    }
    cur += ch;
  }
  if (cur) tokens.push(cur);
  return tokens;
}

/**
 * Calibrates mobile CPU slowdown to the runner's `benchmarkIndex` (matching Lighthouse's throttling calculator and
 * AngleOS/website D-20261210-lighthouse-slow-runner), clamped to [1, 4].
 */
export function cpuSlowdown(benchmarkIndex) {
  if (!Number.isFinite(benchmarkIndex)) return 4;
  const raw =
    benchmarkIndex >= 1300
      ? 3 + (benchmarkIndex - 1300) / 233
      : benchmarkIndex >= 800
        ? 2 + (benchmarkIndex - 800) / 500
        : 1 + (benchmarkIndex - 150) / 650;
  return Math.round(Math.min(4, Math.max(1, raw)) * 10) / 10;
}

/**
 * Resolves URLs from a string (newline-separated or path to a `.json` file) or array, resolving relative paths
 * against `baseUrl`.
 */
export function resolveUrls({ urls, baseUrl = "", cwd = process.cwd() }) {
  let rawList = [];
  if (Array.isArray(urls)) {
    rawList = urls.map((u) => String(u).trim()).filter(Boolean);
  } else if (typeof urls === "string" && urls.trim()) {
    const trimmed = urls.trim();
    const candidatePath = resolve(cwd, trimmed);
    if (!trimmed.includes("\n") && trimmed.endsWith(".json") && existsSync(candidatePath)) {
      const parsed = JSON.parse(readFileSync(candidatePath, "utf8"));
      rawList = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.urls) ? parsed.urls : [];
      rawList = rawList.map((u) => String(u).trim()).filter(Boolean);
    } else {
      rawList = trimmed
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"));
    }
  }

  if (rawList.length === 0) {
    rawList = ["/"];
  }

  const out = [];
  for (const item of rawList) {
    let full;
    if (/^https?:\/\//i.test(item)) {
      full = new URL(item).href;
    } else if (baseUrl) {
      full = new URL(item, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).href;
    } else {
      throw new Error(`Relative URL "${item}" requires --base-url, --serve-command, or --serve-dir`);
    }
    const parsed = new URL(full);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported URL protocol: ${full}`);
    }
    out.push(parsed.href);
  }
  return out;
}

const SYSTEM_CHROME_CANDIDATES = [
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
];

function findPlaywrightChromiumInDir(baseDir) {
  if (!baseDir || !existsSync(baseDir)) return null;
  try {
    const entries = readdirSync(baseDir, { withFileTypes: true }).sort((a, b) => b.name.localeCompare(a.name));
    // Prefer full `chromium-*` over `chromium_headless_shell-*`, and recurse one level for distro subdirs.
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith("chromium-")) {
        for (const rel of ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]) {
          const bin = join(baseDir, entry.name, rel);
          if (existsSync(bin)) return bin;
        }
      }
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith("chromium")) continue;
      const nested = findPlaywrightChromiumInDir(join(baseDir, entry.name));
      if (nested) return nested;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Finds an existing Chrome or Chromium executable without downloading one: `chromePath` arg → `CHROME_PATH` env →
 * system Chrome/Chromium (pre-baked on `[self-hosted, ci, Linux, X64]`) → Playwright's cached Chromium under
 * `PLAYWRIGHT_BROWSERS_PATH` or `~/.cache/ms-playwright`.
 */
export function findChrome(explicitPath = process.env.CHROME_PATH) {
  if (explicitPath && existsSync(explicitPath)) return explicitPath;
  for (const candidate of SYSTEM_CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  const pwDirs = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), ".cache", "ms-playwright")].filter(Boolean);
  for (const dir of pwDirs) {
    const found = findPlaywrightChromiumInDir(dir);
    if (found) return found;
  }
  throw new Error(
    "No Chrome or Chromium executable found. Set CHROME_PATH, install google-chrome-stable, or run `npx playwright install chromium`.",
  );
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".map": "application/json",
};

/** Parses Cloudflare-style `_headers` files into `[{ pattern, headers }]`. */
export function parseHeadersFile(text) {
  const rules = [];
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(rawLine)) {
      current = { pattern: line.trim(), headers: {} };
      rules.push(current);
    } else if (current) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim();
        current.headers[key] = current.headers[key] ? `${current.headers[key]}, ${val}` : val;
      }
    }
  }
  return rules;
}

function matchHeaderPattern(pattern, pathname) {
  if (pattern === "/*" || pattern === pathname) return true;
  if (pattern.endsWith("/*")) return pathname.startsWith(pattern.slice(0, -1));
  return false;
}

/**
 * Starts a lightweight static file server for `dir`, applying `_headers` if present in `dir`.
 */
export async function startStaticServer(dir, { port = 0, host = "127.0.0.1" } = {}) {
  const root = resolve(dir);
  const headersPath = join(root, "_headers");
  const headerRules = existsSync(headersPath) ? parseHeadersFile(readFileSync(headersPath, "utf8")) : [];

  const server = createServer((req, res) => {
    const rawPath = new URL(req.url ?? "/", `http://${host}`).pathname;
    const cleanPath = normalize(decodeURIComponent(rawPath)).replace(/^(\.\.[/\\])+/, "");
    let filePath = join(root, cleanPath);
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, "index.html");
    } else if (!existsSync(filePath) && !extname(filePath) && existsSync(`${filePath}.html`)) {
      filePath = `${filePath}.html`;
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html><h1>Not found</h1>");
      return;
    }
    const headers = { "content-type": MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream" };
    for (const rule of headerRules) {
      if (matchHeaderPattern(rule.pattern, cleanPath)) Object.assign(headers, rule.headers);
    }
    res.writeHead(200, headers).end(readFileSync(filePath));
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, host, resolveListen);
  });
  const addr = server.address();
  const baseUrl = `http://${host}:${addr.port}`;
  return {
    baseUrl,
    port: addr.port,
    close: () => new Promise((r) => server.close(r)),
  };
}

/**
 * Starts a shell serve command in its own process group and waits until `readyPattern` appears and/or `readyUrl`
 * responds with HTTP status < 500. Always kills the full process group on `close()`.
 */
export async function startServeCommand(
  command,
  { cwd = process.cwd(), readyUrl = "", readyPattern = "", timeoutMs = 60_000, env = process.env } = {},
) {
  const child = spawn("bash", ["-lc", command], {
    cwd,
    env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let exited = false;
  let exitCode = null;
  let patternMatched = !readyPattern;
  const regex = readyPattern ? new RegExp(readyPattern) : null;
  const logs = [];
  const onData = (chunk) => {
    const text = chunk.toString("utf8");
    logs.push(text);
    if (logs.length > 40) logs.shift();
    if (regex && regex.test(text)) patternMatched = true;
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
  child.on("exit", (code) => {
    exited = true;
    exitCode = code;
  });

  const killTree = () => {
    if (exited || !child.pid) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      try {
        child.kill("SIGTERM");
      } catch {}
    }
  };

  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      if (exited) {
        throw new Error(`serve-command exited early with code ${exitCode}:\n${logs.join("").slice(-1200)}`);
      }
      if (patternMatched) {
        if (!readyUrl) break;
        try {
          const res = await fetch(readyUrl, { redirect: "manual", signal: AbortSignal.timeout(2000) });
          await res.body?.cancel();
          if (res.status < 500) break;
        } catch {
          // Server still starting
        }
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `serve-command did not become ready within ${timeoutMs} ms (${readyUrl || readyPattern}):\n${logs.join("").slice(-1200)}`,
      );
    }
  } catch (err) {
    killTree();
    throw err;
  }

  return { close: async () => killTree() };
}

async function getFreePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((r) => probe.once("listening", r));
  const { port } = probe.address();
  await new Promise((r) => probe.close(r));
  return port;
}

async function launchChrome({ chromePath, extraChromeFlags = [] }) {
  const port = await getFreePort();
  const userDataDir = mkdtempSync(join(tmpdir(), "angleos-lh-chrome-"));
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--no-first-run",
    "--enable-features=WebMCP",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    ...extraChromeFlags,
  ];
  const proc = spawn(chromePath, args, { detached: true, stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  proc.stderr?.on("data", (d) => {
    stderr = (stderr + d.toString("utf8")).slice(-2000);
  });

  const killGroup = (signal) => {
    if (!proc.pid) return;
    try {
      process.kill(-proc.pid, signal);
    } catch {
      try {
        proc.kill(signal);
      } catch {}
    }
  };

  const cleanupDir = () => {
    try {
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Ignore transient Chrome helper files still flushing during shutdown.
    }
  };

  const deadline = Date.now() + 20_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      cleanupDir();
      throw new Error(`Chrome exited early (${proc.exitCode}): ${stderr}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!ready) {
    killGroup("SIGKILL");
    cleanupDir();
    throw new Error(`Chrome DevTools port ${port} did not open within 20s: ${stderr}`);
  }

  return {
    port,
    close: async () => {
      if (proc.exitCode === null) {
        killGroup("SIGTERM");
        await new Promise((r) => {
          const t = setTimeout(() => {
            killGroup("SIGKILL");
            r();
          }, 3000);
          proc.once("exit", () => {
            clearTimeout(t);
            r();
          });
        });
      }
      // Give Chrome's helper subprocesses a brief moment to release locks in userDataDir.
      await new Promise((r) => setTimeout(r, 100));
      cleanupDir();
    },
  };
}

function slugifyUrl(rawUrl) {
  const key = urlKey(rawUrl);
  const slug = key
    .replace(/^https?:\/\//, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "root";
}

/**
 * Runs Lighthouse for one URL and form factor, calibrating mobile CPU slowdown on slow/busy runners and retrying on
 * performance misses up to `maxRuns`, returning the best run (highest performance score).
 */
async function collectBestRun({ url, formFactor, preset, maxRuns, chromePath, extraChromeFlags, log }) {
  const perfBudget = preset.budgets[formFactor].categories.performance ?? 0;
  let best = null;
  let slowdown = formFactor === "mobile" ? 4 : 1;
  const benchmarkIndices = [];

  for (let attempt = 1; attempt <= maxRuns; attempt++) {
    const config = buildLighthouseConfig(preset, formFactor, {
      cpuSlowdownMultiplier: formFactor === "mobile" ? slowdown : undefined,
    });
    const chrome = await launchChrome({ chromePath, extraChromeFlags });
    let result;
    try {
      result = await lighthouse(url, { port: chrome.port, output: ["json", "html"], logLevel: "error" }, config);
    } finally {
      await chrome.close();
    }
    const { lhr, report } = result;
    const perfScore = lhr.categories?.performance?.score ?? 0;
    const bi = Math.round(lhr.environment?.benchmarkIndex ?? 0);
    benchmarkIndices.push(bi);
    log(
      `[lighthouse] ${urlKey(url)} (${formFactor} #${attempt}/${maxRuns}): perf=${Math.round(perfScore * 100)} benchmarkIndex=${bi} slowdown=${lhr.configSettings?.throttling?.cpuSlowdownMultiplier ?? 1}x`,
    );

    if (!best || perfScore > (best.lhr.categories?.performance?.score ?? -1)) {
      best = { lhr, reportJson: report[0], reportHtml: report[1] };
    }

    // Early stop once performance meets budget (and for mobile, once CPU benchmark was sane or met budget).
    if (perfScore >= perfBudget) break;
    if (formFactor === "mobile") {
      slowdown = cpuSlowdown(bi);
    }
  }

  const bestPerf = best.lhr.categories?.performance?.score ?? 0;
  const performanceUnmeasured =
    formFactor === "mobile" && bestPerf < perfBudget && benchmarkIndices.every((bi) => bi > 0 && bi < SLOW_CPU);

  return { ...best, performanceUnmeasured };
}

/**
 * Runs the full Lighthouse gate (optional server, origin agent probes, mobile + desktop audits, assertions, reports,
 * summary JSON + Markdown with optional baseline delta).
 */
export async function runGate({
  urls,
  baseUrl = "",
  serveCommand = "",
  serveDir = "",
  readyUrl = "",
  readyPattern = "",
  readyTimeoutMs = 60_000,
  preset: presetName = "site",
  blocking = false,
  formFactors = FORM_FACTORS,
  runs = 3,
  outputDir = ".lighthouse-gate",
  baselinePath = "",
  configPath = "",
  chromePath = process.env.CHROME_PATH,
  extraChromeFlags = [],
  cwd = process.cwd(),
  log = (msg) => console.log(msg),
} = {}) {
  const overrides = await loadConfigOverrides(configPath, cwd);
  const preset = getPreset(presetName, overrides);
  const resolvedChrome = findChrome(chromePath);
  const mergedChromeFlags = [...preset.extraChromeFlags, ...extraChromeFlags];

  let serverHandle = null;
  let effectiveBaseUrl = baseUrl;

  if (serveDir) {
    serverHandle = await startStaticServer(resolve(cwd, serveDir));
    effectiveBaseUrl = effectiveBaseUrl || serverHandle.baseUrl;
    log(`[lighthouse] serving ${serveDir} at ${effectiveBaseUrl}`);
  } else if (serveCommand) {
    const probeTarget = readyUrl || (effectiveBaseUrl ? new URL("/", effectiveBaseUrl).href : "");
    serverHandle = await startServeCommand(serveCommand, {
      cwd,
      readyUrl: probeTarget,
      readyPattern,
      timeoutMs: readyTimeoutMs,
    });
    log(`[lighthouse] server ready (${probeTarget || readyPattern || "started"})`);
  }

  const targetUrls = resolveUrls({ urls, baseUrl: effectiveBaseUrl, cwd });
  const outAbs = resolve(cwd, outputDir);
  mkdirSync(outAbs, { recursive: true });

  const evaluations = [];
  try {
    // Probe each unique origin once for /llms.txt and /.well-known/ard.json
    const probes = new Map();
    for (const url of targetUrls) {
      const origin = new URL(url).origin;
      if (!probes.has(origin)) {
        probes.set(
          origin,
          await probeOriginAgentFiles(origin, {
            llmsPath: preset.agentReadiness.llmsTxt?.path ?? "/llms.txt",
            ardPath: preset.agentReadiness.ard?.path ?? "/.well-known/ard.json",
          }),
        );
      }
    }

    const usedSlugs = new Map();
    for (const url of targetUrls) {
      const originProbe = probes.get(new URL(url).origin);
      const baseSlug = slugifyUrl(url);
      const count = usedSlugs.get(baseSlug) ?? 0;
      usedSlugs.set(baseSlug, count + 1);
      const slug = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;

      for (const formFactor of formFactors) {
        const { lhr, reportJson, reportHtml, performanceUnmeasured } = await collectBestRun({
          url,
          formFactor,
          preset,
          maxRuns: Math.max(1, Number(runs) || 1),
          chromePath: resolvedChrome,
          extraChromeFlags: mergedChromeFlags,
          log,
        });

        writeFileSync(join(outAbs, `${slug}-${formFactor}.json`), reportJson);
        writeFileSync(join(outAbs, `${slug}-${formFactor}.html`), reportHtml);

        const evaluation = evaluateLhr({
          url,
          formFactor,
          lhr,
          preset,
          originProbe,
          performanceUnmeasured,
        });
        evaluations.push(evaluation);
      }
    }
  } finally {
    await serverHandle?.close();
  }

  let baseline = null;
  if (baselinePath && existsSync(resolve(cwd, baselinePath))) {
    try {
      baseline = JSON.parse(readFileSync(resolve(cwd, baselinePath), "utf8"));
    } catch (err) {
      log(`[lighthouse] warning: could not parse baseline ${baselinePath}: ${err.message}`);
    }
  }

  const summary = buildSummary(evaluations, { preset: preset.name, blocking });
  const markdown = formatSummaryMarkdown(summary, { baseline });

  writeFileSync(join(outAbs, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(join(outAbs, "summary.md"), markdown);

  const exitCode = blocking && !summary.passed ? 1 : 0;
  return {
    passed: summary.passed,
    blocking,
    exitCode,
    outputDir: outAbs,
    summary,
    markdown,
  };
}
