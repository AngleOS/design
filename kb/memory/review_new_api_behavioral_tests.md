---
name: review_new_api_behavioral_tests
description: "When adding a public export, prop, or option: add a behavioral test that fails if reverted, plus types.typecheck.tsx for @angleos/ui."
verified: 2026-12-20
source: "AngleOS/design#351 (#28, #35, #63, #235, #329); packages/ui/tests/types.typecheck.tsx; AngleOS/projects#1483"
---

Ship every new public export, component prop, and function option with a behavioral test that fails if the feature is reverted or replaced by a no-op — and for every new `@angleos/ui` component or consumer-facing prop (especially `linkComponent` or marketing blocks), add a usage line to `packages/ui/tests/types.typecheck.tsx`.

## Why

Pure-helper tests or story render checks that never exercise the new prop, lazy branch, or DOM lifecycle leave the real entry point untested, allowing XML-escaping bugs, broken `Suspense` fallbacks, or type regressions (`NextLikeLink` assignability) to ship undetected.

## Check before pushing

1. List every new export, prop, and option in `git diff origin/master...HEAD` and confirm each has a test that executes that code path and fails if the implementation is removed.
2. For `@angleos/ui`, confirm new components and consumer-facing props appear in `packages/ui/tests/types.typecheck.tsx` and run `npm run typecheck -w @angleos/ui`.

Prevention: https://github.com/AngleOS/projects/issues/1483

## Evidence

- 2026-12-19 https://github.com/AngleOS/design/pull/392#pullrequestreview-6422422629 — `r2-upload` test grepped `lighthouse.yml` for its own strings instead of exercising the upload
- 2026-12-15 https://github.com/AngleOS/design/pull/382#pullrequestreview-6343058002 — new `oci-bundle.py` CLI shipped with no negative push tests and no `pull` tests
- 2026-12-13 https://github.com/AngleOS/design/pull/329#pullrequestreview-6318365085 — lazy `PlusDropdown` (`tools`) path in `AIComposer` shipped with no unit test
- 2026-12-11 https://github.com/AngleOS/design/pull/235#pullrequestreview-6292538310 — new `label` option on `card()` shipped with no test for XML escaping or alignment
- 2026-12-08 https://github.com/AngleOS/design/pull/63#pullrequestreview-6251003463 — new `FactList` block omitted from `packages/ui/tests/types.typecheck.tsx`
- 2026-12-08 https://github.com/AngleOS/design/pull/35#pullrequestreview-6232698559 — new `linkComponent` prop on `Item` had no unit, story, or `types.typecheck.tsx` coverage
- 2026-12-07 https://github.com/AngleOS/design/pull/28#pullrequestreview-6227326545 — newly exported `<VisibleViewport />` shipped with no behavioral DOM/lifecycle tests
