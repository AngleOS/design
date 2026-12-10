import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mic, Plus } from "lucide-react";
import { useState } from "react";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import {
  Composer,
  ComposerActions,
  ComposerBanner,
  ComposerInput,
  ComposerSubmit,
} from "./composer.js";
import { IconAction } from "./icon-action.js";

const meta = {
  title: "Components/Composer",
  component: Composer,
  args: { onSubmit: fn(), children: null },
  // The frame's width, as in a page: centred, a composer would shrink to its placeholder.
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Composer>;
export default meta;
type Story = StoryObj<typeof meta>;

// A chat's: one row on a phone, the message above its actions from md.
export const Chat: Story = {
  render: (args) => (
    <Composer {...args}>
      <ComposerActions side="start">
        <IconAction label="Add files" className="rounded-full">
          <Plus />
        </IconAction>
      </ComposerActions>
      <ComposerInput placeholder="Ask anything" />
      <ComposerActions side="end">
        <ComposerSubmit />
      </ComposerActions>
    </Composer>
  ),
  play: async ({ args, canvas }) => {
    const box = canvas.getByRole("textbox", { name: "Message" });
    const send = canvas.getByRole("button", { name: "Send" });
    await expect(send).toHaveAttribute("aria-disabled", "true");

    await userEvent.type(box, "First line{Shift>}{Enter}{/Shift}second");
    await expect(box).toHaveValue("First line\nsecond");
    await expect(send).not.toHaveAttribute("aria-disabled");

    await userEvent.type(box, "{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledWith("First line\nsecond");
    await expect(box).toHaveValue("");
  },
};

function Streaming() {
  const [busy, setBusy] = useState(true);
  return (
    <Composer busy={busy} onStop={() => setBusy(false)} onSubmit={() => setBusy(true)}>
      <ComposerInput placeholder="Ask anything" />
      <ComposerActions side="end">
        <ComposerSubmit />
      </ComposerActions>
    </Composer>
  );
}

// While a reply streams, Send is Stop; Enter waits.
export const Busy: Story = {
  render: () => <Streaming />,
  play: async ({ canvas }) => {
    const stop = canvas.getByRole("button", { name: "Stop" });
    await userEvent.click(stop);
    await expect(canvas.getByRole("button", { name: "Send" })).toHaveFocus();
  },
};

// A send the server answers later: the message stays, and Send waits, until it says the message went.
export const Pending: Story = {
  args: {
    onSubmit: fn(() => new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 300))),
  },
  render: Chat.render,
  play: async ({ canvas }) => {
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "Kept if it fails{Enter}");
    await expect(canvas.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Send" })).not.toHaveAttribute("aria-disabled"),
    );
    await expect(box).toHaveValue("Kept if it fails");
  },
};

// Offline, say: the message can be written, and waits to be sent.
export const Disabled: Story = {
  args: { disabled: true },
  render: (args) => (
    <Composer {...args}>
      <ComposerBanner>You're offline. Your message sends when you reconnect.</ComposerBanner>
      <ComposerInput placeholder="Ask anything" />
      <ComposerActions side="end">
        <ComposerSubmit />
      </ComposerActions>
    </Composer>
  ),
  play: async ({ args, canvas }) => {
    const box = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(box, "Later{Enter}");
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await expect(box).toHaveValue("Later");
  },
};

// A comment box: the text above its actions at every width; Enter starts a new line and ⌘/Ctrl+Enter posts.
export const CommentBox: Story = {
  args: { layout: "stacked", submitOn: "mod-enter" },
  render: (args) => (
    <Composer {...args}>
      <ComposerInput aria-label="Comment" placeholder="Leave a comment" maxRows={12} />
      <ComposerActions side="end">
        <ComposerSubmit label="Comment">Comment</ComposerSubmit>
      </ComposerActions>
    </Composer>
  ),
  play: async ({ args, canvas }) => {
    const box = canvas.getByRole("textbox", { name: "Comment" });
    await userEvent.type(box, "Looks good{Enter}One nit");
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await userEvent.type(box, "{Control>}{Enter}{/Control}");
    await expect(args.onSubmit).toHaveBeenCalledWith("Looks good\nOne nit");
  },
};

// A one-row reply, as under a thread: the text keeps the row until it wraps.
export const Inline: Story = {
  args: { layout: "inline" },
  render: (args) => (
    <Composer {...args}>
      <ComposerInput aria-label="Reply" placeholder="Reply" />
      <ComposerActions side="end">
        <ComposerSubmit
          label="Reply"
          whenEmpty={{ label: "Dictate", icon: <Mic />, onClick: () => {} }}
        />
      </ComposerActions>
    </Composer>
  ),
  play: async ({ canvasElement, canvas }) => {
    const form = canvasElement.querySelector("form");
    await expect(canvas.getByRole("button", { name: "Dictate" })).toBeVisible();
    await userEvent.type(canvas.getByRole("textbox", { name: "Reply" }), "On it");
    await expect(canvas.getByRole("button", { name: "Reply" })).toBeVisible();
    await expect(form).not.toHaveAttribute("data-stack");
    await userEvent.type(canvas.getByRole("textbox", { name: "Reply" }), "{Shift>}{Enter}{/Shift}more");
    await expect(form).toHaveAttribute("data-stack", "always");
  },
};
