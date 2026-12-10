import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect, waitFor } from "storybook/test";
import { StreamingMarkdown } from "./streaming-markdown.js";

const meta = {
  title: "AI/StreamingMarkdown",
  component: StreamingMarkdown,
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StreamingMarkdown>;
export default meta;
type Story = StoryObj<typeof meta>;

const reply = `## Watering in July

Balcony plants in full sun lose most of their water by mid-afternoon. Water **before 9:00**, at the soil rather than the leaves.

1. Tomatoes: every day, about 2 litres a pot.
2. Basil: when the top 2 cm of soil is dry.
3. Lavender: once a week at most; it rots in wet soil.

| Plant | Litres a week | Shade it? |
|---|---|---|
| Tomato | 14 | No |
| Basil | 3 | After 14:00 |
| Lavender | 1 | No |

> A saucer under each pot keeps what drains through for the afternoon.

To log it, run \`plants water --all\` or:

\`\`\`ts
await water({ plant: "tomato", litres: 2 });
\`\`\`

See the [RHS guide](https://www.rhs.org.uk/garden-jobs/watering) for clay soils.`;

// A finished reply: headings, lists, a table, a quote, inline and fenced code, a link.
export const Reply: Story = {
  args: { children: reply },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("heading", { name: "Watering in July" })).toBeVisible();
    await expect(canvas.getByRole("table")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "RHS guide" })).toHaveAttribute("target", "_blank");
  },
};

function Growing() {
  const [length, setLength] = useState(0);
  useEffect(() => {
    if (length >= reply.length) return;
    const tick = setTimeout(() => setLength((at) => Math.min(at + 24, reply.length)), 16);
    return () => clearTimeout(tick);
  }, [length]);
  return <StreamingMarkdown streaming={length < reply.length}>{reply.slice(0, length)}</StreamingMarkdown>;
}

// The same reply as it streams in: a half-typed **bold or fence closes itself until the rest arrives.
export const Streaming: Story = {
  args: { children: "" },
  render: () => <Growing />,
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole("link", { name: "RHS guide" })).toBeVisible(), {
      timeout: 5000,
    });
  },
};
