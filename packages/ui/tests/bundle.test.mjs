// What a consumer's bundle takes in when it imports a few components from the package, built the way an Astro or Vite
// site builds it (vite-bundle.mjs). Runs against dist/, so after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bundle as chunks } from "./vite-bundle.mjs";

const bundle = async (code) => (await chunks(code)).map((chunk) => chunk.code).join("\n");

// A toast library that inserts a <style> element as its module loads (sonner did) breaks a CSP without 'unsafe-inline'
// styles (design#71, design#174): the toasts' CSS is in styles.css, and nothing in the bundle writes a <style>.
test("Toaster and CopyButton bundle no toast library and write no <style> element", async () => {
  const copy = await bundle(
    'import { CodeBlock, CodeLine, CopyButton } from "@angleos/ui"; console.log(CodeBlock, CodeLine, CopyButton);',
  );
  assert.ok(copy.includes("navigator.clipboard"), "the bundle holds the copy code");

  const toasts = await bundle('import { Toaster, toast } from "@angleos/ui"; console.log(Toaster, toast);');
  assert.ok(toasts.includes("showPopover"), "the bundle holds the toaster");
  for (const code of [copy, toasts]) {
    assert.ok(!code.includes("data-sonner"), "sonner is in the bundle");
    assert.doesNotMatch(code, /createElement\(\s*["']style["']/, "something creates a <style> element");
  }
});
