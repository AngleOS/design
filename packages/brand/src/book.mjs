// The brand book: dist/index.html, generated with everything else so it never drifts from the assets. Open it from
// a checkout (it loads ../fonts and the files next to it); no build step or server needed.
import { CLEAR, MIN_WIDTH, colourways, contrast, logoRules, lockups, motif, n, palette, place, rgb, scales, type } from "../lib/brand.js";
import { APP_ICONS } from "./compose.mjs";

const P = (k) => palette[k].hex;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const kb = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const svg = (w, h, body, cls = "") => `<svg class="${cls}" viewBox="0 0 ${n(w)} ${n(h)}" aria-hidden="true">${body}</svg>`;

const QUICK = [
  ["1Password vault: Angle", "avatar/angle-avatar-silver-512.png", "Jet on Silver, the AngleOS GitHub picture"],
  ["1Password vaults: Automation", "infra/angle-infra-512.png", "or the host's own: infra/angle-infra-<host>-512.png"],
  ["Account picture", "avatar/angle-avatar-night-1024.png", "GitHub, Slack, Mattermost, X: any square"],
  ["App icon", "app-icon/options/angle-app-night-1024.png", "iOS / PWA; macOS: angle.icns"],
  ["Finder folder", "folder/angle-folder-blue-512.png", "Get Info on a folder, click its icon, paste folder/angle-folder-&lt;colour&gt;.icns"],
  ["Logo for slides and docs", "logo/png/angle-horizontal-night.png", "transparent; on light: -paper or -light"],
  ["Link preview", "social/og-night.png", "1200×630 Open Graph image"],
  ["Desktop wallpaper", "wallpaper/angle-night-5k.png", "also 4K, MacBook Pro 14/16, iPhone"],
  ["Web tokens", "tokens/angle.css", "CSS variables; also Tailwind v4, Sass, JSON, ASE, GPL"],
];

const DONTS = logoRules.dont.map((r) => r.text);

export function book(manifest) {
  const files = (group) => manifest.filter((e) => e.group === group);
  const has = (p) => manifest.some((e) => e.path === p);
  const agPreviews = [
    "angle-games/angle-games-brand-board.png",
    "angle-games/social/og-dusk.png",
    "angle-games/social/og-cream.png",
    "angle-games/social/x-header.png",
    "angle-games/social/linkedin-banner.png",
    "angle-games/DESIGN.md",
    "angle-games/CONTRAST.md",
  ];
  for (const [, p] of QUICK) if (!has(p)) throw new Error(`brand book: quick pick ${p} isn't built`);
  for (const p of agPreviews) if (!has(p)) throw new Error(`brand book: Angle Games preview ${p} isn't built`);

  const logoTile = (name, cw) => {
    const c = colourways[cw];
    const l = lockups[name];
    const W = 400, H = 220, width = name === "horizontal" ? 280 : name === "vertical" ? 150 : name === "icon" ? 150 : 220;
    return `<figure class="tile" style="background:${c.ground ? P(c.ground) : "#555"}">${svg(W, H, place(name, { cx: W / 2, cy: H / 2, width, mark: P(c.mark), word: P(c.word) }))}` +
      `<figcaption>${name}${l ? "" : ""}</figcaption></figure>`;
  };

  const clearSpace = (() => {
    const s = 6, l = lockups.horizontal, pad = CLEAR * s;
    const W = l.w * s + pad * 2 + 40, H = l.h * s + pad * 2 + 40;
    return svg(W, H, `<rect x="20" y="20" width="${n(l.w * s + pad * 2)}" height="${n(l.h * s + pad * 2)}" fill="none" stroke="${P("pear")}" stroke-dasharray="6 6" stroke-opacity="0.6"/>` +
      `<rect x="20" y="20" width="${n(pad)}" height="${n(pad)}" fill="${P("pear")}" fill-opacity="0.18"/>` +
      `<text x="${n(20 + pad / 2)}" y="${n(20 + pad / 2 + 6)}" text-anchor="middle" font-family="Geist Mono" font-size="16" fill="${P("pear")}">x</text>` +
      `<g transform="translate(${n(20 + pad)} ${n(20 + pad)}) scale(${s})">${l.draw(P("pear"), "#FFFFFF")}</g>`, "wide");
  })();

  const swatch = ([k, c]) => {
    const onNight = contrast(c.hex, P("night")).toFixed(1), onWhite = contrast(c.hex, "#FFFFFF").toFixed(1);
    const ink = contrast(c.hex, P("night")) > 7 ? P("night") : "#FFFFFF";
    return `<div class="swatch"><div class="chip" style="background:${c.hex};color:${ink}"><b>${c.name}</b><span>${c.hex}</span></div>` +
      `<dl><dt>RGB</dt><dd>${rgb(c.hex).join(", ")}</dd><dt>Role</dt><dd>${esc(c.role)}</dd>` +
      `<dt>Contrast</dt><dd>${onNight}:1 on Night · ${onWhite}:1 on white</dd></dl></div>`;
  };
  const scaleRow = (k) => `<div class="scale"><span class="label">${palette[k].name}</span>` +
    Object.entries(scales[k]).map(([step, h]) => `<div style="background:${h};color:${contrast(h, "#000000") >= contrast(h, "#FFFFFF") ? "#000000" : "#FFFFFF"}" title="${h}"><b>${step}</b><span>${h}</span></div>`).join("") + "</div>";

  const group = (title, g, note = "") => {
    const list = files(g);
    if (!list.length) return "";
    return `<details><summary>${title} <span>${list.length} files</span></summary>${note ? `<p>${note}</p>` : ""}<table>` +
      list.map((e) => `<tr><td><a href="${e.path}" download>${e.path}</a></td><td>${e.w ? `${e.w}×${e.h}` : ""}</td><td>${kb(e.bytes)}</td><td>${esc(e.note)}</td></tr>`).join("") +
      "</table></details>";
  };

  const hero = svg(1600, 640, motif({ W: 1600, H: 640, color: P("pear"), id: "hero" }), "hero-lines");
  const nav = ["Start", "Logo", "Colour", "Type", "Motif", "Icons", "Infra", "Photo", "Angle Games", "Files"];
  const slug = (s) => s.toLowerCase().replace(/\s+/g, "-");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Angle Brand</title>
<meta name="description" content="Angle's marks, colour, type, motif and every asset, generated by AngleOS/design.">
<meta name="theme-color" content="${P("night")}">
<link rel="icon" href="app-icon/favicon.svg" type="image/svg+xml">
<style>
@font-face { font-family: "Geist"; src: url(../fonts/geist/Geist-Regular.woff2) format("woff2"); font-weight: 400; }
@font-face { font-family: "Geist"; src: url(../fonts/geist/Geist-Medium.woff2) format("woff2"); font-weight: 500; }
@font-face { font-family: "Geist"; src: url(../fonts/geist/Geist-SemiBold.woff2) format("woff2"); font-weight: 600; }
@font-face { font-family: "Geist"; src: url(../fonts/geist/Geist-Bold.woff2) format("woff2"); font-weight: 700; }
@font-face { font-family: "Geist Mono"; src: url(../fonts/geist/GeistMono-Regular.woff2) format("woff2"); font-weight: 400; }
@font-face { font-family: "Geist Mono"; src: url(../fonts/geist/GeistMono-Medium.woff2) format("woff2"); font-weight: 500; }
@font-face { font-family: "Michroma"; src: url(../fonts/michroma/Michroma-Regular-latin.woff2) format("woff2"); }
:root {
  --night: ${P("night")}; --pear: ${P("pear")}; --castleton: ${P("castleton")}; --jet: ${P("jet")}; --silver: ${P("silver")};
  --ink: #EEF2EF; --muted: #9BA8A2; --line: rgba(255,255,255,.09); --panel: #0C1A15;
  color-scheme: dark;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 72px; }
body { margin: 0; background: var(--night); color: var(--ink); font: 16px/1.6 "Geist", ui-sans-serif, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
::selection { background: var(--pear); color: var(--night); }
a { color: var(--pear); text-underline-offset: 3px; }
code, .mono { font-family: "Geist Mono", ui-monospace, monospace; font-size: .88em; }
header { position: sticky; top: 0; z-index: 9; display: flex; gap: 24px; align-items: center; padding: 14px clamp(16px, 4vw, 48px);
  background: rgba(7,18,15,.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-bottom: 1px solid var(--line); }
header svg { height: 18px; width: auto; flex: none; }
header nav { min-width: 0; display: flex; gap: 18px; overflow-x: auto; scrollbar-width: none; font: 500 12px/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; }
header nav a { color: var(--muted); text-decoration: none; white-space: nowrap; }
header nav a:hover { color: var(--pear); }
.hero { position: relative; overflow: hidden; padding: clamp(64px, 12vw, 160px) clamp(16px, 4vw, 48px) clamp(56px, 9vw, 120px); border-bottom: 1px solid var(--line); }
.hero-lines { position: absolute; inset: 0; width: 100%; height: 100%; }
.hero > *:not(svg) { position: relative; }
h1, h2 { font-family: "Michroma", "Geist", sans-serif; font-weight: 400; text-transform: uppercase; letter-spacing: .06em; line-height: 1.15; margin: 0; }
h1 { font-size: clamp(34px, 6.4vw, 76px); max-width: 12ch; }
h2 { font-size: clamp(22px, 3vw, 32px); margin-bottom: 8px; }
h3 { font: 600 13px/1 "Geist Mono", monospace; letter-spacing: .14em; text-transform: uppercase; color: var(--pear); margin: 40px 0 16px; }
.lede { max-width: 60ch; color: var(--muted); font-size: 18px; margin: 20px 0 0; }
.eyebrow { font: 500 12px/1 "Geist Mono", monospace; letter-spacing: .2em; color: var(--pear); text-transform: uppercase; margin-bottom: 20px; }
section { padding: clamp(48px, 8vw, 96px) clamp(16px, 4vw, 48px); border-bottom: 1px solid var(--line); max-width: 1400px; margin: 0 auto; }
section > p { max-width: 68ch; color: var(--muted); }
.grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--min, 260px)), 1fr)); }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; transition: border-color .2s, transform .2s; }
.card:hover { border-color: rgba(227,239,38,.45); transform: translateY(-2px); }
.card img { width: 100%; aspect-ratio: 16/10; object-fit: contain; background: #13241D; display: block; }
.card div { padding: 14px 16px 16px; }
.card b { display: block; font-weight: 600; }
.card code { color: var(--pear); word-break: break-all; }
.card small { display: block; color: var(--muted); margin-top: 4px; }
.tile { margin: 0; border-radius: 14px; overflow: hidden; border: 1px solid var(--line); position: relative; }
.tile svg { display: block; width: 100%; height: auto; }
.tile figcaption { position: absolute; left: 12px; bottom: 10px; font: 500 11px/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; opacity: .55; color: #fff; mix-blend-mode: difference; }
.wide { width: 100%; max-width: 760px; height: auto; display: block; background: var(--panel); border-radius: 16px; border: 1px solid var(--line); }
.cw { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
.cw figure { margin: 0; }
.cw img { width: 100%; display: block; border-radius: 14px; border: 1px solid var(--line); }
.cw figcaption { font-size: 14px; color: var(--muted); margin-top: 8px; }
.cw figcaption b { color: var(--ink); font-weight: 600; }
.swatch { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
.chip { height: 150px; padding: 16px; display: flex; flex-direction: column; justify-content: flex-end; }
.chip b { font-weight: 600; font-size: 18px; } .chip span { font: 500 14px "Geist Mono", monospace; opacity: .8; }
.swatch dl { margin: 0; padding: 14px 16px; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; font-size: 14px; }
.swatch dt { color: var(--muted); font: 500 11px/1.9 "Geist Mono", monospace; letter-spacing: .1em; text-transform: uppercase; }
.swatch dd { margin: 0; }
.scale { display: flex; border-radius: 12px; overflow: hidden; margin-top: 12px; font: 500 11px/1.3 "Geist Mono", monospace; }
.scale > div { flex: 1; min-width: 0; padding: 40px 6px 8px; } .scale span:not(.label) { display: block; opacity: .75; overflow: hidden; text-overflow: ellipsis; }
.scale .label { writing-mode: vertical-rl; transform: rotate(180deg); padding: 8px 6px; background: var(--panel); color: var(--muted); }
.spec { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 28px; margin-bottom: 16px; }
.spec .meta { font: 500 12px/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin-bottom: 18px; }
.spec .d { font-family: "Michroma"; font-size: clamp(28px, 5vw, 56px); text-transform: uppercase; letter-spacing: .06em; line-height: 1.1; }
.spec .s { font-size: clamp(22px, 3vw, 36px); font-weight: 600; letter-spacing: -.01em; line-height: 1.2; }
.spec .m { font-family: "Geist Mono"; font-size: 18px; color: var(--pear); }
.weights { display: flex; flex-wrap: wrap; gap: 20px; margin-top: 16px; font-size: 20px; color: var(--muted); }
.rules { list-style: none; padding: 0; display: grid; gap: 10px; max-width: 80ch; }
.rules li { padding: 12px 16px 12px 44px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; position: relative; }
.rules li::before { content: "✕"; position: absolute; left: 16px; color: #FF6B5E; font-weight: 700; }
.icons { display: grid; gap: 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); }
.icons figure { margin: 0; text-align: center; }
.icons img { width: 100%; display: block; }
.icons img.ios { border-radius: 22.5%; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
.icons figcaption { margin-top: 10px; font: 500 12px/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.icons a { text-decoration: none; }
details { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; margin-bottom: 10px; }
summary { cursor: pointer; padding: 14px 18px; font-weight: 600; list-style: none; display: flex; justify-content: space-between; }
summary span { color: var(--muted); font: 500 12px "Geist Mono", monospace; }
details[open] summary { border-bottom: 1px solid var(--line); }
details p { padding: 0 18px; color: var(--muted); }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
td { padding: 8px 18px; border-top: 1px solid var(--line); vertical-align: top; }
td:first-child { font-family: "Geist Mono", monospace; word-break: break-all; }
td:nth-child(2), td:nth-child(3) { white-space: nowrap; color: var(--muted); font-family: "Geist Mono", monospace; }
td:last-child { color: var(--muted); }
@media (max-width: 640px) { td:nth-child(4) { display: none; } header nav { gap: 14px; } .hero-lines { opacity: .3; } }
footer { padding: 40px clamp(16px, 4vw, 48px) 64px; color: var(--muted); font-size: 14px; max-width: 1400px; margin: 0 auto; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } .card { transition: none; } }
</style>
</head>
<body>
<header>${svg(lockups.horizontal.w, lockups.horizontal.h, lockups.horizontal.draw(P("pear"), "#FFFFFF"))}
<nav>${nav.map((s) => `<a href="#${slug(s)}">${s}</a>`).join("")}</nav></header>

<div class="hero" id="start">${hero}
<div class="eyebrow">AngleOS / brand</div>
<h1>Angle brand system</h1>
<p class="lede">The marks, colour, type and motif, and every asset rendered from them: logos, account pictures, app
icons, social cards, wallpapers and design tokens. One source (<code>lib/brand.js</code>); <code>npm run build</code> renders the rest.</p>
</div>

<section>
<h2>I need…</h2>
<p>The file for the common jobs. Everything else is under <a href="#files">Files</a>.</p>
<div class="grid">${QUICK.map(([t, p, note]) => `<a class="card" href="${p}" download style="text-decoration:none;color:inherit">` +
    `${/\.(png|svg)$/.test(p) ? `<img src="${p}" alt="" loading="lazy">` : `<img src="social/og-night.png" alt="" loading="lazy">`}` +
    `<div><b>${t}</b><code>${p}</code><small>${esc(note)}</small></div></a>`).join("")}</div>
</section>

<section id="logo">
<h2>Logo</h2>
<p>The icon is a 45° form with softly rounded inner corners; the wordmark is a wide, square-cornered ANGLE. Together
they make the horizontal logo, the default. The vertical logo suits square and compact spaces, the icon alone small
spaces or an established context, and the wordmark alone a place the icon already appears (guide p. 8).</p>
<div class="grid" style="--min:220px">${["horizontal", "vertical", "icon", "wordmark"].map((l) => logoTile(l, "night")).join("")}</div>
<h3>Colourways</h3>
<p>Only these. Each is the logo's colour on its ground; the mono ones are for photos and non-brand grounds.</p>
<div class="cw">${Object.entries(colourways).filter(([, c]) => c.ground).map(([k, c]) =>
    `<figure><a href="logo/png/angle-horizontal-${k}.png" download><img src="logo/plate/angle-horizontal-${k}.png" alt="Angle logo, ${k}" loading="lazy"></a>` +
    `<figcaption><b>${k}</b> · ${palette[c.mark].name} + ${palette[c.word].name} on ${palette[c.ground].name}${c.note ? ` · ${c.note}` : ""}</figcaption></figure>`).join("")}</div>
<h3>Clear space and size</h3>
<p>Keep at least <b>x</b>, the wordmark's cap height, clear on every side. Smallest on screen: horizontal
${MIN_WIDTH.horizontal} px wide, vertical ${MIN_WIDTH.vertical} px, icon ${MIN_WIDTH.icon} px, wordmark ${MIN_WIDTH.wordmark} px.</p>
${clearSpace}
<h3>Don't</h3>
<ul class="rules">${DONTS.map((d) => `<li>${d}</li>`).join("")}</ul>
</section>

<section id="colour">
<h2>Colour</h2>
<p>Pear is the energy: the mark, accents, the lines. Castleton is depth and trust. Night is the default ground.
Keep Pear to accents and marks; it is a light, not a fill for text.</p>
<div class="grid" style="--min:230px">${Object.entries(palette).map(swatch).join("")}</div>
<h3>Tints and shades</h3>
${Object.keys(scales).map(scaleRow).join("")}
<p>As files: <a href="tokens/angle.css">angle.css</a> · <a href="tokens/tailwind.css">tailwind.css</a> ·
<a href="tokens/angle.scss">angle.scss</a> · <a href="tokens/angle.tokens.json">angle.tokens.json</a> ·
<a href="tokens/angle.ase" download>angle.ase</a> · <a href="tokens/angle.gpl" download>angle.gpl</a></p>
</section>

<section id="type">
<h2>Type</h2>
<div class="spec"><div class="meta">Display · ${type.display.family} · ${esc(type.display.use)}</div><div class="d">Built at an angle</div>
<p style="color:var(--muted);margin:14px 0 0;font-size:14px">Stands in for ${esc(type.display.stands_in_for)}.</p></div>
<div class="spec"><div class="meta">Sans · ${type.sans.family} · ${type.sans.use}</div><div class="s">Precision, speed and clarity: the interface gets out of the way.</div>
<div class="weights"><span style="font-weight:400">Regular</span><span style="font-weight:500">Medium</span><span style="font-weight:600">SemiBold</span><span style="font-weight:700">Bold</span></div></div>
<div class="spec"><div class="meta">Mono · ${type.mono.family} · ${type.mono.use}</div><div class="m">$ angle deploy --env production ✓</div></div>
<p>Fonts: <code>fonts/</code> (woff2 for the web, ttf to install). Geist and Michroma are under the SIL Open Font Licence.</p>
</section>

<section id="motif">
<h2>Motif</h2>
<p>45° lines express direction and speed; horizontal lines, structure. The cover composition has them rising from a
corner and fading out (guide pp. 1, 20–22). Use it on brand surfaces: sign-in, the site, social cards, wallpapers.
Keep it out of working UI.</p>
<div class="cw">${["og-night", "og-castleton", "og-pear"].map((k) => `<figure><img src="social/${k}.png" alt="" loading="lazy"><figcaption><b>${k}</b></figcaption></figure>`).join("")}</div>
</section>

<section id="icons">
<h2>App icons</h2>
<p>One flagship style (angle-ai's Home Screen icon): a ground lit from the top, a rim of light, thin 45° lines and
the mark. Night is the default; the rest are options per product or surface. Each comes as a full-bleed square
(iOS and PWA round it) and on the macOS grid.</p>
<div class="icons">${Object.keys(APP_ICONS).map((v) => `<figure><a href="app-icon/options/angle-app-${v}-1024.png" download>` +
    `<img class="ios" src="app-icon/options/angle-app-${v}-180.png" alt="${v}" loading="lazy"></a><figcaption>${v}</figcaption></figure>`).join("")}</div>
<h3>macOS</h3>
<div class="icons">${Object.keys(APP_ICONS).map((v) => `<figure><a href="app-icon/options/angle-app-${v}-macos-1024.png" download>` +
    `<img src="app-icon/options/angle-app-${v}-macos-1024.png" alt="${v}" loading="lazy"></a><figcaption>${v}</figcaption></figure>`).join("")}</div>
</section>

<section id="infra">
<h2>Infrastructure</h2>
<p>An Angle resource that isn't a product (the 1Password Automation vaults, hosts, internal services) wears the
infrastructure badge: a blueprint grid, HUD brackets and the glowing mark, labelled with what it is.</p>
<div class="icons" style="--min:200px">${files("infra").filter((e) => e.path.endsWith("-512.png")).map((e) =>
    `<figure><a href="${e.path.replace("-512", "-1024")}" download><img src="${e.path}" alt="" loading="lazy" style="border-radius:18px"></a>` +
    `<figcaption>${e.path.replace("infra/angle-", "").replace("-512.png", "")}</figcaption></figure>`).join("")}</div>
</section>

${has("photography/full/angle-hq-1920.jpg") ? `<section id="photo">
<h2>Photography</h2>
<p>Angle HQ: a fictional office building wearing the logo. The whole frame at five widths in lossless (PNG, WebP)
and lossy (JPEG, WebP, HEIC) formats, and crops for screens. The untouched 7600×4276 original is
<code>photography/angle-hq/angle-hq-master.png</code>.</p>
<a href="photography/full/angle-hq-7600.png" download><img src="photography/full/angle-hq-1920.webp" alt="Angle HQ" loading="lazy" style="width:100%;border-radius:16px;display:block"></a>
<div class="cw" style="margin-top:16px">${["iphone-pro-max", "square", "macbook-pro-16"].map((k) => `<figure><a href="photography/wallpaper/angle-hq-${k}.png" download>` +
    `<img src="photography/wallpaper/angle-hq-${k}.jpg" alt="" loading="lazy" style="max-height:420px;object-fit:cover"></a><figcaption><b>${k}</b></figcaption></figure>`).join("")}</div>
</section>` : ""}

<section id="angle-games">
<h2>Angle Games</h2>
<p>A client brand built on Angle's marks, shipped at <code>@angleos/brand/angle-games</code>: Angle's icon and wordmark
unchanged, plus a twinkle and a lowercase “games” in Nunito SemiBold, with Cream (light) and Dusk (dark) themes for
web and Godot 4. See <a href="angle-games/DESIGN.md">DESIGN.md</a> and <a href="angle-games/CONTRAST.md">CONTRAST.md</a>.</p>
<a href="angle-games/angle-games-brand-board.png" download><img src="angle-games/angle-games-brand-board.png" alt="Angle Games brand board" loading="lazy" style="width:100%;border-radius:16px;display:block"></a>
<h3>Social</h3>
<div class="cw" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,460px),1fr))">${[
    ["og-dusk", "1200×630", "Angle Games Open Graph card, dusk"],
    ["og-cream", "1200×630", "Angle Games Open Graph card, cream"],
    ["x-header", "1500×500", "Angle Games X header"],
    ["linkedin-banner", "1584×396", "Angle Games LinkedIn banner"],
  ].map(([k, dim, alt]) => `<figure><a href="angle-games/social/${k}.png" download><img src="angle-games/social/${k}.png" alt="${alt}" loading="lazy"></a><figcaption><b>${k}</b> · ${dim}</figcaption></figure>`).join("")}</div>
</section>

<section id="files">
<h2>Files</h2>
<p>Everything in <code>dist/</code>, generated. Click to download.</p>
${group("Logos", "logo", "Every lockup in every colourway, transparent. <code>angle-&lt;lockup&gt;.svg</code> takes CSS <code>color</code>.")}
${group("Logo plates", "plate", "The logo on its ground with clear space, 16:9: slides, docs, press.")}
${group("Avatars", "avatar", "Square account pictures: the icon fits a circle crop.")}
${group("Infrastructure", "infra")}
${group("App icons", "app-icon", "Drop-in set for a web app: favicon, Apple touch icon, PWA icons, badge, manifest, macOS icns.")}
${group("App icon options", "app-option")}
${group("Finder folders", "folder", "macOS folder icons with the Angle icon pressed in: <code>blue</code> matches the system folder. Get Info, click the icon, paste the <code>.icns</code>.")}
${group("Social", "social")}
${group("Email", "email")}
${group("Email signature", "signature", "Open <code>signature/index.html</code> to make a signature: everything stays in the browser. Served at https://cdn.anglehq.net/brand/signature/index.html.")}
${group("Wallpapers", "wallpaper")}
${group("Photography", "photo", "Angle HQ. <code>-lossless.webp</code> and <code>.png</code> are lossless; <code>.jpg</code>, <code>.webp</code> and <code>.heic</code> lossy.")}
${group("Tokens and swatches", "tokens")}
${group("Board", "board")}
${group("Angle Games (client brand)", "angle-games", "A client brand built on Angle's marks: logos, app icons, social art, the <code>@angleos/brand/angle-games/theme.css</code> theme and tokens, <code>DESIGN.md</code>, and Godot 4 themes and fonts. Its contrast report and board are in <code>angle-games/</code>.")}
</section>

<footer>The Angle name, logo, icon and wordmark are Angle's trademarks (<code>TRADEMARKS.md</code>). Source: the owner's
<i>Branding Guidelines_Angle.pdf</i> in <code>guidelines/</code>. Generated by <code>AngleOS/design</code>; don't edit by hand.</footer>
</body>
</html>
`;
}
