import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUp, X } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import {
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemAttachments,
  QueueItemContent,
} from "./queue.js";

const meta = {
  title: "AI/Queue",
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

const queued = [
  { id: "1", text: "Summarise it in three bullet points", files: 0 },
  { id: "2", text: "Then compare it with the report I attached last week, section by section", files: 2 },
];

function Waiting() {
  const [messages, setMessages] = useState(queued);
  const remove = (id: string) => setMessages((shown) => shown.filter((m) => m.id !== id));
  return (
    <Queue label="Queued messages">
      {messages.map((m) => (
        <QueueItem key={m.id}>
          <QueueItemContent>{m.text}</QueueItemContent>
          <QueueItemAttachments count={m.files} />
          <QueueItemActions>
            <QueueItemAction icon={ArrowUp} label="Send now" onClick={() => remove(m.id)} />
            <QueueItemAction icon={X} label="Remove queued message" onClick={() => remove(m.id)} />
          </QueueItemActions>
        </QueueItem>
      ))}
    </Queue>
  );
}

export const Default: Story = {
  render: () => <Waiting />,
  play: async ({ canvas }) => {
    const list = canvas.getByRole("list", { name: "Queued messages" });
    const [first, second] = within(list).getAllByRole("listitem");
    await expect(second).toHaveTextContent("2 attachments");
    await userEvent.click(within(first as HTMLElement).getByRole("button", { name: "Remove queued message" }));
    await expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  },
};
