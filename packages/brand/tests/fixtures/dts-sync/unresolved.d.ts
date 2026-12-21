// Negative fixture: broken imports and unresolved type references must fail both diagnostics and value checking.
import type { Ghost } from "./no-such-module.js";
export const IMPORTED: Ghost;
export const BROKEN: NoSuchType;
export const OBJ: { field: MissingType };
