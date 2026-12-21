---
name: review_release_please_semver_titles
description: "When titling a PR or changing shipped files/defaults under release-please: match commit type and ! marker to real shipped impact and note migrations."
verified: 2026-12-20
source: "AngleOS/design#351 (#90, #118, #248, #268, #302); kb/decisions/D-20261212-release-please.md; AngleOS/projects#1484"
---

Choose the PR title's Conventional Commit type (`feat`, `fix`, `chore`, `ci`) and breaking marker (`!`) strictly from what changes for published package consumers under `release-please`, and document any behavioural or type change in the README and PR description:

- Never remove a previously shipped file from `files`, remove/rename an export, or narrow a public TypeScript type (`ref` handle) without `!` in the PR title (or keep backwards compatibility).
- Never use `feat(...):` or `fix(...):` on a tooling/CI/release PR that happens to touch files inside `packages/*` (`package.json`, `README.md`): `release-please` will open spurious minor/patch release PRs for those packages. Use `chore(...):` or `ci(...):` instead.
- When changing a component's default runtime behaviour (such as `IconAction`'s default `type`, `CopyButton`'s error toast, or `FeatureGrid`'s `ordered` numbering), document the change and consumer migration path in the README and PR body.

## Why

Under `release-please` (`D-20261212-release-please`), PR titles directly become squash commits that drive version bumps and changelogs. A wrong type triggers spurious releases, an unmarked breaking change breaks downstream apps on a minor/patch upgrade, and undocumented default changes surprise consumers.

## Check before pushing

1. Inspect `git diff --name-only origin/master...HEAD` against each package's `files` and public exports: if nothing shipped changes, confirm the PR title uses `chore`/`ci`/`docs`/`test`, not `feat`/`fix`.
2. If any shipped file, export, type signature, or default behaviour is removed or changed, either preserve compatibility or use `!` in the PR title and add a consumer migration note.

Prevention: https://github.com/AngleOS/projects/issues/1484

## Evidence

- 2026-12-14 https://github.com/AngleOS/design/pull/374#pullrequestreview-6330380590 — `fix(ui):` on a PR changing only `vitest.config.ts` and tests would cut a spurious `@angleos/ui` patch release
- 2026-12-12 https://github.com/AngleOS/design/pull/302#pullrequestreview-6315604038 — excluded previously published `github-social-preview.png` from `files` without `!` breaking marker
- 2026-12-12 https://github.com/AngleOS/design/pull/268#pullrequestreview-6312136529 — used `feat(release):` on a tooling-only PR touching `packages/*`, triggering spurious minor releases on 3 packages
- 2026-12-11 https://github.com/AngleOS/design/pull/248#pullrequestreview-6294139272 — narrowed `AIComposer` `ref` type (`Ref<AIComposerHandle<P>>`) without flagging the type-level break
- 2026-12-09 https://github.com/AngleOS/design/pull/118#pullrequestreview-6257634034 — changed `IconAction` default `type` (no longer submits forms) without calling it out in README
- 2026-12-09 https://github.com/AngleOS/design/pull/90#pullrequestreview-6255498674 — dropped default error toast on `CopyButton` without noting the consumer behaviour change
