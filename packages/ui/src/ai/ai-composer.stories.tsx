import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bot, FileText, FolderGit2, Globe, ImagePlus, Telescope } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../components/button.js";
import { DropdownMenuCheckboxItem } from "../components/dropdown-menu.js";
import { type ActiveTool, ActiveTools } from "./active-tools.js";
import { AIComposer, type AIComposerHandle, type AttachmentProgress } from "./ai-composer.js";
import { type DictationState, DictateButton } from "./dictate-button.js";
import { ModelPicker } from "./model-picker.js";

const meta = {
  title: "AI/AIComposer",
  component: AIComposer,
  args: { onSend: fn() },
  // The frame's width, as in a page: centred, a composer would shrink to its placeholder.
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-2xl pt-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AIComposer>;
export default meta;
type Story = StoryObj<typeof meta>;

const models = [
  { id: "fast", name: "Fast", description: "Quick everyday answers" },
  { id: "deep", name: "Deep", description: "Thinks before it answers" },
];

function Chat(args: Parameters<typeof AIComposer>[0]) {
  const [model, setModel] = useState("fast");
  const [web, setWeb] = useState(true);
  return (
    <AIComposer
      {...args}
      attachments={{ accept: "image/*,.pdf,.txt", max: 4 }}
      voice={{ onStart: () => {} }}
      model={<ModelPicker models={models} value={model} onValueChange={setModel} />}
      tools={
        <DropdownMenuCheckboxItem checked={web} onCheckedChange={setWeb}>
          <Globe />
          Web search
        </DropdownMenuCheckboxItem>
      }
      commands={[
        { id: "image", label: "Create an image", icon: <ImagePlus />, run: () => {} },
        {
          id: "research",
          label: "Deep research",
          hint: "Takes a few minutes",
          icon: <Telescope />,
          keywords: ["search", "report"],
          run: () => {},
        },
      ]}
      mentions={[
        { id: "researcher", label: "Researcher", hint: "Agent" },
        { id: "writer", label: "Writer", hint: "Agent" },
      ]}
    />
  );
}

// A chat's composer: "+" for files and tools, the model beside Send, voice while the box is empty.
export const Default: Story = {
  render: (args) => <Chat {...args} />,
  play: async ({ args, canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const box = canvas.getByRole("textbox", { name: "Message" });
    await expect(canvas.getByRole("button", { name: "Voice mode" })).toBeVisible();

    await userEvent.type(box, "Ask @wri");
    await userEvent.click(await page.findByRole("option", { name: /Writer/ }));
    await expect(box).toHaveValue("Ask @Writer ");

    await userEvent.type(box, "for a summary /rese");
    const research = await page.findByRole("option", { name: /Deep research/ });
    await expect(box).toHaveAttribute("aria-activedescendant", research.id);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.queryByRole("listbox")).not.toBeInTheDocument());

    await userEvent.keyboard("{Enter}");
    await expect(args.onSend).toHaveBeenCalledWith({
      text: "Ask @Writer for a summary /rese",
      attachments: [],
      mentions: [{ id: "writer", label: "Writer", hint: "Agent" }],
      pastes: [],
    });
  },
};

// While a reply streams, Send is Stop.
export const Streaming: Story = {
  args: { streaming: true, onStop: fn() },
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Stop" }));
    await expect(args.onStop).toHaveBeenCalled();
  },
};

// Offline: the message can be written, and waits.
export const Offline: Story = {
  args: { disabled: true, banner: "You're offline. Your message sends when you reconnect." },
  play: async ({ args, canvas }) => {
    await userEvent.type(canvas.getByRole("textbox", { name: "Message" }), "Later{Enter}");
    await expect(args.onSend).not.toHaveBeenCalled();
  },
};

// An app's own controls in the composer's slots: chips for what is on, a repository picker that takes a row of its own on
// a phone, and dictation beside Send.
export const AppControls: Story = {
  render: (args) => {
    const [dictation, setDictation] = useState<DictationState>("idle");
    const [tools, setTools] = useState<ActiveTool[]>([
      {
        id: "research",
        label: "Deep research",
        icon: <Telescope />,
        off: { label: "turn off", run: () => setTools((now) => now.filter((t) => t.id !== "research")) },
      },
      { id: "web", label: "Web search", icon: <Globe /> },
    ]);
    return (
      <AIComposer
        {...args}
        attachments={{ accept: "image/*" }}
        active={<ActiveTools tools={tools} />}
        actions={
          <Button type="button" variant="ghost" size="sm">
            <FolderGit2 />
            acme/web
          </Button>
        }
        trailing={
          <DictateButton
            state={dictation}
            onStart={() => setDictation("recording")}
            onStop={() => setDictation("idle")}
          />
        }
      />
    );
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Dictate" }));
    await expect(canvas.getByRole("button", { name: "Stop dictating" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Stop dictating" }));

    await userEvent.click(canvas.getByRole("button", { name: "Deep research: turn off" }));
    await waitFor(() => expect(canvas.queryByText("Deep research")).not.toBeInTheDocument());
    await expect(canvas.getByRole("button", { name: "acme/web" }).closest("[data-slot=composer-controls]")).not.toBeNull();
  },
};

// A message sent while a reply streams waits in the queue, above the box, until the reply ends.
export const Queue: Story = {
  args: { streaming: true, onStop: fn() },
  render: (args) => {
    const [waiting, setWaiting] = useState<string[]>([]);
    return (
      <AIComposer
        {...args}
        queue={{
          onAdd: ({ text }) => setWaiting((now) => [...now, text]),
          list: waiting.length > 0 && (
            <ul aria-label="Waiting" className="mb-2 rounded-xl border bg-card px-3 py-2 text-muted-foreground text-sm">
              {waiting.map((text, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two waiting messages may say the same
                <li key={i}>{text}</li>
              ))}
            </ul>
          ),
        }}
      />
    );
  },
  play: async ({ canvas }) => {
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "And add a summary");
    await userEvent.click(canvas.getByRole("button", { name: "Queue message" }));
    await expect(within(canvas.getByRole("list", { name: "Waiting" })).getByText("And add a summary")).toBeVisible();
    await expect(box).toHaveValue("");
    await expect(canvas.getByRole("button", { name: "Stop" })).toBeVisible();
  },
};

const files = [
  { id: "plan", label: "launch-plan.pdf", hint: "Yesterday", kind: "file" },
  { id: "notes", label: "meeting-notes.md", hint: "Last week", kind: "file" },
];

// "@" lists its groups under their headings; a group the app reads as the list opens says it is loading until then.
export const MentionGroups: Story = {
  args: {
    mentions: [
      {
        heading: "Agents",
        description: "Picking one starts a chat with it",
        icon: <Bot />,
        items: [
          { id: "researcher", label: "Researcher", kind: "agent" },
          { id: "writer", label: "Writer", kind: "agent" },
        ],
      },
      {
        heading: "Files",
        icon: <FileText />,
        load: () => new Promise((resolve) => setTimeout(() => resolve(files), 600)),
      },
    ],
  },
  play: async ({ args, canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "Compare @");
    await waitFor(() => expect(page.getByText("Loading…")).toBeVisible());
    await expect(page.getByText("Agents")).toBeVisible();
    await expect(page.getByText("Picking one starts a chat with it")).toBeVisible();

    await userEvent.type(box, "laun");
    await userEvent.click(await page.findByRole("option", { name: /launch-plan.pdf/ }));
    await userEvent.type(box, "with last quarter{Enter}");
    await expect(args.onSend).toHaveBeenCalledWith(
      expect.objectContaining({ mentions: [files[0]], text: "Compare @launch-plan.pdf with last quarter" }),
    );
  },
};

// Files the app processes after they upload, as documents it reads: the message can go while one is read, and waits
// on one that failed until it is retried or removed.
function Processing(args: Parameters<typeof AIComposer<string>>[0]) {
  const ref = useRef<AIComposerHandle<string>>(null);
  const reports = useRef<((progress: AttachmentProgress) => void)[]>([]);
  useEffect(() => {
    const read = (id: string) => async (_signal: AbortSignal, progress: (p: AttachmentProgress) => void) => {
      reports.current.push(progress);
      return id;
    };
    ref.current?.attach({ name: "launch-plan.pdf", type: "application/pdf" }, read("launch-plan"));
    ref.current?.attach({ name: "scan.pdf", type: "application/pdf" }, read("scan"));
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      reports.current[0]?.({ label: "Reading 3 of 12 pages" });
      reports.current[1]?.({ error: "Couldn't be read." });
    });
    return () => clearTimeout(timer);
  }, []);
  return <AIComposer<string> {...args} ref={ref} attachments={{ onAdd: async (file) => file.name }} />;
}

export const ProcessedFiles: Story = {
  render: (args) => <Processing {...(args as Parameters<typeof Processing>[0])} />,
  play: async ({ args, canvas }) => {
    const reading = await canvas.findByText("Reading 3 of 12 pages");
    await expect(reading.closest("[data-slot=attachment]")).toHaveAttribute("data-state", "processing");
    await expect(await canvas.findByText("Couldn't be read.")).toBeVisible();
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "Summarise these{Enter}");
    await expect(args.onSend).not.toHaveBeenCalled();

    await userEvent.click(canvas.getByRole("button", { name: "Remove scan.pdf" }));
    await userEvent.type(box, "{Enter}");
    await expect(args.onSend).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Summarise these", attachments: ["launch-plan"] }),
    );
  },
};

const log = Array.from({ length: 60 }, (_, i) => `12:00:${String(i).padStart(2, "0")} GET /api/health 200`).join("\n");

// A long paste is a chip, rather than filling the box: it opens to be edited, or put back as text.
export const LongPaste: Story = {
  args: { pastes: true },
  play: async ({ args, canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.click(box);
    await userEvent.paste(log);
    await expect(box).toHaveValue("");
    await expect(await canvas.findByText("60 lines")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Open Pasted text" }));
    await expect(await page.findByRole("textbox", { name: "Pasted text" })).toHaveValue(log);
    await userEvent.click(page.getByRole("button", { name: "Done" }));

    await userEvent.type(box, "Why does this fail?{Enter}");
    await expect(args.onSend).toHaveBeenCalledWith({
      text: "Why does this fail?",
      attachments: [],
      mentions: [],
      pastes: [log],
    });
  },
};
