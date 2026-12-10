// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { X } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import {
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemAttachments,
  QueueItemContent,
} from "./queue.js";

describe("Queue", () => {
  it("lists the waiting messages with their attachments and actions", async () => {
    const remove = vi.fn();
    render(
      <Queue label="Queued messages">
        <QueueItem>
          <QueueItemContent>Summarise it</QueueItemContent>
          <QueueItemAttachments count={2} />
          <QueueItemActions>
            <QueueItemAction icon={X} label="Remove queued message" onClick={remove} />
          </QueueItemActions>
        </QueueItem>
      </Queue>,
    );
    const item = within(screen.getByRole("list", { name: "Queued messages" })).getByRole(
      "listitem",
    );

    expect(item).toHaveTextContent("Summarise it");
    expect(item).toHaveTextContent("2 attachments");
    await userEvent.click(within(item).getByRole("button", { name: "Remove queued message" }));
    expect(remove).toHaveBeenCalled();
  });

  it("says nothing of attachments a message has none of", () => {
    render(<QueueItemAttachments count={0} />);

    expect(document.body).toHaveTextContent("");
  });
});
