import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plug } from "lucide-react";
import { expect, fn, userEvent } from "storybook/test";
import { ShellFrame } from "../../.storybook/app-frame.js";
import { EmptyNote, EmptyState } from "./empty-state.js";

const meta = {
  title: "Components/EmptyState",
  component: EmptyState,
  tags: ["!stable", "experimental"],
  args: { title: "No automations yet", children: "An automation runs a prompt on a schedule." },
  decorators: [
    (Story) => (
      <ShellFrame>
        <div className="flex min-h-80 flex-col">
          <Story />
        </div>
      </ShellFrame>
    ),
  ],
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { action: { href: "/automations/new", label: "New automation" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "No automations yet" })).toBeInTheDocument();
    await expect(canvas.getByRole("link", { name: "New automation" })).toHaveAttribute("href", "/automations/new");
  },
};

// Where nothing else on the page names the product, as a new chat: the app's mark above the title.
export const WithMark: Story = {
  args: { title: "Good morning", mark: true, byClock: true, children: "Ask anything, or pick up where you left off." },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Good morning" })).toBeInTheDocument();
  },
};

export const Action: Story = {
  args: {
    level: 2,
    title: "No runs yet",
    children: "It runs every morning at 8.",
    action: { label: "Run now", onClick: fn() },
  },
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Run now" }));
    await expect(args.action && "onClick" in args.action && args.action.onClick).toHaveBeenCalledOnce();
  },
};

// An empty list inside a page: its icon, or the app's mark without one.
export const Note: Story = {
  render: () => (
    <div className="grid max-w-2xl gap-6">
      <EmptyNote
        title="No connectors yet"
        icon={Plug}
        action={{ href: "/settings/connectors/new", label: "Add a connector" }}
      >
        Connect a tool and chats can use it.
      </EmptyNote>
      <EmptyNote>Files you upload show up here.</EmptyNote>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Add a connector" })).toBeInTheDocument();
    await expect(canvas.getByText("Files you upload show up here.")).toBeInTheDocument();
  },
};

export const NoMatches: Story = {
  render: () => <EmptyNote variant="search" query="invoices" onClear={fn()} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nothing matches ‘invoices’")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
  },
};
