// Every composed artwork as an SVG document: avatars, the infrastructure badge, app icons, social cards, wallpapers
// and the brand board. Pure functions of their arguments; build.mjs renders and writes them.
import { colourways, doc, grid, hex, lockups, motif, n, palette, place, heightAt } from "../lib/brand.js";
import { SIGNATURE } from "../lib/signature.js";

const P = (k) => palette[k].hex;

// Fine monochrome grain, overlay-blended: it dithers the 8-bit banding that dark, low-range gradients show, which
// resvg doesn't dither itself. Neutral on average, so flat areas keep their colour.
const grain = (id, x, y, w, h, strength = 0.14) =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" stitchTiles="stitch"/>` +
  `<feColorMatrix type="saturate" values="0"/></filter>` +
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" filter="url(#${id})" opacity="${strength}" style="mix-blend-mode:overlay"/>`;

// ---------------------------------------------------------------- logos

/** A lockup alone on transparency, 512 units wide. */
export function logo(name, cw) {
  const c = colourways[cw] ?? { mark: cw, word: cw };
  const w = 512;
  const h = heightAt(name, w);
  return doc(w, h, place(name, { cx: w / 2, cy: h / 2, width: w, mark: hex(c.mark), word: hex(c.word) }), "Angle");
}

/** A lockup that takes its colour from CSS `color` (for inline use on the web). */
export function logoCurrent(name) {
  const l = lockups[name];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(l.w)} ${n(l.h)}" role="img" aria-label="Angle"><title>Angle</title>${l.draw("currentColor", "currentColor")}</svg>\n`;
}

/** A lockup on its ground with clear space to spare: slides, docs, press. 16:9. */
export function plate(name, cw) {
  const c = colourways[cw];
  const W = 1600, H = 900;
  const width = name === "horizontal" ? 760 : 420;
  return doc(W, H, `<rect width="${W}" height="${H}" fill="${P(c.ground)}"/>` +
    place(name, { cx: W / 2, cy: H / 2, width, mark: P(c.mark), word: P(c.word) }));
}

/** The horizontal logo on an opaque plate for email headers: mail clients' dark modes mishandle transparency. */
export function emailLogo(cw) {
  const c = colourways[cw];
  return doc(400, 56, `<rect width="400" height="56" fill="${P(c.ground)}"/>` +
    place("horizontal", { cx: 200, cy: 28, width: 336, mark: P(c.mark), word: P(c.word) }));
}

/**
 * The email signature's logo (lib/signature.js SIGNATURE.logos.chip): the default colourway, Pear and white, on a
 * rounded Night tile with transparent corners, `w` × `h` at display size, the logo `width` wide with at least one cap
 * height of clear space round it. Apple Mail and iOS don't recolour images in dark mode, and Gmail's apps and
 * Outlook invert the message round them, so the tile brings its own ground and reads the same on white and on dark.
 */
export function emailChip({ w = 192, h = 46, width = 160, radius = 8 } = {}) {
  const c = colourways.night;
  return doc(w, h, `<rect width="${w}" height="${h}" rx="${radius}" fill="${P(c.ground)}"/>` +
    place("horizontal", { cx: w / 2, cy: h / 2, width, mark: P(c.mark), word: P(c.word) }));
}

// ---------------------------------------------------------------- avatars

/** Square account picture: the icon 70% wide, centred on a flat ground. Fits a circle crop. */
export function avatar(cw) {
  const c = colourways[cw];
  return doc(460, 460, `<rect width="460" height="460" fill="${P(c.ground)}"/>` +
    place("icon", { cx: 230, cy: 230, width: 322, mark: P(c.mark) }));
}

/**
 * The infrastructure badge: an Angle resource that isn't a product. Night, a Castleton blueprint grid, the line
 * motif at low strength, HUD corner brackets and registration ticks, the Pear mark with a soft glow, and a Geist
 * Mono label (INFRASTRUCTURE, or a host's name).
 */
export function infra(label = "INFRASTRUCTURE") {
  const S = 460, inset = 26, arm = 46, sw = 6;
  const br = [
    `M${inset} ${inset + arm}V${inset}H${inset + arm}`,
    `M${S - inset - arm} ${inset}H${S - inset}V${inset + arm}`,
    `M${S - inset} ${S - inset - arm}V${S - inset}H${S - inset - arm}`,
    `M${inset + arm} ${S - inset}H${inset}V${S - inset - arm}`,
  ].join("");
  const t = 12;
  const ticks = `M${S / 2} ${inset - 4}v${t}M${S / 2} ${S - inset + 4}v${-t}M${inset - 4} ${S / 2}h${t}M${S - inset + 4} ${S / 2}h${-t}`;
  const size = label.length > 12 ? 15 : 17;
  const base = S - inset - 30;
  const plateW = label.length * size * 0.92 + size * 1.4; // Geist Mono: 0.6 em per character, plus the tracking
  return doc(S, S,
    `<defs><radialGradient id="glow" cx="50%" cy="46%" r="55%"><stop offset="0" stop-color="${P("castleton")}" stop-opacity="0.55"/>` +
    `<stop offset="1" stop-color="${P("castleton")}" stop-opacity="0"/></radialGradient>` +
    `<filter id="bloom" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<clipPath id="frame"><rect width="${S}" height="${S}"/></clipPath></defs>` +
    `<rect width="${S}" height="${S}" fill="${P("night")}"/>` +
    `<rect width="${S}" height="${S}" fill="url(#glow)"/>` +
    `<g clip-path="url(#frame)">${grid({ W: S, H: S, step: 23, major: 4, color: "#2A7A55", opacity: 0.42 })}` +
    `${motif({ W: S, H: S, size: 300, color: P("pear"), peak: 0.32, id: "im" })}</g>` +
    `<path fill="none" stroke="${P("pear")}" stroke-width="${sw}" stroke-linecap="square" d="${br}"/>` +
    `<path fill="none" stroke="${P("pear")}" stroke-opacity="0.55" stroke-width="3" d="${ticks}"/>` +
    `<g opacity="0.55" filter="url(#bloom)">${place("icon", { cx: S / 2, cy: 212, width: 262, mark: P("pear") })}</g>` +
    place("icon", { cx: S / 2, cy: 212, width: 262, mark: P("pear") }) +
    `<rect x="${n(S / 2 - plateW / 2)}" y="${n(base - size * 1.12)}" width="${n(plateW)}" height="${n(size * 1.6)}" fill="${P("night")}" fill-opacity="0.88"/>` +
    `<text x="${S / 2 + size * 0.16}" y="${base}" text-anchor="middle" font-family="Geist Mono" font-weight="500" ` +
    `font-size="${size}" letter-spacing="${size * 0.32}" fill="${P("pear")}" fill-opacity="0.9">${label}</text>`,
    `Angle ${label.toLowerCase()}`);
}

// ---------------------------------------------------------------- app icons

/** A Night tile with the Pear icon. `radius` and `markWidth` are fractions of `size`; radius 0 is full bleed. */
export function tile(size, { radius = 0, markWidth = 0.64 } = {}) {
  return doc(size, size, `<rect width="${size}" height="${size}" rx="${n(size * radius)}" fill="${P("night")}"/>` +
    place("icon", { cx: size / 2, cy: size / 2, width: size * markWidth, mark: P("pear") }));
}

/** Notification badge (Android, PWA): the icon alone in white on transparency; the system tints it. */
export const badge = () => doc(96, 96, place("icon", { cx: 48, cy: 48, width: 84, mark: "#FFFFFF" }));

// The flagship app icon (angle-ai's Home Screen icon, #5597): a ground lit from the top centre, a faint rim of
// light along the top edge, thin 45° lines in the bottom-right corner, and the mark at 64% width. One style in
// every colourway; `infra` adds the blueprint grid and HUD brackets.
export const APP_ICONS = {
  night: { base: ["#0B1A15", P("night")], glow: [P("castleton"), 0.95], rim: [P("pear"), 0.1], line: [P("pear"), 0.16], mark: P("pear") },
  castleton: { base: ["#17603F", "#0C3524"], glow: [P("pear"), 0.16], rim: [P("pear"), 0.14], line: [P("pear"), 0.2], mark: "#FFFFFF" },
  jet: { base: ["#333333", "#1E1E1E"], glow: ["#5A5A5A", 0.6], rim: [P("pear"), 0.08], line: [P("pear"), 0.14], mark: P("pear") },
  pear: { base: ["#EAF35A", "#D2DE1E"], glow: ["#FFFFFF", 0.55], rim: ["#FFFFFF", 0.35], line: [P("night"), 0.12], mark: P("night") },
  silver: { base: ["#D6D6D6", "#B4B4B4"], glow: ["#FFFFFF", 0.7], rim: ["#FFFFFF", 0.4], line: [P("jet"), 0.12], mark: P("jet") },
  paper: { base: ["#FFFFFF", "#EAF0EC"], glow: [P("castleton"), 0.07], rim: [P("castleton"), 0.06], line: [P("castleton"), 0.12], mark: P("castleton") },
  infra: { base: ["#0B1A15", P("night")], glow: [P("castleton"), 0.8], rim: [P("pear"), 0.1], line: [P("pear"), 0.2], mark: P("pear"), hud: true },
};

/** The flagship icon's artwork in a `B`-unit square at (o, o): ground, light, lines, grain and mark. */
function appArt(v, B, o, markWidth) {
  const a = APP_ICONS[v];
  const id = (k) => `${v}${k}`;
  let hud = "";
  if (a.hud) {
    const i = B * 0.085, arm = B * 0.11, sw = B * 0.014;
    hud = `<g transform="translate(${o} ${o})">${grid({ W: B, H: B, step: B / 20, major: 4, color: "#2A7A55", opacity: 0.4 })}` +
      `<path fill="none" stroke="${P("pear")}" stroke-width="${n(sw)}" stroke-linecap="square" d="` +
      `M${n(i)} ${n(i + arm)}V${n(i)}H${n(i + arm)}M${n(B - i - arm)} ${n(i)}H${n(B - i)}V${n(i + arm)}` +
      `M${n(B - i)} ${n(B - i - arm)}V${n(B - i)}H${n(B - i - arm)}M${n(i + arm)} ${n(B - i)}H${n(i)}V${n(B - i - arm)}"/></g>`;
  }
  return `<defs><linearGradient id="${id("b")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.base[0]}"/><stop offset="1" stop-color="${a.base[1]}"/></linearGradient>` +
    `<radialGradient id="${id("g")}" gradientUnits="userSpaceOnUse" cx="${n(o + B / 2)}" cy="${n(o)}" r="${n(B * 0.66)}" gradientTransform="translate(${n(o + B / 2)} ${n(o)}) scale(1.35 1) translate(${n(-(o + B / 2))} ${n(-o)})">` +
    `<stop offset="0" stop-color="${a.glow[0]}" stop-opacity="${a.glow[1]}"/><stop offset="0.45" stop-color="${a.glow[0]}" stop-opacity="${n(a.glow[1] * 0.35)}"/><stop offset="1" stop-color="${a.glow[0]}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id("r")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a.rim[0]}" stop-opacity="${a.rim[1]}"/><stop offset="1" stop-color="${a.rim[0]}" stop-opacity="0"/></linearGradient></defs>` +
    `<rect x="${o}" y="${o}" width="${B}" height="${B}" fill="url(#${id("b")})"/>` +
    `<rect x="${o}" y="${o}" width="${B}" height="${B}" fill="url(#${id("g")})"/>` +
    `<rect x="${o}" y="${o}" width="${B}" height="${n(B * 0.09)}" fill="url(#${id("r")})"/>` + hud +
    `<g transform="translate(${o} ${o})">${motif({ W: B, H: B, size: B * 0.62, x0: B * 0.45, color: a.line[0], peak: a.line[1], id: id("m"), horizontals: 0, weight: 0.36 })}</g>` +
    grain(id("n"), o, o, B, B, 0.1) +
    place("icon", { cx: o + B / 2, cy: o + B * 0.48, width: B * markWidth, mark: a.mark });
}

/** A full-bleed app icon (iOS and the PWA's "any" icons; iOS and Android round it themselves). */
export const appIcon = (v = "night", { markWidth = 0.64 } = {}) => doc(1024, 1024, appArt(v, 1024, 0, markWidth), "Angle");

/** The same on Apple's macOS grid: an 824-unit rounded square (radius 185.4) on 1024, with the standard shadow. */
export function macos(v = "night") {
  const S = 1024, B = 824, o = 100, r = 185.4;
  return doc(S, S,
    `<defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur in="SourceAlpha" stdDeviation="14"/><feOffset dy="12"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="0.35"/></feComponentTransfer></filter>` +
    `<clipPath id="squircle"><rect x="${o}" y="${o}" width="${B}" height="${B}" rx="${r}"/></clipPath></defs>` +
    `<rect x="${o}" y="${o}" width="${B}" height="${B}" rx="${r}" filter="url(#shadow)"/>` +
    `<g clip-path="url(#squircle)">${appArt(v, B, o, 0.62)}</g>` +
    `<rect x="${o + 1}" y="${o + 1}" width="${B - 2}" height="${B - 2}" rx="${r - 1}" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="2"/>`, "Angle");
}

// ---------------------------------------------------------------- Finder folders

// A macOS Finder folder (Big Sur and later) with the Angle icon pressed into its front, the way Apple's own folders
// carry a symbol. Drawn from scratch on Apple's 1024 folder geometry (measured from the system icon), so it stays
// sharp at every size and is ours to ship. `blue` matches the system folder; the others are the brand's colours.
export const FOLDERS = {
  blue: {
    back: ["#47A5DA", "#2194D2"], shade: "#006BA8", front: ["#7CD4FB", "#72CFF9"], edge: "#5FC2F0",
    lip: ["#66C6F3", "#56BAEA"], lipHi: "#8AD7FA", lipLo: "#58BCEB",
    mark: "#4AACE4", dark: ["#2B8FCB", 0.55], light: ["#FFFFFF", 0.5],
  },
  castleton: {
    back: ["#145A3D", "#0E432D"], shade: "#03140D", front: ["#22794F", "#1C6A45"], edge: "#2E8A5F",
    lip: ["#1A6340", "#155535"], lipHi: "#319066", lipLo: "#124B30",
    mark: P("pear"), dark: ["#062014", 0.55], light: ["#FFFFFF", 0.1],
  },
  night: {
    back: ["#132B23", "#0C1D17"], shade: "#000000", front: ["#1B372D", "#163027"], edge: "#2A4B40",
    lip: ["#132A22", "#10231C"], lipHi: "#2D5145", lipLo: "#0C1B16",
    mark: P("pear"), dark: ["#000000", 0.5], light: ["#FFFFFF", 0.08],
  },
};

/** A 1024-unit Finder folder icon in one of FOLDERS' colours. */
export function folder(v = "blue") {
  const f = FOLDERS[v];
  const id = (k) => `${v}${k}`;
  const L = 42, R = 981, T = 124, F = 258, B = 913, r = 62;
  const back = `M${L} 190C${L} 152 72 ${T} 110 ${T}H300C335 ${T} 352 135 375 152C405 175 420 197 465 197H926` +
    `C956 197 ${R} 222 ${R} 252V700H${L}Z`;
  const front = `<rect x="${L}" y="${F}" width="${R - L}" height="${B - F}" rx="${r}"`;
  const lipY = 828;
  const mark = (dx, dy, fill, op = 1) =>
    `<g transform="translate(${dx} ${dy})" opacity="${op}">${place("icon", { cx: 511.5, cy: 548, width: 360, mark: fill })}</g>`;
  return doc(1024, 1024,
    `<defs>` +
    `<linearGradient id="${id("b")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f.back[0]}"/><stop offset="1" stop-color="${f.back[1]}"/></linearGradient>` +
    `<linearGradient id="${id("f")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f.front[0]}"/><stop offset="1" stop-color="${f.front[1]}"/></linearGradient>` +
    `<linearGradient id="${id("l")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f.lip[0]}"/><stop offset="1" stop-color="${f.lip[1]}"/></linearGradient>` +
    `<filter id="${id("s")}" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation="7"/><feOffset dy="6"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="0.28"/></feComponentTransfer></filter>` +
    `<filter id="${id("c")}" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<clipPath id="${id("k")}">${front}/></clipPath><clipPath id="${id("p")}"><path d="${back}"/></clipPath></defs>` +
    // the whole folder's soft shadow, then the back panel and the shade the front casts on it
    `<g filter="url(#${id("s")})"><path d="${back}"/>${front}/></g>` +
    `<path d="${back}" fill="url(#${id("b")})"/>` +
    `<g clip-path="url(#${id("p")})"><rect x="${L + 10}" y="${F - 16}" width="${R - L - 20}" height="40" rx="20" fill="${f.shade}" opacity="0.35" filter="url(#${id("c")})"/></g>` +
    // the front panel, its lip at the bottom, a lit top edge and a slightly darker rim
    `${front} fill="url(#${id("f")})"/>` +
    `<g clip-path="url(#${id("k")})">` +
    `<rect x="${L}" y="${lipY}" width="${R - L}" height="${B - lipY}" fill="url(#${id("l")})"/>` +
    `<rect x="${L}" y="${lipY - 10}" width="${R - L}" height="6" fill="${f.lipHi}" opacity="0.8"/>` +
    `<rect x="${L}" y="${lipY}" width="${R - L}" height="3" fill="${f.lipLo}" opacity="0.9"/>` +
    `<rect x="${L}" y="${lipY + 24}" width="${R - L}" height="3" fill="${f.lipHi}" opacity="0.55"/>` +
    `<rect x="${L}" y="${F}" width="${R - L}" height="5" fill="${f.lipHi}" opacity="0.9"/>` +
    grain(id("n"), L, T, R - L, B - T, 0.06) + `</g>` +
    `${front} fill="none" stroke="${f.edge}" stroke-opacity="0.55" stroke-width="4"/>` +
    // the mark, pressed in: a dark lip above, a light one below, the mark itself on top
    mark(0, -2.5, f.dark[0], f.dark[1]) + mark(0, 3, f.light[0], f.light[1]) + mark(0, 0, f.mark),
    "Angle folder");
}

// ---------------------------------------------------------------- social and wallpapers

const GROUNDS = {
  night: { ground: "night", line: "pear", peak: 1, mark: "pear", word: "white" },
  castleton: { ground: "castleton", line: "pear", peak: 0.55, mark: "white", word: "white" },
  pear: { ground: "pear", line: "night", peak: 0.28, mark: "night", word: "night" },
};

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A wide card: ground, the cover motif, and the horizontal logo at `logo` (cx, cy, width as fractions). With
 * `label` ({ title, line }), the logo moves up and the title (Michroma) and one line (Geist) sit under it, left-aligned
 * with it: a repo's GitHub social preview. */
export function card(W, H, g, { logo: l = { cx: 0.3, cy: 0.5, w: 0.36 }, size = H, x0, label } = {}) {
  const c = GROUNDS[g];
  if (label) l = { cx: 0.07 + 0.13, cy: 0.3, w: 0.26 };
  const x = n(W * (l.cx - l.w / 2));
  const text = label ? `<text x="${x}" y="${n(H * 0.62)}" font-family="Michroma" font-size="${n(H * 0.1)}" ` +
    `letter-spacing="${n(H * 0.008)}" fill="${P(c.word)}">${xml(label.title.toUpperCase())}</text>` +
    `<text x="${x}" y="${n(H * 0.73)}" font-family="Geist" font-size="${n(H * 0.047)}" fill="${P(c.word)}" ` +
    `fill-opacity="0.8">${xml(label.line)}</text>` : "";
  return doc(W, H, `<rect width="${W}" height="${H}" fill="${P(c.ground)}"/>` +
    motif({ W, H, size, x0, color: P(c.line), peak: c.peak }) +
    place("horizontal", { cx: W * l.cx, cy: H * l.cy, width: W * l.w, mark: P(c.mark), word: P(c.word) }) + text);
}

/** The AngleOS GitHub organisation's profile README cover: the horizontal logo centred over the email signature's
 * tagline (SIGNATURE.tagline, so the two can't drift), on a transparent ground so it sits on GitHub's own page.
 * `paper` (Castleton and Night) for GitHub's light theme, `night`'s Pear and white for its dark one. */
export function profile(cw) {
  const c = colourways[cw], W = 1600, H = 300;
  return doc(W, H, place("horizontal", { cx: W / 2, cy: 104, width: 640, mark: P(c.mark), word: P(c.word) }) +
    `<text x="${W / 2}" y="246" text-anchor="middle" font-family="Geist" font-size="40" fill="${P(c.word)}">` +
    `${xml(SIGNATURE.tagline.join(" \u2022 "))}</text>`, `Angle: ${SIGNATURE.tagline.join(", ")}`);
}

/** Desktop wallpaper: the guide's cover (p. 1), with the small horizontal logo top left. */
export function desktop(W, H, g) {
  const c = GROUNDS[g];
  const lw = W * 0.105;
  return doc(W, H, `<rect width="${W}" height="${H}" fill="${P(c.ground)}"/>` +
    motif({ W, H, color: P(c.line), peak: c.peak }) +
    place("horizontal", { cx: W * 0.078 + lw / 2, cy: H * 0.153, width: lw, mark: P(c.mark), word: P(c.word) }));
}

/** Phone wallpaper: the motif from the bottom right, the icon low and centred under the clock's space. */
export function phone(W, H, g) {
  const c = GROUNDS[g];
  const size = W * 1.15;
  return doc(W, H, `<rect width="${W}" height="${H}" fill="${P(c.ground)}"/>` +
    motif({ W, H, size, x0: W - size * 0.92, color: P(c.line), peak: c.peak }) +
    place("icon", { cx: W / 2, cy: H * 0.56, width: W * 0.3, mark: P(c.mark) }));
}

// ---------------------------------------------------------------- brand board

/** One-glance board for the README: the cover, the palette, and the avatars. */
export function board() {
  const W = 2400, H = 1350;
  const hero = `<g>${motif({ W, H: 820, color: P("pear") })}</g>`;
  const sw = ["pear", "castleton", "night", "jet", "silver", "white"];
  const cell = (W - 160 - 5 * 24) / 6;
  const swatches = sw.map((k, i) => {
    const x = 80 + i * (cell + 24);
    const ink = ["pear", "silver", "white"].includes(k) ? P("night") : "#FFFFFF";
    return `<rect x="${n(x)}" y="880" width="${n(cell)}" height="200" rx="18" fill="${P(k)}" stroke="#FFFFFF" stroke-opacity="${k === "night" ? 0.14 : 0}" stroke-width="2"/>` +
      `<text x="${n(x + 26)}" y="1036" font-family="Geist" font-weight="600" font-size="30" fill="${ink}">${palette[k].name}</text>` +
      `<text x="${n(x + 26)}" y="1066" font-family="Geist Mono" font-size="22" fill="${ink}" fill-opacity="0.75">${palette[k].hex}</text>`;
  }).join("");
  const av = ["night", "jet", "castleton", "pear", "silver", "paper"].map((k, i) => {
    const c = colourways[k];
    const x = 80 + i * (cell + 24);
    return `<rect x="${n(x)}" y="1110" width="${n(cell)}" height="180" rx="18" fill="${P(c.ground)}" stroke="#FFFFFF" stroke-opacity="${["night", "paper"].includes(k) ? 0.14 : 0}" stroke-width="2"/>` +
      place("horizontal", { cx: x + cell / 2, cy: 1200, width: cell * 0.7, mark: P(c.mark), word: P(c.word) });
  }).join("");
  return doc(W, H, `<rect width="${W}" height="${H}" fill="${P("night")}"/>${hero}` +
    place("horizontal", { cx: 80 + 340, cy: 300, width: 680, mark: P("pear"), word: "#FFFFFF" }) +
    `<text x="80" y="470" font-family="Michroma" font-size="44" letter-spacing="6" fill="#FFFFFF">BRAND SYSTEM</text>` +
    `<text x="80" y="530" font-family="Geist Mono" font-size="24" letter-spacing="2" fill="${P("pear")}">MARKS · COLOUR · TYPE · MOTIF · ASSETS</text>` +
    swatches + av, "Angle brand board");
}
