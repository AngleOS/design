import type { Meta, StoryObj } from "@storybook/react-vite";
import { Globe, ImagePlus, Telescope } from "lucide-react";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DropdownMenuCheckboxItem } from "../components/dropdown-menu.js";
import { AIComposer } from "./ai-composer.js";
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
