---
type: decision
id: D-20261209-react-native-layout
date: 2026-12-09
---
## D-20261209-react-native-layout · The layout layer on React Native: one package, the app's theme as JS

**Decision.** `@angleos/ui` builds its layout layer a second time for React Native
([design#78](https://github.com/AngleOS/design/issues/78)), in `src/native/`, and the package's `react-native` export
condition on `.` resolves to it (`dist/native/`). An Expo app imports `Page`, the stacks, `Grid`, `Text`, `Heading`,
`SectionCard` and `EmptyState` from `@angleos/ui` as a web app does, with the same props.

Choices made in building it:

- **One props file.** `src/layout-props.ts` holds each component's own props. The web components add a DOM element's,
  the native ones a `View`'s, `Text`'s or `ScrollView`'s. `tests/native.typecheck.tsx` fails when either build's own
  props differ from it, and `src/native/layout.test.tsx` when the native build exports a name the web one doesn't
  (its theme and responsive helpers aside).
- **No default theme.** The library names no colour (D-006), and React Native has no CSS custom properties, so the app
  passes its brand's theme to `ThemeProvider` as JS values (Angle's apps: `themes.night` from `@angleos/brand`). A
  layout component outside one throws, where the web build would fall back to whatever CSS is loaded.
- **The scales are the web's.** The spacing scale is the web's rem × 16 in points, the type scale the web's Tailwind
  sizes, the page widths Tailwind's `max-w-*` (`pageMaxWidths`; `tests/layout.test.mjs` checks they agree), and
  responsive props resolve at the window's width against Tailwind's breakpoints.
- **Grid is rows of cells.** React Native lays out in flexbox alone, so a `Grid` is rows of `columns` equal cells; the
  last row keeps its empty cells so children stay in their columns.
- **The platform's limits.** React Native's `SafeAreaView` is deprecated, so `Page` uses
  `react-native-safe-area-context`'s (an optional peer, as is `react-native`). Its text has one heading role and no
  levels, so a `Heading`'s level sets its size alone. `EmptyState`'s `byClock` is the web's (a server-rendered title)
  and does nothing on a device. An `href` action goes through `ShellProvider`'s `navigate` (expo-router's
  `router.push`), or `Linking` without one.

**Why.** The owner wants every app, Angle's own and clients', to share one rhythm (D-009), angle-ai's Expo app
included. One package with an export condition keeps one version and one import path for both platforms; a separate
package or a `/native` entry would let the two drift and makes UI coverage count an app's native imports separately
(D-20261208-ui-coverage-metric).

**Alternatives.** react-native-web's or NativeWind's route to the Tailwind classes: a runtime class parser on every
render, and a dependency every app would take on for spacing alone. A `@angleos/ui/native` subpath: rejected on #89.
