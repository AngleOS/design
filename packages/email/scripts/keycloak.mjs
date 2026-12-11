// Writes the Keycloak email theme (src/keycloak.tsx) to dist/keycloak/angle/: `npm run build` runs it after tsc.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { keycloakEmailTheme } from "../dist/keycloak.js";

const out = new URL("../dist/keycloak/angle/", import.meta.url).pathname;
for (const f of await keycloakEmailTheme()) {
  mkdirSync(dirname(out + f.path), { recursive: true });
  writeFileSync(out + f.path, f.data);
}
