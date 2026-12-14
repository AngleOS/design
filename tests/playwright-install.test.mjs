// Tests for .github/scripts/playwright-install.sh and workflow Playwright-install hygiene (design#370).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { workflowFiles } from "../scripts/lint-workflows.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, ".github/scripts/playwright-install.sh");

function withFixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), "playwright-install-"));
  try {
    const binDir = join(dir, "bin");
    mkdirSync(binDir, { recursive: true });
    const logFile = join(dir, "npx.log");
    const githubEnv = join(dir, "github_env");
    const osRelease = join(dir, "os-release");
    writeFileSync(osRelease, 'NAME="Ubuntu"\nID=ubuntu\nVERSION_ID="26.04"\n');

    const fakeNpx = join(binDir, "npx");
    writeFileSync(
      fakeNpx,
      `#!/usr/bin/env bash
set -euo pipefail
printf 'ARGS=%s\\n' "$*" >> "$FAKE_NPX_LOG"
printf 'PLAYWRIGHT_BROWSERS_PATH=%s\\n' "\${PLAYWRIGHT_BROWSERS_PATH-unset}" >> "$FAKE_NPX_LOG"
printf 'PLAYWRIGHT_SKIP_BROWSER_GC=%s\\n' "\${PLAYWRIGHT_SKIP_BROWSER_GC-unset}" >> "$FAKE_NPX_LOG"
exit "\${FAKE_NPX_EXIT:-0}"
`,
    );
    chmodSync(fakeNpx, 0o755);

    const run = (args, overrides = {}) => {
      const env = {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH ?? ""}`,
        FAKE_NPX_LOG: logFile,
        CI_PLAYWRIGHT_OS_RELEASE: osRelease,
      };
      // Strip ambient CI runner vars so tests stay isolated from host/runner env.
      for (const name of [
        "PLAYWRIGHT_BROWSERS_PATH",
        "PLAYWRIGHT_SKIP_BROWSER_GC",
        "GITHUB_ENV",
        "GITHUB_REPOSITORY",
        "CI_PLAYWRIGHT_REPO",
      ]) {
        delete env[name];
      }
      for (const [k, v] of Object.entries(overrides)) {
        if (v === undefined) delete env[k];
        else env[k] = v;
      }
      try {
        const stdout = execFileSync(script, args, {
          cwd: dir,
          env,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
        return { code: 0, stdout, stderr: "" };
      } catch (err) {
        return { code: err.status ?? 1, stdout: err.stdout ?? "", stderr: err.stderr ?? "" };
      }
    };

    return fn({ dir, logFile, githubEnv, osRelease, run });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("scopes shared PLAYWRIGHT_BROWSERS_PATH per repo and distro, exports GITHUB_ENV, and skips GC", () => {
  withFixture(({ logFile, githubEnv, run }) => {
    const res = run(["--only-shell", "chromium"], {
      PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright/",
      GITHUB_ENV: githubEnv,
      GITHUB_REPOSITORY: "AngleOS/design",
    });
    assert.equal(res.code, 0, res.stderr);
    assert.equal(
      readFileSync(githubEnv, "utf8"),
      "PLAYWRIGHT_BROWSERS_PATH=/cache/ms-playwright/design/ubuntu26.04\n",
    );
    assert.equal(
      readFileSync(logFile, "utf8"),
      [
        "ARGS=playwright install --only-shell chromium",
        "PLAYWRIGHT_BROWSERS_PATH=/cache/ms-playwright/design/ubuntu26.04",
        "PLAYWRIGHT_SKIP_BROWSER_GC=1",
        "",
      ].join("\n"),
    );
  });
});

test("repeated calls with an already-scoped path (with or without trailing slashes) do not double-nest", () => {
  withFixture(({ logFile, githubEnv, run }) => {
    for (const existing of [
      "/cache/ms-playwright/design/ubuntu26.04",
      "/cache/ms-playwright/design/ubuntu26.04/",
      "/cache/ms-playwright/design/ubuntu26.04///",
    ]) {
      rmSync(logFile, { force: true });
      const res = run(["chromium"], {
        PLAYWRIGHT_BROWSERS_PATH: existing,
        GITHUB_ENV: githubEnv,
      });
      assert.equal(res.code, 0, res.stderr);
      assert.match(readFileSync(logFile, "utf8"), /^PLAYWRIGHT_BROWSERS_PATH=\/cache\/ms-playwright\/design\/ubuntu26\.04$/m);
    }
  });
});

test("supports caller repo scoping from GITHUB_REPOSITORY or CI_PLAYWRIGHT_REPO and --yes for npx", () => {
  withFixture(({ logFile, githubEnv, run }) => {
    const res = run(["--yes", "chromium"], {
      PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright",
      GITHUB_ENV: githubEnv,
      GITHUB_REPOSITORY: "AngleOS/website",
    });
    assert.equal(res.code, 0, res.stderr);
    assert.equal(
      readFileSync(logFile, "utf8"),
      [
        "ARGS=--yes playwright install chromium",
        "PLAYWRIGHT_BROWSERS_PATH=/cache/ms-playwright/website/ubuntu26.04",
        "PLAYWRIGHT_SKIP_BROWSER_GC=1",
        "",
      ].join("\n"),
    );

    rmSync(logFile, { force: true });
    const override = run(["--print-path"], {
      PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright",
      GITHUB_REPOSITORY: "AngleOS/website",
      CI_PLAYWRIGHT_REPO: "custom-repo",
      GITHUB_ENV: githubEnv,
    });
    assert.equal(override.code, 0, override.stderr);
    assert.equal(override.stdout, "/cache/ms-playwright/custom-repo/ubuntu26.04\n");
    assert.equal(existsSync(logFile), false, "--print-path must not invoke npx");
  });
});

test("leaves default browser path alone when PLAYWRIGHT_BROWSERS_PATH is unset or 0 while still skipping GC", () => {
  withFixture(({ logFile, githubEnv, run }) => {
    for (const overrides of [{}, { PLAYWRIGHT_BROWSERS_PATH: "0" }]) {
      rmSync(logFile, { force: true });
      const printed = run(["--print-path"], { GITHUB_ENV: githubEnv, ...overrides });
      assert.equal(printed.code, 0, printed.stderr);
      assert.equal(printed.stdout, "");

      const res = run(["chromium"], { GITHUB_ENV: githubEnv, ...overrides });
      assert.equal(res.code, 0, res.stderr);
      const expected = overrides.PLAYWRIGHT_BROWSERS_PATH ?? "unset";
      const log = readFileSync(logFile, "utf8");
      assert.match(log, new RegExp(`^PLAYWRIGHT_BROWSERS_PATH=${expected}$`, "m"));
      assert.match(log, /^PLAYWRIGHT_SKIP_BROWSER_GC=1$/m);
    }
    assert.equal(existsSync(githubEnv), false);
  });
});

test("keeps PLAYWRIGHT_BROWSERS_PATH when os-release is unreadable and propagates npx exit codes", () => {
  withFixture(({ dir, logFile, run }) => {
    const res = run(["chromium"], {
      PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright/",
      CI_PLAYWRIGHT_OS_RELEASE: join(dir, "missing-os-release"),
    });
    assert.equal(res.code, 0, res.stderr);
    const log = readFileSync(logFile, "utf8");
    assert.match(log, /^PLAYWRIGHT_BROWSERS_PATH=\/cache\/ms-playwright$/m);
    assert.match(log, /^PLAYWRIGHT_SKIP_BROWSER_GC=1$/m);

    const fail = run(["chromium"], { FAKE_NPX_EXIT: "42" });
    assert.equal(fail.code, 42);
  });
});

test("fails fast on missing arguments, extra args with --print-path, and invalid repo slugs", () => {
  withFixture(({ run }) => {
    for (const args of [[], ["--yes"]]) {
      const res = run(args);
      assert.equal(res.code, 2);
      assert.match(res.stderr, /usage:/);
    }
    for (const args of [["--print-path", "chromium"], ["--print-path", "--yes"]]) {
      const res = run(args);
      assert.equal(res.code, 2);
      assert.match(res.stderr, /--print-path takes no other arguments/);
    }
    for (const bad of ["../escape", "a/b", "..", ".", "bad slug"]) {
      const res = run(["--print-path"], { CI_PLAYWRIGHT_REPO: bad, PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright" });
      assert.equal(res.code, 2, `expected exit 2 for CI_PLAYWRIGHT_REPO=${bad}`);
      assert.match(res.stderr, /invalid repo slug/);
    }
    const badGh = run(["--print-path"], { GITHUB_REPOSITORY: "AngleOS/", PLAYWRIGHT_BROWSERS_PATH: "/cache/ms-playwright" });
    assert.equal(badGh.code, 2);
    assert.match(badGh.stderr, /invalid repo slug/);
  });
});

test("no workflow invokes `playwright install` directly instead of .github/scripts/playwright-install.sh", () => {
  const direct = [];
  for (const file of workflowFiles(repoRoot)) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (/\bplaywright\s+install\b/.test(line) && !line.trimStart().startsWith("#")) {
        direct.push(`${file}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(direct, [], `use .github/scripts/playwright-install.sh instead: ${direct.join("\n")}`);
});
