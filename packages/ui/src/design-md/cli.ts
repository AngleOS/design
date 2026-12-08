#!/usr/bin/env node
// angleos-design-md: writes a DESIGN.md for a theme, with a brand's identity when given (index.ts).
//   npx angleos-design-md --theme ./theme.css [--brand ./brand.json] [--import ./theme.css] [-o DESIGN.md]
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { type DesignBrand, designMd } from "./index.js";

const usage = `Usage: angleos-design-md --theme <theme.css> [--brand <brand.json>] [--import <specifier>] [-o <DESIGN.md>]

  --theme   the theme stylesheet: every @angleos/ui token on :root and .dark (checkThemeTokens)
  --brand   a JSON file of the brand's identity: name, palette, fonts, sections, do, dont, prompts (DesignBrand)
  --import  how an app imports the theme, for the setup block (defaults to --theme's path)
  -o        the file to write (defaults to stdout)`;

let values;
try {
  ({ values } = parseArgs({
    options: {
      theme: { type: "string" },
      brand: { type: "string" },
      import: { type: "string" },
      out: { type: "string", short: "o" },
      help: { type: "boolean", short: "h" },
    },
  }));
} catch (err) {
  console.error(`${(err as Error).message}\n\n${usage}`);
  process.exit(2);
}

if (values.help) {
  console.log(usage);
  process.exit(0);
}
if (!values.theme) {
  console.error(`--theme is required.\n\n${usage}`);
  process.exit(2);
}

try {
  const theme = readFileSync(values.theme, "utf8");
  const brand = values.brand ? (JSON.parse(readFileSync(values.brand, "utf8")) as DesignBrand) : undefined;
  const md = designMd({ theme, themeImport: values.import ?? values.theme, ...(brand ? { brand } : {}) });
  if (values.out) writeFileSync(values.out, md);
  else process.stdout.write(md);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
