import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover.js";

const meta = {
  title: "Components/Popover",
  component: Popover,
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Dimensions</Button>
      </PopoverTrigger>
      <PopoverContent aria-labelledby="popover-title">
        <PopoverHeader>
          <PopoverTitle id="popover-title">Dimensions</PopoverTitle>
          <PopoverDescription>Set the size for this panel.</PopoverDescription>
        </PopoverHeader>
        <div className="grid gap-2">
          <div className="grid grid-cols-3 items-center gap-2">
            <Label htmlFor="popover-width">Width</Label>
            <Input id="popover-width" defaultValue="320px" className="col-span-2" />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Dimensions" }));
    const body = within(document.body);
    await waitFor(() => expect(body.getByText("Set the size for this panel.")).toBeVisible());
    await expect(body.getByLabelText("Width")).toHaveValue("320px");
  },
};
