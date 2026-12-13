// What a consumer's bundle takes in when it imports a few components from the package, built the way an Astro or Vite
// site builds it (vite-bundle.mjs). Runs against dist/, so after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bundle as chunks, eagerCode } from "./vite-bundle.mjs";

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

// Importing highlight() or grammarName() from @angleos/ui keeps Shiki and every grammar out of the eager bundle:
// Shiki's core, regex engine and each grammar split into lazy chunks loaded on the first highlight() call.
test("importing highlight and grammarName keeps Shiki out of the eager bundle and splits grammars into lazy chunks", async () => {
  const snippet = 'import { grammarName, highlight } from "@angleos/ui"; console.log(grammarName, highlight);';
  const eager = await eagerCode(snippet);
  assert.ok(eager.includes("shellscript"), "the eager bundle holds the language map");
  assert.ok(!eager.includes("createShikiInternal"), "shiki/core must not load eagerly");
  assert.ok(!eager.includes("function createJavaScriptRegexEngine"), "shiki's JS regex engine must not load eagerly");

  const all = await chunks(snippet);
  const entry = all.find((c) => c.isEntry);
  assert.deepEqual(entry?.imports, [], "entry chunk has no static Shiki imports");
  const lazy = all.filter((c) => !c.isEntry);
  assert.ok(lazy.length >= 22, `expected Shiki core, JS engine and 20 grammar chunks, got ${lazy.length}`);
  assert.ok(
    lazy.some((c) => c.code.includes("createShikiInternal")),
    "shiki/core is emitted as a lazy chunk",
  );
  assert.ok(
    lazy.some((c) => c.code.includes("function createJavaScriptRegexEngine")),
    "shiki's JS regex engine is emitted as a lazy chunk",
  );

  const codeLineOnly = await eagerCode('import { CodeLine } from "@angleos/ui"; console.log(CodeLine);');
  assert.ok(!codeLineOnly.includes("createShikiInternal"), "CodeLine loads no Shiki");
  assert.ok(!codeLineOnly.includes("shellscript"), "CodeLine tree-shakes the highlighter map out");
});
