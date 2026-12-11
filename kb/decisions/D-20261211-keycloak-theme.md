---
type: decision
id: D-20261211-keycloak-theme
date: 2026-12-11
---
## D-20261211-keycloak-theme · Angle's Keycloak theme is built here, from the tokens, and vendored by infra

The owner asked for "a custom angle keycloak theme for all pages a user sees" (the login pages, the account console
and the emails of `auth.anglehq.net`, realm `angle`).

- **Where it comes from.** `@angleos/brand` builds the login and account themes (`src/keycloak.mjs` →
  `dist/keycloak/angle/{login,account}/`), `@angleos/email` the email theme (`src/keycloak.tsx` →
  `dist/keycloak/angle/email/`). Colours come from `lib/theme.js` (Paper light, Night dark), Geist from the brand CDN (`cdn.anglehq.net/brand/fonts/`, as emails and sites load it), the
  logo and favicon from the same build as every other asset; `@angleos/email` draws the mail with its own `Layout`
  and `@angleos/ui/email`. Nothing is copied by hand: CI fails when `dist/` is stale, and the tests check every
  colour in the CSS is a token and passes WCAG AA in both modes.
- **How it reaches Keycloak.** AngleOS/infra vendors the three folders into `keycloak/themes/angle/` at a released
  version of each package from `packages.anglehq.net` (`keycloak/scripts/theme-sync.sh`, with a sha256 manifest its
  test checks), mounts it at `/opt/keycloak/themes/angle`, and sets the realm's login, account and email themes. A
  theme change ships as a release here, then a theme-sync PR there.
- **What it overrides.** Login and account are children of Keycloak's own `keycloak.v2` and `keycloak.v3` that add
  one stylesheet each (PatternFly 5's variables) and no template, so a Keycloak upgrade keeps every page. The email
  theme replaces eleven templates and `template.ftl`, the layout Keycloak's other emails use.
- **Alternatives.** Keycloakify: a React rewrite of every page, built to a JAR with Maven; much more to keep in step
  with each Keycloak release for pages that only need the brand's colours, type and logo. A theme written in infra:
  hand-copied colours that drift from the brand. A separate `@angleos/keycloak-theme` package: a third release line
  for files these two packages already make.
