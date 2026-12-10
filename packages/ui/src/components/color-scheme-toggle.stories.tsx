import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { COLOR_SCHEME_STORAGE_KEY } from "../lib/color-scheme.js";
import { ColorSchemeToggle } from "./color-scheme-toggle.js";

const meta = {
  title: "Components/ColorSchemeToggle",
  component: ColorSchemeToggle,
} satisfies Meta<typeof ColorSchemeToggle>;
export default meta;
type Story = StoryObj<typeof meta>;

const opacity = (el: Element) => getComputedStyle(el).opacity;

// It switches the whole page, Storybook's canvas included, so the play switches back and forgets the choice.
export const Default: Story = {
  play: async ({ canvas }) => {
    const root = document.documentElement;
    const button = canvas.getByRole("button", { name: "Switch to dark theme" });
    await expect(button).not.toHaveAttribute("aria-pressed");
    const [moon, sun] = button.querySelectorAll("svg");
    await expect(opacity(moon!)).toBe("1");
    await expect(opacity(sun!)).toBe("0");
    await expect(moon!.getBoundingClientRect().width).toBe(16);

    await userEvent.hover(button);
    await expect(
      await within(document.body).findByRole("tooltip", { name: "Switch to dark theme" }),
    ).toBeInTheDocument();

    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName("Switch to light theme"));
    await expect(root).toHaveClass("dark");
    // Both fades run together but can end a frame apart, so wait for the pair.
    await waitFor(() => expect([opacity(sun!), opacity(moon!)]).toEqual(["1", "0"]));

    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName("Switch to dark theme"));
    await expect(root).not.toHaveClass("dark");
    localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
  },
};
