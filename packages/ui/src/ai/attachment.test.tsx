// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { FileText, X } from "lucide-react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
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

function setHorizontalMetrics(el: HTMLElement, { clientWidth, scrollWidth, scrollLeft }: {
  clientWidth: number;
  scrollWidth: number;
  scrollLeft: number;
}) {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
  Object.defineProperty(el, "scrollLeft", { configurable: true, writable: true, value: scrollLeft });
}

describe("AttachmentGroup", () => {
  it("tracks scrollable inline edges across LTR, RTL, scroll positions and opt-out", () => {
    const onScroll = vi.fn();
    const ref = React.createRef<HTMLDivElement>();
    const { rerender } = render(
      <AttachmentGroup ref={ref} data-testid="group" onScroll={onScroll}>
        <Attachment>
          <AttachmentContent>
            <AttachmentTitle>report.pdf</AttachmentTitle>
          </AttachmentContent>
        </Attachment>
      </AttachmentGroup>,
    );

    const group = screen.getByTestId("group");
    expect(ref.current).toBe(group);
    expect(group).toHaveAttribute("data-fade-edges", "");
    expect(group).not.toHaveAttribute("data-scrollable");

    // Overflowing at the start: only the trailing edge fades.
    setHorizontalMetrics(group, { clientWidth: 200, scrollWidth: 500, scrollLeft: 0 });
    fireEvent.scroll(group);
    expect(onScroll).toHaveBeenCalledTimes(1);
    expect(group).toHaveAttribute("data-scrollable", "end");

    // Mid-scroll: both edges fade.
    group.scrollLeft = 100;
    fireEvent.scroll(group);
    expect(group).toHaveAttribute("data-scrollable", "start end");

    // At the end: only the leading edge fades.
    group.scrollLeft = 300;
    fireEvent.scroll(group);
    expect(group).toHaveAttribute("data-scrollable", "start");

    // RTL negative scrollLeft behaves symmetrically.
    group.scrollLeft = -100;
    fireEvent.scroll(group);
    expect(group).toHaveAttribute("data-scrollable", "start end");

    // Opting out removes both the fade marker and data-scrollable.
    rerender(
      <AttachmentGroup ref={ref} data-testid="group" fadeEdges={false} onScroll={onScroll}>
        <Attachment>
          <AttachmentContent>
            <AttachmentTitle>report.pdf</AttachmentTitle>
          </AttachmentContent>
        </Attachment>
      </AttachmentGroup>,
    );
    expect(group).not.toHaveAttribute("data-fade-edges");
    expect(group).not.toHaveAttribute("data-scrollable");

    fireEvent.scroll(group);
    expect(group).not.toHaveAttribute("data-scrollable");
  });
});
