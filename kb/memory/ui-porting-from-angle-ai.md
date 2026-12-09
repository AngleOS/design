---
name: Porting angle-ai components into @angleos/ui
description: "When copying a component from angle-ai's apps/web into packages/ui: swap its Next/app imports for props, keep the brand scanner happy, and expect slow browser tests on a loaded host."
verified: 2026-12-09
source: "AngleOS/design#4 slice 3 (item, copy-button, sonner, sidebar, code-block)"
---
- **Next and app imports.** The package can't import `next/link`, `next-themes` or app state. Item takes a
  `linkComponent` (an `<a>` by default, the `LinkComponent` type from `src/marketing/types.ts`). Toaster follows the
  `.dark` class on `<html>` through a MutationObserver instead of `useTheme()`. The sidebar's TooltipProvider lives
  inside `SidebarProvider`, because the package has no app root to put it in.
- **Names.** `tests/package.test.mjs` fails on `\bAngle\b`, `@angleos/brand` and `--angle-*` anywhere under `src/`.
  Lowercase issue references such as `angle-ai#4899` pass. Rename storage keys and Shiki theme names that carried the
  brand (`angle.sidebarWidth` → `sidebarWidth`, theme `angle` → `tokens`).
- **Tests.**
  - Import `{ userEvent }` by name from `@testing-library/user-event`; the default import breaks `tsc` here.
  - jsdom 29 serialises `translate: Xpx 0` as written, so set a single value (`${x}px`).
  - Unit tests have a 15 s timeout (`vitest.config.ts`), and Testing Library's `findBy*`/`waitFor` give up after
    5 s (`src/test-setup.ts`), because a first Radix render or Shiki grammar takes seconds on a loaded host.
  - Don't `waitFor` a history step or a state that lasts a set time (Copied, a status). jsdom takes each
    `history.back()` several timers later, and a loaded runner can run them after `waitFor`'s deadline. Await the
    `popstate` instead (`use-back-closes.test.tsx`, `use-unsaved-changes.test.tsx`, whose `afterEach` waits for every
    step asked for). For the timed states, fake the timers and click with `fireEvent` inside `act`
    (`copy-button.test.tsx`): user-event's click hangs under vitest's fake `setTimeout` (design#93).
  - Source scanners (the clipboard one in `use-copy.test.ts`, `runUiChecks` in `tests/checks.test.mjs`) read
    `src/`. Stories are left out of the clipboard scan, like tests. `runUiChecks` rejects a size class such as
    `size-11` on a `<Button>`; use its size variant instead, which is already 44 px on touch.
  - In stories, wait for a Sonner toast with `waitFor(... toBeVisible())`, since it fades in. Spy on
    `navigator.clipboard.writeText` in the copy stories' `beforeEach`.
  - At a load average of 25 or more, a browser project can fail with "iframe did not become ready within 60000ms".
    That's the host, not the story: rerun it.
