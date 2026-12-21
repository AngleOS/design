---
name: review_brand_dts_sync
description: "When editing packages/brand/lib/*.js: update matching .d.ts declarations in the same commit."
verified: 2026-12-21
source: "AngleOS/design#351 (#25, #59, #296, #302); packages/brand/lib/; AngleOS/projects#2091"
---

Whenever you add, remove, or narrow an export, token key, colourway, lockup, or option in `packages/brand/lib/*.js`, update the corresponding hand-written `.d.ts` file (`lib/index.d.ts`, `lib/manifest.d.ts`, `lib/og.d.ts`, `lib/signature.d.ts`, etc.) in the same commit so TypeScript types exactly match runtime behaviour.

## Why

`packages/brand/lib/` ships plain JavaScript paired with hand-maintained `.d.ts` files, so `tsc` does not verify that declarations match the runtime code. Drifted declarations either cause compile errors for newly shipped keys (`ThemeColor`) or let invalid calls compile and fail at runtime (`SIGNATURE_INK.name`, `logoSvg({ lockup: "mono-dark" })`, invalid `ogMotif` colours).

## Guard

`packages/brand/tests/dts-sync.test.mjs` (checker: `tests/dts-check.mjs`) loads every `lib/*.d.ts` (and fails if any lacks a sibling `.js` or has TypeScript semantic errors) with the TypeScript compiler API and fails on drift:

- exports, both ways, and each exported value's shape: object keys both ways, recursively, plus literals, arrays and functions;
- what sample calls return (`ogPreset()`, `angleBrand().toPrint()`, `fills()`, …) against their declared return types;
- each exported literal union against the runtime table it names (`UNIONS` in the test). A new union fails until it is added there, or to `DERIVED` with a reason;
- `ogMotif` with every palette name draws hex colours only.

## Check before pushing

1. Run `npm test -w @angleos/brand`; a `dts-sync` failure names the drifted export, key or union member.
2. A new export that returns an object: add a sample call to `SAMPLES` in `tests/dts-sync.test.mjs`. A new option union: add its runtime table to `UNIONS`.
3. The test doesn't see literal unions written inline in a parameter (`themeTres(name: "cream" | "dusk")`); compare those by hand.

## Evidence

- 2026-12-12 https://github.com/AngleOS/design/pull/302#pullrequestreview-6315604038 — `ogMotif` typed `color` as Angle `PaletteName`, letting `"pear"` compile and emit invalid SVG `fill="pear"`
- 2026-12-12 https://github.com/AngleOS/design/pull/296#pullrequestreview-6315452274 — `PrintBrand.logoSvg` typed `lockup` with `"mono-dark"`/`"mono-light"` (rejected at runtime) and omitted `logos.dark`
- 2026-12-08 https://github.com/AngleOS/design/pull/59#pullrequestreview-6249964025 — `SIGNATURE_INK` stayed typed `{ name: string; text: string; rule: string }` after `lib/signature.js` removed `name`
- 2026-12-07 https://github.com/AngleOS/design/pull/25#pullrequestreview-6227287361 — `ThemeColor` in `lib/index.d.ts` omitted `caution` and six `code-*` tokens added to `lib/theme.js`
