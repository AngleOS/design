// The build's last step: writes the block document's JSON Schema (src/blocks-schema.ts) to dist/blocks.schema.json,
// which the package exports as @angleos/email/blocks.schema.json.
import { writeFileSync } from "node:fs";
import { blocksJsonSchema } from "../dist/blocks-schema.js";

writeFileSync(new URL("../dist/blocks.schema.json", import.meta.url), `${JSON.stringify(blocksJsonSchema, null, 2)}\n`);
