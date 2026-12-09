import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { expect } from "storybook/test";
import { AppFrame } from "../../.storybook/app-frame.js";
import { Badge } from "./badge.js";
import { Button } from "./button.js";
import { Page } from "./page.js";
import { BackLink, PageHeader } from "./page-header.js";

const meta = {
  title: "Components/PageHeader",
  component: PageHeader,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
  args: { title: "Automations" },
  decorators: [
    (Story) => (
      <AppFrame path="/automations">
        <Page>
          <Story />
        </Page>
      </AppFrame>
    ),
  ],
} satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    description: "Run prompts on a schedule.",
    actions: <Button>New automation</Button>,
  },
  play: async ({ canvas }) => {
    const heading = canvas.getByRole("heading", { level: 1, name: "Automations" });
    await expect(heading).toHaveAttribute("tabindex", "-1");
    await expect(canvas.getByText("Run prompts on a schedule.")).toBeInTheDocument();
  },
};

// A sub-page: the way back first, then the title with its meta, the actions and the menu.
export const SubPage: Story = {
  args: {
    back: { href: "/automations", label: "Automations" },
    title: "Morning digest",
    meta: <Badge variant="secondary">Paused</Badge>,
    actions: <Button>Run now</Button>,
    menu: (
      <Button variant="ghost" size="icon" aria-label="More for Morning digest">
        <MoreHorizontal aria-hidden />
      </Button>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Back to Automations" })).toHaveAttribute("href", "/automations");
    await expect(canvas.getByRole("heading", { level: 1, name: "Morning digest" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Run now" })).toBeInTheDocument();
  },
};

// A page in an area: the area's name above the title.
export const Area: Story = {
  args: { area: "Settings", title: "Passkeys" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Settings", { selector: "p" })).toBeInTheDocument();
    await expect(canvas.getByRole("heading", { level: 1, name: "Passkeys" })).toBeInTheDocument();
  },
};

// A full-height tool's header: one row, the way back an icon.
export const Compact: Story = {
  args: {
    size: "compact",
    back: { href: "/code", label: "Code" },
    title: "Fix the upload test",
    actions: (
      <Button size="sm" variant="outline">
        Share
      </Button>
    ),
  },
  play: async ({ canvas }) => {
    const back = canvas.getByRole("link", { name: "Back to Code" });
    const heading = canvas.getByRole("heading", { level: 1, name: "Fix the upload test" });
    await expect(Math.abs(back.getBoundingClientRect().top - heading.getBoundingClientRect().top)).toBeLessThan(12);
  },
};

export const Back: Story = {
  render: () => (
    <div className="flex gap-2">
      <BackLink href="/files" label="Files" />
      <BackLink href="/files" label="Files" variant="icon" />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("link", { name: "Back to Files" })).toHaveLength(2);
  },
};
