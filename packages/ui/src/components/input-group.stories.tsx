import type { Meta, StoryObj } from "@storybook/react-vite";
import { Globe, Send } from "lucide-react";
import { expect, userEvent } from "storybook/test";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./input-group.js";

const meta = {
  title: "Components/InputGroup",
  component: InputGroup,
} satisfies Meta<typeof InputGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const InlineAddons: Story = {
  render: () => (
    <div className="w-80">
      <InputGroup>
        <InputGroupAddon align="inline-start">
          <InputGroupText>
            <Globe aria-hidden />
            https://
          </InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Domain" placeholder="example.com" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton>Check</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  ),
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox", { name: "Domain" });
    await userEvent.type(input, "docs.example.com");
    await expect(input).toHaveValue("docs.example.com");
  },
};

export const BlockTextarea: Story = {
  render: () => (
    <div className="w-80">
      <InputGroup>
        <InputGroupTextarea aria-label="Message" placeholder="Write a reply..." />
        <InputGroupAddon align="block-end" className="justify-between border-t">
          <InputGroupText>Markdown supported</InputGroupText>
          <InputGroupButton variant="default" aria-label="Send message">
            <Send aria-hidden />
            Send
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  ),
};
