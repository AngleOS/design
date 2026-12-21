---
name: review_brand_dts_sync
description: "When editing packages/brand/lib/*.js: update matching .d.ts declarations in the same commit."
verified: 2026-12-20
source: "AngleOS/design#351 (#25, #59, #296, #302); packages/brand/lib/; AngleOS/projects#2091"
---

Whenever you add, remove, or narrow an export, token key, colourway, lockup, or option in `packages/brand/lib/*.js`, update the corresponding hand-written `.d.ts` file (`lib/index.d.ts`, `lib/manifest.d.ts`, `lib/og.d.ts`, `lib/signature.d.ts`, etc.) in the same commit so TypeScript types exactly match runtime behaviour.

## Why

`packages/brand/lib/` ships plain JavaScript paired with hand-maintained `.d.ts` files, so `tsc` does not verify that declarations match the runtime code. Drifted declarations either cause compile errors for newly shipped keys (`ThemeColor`) or let invalid calls compile and fail at runtime (`SIGNATURE_INK.name`, `logoSvg({ lockup: "mono-dark" })`, invalid `ogMotif` colours).

## Check before pushing

1. For every modified `packages/brand/lib/<name>.js`, open the sibling `packages/brand/lib/<name>.d.ts` (and `lib/index.d.ts`) and compare every exported symbol, object key, and union literal against the runtime implementation.
2. Run `npm test -w @angleos/brand` and verify any TypeScript consumer usage or type-level test covers the added or changed keys.

Prevention: https://github.com/AngleOS/projects/issues/2091

## Evidence

- 2026-12-12 https://github.com/AngleOS/design/pull/302#pullrequestreview-6315604038 — `ogMotif` typed `color` as Angle `PaletteName`, letting `"pear"` compile and emit invalid SVG `fill="pear"`
- 2026-12-12 https://github.com/AngleOS/design/pull/296#pullrequestreview-6315452274 — `PrintBrand.logoSvg` typed `lockup` with `"mono-dark"`/`"mono-light"` (rejected at runtime) and omitted `logos.dark`
- 2026-12-08 https://github.com/AngleOS/design/pull/59#pullrequestreview-6249964025 — `SIGNATURE_INK` stayed typed `{ name: string; text: string; rule: string }` after `lib/signature.js` removed `name`
- 2026-12-07 https://github.com/AngleOS/design/pull/25#pullrequestreview-6227287361 — `ThemeColor` in `lib/index.d.ts` omitted `caution` and six `code-*` tokens added to `lib/theme.js`
