import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AIComposer, type AIComposerProps } from "./ai-composer.js";

function composer(props: Partial<AIComposerProps> = {}) {
  const onSend = props.onSend ?? vi.fn();
  const { container } = render(<AIComposer onSend={onSend} {...props} />);
  return { onSend, container, box: screen.getByRole("textbox", { name: "Message" }) };
}

describe("AIComposer", () => {
  it("is the core Composer, and sends the text with its files and mentions", async () => {
    const { onSend, container, box } = composer();

    expect(container.querySelector("form[data-slot=composer]")).toContainElement(box);
    await userEvent.type(box, "Hello{Enter}");

    expect(onSend).toHaveBeenCalledWith({ text: "Hello", attachments: [], mentions: [] });
  });

  it("runs a command picked from the / menu with the message around it", async () => {
    const run = vi.fn();
    const { box } = composer({
      commands: [
        { id: "image", label: "Create an image", run },
        { id: "research", label: "Deep research", keywords: ["search"], run: vi.fn() },
      ],
    });

    await userEvent.type(box, "Draw a fox /");
    expect(screen.getByRole("listbox", { name: "Commands" })).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(2);

    await userEvent.type(box, "ima");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(box).toHaveAttribute("aria-activedescendant", screen.getByRole("option").id);

    await userEvent.type(box, "{Enter}");
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ text: "Draw a fox " }));
    expect(box).toHaveValue("Draw a fox ");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("leaves a / inside a word, and one Esc closed, to be text", async () => {
    const onSend = vi.fn();
    const { box } = composer({ onSend, commands: [{ id: "a", label: "Ask", run: vi.fn() }] });

    await userEvent.type(box, "and/or");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await userEvent.type(box, " /");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await userEvent.type(box, "{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await userEvent.type(box, "{Enter}");
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ text: "and/or /" }));
  });

  it("writes an @mention picked from its list, and sends who it names", async () => {
    const writer = { id: "writer", label: "Writer", hint: "Agent" };
    const { onSend, box } = composer({
      mentions: [writer, { id: "reviewer", label: "Reviewer" }],
    });

    await userEvent.type(box, "Ask @wr");
    expect(screen.getByRole("listbox", { name: "Mentions" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: /Writer/ }));
    expect(box).toHaveValue("Ask @Writer ");

    await userEvent.type(box, "for a draft{Enter}");
    expect(onSend).toHaveBeenCalledWith({
      text: "Ask @Writer for a draft",
      attachments: [],
      mentions: [writer],
    });
  });

  it("attaches pasted files, sends them without text, and empties after", async () => {
    const { onSend, box } = composer({ attachments: { max: 2 } });
    const file = new File(["%PDF"], "report.pdf", { type: "application/pdf" });

    fireEvent.paste(box, { clipboardData: { files: [file] } });
    expect(screen.getByText("report.pdf")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith({ text: "", attachments: [file], mentions: [] });
    expect(screen.queryByText("report.pdf")).not.toBeInTheDocument();
  });

  it("removes an attached file, and keeps files when a send resolves false", async () => {
    let settle: (went: boolean) => void = () => {};
    const onSend = vi.fn(() => new Promise<boolean>((resolve) => (settle = resolve)));
    const { box } = composer({ onSend, attachments: {} });
    const a = new File(["a"], "a.txt");
    const b = new File(["bb"], "b.txt");

    fireEvent.paste(box, { clipboardData: { files: [a, b] } });
    await userEvent.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();

    await userEvent.type(box, "Notes{Enter}");
    await act(async () => settle(false));
    expect(screen.getByText("b.txt")).toBeInTheDocument();
    expect(box).toHaveValue("Notes");
  });

  it("offers voice while empty, and Stop while a reply streams", async () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(<AIComposer onSend={vi.fn()} voice={{ onStart }} />);

    await userEvent.click(screen.getByRole("button", { name: "Voice mode" }));
    expect(onStart).toHaveBeenCalled();

    rerender(<AIComposer onSend={vi.fn()} voice={{ onStart }} streaming onStop={onStop} />);
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalled();
  });
});
