// What a consumer's bundle takes in when it imports a few components from the package, built the way an Astro or Vite
// site builds it. Runs against dist/, so after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const entry = "\0entry";

async function bundle(code) {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: entry, external: [/^react($|\/)/, /^react-dom($|\/)/] },
    },
    plugins: [{ name: "entry", resolveId: (id) => (id === entry ? id : null), load: (id) => (id === entry ? code : null) }],
  });
  return (Array.isArray(result) ? result : [result])
    .flatMap((output) => output.output)
    .map((chunk) => chunk.code ?? "")
    .join("\n");
}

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

// A chat's parts come from @angleos/ui/ai, which brings Streamdown (and its parser) and the scroll primitive: an app
// that takes only the core, as a composer on a settings page does, leaves them out.
test("the core's Composer and Command leave the chat's dependencies out; @angleos/ui/ai brings them", async () => {
  const core = await bundle(
    'import { Command, CommandPopover, Composer, ComposerInput } from "@angleos/ui"; console.log(Command, CommandPopover, Composer, ComposerInput);',
  );
  assert.ok(core.includes("composer-input"), "the bundle holds the composer");
  assert.ok(!core.includes("parseIncompleteMarkdown"), "Streamdown is in the core's bundle");
  assert.ok(!core.includes("message-scroller"), "the scroll primitive is in the core's bundle");

  const ai = await bundle(
    'import { AIComposer, MessageScroller, StreamingMarkdown } from "@angleos/ui/ai"; console.log(AIComposer, MessageScroller, StreamingMarkdown);',
  );
  assert.ok(ai.includes("parseIncompleteMarkdown"), "the check would see Streamdown if it were there");
  assert.ok(ai.includes("message-scroller"), "the check would see the scroll primitive if it were there");
});
