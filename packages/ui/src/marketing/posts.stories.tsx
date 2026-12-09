import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PostArticle, PostIndex, PostList, type PostItem } from "./posts.js";

const samplePosts: PostItem[] = [
  {
    slug: "private-inference-architecture",
    title: "How we keep inference private by default",
    summary: "Where a prompt lives between the edge proxy and the model, and why none of it reaches a disk.",
    date: "2026-12-01",
    href: "#post-1",
    tag: "Engineering",
    readingTime: "6 min read",
  },
  {
    slug: "sdk-v2-release",
    title: "Streaming improvements in the v2 SDK",
    summary: "Tool calls are typed in Node and Python, and a dropped stream now retries twice before it fails.",
    date: "2026-11-18",
    href: "#post-2",
    tag: "Release",
    readingTime: "4 min read",
  },
  {
    slug: "upcoming-regions",
    title: "A second data centre in Frankfurt",
    summary: "How we moved half of eu-central to a second building in November without a key leaving the EU.",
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
    description: "Release notes and write-ups from the engineers who run the API, about two a month.",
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
        A request goes from the edge proxy to a worker that has no disk mounted.
      </p>
      <p className="leading-7 text-muted-foreground">
        When the stream closes, the worker zeroes its buffers before it takes the next request.
      </p>
    </PostArticle>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Blog" })).toHaveAttribute("data-slot", "back-link");
    await expect(canvas.getByText("Draft: not published yet.")).toBeVisible();
  },
};
