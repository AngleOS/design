import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Grid } from "./grid.js";
import { Text } from "./text.js";

const meta = {
  title: "Layout/Grid",
  component: Grid,
  args: { columns: { base: 1, md: 3 }, gap: "md" },
} satisfies Meta<typeof Grid>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One column on a phone, three from `md` up (this canvas is wider than `md`), `md` apart. */
export const Default: Story = {
  render: (args) => (
    <Grid as="ul" columns={args.columns} gap={args.gap} aria-label="Plans">
      {["Free", "Team", "Business", "Enterprise", "Education", "Nonprofit"].map((plan) => (
        <Text as="li" key={plan} variant="callout" className="rounded-md border border-border bg-card p-(--space-md)">
          {plan}
        </Text>
      ))}
    </Grid>
  ),
  play: async ({ canvas }) => {
    const items = canvas.getAllByRole("listitem").map((li) => li.getBoundingClientRect());
    const [first, second, , fourth] = items;
    if (!first || !second || !fourth) throw new Error("four items");
    await expect(new Set(items.map((r) => r.top)).size).toBe(2);
    await expect(second.left - first.right).toBe(16);
    await expect(fourth.top - first.bottom).toBe(16);
  },
};
