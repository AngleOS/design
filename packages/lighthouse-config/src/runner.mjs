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

/**
 * Default Chrome flags for headless Lighthouse and CDP probe sessions. Includes chrome-launcher's
 * background-networking and telemetry suppression flags so Chrome does not emit internal requests
 * (such as Clearcut `play.google.com/log`) that pollute `network-dependency-tree-insight` during audits.
 */
export const DEFAULT_CHROME_FLAGS = Object.freeze([
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--disable-dev-shm-usage",
  "--disable-extensions",
  "--disable-component-extensions-with-background-pages",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-client-side-phishing-detection",
  "--disable-sync",
  "--metrics-recording-only",
  "--disable-default-apps",
  "--disable-domain-reliability",
  "--no-default-browser-check",
  "--no-first-run",
  "--enable-features=WebMCP",
]);

/**
 * Builds the argv list passed to Chrome for a headless Lighthouse or CDP probe session.
 */
export function buildChromeLaunchArgs({ port, userDataDir, extraChromeFlags = [] }) {
  return [
    ...DEFAULT_CHROME_FLAGS,
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    ...extraChromeFlags,
  ];
}

async function launchChrome({ chromePath, extraChromeFlags = [] }) {
  const port = await getFreePort();
  const userDataDir = mkdtempSync(join(tmpdir(), "angleos-lh-chrome-"));
  const args = buildChromeLaunchArgs({ port, userDataDir, extraChromeFlags });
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

/**
 * Fetches HTTP resources through a launched Chrome instance over CDP so Chrome flags such as `--host-resolver-rules`
 * and `--ignore-certificate-errors` apply identically to `/llms.txt` and `/.well-known/ard.json` probes and Lighthouse.
 */
async function probeOriginsViaChrome(origins, { chromePath, extraChromeFlags, llmsPath, ardPath }) {
  const chrome = await launchChrome({ chromePath, extraChromeFlags });
  let ws;
  try {
    let targets = await (await fetch(`http://127.0.0.1:${chrome.port}/json/list`)).json();
    let target = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!target) {
      target = await (await fetch(`http://127.0.0.1:${chrome.port}/json/new?about:blank`, { method: "PUT" })).json();
    }
    if (!target?.webSocketDebuggerUrl) {
      throw new Error("Chrome DevTools exposed no page target for origin probe");
    }

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      ws.addEventListener("open", resolveOpen, { once: true });
      ws.addEventListener("error", () => rejectOpen(new Error("CDP WebSocket connection failed")), { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    const listeners = new Set();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== undefined) {
        const slot = pending.get(msg.id);
        if (!slot) return;
        pending.delete(msg.id);
        if (msg.error) slot.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else slot.resolve(msg.result);
      } else if (msg.method) {
        for (const fn of listeners) fn(msg);
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolveCmd, rejectCmd) => {
        const id = nextId++;
        pending.set(id, { resolve: resolveCmd, reject: rejectCmd });
        ws.send(JSON.stringify({ id, method, params }));
      });

    await send("Page.enable");
    await send("Network.enable");
    await send("Page.setBypassCSP", { enabled: true });

    const navigateToOrigin = async (origin) => {
      let resolveLoaded;
      const loaded = new Promise((res) => {
        resolveLoaded = res;
      });
      const onEvent = (msg) => {
        if (msg.method === "Page.frameStoppedLoading" || msg.method === "Page.loadEventFired") {
          resolveLoaded();
        }
      };
      listeners.add(onEvent);
      const timer = setTimeout(resolveLoaded, 5000);
      try {
        await send("Page.navigate", { url: `${origin}/` });
        await loaded;
      } finally {
        clearTimeout(timer);
        listeners.delete(onEvent);
      }
    };

    const chromeFetch = async (url, { signal } = {}) => {
      const { frameTree } = await send("Page.getFrameTree");
      const frameId = frameTree.frame.id;
      let abortReject;
      const abortPromise = new Promise((_, rej) => {
        abortReject = rej;
      });
      const onAbort = () => abortReject(new Error("probe timed out"));
      signal?.addEventListener("abort", onAbort, { once: true });

      try {
        const res = await Promise.race([
          send("Network.loadNetworkResource", {
            frameId,
            url,
            options: { disableCache: true, includeCredentials: false },
          }),
          abortPromise,
        ]);
        const resource = res?.resource;
        if (!resource) throw new Error("no network resource returned by Chrome");
        if (!resource.httpStatusCode && resource.netErrorName) {
          throw new Error(resource.netErrorName);
        }

        let body = "";
        if (resource.stream) {
          try {
            while (true) {
              const chunk = await Promise.race([send("IO.read", { handle: resource.stream }), abortPromise]);
              if (chunk.data) {
                body += chunk.base64Encoded ? Buffer.from(chunk.data, "base64").toString("utf8") : chunk.data;
              }
              if (chunk.eof) break;
            }
          } finally {
            await send("IO.close", { handle: resource.stream }).catch(() => {});
          }
        }

        const headers = new Headers();
        for (const [k, v] of Object.entries(resource.headers ?? {})) {
          if (!k || k.startsWith(":") || v === undefined || v === null) continue;
          for (const part of String(v).split(/\r?\n/)) {
            const trimmed = part.trim();
            if (!trimmed) continue;
            try {
              headers.append(k, trimmed);
            } catch {
              // Ignore unrelated non-standard response headers so they cannot abort the probe.
            }
          }
        }
        return {
          status: resource.httpStatusCode ?? 0,
          headers,
          text: async () => body,
        };
      } finally {
        signal?.removeEventListener("abort", onAbort);
      }
    };

    const probes = new Map();
    for (const origin of origins) {
      await navigateToOrigin(origin);
      probes.set(origin, await probeOriginAgentFiles(origin, { fetchImpl: chromeFetch, llmsPath, ardPath }));
    }
    return probes;
  } finally {
    try {
      ws?.close();
    } catch {}
    await chrome.close();
  }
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
  const budget = preset.budgets[formFactor];
  const perfBudget = budget.categories.performance ?? 0;
  const lcpBudget = budget.metrics["largest-contentful-paint"];
  const tbtBudget = budget.metrics["total-blocking-time"];
  let best = null;
  let slowdown = formFactor === "mobile" ? 4 : 1;
  const benchmarkIndices = [];

  const meetsPerfBudgets = (lhr) => {
    const perfScore = lhr.categories?.performance?.score ?? 0;
    const lcp = lhr.audits?.["largest-contentful-paint"]?.numericValue ?? Infinity;
    const tbt = lhr.audits?.["total-blocking-time"]?.numericValue ?? Infinity;
    return (
      perfScore >= perfBudget &&
      (lcpBudget === undefined || lcp <= lcpBudget) &&
      (tbtBudget === undefined || tbt <= tbtBudget)
    );
  };

  const isBetter = (candidate, current) => {
    if (!current) return true;
    const candOk = meetsPerfBudgets(candidate);
    const currOk = meetsPerfBudgets(current);
    if (candOk !== currOk) return candOk;
    const candPerf = candidate.categories?.performance?.score ?? -1;
    const currPerf = current.categories?.performance?.score ?? -1;
    if (candPerf !== currPerf) return candPerf > currPerf;
    const candTbt = candidate.audits?.["total-blocking-time"]?.numericValue ?? Infinity;
    const currTbt = current.audits?.["total-blocking-time"]?.numericValue ?? Infinity;
    return candTbt < currTbt;
  };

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

    if (isBetter(lhr, best?.lhr)) {
      best = { lhr, reportJson: report[0], reportHtml: report[1] };
    }

    // Early stop once performance score, LCP and TBT all meet budget.
    if (meetsPerfBudgets(lhr)) break;
    if (formFactor === "mobile") {
      slowdown = cpuSlowdown(bi);
    }
  }

  const performanceUnmeasured =
    formFactor === "mobile" && !meetsPerfBudgets(best.lhr) && benchmarkIndices.every((bi) => bi > 0 && bi < SLOW_CPU);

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
  if (!Array.isArray(formFactors) || formFactors.length === 0) {
    throw new Error(`Invalid formFactors: expected a non-empty subset of ${FORM_FACTORS.join(", ")}`);
  }
  for (const ff of formFactors) {
    if (!FORM_FACTORS.includes(ff)) {
      throw new Error(`Unknown form factor "${ff}". Expected one of: ${FORM_FACTORS.join(", ")}`);
    }
  }
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`Invalid runs ${JSON.stringify(runs)}: expected a positive integer`);
  }
  if (!Number.isFinite(readyTimeoutMs) || readyTimeoutMs <= 0) {
    throw new Error(`Invalid readyTimeoutMs ${JSON.stringify(readyTimeoutMs)}: expected a positive number`);
  }
  const overrides = await loadConfigOverrides(configPath, cwd);
  const preset = getPreset(presetName, overrides);
  const resolvedChrome = findChrome(chromePath);
  const mergedChromeFlags = [...preset.extraChromeFlags, ...extraChromeFlags];

  let serverHandle = null;
  let effectiveBaseUrl = baseUrl || (readyUrl ? new URL(readyUrl).origin : "");

  if (serveDir) {
    serverHandle = await startStaticServer(resolve(cwd, serveDir));
    effectiveBaseUrl = effectiveBaseUrl || serverHandle.baseUrl;
    log(`[lighthouse] serving ${serveDir} at ${effectiveBaseUrl}`);
  } else if (serveCommand) {
    let preResolvedFirst = "";
    try {
      preResolvedFirst = resolveUrls({ urls, baseUrl: effectiveBaseUrl, cwd })[0] ?? "";
    } catch {
      preResolvedFirst = "";
    }
    const probeTarget = readyUrl || preResolvedFirst || (effectiveBaseUrl ? new URL("/", effectiveBaseUrl).href : "");
    serverHandle = await startServeCommand(serveCommand, {
      cwd,
      readyUrl: probeTarget,
      readyPattern,
      timeoutMs: readyTimeoutMs,
    });
    log(`[lighthouse] server ready (${probeTarget || readyPattern || "started"})`);
  }

  const outAbs = resolve(cwd, outputDir);
  const evaluations = [];
  try {
    const targetUrls = resolveUrls({ urls, baseUrl: effectiveBaseUrl, cwd });
    mkdirSync(outAbs, { recursive: true });

    // Probe each unique origin once via Chrome CDP so --host-resolver-rules and TLS flags apply identically.
    const uniqueOrigins = [...new Set(targetUrls.map((u) => new URL(u).origin))];
    const probes = await probeOriginsViaChrome(uniqueOrigins, {
      chromePath: resolvedChrome,
      extraChromeFlags: mergedChromeFlags,
      llmsPath: preset.agentReadiness.llmsTxt?.path ?? "/llms.txt",
      ardPath: preset.agentReadiness.ard?.path ?? "/.well-known/ard.json",
    });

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
