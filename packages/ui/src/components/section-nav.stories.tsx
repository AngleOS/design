import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AppFrame } from "../../.storybook/app-frame.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import { SectionCard } from "./section-card.js";
import { SectionFrame } from "./section-nav.js";

const meta = {
  title: "Components/SectionNav",
  component: SectionFrame,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SectionFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

const groups = [
  {
    title: "Account",
    pages: [
      { href: "/settings", label: "Profile" },
      { href: "/settings/passkeys", label: "Passkeys" },
    ],
  },
  {
    title: "Workspace",
    pages: [
      { href: "/settings/members", label: "Members" },
      { href: "/settings/billing", label: "Billing" },
    ],
  },
];

function Settings({ path }: { path: string }) {
  return (
    <AppFrame path={path}>
      <SectionFrame area="Settings" groups={groups} footer={{ href: "/help", label: "Help and feedback" }}>
        <div className="grid content-start gap-4">
          <SectionCard title="Passkeys" description="Sign in with your fingerprint, face or screen lock.">
            <div className="grid gap-2">
              <Label htmlFor="passkey">Name for this passkey</Label>
              <Input id="passkey" defaultValue="Laptop" />
            </div>
          </SectionCard>
        </div>
      </SectionFrame>
    </AppFrame>
  );
}

// An area with its own nav: a rail beside the page where the column has room, a button and its sheet elsewhere.
export const Default: Story = {
  args: { area: "Settings", groups, children: null },
  render: () => <Settings path="/settings/passkeys" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Passkeys" })).toBeInTheDocument();
    const nav = canvas.getByRole("navigation", { name: "Settings" });
    const rail = within(nav).getByRole("link", { name: "Passkeys" });
    // The rail at 1200 px; the button and its sheet on a phone.
    if (rail.checkVisibility()) {
      await expect(rail).toHaveAttribute("aria-current", "page");
      return;
    }
    await userEvent.click(within(nav).getByRole("button", { name: "Account / Passkeys" }));
    const sheet = await within(document.body).findByRole("dialog", { name: "Settings" });
    await expect(within(sheet).getByRole("link", { current: "page" })).toHaveTextContent("Passkeys");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
  },
};

// The phone's button opens a sheet of every page by group.
export const Phone: Story = {
  args: { area: "Settings", groups, children: null },
  globals: { viewport: { value: "mobile1" } },
  render: () => <Settings path="/settings/members" />,
  play: async ({ canvas }) => {
    const nav = canvas.getByRole("navigation", { name: "Settings" });
    const button = within(nav).getByRole("button", { name: "Workspace / Members" });
    if (!button.checkVisibility()) return;
    await userEvent.click(button);
    const sheet = await within(document.body).findByRole("dialog", { name: "Settings" });
    await expect(within(sheet).getByRole("group", { name: "Account" })).toBeInTheDocument();
    await expect(within(sheet).getByRole("link", { current: "page" })).toHaveTextContent("Members");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
  },
};
