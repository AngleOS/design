import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { AppFrame } from "../../.storybook/app-frame.js";
import { Page } from "./page.js";
import { PageHeader } from "./page-header.js";
import {
  GridSkeleton,
  ListSkeleton,
  PageSkeleton,
  SettingsSkeleton,
  TableSkeleton,
  TranscriptSkeleton,
} from "./page-skeletons.js";

const meta = {
  title: "Components/PageSkeleton",
  component: PageSkeleton,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AppFrame path="/files">
        <Story />
      </AppFrame>
    ),
  ],
} satisfies Meta<typeof PageSkeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

const loadsOnce = async (canvas: { getAllByRole: (role: "status") => HTMLElement[] }) => {
  const status = canvas.getAllByRole("status");
  await expect(status).toHaveLength(1);
  await expect(status[0]).toHaveTextContent("Loading…");
};

export const Default: Story = {
  play: async ({ canvas }) => loadsOnce(canvas),
};

export const SubPage: Story = {
  args: { back: { href: "/files", label: "Files" }, list: "rows" },
  play: async ({ canvas }) => {
    await loadsOnce(canvas);
    await expect(canvas.getByRole("link", { name: "Back to Files" })).toBeInTheDocument();
  },
};

export const Cards: Story = {
  args: { width: "reading", list: "cards" },
  play: async ({ canvas }) => loadsOnce(canvas),
};

export const Transcript: Story = {
  render: () => <TranscriptSkeleton back={{ href: "/chats", label: "Chats" }} />,
  play: async ({ canvas }) => loadsOnce(canvas),
};

// The others stand in for part of a page whose header has already painted.
export const Parts: Story = {
  render: () => (
    <Page width="wide">
      <PageHeader title="Files" />
      <ListSkeleton rows={3} />
      <TableSkeleton />
      <GridSkeleton />
      <SettingsSkeleton />
    </Page>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("status")).toHaveLength(4);
  },
};
