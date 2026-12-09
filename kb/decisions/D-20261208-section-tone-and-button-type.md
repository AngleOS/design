---
type: decision
id: D-20261208-section-tone
date: 2026-12-08
---
## D-20261208-section-tone · Section's ground is a tone plus a brand class; Button keeps HTML's default type

Taken in [design#71](https://github.com/AngleOS/design/issues/71) for the anglehq.net rewrite (website#23).

- **Section's ground.** A `Section band` takes `tone="default" | "muted" | "inverse"`, where `inverse` puts the band in
  the theme's dark scheme (`.dark` on the section). A brand's colourway reaches it through `className`
  (`angle-castleton`), which sets that colourway's tokens on the subtree. Without `band` there is no ground, as there
  is no padding to keep the content off its edges. The orchestrator's scope note asked for a `colourway` prop naming
  `castleton` and the other colourways; that would make `@angleos/ui` name Angle's colourways, which D-006 rules out
  (`tests/package.test.mjs` fails on it). The site's agent wrote against `tone` + `className`, so this is the API.
- **Button's `type`.** The issue asked for `Button` to default to `type="button"`. It keeps HTML's default (`submit`
  inside a form): angle-ai has about 120 `Button`s without a `type` in files with a form, and a default change would
  stop its submit buttons submitting without a type error. Instead every button the library renders itself
  (CodeBlock's wrap and fold, CopyButton in both its forms) sets `type="button"`, which clears html-validate's
  `no-implicit-button-type` for them; an app sets `type` on its own buttons.
- Alternatives: a `colourway` prop with a brand-supplied map (more API for one class name); a `Button` default with a
  major version (breaks every consumer form for a lint rule).
