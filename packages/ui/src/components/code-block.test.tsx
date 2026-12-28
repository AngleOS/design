// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeBlock } from "./code-block.js";
import { highlight } from "../index.js";

// The highlighter and a grammar load on first use, which on a busy machine takes seconds rather than vi.waitFor's 1 s.
function eventually<T>(callback: () => T | Promise<T>): Promise<T> {
  return vi.waitFor(callback, { timeout: 10_000 });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function code(): HTMLElement {
  const element = document.querySelector("code");
  if (!element) throw new Error("no code element");
  return element;
}

async function highlighted(): Promise<HTMLElement[]> {
  return eventually(() => {
    const tokens = [...code().querySelectorAll<HTMLElement>("span[style]")];
    if (tokens.length === 0) throw new Error("not highlighted yet");
    return tokens;
  });
}

describe("CodeBlock", () => {
  it("renders on the sunken surface token and fades folded blocks into sunken", () => {
    const { container } = render(
      <CodeBlock code={Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n")} fold />,
    );
    expect(container.firstElementChild).toHaveClass("bg-sunken");
    expect(container.querySelector(".from-sunken")).not.toBeNull();
  });

  it("names the language and colours its tokens", async () => {
    render(<CodeBlock code={'print("hi")'} language="py" />);

    expect(screen.getByText("py")).toBeInTheDocument();
    const tokens = await highlighted();
    expect(code()).toHaveTextContent('print("hi")');
    expect(tokens.find((t) => t.textContent?.includes("hi"))?.style.color).toContain("--code-string");
  });

  it.each([
    ["a language it has no grammar for", "brainfuck"],
    ["no language", undefined],
  ])("shows code in %s as plain text", async (_, language) => {
    render(<CodeBlock code="+[-->-[>>+>-----<<]<--<---]>-." language={language} />);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(code().children).toHaveLength(0);
    expect(code()).toHaveTextContent("+[-->-[>>+>-----<<]<--<---]>-.");
  });

  it("keeps the tokenised lines coloured while code grows, and the new tail plain until it catches up", async () => {
    const { rerender } = render(<CodeBlock code={"x = 1\n"} language="python" />);
    await highlighted();

    rerender(<CodeBlock code={"x = 1\ny = "} language="python" />);

    expect(code()).toHaveTextContent("x = 1 y =");
    expect(code().querySelector("span[style]")).not.toBeNull();
    await eventually(() =>
      expect([...code().childNodes].at(-1)?.nodeType).toBe(Node.ELEMENT_NODE),
    );
  });

  // Copied lasts a second and its status is filled and removed on timers: faked, so a loaded runner's late tasks can't
  // outlast them (design#93).
  it("copies the code and says so", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async (_text: string) => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<CodeBlock code="SELECT 1;" language="sql" title="Query" />);

    expect(screen.getByText("Query")).toBeInTheDocument();
    const copy = screen.getByRole("button", { name: "Copy" });
    copy.focus();
    await act(async () => fireEvent.click(copy));
    act(() => vi.advanceTimersByTime(100));

    expect(writeText).toHaveBeenCalledWith("SELECT 1;");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
  });

  it("shows terminal output in its colours and copies it without the escape codes", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code={"\x1b[31merror\x1b[0m: no tests"} language="ansi" title="Output" />);

    expect(code().textContent).toBe("error: no tests");
    const tokens = await highlighted();
    expect(tokens.find((t) => t.textContent === "error")?.style.color).toContain("--destructive");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe("error: no tests");
  });

  it("leaves a block too big to highlight quickly plain, terminal output without its escape codes", async () => {
    const output = "\x1b[32mok\x1b[0m ".repeat(10_000);
    render(<CodeBlock code={output} language="ansi" />);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(code().querySelector("span[style]")).toBeNull();
    expect(code().textContent).toBe("ok ".repeat(10_000));
  });

  it("wraps long lines when the wrap toggle is pressed, and unwraps them again", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code="x" language="txt" />);
    const toggle = screen.getByRole("button", { name: "Wrap lines" });

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(code().parentElement).toHaveClass("whitespace-pre-wrap");
    await user.click(toggle);
    expect(code().parentElement).not.toHaveClass("whitespace-pre-wrap");
  });

  it("lets a keyboard focus the code to scroll it", () => {
    render(<CodeBlock code="x" />);

    expect(code().parentElement).toHaveAttribute("tabindex", "0");
  });

  it.each([
    ["a short block", 9, false],
    ["a long block", 10, true],
  ])("numbers the lines of %s only", (_, count, numbered) => {
    const source = Array.from({ length: count }, (_, i) => `line ${i + 1}`).join("\n");
    render(<CodeBlock code={source} />);

    expect(code().hasAttribute("data-line-numbers")).toBe(numbered);
    expect(code().textContent).toBe(source);
  });

  it("folds a long block to its first lines under a button that shows all of them, and folds it again", async () => {
    const user = userEvent.setup();
    const source = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n");
    render(<CodeBlock code={source} fold />);
    const more = screen.getByRole("button", { name: "Show all 30 lines" });

    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(code().parentElement).toHaveClass("max-h-60");
    expect(code().textContent).toBe(source);
    await user.click(more);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    expect(code().parentElement).not.toHaveClass("max-h-60");
    await user.click(screen.getByRole("button", { name: "Show less" }));
    expect(screen.getByRole("button", { name: "Show all 30 lines" })).toBeInTheDocument();
  });

  it.each([
    ["a short block that folds", "x\ny", true],
    ["a long block that doesn't fold", Array(30).fill("x").join("\n"), false],
  ])("shows %s whole", (_, source, fold) => {
    render(<CodeBlock code={source} fold={fold} />);

    expect(screen.queryByRole("button", { name: /Show/ })).not.toBeInTheDocument();
    expect(code().parentElement).not.toHaveClass("max-h-60");
  });

  it("shows a diff in the file's language, each line marked removed or added, and copies it with the signs", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code={"x = 1\nx = 2"} language="python" signs={["-", "+"]} />);

    const tokens = await highlighted();
    const lines = [...code().children];
    expect(lines.map((line) => line.getAttribute("data-sign"))).toEqual(["-", "+"]);
    expect(lines.map((line) => line.textContent)).toEqual(["x = 1\n", "x = 2"]);
    expect(tokens.find((t) => t.textContent === "2")?.style.color).toContain("--code-number");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe("- x = 1\n+ x = 2");
  });

  it("tokenises a diff's removed and added lines apart, so a string the old lines leave open stops there", async () => {
    render(<CodeBlock code={'s = """open\nn = 1'} language="python" signs={["-", "+"]} />);

    const tokens = await highlighted();
    expect(tokens.find((t) => t.textContent === "1")?.style.color).toContain("--code-number");
  });

  it("numbers no line of a long diff: its signs take the gutter", () => {
    const source = Array(12).fill("x").join("\n");
    render(<CodeBlock code={source} signs={Array(12).fill("+")} />);

    expect(code().hasAttribute("data-line-numbers")).toBe(false);
    expect(code().children).toHaveLength(12);
  });

  it("produces the same tokens and colours as the exported highlight()", async () => {
    const sample = 'const count: number = 42;\nreturn "ok";';
    const expected = await highlight(sample, "typescript");
    expect(expected).not.toBeNull();

    render(<CodeBlock code={sample} language="typescript" />);
    const spans = await highlighted();
    const flat = expected!.flat();
    expect(spans.map((s) => ({ content: s.textContent, color: s.style.color }))).toEqual(
      flat.map((t) => ({ content: t.content, color: t.style.color ?? "" })),
    );
  });

  it("keeps every line of a long block, coloured and the streaming tail, under its number", async () => {
    const head = Array.from({ length: 10 }, (_, i) => `x${i} = ${i}`).join("\n");
    const { rerender } = render(<CodeBlock code={head} language="python" />);
    await highlighted();

    rerender(<CodeBlock code={`${head}\ny = 2\nz`} language="python" />);

    const lines = [...code().children];
    expect(lines).toHaveLength(12);
    expect(lines[9]).toHaveTextContent("x9 = 9");
    expect(lines[9]?.querySelector("span[style]")).not.toBeNull();
    expect(lines.at(-1)).toHaveTextContent("z");
    expect(code().textContent).toBe(`${head}\ny = 2\nz`);
  });
});

describe("CodeBlock's buttons", () => {
  // Outside a form a button's default type changes nothing, but an HTML validator flags every one without a type.
  it("are all type=button, so none submits a form around the block", () => {
    render(<CodeBlock code={Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n")} fold />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    for (const button of buttons) expect(button).toHaveAttribute("type", "button");
  });
});
