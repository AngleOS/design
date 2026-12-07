import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { Button } from "./button.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible.js";

const meta = {
  title: "Components/Collapsible",
  component: Collapsible,
} satisfies Meta<typeof Collapsible>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ initialOpen = false }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="w-80 space-y-2">
      <div className="flex items-center justify-between gap-4 px-1">
        <span className="text-sm font-medium">3 recent builds</span>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Toggle builds">
            <ChevronsUpDown aria-hidden />
          </Button>
        </CollapsibleTrigger>
      </div>
      <div className="rounded-md border px-3 py-2 font-mono text-xs">build-1042 · passed</div>
      <CollapsibleContent className="space-y-2">
        <div className="rounded-md border px-3 py-2 font-mono text-xs">build-1041 · passed</div>
        <div className="rounded-md border px-3 py-2 font-mono text-xs">build-1040 · passed</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export const Default: Story = {
  render: () => <Demo />,
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole("button", { name: "Toggle builds" });
    await expect(canvas.queryByText("build-1041 · passed")).not.toBeInTheDocument();
    await userEvent.click(toggle);
    await expect(canvas.getByText("build-1041 · passed")).toBeVisible();
  },
};
