---
name: review_master_merge_semantics
description: "After merging origin/master: audit semantic interactions with newly landed commits rather than stopping at conflict markers."
verified: 2026-12-20
source: "AngleOS/design#351 (#148, #154, #155, #218, #324); AngleOS/projects#1482"
---

After merging `origin/master` into a branch, inspect what landed on `master` in the areas your PR touches and audit the merged result for semantic conflicts — not just git conflict markers:

- Check whether `master` changed a shared CSS transform, utility, or wrapper that your branch also sets (e.g. `translate-y-*` overriding a keyboard lift).
- Check whether `master` added a hook, helper, or runner job that your branch should adopt or coordinate with (e.g. `useKeyboardEngine`, `setPngDpi`, shared runner workspace cleanup).
- Check resolved text blocks (especially `design-md/index.ts`, READMEs, and workflows) for leftover lines from a replaced paragraph, and regenerate `packages/brand/dist/` whenever `design-md` or brand sources changed.

## Why

In a high-velocity repo, git's textual merge succeeds cleanly even when a newly landed `master` commit breaks your PR's assumptions, duplicates a helper, leaves half of a replaced sentence behind, or adds a new shared hook that your new component misses.

## Check before pushing

1. Run `git log --oneline <old-merge-base>..origin/master -- <touched dirs>` after merging `origin/master` and check each commit that touches sibling components, shared workflows, or docs.
2. Read the full `git diff origin/master...HEAD` (not only conflict hunks) and re-run the affected package tests and `npm run build -w @angleos/brand` if brand outputs are affected.

Prevention: https://github.com/AngleOS/projects/issues/1482

## Evidence

- 2026-12-19 https://github.com/AngleOS/design/pull/390#pullrequestreview-6420837968 — kept the branch's `package-lock.json` on merge and hand-patched it, reverting master's `packages/seo` release version
- 2026-12-13 https://github.com/AngleOS/design/pull/324#pullrequestreview-6318374613 — merging `#325` left `injectPngDpi` duplicating master's `setPngDpi`
- 2026-12-10 https://github.com/AngleOS/design/pull/218#pullrequestreview-6290475713 — master's `verdaccio` job on the same runner with `clean: true` silently wiped deploy's warm `node_modules` cache
- 2026-12-10 https://github.com/AngleOS/design/pull/155#pullrequestreview-6287775814 — keeping branch `translate-y-(--sheet-drag,0px)` after `#149` overrode master's `Sheet` keyboard lift
- 2026-12-10 https://github.com/AngleOS/design/pull/154#pullrequestreview-6286028201 — master merge left three lines of a replaced motion bullet hanging as a contradictory fragment in `dist/DESIGN.md`
- 2026-12-10 https://github.com/AngleOS/design/pull/148#pullrequestreview-6288234102 — after `#149` added `useKeyboardEngine` to inputs, `ComposerInput` remained the only text input not calling it
