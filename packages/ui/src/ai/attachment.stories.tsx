import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlert, FileText, ImageIcon, Plus, X } from "lucide-react";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { Spinner } from "../components/spinner.js";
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

const meta = {
  title: "AI/Attachment",
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const open = fn();
const remove = fn();

// Every state of an upload, in the composer's row of files.
export const States: Story = {
  render: () => (
    <AttachmentGroup>
      <Attachment state="done">
        <AttachmentMedia>
          <FileText />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>report.pdf</AttachmentTitle>
          <AttachmentDescription>PDF · 2.4 MB</AttachmentDescription>
        </AttachmentContent>
        <AttachmentTrigger aria-label="Open report.pdf" onClick={open} />
        <AttachmentActions>
          <AttachmentAction label="Remove report.pdf" onClick={remove}>
            <X />
          </AttachmentAction>
        </AttachmentActions>
      </Attachment>
      <Attachment state="uploading">
        <AttachmentMedia variant="image">
          <Spinner />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>balcony.jpg</AttachmentTitle>
          <AttachmentDescription>Uploading, 40%</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment state="error">
        <AttachmentMedia>
          <CircleAlert />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>archive.zip</AttachmentTitle>
          <AttachmentDescription>Too big to upload: 120 MB of 50 MB</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment state="idle">
        <AttachmentMedia>
          <Plus />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>Add a file</AttachmentTitle>
        </AttachmentContent>
      </Attachment>
    </AttachmentGroup>
  ),
  play: async ({ canvas, canvasElement }) => {
    const group = canvasElement.querySelector('[data-slot="attachment-group"]') as HTMLElement;
    expect(group).toHaveAttribute("data-fade-edges", "");
    expect(group.getAnimations()).toHaveLength(0);

    await waitFor(() => {
      expect(group).toHaveAttribute("data-scrollable", "end");
      expect(getComputedStyle(group).maskImage).not.toBe("none");
    });

    group.scrollLeft = group.scrollWidth - group.clientWidth;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "start"));

    group.scrollLeft = 0;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "end"));

    await userEvent.click(canvas.getByRole("button", { name: "Remove report.pdf" }));
    await expect(remove).toHaveBeenCalled();
    await expect(open).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Open report.pdf" }));
    await expect(open).toHaveBeenCalled();
  },
};

// A narrow row with several snap stops: fades the trailing edge at start, both edges mid-scroll, and the leading edge at end.
export const Scrollable: Story = {
  render: () => (
    <div className="w-full max-w-sm">
      <AttachmentGroup>
        {["report.pdf", "balcony.jpg", "invoice.csv", "notes.md", "slides.pdf"].map((name) => (
          <Attachment key={name}>
            <AttachmentMedia>
              <FileText />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{name}</AttachmentTitle>
              <AttachmentDescription>File · 1.2 MB</AttachmentDescription>
            </AttachmentContent>
            <AttachmentTrigger aria-label={`Open ${name}`} onClick={open} />
          </Attachment>
        ))}
      </AttachmentGroup>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const group = canvasElement.querySelector('[data-slot="attachment-group"]') as HTMLElement;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "end"));

    const second = group.children[1] as HTMLElement;
    group.scrollLeft = second.offsetLeft;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "start end"));

    group.scrollLeft = group.scrollWidth - group.clientWidth;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "start"));

    group.scrollLeft = second.offsetLeft;
    await waitFor(() => expect(group).toHaveAttribute("data-scrollable", "start end"));
  },
};

// Thumbnails, as on a sent message, in each size.
export const Vertical: Story = {
  render: () => (
    <AttachmentGroup>
      {(["default", "sm", "xs"] as const).map((size) => (
        <Attachment key={size} orientation="vertical" size={size}>
          <AttachmentMedia variant="image">
            <ImageIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>balcony.jpg</AttachmentTitle>
            <AttachmentDescription>JPEG · 1.1 MB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      ))}
    </AttachmentGroup>
  ),
};
