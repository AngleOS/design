import type { Meta, StoryObj } from "@storybook/react-vite";
import { SendHorizontal } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { KeyboardReadout, useKeyboardViewport } from "../foundations/keyboard-readout.js";
import { Button } from "./button.js";
import { KeyboardFrame, KeyboardFrameBody, KeyboardFrameFooter } from "./keyboard-frame.js";
import { Textarea } from "./textarea.js";

const EARLIER = [
  "The proofs for the spring catalogue are in the shared folder.",
  "Page 14 still has last year's prices.",
  "Fixed. I also moved the returns policy to the back cover.",
  "Can we get the printer's quote before Friday?",
  "They said Thursday morning, 9:00 at the latest.",
  "Good. Send the final files once the prices are checked.",
  "Will do. Anything else for this run?",
  "The cover photo needs a higher-resolution copy.",
];

function Conversation() {
  useKeyboardViewport();
  const [messages, setMessages] = useState(EARLIER);
  const [draft, setDraft] = useState("");
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m, text]);
    setDraft("");
  };
  return (
    <KeyboardFrame className="bg-background">
      <header className="shrink-0 border-b">
        <KeyboardReadout className="border-b-0" />
        <h1 className="px-4 text-base font-semibold">Spring catalogue</h1>
        {/* For checking it on a phone (Foundations/Keyboard has more). */}
        <p className="px-4 pb-2 text-sm text-muted-foreground">
          Tap the message box: it rises with the keyboard, this header stays in view and the latest message stays above
          the box.
        </p>
      </header>
      <KeyboardFrameBody role="log" aria-label="Messages" className="px-4">
        <ol className="flex flex-col gap-3 py-4">
          {messages.map((message, i) => (
            <li key={i} className="max-w-[80%] self-start rounded-lg bg-muted px-3 py-2 text-sm odd:self-end">
              {message}
            </li>
          ))}
        </ol>
      </KeyboardFrameBody>
      <KeyboardFrameFooter className="border-t bg-background">
        <form
          className="flex items-end gap-2 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <Textarea
            aria-label="Message"
            rows={1}
            value={draft}
            enterKeyHint="send"
            className="max-h-32 min-h-(--control)"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
          />
          {/* Keeps the keyboard up: a tap on Send leaves the focus in the message. */}
          <Button type="submit" size="icon" aria-label="Send" onMouseDown={(event) => event.preventDefault()}>
            <SendHorizontal aria-hidden />
          </Button>
        </form>
      </KeyboardFrameFooter>
    </KeyboardFrame>
  );
}

const meta = {
  title: "Components/KeyboardFrame",
  component: KeyboardFrame,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof KeyboardFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Composer: Story = {
  render: () => <Conversation />,
  play: async ({ canvas }) => {
    const message = canvas.getByRole("textbox", { name: "Message" });
    await userEvent.type(message, "The new cover photo is in the folder.");
    await userEvent.click(canvas.getByRole("button", { name: "Send" }));
    const log = canvas.getByRole("log", { name: "Messages" });
    await expect(log).toHaveTextContent("The new cover photo is in the folder.");
    // The reader was at the end, so the log follows the new message there.
    await waitFor(() => expect(log.scrollHeight - log.scrollTop - log.clientHeight).toBeLessThanOrEqual(1));
    await expect(message).toHaveValue("");
    await expect(message).toHaveFocus();
  },
};
