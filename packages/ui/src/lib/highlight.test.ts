import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { grammarName, highlight } from "./highlight.js";

describe("grammarName", () => {
  it.each([
    ["python", "python"],
    ["py", "python"],
    ["TS", "typescript"],
    ["bash", "shellscript"],
    ["yml", "yaml"],
    ["c++", "cpp"],
    ["brainfuck", null],
    ["constructor", null],
    ["", null],
  ])("%s → %s", (language, grammar) => {
    expect(grammarName(language)).toBe(grammar);
  });
});

// Shiki writes each colour as its own variable, falling back to the theme's.
const colour = (shiki: string, ours: string) => `var(--shiki-${shiki}, var(--${ours}))`;
const plain = { color: colour("foreground", "foreground") };
const keyword = { color: colour("token-keyword", "code-keyword") };
const string = { color: colour("token-string-expression", "code-string") };

describe("highlight", () => {
  // Workers run files with isolate: false, so a Date.now stub left behind would reach later files.
  afterEach(() => vi.restoreAllMocks());

  // Shiki's highlighter and the Python grammar load on the first call, and the grammar's regexes compile on the first
  // lines it reads, whichever test makes it.
  beforeAll(() => highlight('def g():\n    return "ho"', "py"));

  it("colours tokens with the theme's variables", async () => {
    expect(await highlight('def f():\n    return "hi"', "py")).toEqual([
      [
        { content: "def", style: keyword },
        { content: " ", style: plain },
        { content: "f", style: { color: colour("token-function", "code-title") } },
        { content: "():", style: plain },
      ],
      [
        { content: "    ", style: plain },
        { content: "return", style: keyword },
        { content: " ", style: plain },
        { content: '"hi"', style: string },
      ],
    ]);
  });

  it("colours terminal output from its ANSI escapes, in the theme's colours", async () => {
    expect(await highlight("\x1b[32m✓ ok\x1b[0m\n\x1b[7;1;31m FAIL \x1b[0m x", "ansi")).toEqual([
      [{ content: "✓ ok", style: { color: colour("ansi-green", "code-green") } }],
      [
        // A badge (reverse video) shows in the block's ground on its colour, so it reads as well as coloured text
        // does.
        {
          content: " FAIL ",
          style: {
            color: "var(--muted)",
            backgroundColor: colour("ansi-red", "destructive"),
            fontWeight: 600,
          },
        },
        { content: " x", style: plain },
      ],
    ]);
  });

  it("sets italic terminal output in italics", async () => {
    expect(await highlight("\x1b[3mnote\x1b[0m", "ansi")).toEqual([
      [{ content: "note", style: { ...plain, fontStyle: "italic" } }],
    ]);
  });

  it("colours every token on a host so slow that a line takes seconds", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => (now += 1000));

    expect(await highlight('print("hi")', "py")).toEqual([
      [
        { content: "print", style: { color: colour("token-function", "code-title") } },
        { content: "(", style: { color: colour("token-punctuation", "foreground") } },
        { content: '"hi"', style: string },
        { content: ")", style: { color: colour("token-punctuation", "foreground") } },
      ],
    ]);
  });

  it("leaves a line too long to read as code, such as minified output, plain", async () => {
    const minified = `x=${"1+".repeat(600)}1`;

    expect(await highlight(`${minified}\ny = "hi"`, "py")).toEqual([
      [{ content: minified, style: { color: "" } }],
      [
        { content: "y ", style: plain },
        { content: "=", style: keyword },
        { content: " ", style: plain },
        { content: '"hi"', style: string },
      ],
    ]);
  });

  it("leaves a language it has no grammar for alone", async () => {
    expect(await highlight("+[-->-[>>+>-----<<]<--<---]>-.", "brainfuck")).toBeNull();
  });

  it("handles ANSI case-insensitively", async () => {
    expect(await highlight("\x1b[32mok\x1b[0m", "ANSI")).toEqual([
      [{ content: "ok", style: { color: colour("ansi-green", "code-green") } }],
    ]);
  });

  it.each([
    ["python", 'def greet(name): return "hi"'],
    ["typescript", "export const count: number = 42;"],
    ["tsx", "export const App = () => <main>{1}</main>;"],
    ["javascript", 'function add(a, b) { return a + "x"; }'],
    ["jsx", "const el = <div className='a'>{true}</div>;"],
    ["json", '{"ok": true, "count": 3}'],
    ["shellscript", 'if [ -f "a" ]; then echo "ok"; fi'],
    ["sql", "SELECT id, name FROM users WHERE active = 1;"],
    ["go", 'func main() { fmt.Println("hi") }'],
    ["rust", 'fn main() { let x: i32 = 1; println!("hi"); }'],
    ["yaml", "name: angle\nenabled: true"],
    ["toml", '[package]\nname = "angle"\nversion = 1'],
    ["html", '<a href="/docs">Docs</a>'],
    ["css", ".box { color: var(--foreground); margin: 4px; }"],
  ])("loads and colours the %s grammar", async (language, sample) => {
    expect(grammarName(language)).toBe(language);
    const lines = await highlight(sample, language);
    expect(lines).not.toBeNull();
    expect(lines?.map((line) => line.map((t) => t.content).join("")).join("\n")).toBe(sample);
    // Every supported grammar produces at least one syntax-coloured token using a theme --code-* variable.
    const colours = lines?.flatMap((line) => line.map((t) => String(t.style.color ?? ""))) ?? [];
    expect(colours.some((c) => c.includes("var(--code-"))).toBe(true);
  });

  it("tokenises a ~100k character multi-line input (large diff hunk) cleanly", async () => {
    const unit = 'const item: string = "value";';
    const count = Math.ceil(100_000 / (unit.length + 1));
    const source = Array.from({ length: count }, () => unit).join("\n");
    expect(source.length).toBeGreaterThanOrEqual(100_000);

    const lines = await highlight(source, "typescript");
    expect(lines).toHaveLength(count);
    expect(lines?.[0]?.find((t) => t.content === "const")?.style.color).toContain("--code-keyword");
    expect(lines?.at(-1)?.find((t) => t.content === '"value"')?.style.color).toContain("--code-string");
  });
});
