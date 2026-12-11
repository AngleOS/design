import type { Meta, StoryObj } from "@storybook/react-vite";
import { Globe, Puzzle, Telescope } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { type ActiveTool, ActiveTools } from "./active-tools.js";

const meta = {
  title: "AI/ActiveTools",
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// What is on for the next messages: a chip that can be taken off has an ×; one the conversation sets only shows.
export const Default: Story = {
  render: () => {
    const off = (id: string) => ({ label: "turn off", run: () => setTools((now) => now.filter((t) => t.id !== id)) });
    const [tools, setTools] = useState<ActiveTool[]>([
      { id: "research", label: "Deep research", icon: <Telescope />, off: off("research") },
      { id: "web", label: "Web search", icon: <Globe />, off: off("web") },
      { id: "skills", label: "2 skills", icon: <Puzzle /> },
    ]);
    return <ActiveTools tools={tools} />;
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    await userEvent.click(canvas.getByRole("button", { name: "Web search: turn off" }));
    await waitFor(() => expect(canvas.getAllByRole("listitem")).toHaveLength(2));
    await expect(canvas.queryByRole("button", { name: /2 skills/ })).not.toBeInTheDocument();
  },
};
