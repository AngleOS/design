---
type: decision
id: D-20261211-client-brands-live-in-design
date: 2026-12-11
---
## D-20261211-client-brands-live-in-design · 2026-12-11 · A client brand lives in @angleos/brand as a subpath, not in its own package

Owner, 2026-12-11, on how a game in its own repo would get an `@angle-games/brand` package: "i dont want angle-games
to be its own package. the brand should live in the angleos/design package as a separate "client" brand like we
already designed to have".

- Decision: a client brand's identity and themes live in this repo, inside `@angleos/brand`, under a subpath named for
  the client: `lib/<client>.js` holds its tokens, `src/<client>/` renders `dist/<client>/`, and `package.json` exports
  `@angleos/brand/<client>`, `/<client>/theme.css`, `/<client>/css`, `/<client>/tokens.json` and
  `/<client>/assets/*`. A client gets no npm package of its own and no copy of the brand in its own repos. Angle
  Games (`@angleos/brand/angle-games`) is the first, ported from angle-games#3, whose own decision
  (angle-games `D-20261210-angle-games-brand`) chose the design.
- A client theme passes `@angleos/ui`'s `checkThemeTokens` and `checkThemeContrast`, and gets a Storybook toolbar
  entry and the colour-contrast run beside Angle's and Saltmarsh. Any other target (Angle Games' Godot 4 themes) is
  generated from the same tokens, and a test fails if it drifts from `theme.css`.
- Why: one place to change a brand, one release and one install for every app and game, and the checks, Storybook
  and release process that Angle's brand already has. A per-client package would need its own release job, registry
  route and update PRs.
- Alternatives: `@angle-games/brand` published from angle-games (a second release pipeline, and the brand drifts from
  the design system's checks); copies of the tokens in each game repo (what D-20261209-public-registry ended).
- Visibility: `@angleos/brand` is public (D-20261209-npmjs-releases), so a client brand's logos and art are public
  too, under `TRADEMARKS.md` (the marks are reserved; the code is MIT). A client whose brand must stay private needs
  its own private package instead; Angle Games is Angle's own studio, so it ships here.
- Amends D-006's "a client app ships its own theme in its own repo": a client's theme ships here, in
  `@angleos/brand`; `@angleos/ui` stays brand-agnostic.
