# @angleos/lighthouse-config

Shared Lighthouse 13.9 budgets, insight thresholds, explicit agent-readiness assertions (`llms.txt`, ARD, WebMCP) and
CLI runner for Angle web surfaces.

## What it checks

Every run audits both **mobile** (simulated throttling, CPU slowdown calibrated to the machine's `benchmarkIndex`) and
**desktop** across all five Lighthouse categories: `performance`, `accessibility`, `best-practices`, `seo`, and
`agentic-browsing`.

### Category and Core Web Vitals budgets

| Check | Mobile | Desktop |
|---|---:|---:|
| Performance | >= 95 | 100 |
| Accessibility | 100 | 100 |
| Best practices | 100 | 100 |
| SEO | 100 | 100 |
| Agentic browsing | 100 | 100 |
| Largest Contentful Paint (LCP) | <= 2.0 s | <= 2.0 s |
| Cumulative Layout Shift (CLS) | <= 0.05 | <= 0.05 |
| Total Blocking Time (TBT) | <= 150 ms | <= 150 ms |

### Presets

- `site`: marketing sites and public landing pages (default).
- `docs`: documentation sites (same budgets and SEO checks as `site`).
- `app`: web apps and console shells; skips `is-crawlable` so deliberate `noindex` pages (such as `/sign-in`) still score 100 in SEO.

### Insights and unused JavaScript

Six audits run as warnings by default so every repo sees its gaps immediately, and can be tightened to `error` per repo
in a config file:

- `network-dependency-tree-insight` (`minScore: 1`)
- `render-blocking-insight` (`<= 150 ms`)
- `cache-insight` (`<= 50 KiB`)
- `image-delivery-insight` (`<= 50 KiB`)
- `legacy-javascript-insight` (`<= 16 KiB`)
- `unused-javascript` (`<= 100 KiB`)

### Explicit agent-readiness assertions

Lighthouse marks `llms-txt`, `ard-schema`, and `webmcp-form-coverage` as "Not applicable" when files or forms are
missing, which still produces an Agentic Browsing score of 100. `webmcp-form-coverage` also returns `score: 1` with an
informative table when forms lack annotations. This runner checks each requirement directly:

1. `GET /llms.txt` returns HTTP 200 with a non-HTML `Content-Type` and body, and Lighthouse's `llms-txt` audit applies and scores 1.
2. `GET /.well-known/ard.json` returns HTTP 200 with valid JSON, and Lighthouse's `ard-schema` audit applies and scores 1.
3. Chrome runs with `--enable-features=WebMCP`. On any page with a `<form>`, `webmcp-form-coverage` must apply and pass (every form annotated) or the page must register an imperative WebMCP tool, and `webmcp-schema-validity` must pass.

## Run locally

Install `@angleos/lighthouse-config` or run it from a checkout of `AngleOS/design` (Node 22, Chrome or Playwright
Chromium on the machine; set `CHROME_PATH` to pick a specific binary, or `PLAYWRIGHT_BROWSERS_PATH` to point at a
shared Playwright browser cache):

```sh
# Audit a built static site (Astro dist/, Next out/, Storybook storybook-static/)
npx angleos-lighthouse --serve-dir dist --urls "/" --preset site --blocking

# Audit a server started by a command, multiple routes from a JSON file
npx angleos-lighthouse \
  --serve-command "pnpm start" \
  --base-url http://127.0.0.1:3000 \
  --ready-url http://127.0.0.1:3000/sign-in \
  --urls lighthouse-urls.json \
  --preset app \
  --no-blocking

# Compare against a previous run's summary.json for delta columns
npx angleos-lighthouse --base-url https://anglehq.net --urls "/" --baseline prev/summary.json
```

Reports (`<slug>-mobile.html`, `<slug>-mobile.json`, `<slug>-desktop.html`, `<slug>-desktop.json`, `summary.json`,
`summary.md`) are written to `.lighthouse-gate/` by default (`--output-dir`).

### Tailnet-only staging hosts

Staging surfaces such as `https://angle-ai.dev.angle.internal`, `https://docs.angle-ai.dev.angle.internal`,
`https://site.angle-ai.dev.angle.internal`, and `https://design.angle.internal` are only reachable over Tailscale.

On a host connected to the tailnet with split DNS active (such as `ca-server` or a developer workstation on Tailscale),
run against the staging URL directly:

```sh
npx angleos-lighthouse \
  --base-url https://docs.angle-ai.dev.angle.internal \
  --urls "/" \
  --urls "/getting-started" \
  --preset docs \
  --no-blocking
```

When measuring from a machine without direct tailnet routing, open an SSH local forward to Traefik on `ca-server` and
point Chrome at the forwarded port with `--host-resolver-rules` (keeping the real SNI hostname and TLS certificate):

```sh
# Terminal 1: forward local 8443 to Traefik on ca-server
ssh -N -L 8443:127.0.0.1:443 ca-server

# Terminal 2: resolve *.angle.internal to 127.0.0.1 inside Chrome
npx angleos-lighthouse \
  --base-url https://angle-ai.dev.angle.internal:8443 \
  --urls "/sign-in" \
  --preset app \
  --extra-chrome-flags "--host-resolver-rules=MAP *.angle.internal 127.0.0.1" \
  --no-blocking
```

If a local test proxy uses a self-signed certificate not in the system trust store, add `--ignore-certificate-errors` to
`--extra-chrome-flags`. Absolute timings over an SSH tunnel include tunnel latency; use `--serve-dir` or
`--serve-command` on a local build for repeatable LCP/TBT measurements.

## Per-repo config overrides

Pass `--config lighthouse.config.json` (or `.mjs`) to tighten insight levels, ignore a known console error pattern, or
require specific WebMCP tools:

```json
{
  "ignoredConsolePatterns": ["ERR_NAME_NOT_RESOLVED"],
  "insights": {
    "render-blocking-insight": { "level": "error", "maxNumericValue": 150 },
    "cache-insight": { "level": "error", "maxNumericValue": 0 }
  },
  "agentReadiness": {
    "requiredTools": ["get_services", "get_contact"]
  }
}
```

## Reusable GitHub Actions workflow

Any AngleOS repository can call `.github/workflows/lighthouse.yml` in `AngleOS/design` (pinned to a 40-character commit
SHA). Filter PR runs to web paths with `paths:` and cancel superseded runs with `concurrency:` so CI runners stay free.

```yaml
name: lighthouse

on:
  pull_request:
    paths:
      - 'src/**'
      - 'public/**'
      - 'package.json'
      - 'package-lock.json'
  push:
    branches: [master]
    paths:
      - 'src/**'
      - 'public/**'
      - 'package.json'
      - 'package-lock.json'

concurrency:
  group: lighthouse-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name != 'push' }}

permissions:
  contents: read
  actions: read

jobs:
  lighthouse:
    uses: AngleOS/design/.github/workflows/lighthouse.yml@<40-hex-commit-sha> # master
    secrets: inherit
    with:
      build-command: npm run build
      serve-dir: dist
      urls: "/"
      preset: site
      blocking: false
      artifact-name: website-lighthouse
      runs-on: ${{ (github.event_name == 'push' || startsWith(github.head_ref, 'agentd/train/')) && '["self-hosted","ci-priority","Linux","X64"]' || '["self-hosted","ci","Linux","X64"]' }}
```

The workflow defaults to `["self-hosted","ci","Linux","X64"]` (5 GiB RAM cap, pre-baked `google-chrome-stable`, never
Mac, never GitHub-hosted), uploads HTML/JSON reports and `summary.json` for 7 days, and writes a Mobile / Desktop
summary table with deltas against the latest default-branch run to `$GITHUB_STEP_SUMMARY`. When the caller passes
`secrets: inherit` (providing `ARTIFACTS_R2_ACCESS_KEY_ID`, `ARTIFACTS_R2_SECRET_ACCESS_KEY`, and optional
`ARTIFACTS_SIGNING_KEY`), reports and the default-branch baseline go to R2 (`angle-ci-artifacts`, linked in the job
summary) instead of GitHub Actions' metered artifact storage; without those secrets (public repos and fork PRs), it
falls back to `actions/upload-artifact`.
