import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Source, Sources, SourcesContent, SourcesTrigger } from "./sources.js";

const meta = {
  title: "AI/Sources",
  decorators: [
    (Story) => (
      <div className="w-full max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Sources>
      <SourcesTrigger count={3} />
      <SourcesContent>
        <Source href="https://energy.example/heat-pumps" title="Heat pumps in cold climates" detail="energy.example" />
        <Source href="https://weather.example/winter" title="Winter temperature records" detail="weather.example" />
        <Source href="#report" download="report.pdf" title="report.pdf" detail="page 3" />
      </SourcesContent>
    </Sources>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("list", { name: "Sources" })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Used 3 sources" }));
    await expect(canvas.getByRole("link", { name: "report.pdf page 3" })).toHaveAttribute("download", "report.pdf");
    await expect(canvas.getByRole("link", { name: /Heat pumps in cold climates/ })).toHaveAttribute("target", "_blank");
  },
};
