import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Home, Inbox, Plus, Settings } from "lucide-react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./sidebar.js";

const meta = {
  title: "Components/Sidebar",
  component: Sidebar,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Sidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

const pages = [
  { title: "Home", icon: Home, active: true },
  { title: "Inbox", icon: Inbox, badge: "3" },
  { title: "Documents", icon: FileText },
];

function Demo({ collapsible }: { collapsible?: "offcanvas" | "icon" }) {
  return (
    <SidebarProvider>
      <Sidebar collapsible={collapsible}>
        <SidebarHeader>
          <span className="px-2 py-1 font-semibold">Workspace</span>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Pages</SidebarGroupLabel>
            <SidebarGroupAction aria-label="New page">
              <Plus />
            </SidebarGroupAction>
            <SidebarGroupContent>
              <SidebarMenu>
                {pages.map((page) => (
                  <SidebarMenuItem key={page.title}>
                    <SidebarMenuButton asChild isActive={page.active} tooltip={page.title}>
                      <a href={`#${page.title.toLowerCase()}`}>
                        <page.icon />
                        <span>{page.title}</span>
                      </a>
                    </SidebarMenuButton>
                    {page.badge && <SidebarMenuBadge>{page.badge}</SidebarMenuBadge>}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Settings">
                <Settings />
                <span>Settings</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <header className="flex h-12 items-center gap-2 border-b px-3">
          <SidebarTrigger />
          <h1 className="font-medium text-sm">Home</h1>
        </header>
        <div className="p-4 text-muted-foreground text-sm">The page beside the sidebar.</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

// Below 768px the sidebar is a sheet the trigger opens; wider, it's docked and the trigger collapses it.
const phone = () => window.innerWidth < 768;

export const Offcanvas: Story = {
  render: () => <Demo />,
  play: async ({ canvas }) => {
    if (phone()) {
      await userEvent.click(canvas.getByRole("button", { name: "Open sidebar" }));
      const sheet = await within(document.body).findByRole("dialog", { name: "Menu" });
      await expect(within(sheet).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
      return;
    }
    const sidebar = canvas.getByRole("link", { name: "Home" }).closest('[data-slot="sidebar"]');
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await expect(canvas.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await expect(canvas.getByRole("separator", { name: "Resize sidebar" })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Close sidebar" }));
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    await expect(sidebar).toHaveAttribute("data-collapsible", "offcanvas");
    await userEvent.click(canvas.getByRole("button", { name: "Open sidebar" }));
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
  },
};

export const Icon: Story = {
  render: () => <Demo collapsible="icon" />,
  play: async ({ canvas }) => {
    if (phone()) return;
    await userEvent.click(canvas.getByRole("button", { name: "Close sidebar" }));
    const sidebar = canvas.getByRole("link", { name: "Home" }).closest('[data-slot="sidebar"]');
    await expect(sidebar).toHaveAttribute("data-collapsible", "icon");
    // Collapsed to icons, a menu button names itself in a tooltip.
    await userEvent.hover(canvas.getByRole("link", { name: "Inbox" }));
    await expect(await within(document.body).findByRole("tooltip", { name: "Inbox" })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Open sidebar" }));
  },
};
