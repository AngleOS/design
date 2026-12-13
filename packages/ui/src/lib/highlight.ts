import type { CSSProperties } from "react";
import type { HighlighterCore, LanguageRegistration } from "shiki/core";

// The highlighter shared by CodeBlock and callers outside it (diffs, file previews). Shiki's core, regex engine and
// each grammar are lazily imported on first use, so importing `highlight` or `grammarName` adds no Shiki code to a
// page's initial bundle and a language not listed stays plain text. Terminal output is the `ansi` language, which Shiki
// colours from the escape codes with no grammar to load.

type Grammar = () => Promise<{ default: LanguageRegistration[] }>;

const grammars: Record<string, Grammar> = {
  python: () => import("shiki/langs/python.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
};

const aliases: Record<string, string> = {
  py: "python",
  python3: "python",
  ts: "typescript",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  bash: "shellscript",
  sh: "shellscript",
  shell: "shellscript",
  zsh: "shellscript",
  console: "shellscript",
  curl: "shellscript",
  golang: "go",
  rs: "rust",
  yml: "yaml",
  md: "markdown",
  docker: "dockerfile",
  h: "c",
  "c++": "cpp",
  cc: "cpp",
  hpp: "cpp",
  patch: "diff",
};

export function grammarName(language: string): string | null {
  const name = language.toLowerCase();
  // Own keys only: a file named x.constructor must not resolve through Object.prototype.
  const resolved = Object.hasOwn(aliases, name) ? (aliases[name] ?? name) : name;
  return Object.hasOwn(grammars, resolved) ? resolved : null;
}

// Token colours are the theme's --code-* variables, so one tokenisation serves light and dark and follows a theme
// switch without highlighting again. A theme keeps each of them at AA on --muted.
const variableDefaults = {
  foreground: "var(--foreground)",
  background: "transparent",
  "token-comment": "var(--muted-foreground)",
  "token-keyword": "var(--code-keyword)",
  "token-string": "var(--code-string)",
  "token-string-expression": "var(--code-string)",
  "token-function": "var(--code-title)",
  "token-constant": "var(--code-number)",
  "token-parameter": "var(--code-attr)",
  "token-link": "var(--code-string)",
  "token-punctuation": "var(--foreground)",
  "token-inserted": "var(--code-green)",
  "token-deleted": "var(--code-keyword)",
  "token-changed": "var(--code-attr)",
  // Terminals draw black and white as dim and plain text, so neither vanishes into a dark or light ground.
  "ansi-black": "var(--muted-foreground)",
  "ansi-red": "var(--destructive)",
  "ansi-green": "var(--code-green)",
  "ansi-yellow": "var(--caution)",
  "ansi-blue": "var(--code-number)",
  "ansi-magenta": "var(--code-title)",
  "ansi-cyan": "var(--code-string)",
  "ansi-white": "var(--foreground)",
  "ansi-bright-black": "var(--muted-foreground)",
  "ansi-bright-red": "var(--destructive)",
  "ansi-bright-green": "var(--code-green)",
  "ansi-bright-yellow": "var(--caution)",
  "ansi-bright-blue": "var(--code-number)",
  "ansi-bright-magenta": "var(--code-title)",
  "ansi-bright-cyan": "var(--code-string)",
  "ansi-bright-white": "var(--foreground)",
};

let highlighter: Promise<HighlighterCore> | undefined;
const loading = new Map<string, Promise<void>>();

function core(): Promise<HighlighterCore> {
  highlighter ??= Promise.all([import("shiki/core"), import("shiki/engine/javascript")])
    .then(([{ createCssVariablesTheme, createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
      createHighlighterCore({
        themes: [createCssVariablesTheme({ name: "tokens", variableDefaults })],
        langs: [],
        engine: createJavaScriptRegexEngine(),
      }),
    )
    .catch((err) => {
      highlighter = undefined;
      throw err;
    });
  return highlighter;
}

async function withGrammar(name: string, grammar: Grammar): Promise<HighlighterCore> {
  let load = loading.get(name);
  if (!load) {
    load = Promise.all([core(), grammar()])
      .then(([shiki, mod]) => shiki.loadLanguage(mod.default))
      .catch((err) => {
        loading.delete(name);
        throw err;
      });
    loading.set(name, load);
  }
  await load;
  return core();
}

export type Token = { content: string; style: CSSProperties };

// Shiki's default per-line time limit also counts the grammar's regexes compiling, which happens lazily on the first
// lines it reads: on a slow device (or a loaded CI host, angle-ai#2431) it ran out on those lines and returned them
// as one plain token. A length cap guards against runaway lines instead; minified output is where they come from.
const tokenizeOptions = { tokenizeTimeLimit: 0, tokenizeMaxLineLength: 1000 };

// Lines of tokens for code in language, or null when the language has no grammar here.
export async function highlight(code: string, language: string): Promise<Token[][] | null> {
  const name = language.toLowerCase() === "ansi" ? "ansi" : grammarName(language);
  if (!name) return null;
  const grammar = grammars[name];
  const shiki = grammar ? await withGrammar(name, grammar) : await core();
  return shiki
    .codeToTokensBase(code, { lang: name, theme: "tokens", ...tokenizeOptions })
    .map((line) =>
      line.map(({ content, color, bgColor, fontStyle = 0 }) => ({
        content,
        style: styleOf(color, bgColor, fontStyle),
      })),
    );
}

// Shiki's FontStyle flags; its enum is declared const, so it has no runtime value to import.
const italic = 1;
const bold = 2;

// Text on a background (terminal badges, reverse video) takes the block's ground as its colour: every token colour
// reads on --muted at AA, so --muted reads on each of them too.
function styleOf(
  color: string | undefined,
  bgColor: string | undefined,
  fontStyle: number,
): CSSProperties {
  return {
    color: bgColor ? "var(--muted)" : color,
    backgroundColor: bgColor,
    fontStyle: fontStyle & italic ? "italic" : undefined,
    fontWeight: fontStyle & bold ? 600 : undefined,
  };
}
