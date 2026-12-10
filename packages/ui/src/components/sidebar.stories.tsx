import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Home, Inbox, Layers, Plus, Settings } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Input } from "./input.js";
import { Label } from "./label.js";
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
import { Switch } from "./switch.js";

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

// A phone's chat with swipe="anywhere": a pan to the right that starts anywhere in the column opens the sidebar, as
// Slack's and Discord's do. The message list scrolls on its own, so it is marked data-sidebar-swipe-area; the code
// block and the table scroll sideways and keep their pans, and so does the field. The switch is the prop.
function ChatDemo() {
  const [anywhere, setAnywhere] = useState(true);
  return (
    <SidebarProvider className="h-svh min-h-0">
      <Sidebar swipe={anywhere ? "anywhere" : "edge"}>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Chats</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {["Site survey", "Quarterly numbers", "Onboarding"].map((title, i) => (
                  <SidebarMenuItem key={title}>
                    <SidebarMenuButton asChild isActive={i === 0}>
                      <a href={`#chat-${i}`}>
                        <span>{title}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-h-0">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
          <SidebarTrigger />
          <h1 className="flex-1 truncate font-medium text-sm">Site survey</h1>
          <Switch id="sidebar-swipe-anywhere" checked={anywhere} onCheckedChange={setAnywhere} />
          <Label htmlFor="sidebar-swipe-anywhere" className="text-xs">
            Open from anywhere
          </Label>
        </header>
        <div data-sidebar-swipe-area className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 text-sm">
          <p>The survey is booked for Thursday at 09:00, gate B. Swipe right on this message to open your chats.</p>
          <pre
            tabIndex={0}
            aria-label="Build command"
            className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs"
          >
            <code>npm run build --workspace packages/ui -- --filter=@angleos/ui --reporter=verbose --out-dir dist</code>
          </pre>
          <div tabIndex={0} role="region" aria-label="Readings" className="overflow-x-auto rounded-md border">
            <table className="w-max text-xs">
              <thead>
                <tr>
                  {["Point", "Easting", "Northing", "Level", "Surveyor", "Time"].map((cell) => (
                    <th key={cell} className="px-3 py-2 text-left font-medium">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {["B1", "531 204.18", "181 662.40", "12.06 m", "R. Okafor", "09:42"].map((cell) => (
                    <td key={cell} className="px-3 py-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p>Reply here if the time doesn't work.</p>
        </div>
        <div className="shrink-0 border-t p-3">
          <Input aria-label="Message" placeholder="Message" />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

// pan drags one finger to the right across an element, from 40 px into it or from x, as a phone's touch events, 30 ms
// a step.
async function pan(on: Element, x = on.getBoundingClientRect().left + 40, dx = 200) {
  const box = on.getBoundingClientRect();
  const y = box.top + box.height / 2;
  const touch = (clientX: number) => [new Touch({ identifier: 1, target: on, clientX, clientY: y })];
  const fire = (type: string, touches: Touch[], changed = touches) =>
    on.dispatchEvent(
      new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: changed }),
    );
  fire("touchstart", touch(x));
  for (const step of [0.25, 0.5, 1]) {
    await new Promise((resolve) => setTimeout(resolve, 30));
    fire("touchmove", touch(x + dx * step));
  }
  fire("touchend", [], touch(x + dx));
}

export const SwipeFromAnywhere: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  render: () => <ChatDemo />,
  play: async ({ canvas, canvasElement }) => {
    const wrapper = canvasElement.querySelector('[data-slot="sidebar-wrapper"]');
    const list = canvasElement.querySelector("[data-sidebar-swipe-area]");
    if (!wrapper || !list) throw new Error("no chat");
    const message = canvas.getByText(/Swipe right on this message/);
    const sheet = () => within(document.body).queryByRole("dialog");
    const touchAction = (el: Element) => getComputedStyle(el).touchAction;

    // On: the column and its list leave sideways pans to the page; the code block and table keep theirs.
    await waitFor(() => expect(wrapper).toHaveAttribute("data-sidebar-swipe", "anywhere"));
    await expect(touchAction(canvas.getByRole("main"))).toBe("pan-y pinch-zoom");
    await expect(touchAction(list)).toBe("pan-y pinch-zoom");
    await expect(touchAction(canvas.getByLabelText("Build command"))).toBe("auto");

    for (const own of [canvas.getByLabelText("Build command"), canvas.getByRole("table"), canvas.getByLabelText("Message")]) {
      await pan(own);
      await expect(sheet()).toBeNull();
    }
    await pan(message);
    await expect(await within(document.body).findByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(sheet()).toBeNull());

    // Off: the column is the browser's again and a pan from the middle does nothing; the edge still opens it.
    await userEvent.click(canvas.getByRole("switch", { name: "Open from anywhere" }));
    await waitFor(() => expect(wrapper).not.toHaveAttribute("data-sidebar-swipe"));
    await expect(touchAction(canvas.getByRole("main"))).toBe("auto");
    await pan(message);
    await expect(sheet()).toBeNull();
    await pan(message, 5);
    await expect(await within(document.body).findByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(sheet()).toBeNull());

    // Back on, as the story opens.
    await userEvent.click(canvas.getByRole("switch", { name: "Open from anywhere" }));
    await waitFor(() => expect(wrapper).toHaveAttribute("data-sidebar-swipe", "anywhere"));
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
