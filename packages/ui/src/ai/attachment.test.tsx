// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { FileText, X } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "./attachment.js";

function file(state: "uploading" | "error" | "done", onOpen = vi.fn(), onRemove = vi.fn()) {
  render(
    <Attachment state={state} data-testid="file">
      <AttachmentMedia>
        <FileText />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>report.pdf</AttachmentTitle>
        <AttachmentDescription>PDF · 2.4 MB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentTrigger aria-label="Open report.pdf" onClick={onOpen} />
      <AttachmentActions>
        <AttachmentAction label="Remove report.pdf" onClick={onRemove}>
          <X />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>,
  );
  return { onOpen, onRemove };
}

describe("Attachment", () => {
  it("says where its upload is", () => {
    file("uploading");
    expect(screen.getByTestId("file")).toHaveAttribute("data-state", "uploading");
  });

  it("opens the file from its trigger, and removes it from its own action alone", async () => {
    const { onOpen, onRemove } = file("done");

    await userEvent.click(screen.getByRole("button", { name: "Remove report.pdf" }));
    expect(onRemove).toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Open report.pdf" }));
    expect(onOpen).toHaveBeenCalled();
  });

  it("never submits the form it is in", () => {
    file("done");
    expect(screen.getByRole("button", { name: "Open report.pdf" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Remove report.pdf" })).toHaveAttribute("type", "button");
  });
});
