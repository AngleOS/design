---
name: review_fail_fast_unknown_inputs
description: "When parsing CLI/API options, asset slots, or checker inputs: fail fast on unknown or unparseable values instead of silently falling back."
verified: 2026-12-20
source: "AngleOS/design#351 (#28, #85, #121, #296, #324); AngleOS/projects#1481"
---

Validate explicit CLI flags, API option enums, requested brand/print asset slots, and checker inputs so unknown or unparseable values fail loudly (throw, exit non-zero, or emit a violation/warning) instead of silently falling back to a default or skipping the check.

- Default to a fallback (such as `"horizontal"`) only when the option is omitted (`undefined`/empty); when an explicit unsupported value is passed (`--lockup typo`, `--disable unknown-rule`), reject it and list valid options.
- In brand/print asset lookup helpers, never silently substitute a different colourway or lockup (such as light-ground `horizontal` when `"dark"` or `"icon"` was requested).
- In static checkers and linters, treat unparseable tokens or changed upstream message formats as reported failures or warnings rather than `continue` / `0` silent passes.

## Why

Silent fallbacks hide typos, produce wrong brand artwork or print specs with exit code 0, and turn broken themes or upstream tool format changes into false green CI runs.

## Check before pushing

1. Review every `??`, `||`, `continue`, and `if (!parsed)` branch in CLI parsers, lookup helpers, and checkers to verify that an explicitly invalid or unparseable input produces an error/warning rather than a silent fallback.
2. Add a negative unit test passing an invalid option, unsupported lockup/colourway, or unparseable input and asserting the expected error or violation.

Prevention: https://github.com/AngleOS/projects/issues/1481

## Evidence

- 2026-12-18 https://github.com/AngleOS/design/pull/387#pullrequestreview-6419646036 — `@angleos/seo` head rendered an alternate with no `href` and `og:image` sizes with no `url` instead of rejecting them
- 2026-12-15 https://github.com/AngleOS/design/pull/382#pullrequestreview-6343058002 — `oci-bundle.py` archived the whole workspace on an empty or `.` path and accepted malformed registry URLs
- 2026-12-14 https://github.com/AngleOS/design/pull/365#pullrequestreview-6329117314 — `check-design-md.mjs` `--base` with no value silently fell back to the default base
- 2026-12-13 https://github.com/AngleOS/design/pull/324#pullrequestreview-6318198662 — `renderTeePrint` silently fell back to `"horizontal"` on an explicit unsupported `--lockup`
- 2026-12-12 https://github.com/AngleOS/design/pull/296#pullrequestreview-6315452274 — `logoSvg` silently fell through to light `horizontal` when `colourway: "dark"` or `lockup: "icon"` had no matching slot
- 2026-12-10 https://github.com/AngleOS/design/pull/121#pullrequestreview-6274126245 — unparseable React Doctor message format silently dropped every family (`nodes = 0`) with no warning
- 2026-12-09 https://github.com/AngleOS/design/pull/85#pullrequestreview-6254433425 — `--disable` silently ignored unknown rule IDs instead of exiting 2 like `--fail-on`
- 2026-12-07 https://github.com/AngleOS/design/pull/28#pullrequestreview-6227326545 — `checkThemeContrast` silently skipped unparseable CSS colours, turning broken themes green
