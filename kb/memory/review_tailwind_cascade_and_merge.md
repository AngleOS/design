---
name: review_tailwind_cascade_and_merge
description: "When writing Tailwind recipes or CSS vars in packages/ui: keep defaults at utility specificity without twMerge collisions and verify computed styles in Chromium."
verified: 2026-12-20
source: "AngleOS/design#351 (#271, #291, #315, #348); packages/ui/styles.css; AngleOS/projects#2092"
---

Keep overrideable component defaults at single-class utility specificity with no `tailwind-merge` conflicts, put `:hover` outside arbitrary variants, use internal `--_*` fallback custom properties when callers set public variables on an ancestor, and assert computed styles in Chromium rather than class strings in jsdom.

- Do not put overrideable defaults in descendant selectors (`[&_tr]:border-b`), higher-specificity arbitrary selectors (`[button,a]:duration-150`), or `@layer components` when callers override them with utility classes (`@layer utilities` always beats `@layer components`, and `(0,1,1)` beats `(0,1,0)`).
- Do not mix modifier-prefixed default sizing (`data-horizontal:w-full`) with unprefixed caller overrides (`w-24`): `twMerge` keeps both and emitted order can make the default win. Branch on the prop with unprefixed utilities so `cn()` merges overrides cleanly.
- Do not name custom `background-image` utilities `bg-*` (`bg-grid`, `bg-hatch`): default `twMerge` treats unknown `bg-*` classes as `bg-color` and strips `bg-background` or `bg-muted`. Use a non-`bg-` prefix such as `pattern-*`.
- Do not embed raw `:hover` inside an arbitrary variant (`[&>...:hover]:...`): Tailwind v4 emits it verbatim without `@media (hover: hover)`, causing sticky hover states on touch devices. Write `[&>...]:hover:...` instead.
- Do not declare an overridable public custom property (`--scroller-surface`) directly on the element when callers set it on an ancestor: direct declarations always beat inherited values. Set an internal `--_*` default and read `var(--public, var(--_internal))`.

## Why

Jsdom tests that check `className` pass even when compiled CSS specificity, `@layer` order, `twMerge` stripping, or direct custom-property declarations silently defeat caller overrides, background grounds, or hover gating in a real browser.

## Check before pushing

1. Inspect any new `@utility`, `@layer components`, descendant selector (`[&_...]:`), or custom property in `packages/ui/styles.css` and component recipes for specificity, `@layer`, and `twMerge` conflicts against caller `className` overrides.
2. In Storybook `play` tests (headless Chromium), assert real `getComputedStyle(...)` or `getBoundingClientRect()` values for overridden states and backgrounds, not only `className` strings in jsdom.

Prevention: https://github.com/AngleOS/projects/issues/2092

## Evidence

- 2026-12-14 https://github.com/AngleOS/design/pull/348#pullrequestreview-6323587034 — `[&_tr]:border-b` on `<thead>` `(0,1,1)` overrode caller `rowClassName` `(0,1,0)` border utilities
- 2026-12-13 https://github.com/AngleOS/design/pull/315#pullrequestreview-6317058661 — `bg-grid`/`bg-hatch` stripped `bg-background`/`bg-muted` in `twMerge`, `data-horizontal:w-full` beat caller `w-24`, and `@layer components` lost to `@layer utilities`
- 2026-12-12 https://github.com/AngleOS/design/pull/291#pullrequestreview-6315137157 — raw `:hover` inside arbitrary variant bypassed `@media (hover: hover)` and `[button,a]:duration-150` `(0,1,1)` beat `pointer-coarse:duration-(--duration-fast)` `(0,1,0)`
- 2026-12-12 https://github.com/AngleOS/design/pull/271#pullrequestreview-6312322792 — declaring `--scroller-surface` directly on `message-scroller` overrode inherited ancestor custom properties
