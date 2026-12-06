<!-- From AngleOS/angle-ai kb/Brand.md (2026-12-05): angle-ai's own brand rules, kept here beside the guide they come from. src/brand.mjs is the source for everything this repo renders. -->
# Brand

Source: the owner's *Branding Guidelines_Angle.pdf* (30 pages). The page renders in `pages/` are references.
The rules here apply to every Angle surface: web app, site, docs, desktop, email, OG images.

**Owner direction (2026-10-21):** keep the UI familiar. The brand is a reskin with the same layout, components and
density, not a redesign. Fonts may differ from the guide where they don't suit small, dense UI, as long as the
identity stays.

## Logo
- **Vector sources:** `apps/web/public/brand/` holds `angle-logo-on-night.svg` (Pear mark + white wordmark),
  `angle-logo-on-light.svg` (Night), `angle-icon.svg` and `angle-wordmark.svg`.
- **In React:** `components/brand/logo.tsx` provides `<Logo>` (horizontal combination mark) and `<Mark>` (icon). Both
  colour themselves from `--brand-mark` / `--brand-word`.
- **Variations** (p. 8): horizontal is the default, vertical (stacked) for compact or square spaces, the icon where
  space is small or the brand is already established, and the wordmark alone where the icon is already present.
- **Colour** (p. 9): flat palette colours only. The approved pairings are the six themes below. On photos, gradients
  or non-brand colours (p. 10), use black, white or Silver monochrome. No effects, shadows or overlays on the logo.
- **Geometry** (p. 5): 45° angles with subtle rounded inner corners. A double letter-space separates the icon from the
  wordmark.

## Colour
| Name | Hex | Role |
|---|---|---|
| Pear | `#E3EF26` | primary accent: energy, the mark |
| Castleton Green | `#145237` | secondary: grounds, contrast, trust |
| Night | `#07120F` | neutral: the default ground |
| Jet | `#2C2C2C` | neutral |
| Silver | `#C8C8C8` | neutral |

## Themes (web app)
Each theme is one approved logo colour scheme from p. 9. Tokens are in `apps/web/src/app/globals.css`, and the
registry (labels, dark/light, picker swatches) is in `apps/web/src/lib/theme.ts`.

| Theme | Ground | Logo | Accent (primary) |
|---|---|---|---|
| Night (default; system dark) | Night | Pear + white | Pear |
| Jet | Jet | Pear + Pear | Pear |
| Castleton | Castleton | white | Pear |
| Pear | Pear tint, Pear sidebar | Night | Night |
| Silver | Silver | Jet | Jet (Pear text) |
| Paper (system light) | white | Castleton + Night | Castleton |

- Every theme passes WCAG AA for text pairs. Pear on white fails (1.3:1), so Paper's accent is Castleton.
- `--brand-line` colours the line motifs. Use theme tokens, never hard-coded hex values, so all six themes work.
  `src/lib/hard-coded-colours.test.ts` fails on palette classes, hex values or colour functions outside
  `components/ui`, `components/brand`, `lib/theme.ts` and the artifact frame's runtimes.
- `src/lib/theme.test.ts` holds every theme's text pairs to WCAG AA (4.5:1): text on grounds and muted surfaces,
  `--destructive` (a different red per theme; one red fails on Pear, Silver or Castleton) and code syntax colours.
- **Small touches:** text selection is Pear on the dark themes and a Castleton tint on the light ones; scrollbars
  are thin and tinted from `--muted-foreground`; focus outlines use `--ring`. Code blocks sit on `--muted` with a
  dark or light syntax palette (`--code-*`). In-progress labels ("Thinking…") get a 45° `--primary` glint
  (`text-shimmer`), which stops under `prefers-reduced-motion`. Users' own documents (artifact previews, code
  interpreter images) stay on white (`--document`) in every theme.

## Typography
- **Display:** the guide names Mugen Grotesk SemiBold (wide, square capitals) for titles. It needs a web licence;
  until then **Michroma** (OFL, `apps/web/src/fonts`) stands in through `font-display`. Use it for brand moments only
  (sign-in, welcome, marketing heroes, short uppercase labels, 18 px and up), never for dense UI text.
- **UI/body:** the guide names Roboto. The app keeps **Geist** for now, which is familiar and tuned for dense UI. A
  switch to Roboto (Flex) is an owner call.

## Visual assets
- **45° lines** (p. 20) express direction and speed. **Horizontal lines** (p. 21) express structure.
- The cover composition (pp. 1, 22) has 45° lines rising from a corner into horizontal lines, fading out. It's
  available as `<BrandLines>` and the `brand-lines-45` / `brand-lines-h` utilities.
- Use them on brand surfaces (sign-in, welcome, site, OG images, empty marketing states). Keep them out of working
  UI such as chat, settings and the console.
