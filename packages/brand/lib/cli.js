#!/usr/bin/env node
// angle-brand: copies brand files into a project, for the places that need real files rather than imports (a web
// app's public/ directory, an Electron or Expo build). Run it from a build script; gitignore what it writes.
// `angle-brand init [dir] [--from-url <site>]` scaffolds or drafts a client brand/ folder (lib/manifest-cli.js).
// `angle-brand publish [--manifest brand/brand.json] ...` stages content-hashed publish.public assets for CDN upload (lib/manifest-cli.js).
// `angle-brand signature` renders the email signature (lib/signature.js) from flags, for scripts and the Mac installer.
// `angle-brand angle-games-godot <dir>` writes the Angle Games Godot theme into a game (lib/angle-games-godot.js).
// `angle-brand print ...` delegates to @angleos/print's CLI so PDF/print dependencies stay out of @angleos/brand.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { encodeSignatureConfig, macInstallCommand, renderSignature, signatureProblems, SIGNATURE } from "./signature.js";
import { FONT_FILES, themeTres, tokenCfg, tokenData } from "./angle-games-godot.js";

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
  // Angle Games' web app files (its client brand: dist/angle-games/).
  "angle-games-web": ["favicon.ico", "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png",
    "site.webmanifest"].map((f) => `dist/angle-games/app-icon/${f}`),
};

const GODOT_USAGE = `usage: angle-brand angle-games-godot <dir> [--res res://brand/]

Writes the Angle Games Godot 4 theme into <dir>: angle_games_{cream,dusk}.tres, angle_games_tokens.{cfg,json}, the
Geist and Nunito fonts the themes load (fonts/), icon.svg and boot_splash.png. --res is where <dir> sits in the game, so the
themes find their fonts (default res://brand/).`;

/** Writes the Godot theme with the game's own resource path; the fonts, icon and splash are copied from the package. */
function angleGamesGodot(args) {
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({ args, allowPositionals: true, options: { res: { type: "string" }, help: { type: "boolean", short: "h" } } }));
  } catch (e) {
    console.error(`${e.message}\n\n${GODOT_USAGE}`);
    return 2;
  }
  if (values.help) return console.log(GODOT_USAGE), 0;
  const [dir] = positionals;
  const res = values.res ?? "res://brand/";
  if (!dir || positionals.length > 1 || !/^res:\/\/(.*\/)?$/.test(res)) {
    console.error(GODOT_USAGE);
    return 2;
  }
  mkdirSync(join(dir, "fonts"), { recursive: true });
  for (const name of ["cream", "dusk"]) writeFileSync(join(dir, `angle_games_${name}.tres`), themeTres(name, res));
  writeFileSync(join(dir, "angle_games_tokens.cfg"), tokenCfg() + "\n");
  writeFileSync(join(dir, "angle_games_tokens.json"), JSON.stringify(tokenData(), null, 2) + "\n");
  for (const f of new Set(Object.values(FONT_FILES))) cpSync(join(root, "fonts", f.startsWith("Nunito") ? "nunito" : "geist", f), join(dir, "fonts", f));
  cpSync(join(root, "fonts/geist/OFL.txt"), join(dir, "fonts/OFL-Geist.txt"));
  cpSync(join(root, "fonts/nunito/OFL.txt"), join(dir, "fonts/OFL-Nunito.txt"));
  for (const f of ["icon.svg", "boot_splash.png"]) cpSync(join(root, "dist/angle-games/godot", f), join(dir, f));
  console.log(`angle-brand: the Angle Games Godot theme → ${dir} (${res})`);
  return 0;
}

const SIGNATURE_USAGE = `usage: angle-brand signature --name <name> --email <address> [--title <title>]
         [--phone "Work: (555) 555-0100"]... [--logo ${Object.keys(SIGNATURE.logos).join("|")}] [--html|--text|--json|--config|--command]

Renders the Angle email signature: HTML (the default), plain text, both as JSON, the Mac installer's config, or the
whole Terminal command that installs it into Apple Mail. Nothing is written or sent anywhere.`;

function signature(args) {
  let values;
  try {
    ({ values } = parseArgs({ args, options: {
      name: { type: "string" }, title: { type: "string" }, email: { type: "string" }, phone: { type: "string", multiple: true },
      logo: { type: "string" }, html: { type: "boolean" }, text: { type: "boolean" }, json: { type: "boolean" },
      config: { type: "boolean" }, command: { type: "boolean" }, help: { type: "boolean", short: "h" },
    } }));
  } catch (e) {
    console.error(`${e.message}\n\n${SIGNATURE_USAGE}`);
    return 2;
  }
  if (values.help) return console.log(SIGNATURE_USAGE), 0;
  if (values.logo !== undefined && !Object.hasOwn(SIGNATURE.logos, values.logo)) {
    console.error(`no logo "${values.logo}": ${Object.keys(SIGNATURE.logos).join(", ")}`);
    return 2;
  }
  const fields = { name: values.name, title: values.title, email: values.email, phones: values.phone ?? [], logo: values.logo };
  const problems = signatureProblems(fields);
  if (problems.length) {
    console.error(`${problems.join(" ")}\n\n${SIGNATURE_USAGE}`);
    return 2;
  }
  const { html, text } = renderSignature(fields);
  if (values.text) process.stdout.write(text);
  else if (values.json) console.log(JSON.stringify({ html, text }, null, 2));
  else if (values.config) console.log(encodeSignatureConfig(fields));
  else if (values.command) console.log(macInstallCommand(fields));
  else console.log(html);
  return 0;
}

const [set, dest, ...extra] = process.argv.slice(2);
if (set === "init" || set === "publish") {
  const { runManifestCli } = await import("./manifest-cli.js");
  process.exit(await runManifestCli(process.argv.slice(2)));
}
if (set === "signature") process.exit(signature(process.argv.slice(3)));
if (set === "angle-games-godot") process.exit(angleGamesGodot(process.argv.slice(3)));
if (set === "print") {
  let runPrintCli;
  try {
    ({ runPrintCli } = await import("@angleos/print/cli"));
  } catch (err) {
    if (err?.code === "ERR_MODULE_NOT_FOUND") {
      console.error("angle-brand print requires @angleos/print: install it with `npm install @angleos/print`.");
      process.exit(1);
    }
    throw err;
  }
  process.exit(await runPrintCli(process.argv.slice(3)));
}
if (!Object.hasOwn(SETS, set) || !dest || extra.length > 0) {
  console.error(`usage: angle-brand <${Object.keys(SETS).join("|")}> <dir>\n       angle-brand init [dir] [--from-url <site>]\n       angle-brand publish [--manifest brand/brand.json] [--dry-run]\n       angle-brand signature --help\n       angle-brand angle-games-godot --help\n       angle-brand print --help\n\nCopies that set of brand files into <dir>.`);
  process.exit(2);
}
mkdirSync(dest, { recursive: true });
// Fonts keep their family folders (each has its own OFL.txt); everything else lands flat.
const target = (f) => (set === "fonts" ? f.slice("fonts/".length) : f.split("/").pop());
for (const f of SETS[set]) cpSync(join(root, f), join(dest, target(f)));
// And fonts.css beside them, pointing at them: link <dir>/fonts.css and preload from <dir> (@angleos/brand/fonts).
if (set === "fonts") writeFileSync(join(dest, "fonts.css"), readFileSync(join(root, "lib/fonts.css"), "utf8").replaceAll('url("../fonts/', 'url("'));
console.log(`angle-brand: ${SETS[set].length + (set === "fonts")} ${set} files → ${dest}`);
