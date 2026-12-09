---
type: decision
id: D-008
date: 2026-12-07
---
## D-008 · 2026-12-07 · "Angle Design": the logo with DESIGN beside it, as in filmkit

Owner, reviewing [design#42](https://github.com/AngleOS/design/pull/42) ([design#36](https://github.com/AngleOS/design/issues/36)): "just like filmkit make the angle logo say
"design" next to it".

- Decision: the design system's Storybook shows an "Angle Design" lockup, filmkit's `Lockup` with DESIGN for
  Filmkit: Angle's horizontal logo unchanged, then DESIGN in Geist Mono caps, 0.62em beside a 0.9em logo, tracked
  0.32 of its size, 0.75em after the logo, its caps centred on the logo's height.
- Colours: the logo is its colourway (Night on dark, Paper on light); DESIGN is Pear on dark and Castleton on light,
  since Pear on white is 1.3:1.
- An "Angle × Storybook" lockup is out.
- Where: `packages/ui/.storybook/lockup.ts`, which outlines DESIGN from the Geist Mono `@angleos/brand` ships (an
  `<img>` can't load web fonts). It is not a brand lockup: `@angleos/brand` has no "Angle Design" export.
