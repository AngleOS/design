// A one-time console warning for a prop on its way out, in development only: bundlers replace process.env.NODE_ENV
// with "production" in a production build, and a browser without a `process` shim skips it.
const warned = new Set<string>();

/** Warns once per `message` (prefixed `@angleos/ui:`) outside production builds. */
export function warnDeprecated(message: string): void {
  if (typeof process === "undefined" || process.env.NODE_ENV === "production" || warned.has(message)) return;
  warned.add(message);
  console.warn(`@angleos/ui: ${message}`);
}
