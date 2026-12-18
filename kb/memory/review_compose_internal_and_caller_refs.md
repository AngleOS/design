---
name: review_compose_internal_and_caller_refs
description: "When a component uses an internal ref and {...props}: destructure and compose ref so callers cannot overwrite it."
verified: 2026-12-14
source: "AngleOS/design#351 (#148, #315); packages/ui/src/components/keyboard-frame.tsx"
---

Whenever a React component extends `React.ComponentProps<...>` (which includes `ref` in React 19) and attaches its own internal `ref` to the rendered element, destructure `ref` out of props before `{...props}` and merge it with the internal ref via a callback ref (as `packages/ui/src/components/keyboard-frame.tsx` does) — or omit `ref` from the props type if external refs are not supported.

## Why

Writing `<el ref={internalRef} {...props} />` lets a caller's `ref` prop silently overwrite `internalRef` at runtime, leaving `internalRef.current` null and breaking internal observers, measurements, focus/wrap detection, or imperative handles.

## Check before pushing

1. Search modified `.tsx` files for `ref={...}` followed by `{...props}` (or `{...rest}`) on the same JSX element.
2. Verify `ref` is destructured and composed with the internal ref, and add a test passing an external `ref` while asserting the internal behaviour still works.

## Evidence

- 2026-12-13 https://github.com/AngleOS/design/pull/315#pullrequestreview-6317141405 — `ref={headerRef}` before `{...props}` in `SiteHeader` let a caller `ref` silently disable `observeHeaderOverHero`
- 2026-12-10 https://github.com/AngleOS/design/pull/148#pullrequestreview-6280577735 — `ref={textarea}` before `{...props}` in `ComposerInput` let a caller `ref` break wrap detection, `insertText`, and menu anchoring
