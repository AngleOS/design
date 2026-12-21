---
name: review_stale_docs_and_comments
description: "After changing a rule, behaviour, or path: grep sibling READMEs, workflow comments, JSDoc, and kb notes for stale terms or counts."
verified: 2026-12-20
source: "AngleOS/design#351 (#59, #82, #163, #176, #178, #202, #236, #268, #295); AngleOS/projects#1480; AngleOS/projects#2090"
---

Whenever you change a rule, workflow, runner placement, API behaviour, threshold, or file location, grep the repo — including `packages/*/README.md`, `.github/workflows/*.yml`, JSDoc comments, `packages/brand/src/design.mjs`, and `kb/` — for the old term, value, or file path and update or delete every contradictory statement before pushing.

## Why

Published package READMEs, generated `DESIGN.md`, workflow header comments, and `kb/` notes are read directly by downstream apps and later agents. Leaving stale instructions, duplicate conflicting sections, or moved-file comments causes agents and consumers to follow broken workflows or wrong specs.

## Check before pushing

1. Run `rg` across `README.md`, `packages/*/README.md`, `.github/workflows/`, `kb/`, and the touched source files for the old behaviour, threshold, runner name, or removed section.
2. Read the rendered diff of every edited README and generated `DESIGN.md` end-to-end to catch duplicate sections or contradicting rules within the same file.

Prevention: https://github.com/AngleOS/projects/issues/2090 (earlier: https://github.com/AngleOS/projects/issues/1480)

## Evidence

- 2026-12-20 https://github.com/AngleOS/design/pull/404#pullrequestreview-6430056175 — root README and `lighthouse.yml` comment still said Lighthouse 13.8 after the bump to 13.9
- 2026-12-19 https://github.com/AngleOS/design/pull/399#pullrequestreview-6425742548 — `ci-changes.mjs` comment and trigger kept `lighthouse-storybook.yml` after the test reading it was deleted
- 2026-12-19 https://github.com/AngleOS/design/pull/393#pullrequestreview-6422612659 — `packages/email/README.md` still said the `email` job runs on every PR and master push
- 2026-12-19 https://github.com/AngleOS/design/pull/392#pullrequestreview-6422422629 — `lighthouse.yml` header still described GitHub-artifact baselines after moving them to R2
- 2026-12-18 https://github.com/AngleOS/design/pull/386#pullrequestreview-6419375679 — new comment told callers to read a runner-local `resolved-manifest-path` instead of the artifact
- 2026-12-12 https://github.com/AngleOS/design/pull/295#pullrequestreview-6315432297 — `PressKind` JSDoc still listed exempt `DocsCard` under `"row"`
- 2026-12-12 https://github.com/AngleOS/design/pull/268#pullrequestreview-6312136529 — comments and docs wrote `chore(master): release` instead of `chore: release master`
- 2026-12-11 https://github.com/AngleOS/design/pull/236#pullrequestreview-6292563131 — published `packages/brand/README.md` had two contradictory Client brands sections (Geist vs Nunito SemiBold)
- 2026-12-11 https://github.com/AngleOS/design/pull/163#pullrequestreview-6290670198 — React Compiler README kept stale skip count (6 vs 9) and pre-merge bundle sizes
- 2026-12-10 https://github.com/AngleOS/design/pull/202#pullrequestreview-6288583231 — `ci.yml` comment above `verdaccio` still said ca-server right above lines moving it to MacBook
- 2026-12-10 https://github.com/AngleOS/design/pull/178#pullrequestreview-6285069004 — `page.css` comment still pointed to "reduced-motion clamp below" after moving it to `styles.css`
- 2026-12-10 https://github.com/AngleOS/design/pull/176#pullrequestreview-6285365146 — package READMEs still told agents to bump `version` in `package.json` after switching to `.changes/`
- 2026-12-09 https://github.com/AngleOS/design/pull/82#pullrequestreview-6253817382 — new Michroma `text-5xl` rule contradicted `DESIGN.md` prompt guide (`text-4xl`) and `<Hero>` (`text-2xl sm:text-4xl`)
- 2026-12-08 https://github.com/AngleOS/design/pull/59#pullrequestreview-6249964025 — `kb/Email signature.md` still stated `#07120F` for the name after removing colour from name
