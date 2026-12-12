// Renders dist/ from src/: `npm run build`. dist/ is committed so anyone (or any tool) can take a file without
// building; CI rebuilds and fails when it's stale. Never edit dist/ by hand.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { colourways, palette, scales, rgb, lockups, type } from "../lib/brand.js";
import * as C from "./compose.mjs";
import { ase, gpl, icns, ico, jpegSize, pngAsync as png, pngSize } from "./formats.mjs";
import { tokens } from "./tokens.mjs";
import { book } from "./book.mjs";
import { designMd } from "./design.mjs";
import { installerScript, signaturePage } from "./signature.mjs";
import { cdnFonts } from "./fonts.mjs";
import { cdnIndex, cdnLlmsTxt } from "./cdn.mjs";
import { buildAngleGames } from "./angle-games/build.mjs";
import { keycloakTheme } from "./keycloak.mjs";
import { compileBrandManifestValidator, formatBrandManifestSchema } from "./manifest-schema.mjs";

const DIST = new URL("../dist/", import.meta.url).pathname;
const manifest = [];

/** Writes dist/<path> and records it: `group` and `note` feed the brand book and README. */
function out(path, data, group, note = "") {
  mkdirSync(dirname(DIST + path), { recursive: true });
  writeFileSync(DIST + path, data);
  const e = { path, group, note, bytes: Buffer.byteLength(data) };
  if (path.endsWith(".png")) Object.assign(e, pngSize(data));
  manifest.push(e);
}
/** An SVG and its PNGs at `widths`, rendered sequentially so native resvg buffers are reclaimed between renders. */
async function art(base, svg, group, widths, note = "") {
  out(`${base}.svg`, svg, group, note);
  for (const w of widths) out(`${base}${widths.length > 1 ? `-${w}` : ""}.png`, await png(svg, w), group, note);
}
/** A macOS .icns rendered sequentially across all required icon sizes. */
async function icnsFromSvg(svg) {
  const bySize = {};
  for (const s of [16, 32, 64, 128, 256, 512, 1024]) bySize[s] = await png(svg, s);
  return icns(bySize);
}

// Clear dist/ except photography/, which photography/*/make.sh writes (it needs ImageMagick; the rest doesn't).
mkdirSync(DIST, { recursive: true });
for (const f of readdirSync(DIST)) if (f !== "photography") rmSync(DIST + f, { recursive: true, force: true });
const walk = (dir) => readdirSync(DIST + dir, { withFileTypes: true }).filter((d) => !d.name.startsWith(".")).flatMap((d) =>
  d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]);
try {
  for (const path of walk("photography").sort()) {
    const data = readFileSync(DIST + path);
    const size = path.endsWith(".png") ? pngSize(data) : path.endsWith(".jpg") ? jpegSize(data) : {};
    manifest.push({ path, group: "photo", note: path.includes("/full/") ? "the whole frame" : "cropped for a screen", bytes: data.length, ...size });
  }
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}

// Logos: every lockup in every colourway (the icon and wordmark have one colour each, so once per colour).
for (const name of Object.keys(lockups)) {
  out(`logo/svg/angle-${name}.svg`, C.logoCurrent(name), "logo", "currentColor: takes the CSS text colour");
  const seen = new Set();
  for (const [cw, c] of Object.entries(colourways)) {
    const key = name === "icon" ? c.mark : name === "wordmark" ? c.word : cw;
    if (seen.has(key)) continue;
    seen.add(key);
    const svg = C.logo(name, name === "icon" || name === "wordmark" ? key : cw);
    const width = { horizontal: 2048, vertical: 1200, icon: 1024, wordmark: 2048 }[name];
    out(`logo/svg/angle-${name}-${key}.svg`, svg, "logo", c.note ?? "");
    out(`logo/png/angle-${name}-${key}.png`, await png(svg, width), "logo", c.note ?? "");
  }
}
for (const [cw, c] of Object.entries(colourways)) {
  if (!c.ground) continue;
  for (const name of ["horizontal", "vertical"]) await art(`logo/plate/angle-${name}-${cw}`, C.plate(name, cw), "plate", [1600], c.note ?? "");
}

// Avatars: account pictures and vault icons.
for (const cw of ["silver", "night", "jet", "castleton", "pear", "paper"]) {
  await art(`avatar/angle-avatar-${cw}`, C.avatar(cw), "avatar", [512, 1024], colourways[cw].note ?? "");
}

// Infrastructure: the Automation vaults, hosts, services.
await art("infra/angle-infra", C.infra(), "infra", [512, 1024], "1Password Automation vaults; any infrastructure resource");
for (const host of ["ca-macbook", "ca-server", "ca-server-2"]) {
  await art(`infra/angle-infra-${host}`, C.infra(host.toUpperCase()), "infra", [512, 1024], `the ${host} vault and host`);
}

// App icons: browsers, iOS, Android/PWA, macOS.
const faviconSvg = C.tile(32, { radius: 0.22, markWidth: 0.8 });
out("app-icon/favicon.svg", faviconSvg, "app-icon", "<link rel=icon type=image/svg+xml>");
const faviconPngs = [];
for (const s of [16, 32, 48]) faviconPngs.push(await png(C.tile(s, { radius: 0.18, markWidth: s === 16 ? 0.86 : 0.8 }), s));
const faviconIco = ico(faviconPngs);
out("app-icon/favicon.ico", faviconIco, "app-icon", "16, 32, 48");
const app = C.appIcon("night");
out("app-icon/apple-touch-icon.png", await png(app, 180), "app-icon", "iOS home screen: full bleed, iOS rounds it");
for (const s of [192, 512]) {
  out(`app-icon/icon-${s}.png`, await png(app, s), "app-icon", "PWA manifest, purpose any");
  out(`app-icon/icon-maskable-${s}.png`, await png(C.appIcon("night", { markWidth: 0.56 }), s), "app-icon", "PWA manifest, purpose maskable: mark inside the safe zone");
}
out("app-icon/badge-96.png", await png(C.badge(), 96), "app-icon", "notification badge: white on transparency");
const mac = C.macos("night");
out("app-icon/macos.svg", mac, "app-icon", "macOS icon grid");
out("app-icon/angle.icns", await icnsFromSvg(mac), "app-icon", "macOS app bundle icon");
// The flagship style in every colourway, as an iOS/PWA square and a macOS icon, for picking per product or surface.
for (const v of Object.keys(C.APP_ICONS)) {
  await art(`app-icon/options/angle-app-${v}`, C.appIcon(v), "app-option", [1024, 180], `${v}: iOS / PWA, full bleed`);
  out(`app-icon/options/angle-app-${v}-macos-1024.png`, await png(C.macos(v), 1024), "app-option", `${v}: macOS grid`);
}
out("app-icon/site.webmanifest", JSON.stringify({
  name: "Angle", short_name: "Angle", theme_color: palette.night.hex, background_color: palette.night.hex, display: "standalone",
  icons: [192, 512].flatMap((s) => [
    { src: `icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" },
    { src: `icon-maskable-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "maskable" },
  ]),
}, null, 2) + "\n", "app-icon", "a starting manifest");

// Finder folders: Get Info on a folder, click its icon, paste the .icns (or drag it on).
for (const v of Object.keys(C.FOLDERS)) {
  const svg = C.folder(v);
  await art(`folder/angle-folder-${v}`, svg, "folder", [512, 1024], `${v}: a folder's PNG`);
  out(`folder/angle-folder-${v}.icns`, await icnsFromSvg(svg), "folder",
    `${v}: Finder folder icon (Get Info → paste)`);
}

// Social.
for (const g of ["night", "castleton", "pear"]) await art(`social/og-${g}`, C.card(1200, 630, g), "social", [1200], "Open Graph / link preview, 1200×630");
await art("social/github-social-preview", C.card(1280, 640, "night"), "social", [1280], "GitHub repo social preview, 1280×640");
// The AngleOS org profile README (AngleOS/.github profile/README.md) shows one per GitHub theme in a <picture>.
for (const [cw, theme] of [["paper", "light"], ["night", "dark"]])
  await art(`social/github-profile-${theme}`, C.profile(cw), "social", [1600], `AngleOS GitHub profile cover, GitHub's ${theme} theme, shown 800 wide`);
// One per public repo: upload in the repo's Settings → General → Social preview (GitHub has no API for it).
for (const [repo, line] of [["design", "Brand, design tokens and React components"], ["filmkit", "A brief in; finished films out, in four aspect ratios"]])
  await art(`social/github-${repo}`, C.card(1280, 640, "night", { label: { title: repo, line } }), "social", [1280], `GitHub social preview for AngleOS/${repo}, 1280×640`);
await art("social/x-header", C.card(1500, 500, "night", { logo: { cx: 0.42, cy: 0.46, w: 0.3 } }), "social", [1500], "X / Twitter header, 1500×500");
await art("social/linkedin-banner", C.card(1584, 396, "night", { logo: { cx: 0.47, cy: 0.5, w: 0.26 } }), "social", [1584], "LinkedIn banner, 1584×396");
for (const cw of ["light", "night"]) out(`email/angle-email-logo-${cw}.png`, await png(C.emailLogo(cw), 800), "email", "email header, shown 400 px wide (2×)");
out("email/angle-email-logo-chip.png", await png(C.emailChip(), 384), "email", "email signature logo on a rounded Night tile, shown 192×46 (2×): reads on light and dark");

// The email signature (lib/signature.js; its logo is email/angle-email-logo-chip.png): the page that makes it and
// the Apple Mail installer. CI publishes dist/ to https://cdn.anglehq.net/brand/ (.github/workflows/cdn.yml), where
// emails load the logo from.
out("signature/index.html", signaturePage(), "signature", "the signature page: fill in, preview, copy or install");
out("signature/install-mac.sh", installerScript(), "signature", "the Apple Mail installer the page's Mac command runs");

// The web fonts emails and other sites load from https://cdn.anglehq.net/brand/fonts/ (src/fonts.mjs).
for (const f of cdnFonts()) out(f.path, f.data, "fonts", f.note);

// Wallpapers.
for (const g of ["night", "castleton"]) {
  for (const [w, h, label] of [[5120, 2880, "5k"], [3840, 2160, "4k"], [3456, 2234, "macbook-pro-16"], [3024, 1964, "macbook-pro-14"]]) {
    out(`wallpaper/angle-${g}-${label}.png`, await png(C.desktop(w, h, g), w), "wallpaper", `${w}×${h}`);
  }
  for (const [w, h, label] of [[1320, 2868, "iphone-pro-max"], [1206, 2622, "iphone-pro"]]) {
    out(`wallpaper/angle-${g}-${label}.png`, await png(C.phone(w, h, g), w), "wallpaper", `${w}×${h}`);
  }
}

// The Keycloak login and account themes (src/keycloak.mjs): AngleOS/infra vendors them.
for (const f of keycloakTheme({ faviconSvg, faviconIco })) out(f.path, f.data, "keycloak", f.note);

// Tokens and swatches.
const t = tokens();
for (const [file, body] of Object.entries(t)) out(`tokens/${file}`, body, "tokens");
const swatches = [
  ...Object.values(palette).map((c) => ({ name: c.name, rgb: rgb(c.hex) })),
  ...Object.entries(scales).flatMap(([k, s]) => Object.entries(s).map(([step, h]) => ({ name: `${palette[k].name} ${step}`, rgb: rgb(h) }))),
];
out("tokens/angle.ase", ase(swatches), "tokens", "Adobe Swatch Exchange: Illustrator, Photoshop, InDesign, Affinity");
out("tokens/angle.gpl", gpl("Angle", swatches), "tokens", "GIMP, Inkscape, Krita");
out("DESIGN.md", designMd(), "tokens", "the design system for coding agents: read it before writing UI");

// Angle Games, a client brand built on Angle's marks (D-20261211-client-brands-live-in-design): dist/angle-games/.
await buildAngleGames({ out, png, ico });

// Brand manifest v1 JSON Schema (published to /schemas/ on the CDN and shipped in the package) and its ahead-of-time
// compiled validator (zero runtime dependencies, imported only by the optional @angleos/brand/manifest subpath).
out("schemas/brand-manifest-v1.json", formatBrandManifestSchema(), "schemas", "JSON Schema (Draft 2020-12) for client brand/brand.json manifests");
out("manifest/validator.js", compileBrandManifestValidator(), "manifest", "ahead-of-time compiled manifest validator (zero runtime dependencies)");

// The CDN index (dist/index.json and dist/llms.txt): lists only the PUBLIC directories published to cdn.anglehq.net/brand/.
const publicIndex = cdnIndex(manifest);
out("index.json", JSON.stringify(publicIndex, null, 2) + "\n", "cdn", "machine-readable index of the public CDN assets");
out("llms.txt", cdnLlmsTxt(publicIndex), "cdn", "agent-readable summary of the public CDN assets");

// The board, the brand book, and the manifest (last, so it lists everything else).
await art("angle-brand-board", C.board(), "board", [2400], "one-glance overview");
out("index.html", book(manifest), "book", "the brand book: open in a browser");
manifest.sort((a, b) => a.path.localeCompare(b.path));
writeFileSync(DIST + "manifest.json", JSON.stringify({ type, files: manifest }, null, 1) + "\n");
console.log(`dist/: ${manifest.length} files, ${(manifest.reduce((s, e) => s + e.bytes, 0) / 1e6).toFixed(1)} MB`);
