# Angle design

Angle's design system, one npm workspace of two packages. Every project takes them from here, never from its own
copies.

| Package | What |
|---|---|
| [`@angleos/brand`](packages/brand/README.md) | Angle's identity: marks, palette, type, line motif, every asset rendered from them (logos, app icons, social cards, wallpapers, tokens), the brand book, and the Angle theme for `@angleos/ui` |
| [`@angleos/ui`](packages/ui/README.md) | a themeable React component library (Radix, Tailwind v4) for Angle's apps and for client apps under their own brands; it names no brand, a theme styles it |

![Angle brand board](packages/brand/dist/angle-brand-board.png)

Coding agents writing UI for Angle read [`DESIGN.md`](packages/brand/dist/DESIGN.md) first: the design system in one
file (palette and roles, type, semantic tokens, components, spacing, the logo and motif rules), shipped as
`@angleos/brand/DESIGN.md`. `@angleos/ui` generates it from the Angle theme and `@angleos/brand`'s identity; a client
with its own theme generates its own with `npx angleos-design-md` ([Theming](packages/ui/README.md#your-own-designmd)).

## Work on it

```sh
npm ci              # Node 22; installs both packages
npm test            # both packages' tests (@angleos/ui's run its stories in headless Chromium)
npm run build       # brand: packages/brand/dist/ · ui: packages/ui/dist/
npm run storybook   # @angleos/ui's workshop, "Angle Design", with a theme switcher and 🌙 light/dark, on :6006
```

Each package releases on its own version: bump `version` in its `package.json` and push to master, and CI publishes
it to the private Verdaccio registry (`https://npm.ca-server/`, LAN/tailnet only; `kb/02 - Decisions.md`, D-007) and
creates a GitHub Release (`brand-v<version>` or `ui-v<version>`) with the package tarball attached for external/client
repos (D-006). The consuming repos, and which packages each takes, are listed in [`consumers.json`](consumers.json).

## License

The code is MIT ([`LICENSE`](LICENSE)). The Angle name, marks and the assets that carry them are Angle's trademarks
and are not under the MIT licence; see [`packages/brand/TRADEMARKS.md`](packages/brand/TRADEMARKS.md). The fonts are
under the SIL Open Font License 1.1.
