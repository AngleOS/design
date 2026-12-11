# @angleos/email

Angle's transactional emails, sign-in and invite, rendered to HTML and plain text with React Email. They're built
from [`@angleos/ui/email`](../ui/README.md#email-the-components-as-email), `@angleos/ui`'s own components drawn with
inline styles, so a button in an email is the same recipe as a button in the apps. Each renders in Angle's theme
(`@angleos/brand`) or in a client's.

## Use it

```sh
npm install @angleos/email react react-dom
```

```ts
import { renderEmail, signIn, invite } from "@angleos/email";

const email = await renderEmail(signIn, {
  email: "ada@example.com",
  url: "https://anglehq.net/auth/verify?token=…",
  code: "482913",          // optional: a one-time code to type instead
  validFor: "10 minutes",
  requestedFrom: "Firefox on macOS, near Toronto, Canada", // optional
  requestedAt: "14:02 UTC on 10 December 2026",            // optional
});
// { subject: "482913 is your Angle sign-in code", preheader, html, text }

await renderEmail(invite, {
  inviter: "Ada Lovelace",
  org: "Acme",
  email: "grace@example.com",
  url: "https://anglehq.net/invite/…",
  validFor: "7 days",
});
```

Send `html` and `text` as the two parts of a `multipart/alternative` message, with `subject` as its subject. The
plain text has the same words and links, wrapped at 78 characters. Through Angle Mail, leave the From name and
Reply-To to the relay, which sets the app's own (AngleOS/angle-mail's `kb/app-mail-identity.md`), and send both
templates as `X-Angle-Category: transactional`. They carry no unsubscribe link, which the relay refuses in
transactional mail. Each template's props are typed and documented
in `src/templates/`. `templates` lists them by name, and each one's `sample` is the props the preview and the
snapshots use.

### A client's brand

`renderEmail` takes a theme as its third argument, Angle's (`angleTheme`) by default:

```ts
import { createTheme, renderEmail, signIn } from "@angleos/email";

const acme = createTheme({
  name: "Acme",
  light: { primary: "#0B5FFF", "primary-foreground": "#FFFFFF" },
  dark: { primary: "#7AA7FF", "primary-foreground": "#0A0A0A" },
  radius: "0.25rem",
  logo: { src: "https://acme.example/email-logo.png", width: 160, height: 40, alt: "Acme" },
  url: "https://acme.example",
  address: "1 Main St, Springfield",
});
const email = await renderEmail(signIn, props, acme);
```

A colour the theme leaves out takes `safeLight`'s or `safeDark`'s, which are black, white and greys. A text colour
under 4.5:1 (WCAG AA) on its surface is replaced with black or white, and `acme.warnings` says which colours were
replaced and why. The logo must be https PNG or JPEG at twice its shown size; `darkSrc` replaces it in dark mode.

Angle's theme has no postal address, so its footer ends with the name. An app that wants one passes it from its own
config, never a committed value; for Angle that is the value of `ANGLE_LEGAL_ADDRESS`:

```ts
const email = await renderEmail(signIn, props, { ...angleTheme, address: process.env.ANGLE_LEGAL_ADDRESS });
```

## Checks

`@angleos/email/checks` holds the checks every template passes in CI (`tests/checks.test.mjs`), and you can run
them on any HTML:

```ts
import { checkEmail } from "@angleos/email/checks";

const { ok, problems, bytes, degraded } = checkEmail(email.html);
```

- **Size**: under 90,000 bytes. Gmail clips an email at 102 KB behind "View entire message".
- **Images**: https, PNG, JPEG or GIF with no SVG or `data:` URI, and with `width`, `height` and `alt`.
- **Client support**: [caniemail.com](https://www.caniemail.com)'s data for Gmail, Apple Mail, Outlook, Yahoo, AOL,
  Samsung Email, Thunderbird, Proton Mail, Fastmail and HEY. A feature one of them lacks fails the check unless
  `allowed` in `src/checks.ts` lists it with the fallback that client shows instead. `degraded` lists the allowed
  ones and their clients. Dark mode and web fonts are the only things not inline, so every client gets the light
  design.

## Work on it

```sh
npm run dev      # React Email's preview of every template, with its sample props, on :3030
npm test         # builds @angleos/ui and this package, type-checks, runs tests/*.test.mjs
```

- A template is `src/templates/<name>.tsx` (a `Template`: subject, preheader, the body and sample props), listed in
  `templates` in `src/render.ts`, with a preview file in `emails/` that renders it in `angleTheme`.
- `tests/__snapshots__/` holds each template's HTML and plain text. A change to a template, or to `@angleos/ui` that
  changes an email, fails `npm test` until you look at the diff and rerun with `UPDATE_SNAPSHOTS=1 npm test`.
  In CI a missing snapshot fails.
- `@angleos/ui`'s Storybook (`npm run storybook -w @angleos/ui`, and design.ca-server) has a story for each entry in
  `templates`, with no story to write: Email/Templates/\<name\> shows the HTML `renderEmail()` sends with the sample
  props, light and dark, at 600 and 375 px, with its plain text, subject, preview text and `checkEmail()` result.
- Copy says what happened and what to do, in the reader's terms: the address, how long the link works, where the
  request came from.

The `email` job in `.github/workflows/ci.yml` runs `npm test` on every PR and master push.

## Releases

Like the other packages, a new `version` on master releases it. Until its first version is on npmjs.com, which the
owner publishes by hand before setting up its trusted publisher (design#92), each release goes only to
`https://packages.anglehq.net/`.
