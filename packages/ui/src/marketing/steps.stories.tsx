import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Steps } from "./steps.js";

const meta = {
  title: "Marketing/Steps",
  component: Steps,
  parameters: { layout: "padded" },
  args: {
    items: [
      { title: "Create an API key", description: "Pick Frankfurt or Dallas. The key only works in that region." },
      {
        title: "Change the base URL",
        description: "Set base_url to https://eu.api.example.com/v1 in any OpenAI-format client.",
      },
      { title: "Send a request", description: "Llama 3.3 70B starts streaming in about 300 ms." },
    ],
  },
} satisfies Meta<typeof Steps>;
export default meta;
type Story = StoryObj<typeof meta>;

function markerTops(canvasElement: HTMLElement): number[] {
  return [...canvasElement.querySelectorAll('[data-slot="step-marker"]')].map((m) => m.getBoundingClientRect().top);
}

// From md the steps stand side by side, their markers on one line.
export const Laptop: Story = {
  globals: { viewport: { value: "laptop", isRotated: false } },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    const [first, ...rest] = markerTops(canvasElement);
    for (const top of rest) await expect(top).toBe(first);
  },
};

export const Tablet: Story = {
  globals: { viewport: { value: "tablet", isRotated: false } },
};

// On a phone they run down a rail, each marker below the last.
export const Phone: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  play: async ({ canvasElement }) => {
    const [a, b, c] = markerTops(canvasElement) as [number, number, number];
    await expect(b).toBeGreaterThan(a);
    await expect(c).toBeGreaterThan(b);
  },
};

export const TwoSteps: Story = {
  args: {
    items: [
      { title: "Install the package", description: "npm i @acme/ui, with React 19 and Tailwind 4." },
      { title: "Import a theme", description: "One stylesheet of tokens sets every colour, radius and font." },
    ],
  },
};
