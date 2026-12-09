---
type: decision
id: D-20261208-ui-coverage-metric
date: 2026-12-08
---
## D-20261208-ui-coverage-metric · UI coverage: one number per app, ratcheted

**Decision.** How much of an app is `@angleos/ui` is measured by `angleos-ui coverage` (`@angleos/ui/checks`): every
element of its `.tsx`, `.jsx` and `.astro` files is resolved through its import into `ui`, `raw`, `shadow` or `bypass`,
and coverage is `ui / (ui + raw + shadow + bypass)`. Each app commits `ui-coverage.baseline.json`; CI fails when coverage,
rounded to 0.1 point, drops below it. `--update` only creates or raises a baseline; lowering one is a hand edit with
its reason in the PR. Markup that must stay raw goes in `ui-coverage.exceptions.json`, one `{ glob, reason }` per
entry, a reason required. The target is 100% after exceptions.

Choices made in building it ([design#89](https://github.com/AngleOS/design/issues/89)):

- An app's own components are counted where they are defined, not where they are used, so markup counts once. Only
  those named like an `@angleos/ui` component count at the use site, as `shadow`.
- `bypass` is `radix-ui`, `@radix-ui/*`, `cmdk`, `sonner` and `vaul`: the primitives `@angleos/ui` wraps or, for vaul,
  the drawer primitive apps reach for. Review after the first reports (the issue's open question).
- React Native components imported from `react-native` are `raw` (`StatusBar` aside), per the owner's 2026-12-08
  decision on the issue that mobile is in scope with its own baseline. `@angleos/ui` reaches native as a `react-native`
  export condition ([design#78](https://github.com/AngleOS/design/issues/78)), not a `/native` entry point, so an Expo
  app's imports from `@angleos/ui` count as `ui` like any other (the orchestrator, 2026-12-09 on #89).
- New `raw`, `shadow` and `bypass` elements on a PR's added lines are listed (`--base`, `--comment`) and never fail the
  run, honouring "not literally ever 'no raw html' but essentially so. not a hard rule" (D-009).

**Why.** Without a number, "100% `@angleos/ui`" can't be tracked and nothing stops it sliding back. A no-regression
ratchet on an aggregate, rather than a per-element ban, keeps the target without making raw markup an error.

**Alternatives.** Failing on each new raw element (rejected: the owner's "not a hard rule"); counting app components
at every use (rejected: double counts their markup); letting `--update` lower the baseline (rejected: a ratchet that
can be lowered by a routine command isn't one).
