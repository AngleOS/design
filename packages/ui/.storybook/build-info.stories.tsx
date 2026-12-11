import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { LiveBuild, REPO } from "./build-info.js";

// The Welcome page's "Built from <sha>" line (Welcome.mdx), against a stubbed build.json: not in the sidebar (`!dev`),
// still tested, its colour contrast under every theme.
const SHA = "c7dd2117b2a7f0e3c9d4b1a6e8f5d2c3b4a59687";

// How many times the story's build.json was served, so a play can wait until LiveBuild has had its answer.
let served = 0;
function stubBuildJson(response: () => Response) {
  return () => {
    served = 0;
    const real = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      if (input !== "./build.json") return real(input, init);
      served++;
      return response();
    };
    return () => {
      globalThis.fetch = real;
    };
  };
}
async function answered() {
  await waitFor(() => expect(served).toBe(1));
  await new Promise((resolve) => setTimeout(resolve, 50));
}

const meta = {
  title: "Welcome build",
  component: LiveBuild,
  tags: ["!dev"],
  render: () => (
    <small>
      <LiveBuild />
      Built with Storybook
    </small>
  ),
} satisfies Meta<typeof LiveBuild>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Deployed: Story = {
  beforeEach: stubBuildJson(() => Response.json({ sha: SHA, built_at: "2026-12-10T21:09:03Z" })),
  play: async ({ canvas }) => {
    const link = await canvas.findByRole("link", { name: "c7dd211" });
    await expect(link).toHaveAttribute("href", `${REPO}/commit/${SHA}`);
    await expect(canvas.getByText("10 Dec 2026, 21:09 UTC")).toHaveAttribute("datetime", "2026-12-10T21:09:03Z");
  },
};

// `storybook dev` or a local build: no build.json, so no line.
export const NotDeployed: Story = {
  beforeEach: stubBuildJson(() => new Response("Not found", { status: 404 })),
  play: async ({ canvasElement }) => {
    await answered();
    await expect(canvasElement.textContent).toBe("Built with Storybook");
    await expect(canvasElement.querySelector("a")).toBeNull();
  },
};

// A build.json without a commit sha is ignored rather than shown.
export const Malformed: Story = {
  beforeEach: stubBuildJson(() => Response.json({ sha: "<script>", built_at: "yesterday" })),
  play: async ({ canvasElement }) => {
    await answered();
    await expect(canvasElement.textContent).toBe("Built with Storybook");
    await expect(canvasElement.querySelector("a")).toBeNull();
  },
};
