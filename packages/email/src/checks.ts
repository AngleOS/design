// The checks every rendered email passes before it ships (tests/checks.test.mjs runs them on each template):
// it's under Gmail's clipping size, its images are ones every client shows, and caniemail.com's data finds nothing
// a client can't show except the features below, each of which has a fallback. caniemail is a vendored copy
// (vendor/caniemail/README.md) so that this package, not caniemail 2.0.2, picks its css-what (design#250).
import { caniemail, type CanIEmailOptions } from "../vendor/caniemail/dist/index.js";

/** Gmail clips an email's HTML at 102 KB, hiding the rest behind "View entire message": this leaves headroom. */
export const maxBytes = 90_000;

/** The clients checked: those people read mail in. caniemail has no data on some features in Thunderbird for
 * Windows (it throws), so Thunderbird is checked on macOS, which renders the same. */
export const clients: CanIEmailOptions["clients"] = [
  "gmail.*",
  "apple-mail.*",
  "outlook.*",
  "yahoo.*",
  "aol.*",
  "samsung-email.*",
  "thunderbird.macos",
  "protonmail.*",
  "fastmail.*",
  "hey.*",
];

/** caniemail features a client may not support, and what that client shows instead. Anything else fails. */
export const allowed: Record<string, string> = {
  "<body> element": "Its styles are repeated on the table around the email.",
  "color-scheme meta tag": "The client applies its own dark mode, or none; the light design reads either way.",
  "lang attribute": "The client reads the email in the reader's language.",
  "role attribute": "A few screen readers announce the layout tables as tables; nothing changes on screen.",
  "<style> element": "The <style> blocks hold only web fonts and dark mode; the light design is inline.",
  "@media": "Only web fonts and dark mode are in @media; the light design is inline.",
  "Class selector": "Class selectors are used only for dark mode.",
  "Attribute selector": "Attribute selectors are used only for Outlook's dark mode.",
  "Descendant combinator": "Descendant selectors are used only for dark mode.",
  "display:none": "The preheader and the dark logo are also hidden by max-height:0 and overflow:hidden, or mso-hide.",
  opacity: "The preheader is also hidden by display:none, max-height:0 and overflow:hidden.",
  "max-height property": "The preheader and the dark logo are also hidden by display:none.",
  overflow: "The preheader and the dark logo are also hidden by display:none.",
  "border-radius": "Corners are square; classic Outlook draws the button's from VML.",
  "text-decoration": "Links lose their underline; they keep their weight.",
  "text-decoration-color": "The underline takes the text's colour.",
  "text-underline-offset": "The underline sits at the font's offset.",
  "white-space": "A long button label can wrap.",
  "word-break": "A long link in the Keycloak emails' fallback line runs past the column; the button above it works.",
  "height property": "Yahoo and AOL read height as min-height: the logo's is auto and the divider's 1px line is held by font-size and line-height.",
  "width attribute": "HEY ignores it; the inline width sizes the image.",
  "height attribute": "HEY ignores it; height:auto keeps the image's proportions.",
};

export interface CheckReport {
  ok: boolean;
  /** Each check that failed, in words. */
  problems: string[];
  /** The HTML's size in bytes. */
  bytes: number;
  /** Allowed caniemail findings, as "feature: client, client". */
  degraded: string[];
}

/** Runs every check on an email's HTML. */
export function checkEmail(html: string): CheckReport {
  const problems: string[] = [];
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > maxBytes) problems.push(`size: ${bytes} bytes is over ${maxBytes}; Gmail clips at 102 KB`);
  problems.push(...checkImages(html));
  const degraded = new Map<string, Set<string>>();
  const { issues } = caniemail({ clients, html });
  for (const [client, list] of issues.errors) {
    for (const issue of list) {
      if (Object.hasOwn(allowed, issue.title)) {
        if (!degraded.has(issue.title)) degraded.set(issue.title, new Set());
        degraded.get(issue.title)!.add(client);
      } else {
        const at = issue.position ? ` at ${issue.position.start.line}:${issue.position.start.column}` : "";
        problems.push(`caniemail: ${client} doesn't support ${issue.title}${at}`);
      }
    }
  }
  return {
    ok: problems.length === 0,
    problems: [...new Set(problems)],
    bytes,
    degraded: [...degraded].map(([feature, cs]) => `${feature}: ${[...cs].sort().join(", ")}`).sort(),
  };
}

/** Every image is https PNG, JPEG or GIF (no SVG: Gmail and Outlook don't show it; no data: URIs, which Gmail
 * blocks), with width and height (classic Outlook draws it at its file's size without them) and alt text. */
export function checkImages(html: string): string[] {
  const problems: string[] = [];
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
    const src = attr("src") ?? "";
    const where = `image ${src.slice(0, 80) || tag.slice(0, 80)}`;
    if (!src.startsWith("https://")) problems.push(`${where}: src isn't https`);
    if (/\.svgz?(\?|#|$)/i.test(src) || /^data:image\/svg/i.test(src)) problems.push(`${where}: is SVG`);
    if (!/^\d+$/.test(attr("width") ?? "")) problems.push(`${where}: no width attribute in px`);
    if (!/^\d+$/.test(attr("height") ?? "")) problems.push(`${where}: no height attribute in px`);
    if (attr("alt") === undefined) problems.push(`${where}: no alt attribute`);
  }
  for (const [, url] of html.matchAll(/url\(\s*['"]?([^'")]+)/gi)) {
    if (/\.svgz?(\?|#|$)/i.test(url!) || /^data:image\/svg/i.test(url!)) problems.push(`CSS image ${url}: is SVG`);
  }
  return problems;
}
