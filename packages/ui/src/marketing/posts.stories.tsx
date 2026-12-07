import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PostArticle, PostIndex, PostList, type PostItem } from "./posts.js";

const samplePosts: PostItem[] = [
  {
    slug: "private-inference-architecture",
    title: "How we keep inference private by default",
    summary: "A walkthrough of memory-only request handling, encrypted storage, and verifiable deployments.",
    date: "2026-12-01",
    href: "#post-1",
    tag: "Engineering",
    readingTime: "6 min read",
  },
  {
    slug: "sdk-v2-release",
    title: "Streaming improvements in the v2 SDK",
    summary: "Lower first-token latency, typed tool calls, and drop-in retries across Node and Python.",
    date: "2026-11-18",
    href: "#post-2",
    tag: "Release",
    readingTime: "4 min read",
  },
  {
    slug: "upcoming-regions",
    title: "Expanding regional capacity in Europe",
    summary: "Notes from bringing up new clusters with strict data residency guarantees.",
    date: "2026-11-02",
    href: "#post-3",
    draft: true,
  },
];

const meta = {
  title: "Marketing/Posts",
  component: PostIndex,
  parameters: { layout: "padded" },
  args: {
    title: "Blog",
    description: "Product updates, engineering deep dives, and release notes.",
    posts: samplePosts,
    feeds: { rss: "#rss", atom: "#atom" },
  },
} satisfies Meta<typeof PostIndex>;
export default meta;
type Story = StoryObj<typeof meta>;

export const IndexList: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Blog" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "RSS" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Atom" })).toBeVisible();
    await expect(canvas.getByText("December 1, 2026")).toBeVisible();
  },
};

export const CardGrid: Story = {
  render: () => <PostList posts={samplePosts} variant="cards" columns={3} />,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("article")).toHaveLength(3);
  },
};

export const EmptyState: Story = {
  render: () => <PostList posts={[]} emptyMessage="No announcements published yet." />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No announcements published yet.")).toBeVisible();
  },
};

export const ArticleView: Story = {
  render: () => (
    <PostArticle
      title="How we keep inference private by default"
      date="2026-12-01"
      tag="Engineering"
      readingTime="6 min read"
      back={{ label: "Blog", href: "#blog" }}
      draft
    >
      <p className="leading-7 text-foreground">
        Every request flows directly from the edge proxy into an isolated worker with zero disk persistence.
      </p>
      <p className="leading-7 text-muted-foreground">
        When the stream finishes, temporary buffers are cleared before the connection returns to the pool.
      </p>
    </PostArticle>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Blog" })).toHaveAttribute("data-slot", "back-link");
    await expect(canvas.getByText("Draft: not published yet.")).toBeVisible();
  },
};
