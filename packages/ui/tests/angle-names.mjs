// What "names Angle" means for @angleos/ui (D-006): Angle's colours, its fonts, its marks' paths, and its name. Shared
// by package.test.mjs (every file of the package) and design-md.test.mjs (what the generator writes for a client).
import { ICON_PATHS, WORD_PATHS, palette, scales, type } from "@angleos/brand";

// Storybook may load Angle's theme (it's one of three in the toolbar), so only its wiring names Angle.
const WIRING = [".storybook/", "vitest.config.ts", "package.json"];
const colours = new Map(Object.values(scales).flatMap((s) => Object.values(s)).map((hex) => [hex.toUpperCase(), `scale ${hex}`]));
for (const c of Object.values(palette)) if (c.hex !== "#FFFFFF") colours.set(c.hex.toUpperCase(), c.name);
const banned = [
  ...[...colours].map(([hex, what]) => ({ what, re: new RegExp(hex, "i") })),
  ...[...new Set(Object.values(type).map((t) => t.family)), "Mugen"].map((f) => ({ what: `font ${f}`, re: new RegExp(f, "i") })),
  ...[...ICON_PATHS, ...WORD_PATHS].map((d) => ({ what: "a mark's path", re: new RegExp(d.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })),
];
const names = [/@angleos\/brand/, /\bAngle\b/, /--angle-|\.angle-/];

/** What `text` names of Angle's; `path` relative to packages/ui exempts Storybook's wiring from the name check. */
export function angleNames(text, path = "x") {
  const found = banned.filter((b) => b.re.test(text)).map((b) => b.what);
  if (!WIRING.some((w) => path.startsWith(w))) found.push(...names.filter((re) => re.test(text)).map(String));
  return found;
}
