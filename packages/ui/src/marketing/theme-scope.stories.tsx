import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Button } from "../components/button.js";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/card.js";
import { Input } from "../components/input.js";
import { Label } from "../components/label.js";
import { ThemeScope } from "./theme-scope.js";

const meta = {
  title: "Marketing/ThemeScope",
  component: ThemeScope,
  parameters: { layout: "padded" },
  args: {
    label: "Colours",
    themes: [
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark", className: "dark" },
      // A class from the story's stylesheet: a fictional roaster's tokens.
      { value: "saltmarsh", label: "Saltmarsh", className: "story-saltmarsh" },
    ],
    className: "max-w-md",
    children: (
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>Weekly delivery</CardTitle>
            <CardDescription>250 g of the house blend, roasted on Monday and posted on Tuesday.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Label htmlFor="postcode">Postcode</Label>
            <Input id="postcode" autoComplete="postal-code" />
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <Button type="submit">Start delivery</Button>
            <Button type="button" variant="outline">
              See the blends
            </Button>
          </CardFooter>
        </Card>
      </div>
    ),
  },
} satisfies Meta<typeof ThemeScope>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, canvasElement }) => {
    const scope = canvasElement.querySelector('[data-slot="theme-scope-content"]');
    await userEvent.click(canvas.getByRole("radio", { name: "Saltmarsh" }));
    await expect(scope).toHaveClass("story-saltmarsh");
    await expect(getComputedStyle(scope as Element).fontFamily).toMatch(/Iowan Old Style/);
    await userEvent.click(canvas.getByRole("radio", { name: "Light" }));
    await expect(scope).not.toHaveClass("story-saltmarsh");
  },
};

export const Phone: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  args: { defaultValue: "dark", className: undefined },
};

export const Tablet: Story = {
  globals: { viewport: { value: "tablet", isRotated: false } },
  args: { defaultValue: "saltmarsh" },
};

export const Laptop: Story = {
  globals: { viewport: { value: "laptop", isRotated: false } },
};
