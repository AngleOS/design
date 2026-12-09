---
name: React's static render of popover attributes and useId ids
description: "When a component renders a native popover or uses useId for an id in static HTML: React writes popoverTarget in camel case, warns on the lowercase form, and useId's ids start with an underscore, which strict validators reject."
verified: 2026-12-09
source: "AngleOS/design#70; packages/ui/src/marketing/site-header.tsx, packages/ui/tests/package.test.mjs"
---
React 19.3's `renderToStaticMarkup` writes `popoverTarget="…"` and `popoverTargetAction="…"` as is, in camel case. The
HTML parser lowercases attribute names, so the popover works, and the website's html-validate config already has
`attr-case` off (React writes `srcSet` the same way). Don't pass the lowercase `popovertarget`: React warns "Invalid DOM
property `popovertarget`". A test of the static markup should match the attribute case-insensitively.

`React.useId()` returns ids like `_R_0_`. html-validate's `valid-id` rejects an id that doesn't start with a letter, so
prefix it (`site-header-menu${useId()}`). Two `<nav>`s with one `aria-label` fail `unique-landmark` even when CSS hides
one of them, so a menu sheet's `<nav>` takes its own name.
