import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Home, Inbox, Layers, Plus, Settings } from "lucide-react";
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
        {/* The header's name is a large menu button with a mark, so collapsed to icons the mark stays and the name
            hides (and names it in a tooltip); plain text there would be cut at the rail's edge. */}
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="lg" tooltip="Workspace">
                <a href="#workspace">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                    <Layers />
                  </span>
                  <span className="font-semibold">Workspace</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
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

// Below 768px the sidebar is a sheet the trigger opens, whatever its `collapsible`; wider, it's docked and the trigger
// collapses it. The tests run at 1200×900 (@storybook/addon-vitest's viewport), so CI plays the docked one.
// On a phone the sheet also opens with a swipe from the left edge. On iOS with a page to go back to, the first 24 px
// are the back swipe's and the sheet opens from 24 to 48 px in: open a story from another page to try both on an
// iPhone (useSidebarSwipe's tests cover each mode; design#182).
const phone = () => window.innerWidth < 768;

async function expectSheet(canvas: ReturnType<typeof within>) {
  await userEvent.click(canvas.getByRole("button", { name: "Open sidebar" }));
  const sheet = await within(document.body).findByRole("dialog", { name: "Menu" });
  await expect(within(sheet).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
}

export const Offcanvas: Story = {
  render: () => <Demo />,
  play: async ({ canvas }) => {
    if (phone()) return expectSheet(canvas);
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
  play: async ({ canvas, canvasElement }) => {
    if (phone()) return expectSheet(canvas);
    const sidebar = canvas.getByRole("link", { name: "Home" }).closest('[data-slot="sidebar"]');
    await expect(sidebar).toHaveAttribute("data-collapsible", "");
    await userEvent.click(canvas.getByRole("button", { name: "Close sidebar" }));
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    await expect(sidebar).toHaveAttribute("data-collapsible", "icon");
    await expectRailHoldsItsContent(canvasElement);
    // Collapsed to icons, a menu button names itself in a tooltip.
    await userEvent.hover(canvas.getByRole("link", { name: "Inbox" }));
    await expect(await within(document.body).findByRole("tooltip", { name: "Inbox" })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Open sidebar" }));
    await expect(sidebar).toHaveAttribute("data-collapsible", "");
  },
};

// Collapsed to icons, the rail holds what's in it: its names and labels are hidden, nothing shows past its edge over
// the page (where the header's name once covered the page's sidebar button), and the footer stays on screen.
async function expectRailHoldsItsContent(canvasElement: HTMLElement) {
  const container = canvasElement.querySelector<HTMLElement>('[data-slot="sidebar-container"]');
  if (!container) throw new Error("no sidebar container");
  // The rail narrows and the labels fade over a transition: measure where they end.
  await waitFor(() => expect(container.getAnimations({ subtree: true })).toEqual([]));
  const rail = container.getBoundingClientRect();
  await expect(rail.width).toBe(48);
  const labels = ["Workspace", "Pages", "Home", "Inbox", "3", "Documents", "Settings"];
  const shownLabels = labels.filter((label) =>
    textNodes(within(container).getByText(label)).some((text) => (shownBox(text, container)?.width ?? 0) > 0),
  );
  await expect(shownLabels).toEqual([]);
  // Every element's box and every run of text (which can run past its element's box) that shows lies in the rail.
  const past = [...container.querySelectorAll("*"), ...textNodes(container)].flatMap((node) => {
    const box = shownBox(node, container);
    if (!box?.width || !box.height || (box.left >= rail.left - 0.5 && box.right <= rail.right + 0.5)) return [];
    const what = node instanceof Element ? `<${node.tagName.toLowerCase()}>` : `"${node.textContent}"`;
    return [`${what} at ${Math.round(box.left)}–${Math.round(box.right)}px`];
  });
  await expect(past).toEqual([]);
  // So is anything wider than an icon a consumer puts in it: the rail cuts it at its edge.
  await expect(getComputedStyle(container).overflowX).toBe("hidden");
  // The page's own button to open it again isn't under any of it.
  const trigger = within(canvasElement).getByRole("button", { name: "Open sidebar" });
  const box = trigger.getBoundingClientRect();
  await expect(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest("button")).toBe(trigger);
  const settings = within(container).getByRole("button", { name: "Settings" }).getBoundingClientRect();
  await expect(settings.bottom).toBeLessThanOrEqual(Math.min(rail.bottom, window.innerHeight));
}

function textNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) nodes.push(walker.currentNode as Text);
  return nodes;
}

// The part of an element's box, or of a run of text, that shows: cut by each ancestor up to `root` that clips, or null
// when it doesn't render or is transparent.
function shownBox(node: Element | Text, root: HTMLElement): DOMRect | null {
  const element = node instanceof Element ? node : node.parentElement;
  if (!element?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
  const range = document.createRange();
  range.selectNodeContents(node);
  let { left, top, right, bottom } = node instanceof Element ? node.getBoundingClientRect() : range.getBoundingClientRect();
  for (let clip = node.parentElement; clip; clip = clip === root ? null : clip.parentElement) {
    if (getComputedStyle(clip).overflowX === "visible") continue;
    const edge = clip.getBoundingClientRect();
    left = Math.max(left, edge.left);
    right = Math.min(right, edge.right);
    top = Math.max(top, edge.top);
    bottom = Math.min(bottom, edge.bottom);
  }
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
