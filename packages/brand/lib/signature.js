// Angle's email signature: one pure renderer for the signature page (dist/signature/index.html), the CLI
// (`angle-brand signature`), the macOS installer (dist/signature/install-mac.sh runs this file under JavaScript for
// Automation) and the tests. It imports nothing and uses no Node or browser API outside encode/decodeSignatureConfig,
// so the build can inline it into the page and the installer as it is.
//
// The fields people enter (name, title, phone lines, email) are personal: they live only in the browser or on the
// command line that renders them, never in git or on the CDN.
//
// Email-client rules the HTML keeps: tables for layout, inline styles only (Gmail drops <style> and classes in
// signatures), no web fonts, no script, a remote logo with explicit width and height, and links coloured on the <a>
// itself so Outlook, Gmail and iOS don't turn them blue and underlined.

/** Brand constants of the signature: the same for everyone at Angle. */
export const SIGNATURE = {
  site: { label: "anglehq.net", url: "https://anglehq.net" },
  tagline: ["Software Engineering", "Systems Integration", "Advanced Technologies"],
  // The logo styles, each dist/<file> served from the CDN at 2x or more of its display size. `chip`, the default
  // (src/compose.mjs emailChip, 384x92 shown 192x46): Pear and white on a rounded Night tile with transparent
  // corners. Apple Mail and iOS don't recolour images in dark mode, and Gmail's apps and Outlook invert the message
  // round them, so a logo that brings its own ground reads the same on white and on dark. `night` and `light` are the
  // email header plates (emailLogo, 800x112 shown 200x28); `light` (Pear and Night on white, p. 6) is a white band
  // in dark mode.
  logos: {
    chip: { file: "email/angle-email-logo-chip.png", width: 192, height: 46 },
    night: { file: "email/angle-email-logo-night.png", width: 200, height: 28 },
    light: { file: "email/angle-email-logo-light.png", width: 200, height: 28 },
  },
  cdn: "https://cdn.anglehq.net/brand/",
  installer: "https://cdn.anglehq.net/brand/signature/install-mac.sh",
  page: "https://cdn.anglehq.net/brand/signature/index.html",
};

// Colours (tests/signature.test.mjs checks them): none for the name, so it takes the client's own text colour, black in
// light mode and white in dark (a set dark ink stays black on black in iOS Mail, which keeps pasted colours as they
// are); a mid-tone grey-green for everything else, which reads on white (5.5:1) and stays legible on a dark message
// when a client leaves it as it is; Silver for the rule and the separators. No background colour anywhere: the
// clients' dark modes handle text on none best, and the logo chip carries its own ground.
export const SIGNATURE_INK = { text: "#5F6B66", rule: "#C8C8C8" };

const FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const DOT = "&#8226;";

/** HTML-escapes text and attribute values; non-ASCII becomes numeric entities so the markup is plain ASCII. */
export function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
    .replace(/[^\x00-\x7F]/gu, (c) => `&#${c.codePointAt(0)};`);
}

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

/**
 * The fields, trimmed, with empty phone lines dropped: { name, title, email, phones: [{ label, number }], logo }.
 * Accepts `phones` as objects or as "Label: number" strings; `logo` is a SIGNATURE.logos style ("chip" by default).
 */
export function normalizeSignature(input = {}) {
  const phones = (Array.isArray(input.phones) ? input.phones : []).map((p) => {
    if (typeof p === "string") {
      const m = /^([^:]*):(.*)$/.exec(p);
      return m ? { label: clean(m[1]), number: clean(m[2]) } : { label: "", number: clean(p) };
    }
    return { label: clean(p?.label), number: clean(p?.number) };
  }).filter((p) => p.number);
  const logo = Object.prototype.hasOwnProperty.call(SIGNATURE.logos, input.logo) ? input.logo : "chip";
  return { name: clean(input.name), title: clean(input.title), email: clean(input.email).toLowerCase(), phones, logo };
}

/** What's missing or wrong, as sentences; [] when the signature is ready. */
export function signatureProblems(input) {
  const f = normalizeSignature(input);
  const out = [];
  if (!f.name) out.push("Enter a name.");
  if (!f.email) out.push("Enter an email address.");
  else if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(f.email)) out.push("Enter a valid email address.");
  for (const p of f.phones) if (!/\d/.test(p.number)) out.push(`"${p.number}" isn't a phone number.`);
  return out;
}

/** A tel: URI: digits with a leading +; ten digits are taken as a North American number (+1). */
export function telHref(number) {
  const plus = String(number).trim().startsWith("+");
  const digits = String(number).replace(/\D/g, "");
  if (plus) return `tel:+${digits}`;
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits[0] === "1") return `tel:+${digits}`;
  return `tel:${digits}`;
}

const link = (href, text, extra = "") =>
  `<a href="${escapeHtml(href)}" style="color:${SIGNATURE_INK.text};text-decoration:none;${extra}">${escapeHtml(text)}</a>`;
const row = (style, body) => `<tr><td style="${style}">${body}</td></tr>`;
const sep = `<span style="color:${SIGNATURE_INK.rule};">&nbsp;&nbsp;${DOT}&nbsp;&nbsp;</span>`;
const line = `font-family:${FONT};font-size:13px;line-height:20px;color:${SIGNATURE_INK.text};`;

/** The signature as email-safe HTML: one table, inline styles, ASCII only. */
export function signatureHtml(input) {
  const f = normalizeSignature(input);
  const L = SIGNATURE.logos[f.logo];
  const rows = [
    row("padding:0 0 14px 0;", `<a href="${SIGNATURE.site.url}" style="text-decoration:none;"><img src="${SIGNATURE.cdn}${L.file}" width="${L.width}" height="${L.height}" alt="Angle" style="display:block;border:0;outline:none;width:${L.width}px;height:${L.height}px;"></a>`),
  ];
  if (f.name) rows.push(row(`padding:0;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;`, escapeHtml(f.name)));
  if (f.title) rows.push(row(`padding:0;font-family:${FONT};font-size:13px;line-height:18px;color:${SIGNATURE_INK.text};`, escapeHtml(f.title)));
  const details = [];
  if (f.phones.length) {
    details.push(f.phones.map((p) => (p.label ? `<span style="color:${SIGNATURE_INK.text};font-weight:600;">${escapeHtml(p.label)}</span>&nbsp;` : "") +
      link(telHref(p.number), p.number, "white-space:nowrap;")).join(sep));
  }
  if (f.email) details.push(link(`mailto:${f.email}`, f.email));
  details.push(link(SIGNATURE.site.url, SIGNATURE.site.label));
  details.forEach((d, i) => rows.push(row(`padding:${i === 0 && (f.name || f.title) ? "6px" : "0"} 0 0 0;${line}`, d)));
  rows.push(row("padding:12px 0 0 0;", `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="border-top:1px solid ${SIGNATURE_INK.rule};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>`));
  rows.push(row(`padding:8px 0 0 0;font-family:${FONT};font-size:12px;line-height:17px;font-style:italic;color:${SIGNATURE_INK.text};`,
    SIGNATURE.tagline.map(escapeHtml).join(` ${DOT} `)));
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${rows.join("")}</table>`;
}

/** The signature as plain text, for clients and paste targets that take no HTML. */
export function signatureText(input) {
  const f = normalizeSignature(input);
  const out = [];
  if (f.name) out.push(f.name);
  if (f.title) out.push(f.title);
  if (f.phones.length) out.push(f.phones.map((p) => (p.label ? `${p.label}: ${p.number}` : p.number)).join(" \u2022 "));
  if (f.email) out.push(f.email);
  out.push(SIGNATURE.site.label, "", SIGNATURE.tagline.join(" \u2022 "));
  return out.join("\n") + "\n";
}

/** Both forms: { html, text }. */
export function renderSignature(input) {
  return { html: signatureHtml(input), text: signatureText(input) };
}

/** What the page's copy button writes to the clipboard, by MIME type (one ClipboardItem). */
export function clipboardPayload(input) {
  const { html, text } = renderSignature(input);
  return { "text/html": `<meta charset="utf-8">${html}`, "text/plain": text };
}

/** The fields as a base64url JSON string: the installer's argument. Only the fields, never pre-rendered HTML. */
export function encodeSignatureConfig(input) {
  const f = normalizeSignature(input);
  const json = JSON.stringify({ v: 1, name: f.name, title: f.title || undefined, email: f.email, phones: f.phones,
    logo: f.logo === "chip" ? undefined : f.logo });
  let bin = "";
  for (const b of new TextEncoder().encode(json)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The inverse of encodeSignatureConfig. */
export function decodeSignatureConfig(s) {
  const b64 = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

/** The one-line Terminal command that installs this signature into Apple Mail on a Mac. */
export function macInstallCommand(input) {
  return `curl -fsSL ${SIGNATURE.installer} | bash -s -- ${encodeSignatureConfig(input)}`;
}
