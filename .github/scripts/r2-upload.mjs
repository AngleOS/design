// Uploads reusable-workflow reports (e.g. .github/workflows/lighthouse.yml) to an S3-compatible R2 bucket using AWS
// SigV4 (zero dependencies, Node 22+), avoiding GitHub's metered Actions artifact quota for private callers while
// keeping AngleOS/design public and independent of private actions (AngleOS/infra#850, AngleOS/infra#856).
//
// Commands:
//   node .github/scripts/r2-upload.mjs upload
//     Uploads ARTIFACT_PATH to r7/<repo>/<run id>/<attempt>/<name>/... plus an HTML index page <...>/<name>.html and
//     a $GITHUB_STEP_SUMMARY section. On default-branch runs (GITHUB_REF == refs/heads/$DEFAULT_BRANCH), also copies
//     summary.json to r30/<repo>/baseline/<name>/summary.json so later PR runs compute deltas from R2.
//     Env: ARTIFACT_NAME, ARTIFACT_PATH, ARTIFACTS_R2_ACCESS_KEY_ID, ARTIFACTS_R2_SECRET_ACCESS_KEY,
//          ARTIFACTS_SIGNING_KEY (optional), ARTIFACTS_ENDPOINT, ARTIFACTS_BUCKET, ARTIFACTS_BASE_URL,
//          GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_REF, DEFAULT_BRANCH, GITHUB_STEP_SUMMARY.
//     Storage errors warn and exit 0 so an R2 outage never fails CI; invalid CLI arguments or artifact names fail.
//   node .github/scripts/r2-upload.mjs baseline-get <out-file>
//     Fetches r30/<repo>/baseline/<name>/summary.json into <out-file> if present; warns/skips quietly on 404 or error.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PARALLEL = 8;
const ATTEMPTS = 3;
const GIVE_UP_AFTER = 3;
const SUMMARY_FILES = 100;
const RETENTION_DAYS = 7;

const TYPES = Object.assign(Object.create(null), {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
});

export function contentType(name) {
  const ext = path.extname(name).slice(1).toLowerCase();
  return (ext && TYPES[ext]) || "application/octet-stream";
}

export function isImage(name) {
  return /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(contentType(name));
}

export function checkName(name) {
  if (!name || typeof name !== "string") throw new Error("ARTIFACT_NAME: empty");
  const bad = ['"', ":", "<", ">", "|", "*", "?", "\r", "\n", "\\", "/"].filter((c) => name.includes(c));
  if (bad.length) throw new Error(`ARTIFACT_NAME: '${name}' contains ${bad.map((c) => JSON.stringify(c)).join(" ")}`);
  if (name === "." || name === "..") throw new Error(`ARTIFACT_NAME: '${name}'`);
}

function encodeRfc3986(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

export const encodeKey = (key) => key.split("/").map(encodeRfc3986).join("/");

export function signature(signingKey, key, exp) {
  return crypto.createHmac("sha256", signingKey).update(`${key}\n${exp}`).digest("base64url");
}

export function signedUrl(base, signingKey, key, exp) {
  return `${base}/s/${encodeKey(key)}?exp=${exp}&sig=${signature(signingKey, key, exp)}`;
}

export const accessUrl = (base, key) => `${base}/${encodeKey(key)}`;

export const baselineKey = (repository, name) => `r30/${repository}/baseline/${name}/summary.json`;

const escapeData = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const warn = (m) => console.log(`::warning::${escapeData(m)}`);
const html = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function humanSize(n) {
  const units = ["B", "KB", "MB", "GB"];
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u++;
  }
  return `${u ? n.toFixed(1) : n} ${units[u]}`;
}

const sha256hex = (data) => crypto.createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();
const amzDate = (date) => date.toISOString().replace(/[:-]|\.\d{3}/g, "");

export function sigv4(o) {
  const amzDate_ = amzDate(o.date);
  const day = amzDate_.slice(0, 8);
  const headers = { ...o.headers, host: o.host };
  const names = Object.keys(headers)
    .map((h) => h.toLowerCase())
    .sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const canonicalHeaders = names.map((h) => `${h}:${lower[h].trim().replace(/\s+/g, " ")}\n`).join("");
  const signedHeaders = names.join(";");
  const canonical = [o.method, o.path, "", canonicalHeaders, signedHeaders, o.payloadHash].join("\n");
  const scope = `${day}/${o.region}/${o.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate_, scope, sha256hex(canonical)].join("\n");
  let k = hmac(`AWS4${o.secretAccessKey}`, day);
  for (const part of [o.region, o.service, "aws4_request"]) k = hmac(k, part);
  const sig = crypto.createHmac("sha256", k).update(toSign).digest("hex");
  return `AWS4-HMAC-SHA256 Credential=${o.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
}

export class R2Client {
  constructor({ endpoint, bucket, accessKeyId, secretAccessKey, timeoutMs = 30_000 }) {
    this.url = new URL(endpoint);
    Object.assign(this, { bucket, accessKeyId, secretAccessKey, timeoutMs });
  }

  request(method, key, { headers = {}, body, timeoutMs } = {}) {
    const p = `${this.url.pathname.replace(/\/$/, "")}/${this.bucket}/${encodeKey(key)}`;
    const date = new Date();
    const signed = { ...headers, "x-amz-content-sha256": "UNSIGNED-PAYLOAD", "x-amz-date": amzDate(date) };
    const authorization = sigv4({
      method,
      host: this.url.host,
      path: p,
      headers: signed,
      payloadHash: "UNSIGNED-PAYLOAD",
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
      region: "auto",
      service: "s3",
      date,
    });
    const size = body === undefined ? 0 : Buffer.isBuffer(body) ? body.length : body.size;
    const lib = this.url.protocol === "http:" ? http : https;
    return new Promise((resolve, reject) => {
      const req = lib.request(
        {
          method,
          host: this.url.hostname,
          port: this.url.port || undefined,
          path: p,
          headers: { ...signed, authorization, "content-length": size },
          timeout: timeoutMs ?? this.timeoutMs,
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
          res.on("error", reject);
        },
      );
      req.on("timeout", () => req.destroy(new Error(`timed out after ${(timeoutMs ?? this.timeoutMs) / 1000}s`)));
      req.on("error", reject);
      if (body === undefined) req.end();
      else if (Buffer.isBuffer(body)) req.end(body);
      else fs.createReadStream(body.file).on("error", (e) => req.destroy(e)).pipe(req);
    });
  }

  async putFile(key, file, size, type) {
    const r = await this.request("PUT", key, {
      headers: { "content-type": type },
      body: { file, size },
      timeoutMs: this.timeoutMs + Math.ceil(size / (64 << 20)) * 60_000,
    });
    if (r.status !== 200) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  }

  async putBuffer(key, buf, type) {
    const r = await this.request("PUT", key, { headers: { "content-type": type }, body: buf });
    if (r.status !== 200) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  }

  async getBuffer(key) {
    const r = await this.request("GET", key);
    if (r.status === 404) return null;
    if (r.status !== 200) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return r.body;
  }
}

const retryable = (e) => e.status === undefined || e.status === 408 || e.status === 429 || e.status >= 500;

export function collectFiles(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const root = path.resolve(targetPath);
  const st = fs.statSync(root);
  if (st.isFile()) return [{ abs: root, rel: path.basename(root), size: st.size }];
  if (!st.isDirectory()) return [];
  const out = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.startsWith(".")) continue;
      const abs = path.join(dir, name);
      const s = fs.statSync(abs);
      if (s.isDirectory()) walk(abs);
      else if (s.isFile()) out.push({ abs, rel: path.relative(root, abs).split(path.sep).join("/"), size: s.size });
    }
  };
  walk(root);
  return out;
}

async function pool(items, n, fn) {
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const j = i++;
      await fn(items[j], j);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

export async function upload(env = process.env) {
  const name = (env.ARTIFACT_NAME || "").trim();
  checkName(name);
  const target = (env.ARTIFACT_PATH || "").trim();
  if (!target) throw new Error("ARTIFACT_PATH: empty");
  const accessKeyId = (env.ARTIFACTS_R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.ARTIFACTS_R2_SECRET_ACCESS_KEY || "").trim();
  const signingKey = (env.ARTIFACTS_SIGNING_KEY || "").trim();
  if (!accessKeyId || !secretAccessKey) {
    warn(`r2-upload: no R2 credentials: '${name}' not uploaded`);
    return { uploaded: false, count: 0 };
  }
  const files = collectFiles(target);
  if (!files.length) {
    console.log(`r2-upload: no files found under ${target}: '${name}' not uploaded`);
    return { uploaded: false, count: 0 };
  }
  const repository = (env.GITHUB_REPOSITORY || "").trim();
  const runId = (env.GITHUB_RUN_ID || "").trim();
  const attempt = (env.GITHUB_RUN_ATTEMPT || "1").trim();
  if (!repository || !runId) throw new Error("GITHUB_REPOSITORY and GITHUB_RUN_ID must be set");
  const endpoint = (env.ARTIFACTS_ENDPOINT || "").trim();
  const bucket = (env.ARTIFACTS_BUCKET || "angle-ci-artifacts").trim();
  let base = (env.ARTIFACTS_BASE_URL || "https://artifacts.anglehq.net").trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  if (!endpoint) throw new Error("ARTIFACTS_ENDPOINT: empty");

  const r2 = new R2Client({ endpoint, bucket, accessKeyId, secretAccessKey });
  const prefix = `r7/${repository}/${runId}/${attempt}/${name}`;
  const now = Math.floor(Date.now() / 1000);
  const exp = now + RETENTION_DAYS * 86400;
  const expires = new Date(exp * 1000).toISOString();
  const items = files.map((f) => ({ ...f, key: `${prefix}/${f.rel}`, type: contentType(f.rel) }));
  const total = items.reduce((n, f) => n + f.size, 0);

  let failedInARow = 0;
  let gaveUp = false;
  const failed = [];
  await pool(items, PARALLEL, async (f) => {
    if (gaveUp) {
      failed.push({ f, error: "skipped" });
      return;
    }
    let error;
    for (let a = 1; a <= ATTEMPTS && !gaveUp; a++) {
      try {
        await r2.putFile(f.key, f.abs, f.size, f.type);
        failedInARow = 0;
        return;
      } catch (e) {
        error = e.message;
        if (!retryable(e)) break;
        if (a < ATTEMPTS) await new Promise((ok) => setTimeout(ok, 1000 * a));
      }
    }
    failed.push({ f, error });
    if (++failedInARow >= GIVE_UP_AFTER && !gaveUp) {
      gaveUp = true;
      warn(`r2-upload: ${GIVE_UP_AFTER} files in a row failed (last: ${error}): skipping the rest`);
    }
  });

  const stored = items.filter((f) => !failed.some((x) => x.f === f));
  if (!stored.length) {
    warn(`r2-upload: '${name}' not uploaded: R2 refused or did not answer (${failed[0]?.error || "unknown"})`);
    return { uploaded: false, count: 0 };
  }
  if (failed.length) {
    warn(`r2-upload: ${failed.length} of ${items.length} files of '${name}' not uploaded`);
  }

  // On default-branch pushes, also save summary.json as the R2 baseline for future PR deltas.
  const defaultBranch = (env.DEFAULT_BRANCH || "").trim();
  const summaryItem = stored.find((f) => f.rel === "summary.json");
  if (defaultBranch && env.GITHUB_REF === `refs/heads/${defaultBranch}` && summaryItem) {
    try {
      await r2.putFile(baselineKey(repository, name), summaryItem.abs, summaryItem.size, "application/json");
    } catch (e) {
      warn(`r2-upload: baseline summary.json not updated (${e.message})`);
    }
  }

  const pageKey = `${prefix}.html`;
  const link = (f) =>
    signingKey
      ? signedUrl(base, signingKey, f.key, exp)
      : `${encodeURIComponent(name)}/${f.rel.split("/").map(encodeURIComponent).join("/")}`;
  const images = stored.filter((f) => isImage(f.rel));
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${html(name)} · ${html(repository)} run ${html(runId)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;margin:2rem;max-width:80rem}td{padding:0 1rem 0 0}img{max-width:24rem;max-height:24rem;border:1px solid #ccc}</style></head>
<body><h1>${html(name)}</h1>
<p>${html(repository)}, run ${html(runId)} attempt ${html(attempt)}: ${stored.length} files, ${humanSize(total)}. Deleted ${html(expires.slice(0, 10))}.</p>
${images.map((f) => `<figure><a href="${html(link(f))}"><img src="${html(link(f))}" alt="${html(f.rel)}" loading="lazy"></a><figcaption>${html(f.rel)}</figcaption></figure>`).join("\n")}
<table>${stored.map((f) => `<tr><td><a href="${html(link(f))}">${html(f.rel)}</a></td><td>${humanSize(f.size)}</td></tr>`).join("\n")}</table>
</body></html>
`;
  let pageOk = true;
  try {
    await r2.putBuffer(pageKey, Buffer.from(page), "text/html; charset=utf-8");
  } catch (e) {
    pageOk = false;
    warn(`r2-upload: index page for '${name}' not uploaded (${e.message})`);
  }

  const pageUrl = pageOk ? accessUrl(base, pageKey) : accessUrl(base, stored[0].key);
  if (env.GITHUB_STEP_SUMMARY) {
    const lines = stored
      .slice(0, SUMMARY_FILES)
      .map((f) => `- [${f.rel.replace(/[[\]]/g, "")}](${accessUrl(base, f.key)}) ${humanSize(f.size)}`)
      .join("\n");
    const more = stored.length > SUMMARY_FILES ? `\n- … ${stored.length - SUMMARY_FILES} more on [the page](${pageUrl})` : "";
    fs.appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      `### Artifact \`${name}\`\n\n[${stored.length} files, ${humanSize(total)}](${pageUrl}) in R2, kept until ${expires.slice(0, 10)} (Angle SSO login)${failed.length ? `; ${failed.length} not uploaded` : ""}.\n\n<details><summary>Files</summary>\n\n${lines}${more}\n\n</details>\n\n`,
    );
  }
  console.log(`r2-upload: ${stored.length} files stored: ${pageUrl}`);
  return { uploaded: failed.length === 0, count: stored.length, pageUrl };
}

export async function baselineGet(outFile, env = process.env) {
  if (!outFile) throw new Error("baseline-get requires <out-file>");
  const name = (env.ARTIFACT_NAME || "").trim();
  checkName(name);
  const accessKeyId = (env.ARTIFACTS_R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.ARTIFACTS_R2_SECRET_ACCESS_KEY || "").trim();
  const repository = (env.GITHUB_REPOSITORY || "").trim();
  const endpoint = (env.ARTIFACTS_ENDPOINT || "").trim();
  const bucket = (env.ARTIFACTS_BUCKET || "angle-ci-artifacts").trim();
  if (!accessKeyId || !secretAccessKey || !repository || !endpoint) return false;
  const r2 = new R2Client({ endpoint, bucket, accessKeyId, secretAccessKey });
  try {
    const body = await r2.getBuffer(baselineKey(repository, name));
    if (!body || !body.length) return false;
    JSON.parse(body.toString("utf8"));
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(outFile, body);
    console.log(`r2-upload: loaded baseline summary from R2 (${baselineKey(repository, name)})`);
    return true;
  } catch (e) {
    warn(`r2-upload: could not fetch R2 baseline (${e.message})`);
    return false;
  }
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const [cmd, arg, ...rest] = argv;
  if (cmd === "upload" && arg === undefined) return upload(env);
  if (cmd === "baseline-get" && arg && rest.length === 0) return baselineGet(arg, env);
  throw new Error(`unknown command or arguments: ${JSON.stringify(argv)} (expected 'upload' or 'baseline-get <out-file>')`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`::error::r2-upload: ${err.message}`);
    process.exitCode = 1;
  });
}
