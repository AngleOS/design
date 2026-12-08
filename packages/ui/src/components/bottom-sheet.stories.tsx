import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderInput, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import {
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  useRowFocus,
} from "./bottom-sheet.js";
import { Button } from "./button.js";

const meta = {
  title: "Components/BottomSheet",
  component: BottomSheet,
  args: {
    open: false,
    onOpenChange: () => {},
    title: "Item actions",
    children: null,
  },
} satisfies Meta<typeof BottomSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo() {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(false);
  const { rows, focusRow } = useRowFocus();
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSub(false);
      }}
      trigger={<Button variant="outline">More actions</Button>}
      title={sub ? "Move to folder" : "Item actions"}
      description={sub ? "Pick a destination." : "Choose an action for this item."}
    >
      <div ref={rows} className="flex flex-col">
        {sub ? (
          <>
            <BottomSheetBackRow
              onClick={() => {
                focusRow("move");
                setSub(false);
              }}
            />
            <BottomSheetRow onClick={() => setOpen(false)}>Inbox</BottomSheetRow>
            <BottomSheetRow onClick={() => setOpen(false)}>Archive</BottomSheetRow>
          </>
        ) : (
          <>
            <BottomSheetRow>
              <Share2 aria-hidden />
              Share link
            </BottomSheetRow>
            <BottomSheetRow
              data-row="move"
              onClick={() => {
                focusRow("back");
                setSub(true);
              }}
            >
              <FolderInput aria-hidden />
              Move to…
            </BottomSheetRow>
            <BottomSheetRow className="text-destructive [&_svg]:text-destructive">
              <Trash2 aria-hidden />
              Delete
            </BottomSheetRow>
          </>
        )}
      </div>
    </BottomSheet>
  );
}

export const Default: Story = {
  render: () => <Demo />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More actions" }));
    const body = within(document.body);
    await expect(await body.findByRole("dialog", { name: "Item actions" })).toBeVisible();
    await userEvent.click(body.getByRole("button", { name: "Move to…" }));
    await expect(body.getByRole("button", { name: "Back" })).toHaveFocus();
  },
};
