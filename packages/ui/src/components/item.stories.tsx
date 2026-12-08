import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Folder, MoreHorizontal } from "lucide-react";
import { expect } from "storybook/test";
import { Button } from "./button.js";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "./item.js";

const meta = {
  title: "Components/Item",
  component: Item,
  tags: ["!stable", "experimental"],
} satisfies Meta<typeof Item>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Outline: Story = {
  render: () => (
    <ItemGroup className="max-w-md">
      <Item href="#reports">
        <ItemMedia variant="icon">
          <Folder aria-hidden />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Reports</ItemTitle>
          <ItemDescription>Quarterly reports and the board pack.</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button variant="ghost" size="icon-sm" aria-label="More for Reports">
            <MoreHorizontal aria-hidden />
          </Button>
        </ItemActions>
      </Item>
      <Item href="#notes">
        <ItemMedia variant="icon">
          <FileText aria-hidden />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Meeting notes</ItemTitle>
          <ItemDescription>Edited yesterday.</ItemDescription>
        </ItemContent>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle>Archived</ItemTitle>
          <ItemDescription>Not a link: a row of its own.</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list")).toHaveAttribute("data-variant", "outline");
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    // A linked row is named by its title, and its actions stay buttons of their own.
    await expect(canvas.getByRole("link", { name: "Reports" })).toHaveAttribute("href", "#reports");
    await expect(canvas.getByRole("button", { name: "More for Reports" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: "Archived" })).toBeNull();
  },
};

export const Plain: Story = {
  render: () => (
    <ItemGroup variant="plain" className="max-w-md">
      <Item size="sm" href="#inbox">
        <ItemContent>
          <ItemTitle>Inbox</ItemTitle>
        </ItemContent>
      </Item>
      <Item size="sm" href="#drafts">
        <ItemContent>
          <ItemTitle>Drafts</ItemTitle>
        </ItemContent>
      </Item>
    </ItemGroup>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list")).toHaveAttribute("data-variant", "plain");
    await expect(canvas.getByRole("link", { name: "Drafts" })).toHaveAttribute("href", "#drafts");
  },
};

export const Alone: Story = {
  render: () => (
    <Item className="max-w-md">
      <ItemContent>
        <ItemTitle>Two-step verification</ItemTitle>
        <ItemDescription>An authenticator app asks for a code at each sign-in.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm" variant="outline">
          Set up
        </Button>
      </ItemActions>
    </Item>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("listitem")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Set up" })).toBeVisible();
  },
};
