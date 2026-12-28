# @angleos/ui

A themeable React component library: Radix primitives, Tailwind v4, class-variance-authority, lucide icons (angle-ai's
shadcn components, style radix-nova). It names no brand: every component reads only the semantic tokens below, and a
theme sets them. Angle's apps take the Angle theme from `@angleos/brand`; a client app writes its own.

## Use it

Published to npm (D-20261209-npmjs-releases): depend on `"@angleos/ui": "^0.22.0"`, with React 19 and Tailwind v4 in
the app; bump the range to take a new release. Canary builds from master are at `https://packages.anglehq.net/`
under the `canary` dist-tag ([how to install one](https://github.com/AngleOS/design#canary-builds)).

```css
/* the app's global stylesheet */
@import "tailwindcss";
@import "@angleos/ui/styles.css";
@import "@angleos/ui/themes/neutral.css";   /* or "@angleos/brand/theme.css", or the app's own theme */
```

```tsx
import { Button } from "@angleos/ui";
import { Hero, SiteHeader, SiteFooter, Section, FeatureGrid, FactList, FaqList, PostIndex, PricingGrid, ComparisonTable, Cta, Screenshot, DeviceFrame, JsonLd } from "@angleos/ui/marketing";
import { mdxComponents, createMdxComponents, Callout, Steps, Step, DocsCard, DocsCardGrid, StaticAwareLink } from "@angleos/ui/docs";
import { OgCard, createOgCard, OgFramedShot, drawableTitle, OG_SIZE } from "@angleos/ui/og";
import { AIComposer, MessageScroller, Message, StreamingMarkdown, ToolCall } from "@angleos/ui/ai";

<Button variant="outline" size="sm">Cancel</Button>
<Button asChild><a href="/start">Start</a></Button>
```

Subpaths:

- `@angleos/ui` — core UI primitives, `cn`, and the theming contract (`themeTokens`, `Theme`).
- `@angleos/ui/marketing` — brand-agnostic marketing blocks (`SiteHeader`, `SiteFooter`, `Hero`, `Section`, `Steps`, `ThemeScope`, `FeatureGrid`, `FactList`, `FaqList`, `PostList`/`PostCard`/`PostIndex`/`PostArticle`, `Screenshot`, `DeviceFrame`, `Cta`, `PricingGrid`/`PricingCard`/`ComparisonTable`, `JsonLd` & schema.org builders, plus `mdxComponents`). Logos and motifs pass in through slots (`brand`, `motif`).
  - Below `md`, `SiteHeader` folds its `links` into a menu sheet; its `primaryAction` and `actions` (a theme toggle)
    stay in the bar, in that order, so the actions sit right beside the menu button. The sheet is a native `popover`, so a static render with no client JS (an Astro page) opens and
    closes it; hydrated, it also traps focus and closes when a link is followed. Without JS, a same-page `#` link
    scrolls the page but leaves the sheet open, so hydrate the header (Astro's `client:idle`) when its links are
    anchors on the page.
  - `Section band` runs its ground edge to edge and keeps its content in a `PageWidth` column with the page gutters;
    `tone="inverse"` puts it in the theme's dark scheme (`.dark`), `tone="muted"` on the muted ground, and a brand's
    colourway class in `className` sets a ground of its own. `width` and `tone` apply only to a band, whose padding keeps
    the content off the ground's edges. `display` sets the title in `--font-display`.
  - A band's `title` is optional: a band whose content carries its own heading (a hero, a closing call to action)
    renders no header, and the page names the `<section>` with `aria-labelledby`. A section that isn't a band needs a
    title (the types say so). A band's `motif` (a brand's art) sits behind the column in an `aria-hidden` layer: a
    12 rem strip along the bottom on a phone, so it stays clear of the text, and the band's full height from `lg`.
  - `Steps` is a short procedure (two to four steps of a title and one line): a rail on a phone, a row from `md`. For a
    long procedure in docs, with paragraphs and code under each step, use `Steps`/`Step` from `@angleos/ui/docs`.
  - `ThemeScope` re-themes its children alone: a `SegmentedControl` of themes, each a class (a brand's colourway class,
    `dark`, or none) put on the subtree.
  - `Hero size="lg"` sets the headline a size up for a home page's first screen.
  - `Screenshot` and `screenSources()` render product captures as AVIF + WebP with optional width `srcset`, `sizes`, content-hashed manifests, and `priority` (`fetchpriority="high"`) ([Marketing: screenshots](#marketing-screenshots-at-the-width-the-screen-needs)).
- `@angleos/ui/docs` — documentation & MDX blocks (`mdxComponents`, `createMdxComponents`, `Callout`, `Steps`/`Step`, `DocsCard`/`DocsCardGrid`, `StaticAwareLink`, `isStaticFileHref`).
- `@angleos/ui/og` — Satori / `next/og`-compatible Open Graph card and framed-screenshot layouts (`OgCard`, `OgFramedShot`, `drawableTitle`, `svgDataUri`, `OG_SIZE`, `SOCIAL_SIZES`). Pair with `@angleos/brand/og` for Angle presets or pass any client brand's theme, logo and art.
- `@angleos/ui/agent` — what AI agents read on a site: `/llms.txt`, `/llms-full.txt` and `/.well-known/ard.json`,
  their response headers, and WebMCP tools ([Agents](#agents-llmstxt-ard-and-webmcp)). No Node APIs and nothing that
  touches the DOM on import, so it runs in SSR and in any browser; `@angleos/ui/agent/build` adds `writeAgentFiles()`
  for a build script in Node.
- `@angleos/ui/ai` — a chat's parts, on the core components: `AIComposer`, `MessageScroller`, `Message`/`Bubble`,
  `StreamingMarkdown`, `ToolCall`, `Reasoning` and the rest ([Chat](#chat-composer-command-and-ai)). Its own entry, so
  an app without a chat never loads Streamdown or the scroll primitive. Both are optional peer dependencies: an app
  that imports `@angleos/ui/ai` installs `streamdown` and `@shadcn/react` itself.

Dark mode is the `.dark` class on `<html>` (or any ancestor): the theme's dark tokens and Tailwind's `dark:` variants.

### Light and dark

A site opens light, or an app follows the system, and the visitor's choice wins from then on:

```tsx
import { ColorSchemeToggle, colorSchemeScript } from "@angleos/ui";

// In <head>, before any stylesheet paints: applies the stored choice or the default, so nothing flashes.
<script dangerouslySetInnerHTML={{ __html: colorSchemeScript("light") }} />  // Astro: <script is:inline set:html={…} />

<SiteHeader brand={…} links={…} actions={<ColorSchemeToggle size="icon" />} primaryAction={<Button>…</Button>} />
```

- `colorSchemeScript(defaultScheme)` is the inline script (under 400 bytes): the stored choice, else the default:
  `"light"` (the default), `"dark"`, or `"system"` (the OS's setting). It sets `.dark` and `color-scheme` on `<html>`.
- `ColorSchemeToggle` is an `IconAction` showing the scheme it switches to (a moon on a light page, a sun on a dark
  one), in the muted foreground, cross-fading in 150 ms unless the user asked for reduced motion. Its name is the
  action, "Switch to dark theme", and it has no `aria-pressed`: a toggle's label must not change with its state
  (WAI-ARIA APG), and this one names what the glyph shows. Give it the script's `defaultScheme`. In `SiteHeader`'s
  `actions`, give it `size="icon"`: on phones it then sits 8 px from the menu button, the same size.
- `useColorScheme({ defaultScheme })` returns `{ scheme, setScheme }` for a control of your own (an Appearance
  setting). `setScheme` applies the choice and keeps it in `localStorage` (`COLOR_SCHEME_STORAGE_KEY`,
  `angle-color-scheme`); where storage is blocked the choice lasts the page. With `"system"` it follows the OS live
  until the user picks. Every toggle and tab follows a change.
- It sets `<meta name="theme-color">` to the theme's `--background`, for the browser's own chrome. iOS 26 Safari ignores
  that and tints the status bar from the top fixed or sticky element: a `sticky` `SiteHeader`, whose ground is
  `--background` too, so it follows the scheme.

### Native feel

`styles.css` has two layers for phones (Storybook: **Foundations/Native feel**).

- **Default, on every page:** links, buttons, fields and ARIA controls get `touch-action: manipulation`, so a quick
  second tap is a tap rather than a double-tap zoom; panning and pinch zoom are untouched. Nothing in it changes
  selection, scrolling or overscroll (`tests/native-feel.test.mjs` fails if a rule does). Tailwind's preflight already
  clears iOS's tap highlight, and the 44 px `--control`, the `--safe-*` insets and the reduced-motion clamp are here
  too.
- **App shell, opt in:** an app people install or work in sets `data-app-shell` on `<html>`. Then `<html>` and
  `<body>` get `overscroll-behavior: none` (no rubber band, no pull-to-refresh, no Chrome swipe back), and chrome
  selects nothing and opens no iOS link callout: `nav`, `role="navigation"`, `tablist`, `toolbar`, `menubar` and
  `menu`, every `<button>`, the Sidebar's header, footer and group labels, and whatever the app marks `data-chrome`.
  Inputs, textareas and `contenteditable` inside chrome stay selectable, with a `--primary` caret. A link in content
  keeps its callout. `data-app-shell="false"` and `data-chrome="false"` turn them off.

```tsx
<html lang="en" data-app-shell>   {/* an app; a marketing, docs or blog site leaves it off */}
<header data-chrome>…</header>    {/* the app's own bar */}
```

Lists in an app shell scroll in their own `overscroll-contain` container (Sheet, Dialog and `SidebarContent` do).
Safari applies `overscroll-behavior` only to a container that overflows (MDN's compatibility data, Safari 16 on). Size
full-height frames with `h-dvh` or `min-h-svh`, never `h-screen`: on iOS `100vh` is the height with the toolbars
hidden, so a bottom bar sized to it sits under Safari's toolbar.

### Press and motion

Every component a finger can press answers it. The press happens on a touch screen only (`pointer: coarse`). A mouse
or trackpad still gets the hover colour and nothing scales.

- A control (`Button`, `Toggle`, `TabsTrigger`, `Switch`, `Checkbox`, `RadioGroupItem`, the sidebar's actions)
  shrinks to `--press-scale` (0.97) at the moment of touch and settles back over `--duration-fast` (150 ms) with
  `ease-out`.
- A row (`Item`, menu and command items, sidebar and section-nav links, `BottomSheetRow`, `DocsCard`) takes its hover
  colour instead of shrinking. It waits `--press-delay` (60 ms) first, so a finger that starts a scroll on it doesn't
  flash it.
- `data-press="off"` on an element or any ancestor turns the press off. `<html data-press="off">` turns it off for a
  whole site.
- iOS Safari shows `:active`, and so the press, only on a page that listens for `touchstart`. A React app does at its
  root. A page with no script adds `document.addEventListener("touchstart", () => {}, { passive: true })`.
- Your own component gets the same press from `pressControl` or `pressRow`. A row also gives its colour through the
  `press:` variant: `cn(pressRow, "hover:bg-muted press:bg-muted")`.

`styles.css` sets the motion tokens: `--duration-fast` (150 ms), `--duration-base` (200 ms) and `--duration-slow`
(250 ms), used as `duration-(--duration-base)`, plus `ease-spring`, a spring that settles without overshoot. A
dialog's backdrop fades over `--duration-fast`, a `Sheet` slides over `--duration-base` on the spring, and the desktop
sidebar collapses over `--duration-slow`. Under `prefers-reduced-motion: reduce`, all of them finish at once.

### Page transitions

Off until an app or site opts in (Storybook: **Foundations/Page transitions**, and the static example in
`examples/cross-document/`).

- **An app:** wrap what changes with the route in `PageTransition`, inside the frame that stays. A navigation carrying
  `pageTransitionTypes.forward` fades the old page out over 90 ms as it moves 2 rem toward the start, then the new one
  in over 210 ms from the end; `back` mirrors it, and so does `<html dir="rtl">`. Under reduced motion the page only
  fades. It needs React 19.3 and Chrome 125, Safari 18.2 or Firefox 147; elsewhere the page changes at once. The
  animations come with `styles.css`; an app that sets its theme without it imports
  `@angleos/ui/transitions/page.css` after Tailwind.
- **Back gestures:** the browser's back and forward, iOS Safari's edge swipe and Android's back gesture arrive as
  `popstate`, which React and Next.js don't animate, so the browser's own animation is the only one. A router on the
  Navigation API gets the direction from `pageTransitionDirection(event)` in its `navigate` listener, before
  `intercept()`'s handler runs; it is `null` when `hasUAVisualTransition` says the browser has animated the navigation
  already.
- **A multi-page site:** `@import "@angleos/ui/transitions/cross-document.css"` after `styles.css` fades same-origin
  page loads (Chrome 126, Safari 18.2, Firefox 162), only without reduced motion. A sticky header marked
  `data-page-transition="header"` stays still. Without the import nothing changes.

```tsx
<PageTransition>{children}</PageTransition>                                       {/* app/(app)/layout.tsx */}
<Link href={`/jobs/${id}`} transitionTypes={[pageTransitionTypes.forward]}>…</Link> {/* Next.js 16.2 */}
startPageTransition("back", () => navigate("/jobs"));                             {/* any other router */}
```

Speculation rules prerender the next page before the click, so a site's fade doesn't wait on the network; the
Foundations page has the recipe. Under a Content-Security-Policy, an inline `<script type="speculationrules">` needs
`'inline-speculation-rules'` or its hash in `script-src` (checked in Chrome 159), or serve the rules in a
`Speculation-Rules` header instead.

### Haptics

Haptics mark a change, not every tap (Storybook: **Components/Haptic**, with stories for each provider level and the
**On each device** matrix).

- **On by default (`level="selection"`):** selection controls — `Switch`, `Toggle`, `ToggleGroup`, `SegmentedControl`,
  `Checkbox`, `RadioGroupItem`, `TabsTrigger` — and `BottomSheet` detents and snaps (Android). Pass `haptics={false}`
  to turn one off.
- **Off by default:** buttons (`Button`, `IconAction`), menu items (`DropdownMenu*`, `CommandItem`) and rows
  (`BottomSheetRow`, link `Item`, sidebar and `SectionNav` links). Pass `haptics` on a primary action such as Send or
  Confirm to turn one on.
- **One app-wide dial:** `<HapticsProvider level="selection" | "all" | "off">` sets the default for its subtree.
  `"selection"` is the default with no provider, `"all"` adds buttons, icon actions, menu items and rows, and `"off"`
  (or `enabled={false}`) silences everything for a user setting or a content site. Under `"selection"` or `"all"`, a
  component's own `haptics` prop wins over the level; `pressHasHaptic` in `src/lib/press.ts` keeps the press list and
  haptics in step.

`<Haptic />` adds a haptic to another control: put it last inside a positioned (`relative`) button, link or ARIA
control. In a control that holds another (a card with its own button), a tap on the card ticks and a tap on the inner
control is that control's, which ticks if it has `haptics` of its own. A disabled control (`disabled` or
`aria-disabled="true"`, set at any time) has none. `useHaptics().play(effect)` plays `selection`, `light`, `success` or
`error` later, after a save returns.

- **Android Chrome:** `navigator.vibrate`, a 10 to 25 ms pulse or short pattern (`hapticPatterns`), from the page's
  first tap on (a touch's `pointerup` activates the page before its click). `play()` before any tap does nothing.
  Firefox for Android has the API but doesn't vibrate.
- **iPhone and iPad (Safari 17.4 on):** iOS has no vibration API, but toggling an `<input type="checkbox" switch>`
  plays the system's tick. `Haptic` lays a transparent `<label>` for a hidden switch over the control, so a finger
  that taps the control ticks, and a swipe that starts on it still scrolls. A tap from script doesn't tick (WebKit
  PR 65327, iOS 26.5), so iOS has one tick per tap and nothing later: `play()` does nothing there, and a Sheet
  detent's snap can't tick after a drag. A mouse, trackpad or modifier-key tap passes through to the control.
- **Off:** on the server, on desktops, under `prefers-reduced-motion: reduce`, when the phone's system haptics are
  off, and under `<HapticsProvider level="off">` (or `enabled={false}`).

```tsx
<Switch checked={alerts} onCheckedChange={setAlerts} />         {/* on by default */}
<Button haptics onClick={send}>Send</Button>                     {/* opt in on a primary action */}
<HapticsProvider level={settings.haptics ? "selection" : "off"}>{children}</HapticsProvider>
```

A tap on a Switch's label text (`Label` or `FieldLabel`) toggles it without a tick: only the control itself ticks.

What doesn't tick, by design or because the platform can't:

- **A swipe that scrolls, or a long press** (a link's preview): the browser makes no tap of it, so there is nothing to
  tick or vibrate.
- **A control inside a stacking context of its own.** On iOS `Haptic` lifts each control inside the host above its
  overlay (`z-index: 2`, and `position: relative` if it was `static`), and isolates the host (`isolation: isolate`) so
  those z-indexes stay inside it and a sticky header scrolled over it keeps its taps. A wrapper between the two that makes its own
  stacking context (`transform`, `opacity` below 1, `isolate`, a `z-index` of its own) keeps the inner control under
  the overlay, so a tap on it presses the outer control. Give that wrapper `relative z-2`. A control whose position
  only changes later (a breakpoint's `absolute`) keeps the `relative` it was given.
- **A host React mounts afresh while the finger is down** (a new `key`): the overlay under the finger is gone by the
  release, so the tap reaches the new host without a tick. A re-render that keeps the host keeps its overlay.

On iOS the host is its own stacking context, so a menu or popover drawn inside it, rather than portaled to the body,
stays under whatever comes after the host on the page, whatever its `z-index`. The library's menus, popovers and
tooltips portal already; portal one of your own too.

On an iPhone axe reports `nested-interactive` on a control with a tick overlay (the hidden switch is focusable, with
`tabindex="-1"`); screen readers and the tab order still see one control.

## Theming

A theme is a stylesheet that sets these custom properties on `:root`, and the colours again on `.dark` (whatever
`.dark` leaves out carries over). The list is `themeTokens` in `src/theme.ts`, with the `Theme` type; the test fails
when a theme here, or Angle's, misses one.

| Token | Is |
|---|---|
| `--background` · `--foreground` | the page and its text |
| `--sunken` | recessed wells below `--background`: search and address fields, code blocks, composers (`--foreground` / `--muted-foreground` text) |
| `--card` · `--popover` (each with `-foreground`) | raised surfaces: cards; menus, popovers, tooltips |
| `--primary` · `--primary-foreground` | the main action and the brand's colour |
| `--secondary` · `--muted` · `--accent` (each with `-foreground`) | a quieter action; subdued surfaces and secondary text; hover and selected rows |
| `--destructive` | danger: delete, errors (text on its 10% tint, so dark enough for 4.5:1) |
| `--caution` | warnings and needs-attention states (alerts, status badges; 4.5:1 on its tint and ground) |
| `--success` | success and done states (4.5:1 on its tint and ground) |
| `--border` · `--input` · `--ring` | dividers; form control edges; the focus ring |
| `--chart-1` … `--chart-5` | data series |
| `--sidebar`, `--sidebar-foreground`, `-primary`, `-accent` (with `-foreground`), `-border`, `-ring` | the app sidebar's own set |
| `--code-keyword`, `--code-string`, `--code-title`, `--code-number`, `--code-attr`, `--code-green` | syntax-highlighting and diff tokens (4.5:1 on `--sunken` and `--muted`) |
| `--radius` | the base corner; `rounded-sm` … `rounded-4xl` scale from it |
| `--font-sans` · `--font-mono` · `--font-display` | text and UI; code; headlines |

`styles.css` maps them to Tailwind (`bg-primary`, `text-muted-foreground`, `rounded-lg`, `font-display`) and adds the
layout grid's `--control` height (32 px, 44 px on touch), which an app may set and a theme doesn't. A theme loads its
own fonts. The neutral theme (`themes/neutral.css`) is shadcn's neutral with system fonts.

### Your own DESIGN.md

A client app with its own theme writes its own `DESIGN.md`, the file its coding agents read before writing UI: the
library's rules (which component for which job, layout, states and accessibility, do's and don'ts, a prompt guide)
with the theme's tokens, light and dark values and contrast ratios filled in. It names no brand but the one it's given.

```sh
npx angleos-design-md --theme ./src/theme.css -o DESIGN.md                      # the theme alone
npx angleos-design-md --theme ./src/theme.css --brand ./brand.json -o DESIGN.md  # with the brand's identity
```

`brand.json` is a `DesignBrand` (all optional): `name`, `atmosphere`, `themeNames` (`{ "light": "Cream", "dark":
"Roast" }`), a `palette` of `{ name, hex, role }` (adds a palette section with contrast on each ground), `fonts`,
`setup` (the CSS imports), extra `sections` (a logo, a motif), `do`/`dont` rules, `prompts` (one with a default's
`ask` replaces it), and `lead`/`more` Markdown for the start or end of a section. `--import` sets how the setup block
imports the theme (`--import @acme/brand/theme.css`). The theme must pass `checkThemeTokens`, or the command exits 1
listing what's missing. In code, `designMd({ theme, brand, themeImport })` from `@angleos/ui/design-md` returns the
same string; run it in the app's build or a test so the file can't go stale. Angle's own `@angleos/brand/DESIGN.md`
is this generator with Angle's brand file (`packages/brand/src/design.mjs`).

## Shipping

The package is compiled: `tsc` writes one ES module and one `.d.ts` per source file into `dist/`, which the release
tarball carries (git doesn't). Next 16 (React Server Components, Turbopack) and Vite both import it as is, with no
`transpilePackages` or plugin, and a client component keeps its own `"use client"` because files aren't bundled
together. The CSS isn't compiled: `styles.css` points the app's Tailwind at `dist/` (`@source`), so the app builds
one stylesheet with only the classes it uses and its own Tailwind version. Why this over shipping TSX source:
`kb/memory/ui-workspace-shipping-hosting.md`.

### React Compiler

`npm run build` then runs `scripts/react-compiler.mjs`: each module that starts with `"use client"` goes through
[babel-plugin-react-compiler](https://react.dev/learn/react-compiler) and replaces tsc's output, so its components and
hooks memoize their own work in every app, whether the app turns the compiler on or not. An app that does turn it on
leaves these files as they are: the compiler skips a module that already imports `react/compiler-runtime`.

- The compiled code imports `react/compiler-runtime`, which every React 19 has, so the package needs React 19 (its
  peer range already says `>=19`) and nothing more.
- Only client modules are compiled. A module without `"use client"` can render as a Server Component, where
  `react/compiler-runtime` throws (React's server build lacks the client internals it reads), or be called as a plain
  function, as Satori calls the og cards. So `Button`, `Card`, the marketing blocks without state, `og/` and the React
  Native build ship as tsc writes them.
- The compiler leaves a function it can't prove safe as written. `tests/react-compiler.test.mjs` lists the six it
  leaves today, each with its reason, and fails on a new one: rewrite the function so the compiler takes it, or add
  it to the list with why. React Doctor's scan on the PR (`.github/workflows/react-doctor.yml`, advisory) reports the
  same function as "React Compiler can't optimize this" with the rule that stops it.
- Vitest and Storybook run the same pass (`reactCompiler()` in `vitest.config.ts` and `.storybook/main.ts`), so tests
  and stories run the code that ships. The unit tests run a second time uncompiled (project `unit (uncompiled)`), as
  react.dev [advises for a library](https://react.dev/reference/react-compiler/compiling-libraries).

What it changed, measured for design#145: in an app shell of a 20-item sidebar and a 30-message list, a keystroke in
the composer re-renders 535 components instead of 617, and toggling the sidebar 2 instead of 5. The whole main entry
grows from 99.4 to 112.9 KB gzipped, `/marketing` from 30.9 to 32.9 KB, and `Button` imported alone stays at 11.4 KB.

### Tree-shaking

`dist/` keeps one module per source file, and `package.json` says only the CSS has side effects
(`"sideEffects": ["*.css"]`), so an app's bundler drops every module the app doesn't import. To keep it that way:

- In an app, import components by name. `import * as ui from "@angleos/ui"` followed by `ui[name]` keeps all of them.
- In the package, a module does nothing when it's imported: no global writes, no registration, no injected `<style>`.
  Bundlers trust `sideEffects` and would drop that work along with the module. Do it in a component or a hook.
  `tests/bundle.test.mjs` checks that a module which injects styles (sonner's) comes in only with the component that
  needs it.

### Size budgets

`tests/size.test.mjs`, part of `npm test` and so of CI, builds what a page loads from each entry point the way a Vite
or Astro app builds it (minified, gzipped at level 9, React left out), and the stylesheet an app builds (Tailwind,
`styles.css` and the neutral theme). It fails when a measure is over its budget in `size-budgets.json`:

- `@angleos/ui`, `@angleos/ui/marketing` and `@angleos/ui/docs`, each with every export loaded: the most a page can
  take from that entry.
- `Button alone`, which stays small only while tree-shaking works.
- `styles.css with the neutral theme`.

The test prints each size against its budget. A budget is the size when it was set plus 5%, rounded up to 0.5 KB. When
a change goes over, make it smaller first. If the bytes are worth it, run `npm run build` and then
`node tests/size.test.mjs --update`, commit the new `size-budgets.json`, and say in the PR what grew and why.

## UX guidelines and consumer checks

The library's brand-neutral UX guidelines live as Storybook docs pages under **Foundations** (`src/foundations/*.stories.tsx`):
**Colour**, **Type**, **Spacing**, **Motion**, **Voice and Copy**, **Errors and Empty States**, **Accessibility**,
**Layout**, **Native feel** and **Page transitions**. Each page adapts live to the active toolbar theme and the 🌙
scheme and is tested in headless Chromium with axe-core, its colour contrast under every theme. Brand-specific voice
and identity rules stay with each brand's own package (e.g. `@angleos/brand`).

Where a guideline can be checked automatically, `@angleos/ui/checks` ships Node test helpers for consumers:

```ts
import { readFileSync } from "node:fs";
import {
  assertNoViolations,
  checkThemeContrast,
  checkThemeTokens,
  runUiChecks,
} from "@angleos/ui/checks";

// Scans src/ for hard-coded colours, raw error toasts, arbitrary px scale values, control size overrides and a viewport
// that lacks what a phone's keyboard needs (keyboard-viewport, below), and warns on the advisory rules below.
assertNoViolations(runUiChecks("src", { allow: ["components/brand/", "lib/theme.ts"] }));

// Verifies a theme stylesheet defines every required token and meets WCAG AA contrast (>= 4.5:1).
const css = readFileSync("src/app/theme.css", "utf8");
assertNoViolations([...checkThemeTokens(css), ...checkThemeContrast(css)]);
```

The advisory rules read an app's `.tsx`, `.jsx` and `.astro` files and report warnings, which `assertNoViolations`
lets through. An app that has finished moving onto the layout layer can name a rule in `failOn` to make it an error.

| Rule | Flags |
|---|---|
| `raw-element` | A raw element where a component fits: `VStack`, `HStack` or `Grid` for a box, `Text` or `Heading` for copy. The document shell, SVG and rendered content (`dangerouslySetInnerHTML`, `set:html`, `prose`) are allowed. |
| `spacing-class` | Margin, padding, gap, `space-*` and flex or grid classes in a `className`. |
| `eyebrow-label` | An uppercase, tracked label directly over a heading. |
| `idle-animation` | `animate-pulse`, `animate-ping` or `animate-bounce` outside `Spinner` and `Skeleton`. |
| `gradient-text` | `bg-clip-text` over a gradient. |
| `badge-over-hero` | A `Badge` or pill as the first child of a centred `Hero`. |
| `layout-transition` | `transition-all`, or a `transition-[…]` naming width, height, an inset (`top`, `left`), margin or padding: the browser lays the page out again on every frame. Animate `translate`, `scale` and `opacity`. |
| `credential-field` | A password, username or one-time-code field with no label (`FieldLabel` `htmlFor`, a wrapping `Label` or `aria-label`), or a password field without `preset` or `autoComplete`. |

```ts
assertNoViolations(runUiChecks("src", { failOn: ["gradient-text", "idle-animation"] }));
```

In CI, `angleos-ui check` runs the same checks and prints a Markdown summary: a table of rules, then each rule's files
and lines. It exits 1 on an error, never on a warning.

```sh
npx angleos-ui check src >> "$GITHUB_STEP_SUMMARY"
npx angleos-ui check --fail-on gradient-text --allow components/legacy/ src
```

### UI coverage: `angleos-ui coverage`

`angleos-ui coverage` measures how much of an app is `@angleos/ui` and keeps it from sliding back. It reads every
`.tsx`, `.jsx` and `.astro` file under each app's root (tests, stories, `e2e/`, fixtures, build output and files marked
`@generated` aside) and puts each element in one bucket, by where its tag is imported from:

| Bucket | What |
|---|---|
| `ui` | Imported from `@angleos/ui` or a subpath (`/marketing`, `/docs`, `/ai`). In an Expo app that is the package's React Native build ([#78](https://github.com/AngleOS/design/issues/78)), under the same names. |
| `raw` | A platform element (`div`, `h1`, `motion.div`, React Native's `View` and `Text`), minus what `raw-element` allows: the document shell, SVG and rendered content. |
| `shadow` | One of the app's own components with the name of an `@angleos/ui` one (a local `Page`, `Card` or `PageHeader`), imported from the app or declared in the file. |
| `bypass` | A primitive imported from a package `@angleos/ui` wraps: `radix-ui`, `@radix-ui/*`, `cmdk`, `sonner`, `vaul`. |

Everything else isn't counted: icons, framework components (`Fragment`, `Suspense`, `next/link`), other packages and
the app's own components, whose markup counts in the files that define them. **Coverage is
`ui / (ui + raw + shadow + bypass)`**, per app and per directory, with the share of files that are all `ui` and whether
the app's `@angleos/ui` range reaches the latest release.

```sh
npx angleos-ui coverage >> "$GITHUB_STEP_SUMMARY"                 # the app in the current directory
npx angleos-ui coverage --json ui-coverage.json apps/web apps/site  # several apps; the report as JSON too
npx angleos-ui coverage --update                                    # raise the baseline after raising coverage
```

**The baseline.** Each app commits `ui-coverage.baseline.json` (`{ "coverage": 44.7 }`) in its root. A run exits 1
when an app's coverage, rounded to 0.1 point, is below it, and says when coverage has risen past it. A pull request
that raises coverage runs `--update` and commits the new number. `--update` creates or raises a baseline but never
lowers one: lowering is a hand edit to the file, with the reason in the pull request. The target is 100%.

**Exceptions.** Markup that has to stay outside `@angleos/ui` (the host node xterm, CodeMirror, MapLibre or pdf.js
mounts into, an OG image's markup, a dev catalogue) goes in `ui-coverage.exceptions.json` in the app's root, each entry
with a reason. `glob` is relative to the app's root (`**`, `*`, `?`, `{a,b}`); `tags` narrows it to those elements.
An entry that matches nothing is flagged in the summary.

```json
[
  { "glob": "src/app/dev/**", "reason": "The dev catalogue shows raw markup on purpose." },
  { "glob": "src/components/terminal/*.tsx", "tags": ["div"], "reason": "xterm mounts into a host div." }
]
```

**On a pull request**, `--base <ref>` lists the `raw`, `shadow` and `bypass` elements on the lines the branch adds
since that ref (`git diff <ref>...HEAD`, so check out with the base's history), and `--comment <file>` writes that list
as Markdown for a comment. New elements never fail the run on their own; only a drop below the baseline does.

```sh
npx angleos-ui coverage --base "origin/$GITHUB_BASE_REF" --comment ui-coverage-comment.md >> "$GITHUB_STEP_SUMMARY"
```

`--json <file>` writes the report: per app its totals, baseline and status, every directory, the 25 files with the most
`raw` elements, the exceptions with what each matched, and the new elements with `--base`. `--latest <version>` names
the newest `@angleos/ui` release when the app runs an older copy of the CLI. In code, `measureAppCoverage()`,
`classifyElements()` and `formatCoverageSummary()` from `@angleos/ui/checks` do the same.

### UI candidates: `angleos-ui candidates`

Coverage says how much is left; `angleos-ui candidates` says what to build next. It reads a
[React Doctor](https://www.npmjs.com/package/react-doctor) report and the source it points at, and ranks the repeated
JSX worth a component by the lines one shared component saves (lines × (copies − 1)). React Doctor runs as a CLI only,
never imported:

```sh
npx -y react-doctor@0.9.23 . --no-score --no-telemetry --no-supply-chain --json --json-out react-doctor.json
npx angleos-ui candidates --json ui-candidates.json react-doctor.json >> "$GITHUB_STEP_SUMMARY"
```

From `duplicate-jsx-subtree`, it keeps the families with 6+ nodes (`--min-nodes`) in 3+ copies or in 2+ files, and
puts each in one of two lists:

- **Use what `@angleos/ui` has**: the tree is one an `@angleos/ui` component already draws, so the copies should use
  it. An alert dialog with a cancel and a confirm action is `ConfirmDialog`; a bordered `bg-card` box is `Card`; a label
  over a control is `Field`; a row of a heading and an action is `PageHeader` (with an `h1`) or `SectionHeader`.
- **New components**: a proposed name, from the containers in the tree (`TableHeaderRow`, `RadioGroupFieldSet`), and
  the props: the texts, expressions and attributes the copies differ in. Leaves that share a name become a list
  (`heads`); a `.map()` callback's own parameter name isn't a difference.

A family whose file imports `react-native` is **native** (`"platform": "native"` in the JSON): React Native markup, for
the build an Expo app resolves ([React Native](#react-native)). Its recipes name what that build exports: a `View` with
a card's style (`styles.card`, or a radius with a fill or border) titled by its first `Text` is `SectionCard`. Web
recipes never name a native family. A new one is listed under **New native components**, named as a raw root is
(`Panel`, and `Action` for a `Pressable`); the native build exports only names the web build has, so it is built in
both.

From `no-high-complexity-react-function`, the components over cyclomatic or cognitive complexity 15 that have raw
elements or repeated trees inside are listed to split: their presentational part belongs in `@angleos/ui`.

The Markdown shows the top 10 of each list (`--limit`); `--json <file>` writes every family with its copies, props and
elements by coverage bucket. React Doctor's paths are relative to the directory it scanned; `--root <dir>` names it when
that isn't the report's `directory`. It exits 0 on any report and 2 when the input isn't one. In code,
`triageReactDoctor()` and `formatCandidates()` from `@angleos/ui/checks` do the same.

Runtime UX helpers exported from `@angleos/ui`:
- The keyboard engine keeps dialogs, sheets and text fields above a phone's keyboard: "Phones and the keyboard" below.
  `<VisibleViewport />` still runs it, for an app that mounted it; `visibleLayout()` is deprecated for
  `keyboardLayout()`.
- `formatUserError()` and `isNetworkError()` convert raw browser fetch rejections (`"Failed to fetch"`, `"Load failed"`)
  into plain user-facing recovery copy.

## App shell: sidebar, toasts, lists, copy and code

- `SidebarProvider` / `Sidebar` (shadcn's, with parts) dock on a wide screen and are a sheet below 768 px, swiped open
  from the left edge. On iOS with a page to go back to (Safari, any other iOS browser, the Home Screen app), the
  24 px at the edge belong to the back swipe, and the sheet opens from 24 to 48 px in instead, so it never shows
  behind the back transition. Android's gesture navigation wins at the edge too and no page can stop it, so the swipe
  gives way there: the sheet goes back to how it was. In an app shell's chat or inbox, `swipe="anywhere"` opens it too
  with a pan to the right from anywhere in the main column, within 30° of level (not on a page people read). The pan
  stays the page's when it starts in a field, a slider, a code block or table that scrolls sideways, or anything marked
  `data-sidebar-swipe-area="false"` (a carousel, a row that swipes to delete), and when text is selected, the finger
  rested first or the page is pinch-zoomed. Mark a list that scrolls on its own inside `SidebarInset` with
  `data-sidebar-swipe-area`: the column's `touch-action: pan-y` keeps iOS 26 Safari's back swipe from the middle of the
  page off the pan, and a scroll container starts `touch-action` afresh.
  Collapsed, the sidebar peeks back on the pointer at the window's edge or focus inside it; `SidebarRail` resizes it by
  drag or arrow keys. Its open state is the `sidebar_state` cookie (`SIDEBAR_COOKIE_NAME`; read it on the server with
  `sidebarDefaultFromCookie` into `defaultOpen`, or pass `"from-lg"` to dock it only from 1024 px), and its width is
  `localStorage[SIDEBAR_WIDTH_STORAGE_KEY]`. To show a stored width from the first paint, put `sidebarWidthScript` in an
  inline `<script>` in `<head>`. `collapsible="icon"` collapses it to a 3rem rail of icons that clips whatever is wider:
  put a header's name in a `SidebarMenuButton` (`size="lg"`, after a mark) so it hides behind the mark, as the menu's
  labels do; plain text there is cut at the rail's edge.
- `<Toaster />` once in the root layout and `toast()` anywhere, both from `@angleos/ui`: `toast("Saved")`,
  `toast.success`, `.error`, `.info`, `.warning`, `.loading`, `toast.promise(work, { loading, success, error })` and
  `toast.dismiss(id?)`, with sonner's options (`id` updates a toast in place, `description`, `action`, `cancel`,
  `duration: Infinity`). The region is a `popover="manual"` in the top layer, shown again for each new toast, so a toast
  sits above an open dialog or menu. Toasts stack in a deck of 3 that opens on hover, tap or focus, pause while it is
  open, and swipe away sideways or toward the screen edge; Alt+T moves focus to them and Escape returns it. Each is
  read once in a polite status. Its CSS is in `styles.css` and it writes no `<style>` element, so it works under a CSP
  without `'unsafe-inline'` styles. At the bottom right, or at the top on a phone below a 4rem top bar: set
  `--toaster-top` for another height. Coming from 0.21 (sonner): import `toast` from `@angleos/ui` in place of
  `sonner`, and drop `theme`, `position` and `offset` from `<Toaster>`, which follows the `.dark` class through the
  theme's tokens.
- `ItemGroup` / `Item` (shadcn's) for any list of things: an `Item` with `href` is a link from edge to edge, named by its
  `ItemTitle`, and its `ItemActions` stay buttons. The link is an `<a>`; pass `linkComponent={Link}` for Next's.
- `BottomSheet` is what a phone shows instead of a popover or menu. It follows a drag down its header, and down its
  body once the body is scrolled to the top; past its top it stretches with resistance, and on release it goes where
  the finger's speed would carry it in 200 ms: the nearest detent, or closed once that is 80 px past the lowest. By
  default it rests at its content's height. `detents={["medium", "large"]}` rests it at half the visible height and
  lets it drag up to 85% (`"fit"` is the content's height); it opens at the first listed or at `defaultDetent`, and
  `onDetentChange` hears where it settles. Focusing a text field raises it to its tallest detent. Dragging up the body
  raises the sheet until it is at its tallest, then scrolls. `bodyDrag={false}` leaves the body to scrolling and the
  header to dragging, and `data-sheet-no-drag` does the same for one element inside (a slider, a horizontal list).
  Under reduced motion it moves to a detent at once.
- `CopyButton` (an icon named in a tooltip, or `variant="labelled"`), over `useCopy` and `writeText`, which fall back to
  the copy command where `navigator.clipboard` is missing or refuses. When even that fails, the button shows an alert
  icon, a labelled one reads "Couldn't copy", and a status says so; `onFailed` can show the text to copy by hand. It
  imports no toast library, so a page under a CSP without `'unsafe-inline'` styles can use it.
- `CodeBlock` shows code with a copy button, a wrap toggle, line numbers from 10 lines, an optional fold, and diff
  `signs`. It's plain text at once and coloured from the `--code-*` tokens once Shiki (imported on first use) has
  tokenised it.
- `highlight(code, language)` and `grammarName(language)` (with the `Token` type) expose the same Shiki tokeniser for
  code outside `CodeBlock`, such as diffs or file previews: `highlight()` resolves to `Token[][]` (lines of
  `{ content, style }` spans coloured with the `--code-*` tokens) or `null` when the language has no grammar. Shiki and
  each grammar load lazily on the first call, so importing them adds no Shiki code to the initial bundle.
- `CodeLine` is one line to copy, such as an install command, in `CodeBlock`'s box. It never loads Shiki, so a page that
  shows only a command keeps the grammars out of its build.

The site's own `button`, `card` and `tabs` (apps/site) are older copies of these: `card` is the same, and `Button` and
`Tabs` here keep every variant and size it uses (`variant="outline"`, `size="lg"`), so it can import them as they are.

## Chat: composer, command and AI

In `@angleos/ui`, for any app:

- `Composer` is a box to write a message in, sent with Enter or its `ComposerSubmit`: a chat's composer, a comment box,
  a one-line reply. Its parts go in order: `ComposerBanner`, `ComposerAttachments`, `ComposerActions side="start"`,
  `ComposerInput`, `ComposerActions side="end"`. `layout="responsive"` (the default, a chat's) is one row on a phone
  until the text wraps, and from `md` the text is a row of its own above the actions; `stacked` (a comment box) puts
  the text above them at every width, and `inline` keeps one row until it wraps. Enter sends (`submitOn="mod-enter"`
  for ⌘/Ctrl+Enter); `onFiles` takes files pasted or dropped. `onSubmit` returning a promise keeps the text, and the
  submit button waiting, until it settles, and empties the box only if it resolves `true`.
  `ComposerSubmit` turns into Stop while `busy`, as one button, so the focus stays on it. The ref reaches the text box
  (`focus()`, `value`); `useComposer()` gives a part the text and whether it can be sent.
- `Command` (cmdk) adds `commandFilter` (rows whose value is an id match by their `keywords`), `CommandLoading` and
  `CommandError` (a server search on its way, or failed with a retry), `useCommandPages` with `CommandBreadcrumb`
  (pages opened in place; Backspace in the empty search goes back), `CommandFooter` (the keys, shown only with a
  mouse) and `CommandPopover` (anchored to its trigger from `md`, a bottom sheet on a phone that keeps the keyboard
  down until the search box is tapped).
- `CommandPaletteProvider` once at the root opens the app's palette with ⌘K (Ctrl+K off a Mac); each page adds its
  commands while it is mounted with `usePaletteCommands`, and `CommandPaletteGroups` renders them in the app's
  `CommandDialog`.

In `@angleos/ui/ai`:

- `AIComposer` is the `Composer` for a chat: files (a "+" button, paste or drop, shown as `Attachment` chips), "/"
  `commands` and "@" `mentions` in a `Command` list over the text, Stop while `streaming`, a voice button while the
  box is empty, a `tools` menu, and slots for the `model`, `context` and a `banner`. `attachments.filter` and
  `attachments.accept` filter what is picked, pasted or dropped; `attachments.hidden` keeps files out of view and out
  of the message until shown again; `attachments.onAdd(file, signal, progress)` is the app's upload: its chip shows it
  uploading (with `progress({ value, label })` if it reports one) and Send waits until it settles, a rejection marks
  the chip with a retry, and the message sends what it resolved. Progress reported after `onAdd` resolves shows the
  file still being processed (Send can go meanwhile; `{ done: true }` clears it and `{ error }` holds Send until
  retried or removed); `onRemove(prepared)` is told of an upload the user took off (not on retry), and
  `onRefuse(files, reason)` of files it would not take. `mentions` takes groups too, each under its heading and
  optional `description`, its items given or read by `load()` each time "@" opens (a spinner until then, and a retry
  if it fails). `queue.onAdd` takes a message sent while a reply streams, and `queue.list` shows what waits. `pastes`
  turns a long paste into a chip (`PastedTextChips`) the message sends in `pastes`, with `onPastesChange` reporting
  changes for drafts. The app's own controls go in `plus` (instead of the "+"), `active` (`ActiveTools`: chips of what
  is on), `actions` (its own row on a phone) and `trailing` (beside Send, as `DictateButton`); the ref adds
  `addFiles`, `attach` and `setPastes`.
- `MessageScrollerProvider` / `MessageScroller` / `MessageScrollerViewport` / `MessageScrollerContent` /
  `MessageScrollerItem` / `MessageScrollerButton` (shadcn's `@shadcn/react` primitive) hold a conversation's scroll:
  they follow a streaming reply, stop following when the reader scrolls up, and scroll a sent message
  (`scrollAnchor`) to the top. Give the viewport an `aria-label`. By default, `MessageScroller` fades whichever top or
  bottom edge still has content (`fadeEdges={false}` turns it off; set `--scroller-surface` on a custom ground) using
  frame overlays driven by the primitive's `data-scrollable` attribute—never a scroll-driven animation mask on the
  viewport—and `MessageScrollerViewport` hides its scrollbar thumb and track while auto-scrolling while keeping
  `scrollbar-gutter: stable` (`hideScrollbarWhileFollowing={false}` keeps it visible).
- `Attachment` and `AttachmentGroup` render file chips and thumbnails; `AttachmentGroup` scrolls sideways and fades
  whichever inline edge can still scroll (`fadeEdges={false}` turns it off).
- `Message` and `Bubble` (with their groups, headers, footers and reactions) lay out who said what.
- `StreamingMarkdown` renders a reply as it streams (Streamdown): fenced code is a `CodeBlock`, links open in a new
  tab, an image shows as a link to it, and raw HTML shows as text. Its type comes from the theme's tokens.
- A model's work: `ToolCall` (a tool's input, output and state; pass `stateLabel={null}` on `ToolCallHeader` when
  `title` already names the failure), `Reasoning` and `ChainOfThought`, `Task`, `Plan`, `Queue`, `Confirmation` (a tool
  waiting on the user's approval), `Sources` and `InlineCitation`.
- Around the composer: `ModelPicker` (a searchable list of models in a `CommandPopover`), `Suggestions`, and
  `Context` (the context window used, from `tokensOfWindow` and `percentUsed`).

## Forms: fields that autofill

Give an `Input` (or an `InputGroupInput`) a `preset` that says what it holds, and it sets the type, the `autocomplete`
token, the keyboard and the capitalisation that browsers, password managers and the iOS and Android keyboards read
before they offer a saved value. `inputPresets` has the same table for a field that isn't an `Input`.

| `preset` | Sets |
|---|---|
| `email` | `type="email"`, `autocomplete="email"`, no capitals, autocorrect or spellcheck |
| `username` | `type="text"`, `autocomplete="username"`, no capitals, autocorrect or spellcheck |
| `current-password` | `type="password"`, `autocomplete="current-password"`: a sign-in |
| `new-password` | `type="password"`, `autocomplete="new-password"`: a sign-up, a reset, and its "confirm" field |
| `one-time-code` | `type="text"`, `inputmode="numeric"`, `autocomplete="one-time-code"`: text, so a leading 0 stays |
| `tel` | `type="tel"`, `autocomplete="tel"` |
| `name` | `type="text"`, `autocomplete="name"`, capital initials, no autocorrect or spellcheck |
| `street-address` | `type="text"`, `autocomplete="street-address"`, capital initials |
| `postal-code` | `type="text"`, `autocomplete="postal-code"`, capitals, no autocorrect or spellcheck (SW1A 1AA has letters) |

A prop given beside a preset wins: a sign-in that takes an email address is `preset="email" autoComplete="username"`.
An `Input` without a preset renders what it did before.

```tsx
<form action="/sign-in" method="post">
  <Field>
    <FieldLabel htmlFor="email">Email</FieldLabel>
    <Input id="email" name="email" preset="email" autoComplete="username" />
  </Field>
  <Field>
    <FieldLabel htmlFor="password">Password</FieldLabel>
    <Input id="password" name="password" preset="current-password" />
  </Field>
  <Button type="submit">Sign in</Button>
</form>
```

Autofill also needs what a preset can't set (MDN, `autocomplete`): a `name` or `id` on the field, a `<form>` around
it and a submit button in that form. A preset never sets `name` or `id`, so a form posts the same fields with or
without one, and it renders on the server, so the attributes are there before the page hydrates. Label every field
with a `FieldLabel` (`htmlFor` its `id`); a placeholder is no label. Ask for a code in one field, not one box per digit:
the keyboard fills one field. iOS offers a code from Messages (and from Apple Mail, iOS 17 on) above the keyboard; Chrome on
Android fills one through the WebOTP API (`navigator.credentials.get({ otp })`) when the text message's last line is
`@your.host #123456` (Chrome for Developers, *SMS OTP form*).

The `credential-field` check (below) warns on a password, username or code field with no label, and on a password
field that doesn't say whether it is the current password or a new one.

## Pages: the frame, headers, sections and empty states

Compose a page from these instead of `<main>`, `<header>` and `<section>` with their own margins, so every page has the
same gutters, widths and rhythm.

- `ShellProvider` once at the app's root tells them what no page should pass: `linkComponent` (Next's `Link`), `mark`
  (the brand's mark, for the empty states), `path` (the current path, for SectionNav), and optionally `linkPending` (a
  link's pending dot) and `pageBadge` (a badge after a section page's label). Without it, links are `<a>`, the empty
  states draw no mark and SectionNav marks no page current.
- `PageColumn` is the column beside the sidebar that pages render in: the gutters (16 px on a phone, 24 px from md, each
  at least the safe area's inset) and the `@container/main` the pages' container queries measure. Put it in
  `SidebarInset`, which is the `main` landmark. `useMainColumnAtLeast(rem)` says whether it is that wide, for what a
  container query can't decide (which slot a node renders in); a frame of its own gives its column `id={MAIN_COLUMN_ID}`.
- `Page` sets a page's width (`slim`, `narrow` by default, `reading`, `wide`, `full`; `pageWidths` has their classes)
  and the space between its blocks. `layout="center"` is a screen of its own with one thing in the middle (a sign-in
  card); `layout="document"` is a screen of its own read top to bottom (a legal page, a shared chat). Both render the
  `main` landmark and keep clear of the safe area, so use them outside the sidebar's frame.
- `PageHeader` is the page's `h1` with its `description`, `meta`, `actions` and `menu`. `back` puts a `BackLink` above
  it (sticky on a phone); `area` names the area the page is in instead; `size="compact"` is one row for a full-height
  tool. The sidebar's button sits beside it on a phone or with the sidebar closed (`WithSidebarTrigger`).
- `SectionCard` and `SectionHeader` are a page's `h2` sections, in a card or not; `GroupLabel` titles a group in one. Pass `headingRef` to `SectionCard` to focus its heading programmatically (from a URL hash or after an action): it adds `tabIndex={-1}` on web so the heading takes focus without becoming a tab stop.
- `SectionFrame` is an area with its own nav, as settings: `SectionNav` is a rail beside the page where the column has
  room and a button opening a sheet elsewhere, and `AreaHeader` titles the page from the area's groups.
- `EmptyState` is a page with nothing in it yet (`mark` puts the app's mark above its title); `EmptyNote` is an empty
  list inside a page, or `variant="search"` for a search that found nothing. Both take one `action`, a link or a button.
- `PageSkeleton` stands in for a whole page while it loads (a `loading.tsx`); `ListSkeleton`, `TableSkeleton`,
  `GridSkeleton`, `SettingsSkeleton` and `TranscriptSkeleton` for its parts. Each is one `status` for screen readers.
- Utilities: `p-safe-4` (padding at least the safe area's inset on every side) and `sidebar-room` (room for the
  sidebar's floating button at the top left).

## Layout: stacks, grid and text on one spacing scale

Lay a page out with props, not classes. Each gap and padding is a step of one spacing scale, a 4 px grid set in
`styles.css`:

| `none` | `2xs` | `xs` | `sm` | `md` | `lg` | `xl` | `2xl` | `3xl` |
|---|---|---|---|---|---|---|---|---|
| 0 | 4 px | 8 px | 12 px | 16 px | 24 px | 32 px | 48 px | 64 px |

A theme sets colour, type and radius but never `--space-*` (`checkThemeTokens` flags a theme that does), so a
client's themed app keeps the same rhythm as ours. `space` exports the scale.

```tsx
<VStack as="section" gap={{ base: "md", md: "lg" }}>
  <Heading>Plan</Heading>
  <HStack gap="sm">
    <Text variant="headline">Pro</Text>
    <Spacer />
    <Button variant="outline">Change plan</Button>
  </HStack>
  <Text tone="muted">Renews January 4</Text>
</VStack>
```

- `VStack` and `HStack` take `gap`, `padding`, `paddingX`, `paddingY`, `align`, `justify` and `as`. `Stack` adds
  `direction`, `Wrap` is an `HStack` that wraps, and `Spacer` pushes what follows to the far end.
- `Grid` takes `columns` (1 to 12), `gap`, `align` and `justify`.
- Any of these props can be responsive: `{ base: "sm", md: "lg" }`, from `base` (0) up through `sm`, `md`, `lg`, `xl`.
- `Text` is copy at one of six sizes: `title` (a page's h1), `headline`, `body` (the default), `callout`, `footnote`
  and `caption`. Its `tone` is `muted`, `danger` or `success`, and `truncate` cuts it to one line.
- `Heading` takes its level from where it sits: `h2` on its own, `HeadingLevelProvider` sets it for what's inside, and
  each provider nested in another is one level lower, down to `h6`. `variant` sets its size apart from its level.
- All but `Heading` are server components with fixed class names, so they work in a Next server component and in
  static Astro, and Tailwind finds every class in `dist/`. `Heading` is a client component because it reads context.
- A `className` still overrides a prop (`cn` merges them). Use one for a value off the scale, and say why.

A page puts the two together: the page shell sets the width, gutters and headings, and the stacks lay out what's in
each section.

```tsx
<Page>
  <PageHeader title="Billing" description="Your plan and invoices." />
  <SectionCard title="Plan">
    <VStack gap="md">
      <HStack gap="sm">
        <Text variant="headline">Pro</Text>
        <Spacer />
        <Button variant="outline">Change plan</Button>
      </HStack>
      <Text tone="muted">Renews January 4</Text>
    </VStack>
  </SectionCard>
</Page>
```

`PageHeader`'s h1 and `SectionCard`'s h2 don't set the heading context, so a `Heading` inside a titled `SectionCard`
takes `level={3}`.

### React Native

An Expo app imports the same layout layer from `@angleos/ui`: Metro resolves the package's `react-native` export
condition to a build on `View`, `Text`, `ScrollView` and `react-native-safe-area-context`'s `SafeAreaView`. `Page`,
`Stack`, `VStack`, `HStack`, `Wrap`, `Spacer`, `Grid`, `Text`, `Heading`, `HeadingLevelProvider`, `SectionCard` and
`EmptyState` take the web build's props (`src/layout-props.ts`), less `as` and `className`, plus their host's (a
`View`'s `style`, a `Text`'s `numberOfLines`). The rest of the library is web only. It ships from 0.17.0:
0.16.0 was published without it, and 0.16.1 was never published.

```tsx
import { themes } from "@angleos/brand";
import { Page, SectionCard, ShellProvider, Text, ThemeProvider, VStack } from "@angleos/ui";
import { router } from "expo-router";

<ThemeProvider theme={themes.night}>
  <ShellProvider navigate={(href) => router.push(href)}>
    <Page>
      <SectionCard title="Voice" description="How replies sound.">
        <VStack gap="sm">
          <Text>Read replies aloud</Text>
        </VStack>
      </SectionCard>
    </Page>
  </ShellProvider>
</ThemeProvider>;
```

- React Native has no CSS custom properties, so the app hands its theme to `ThemeProvider` as JS values: the
  theming contract's colours by token, and `radius` in points (10 unless set). There is no default theme; a layout
  component outside a `ThemeProvider` throws.
- The spacing scale is in points (`space.md` is 16), and responsive props resolve at the window's width against
  Tailwind's breakpoints (`breakpointWidths`), again when it changes.
- `Page` scrolls, and keeps a `center` or `document` page clear of the notch and the home indicator; a `column` page
  sits between the app's header and tab bar, which keep them clear. The app wraps its root in `SafeAreaProvider`.
- `ShellProvider` takes `mark` and `navigate`: an empty state's `href` action goes through `navigate`, or opens with
  `Linking` without it.
- `Heading` has the heading role; React Native has no heading levels, so the level sets the size alone.
- The types need `"customConditions": ["react-native"]` in the app's `tsconfig.json`.

### Moving an app over: `angleos-ui codemod layout`

The codemod rewrites an app's hand-written flex and grid boxes as layout components, and its `@/components/shell/*`
imports as imports from `@angleos/ui`. Run it with `--dry-run` first: it prints a Markdown report of what it would
change and writes nothing.

```sh
npx angleos-ui codemod layout --dry-run src/app src/components
```

| Before | After |
|---|---|
| `<div className="flex flex-col gap-4">` | `<VStack gap="md">` |
| `<div className="flex items-center gap-2">` | `<HStack gap="xs" align="center">` |
| `<div className="grid gap-6">` | `<VStack gap="lg">` |
| `<section className="grid grid-cols-1 md:grid-cols-3 gap-6">` | `<Grid as="section" columns={{ base: 1, md: 3 }} gap="lg">` |

- Spacing steps map 1→`2xs`, 2→`xs`, 3→`sm`, 4→`md`, 6→`lg`, 8→`xl`, 12→`2xl` and 16→`3xl`. A value off the
  scale (`gap-5`, `p-[10px]`) moves to the nearest step, the larger on a tie, and the report lists each one.
- A row that didn't say how to align its children gets `align="stretch"`, since `HStack` centres them by default.
- Classes with no prop (`border`, `min-w-0`) stay in `className`.
- It leaves a box alone, and lists it, when no prop fits: a `className` built at runtime, `inline-flex`, `gap-x-*`,
  a display or alignment that changes at a breakpoint, a hover or other variant on a layout class, or a component of
  the same name already in the file.
- A shell import moves only when `@angleos/ui` exports every name in it. New names join an existing `@angleos/ui`
  import.
- `@angleos/ui/codemod` exports the same steps (`transformLayout`, `runLayoutCodemod`, `formatCodemodReport`) for a
  script of your own.

## Phones and the keyboard

A phone's keyboard covers the bottom of the page differently in each browser. iOS Safari, in a tab or an installed web
app, keeps the page, `position: fixed` and `100dvh` at full height and pans the visible part to the caret. Android
Chrome shrinks the window. The keyboard engine (`src/lib/keyboard.ts`) measures it and publishes it on `<html>`, once
per animation frame:

| Variable | What it is |
|---|---|
| `--visible-height` | The visible viewport's height: what the keyboard and the browser's bars leave. |
| `--visible-top` | How far Safari has panned the visible part down the page. |
| `--keyboard-inset` | How far the keyboard reaches up from the page's bottom; 0 on Android Chrome, whose window shrinks. |
| `--sheet-safe-bottom` | The home indicator's inset, or 0 while the keyboard covers it. |

It counts a keyboard only while a text field has focus, so a collapsing toolbar never reads as one, and
`data-keyboard="open"` is on `<html>` while it is up. In Chromium, a page that sets
`navigator.virtualKeyboard.overlaysContent` gets the keyboard's own size from the browser.

Every `Input`, `Textarea`, `ComposerInput` (and so `AIComposer`), `SearchInput`, `Dialog`, `AlertDialog`, `Sheet`,
`BottomSheet` and `CommandDialog` starts the engine while it is on the page, and it stops when the last one goes. With it:

- A dialog stays centred in what the keyboard leaves, and a bottom sheet rides on top of the keyboard, both moving with
  it on a 250 ms curve close to iOS's own (`keyboard-follow`, `--keyboard-duration`, `--keyboard-ease`). Reduced
  motion makes the move instant.
- The focused field is scrolled into view once the keyboard is up, 16 px clear of it, and the page is never scrolled
  back. A touch or a scroll wheel cancels it.
- `useIsPhone()` reads the screen's size, so a `ResponsiveDialog` stays a sheet when Android's window shrinks for the
  keyboard.

### What the app sets

The page's viewport needs `viewport-fit=cover`, for the home indicator's inset, and
`interactive-widget=resizes-content`, so Android Chrome shrinks the window rather than covering the page. In Next.js:

```ts
// app/layout.tsx
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
```

Elsewhere, the same in the meta tag:
`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">`.
The `keyboard-viewport` check (`runUiChecks`, `angleos-ui check`) fails a Next `viewport` export or a viewport
`<meta>` that lacks either.

Text fields are 16 px on a touch screen: under that, iOS zooms the page in when one takes focus. Give each field the
keyboard it needs: `type="email"` or `inputMode="email"`, `inputMode="numeric"` for a code, `autoComplete` for what
the browser can fill, and `enterKeyHint` (`"send"`, `"search"`, `"done"`) for the return key's label.

### A screen with its footer on the keyboard: `KeyboardFrame`

A chat with its composer, a reply box, or a form with its action bar:

```tsx
<KeyboardFrame>
  <header>…</header>
  <KeyboardFrameBody role="log" aria-label="Messages">…</KeyboardFrameBody>
  <KeyboardFrameFooter>
    <div className="p-2">
      <Composer onSubmit={send}>
        <ComposerInput placeholder="Write a message" />
        <ComposerActions side="end">
          <ComposerSubmit />
        </ComposerActions>
      </Composer>
    </div>
  </KeyboardFrameFooter>
</KeyboardFrame>
```

It fills what the keyboard leaves and follows Safari's pan, so the header stays in view, the footer sits on the
keyboard without dipping under it as Safari pans, and a reader at the end of the body stays at the end when the
keyboard opens, the composer grows, or a message arrives. `ComposerInput` sets `enterKeyHint="enter"` to match touch
Enter inserting a newline, grows up to 40% of `--visible-height` (falling back to an animation-frame resize where the
browser lacks CSS `field-sizing: content`), and keeps the caret in view as it grows; `AIComposer` inherits all of it.
Tapping `ComposerSubmit` while typing keeps focus in the box so a phone's keyboard stays up.

### In your own components

`useKeyboard()` returns `{ open, inset, visibleHeight, visibleTop }` and runs the engine while mounted;
`useKeyboardEngine()` only runs it, for a component that reads the CSS variables. Outside React, `startKeyboard()`
returns its stop function and `subscribeKeyboard()` / `keyboardSnapshot()` read it. Lift a fixed footer by
`--keyboard-inset` with `keyboard-follow`; follow `--visible-top` without a transition, since Safari pans frame by
frame.

To try it on a phone, open Storybook's **Foundations/Keyboard** pages and **Components/KeyboardFrame**: a readout at
the top shows what the browser reports and what the engine publishes. `npm run test:mobile` plays them on an emulated
iPhone and Pixel (after `npm run build-storybook`); CI runs it on every pull request.

## Marketing: screenshots at the width the screen needs

`Screenshot` (`@angleos/ui/marketing`) is a `<picture>` of a product capture: AVIF with a WebP fallback, a phone
capture below `mobileMedia` (640 px by default), and the capture's `width` and `height` on every `<source>` and the
`<img>`, so its box is reserved before it loads (CLS 0). `screenSources(basePath, name, options)` names the files as
the capture scripts write them.

- **One file a device** (the default): `<name>.desktop.avif` and `.webp`, `<name>.mobile.avif` and `.webp`.
- **Several widths:** `screenSources("/screens", "home", { widths: [640, 960, 1440] })` names
  `home.desktop.<width>.avif` and `.webp` at each width and lists them in `srcset` with `w` descriptors. The browser
  loads the narrowest that covers `sizes` at the screen's density: on a 768 px tablet at 1x, the 960 px file instead
  of the 1440 px one. A source of your own takes `variants: [{ width, src, avif? }]` the same way.
- **`sizes`** defaults to the full viewport, and 15rem below `mobileMedia` when there is a phone capture. In a
  narrower column, pass the width it shows at (`sizes="(min-width: 1024px) 560px, 100vw"`), or a desktop loads the
  1440 px file into a 560 px column and Lighthouse counts the difference as wasted.
- **`priority`** loads the image eagerly with `fetchpriority="high"`. Give it to the page's LCP image (the largest
  one above the fold) and no other: two high-priority images compete for the same bandwidth.
- **Hashed names:** the capture script can write each file under a name with a hash of its bytes
  (`home.desktop.960.3f9a1c2e.avif`) and a manifest from each conventional name to the written one. Pass it as
  `screenSources("/screens", "home", { widths, manifest })`; a file missing from it throws, so a stale manifest fails
  the build instead of a page. A hashed file never changes under its name, so serve the directory with
  `Cache-Control: public, max-age=31536000, immutable` (on Cloudflare static assets, a `_headers` file:
  `/screens/*` then `  Cache-Control: public, max-age=31536000, immutable`; in Next.js `headers()`, a rule on
  `source: "/screens/:path*"` with the same header).

A capture script, after Playwright's PNG (`capture` below) and with [sharp](https://sharp.pixelplumbing.com):

```js
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const WIDTHS = [640, 960, 1440];
// A new capture gets new hashes: start empty, so the old files don't pile up.
rmSync("public/screens", { recursive: true, force: true });
mkdirSync("public/screens", { recursive: true });
const manifest = {};
const write = async (image, name) => {
  const bytes = await image.toBuffer();
  const hashed = name.replace(/\.(\w+)$/, `.${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.$1`);
  writeFileSync(`public/screens/${hashed}`, bytes);
  manifest[name] = hashed;
};
for (const width of WIDTHS) {
  await write(sharp(capture.desktop).resize({ width }).avif({ quality: 60, effort: 6 }), `home.desktop.${width}.avif`);
  await write(sharp(capture.desktop).resize({ width }).webp({ quality: 80, effort: 6 }), `home.desktop.${width}.webp`);
}
await write(sharp(capture.mobile).avif({ quality: 60, effort: 6 }), "home.mobile.avif");
await write(sharp(capture.mobile).webp({ quality: 80, effort: 6 }), "home.mobile.webp");
writeFileSync("public/screens/manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
```

Storybook's **Marketing/Screenshot/Responsive** shows the widths on a 768 px viewport, each file labelled with its
width.

## Email: the components as email

`@angleos/ui/recipes` exports the class recipes the components are styled with (`buttonVariants`, `textVariants`,
`alertVariants`, `linkVariants`, `separatorVariants`, `badgeVariants`, and `cardVariants` with one for each part of a
card) in a module with no DOM or React. `@angleos/ui/email` renders the same recipes for React Email (`react-email`):
`EmailDocument`, `Logo`, `Heading`, `Text`, `Button`, `Link`, `Code`, `Callout`, `Badge`, `Card` (with `CardHeader`,
`CardTitle`, `CardDescription` and `CardContent`), `Divider`, `EmailSection` and `Footer`, with the web components'
names and props, and `Image`. A change to a variant reaches the web component and its email together.
[`@angleos/email`](../email/README.md) builds Angle's emails from them.

`Image` is a picture in the body: https PNG or JPEG with `width`, `height` and `alt`, narrowing on a phone, linked
with `href`, and left out of the plain text.

`KeyValue` has no web component: it sets out `rows` of `{ label, value, detail?, strong? }` as two columns, a receipt's
lines or a security alert's device and place, in `Text`'s styles. `align="right"` puts the values flush right, for amounts.
Its table is marked as data for the plain text, which keeps the columns.

```tsx
import { Button, EmailDocument, Heading, Text } from "@angleos/ui/email";

<EmailDocument tokens={tokens} title="Sign in" preview="The link works once, for 10 minutes." lang="en">
  <Heading>Sign in</Heading>
  <Text tone="muted">This link signs you in as ada@example.com.</Text>
  <Button href={url}>Sign in</Button>
</EmailDocument>;
```

`tokens` (`EmailTokens`) is the theme as literal values: `light` and `dark` colours as `#RRGGBB` for each name in
`emailColors`, `fontSans`, `fontMono`, an optional `fontFaceCss` and `radius`. Like the rest of the package, nothing
here names a brand. Each component resolves its recipe's classes to inline styles with React Email's Tailwind compiler
(`createEmailStyles`) and draws its layout with tables, at 16 px body text and a 44 px button. Dark mode is a
`prefers-color-scheme` block plus Outlook's `[data-ogsc]` rules, and classic Outlook gets a VML button.

Email leaves out a class it can't carry or has no use for, by rule and never per component: `src/email/filter.ts`
lists each rule with its reason. It drops `hover:`, `focus:`, `aria-*`, `dark:`, `has-*` and pseudo-element variants,
transitions, positioning, and flex and grid (Outlook and Gmail's apps ignore them). A `data-[name=value]:` variant
applies when the component sets that data, as `Card size="sm"` does. A few classes become what the clients can draw:
a `ring` is a border, since classic Outlook and Gmail's apps draw no box-shadow; a transparent border is padding of
its width, since classic Outlook draws it black; and a unitless line-height is pixels. A part reads the variables its
component sets, as a card's header reads `--card-spacing`. Every other class must resolve to
literal values of the properties in `emailProperties`: no `var()`, `calc()` or `color-mix()` survives, and a `/alpha`
colour is mixed with the background into a solid one.

`tests/email.test.mjs` is the guardrail. It renders every variant of every recipe through the email path and fails
on a class that neither resolves nor is on the filter list, and on a colour, type size, radius, spacing or font that
isn't the theme token's value, in light and in dark. A new variant with a utility email can't handle fails there,
in `npm test`, before it ships.

Storybook's Email section shows each component and each `@angleos/email` template as sent ([Storybook:
Email](#storybook-email)).

## Agents: llms.txt, ARD and WebMCP

`@angleos/ui/agent` builds the files and tools Lighthouse 13.9's Agentic Browsing category audits (`llms-txt`,
`ard-schema`, `webmcp-form-coverage`, `webmcp-registered-tools`, `webmcp-schema-validity`). Each builder checks its
output the way the audit does and throws `AgentFileError` (with `.problems`) instead of returning a file that would
fail. anglehq.net hand-wrote the same three (AngleOS/website#80, [website#83](https://github.com/AngleOS/website/pull/83));
this is that work as a library, so the next site calls it from its build.

```ts
import { writeAgentFiles } from "@angleos/ui/agent/build";

await writeAgentFiles("dist", {
  llms: {
    name: "Example Co",
    summary: "Example Co builds booking software for dental clinics in Ohio.",
    baseUrl: "https://example.com",
    sections: [{ title: "Product", links: [{ title: "Booking", url: "/booking", description: "Online booking." }] }],
    optional: [{ title: "Full text", url: "/llms-full.txt" }],
  },
  llmsFull: { name: "Example Co", summary: "…", url: "/", baseUrl: "https://example.com", sections: [{ title: "Booking", body: "…" }] },
  ard: {
    publisher: "example.com",
    baseUrl: "https://example.com",
    entries: [
      { name: "website", kind: "prices", displayName: "Example Co prices", type: "application/pdf", url: "/prices.pdf",
        representativeQueries: ["Example Co pricing", "How much does dental booking software cost?"] },
    ],
  },
});
```

- `buildLlmsTxt()` writes llmstxt.org's format: the H1, the summary as a blockquote, `details` paragraphs, an H2 per
  section of links, and `optional` last as `## Optional`. `buildLlmsFullTxt()` writes the site's text under the same
  H1, with nested `sections` as H3 and below. Relative URLs resolve against `baseUrl`; give one, since the file is read
  off-site.
- `checkLlmsTxt(text | { body, status, contentType })` returns the audit's complaints about a served file: a 4xx
  (which the audit reads as no llms.txt), a 5xx or 429, an HTML fallback page, no H1, no `[text](url)` link, under 50
  characters. `assertLlmsTxt()` throws them.
- `buildArdManifest({ publisher, entries })` writes an [ARD v0.91](https://agenticresourcediscovery.org) manifest,
  with `specVersion: ARD_SPEC_VERSION` (`"0.91"`; Lighthouse 13.9 warns without it). An entry's `name` and `kind` make its identifier, `urn:air:<publisher>:<name>[:<kind>]`; it has exactly one of
  `url` or `data`, and two to five `representativeQueries` (fewer is the audit's warning, which scores 0.9).
  `checkArdManifest()` returns `{ errors, warnings }` for a manifest from anywhere, and still rejects a non-URN
  identifier, a missing `displayName`, a relative `url`, a bad `updatedAt` and a singular `trustManifest`, which
  Lighthouse 13.9 only warns about or accepts; `serializeArdManifest()` is the
  file's text.
- Point pages at the manifest with `ardLinkTag()` (a `<link rel="ard">` string, for Astro's `set:html` or a template)
  or `<link {...ardLinkProps()} />` in React, the `Link` header (`agentHeaderRules({ linkHeader: true })`), or
  `ardAgentmapLine(url)` in robots.txt. The audit finds `/.well-known/ard.json` without any of them, too.
- In a server route instead of files: `agentFiles(config)` returns each file's `path`, `body` and `headers`.

### Serving them

llms.txt goes out as `text/plain; charset=utf-8` and ard.json as `application/json` with
`Access-Control-Allow-Origin: *`, since agents read it from other origins. `agentHeaderRules()` lists those rules;
format them for the host:

```ts
import { appendFile } from "node:fs/promises";
import { agentHeaderRules, headersFile, nextHeaders } from "@angleos/ui/agent";

// A static host that reads a _headers file: append it to yours.
await appendFile("dist/_headers", "\n" + headersFile());

// Next.js (next.config.ts): files under public/, from a prebuild script that calls writeAgentFiles("public", …).
export default { headers: async () => nextHeaders(agentHeaderRules({ linkHeader: true })) };
```

In Astro, call `writeAgentFiles(dir, config)` from an integration's `astro:build:done` hook (its `dir` is the output
URL), or return `agentFiles(config)`'s bodies from `src/pages/llms.txt.ts`-style endpoints.

### WebMCP

```tsx
import { useWebMcpTool, webMcpFormProps, webMcpParamProps } from "@angleos/ui/agent";

<form {...webMcpFormProps({ name: "book_appointment", description: "Book a check-up at a clinic." })} action="/book">
  <Label htmlFor="date">Date</Label>
  <Input id="date" name="date" type="date" required {...webMcpParamProps("The day, as YYYY-MM-DD.")} />
</form>

useWebMcpTool({
  name: "get_opening_hours",
  description: "Opening hours of a clinic.",
  inputSchema: { type: "object", properties: { clinic: { type: "string" } }, required: ["clinic"] },
  annotations: { readOnlyHint: true },
  execute: ({ clinic }) => hours(clinic),
});
```

- `webMcpFormProps({ name, description, autoSubmit })` returns `toolname`, `tooldescription` and, with `autoSubmit`,
  `toolautosubmit`, typed on React's `<form>`. Each named field is a parameter: its `<label>` describes it, or
  `webMcpParamProps()` where the label isn't enough. Browsers without WebMCP ignore the attributes.
- `registerWebMcpTool(tool, { signal })` registers with `document.modelContext` (or `navigator.modelContext`, its
  older name) and returns a function that unregisters it. Without WebMCP, or on the server, it registers nothing. It
  throws on a bad name or schema, a name already registered on the page, or a 41st tool (counting `<form toolname>`),
  past which the audit warns; a browser's own refusal is logged, not thrown.
- `useWebMcpTool(tool | null | false)` registers while the component is mounted. A new `execute` each render doesn't
  register again; a new name, title, description, schema or annotations does. A tool the page can't take (a name
  already registered, a 41st tool, a bad schema) goes to `console.error` instead of throwing, so it can't unmount the
  app.
- Chrome 159 has WebMCP behind `--enable-features=WebMCP`; the audits are not applicable in a browser without it.

`npm run test:agent` serves a fixture site built with these and runs Lighthouse's five audits on headless Chromium
with WebMCP on; CI's `ui` job runs it.

## Hooks

Each runs on the server as its first render in the browser does, so hydration matches.

- `useLongPress(onPress)` returns the touch handlers for a finger resting `LONG_PRESS_MS` (500 ms) on an element, with a
  short buzz on Android (`useHaptics`); the lift makes no click. Selected text, text fields and a mouse's right click keep the browser's menu.
- `useHaptics()` returns `mode` (`"tick"`, `"vibrate"` or `null`), `level` (`"selection"`, `"all"` or `"off"`) and
  `play(effect)`: see [Haptics](#haptics).
- `useCoarsePointer()` (and `pointerIsCoarse()` outside React) is whether the pointer is a finger. `useReducedMotion()`
  (and `prefersReducedMotion()` in event handlers) is whether the visitor asked for reduced motion, returning `false` on
  the server. `useHydrated()` is false until the component has hydrated.
- `useBackCloses(kind, open, close)` gives an open overlay a history entry with the page's URL and the router's state,
  so back (the phone's gesture, iOS Safari's swipe, the browser's button) closes it instead of leaving the page.
  `Sheet`, `Dialog` and `AlertDialog` call it, and so does everything built on them: `BottomSheet`,
  `ResponsiveDialog`, `ConfirmDialog`, `CommandDialog` and the phone's `Sidebar`. Pass `closeOnBack={false}` to any of
  them to leave that one out; it then takes no entry, as does one given `open` with no `onOpenChange`, which back
  couldn't close. Back closes the top overlay first. One closed another way (its button, Escape, a tap outside) steps
  back off its entry before the router (Next's included) sees the step, so opening and closing it leaves history as it
  was. That holds when the router replaces the entry's state while the overlay is open (Next's `router.refresh()`,
  `router.replace()`, a server action): the entry keeps its marks, and the state and URL the router left there move
  down with the step, so a query a filter set stays. A link followed from inside one steps off first, so the next
  page's entry takes its place. An app can navigate straight from an overlay's action (a `router.push()` from the ⌘K
  palette, a `ConfirmDialog` that redirects after a delete): while closed overlays' entries are being stepped off, a
  `history.pushState`, or a `replaceState` to another URL, waits and then goes on in order, so the next page's entry
  takes the overlays' place and the old URL never comes back over it. Until it goes on, `location` still shows the old
  URL, which Next's router doesn't read back. A `replaceState` of the state alone isn't held, unless it follows one
  that is. Over a `useUnsavedChanges` form, back closes the overlay, and only the next back asks.
  `kind` labels the entry. An app that gave one of these its own entry (angle-ai's copy of this hook on its image
  viewer) drops that from 0.18.0.
- `useUnsavedChanges(dirty)` asks before a form with changes is left: the tab closing, an in-app link or the back
  button. It returns `leave(then)`, for a page that moves on by itself once saved.
- `useSave(failure?)` runs one setting's save and holds `saving`, `saved` and `error`; `useActionTransition(showError)`
  is `useTransition` for a server action, whose failure to reach the server becomes the form's error (`OFFLINE_MESSAGE`
  by default) instead of the error page.
- `usePollWhileVisible(poll, active, everyMs)` polls while the tab is in view, and at once when it comes back.
- `useWrapLines(storageKey)` is whether code wraps its long lines, one choice per key kept in `localStorage`; on by
  default on a phone.

## Work on it

```sh
npm run storybook        # http://localhost:6006: "Angle Design", with a theme switcher and the 🌙 light/dark toggle
npm test                 # typecheck, build, the package tests, then every story in headless Chromium
npm run build-storybook  # a static Storybook in storybook-static/
npm run test:mobile      # the keyboard pages on an emulated iPhone and Pixel, against storybook-static/
```

Storybook shows every story under four themes: neutral, Angle (`@angleos/brand/theme.css`, plus its colourways:
Paper, Night, Jet, Castleton, Pear and Silver), Saltmarsh, a fictional client brand (`.storybook/demo-theme.css`)
that proves nothing here is Angle's, and Angle Games, a real client brand (`@angleos/brand/angle-games/theme.css`,
with Nunito from its `fonts.css`). `npm test` runs each story's `play` function and every check of the a11y addon
once, in the neutral light theme (project `storybook` in `vitest.config.ts`). Behaviour doesn't change with the theme;
colours do, so `.storybook/colour-contrast.test.tsx` renders every story again, without its `play` function, in each
other theme, scheme and Angle colourway (project `themes`: all eleven in one Chromium page, one test per story and
theme) and checks it with axe's colour rules alone (`color-contrast`, `link-in-text-block`). CI runs the `themes` project
as its own job, `ui-themes`, beside `ui`. A menu or dialog that only a `play` function opens has its colours checked in
neutral light only. Nothing in this package may name Angle's colours, fonts or marks, or hard-code colours outside
theme files (`tests/package.test.mjs`); only the Storybook wiring loads Angle's theme.

### Storybook: "Angle Design"

Storybook's own chrome (sidebar, toolbar, addon panels, docs pages) is "Angle Design": the "Angle Design" lockup
(linking to the brand book at `/brand/`), app icon, fonts and palette, set in `.storybook/chrome.ts` from
`@angleos/brand` (no hex in the config; `tests/storybook-chrome.test.mjs` checks it). The lockup (D-008) is Angle's
logo with DESIGN beside it in Geist Mono, as filmkit's is; `.storybook/lockup.ts` outlines DESIGN from the brand's
font file, since Storybook draws the logo as an `<img>`, and `main.ts` writes both schemes' SVGs when Storybook starts. The 🌙 toggle in the toolbar
([`@storybook-community/storybook-dark-mode`](https://github.com/storybook-community/storybook-dark-mode)) switches
the chrome and the canvas between dark (Night, the default) and light (Paper); a visitor's choice is remembered in
their browser. An Angle colourway (Night, Jet, …) still forces its own scheme on the canvas.

- **Welcome** (`.storybook/Welcome.mdx`) is the landing page: a card per section with a live render of each.
- The sidebar runs Welcome, Foundations, Components, the blocks (Marketing, Docs, OG), then Email, set in `main.ts`
  (`storySorts`).
- Every component is `stable`. One still settling says so in its stories' meta,
  `tags: ["!stable", "experimental"]` (or `"deprecated"`), and the sidebar badges it; the package tests check each
  component has exactly one status.
- The toolbar's backgrounds tool has an 8 px grid, and measure and outline are on.

### Storybook: Email

The Email section shows the email kit as it is sent, each email in a sandboxed iframe (`.storybook/email/`):

- **Email/Components**: one story per export of `@angleos/ui/email`, each prop a control, rendered by React Email's
  `render()` in the theme `@angleos/email`'s templates use. Light or dark follows the 🌙.
- **Email/Templates/\<name\>**: every entry in `@angleos/email`'s `templates`, rendered in Node by its own
  `renderEmail()` with the template's `sample` props and checked by its `checkEmail()` (`.storybook/email/kit.ts`,
  served as `virtual:email-kit`). Each has Light, Dark, Mobile (375 px) and Plain text stories, switches for the
  colour scheme, the width (600 or 375 px) and the part (email, plain text or HTML), its subject and preview text, and
  a Copy HTML button. Its docs page lists the checks; a failed one shows above the email too.
- **Email/Signature**: the signature from `@angleos/brand/signature`, as HTML and plain text.

Storybook writes one stories file per template into `.storybook/email/templates/` (git-ignored) before it indexes
them, so a template added to `templates` shows up with no story to write. Both packages load from source: nothing is
built first, and in `npm run storybook` an edit to a template or an email component reloads the page. Dark is the
email's own `prefers-color-scheme` CSS, forced on or off, whatever your system's setting.

Storybook's a11y check stops at an iframe that runs no script, so after each Email story plays, `.storybook/email/axe.ts`
runs axe-core on the email's own document in the scheme it's shown in, leaving out the rules for a whole page's
landmarks (a mail client supplies those). `tests/email-kit.test.mjs` checks that each template's HTML and text match
`@angleos/email`'s snapshots.

A new component: its source in `src/components/`, its export in `src/index.ts`, and a `*.stories.tsx` beside it with
a `play` test. Open the PR with a Conventional Commit title (`feat(ui): …` or `fix(ui): …`), and never edit `version`:
`release-please` bumps the version, updates `CHANGELOG.md`, and cuts `ui-v<version>` when its release PR lands.
