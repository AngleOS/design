---
name: playwright-shared-cache
description: "When installing or debugging Playwright browsers in CI: always use .github/scripts/playwright-install.sh so browsers stay isolated per repo/distro and skip Playwright GC."
type: feedback
source: "AngleOS/design#370, AngleOS/angle-ai#5981, AngleOS/angle-ai#6674"
verified: 2026-12-14
---

Self-hosted runners share `/cache/ms-playwright` across ephemeral containers, repos, and branches. Running `playwright install` directly against `/cache/ms-playwright/<distro>` causes two failures:

1. **Cross-distro collision** (`AngleOS/angle-ai#5981`): Playwright names browser directories by revision alone, so two Ubuntu releases collide if not partitioned by distro.
2. **Mid-run browser deletion** (`AngleOS/angle-ai#6674`, `AngleOS/design#370`): `playwright install` runs browser GC over `PLAYWRIGHT_BROWSERS_PATH` and deletes every revision its own package does not list. A concurrent job on the same host with another Playwright version deletes `chromium_headless_shell-*` out from under running `ui` tests (`Executable doesn't exist at /cache/ms-playwright/…`).

## Rule

- Install CI browsers only through `.github/scripts/playwright-install.sh` (enforced by `tests/playwright-install.test.mjs`).
- The helper scopes `PLAYWRIGHT_BROWSERS_PATH` to `<base>/<repo>/<ID><VERSION_ID>`, exports it via `GITHUB_ENV`, and runs `playwright install` with `PLAYWRIGHT_SKIP_BROWSER_GC=1`.
