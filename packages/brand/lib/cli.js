#!/usr/bin/env node
// angle-brand: copies brand files into a project, for the places that need real files rather than imports (a web
// app's public/ directory, an Electron or Expo build). Run it from a build script; gitignore what it writes.
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const SETS = {
  // What a web app serves from its root: favicons, touch and PWA icons, the manifest.
  web: ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-192.png",
    "icon-maskable-512.png", "badge-96.png", "site.webmanifest"].map((f) => `dist/app-icon/${f}`),
  logos: readdirSync(join(root, "dist/logo/svg")).map((f) => `dist/logo/svg/${f}`),
  // Desktop apps: the macOS icon and its source (the other colourways' options are in the brand repo, not the package).
  "app-icons": ["dist/app-icon/angle.icns", "dist/app-icon/macos.svg", "dist/app-icon/icon-512.png"],
  email: readdirSync(join(root, "dist/email")).map((f) => `dist/email/${f}`),
  fonts: ["michroma/Michroma-Regular-latin.woff2", "michroma/Michroma-Regular.ttf", "michroma/OFL.txt",
    ...readdirSync(join(root, "fonts/geist")).map((f) => `geist/${f}`)].map((f) => `fonts/${f}`),
};

const [set, dest] = process.argv.slice(2);
if (!SETS[set] || !dest) {
  console.error(`usage: angle-brand <${Object.keys(SETS).join("|")}> <dir>\n\nCopies that set of brand files into <dir>.`);
  process.exit(2);
}
mkdirSync(dest, { recursive: true });
// Fonts keep their family folders (each has its own OFL.txt); everything else lands flat.
const target = (f) => (set === "fonts" ? f.slice("fonts/".length) : f.split("/").pop());
for (const f of SETS[set]) cpSync(join(root, f), join(dest, target(f)));
console.log(`angle-brand: ${SETS[set].length} ${set} files → ${dest}`);
