import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { expect, userEvent } from "storybook/test";
import { Button } from "./button.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import { SectionCard } from "./section-card.js";
import { GroupLabel, SectionHeader } from "./section-header.js";
import { Switch } from "./switch.js";

const meta = {
  title: "Components/SectionCard",
  component: SectionCard,
  tags: ["!stable", "experimental"],
  args: { children: null },
} satisfies Meta<typeof SectionCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="grid max-w-2xl gap-4">
      <SectionCard title="Profile" description="Signed in as ada@example.com">
        <div className="grid gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" defaultValue="Ada Lovelace" />
        </div>
      </SectionCard>
      <SectionCard title="Notifications">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="digest">Email me a weekly digest</Label>
          <Switch id="digest" defaultChecked />
        </div>
      </SectionCard>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Profile",
      "Notifications",
    ]);
  },
};

// A page with one section needs no h2 repeating its h1.
export const Untitled: Story = {
  render: () => (
    <div className="max-w-2xl">
      <SectionCard description="What the assistant remembers about you, from your chats.">
        <p className="text-sm">You prefer metric units.</p>
      </SectionCard>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
};

// A section of a page without a card: its h2, its description and its own actions.
export const Header: Story = {
  render: () => (
    <div className="grid max-w-2xl gap-6">
      <SectionHeader
        title="Beta cohort"
        description="Everyone who joined before launch."
        actions={
          <Button variant="outline" size="sm">
            Export
          </Button>
        }
      />
      <div className="grid gap-1">
        <GroupLabel>Team</GroupLabel>
        <p className="text-sm">Ada, Grace and Alan.</p>
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 2, name: "Beta cohort" })).toBeInTheDocument();
    await expect(canvas.getByRole("heading", { level: 2, name: "Team" })).toBeInTheDocument();
  },
};

// A page can move focus to a section's heading (from a hash or after an action) without making it a tab stop.
function FocusableHeadingDemo() {
  const webhookHeading = useRef<HTMLHeadingElement>(null);
  return (
    <div className="grid max-w-2xl gap-4">
      <div>
        <Button variant="outline" size="sm" onClick={() => webhookHeading.current?.focus()}>
          Focus webhook
        </Button>
      </div>
      <SectionCard title="Runs" description="Recent runs for this automation.">
        <p className="text-sm">Last run 4 minutes ago.</p>
      </SectionCard>
      <SectionCard
        id="webhook"
        title="Webhook"
        description="A secret URL other services can POST to."
        headingRef={webhookHeading}
      >
        <Button variant="outline" size="sm">
          Make a new URL
        </Button>
      </SectionCard>
    </div>
  );
}

export const FocusableHeading: Story = {
  render: () => <FocusableHeadingDemo />,
  play: async ({ canvas }) => {
    const runs = canvas.getByRole("heading", { level: 2, name: "Runs" });
    const webhook = canvas.getByRole("heading", { level: 2, name: "Webhook" });
    const jump = canvas.getByRole("button", { name: "Focus webhook" });
    const action = canvas.getByRole("button", { name: "Make a new URL" });

    await expect(runs).not.toHaveAttribute("tabindex");
    await expect(webhook).toHaveAttribute("tabindex", "-1");

    await userEvent.click(jump);
    await expect(webhook).toHaveFocus();

    await userEvent.tab();
    await expect(action).toHaveFocus();

    await userEvent.tab({ shift: true });
    await expect(jump).toHaveFocus();
  },
};
