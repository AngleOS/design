# @angleos/email

Angle's emails to one person about their account: signing in, confirming an address, an invitation, a welcome, a
security alert, a notification, a digest and a receipt. Each renders to HTML and plain text with React Email. They're
built from [`@angleos/ui/email`](../ui/README.md#email-the-components-as-email), `@angleos/ui`'s own components drawn
with inline styles, so a button or a card in an email is the same recipe as in the apps. Each renders in Angle's theme
(`@angleos/brand`) or in a client's. An email can also be written as data, a list of blocks, and sent with no code of
its own ([Block emails](#block-emails)).

## Use it

```sh
npm install @angleos/email react react-dom
```

```ts
import { notification, renderEmail, signIn } from "@angleos/email";

const email = await renderEmail(signIn, {
  email: "ada@example.com",
  url: "https://anglehq.net/auth/verify?token=…",
  code: "482913",          // optional: a one-time code to type instead
  validFor: "10 minutes",
  requestedFrom: "Firefox on macOS, near Toronto, Canada", // optional
  requestedAt: "14:02 UTC on 10 December 2026",            // optional
});
// { subject: "482913 is your Angle sign-in code", preheader, html, text }

// Sent as X-Angle-Category: notification, so the relay adds the Unsubscribe link.
await renderEmail(notification, {
  title: "Grace Hopper replied to your comment on Q3 plan",
  quote: { author: "Grace Hopper", context: "Q3 plan · Design", text: "Agreed on moving the launch to September." },
  url: "https://anglehq.net/app/docs/q3-plan#comment-42",
  action: "Reply",
  email: "ada@example.com",
  settingsUrl: "https://anglehq.net/app/settings/email",
});
```

Send `html` and `text` as the two parts of a `multipart/alternative` message, with `subject` as its subject. The
plain text has the same words and links, wrapped at 78 characters. Through Angle Mail, leave the From name and
Reply-To to the relay, which sets the app's own (AngleOS/angle-mail's `kb/app-mail-identity.md`), and set
`X-Angle-Category` to the template's category in the table below.

- `transactional` mail carries no unsubscribe link: the relay refuses one.
- `notification` mail goes to one recipient per message. The relay adds its own Unsubscribe link to the HTML and the
  text, and the List-Unsubscribe headers, so `notification` and `digest` have none of their own. They link to the
  app's email settings instead, when you pass `settingsUrl`.

`templates` lists the templates by name, and each one's `sample` is the props the preview and the snapshots use.

## Templates

| Template | Export | `X-Angle-Category` | Subject, from its `sample` |
|---|---|---|---|
| `sign-in` | `signIn` | `transactional` | "482913 is your Angle sign-in code" |
| `verify-email` | `verifyEmail` | `transactional` | "730215 is your Angle confirmation code" |
| `invite` | `invite` | `transactional` | "Ada Lovelace invited you to Acme on Angle" |
| `welcome` | `welcome` | `transactional` | "Welcome to Angle, Ada" |
| `security-alert` | `securityAlert` | `transactional` | "New sign-in to your Angle account" |
| `notification` | `notification` | `notification` | "Grace Hopper replied to your comment on Q3 plan" |
| `digest` | `digest` | `notification` | "This week in Angle: 3 updates" |
| `receipt` | `receipt` | `transactional` | "Your Angle receipt 2026-0042" |

Every template also takes `lang`, the BCP 47 language of the copy (`en` by default). Each props type is exported
with its template (`SignInProps`, `ReceiptProps` and so on), and `src/templates/` documents each prop.

### sign-in

A sign-in link, and a code to type where the sign-in offers one.

| Prop | Type | |
|---|---|---|
| `email` | string | The address the email goes to, the account it signs in to |
| `url` | string | The sign-in link |
| `code` | string? | A one-time code to type instead. Without it, the subject and body mention only the link |
| `validFor` | string | How long the link and code work: "10 minutes" |
| `requestedFrom` | string? | Where the request came from: "Firefox on macOS, near Toronto, Canada" |
| `requestedAt` | string? | When: "14:02 UTC on 10 December 2026" |

### verify-email

Confirms the address on an account, after sign-up or a change of address.

| Prop | Type | |
|---|---|---|
| `email` | string | The address to confirm, the one the email goes to |
| `url` | string | The link that confirms it |
| `code` | string? | A one-time code to type instead of following the link |
| `validFor` | string | How long the link and code work: "24 hours" |

### invite

| Prop | Type | |
|---|---|---|
| `inviter` | string | Who sent the invitation: "Ada Lovelace" |
| `inviterEmail` | string? | Their address, shown beside the name |
| `org` | string | The organisation: "Acme" |
| `team` | string? | What the reader joins, when it's narrower than the organisation: "Acme's design team" |
| `email` | string | The address the email goes to |
| `url` | string | The link that accepts the invitation |
| `validFor` | string | How long the invitation lasts: "7 days" |

### welcome

Sent once an account exists. Each step is a card with its title linked to `url`.

| Prop | Type | |
|---|---|---|
| `name` | string? | The reader's first name, for the subject: "Welcome to Angle, Ada" |
| `email` | string | The address the account was made with |
| `url` | string | Where the reader starts, behind the "Open Angle" button |
| `steps` | `{ title, description?, url? }[]`? | Up to three first things to do |
| `helpUrl` | string? | Help or docs, for a question |

### security-alert

Tells the reader something changed on their account, with what you know about where it came from, and a button to
secure the account if it wasn't them.

| Prop | Type | |
|---|---|---|
| `event` | `"new-sign-in"`, `"password-changed"`, `"email-changed"`, `"two-step-off"` or `"passkey-added"` | What happened; it sets the subject and the first sentence |
| `email` | string | The account's address. For `email-changed`, the old one: send the alert there |
| `newEmail` | string? | For `email-changed`: the address the account uses now |
| `at` | string | When: "14:02 UTC on 10 December 2026" |
| `device` | string? | "Firefox on macOS" |
| `location` | string? | "near Toronto, Canada" |
| `ipAddress` | string? | "203.0.113.42" |
| `secureUrl` | string | Where to sign out every device and change the password |

### notification

One thing that happened in the app, such as a reply, a mention or an assignment.

| Prop | Type | |
|---|---|---|
| `title` | string | What happened, in a line; the subject and the heading |
| `summary` | string? | More about it, in a sentence or two |
| `quote` | `{ author?, context?, text }`? | What was said, shown in a card: a comment or a message |
| `url` | string | Where to see it |
| `action` | string? | The button's label: "Reply". Default "View in Angle" (the theme's name) |
| `email` | string | The address the email goes to |
| `settingsUrl` | string? | The app's page for choosing which emails the reader gets |

The preheader is `summary`, or else the quote, cut to 140 characters.

### digest

What happened over a period, in sections. The subject counts the items: "This week in Angle: 1 update". A section
with no items is left out, so send a digest only when it has at least one. The preheader lists the item titles, cut to
140 characters.

| Prop | Type | |
|---|---|---|
| `period` | string | The stretch it covers, as the heading: "This week", "Today" |
| `intro` | string? | A sentence before the sections |
| `sections` | `{ title, items }[]` | Each item is `{ title, url, summary?, meta?, badge? }`, and `badge` is `{ label, variant? }` with a `Badge` variant |
| `url` | string | The app, for everything else |
| `email` | string | The address the email goes to |
| `settingsUrl` | string? | The app's page for choosing which emails the reader gets, and how often |

### receipt

A payment, line by line. Amounts are strings the app formats in the reader's currency and locale: "$12.00",
"12,00 €".

| Prop | Type | |
|---|---|---|
| `number` | string | The receipt's or invoice's number |
| `date` | string | The day it was paid: "10 December 2026" |
| `items` | `{ description, detail?, amount }[]` | What was bought, with a detail line such as "3 × $4.00" |
| `subtotal` | string? | The sum of the items, when tax or a discount follows |
| `adjustments` | `{ label, amount }[]`? | Tax, a discount ("−$2.00") or a credit, between the subtotal and the total |
| `total` | string | |
| `paymentMethod` | string? | "Visa ending in 4242" |
| `url` | string? | The receipt online, to download or print. Without it there's no button |
| `email` | string | The account's address |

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

## Block emails

An email can also be data: a block document (`angle.email.blocks/v1`) is a subject, a preheader and a list of blocks,
each one a `@angleos/ui/email` component. `renderBlocks(doc, data, theme)` draws it in the templates' layout and theme
and returns what `renderEmail()` does. Angle Mail's send API takes one as `blocks`, and its console's builder edits
one.

```ts
import { renderBlocks } from "@angleos/email";

const email = await renderBlocks(
  {
    schema: "angle.email.blocks/v1",
    subject: "Your {{plan}} plan renews on {{date}}",
    preheader: "Nothing to do unless you want to change it.",
    blocks: [
      { type: "header" },
      { type: "heading", text: "Your {{plan}} plan renews on {{date}}" },
      { type: "text", text: "Hi {{name}},\nit renews by itself. [See your plan](https://anglehq.net/app/billing)." },
      { type: "button", text: "Manage your plan", href: "https://anglehq.net/app/billing" },
      { type: "footer", text: "You got this email because {{email}} has an Angle plan." },
    ],
  },
  { plan: "Pro", date: "1 January 2027", name: "Ada", email: "ada@example.com" },
);
// { subject: "Your Pro plan renews on 1 January 2027", preheader, html, text }
```

| Block | Fields (required in bold) |
|---|---|
| `header` | `align`: `center` (default) or `left`. The theme's logo, linked to its site. Only as the first block |
| `heading` | **`text`**, `level`: 1 for the first heading and 2 after it by default. One level-1 heading per email |
| `text` | **`text`**, `tone`: `default` or `muted`, `size`: `body` or `small` |
| `button` | **`text`**, **`href`**, `variant`: `default`, `outline` or `secondary` |
| `image` | **`src`**, **`width`**, **`height`**, **`alt`**, `href`, `align`: `left` or `center` |
| `callout` | **`title`**, `text`, `variant`: `info`, `caution` or `destructive` |
| `code` | **`text`**: a code to type, large and spaced |
| `divider` | none |
| `footer` | **`text`**: why the reader got the email, above the theme's name and address. Only as the last block |

- `text`, a callout's `text` and the footer keep their line breaks, and `[words](https://…)` in them is a link. A link
  or a button's `href` is https, http or mailto.
- An image is https PNG or JPEG at twice the size it shows at, at most 552 px wide (the column).
- `{{name}}` in any text or URL takes `data.name`, a string or a number. A value is always text: markup or
  `[words](url)` in it shows as typed. A URL with a placeholder is checked once it's filled in.
- `sample` is the data the builder and the snapshots preview a document with. `lang` and `dir` set the language and
  direction, and `theme` may only be `"angle"`: a client's theme is the third argument, as for `renderEmail()`.
- A document holds at most 60 blocks, a 200-character subject and 5,000 characters of text in a block.

`validateBlocks(doc)` lists each problem as `{ path, message }`, with paths like `blocks[2].href`. `renderBlocks()`
throws a `BlocksError` with the same list in `problems`, plus `data.<name>` for a bad value and the block's path for a
placeholder `data` has no value for. `blockPlaceholders(doc)` lists the names a document needs.
`@angleos/email/blocks.schema.json` is the document as JSON Schema (draft 2020-12), for an editor or another
language. It checks fields, types and limits; the order of the header and footer, the one level-1 heading, placeholders
and URLs are checked only by `validateBlocks()`.

### Saved block templates

A saved block template is a block document in `templates/<name>.json`, with a `sample`. `blockTemplates` lists them
by name; Angle Mail sends one as `template: "<name>"`, with its data as `props`, as it sends a code template. A saved
template's name can't be a code template's.

| Template | `X-Angle-Category` | Data |
|---|---|---|
| `announcement` | `marketing` | `title`, `summary`, `action`, `url`, `email` |

A saved template is promoted from the console's builder: export the draft, save it here as `templates/<name>.json`, and
open a PR. The package checks each file when it loads, and `tests/blocks.test.mjs` renders each one's sample against a
snapshot and runs the checks.

## Keycloak

`@angleos/email/keycloak/angle/email/*` is the email theme of Angle's sign-in service (AngleOS/infra `keycloak/`):
email verification, password reset, an administrator's "update your account", a new address to confirm, the SMTP
test, and the security notices (a failed sign-in, a changed password, two-step verification on or off, a sign-in
method changed or removed). `src/keycloak.tsx` draws each with `Layout` and `@angleos/ui/email` like the templates
above, renders it to HTML and plain text, and writes Keycloak's values in as FreeMarker (`${link}`,
`${user.email}`, …); `npm run build` writes them to `dist/keycloak/`. Keycloak's other emails put its own words in
`html/template.ftl`, the same layout. `messages/messages_en.properties` holds the subjects, and `theme.properties`
the account console's address, where the notices' "Secure your account" button goes. See
[D-20261211-keycloak-theme](../../kb/decisions/D-20261211-keycloak-theme.md).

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

The check runs a copy of caniemail 2.0.2 in `vendor/caniemail/`, with its dependencies listed in this package and
css-what at 8.1 or later: caniemail's own release asks for a css-what with open advisories. Its README says how to
update the copy or drop it.

## Work on it

```sh
npm run dev      # React Email's preview of every template, with its sample props, on :3030
npm test         # builds @angleos/ui and this package, type-checks, runs tests/*.test.mjs
```

- A template is `src/templates/<name>.tsx` (a `Template`: subject, preheader, the body and sample props), listed in
  `templates` in `src/render.ts`, with a preview file in `emails/` that renders it in `angleTheme`. A saved block
  template is `templates/<name>.json` (above), with no code.
- `tests/__snapshots__/` holds each template's HTML and plain text (`block-<name>.*` for a saved block template). A change to a template, or to `@angleos/ui` that
  changes an email, fails `npm test` until you look at the diff and rerun with `UPDATE_SNAPSHOTS=1 npm test`.
  In CI a missing snapshot fails.
- `@angleos/ui`'s Storybook (`npm run storybook -w @angleos/ui`, and design.angle.internal) has a story for each entry in
  `templates` and `blockTemplates`, with no story to write: Email/Templates/\<name\> shows the HTML `renderEmail()` sends with the sample
  props, light and dark, at 600 and 375 px, with its plain text, subject, preview text and `checkEmail()` result.
- Copy says what happened and what to do, in the reader's terms: the address, how long the link works, where the
  request came from.

The `email` job in `.github/workflows/ci.yml` runs `npm test` on PRs that touch `@angleos/email`, `@angleos/brand`, `@angleos/ui`, or the workspace config, and on the daily scheduled run on `master`.

## Releases

Like the other packages, a new `version` on master releases it. Until its first version is on npmjs.com, which the
owner publishes by hand before setting up its trusted publisher (design#92), each release goes only to
`https://packages.anglehq.net/`.
