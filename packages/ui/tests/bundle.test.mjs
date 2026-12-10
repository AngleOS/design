// What a consumer's bundle takes in when it imports a few components from the package, built the way an Astro or Vite
// site builds it (vite-bundle.mjs). Runs against dist/, so after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bundle as chunks } from "./vite-bundle.mjs";

const bundle = async (code) => (await chunks(code)).map((chunk) => chunk.code).join("\n");

// sonner inserts a <style> element as its module loads, which a CSP without 'unsafe-inline' styles blocks and logs
// (design#71): copying must not bring it in, only the toasts themselves.
test("CopyButton, CodeLine and CodeBlock leave sonner out of the bundle; Toaster brings it", async () => {
  const copy = await bundle(
    'import { CodeBlock, CodeLine, CopyButton } from "@angleos/ui"; console.log(CodeBlock, CodeLine, CopyButton);',
  );
  assert.ok(copy.includes("navigator.clipboard"), "the bundle holds the copy code");
  assert.ok(!copy.includes("data-sonner"), "sonner's injected styles are in the bundle");

  const toasts = await bundle('import { Toaster } from "@angleos/ui"; console.log(Toaster);');
  assert.ok(toasts.includes("data-sonner"), "the check would see sonner if it were there");
});
