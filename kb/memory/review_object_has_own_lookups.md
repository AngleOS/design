---
name: review_object_has_own_lookups
description: "When validating dynamic keys against plain JS lookup objects: use Object.hasOwn instead of 'in' or plain bracket indexing."
verified: 2026-12-14
source: "AngleOS/design#351 (#296, #302); packages/brand/lib/manifest.js, packages/brand/lib/og.js"
---

When validating or resolving caller-supplied string keys (colourways, lockups, palette or scale names) against plain JavaScript objects, check `Object.hasOwn(map, key)` instead of `key in map` or unguarded `map[key]` lookups (and use optional chaining on nested lookups like `scales[name]?.[step]`).

## Why

Plain objects inherit `Object.prototype` properties (`"toString"`, `"constructor"`, `"valueOf"`). Using `in` or truthy `map[key]` checks lets prototype keys bypass validation, returning functions or throwing unhandled `TypeError` crashes instead of the expected invalid-key error.

## Check before pushing

1. Search modified JS/TS lookup helpers for ` in ` and dynamic bracket indexing (`obj[key]`) on plain object maps.
2. Add a unit test passing `"toString"` or `"constructor"` as a colourway, lockup, or token name and assert it is rejected cleanly.

## Evidence

- 2026-12-12 https://github.com/AngleOS/design/pull/302#pullrequestreview-6315604038 — `cw in angleGamesThemes` in `lib/og.js` matched `"toString"` and threw `TypeError` instead of the invalid-colourway error
- 2026-12-12 https://github.com/AngleOS/design/pull/296#pullrequestreview-6315452274 — `in` and bracket lookups on `resolvedColourways`, `printLogos`, and `lockups` in `lib/manifest.js` let `"toString"` bypass validation
