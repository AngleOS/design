import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AIComposer, type AIComposerHandle, type AIComposerProps, acceptsFile } from "./ai-composer.js";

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

    expect(onSend).toHaveBeenCalledWith({ text: "Hello", attachments: [], mentions: [], pastes: [] });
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
    expect(await screen.findByRole("listbox", { name: "Commands" })).toBeInTheDocument();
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
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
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
    expect(await screen.findByRole("listbox", { name: "Mentions" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: /Writer/ }));
    expect(box).toHaveValue("Ask @Writer ");

    await userEvent.type(box, "for a draft{Enter}");
    expect(onSend).toHaveBeenCalledWith({
      text: "Ask @Writer for a draft",
      attachments: [],
      mentions: [writer],
      pastes: [],
    });
  });

  it("attaches pasted files, sends them without text, and empties after", async () => {
    const { onSend, box } = composer({ attachments: { max: 2 } });
    const file = new File(["%PDF"], "report.pdf", { type: "application/pdf" });

    fireEvent.paste(box, { clipboardData: { files: [file] } });
    expect(screen.getByText("report.pdf")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith({ text: "", attachments: [file], mentions: [], pastes: [] });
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

  it("offers voice while empty with a custom icon and prefetch, and Stop while a reply streams", async () => {
    const onStart = vi.fn();
    const onPrepare = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(
      <AIComposer
        onSend={vi.fn()}
        voice={{ onStart, onPrepare, icon: <span data-testid="voice-icon" /> }}
      />,
    );

    const voiceButton = screen.getByRole("button", { name: "Voice mode" });
    expect(within(voiceButton).getByTestId("voice-icon")).toBeInTheDocument();
    await userEvent.hover(voiceButton);
    expect(onPrepare).toHaveBeenCalled();
    await userEvent.click(voiceButton);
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
    const list = await screen.findByRole("listbox", { name: "Commands" });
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
    expect(onSend).toHaveBeenCalledWith({ text: "Look", attachments: ["upload-a"], mentions: [], pastes: [] });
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

describe("AIComposer for an app's composer", () => {
  it("lists @ mentions in groups under their headings, loading a group's list as it opens", async () => {
    let settle: (items: { id: string; label: string; kind: string }[]) => void = () => {};
    const load = vi.fn(() => new Promise<{ id: string; label: string; kind: string }[]>((r) => (settle = r)));
    const onPick = vi.fn();
    const onSend = vi.fn();
    const { box } = composer({
      onSend,
      mentions: [
        { heading: "Agents", items: [{ id: "writer", label: "Writer", kind: "agent" }] },
        { heading: "Files", load, onPick },
      ],
    });

    await userEvent.type(box, "@");
    expect(load).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(screen.getByText("Agents")).toBeInTheDocument();
    // Enter while the list loads would send a half-typed mention.
    await userEvent.type(box, "pla{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await act(async () => settle([{ id: "f1", label: "plan.pdf", kind: "file" }]));
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    const files = screen.getByText("Files").closest("[cmdk-group]") as HTMLElement;
    await userEvent.click(within(files).getByRole("option", { name: "plan.pdf" }));
    expect(onPick).toHaveBeenCalledWith({ id: "f1", label: "plan.pdf", kind: "file" });

    await userEvent.type(box, "{Enter}");
    expect(onSend).toHaveBeenCalledWith(
      expect.objectContaining({ text: "@plan.pdf ", mentions: [{ id: "f1", label: "plan.pdf", kind: "file" }] }),
    );
  });

  it("says under a group's heading what picking from it does", async () => {
    const { box } = composer({
      mentions: [
        {
          heading: "Agents",
          description: "Agents start a new chat.",
          items: [{ id: "writer", label: "Writer" }],
        },
      ],
    });
    await userEvent.type(box, "@");
    expect(await screen.findByText("Agents start a new chat.")).toBeInTheDocument();
  });

  it("says a group's list couldn't load, and tries again", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue([{ id: "a", label: "Alpha" }]);
    const onMenuOpen = vi.fn();
    const { box } = composer({ mentions: [{ heading: "Projects", load }], onMenuOpen });

    await userEvent.type(box, "@");
    expect(onMenuOpen).toHaveBeenCalledWith("mentions");
    expect(await screen.findByRole("alert")).toHaveTextContent("Projects couldn't load.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("option", { name: "Alpha" })).toBeInTheDocument();
    expect(box).toHaveFocus();
  });

  it("sends to the queue while a reply streams, from Enter or Queue message beside Stop", async () => {
    const onSend = vi.fn();
    const onAdd = vi.fn();
    const onStop = vi.fn();
    const { box } = composer({ onSend, streaming: true, onStop, queue: { onAdd, list: <p>1 waiting</p> } });

    expect(screen.getByText("1 waiting")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Queue message" })).not.toBeInTheDocument();
    await userEvent.type(box, "Next{Enter}");
    expect(onAdd).toHaveBeenCalledWith({ text: "Next", attachments: [], mentions: [], pastes: [] });
    expect(box).toHaveValue("");

    await userEvent.type(box, "Then");
    await userEvent.click(screen.getByRole("button", { name: "Queue message" }));
    expect(onAdd).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Then" }));
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("waits while a reply streams, with no queue", async () => {
    const onSend = vi.fn();
    const { box } = composer({ onSend, streaming: true, onStop: vi.fn() });
    await userEvent.type(box, "Next{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("Next");
  });

  it("attaches files and items from its ref, and shows an upload's progress", async () => {
    const ref = createRef<AIComposerHandle<string>>();
    const onSend = vi.fn();
    let report: (p: { value?: number; label?: string }) => void = () => {};
    let done: (id: string) => void = () => {};
    render(
      <AIComposer<string>
        ref={ref}
        onSend={onSend}
        attachments={{ onAdd: async (file) => `id-${file.name}` }}
      />,
    );

    await act(async () => ref.current?.addFiles([new File(["x"], "shot.png", { type: "image/png" })]));
    act(() =>
      ref.current?.attach({ name: "notes.md" }, (_signal, progress) => {
        report = progress;
        return new Promise((resolve) => (done = resolve));
      }),
    );
    act(() => report({ value: 0.4, label: "Reading…" }));
    expect(screen.getByText("Reading 40%")).toBeInTheDocument();
    await act(async () => done("lib-notes"));

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ attachments: ["id-shot.png", "lib-notes"] }));
  });

  it("retries a failed upload, and has the app delete one removed after it uploaded", async () => {
    const onRemove = vi.fn();
    const onAdd = vi.fn().mockRejectedValueOnce(new Error("Network error")).mockResolvedValue("id-1");
    const { box } = composer({ attachments: { onAdd, onRemove } });
    fireEvent.paste(box, { clipboardData: { files: [new File(["a"], "a.txt")] } });

    // The whole reason, wrapped rather than cut off.
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    expect(screen.getByRole("alert")).toHaveClass("whitespace-normal!");
    await userEvent.click(screen.getByRole("button", { name: "Retry a.txt" }));
    expect(onAdd).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("1 B")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(onRemove).toHaveBeenCalledWith("id-1");
  });

  it("sends a file still being processed, and waits on one whose processing failed until it is retried", async () => {
    const reports: ((p: { value?: number; label?: string; done?: boolean; error?: string }) => void)[] = [];
    const signals: AbortSignal[] = [];
    const onAdd = vi.fn(async (file: File, signal: AbortSignal, progress: (typeof reports)[number]) => {
      signals.push(signal);
      reports.push(progress);
      return `id-${file.name}`;
    });
    const onRemove = vi.fn();
    const onSend = vi.fn();
    const { box } = composer({ onSend, attachments: { onAdd, onRemove } });
    fireEvent.paste(box, { clipboardData: { files: [new File(["a"], "a.pdf"), new File(["b"], "b.pdf")] } });
    await act(async () => {});

    act(() => reports[0]?.({ label: "Reading…", value: 0.5 }));
    const reading = screen.getByText("Reading 50%").closest("[data-slot=attachment]");
    expect(reading).toHaveAttribute("data-state", "processing");
    act(() => reports[1]?.({ error: "Couldn't be read." }));
    expect(screen.getByText("Couldn't be read.").closest("[data-slot=attachment]")).toHaveAttribute(
      "data-state",
      "error",
    );
    await userEvent.type(box, "Compare{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Retry b.pdf" }));
    expect(onAdd).toHaveBeenCalledTimes(3);
    expect(signals[1]?.aborted).toBe(true);
    await act(async () => {});
    expect(reading).toHaveAttribute("data-state", "processing");
    await userEvent.type(box, "{Enter}");
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ attachments: ["id-a.pdf", "id-b.pdf"] }));
    expect(signals[0]?.aborted).toBe(true);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("aborts a failed attempt's signal on retry, ignores its late progress, and clears processing when done", async () => {
    const reports: ((p: { value?: number; label?: string; done?: boolean; error?: string }) => void)[] = [];
    const signals: AbortSignal[] = [];
    let finishSecond: (id: string) => void = () => {};
    const onAdd = vi.fn((_file: File, signal: AbortSignal, progress: (typeof reports)[number]) => {
      signals.push(signal);
      reports.push(progress);
      if (signals.length === 1) return Promise.resolve("id-first");
      return new Promise<string>((resolve) => {
        finishSecond = resolve;
      });
    });
    const onSend = vi.fn();
    const { box } = composer({ onSend, attachments: { onAdd } });
    fireEvent.paste(box, { clipboardData: { files: [new File(["a"], "a.pdf")] } });
    await act(async () => {});

    act(() => reports[0]?.({ error: "Couldn't be read." }));
    await userEvent.click(screen.getByRole("button", { name: "Retry a.pdf" }));
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
    const chip = screen.getByText("Uploading…").closest("[data-slot=attachment]");
    expect(chip).toHaveAttribute("data-state", "uploading");

    // A stale callback from the aborted first attempt must not overwrite the in-flight retry.
    act(() => reports[0]?.({ done: true }));
    expect(chip).toHaveAttribute("data-state", "uploading");
    await userEvent.type(box, "Read{Enter}");
    expect(onSend).not.toHaveBeenCalled();

    await act(async () => finishSecond("id-second"));
    expect(chip).toHaveAttribute("data-state", "done");

    // Nor may it fail the newly succeeded retry.
    act(() => reports[0]?.({ error: "Stale failure" }));
    expect(chip).toHaveAttribute("data-state", "done");

    act(() => reports[1]?.({ label: "Reading…" }));
    expect(chip).toHaveAttribute("data-state", "processing");
    act(() => reports[1]?.({ done: true }));
    expect(chip).toHaveAttribute("data-state", "done");

    await userEvent.type(box, "{Enter}");
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ attachments: ["id-second"] }));
  });

  it("keeps what hidden hides out of view and out of the message, and sends it once shown again", async () => {
    const onSend = vi.fn();
    const images = (seeing: boolean) => ({ hidden: (f: { type?: string }) => !seeing && !!f.type?.startsWith("image/") });
    const { rerender } = render(<AIComposer onSend={onSend} attachments={images(true)} />);
    const box = screen.getByRole("textbox", { name: "Message" });
    fireEvent.paste(box, {
      clipboardData: { files: [new File(["a"], "a.png", { type: "image/png" }), new File(["b"], "b.txt")] },
    });
    expect(screen.getByText("a.png")).toBeInTheDocument();

    rerender(<AIComposer onSend={onSend} attachments={images(false)} />);
    expect(screen.queryByText("a.png")).not.toBeInTheDocument();
    await userEvent.type(box, "Hi{Enter}");
    expect(onSend).toHaveBeenLastCalledWith(expect.objectContaining({ attachments: [expect.objectContaining({ name: "b.txt" })] }));
    expect(screen.queryByText("b.txt")).not.toBeInTheDocument();

    rerender(<AIComposer onSend={onSend} attachments={images(true)} />);
    expect(screen.getByText("a.png")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenLastCalledWith(expect.objectContaining({ attachments: [expect.objectContaining({ name: "a.png" })] }));
  });

  it("has the app delete a file removed while it is processed", async () => {
    let report: (p: { label?: string }) => void = () => {};
    const onRemove = vi.fn();
    const { box } = composer({
      attachments: {
        onAdd: async (_file, _signal, progress) => {
          report = progress;
          return "id-a";
        },
        onRemove,
      },
    });
    fireEvent.paste(box, { clipboardData: { files: [new File(["a"], "a.pdf")] } });
    await act(async () => {});
    act(() => report({}));
    expect(screen.getByText("Processing…")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove a.pdf" }));
    expect(onRemove).toHaveBeenCalledWith("id-a");
  });

  it("has the app delete an upload that finishes after its file was removed", async () => {
    let finish: (id: string) => void = () => {};
    const onRemove = vi.fn();
    const { box } = composer({
      attachments: { onAdd: () => new Promise((resolve) => (finish = resolve)), onRemove },
    });
    fireEvent.paste(box, { clipboardData: { files: [new File(["a"], "a.txt")] } });
    await userEvent.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(onRemove).not.toHaveBeenCalled();
    await act(async () => finish("late"));
    expect(onRemove).toHaveBeenCalledWith("late");
  });

  it("tells the app which files it refused, and why", () => {
    const onRefuse = vi.fn();
    const { box } = composer({ attachments: { accept: "image/*", max: 1, onRefuse } });
    const zip = new File(["z"], "a.zip", { type: "application/zip" });
    const one = new File(["1"], "1.png", { type: "image/png" });
    const two = new File(["2"], "2.png", { type: "image/png" });

    fireEvent.paste(box, { clipboardData: { files: [zip, one, two] } });
    expect(onRefuse).toHaveBeenCalledWith([zip], "type");
    expect(onRefuse).toHaveBeenCalledWith([two], "full");
    expect(screen.getByText("1.png")).toBeInTheDocument();
  });

  it("attaches what the app's filter takes, from a paste or its ref", () => {
    const ref = createRef<AIComposerHandle>();
    const filter = vi.fn((files: File[]) => files.filter((file) => file.size < 3));
    const onRefuse = vi.fn();
    render(<AIComposer ref={ref} onSend={vi.fn()} attachments={{ filter, onRefuse }} />);
    const small = new File(["1"], "small.png", { type: "image/png" });
    const large = new File(["123"], "large.png", { type: "image/png" });

    const paste = fireEvent.paste(screen.getByRole("textbox"), { clipboardData: { files: [large] } });
    expect(paste).toBe(false);
    act(() => ref.current?.addFiles([small, large]));
    expect(filter).toHaveBeenLastCalledWith([small, large]);
    expect(screen.getByText("small.png")).toBeInTheDocument();
    expect(screen.queryByText("large.png")).not.toBeInTheDocument();
    expect(onRefuse).not.toHaveBeenCalled();
  });

  it("makes a long paste a chip, sent as a paste, unless Shift is held", async () => {
    const onSend = vi.fn();
    const { box } = composer({ onSend, pastes: { lines: 3 } });
    const long = "one\ntwo\nthree\nfour";

    fireEvent.paste(box, { clipboardData: { files: [], getData: () => long } });
    expect(box).toHaveValue("");
    expect(await screen.findByText("Pasted text")).toBeInTheDocument();
    expect(screen.getByText("4 lines")).toBeInTheDocument();

    fireEvent.keyDown(box, { key: "Shift", shiftKey: true });
    fireEvent.paste(box, { clipboardData: { files: [], getData: () => "a\nb\nc\nd" } });
    fireEvent.keyUp(box, { key: "Shift" });
    expect(screen.queryByText("Pasted text 2")).not.toBeInTheDocument();

    await userEvent.type(box, "Summarise this{Enter}");
    expect(onSend).toHaveBeenCalledWith({ text: "Summarise this", attachments: [], mentions: [], pastes: [long] });
    expect(screen.queryByText("Pasted text")).not.toBeInTheDocument();
  });

  it("tells the app its pastes as they change, and takes them back from its ref", async () => {
    const ref = createRef<AIComposerHandle>();
    const onPastesChange = vi.fn();
    render(<AIComposer ref={ref} onSend={vi.fn()} pastes={{ lines: 3 }} onPastesChange={onPastesChange} />);
    expect(onPastesChange).not.toHaveBeenCalled();

    act(() => ref.current?.setPastes(["one\ntwo\nthree\nfour"]));
    expect(onPastesChange).toHaveBeenLastCalledWith(["one\ntwo\nthree\nfour"]);
    await userEvent.click(await screen.findByRole("button", { name: /Remove/ }));
    expect(onPastesChange).toHaveBeenLastCalledWith([]);
  });

  it("puts a paste back as text from its dialog", async () => {
    const { box } = composer({ pastes: { chars: 5 } });
    await userEvent.type(box, "Then");
    fireEvent.paste(box, { clipboardData: { files: [], getData: () => "a long paste" } });

    await userEvent.click(await screen.findByRole("button", { name: "Open Pasted text" }));
    await userEvent.click(screen.getByRole("button", { name: "Insert as text" }));
    expect(box).toHaveValue("a long paste\n\nThen");
    expect(screen.queryByText("Pasted text")).not.toBeInTheDocument();
  });

  it("opens the lazy + dropdown with files and tools when tools are passed without a custom plus slot", async () => {
    render(<AIComposer onSend={vi.fn()} attachments={{}} tools={<div role="menuitem">Web search</div>} />);

    const trigger = screen.getByRole("button", { name: "Add files and tools" });
    expect(trigger).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add files and tools" })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole("button", { name: "Add files and tools" }));
    expect(await screen.findByRole("menuitem", { name: "Add files" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Web search" })).toBeInTheDocument();
  });

  it("puts the app's own +, controls and trailing buttons in their places", async () => {
    const onKeyDown = vi.fn();
    render(
      <AIComposer
        onSend={vi.fn()}
        attachments={{}}
        plus={<button type="button">Tools</button>}
        actions={<button type="button">Repository</button>}
        trailing={<button type="button">Dictate</button>}
        commands={[{ id: "a", label: "Ask", run: vi.fn() }]}
        inputProps={{ id: "message", "aria-label": "Message Code", onKeyDown }}
      />,
    );
    const box = screen.getByRole("textbox", { name: "Message Code" });
    expect(box).toHaveAttribute("id", "message");
    expect(screen.queryByRole("button", { name: "Add files" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tools" }).closest("[data-side=start]")).not.toBeNull();
    const controls = screen.getByRole("button", { name: "Repository" }).closest("[data-slot=composer-controls]");
    expect(controls).not.toBeNull();
    expect(controls?.closest("[data-side=start]")).toHaveClass("max-md:contents");
    const end = screen.getByRole("button", { name: "Dictate" }).closest("[data-side=end]") as HTMLElement;
    expect(within(end).getByRole("button", { name: "Send" })).toBeInTheDocument();

    await userEvent.type(box, "{ArrowUp}");
    expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: "ArrowUp" }));
    onKeyDown.mockClear();
    // A key the "/" list takes is the list's.
    await userEvent.type(box, "/{ArrowDown}");
    expect(onKeyDown).not.toHaveBeenCalledWith(expect.objectContaining({ key: "ArrowDown" }));
  });

  it("caps active chips on phones when both active and actions are set, and omits empty wrappers for actions alone", () => {
    const { rerender } = render(
      <AIComposer
        onSend={vi.fn()}
        plus={<button type="button">Tools</button>}
        active={<span data-testid="chips">Deep research</span>}
        actions={<button type="button">Repository</button>}
      />,
    );
    const tools = screen.getByRole("button", { name: "Tools" });
    const chips = screen.getByTestId("chips");
    const wrapper = tools.parentElement as HTMLElement;
    expect(wrapper).toContainElement(chips);
    expect(wrapper).toHaveClass("max-md:max-w-2/5", "md:contents");
    const start = wrapper.closest("[data-side=start]") as HTMLElement;
    expect(start).toHaveClass("max-md:contents");
    expect(screen.getByRole("button", { name: "Repository" }).closest("[data-side=start]")).toBe(start);

    rerender(<AIComposer onSend={vi.fn()} actions={<button type="button">Repository</button>} />);
    const controls = screen.getByRole("button", { name: "Repository" }).closest("[data-slot=composer-controls]");
    const actionsOnlyStart = controls?.closest("[data-side=start]") as HTMLElement;
    expect(actionsOnlyStart.children).toHaveLength(1);
    expect(actionsOnlyStart.firstElementChild).toBe(controls);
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
