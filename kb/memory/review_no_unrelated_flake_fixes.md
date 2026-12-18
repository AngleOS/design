---
name: review_no_unrelated_flake_fixes
description: "When an unrelated test or story flakes in CI on a feature PR: rerun only the failed job or open a separate PR; don't edit it in the feature PR."
verified: 2026-12-14
source: "AngleOS/design#351 (#55, #87, #159)"
---

Keep `git diff --stat origin/master...HEAD` strictly within your issue's scope. When an unrelated test or Storybook story flakes in CI, rerun only the failed job (`gh run rerun <id> --failed` or `--job <id>`) or fix it in its own dedicated PR — never edit unrelated test files inside your feature PR.

## Why

Smuggling an unrelated flake fix into a feature PR buries unreviewed test changes, can pre-empt an open issue tracking the proper fix with a brittle timing workaround, and triggers scope blockers from reviewers.

## Check before pushing

1. Run `git diff --stat origin/master...HEAD` and verify every modified test or story file belongs to this issue.
2. If you touched an unrelated test file while diagnosing a CI flake, revert it (`git checkout origin/master -- <file>`) before pushing.

## Evidence

- 2026-12-10 https://github.com/AngleOS/design/pull/159#pullrequestreview-6283001425 — edited unrelated `ColorSchemeToggle` story play assertions inside the presets PR
- 2026-12-09 https://github.com/AngleOS/design/pull/87#pullrequestreview-6255602250 — edited unrelated `use-unsaved-changes.test.tsx` and `copy-button.test.tsx` flakes inside the `SiteHeader` PR
- 2026-12-08 https://github.com/AngleOS/design/pull/55#pullrequestreview-6239758349 — included an unrelated `BottomSheet` test flake fix in the `consumers.json` PR
