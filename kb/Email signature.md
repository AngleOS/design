---
type: reference
status: active
tags: [brand, email, cdn]
updated: 2026-12-08
---
# Email signature

Angle's email signature tool: one page makes the signature for Apple Mail (Mac, iPhone, iPad), Gmail and Outlook, and
a one-line Terminal command installs it into Apple Mail on a Mac. It replaces the Zoho signature the owner used before
moving to Apple's Mail apps, and the `brand/email/` CDN path supersedes angle-ai#6300.

- **Page:** https://cdn.anglehq.net/brand/signature/index.html (R2 custom domains serve no directory index, so the
  `index.html` is part of the URL). One self-contained file: a form (name, optional title, email, labelled phone
  lines, logo style), a live preview with a dark-mode toggle, copy buttons and install steps. Its CSP allows its own
  inline script and images from `cdn.anglehq.net` only: no analytics, no requests but the logo, and it works offline
  once loaded. The fields stay in the browser (`localStorage`, cleared by **Clear**).
- **Personal data never goes into git or onto the CDN.** Names, numbers and addresses are typed into the page or
  passed to the CLI; tests use 555 numbers and example.com.

## How it's built

| Piece | Source (packages/brand) | Built to |
|---|---|---|
| Renderer: HTML + plain text | `lib/signature.js` (`@angleos/brand/signature`; imports nothing) | inlined into the page and installer |
| Page | `src/signature.mjs` | `dist/signature/index.html` |
| Mac installer | `src/signature/install-mac.sh` + `src/signature/mail_signature.py` | `dist/signature/install-mac.sh` |
| Logo chip | `src/compose.mjs` `emailChip()` | `dist/email/angle-email-logo-chip.png` (384×92, shown 192×46) |
| CLI | `lib/cli.js` | `angle-brand signature --name … --email … [--phone "Work: …"] [--text\|--json\|--config\|--command]` |
| CDN plan | `src/cdn.mjs` | used by `.github/workflows/cdn.yml` |

The HTML is one table with inline styles (Gmail drops `<style>` and classes in signatures), the system font stack, no
script, ASCII only, about 3 KB. Links carry their own colour and `text-decoration:none`, so clients don't turn them
blue. Colours: the name in Night `#07120F` (dark modes flip it light), everything else in the mid-tone `#5F6B66`
(5.5:1 on white, still legible on a dark message when a client leaves it as sent), Silver `#C8C8C8` for the rule.
No background colour anywhere.

**Logo: the chip.** The night lockup (Pear mark, white wordmark) on a rounded Night tile with transparent corners, a
remote `<img>` with width, height and alt. No transparent colourway works on both light and dark mail (Pear on white is
1.3:1; Night and Castleton disappear on dark), clients don't recolour images, and Gmail's apps and Outlook ignore
`prefers-color-scheme`, while iOS signature paste and Gmail drop `<picture>`. A tile that brings its own ground reads
the same everywhere. The page also offers the Night and light header plates (`angle-email-logo-{night,light}.png`).

## Installing

- **iPhone / iPad:** open the page on the device, **Copy signature**, then Settings › Apps › Mail › Signature (iOS
  17 and earlier: Settings › Mail › Signature), paste. If it turns plain, shake and tap Undo ("Undo Change
  Attributes"); no prompt means Settings › Accessibility › Touch › Shake to Undo is off.
- **Mac:** **Copy command** on the page and run it in Terminal:
  `curl -fsSL https://cdn.anglehq.net/brand/signature/install-mac.sh | bash -s -- <config>`, where `<config>` is the
  fields as base64url JSON (the page or `angle-brand signature … --config` makes it). It quits Mail, backs up the
  signatures to `~/Library/Application Support/Angle/Signature backups/`, renders the signature with JavaScript for
  Automation (the same renderer), writes `<uuid>.mailsignature` (Mail's MIME format) into
  `~/Library/Mail/V<n>/MailData/Signatures/` (and the iCloud copy when Mail syncs signatures), lists it in
  `AllSignatures.plist`, attaches it in `AccountsMap.plist` to the account with that address (matched by AccountURL
  or by `~/Library/Accounts/Accounts4.sqlite`), sets `SignaturesSelected`, locks the file (`chflags uchg`) and reopens
  Mail. The signature's id is a uuid5 of the address, so a rerun updates it in place. `--uninstall [<config>]`
  removes it. Terminal needs Full Disk Access; the script says so and opens the setting. Exit codes: 2 Mail never set
  up, 3 Full Disk Access, 4 bad config, 5 other.
- **Gmail / Outlook:** **Copy signature** and paste into the signature setting.

## CDN

`cdn.anglehq.net` is the Cloudflare R2 bucket `angle-cdn` on a custom domain. `brand/` holds an allow-list of
`packages/brand/dist/` (`PUBLIC` in `src/cdn.mjs`, pinned by a test):

- `brand/email/angle-email-logo-{chip,night,light}.png`: the logos signatures and emails link to. Sent mail keeps
  these URLs forever: never delete or rename them; a new design overwrites in place, or goes up under a new versioned
  name.
- `brand/signature/index.html`, `brand/signature/install-mac.sh`: the tool.
- `brand/logo/`: the logos (SVG and PNG).
- `brand/fonts/`: Geist and Geist Mono (Latin, hashed names), `fonts.css` and `OFL.txt`, for emails' `@font-face`
  (design#127; `packages/brand/README.md`, "On the CDN"). Font requests need the bucket's CORS policy,
  `packages/brand/src/cdn-cors.json`.
- Nothing else: photography, `DESIGN.md`, `manifest.json`, the brand book, tokens and icons stay off the CDN until
  someone decides to make them public and adds the directory to `PUBLIC`.

`.github/workflows/cdn.yml` uploads on every push to master that touches `packages/brand/` (or by hand, with
"upload every file again" after a header change). It runs in the `cdn` environment (master only) with
`CDN_R2_ACCESS_KEY_ID`, `CDN_R2_SECRET_ACCESS_KEY` and `CDN_R2_ENDPOINT`, and skips with a notice without them. rclone
(pinned by version and SHA-256) copies only, never deletes, comparing checksums. `src/cdn.mjs` sets each file's
Content-Type and Cache-Control: 5 minutes for the page and installer, a year and `immutable` for versioned or
content-hashed names (`-v2.png`, `.3f9a1c2e.css`), a day for the rest. Cloudflare's edge may keep a day-cached file
up to a day after an overwrite.

## Updating the signature

1. Change `lib/signature.js` (layout, colours, tagline) or `emailChip()` in `src/compose.mjs`; keep the renderer
   ASCII and import-free (JXA and the page inline it).
2. `npm run build` in `packages/brand`, then `UPDATE_SNAPSHOTS=1 node --test tests/signature.test.mjs` if the HTML
   changed on purpose; `npm test`.
3. Add a change file, `.changes/<branch>.md` with `brand: patch` (or `minor`) and a one-line summary, and open a PR.
   On merge, CI numbers and publishes the release, and the page, installer and logos.
4. People rerun their Mac command (same config) or copy again on iOS: an installed signature doesn't update itself,
   but the logo does, since it is loaded from the CDN.
