---
type: decision
id: D-009
date: 2026-12-09
---
## D-009 · 2026-12-09 · Layout layer: apps compose, the library lays out

Owner, on the epic [design#73](https://github.com/AngleOS/design/issues/73) (verbatim, in order):

> i want angleos/ui to basically make it to where we arent writing any base html tags. everything from <Page> to
> <Layout> that controls and keeps every margin, padding, etc tightknit. it should feel more like we're making a native
> app in swift or something. this should apply to all apps using angleos/ui very much including angle-ai which is the
> origin of these components.

> and make sure angle-ai uses it after making. shouldnt be a big change. visually nothign should change except fro
> maybe more cohesiveness and margins and paddings. got it? i want cohesive apps across our whole system wether its
> client work with its own theme or our own internal projects.

> not literally ever "no raw html" but essentially so. not a hard rule

- Decision: an app builds a page from `@angleos/ui`'s layout layer (`Page → Section → VStack → Text`). The gutters,
  widths, rhythm, gaps, safe areas and type scale come from the library; layout is set with props (`gap`, `padding`,
  `align`, `width`), not classes. This extends D-005 and D-006.
- One spacing scale for the whole system: `--space-*`, a 4 px grid (`none 0 · 2xs 4 · xs 8 · sm 12 · md 16 · lg 24 ·
  xl 32 · 2xl 48 · 3xl 64`), set in `@angleos/ui/styles.css`. A theme sets colour, type and radius, never the scale,
  so `checkThemeTokens` flags a theme that sets `--space-*`.
- Essentially no raw HTML, but not a hard rule. Raw elements stay where they make sense (rendered content, embeds,
  SVG). Never use one to get around a missing piece: add the piece to the library. The checks are advisory.
- The layer is server-safe: function components and literal class maps, for Next server components and static Astro.
  The one exception is `Heading`, a client leaf, since it reads its level from context
  (D-20261209-75-delegated).
- Where: the stacks, `Grid`, `Text` and `Heading` ([design#75](https://github.com/AngleOS/design/issues/75)); the
  page shell ([design#74](https://github.com/AngleOS/design/issues/74)); hooks, checks and a React Native build in the
  epic's other sub-issues.
