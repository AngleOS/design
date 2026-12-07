import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PlanBadge, type Status, StatusBadge } from "./status-badge.js";

const meta = {
  title: "Components/StatusBadge",
  component: StatusBadge,
  args: { status: "done", children: "Deployed" },
  argTypes: {
    status: { control: "select", options: ["failed", "attention", "running", "done", "neutral"] },
  },
} satisfies Meta<typeof StatusBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Deployed")).toHaveAttribute("data-status", "done");
  },
};

export const AllStatuses: Story = {
  render: () => {
    const rows: [Status, string][] = [
      ["done", "Deployed"],
      ["running", "Building"],
      ["attention", "Expiring soon"],
      ["failed", "Failed"],
      ["neutral", "Paused"],
    ];
    return (
      <div className="flex flex-wrap items-center gap-2">
        {rows.map(([status, label]) => (
          <StatusBadge key={status} status={status}>
            {label}
          </StatusBadge>
        ))}
      </div>
    );
  },
};

export const PlanBadges: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <PlanBadge plan="Plus" />
      <PlanBadge plan="Pro" />
      <PlanBadge plan="" />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Plus")).toHaveTextContent(/^needs Plus$/);
    await expect(canvas.getByText("Locked")).toHaveTextContent(/^Locked$/);
  },
};
