import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import { Toaster, toast } from "./sonner.js";

const meta = {
  title: "Components/Toaster",
  component: Toaster,
  tags: ["!stable", "experimental"],
} satisfies Meta<typeof Toaster>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Toasts: Story = {
  render: () => (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => toast("Draft saved")}>
          Default
        </Button>
        <Button variant="outline" onClick={() => toast.success("Invite sent")}>
          Success
        </Button>
        <Button
          variant="outline"
          onClick={() => toast.error("Couldn't save", { description: "Check your connection and try again." })}
        >
          Error
        </Button>
      </div>
      <Toaster duration={60_000} />
    </>
  ),
  play: async ({ canvas }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "Success" }));
    // A toast fades in, so it's visible a moment after it's added.
    await waitFor(() => expect(body.getByText("Invite sent")).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Error" }));
    await waitFor(() => expect(body.getByText("Check your connection and try again.")).toBeVisible());
    // It follows the theme's scheme: the .dark class on <html>.
    const dark = document.documentElement.classList.contains("dark");
    await expect(document.querySelector("[data-sonner-toaster]")).toHaveAttribute(
      "data-sonner-theme",
      dark ? "dark" : "light",
    );
    toast.dismiss();
  },
};
