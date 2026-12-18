---
name: review_story_variants_and_open_overlays
description: "When writing Storybook stories: cover requested variants/viewports and leave overlays open when play finishes so axe-core checks them."
verified: 2026-12-14
source: "AngleOS/design#351 (#33, #41, #90); packages/ui/.storybook/main.ts"
---

Give every UI component stories covering each variant and viewport requested by the issue (including phone/tablet/laptop layouts where responsive), and keep `play` functions that open overlay components (`Dialog`, `BottomSheet`, `ConfirmDialog`, `ResponsiveDialog`, `Tooltip`) and leave them open at the end of `play` so `addon-a11y` checks the open overlay rather than only its closed trigger button.

## Why

Removing a story's `play` function (or ending `play` with a click that dismisses a tooltip) leaves the overlay unmounted when axe-core runs, silently dropping all browser ARIA and contrast coverage for the overlay. Omitting requested viewport or variant stories leaves responsive/variant states visually and automatically unchecked.

## Check before pushing

1. Compare the component's variants and the issue's requested viewports against the exported stories in `*.stories.tsx`.
2. For every overlay component story, confirm either `open` is true by default or a `play` function opens the overlay and leaves it visible when `play` finishes.

## Evidence

- 2026-12-09 https://github.com/AngleOS/design/pull/90#pullrequestreview-6255076793 — omitted tablet and laptop viewport stories requested by the issue for `ThemeScope` and `Section`
- 2026-12-08 https://github.com/AngleOS/design/pull/41#pullrequestreview-6233839503 — deleting `play` functions left `BottomSheet`, `ConfirmDialog`, `ResponsiveDialog`, and `Tooltip` closed during axe-core runs
- 2026-12-07 https://github.com/AngleOS/design/pull/33#pullrequestreview-6228870781 — omitted `WithoutCloseButton` Dialog variant story and phone-viewport `ResponsiveDialog` story
