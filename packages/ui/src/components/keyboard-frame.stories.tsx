import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { KeyboardReadout, useKeyboardViewport } from "../foundations/keyboard-readout.js";
import {
  Composer as MessageComposer,
  ComposerActions,
  ComposerInput,
  ComposerSubmit,
} from "./composer.js";
import { IconAction } from "./icon-action.js";
import { KeyboardFrame, KeyboardFrameBody, KeyboardFrameFooter } from "./keyboard-frame.js";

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
  const footer = useRef<HTMLDivElement>(null);
  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((m) => [...m, trimmed]);
  };
  return (
    <KeyboardFrame className="bg-background">
      <header className="shrink-0 border-b">
        <KeyboardReadout target={footer} className="border-b-0" />
        <h1 className="px-4 text-base font-semibold">Spring catalogue</h1>
        {/* For checking it on a phone (Foundations/Keyboard has more). */}
        <p className="px-4 pb-2 text-sm text-muted-foreground">
          Tap the composer: it rises with the keyboard, grows up to 40% of what stays visible, keeps this header in
          view and keeps the latest message above the box.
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
      <KeyboardFrameFooter ref={footer} className="border-t bg-background">
        <div className="p-2">
          <MessageComposer onSubmit={send}>
            <ComposerActions side="start">
              <IconAction label="Add files" className="rounded-full">
                <Plus />
              </IconAction>
            </ComposerActions>
            <ComposerInput placeholder="Write a message" />
            <ComposerActions side="end">
              <ComposerSubmit />
            </ComposerActions>
          </MessageComposer>
        </div>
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
