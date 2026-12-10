import type { Meta, StoryObj } from "@storybook/react-vite";
import { PenLine, Search, Telescope } from "lucide-react";
import { expect, userEvent } from "storybook/test";
import { Plan, PlanContent, PlanDescription, PlanTrigger } from "./plan.js";
import { Task, TaskItem } from "./task.js";

const meta = {
  title: "AI/Plan",
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Research({ streaming }: { streaming: boolean }) {
  return (
    <Plan open={streaming}>
      <PlanTrigger
        icon={Telescope}
        title={streaming ? "Researching, round 2…" : "Researched 13 sources in 2 rounds"}
        streaming={streaming}
      />
      <PlanContent>
        <PlanDescription>Do heat pumps work in the cold?</PlanDescription>
        <Task icon={Search} title="Round 1: 2 searches">
          <TaskItem>Searched “heat pump cold climate”: 8 results</TaskItem>
          <TaskItem>Searched “COP below −10 °C”: 5 results</TaskItem>
        </Task>
        <Task icon={PenLine} title="Writing the report" />
      </PlanContent>
    </Plan>
  );
}

// Open while it runs.
export const Running: Story = { render: () => <Research streaming /> };

// Folded once it has run, until the reader opens it.
export const Done: Story = {
  render: () => <Research streaming={false} />,
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Do heat pumps work in the cold?")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Researched 13 sources in 2 rounds" }));
    await expect(canvas.getByText("Do heat pumps work in the cold?")).toBeVisible();
  },
};
