import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoonIcon } from "lucide-react";
import * as React from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { StoryBrandLogo } from "../../.storybook/brand-slots.js";
import { Button } from "../components/button.js";
import { ColorSchemeToggle } from "../components/color-scheme-toggle.js";
import { SiteHeader } from "./site-header.js";

const navLinks = [
  { label: "Features", href: "#features" },
  { label: "Developers", href: "#developers", current: true },
  { label: "Pricing", href: "#pricing" },
  { label: "Docs", href: "#docs" },
  { label: "Blog", href: "#blog" },
];

// A stand-in for a theme toggle in the actions slot, at the menu button's size.
const themeToggle = (
  <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label="Use the dark theme">
    <MoonIcon />
  </Button>
);

const primaryAction = (
  <Button asChild size="sm">
    <a href="#start">Start free</a>
  </Button>
);

const meta = {
  title: "Marketing/SiteHeader",
  component: SiteHeader,
  parameters: {
    layout: "fullscreen",
    viewport: {
      options: {
        phone: { name: "Phone (360)", styles: { width: "360px", height: "740px" }, type: "mobile" },
        tablet: { name: "Tablet (768)", styles: { width: "768px", height: "1024px" }, type: "tablet" },
        desktop: { name: "Desktop (1280)", styles: { width: "1280px", height: "800px" }, type: "desktop" },
      },
    },
  },
  args: {
    brand: <StoryBrandLogo />,
    links: navLinks,
  },
} satisfies Meta<typeof SiteHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  globals: { viewport: { value: "desktop" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("banner")).toBeVisible();
    await expect(canvas.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Developers" })).toHaveAttribute("aria-current", "page");
    // From md up the links are inline, so there is no menu button.
    await expect(canvas.queryByRole("button", { name: "Menu" })).toBeNull();
  },
};

export const WithActions: Story = {
  globals: { viewport: { value: "desktop" } },
  args: {
    bordered: true,
    actions: themeToggle,
    primaryAction,
  },
};

// Below md: the brand, the actions, the primary action and a menu button whose sheet lists the links.
export const Phone: Story = {
  globals: { viewport: { value: "phone" } },
  args: { bordered: true, actions: themeToggle, primaryAction },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole("navigation", { name: "Main" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Use the dark theme" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Start free" })).toBeVisible();
    const button = canvas.getByRole("button", { name: "Menu" });
    const menuId = button.getAttribute("aria-controls") ?? "";
    const menu = canvasElement.ownerDocument.getElementById(menuId);
    if (!menu) throw new Error(`aria-controls="${menuId}" names no element`);
    await expect(button).toHaveAttribute("popovertarget", menuId);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    // The bar keeps to one row: nothing wraps or spills past the phone's edge.
    await expect(canvasElement.ownerDocument.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    const sheet = within(menu);

    // Opening moves focus to the first link and marks the current page.
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "true"));
    await expect(menu).toBeVisible();
    await expect(menu).toHaveRole("navigation");
    await expect(menu).toHaveAccessibleName("Menu");
    await waitFor(() => expect(sheet.getByRole("link", { name: "Features" })).toHaveFocus());
    await expect(sheet.getByRole("link", { current: "page" })).toHaveTextContent("Developers");

    // Tab wraps inside the sheet, both ways.
    const close = sheet.getByRole("button", { name: "Close menu" });
    sheet.getByRole("link", { name: "Blog" }).focus();
    await userEvent.tab();
    await expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(sheet.getByRole("link", { name: "Blog" })).toHaveFocus();

    // Escape closes it and focus returns to the menu button.
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
    await waitFor(() => expect(menu).not.toBeVisible());
    await waitFor(() => expect(button).toHaveFocus());

    // Following a link closes it.
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "true"));
    // (The test page mustn't navigate: the vitest runner's frame would reload.)
    menu.addEventListener("click", (event) => event.preventDefault(), { once: true });
    await userEvent.click(sheet.getByRole("link", { name: "Pricing" }));
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
    await waitFor(() => expect(menu).not.toBeVisible());

    // So does its close button.
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "true"));
    await userEvent.click(sheet.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
    await waitFor(() => expect(button).toHaveFocus());
  },
};

// Links that arrive after the first render (fetched, or read from the URL) still get the hydrated sheet.
function LateLinks(props: React.ComponentProps<typeof SiteHeader>) {
  const [links, setLinks] = React.useState<typeof navLinks>([]);
  React.useEffect(() => setLinks(navLinks), []);
  return <SiteHeader {...props} links={links} />;
}

export const LinksAfterMount: Story = {
  globals: { viewport: { value: "phone" } },
  render: (args) => <LateLinks {...args} />,
  play: async ({ canvas }) => {
    const button = await canvas.findByRole("button", { name: "Menu" });
    await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
    await userEvent.click(button);
    const sheet = within(canvas.getByRole("navigation", { name: "Menu" }));
    await waitFor(() => expect(sheet.getByRole("link", { name: "Features" })).toHaveFocus());
  },
};

export const Tablet: Story = {
  globals: { viewport: { value: "tablet" } },
  args: { bordered: true, actions: themeToggle, primaryAction },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Menu" })).toBeNull();
  },
};

// The light/dark switch sits quietly between the links and the main action.
export const WithColorSchemeToggle: Story = {
  args: {
    bordered: true,
    actions: (
      <>
        <ColorSchemeToggle />
        <Button asChild size="sm">
          <a href="#start">Create an API key</a>
        </Button>
      </>
    ),
  },
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole("button", { name: "Switch to dark theme" });
    const start = canvas.getByRole("link", { name: "Create an API key" });
    await expect(toggle.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  },
};
