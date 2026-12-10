import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StreamingMarkdown } from "./streaming-markdown.js";

describe("StreamingMarkdown", () => {
  it("renders a reply's Markdown with its own elements", async () => {
    render(<StreamingMarkdown>{"## Steps\n\n1. **Open** it\n2. Close it\n\n| a | b |\n|---|---|\n| 1 | 2 |"}</StreamingMarkdown>);

    expect(await screen.findByRole("heading", { level: 2, name: "Steps" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Open").tagName).toBe("STRONG");
  });

  it("opens links in a new tab, links an image rather than loading it, and shows HTML as text", async () => {
    render(
      <StreamingMarkdown>
        {"See [the docs](https://example.com/docs) and ![a chart](https://example.com/c.png). <b>Promise<void></b>"}
      </StreamingMarkdown>,
    );

    const docs = await screen.findByRole("link", { name: "the docs" });
    expect(docs).toHaveAttribute("target", "_blank");
    expect(docs).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByRole("link", { name: "a chart" })).toHaveAttribute("href", "https://example.com/c.png");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/<b>Promise<void><\/b>/)).toBeInTheDocument();
  });

  it("shows fenced code in a CodeBlock", async () => {
    const { container } = render(<StreamingMarkdown>{"```ts\nconst a = 1;\n```"}</StreamingMarkdown>);

    expect(await screen.findByText("const a = 1;")).toBeInTheDocument();
    expect(container.querySelector("pre code")?.closest(".not-prose")).not.toBeNull();
  });

  it("closes half-typed syntax while it streams", async () => {
    render(<StreamingMarkdown streaming>{"This is **bold"}</StreamingMarkdown>);

    expect((await screen.findByText("bold")).tagName).toBe("STRONG");
  });
});
