---
type: decision
id: D-20261209-section-untitled-band-motif
date: 2026-12-09
---
## D-20261209-section-untitled-band-motif · An untitled band and a band's motif are Section props, not a Band export

Taken in [design#97](https://github.com/AngleOS/design/issues/97) for the anglehq.net rewrite (website#23, whose
PR website#50 shimmed a `Band`).

- `Section band` takes no `title` when its content carries its own heading (anglehq.net's hero and contact block):
  no header is rendered, and the page names the `<section>` with `aria-labelledby`. `SectionProps` is a union, so a
  section that isn't a band still needs `id` and `title`, and an untitled band can't take the header's `description`.
- `motif` puts a brand's art in an `aria-hidden` layer behind the band's column (`-z-10` in an `isolate`d,
  `overflow-hidden` section): a 12 rem strip along the bottom below `lg`, so it stays clear of the text on a phone, and
  the band's full height from `lg`. The layer clips the art to that strip. Only a band has one: a plain section has
  no ground or padding for art to sit in.
- Alternatives: a separate `Band` export, as the site's shim had. It would be a second name for the same full-bleed
  ground, tones and column `Section band` already has, so a page would choose between two ways to write one band.
