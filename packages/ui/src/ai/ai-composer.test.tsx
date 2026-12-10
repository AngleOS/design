import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AIComposer, type AIComposerProps, acceptsFile } from "./ai-composer.js";

function composer(props: Partial<AIComposerProps<unknown>> = {}) {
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

  it("lists / commands in ui's Command, filtered by commandFilter", async () => {
    const { box } = composer({
      commands: [
        { id: "image", label: "Create an image", run: vi.fn() },
        { id: "research", label: "Deep research", keywords: ["report"], run: vi.fn() },
      ],
    });

    await userEvent.type(box, "/rep");
    const list = screen.getByRole("listbox", { name: "Commands" });
    expect(list.closest("[data-slot=command]")).not.toBeNull();
    expect(box).toHaveAttribute("aria-controls", list.id);
    expect(screen.getByRole("option", { name: "Deep research" })).toHaveAttribute("data-slot", "command-item");
  });

  it("holds Send while onAdd uploads a file, shows a failure, and sends what it resolved", async () => {
    const uploads: { file: File; signal: AbortSignal; resolve: (id: string) => void; reject: (e: Error) => void }[] =
      [];
    const onAdd = vi.fn(
      (file: File, signal: AbortSignal) =>
        new Promise<string>((resolve, reject) => uploads.push({ file, signal, resolve, reject })),
    );
    const onSend = vi.fn();
    const { box } = composer({ onSend, attachments: { onAdd } });
    const a = new File(["a"], "a.png", { type: "image/png" });
    const b = new File(["b"], "b.txt", { type: "text/plain" });
    const c = new File(["c"], "c.txt", { type: "text/plain" });

    fireEvent.paste(box, { clipboardData: { files: [a, b, c] } });
    expect(onAdd).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText("Uploading…")).toHaveLength(3);
    await userEvent.type(box, "Look{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await act(async () => uploads[0]?.resolve("upload-a"));
    await act(async () => uploads[1]?.reject(new Error("Too large")));
    expect(screen.getByText("Too large").closest("[data-slot=attachment]")).toHaveAttribute("data-state", "error");
    await userEvent.type(box, "{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Remove c.txt" }));
    expect(uploads[2]?.signal.aborted).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Remove b.txt" }));
    await userEvent.type(box, "{Enter}");
    expect(onSend).toHaveBeenCalledWith({ text: "Look", attachments: ["upload-a"], mentions: [] });
  });

  it("takes only the files accept names, pasted or dropped", () => {
    const { box } = composer({ attachments: { accept: "image/*,.pdf" } });
    const zip = new File(["z"], "notes.zip", { type: "application/zip" });
    const pdf = new File(["%PDF"], "report.PDF", { type: "" });

    fireEvent.paste(box, { clipboardData: { files: [zip, pdf] } });
    expect(screen.getByText("report.PDF")).toBeInTheDocument();
    expect(screen.queryByText("notes.zip")).not.toBeInTheDocument();
  });
});

describe("acceptsFile", () => {
  it("matches by extension, a type's family, or an exact type", () => {
    const png = new File([""], "shot.png", { type: "image/png" });
    expect(acceptsFile(undefined, png)).toBe(true);
    expect(acceptsFile("image/*", png)).toBe(true);
    expect(acceptsFile(".PNG", png)).toBe(true);
    expect(acceptsFile("image/jpeg, .pdf", png)).toBe(false);
    expect(acceptsFile("application/pdf,image/png", png)).toBe(true);
  });
});
