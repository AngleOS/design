import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { AppFrame, ShellFrame, StoryMark } from "../../.storybook/app-frame.js";
import { Button } from "./button.js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import { Page } from "./page.js";
import { PageHeader } from "./page-header.js";
import { SectionCard } from "./section-card.js";

const meta = {
  title: "Components/Page",
  component: Page,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Page>;
export default meta;
type Story = StoryObj<typeof meta>;

// A page in an app's frame: PageColumn gives it the gutters, Page its width and the rhythm between its blocks.
export const Column: Story = {
  render: () => (
    <AppFrame path="/files">
      <Page>
        <PageHeader
          title="Files"
          description="Everything you've uploaded, newest first."
          actions={<Button>Upload</Button>}
        />
        <SectionCard title="This week" description="3 files">
          <p className="text-sm">Quarterly report.pdf</p>
        </SectionCard>
        <SectionCard title="Earlier">
          <p className="text-sm">Board pack.pdf</p>
        </SectionCard>
      </Page>
    </AppFrame>
  ),
  play: async ({ canvas }) => {
    const page = canvas.getByRole("heading", { level: 1, name: "Files" }).closest('[data-slot="page"]');
    await expect(page).toHaveAttribute("data-width", "narrow");
    await expect(page?.closest('[data-slot="page-column"]')).toBeInTheDocument();
    // One main landmark: the frame's.
    await expect(canvas.getAllByRole("main")).toHaveLength(1);
  },
};

export const Widths: Story = {
  render: () => (
    <AppFrame path="/files">
      {(["slim", "narrow", "reading", "wide", "full"] as const).map((width) => (
        <Page key={width} width={width} className="mb-4">
          <div className="rounded-md border border-dashed p-3 text-muted-foreground text-sm">{width}</div>
        </Page>
      ))}
    </AppFrame>
  ),
  play: async ({ canvas }) => {
    const widths = ["slim", "narrow", "reading", "wide", "full"].map(
      (width) => (canvas.getByText(width).parentElement as HTMLElement).getBoundingClientRect().width,
    );
    // Each is at least as wide as the one before; at 1200 px the frame fits all but full.
    for (let i = 1; i < widths.length; i++) await expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1] as number);
  },
};

// A screen of its own with one thing in the middle: the main landmark, clear of the safe area.
export const Center: Story = {
  render: () => (
    <ShellFrame>
      <Page layout="center" width="slim">
        <StoryMark className="mx-auto h-6" />
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>Sign in</h1>
            </CardTitle>
            <CardDescription>We'll email you a link.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" />
            </div>
            <Button>Email me a link</Button>
          </CardContent>
        </Card>
      </Page>
    </ShellFrame>
  ),
  play: async ({ canvas }) => {
    const main = canvas.getByRole("main");
    await expect(main).toHaveAttribute("data-layout", "center");
    await expect(within(main).getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    // Centred: as much room above the card as below it.
    const card = canvas.getByRole("heading", { name: "Sign in" }).closest('[data-slot="card"]') as HTMLElement;
    const content = card.parentElement as HTMLElement;
    const { top, bottom } = content.getBoundingClientRect();
    const box = main.getBoundingClientRect();
    await expect(Math.abs(top - box.top - (box.bottom - bottom))).toBeLessThan(2);
  },
};

// A screen of its own read top to bottom, as a legal page or a shared chat.
export const Document: Story = {
  render: () => (
    <ShellFrame>
      <Page layout="document">
        <PageHeader title="Terms of service" description="Last updated 1 December 2026." />
        <section className="grid gap-2">
          <h2 className="font-semibold text-lg">Your account</h2>
          <p>You're responsible for what happens under your account, so keep your sign-in to yourself.</p>
        </section>
        <section className="grid gap-2">
          <h2 className="font-semibold text-lg">Your content</h2>
          <p>What you upload stays yours. We store it to show it back to you, and for nothing else.</p>
        </section>
      </Page>
    </ShellFrame>
  ),
  play: async ({ canvas }) => {
    const main = canvas.getByRole("main");
    await expect(main).toHaveAttribute("data-layout", "document");
    await expect(main).toHaveAttribute("data-width", "reading");
    await expect(getComputedStyle(main).paddingLeft).toBe("24px");
  },
};
