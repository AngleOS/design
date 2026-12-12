// DESIGN.md: Angle's design system as one Markdown file for coding agents. The library's rules, the token tables and
// their contrast come from `designMd()` in @angleos/ui/design-md, run on the Angle theme (tokens.mjs); the brand
// identity comes from lib/angle-design.js (shared with angleBrand().toDesignBrand() in @angleos/brand/manifest).
// npm run build writes it to dist/DESIGN.md, so it can't drift from the tokens; tests/design.test.mjs fails when the
// committed file is stale or leaves out a palette colour or token. "p. n" cites the owner's guidelines PDF.
import { designMd as generate } from "@angleos/ui/design-md";
import { angleDesignBrand } from "../lib/angle-design.js";
import { tokens } from "./tokens.mjs";

/** Angle as a brand file for the generator: everything in DESIGN.md that the Angle theme can't say itself. */
export const angle = angleDesignBrand;

export function designMd() {
  return generate({ theme: tokens()["theme.css"], brand: angle(), themeImport: "@angleos/brand/theme.css" });
}
