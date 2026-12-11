"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/button.js";
import { ResponsiveDialog } from "../components/responsive-dialog.js";
import { Textarea } from "../components/textarea.js";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentTitle,
  AttachmentTrigger,
} from "./attachment.js";

/** When a paste is long enough to become a chip: more characters than chars, or more lines than lines. */
export type PasteLimits = { chars?: number; lines?: number };

const defaultChars = 2000;
const defaultLines = 40;

/** Whether a paste is longer than limits allow in the message box, so it goes as a chip instead. */
export function isLongPaste(text: string, { chars = defaultChars, lines = defaultLines }: PasteLimits = {}): boolean {
  return text.length > chars || lineCount(text) > lines;
}

/** A paste's name on its chip: "Pasted text", then "Pasted text 2" and on. */
export function pasteLabel(index: number): string {
  return index === 0 ? "Pasted text" : `Pasted text ${index + 1}`;
}

/** What a chip says of a paste's size: its lines, or its characters where it is one long line. */
export function pasteSize(text: string): string {
  const lines = lineCount(text);
  if (lines > 1) return `${lines.toLocaleString("en")} lines`;
  return `${text.length.toLocaleString("en")} characters`;
}

function lineCount(text: string): number {
  return text.split("\n").length;
}

export type Paste = { key: number; text: string };

/**
 * A message's long pastes, as chips: one opens a dialog to edit it, or to put it back in the message as text. A paste
 * emptied there is dropped.
 */
export function PastedTextChips({
  pastes,
  onChange,
  onRemove,
  onInsert,
}: {
  pastes: Paste[];
  onChange: (key: number, text: string) => void;
  onRemove: (key: number) => void;
  /** Puts a paste back into the message as text; its chip is removed first. */
  onInsert: (text: string) => void;
}) {
  const [open, setOpen] = useState<number>();
  const opened = pastes.findIndex((paste) => paste.key === open);
  const paste = pastes[opened];

  function close() {
    if (paste && paste.text.trim() === "") onRemove(paste.key);
    setOpen(undefined);
  }

  return (
    <>
      {pastes.map(({ key, text }, i) => (
        <Attachment key={key} size="sm" className="max-w-64">
          <AttachmentContent>
            <AttachmentTitle>{pasteLabel(i)}</AttachmentTitle>
            <AttachmentDescription>{pasteSize(text)}</AttachmentDescription>
          </AttachmentContent>
          <AttachmentTrigger aria-label={`Open ${pasteLabel(i)}`} onClick={() => setOpen(key)} />
          <AttachmentActions>
            <AttachmentAction label={`Remove ${pasteLabel(i)}`} onClick={() => onRemove(key)}>
              <X />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
      ))}
      {paste && (
        <ResponsiveDialog
          open
          onOpenChange={(next) => next || close()}
          title={pasteLabel(opened)}
          description={`${pasteSize(paste.text)}. Edit it here, or put it back into your message as text.`}
          className="sm:max-w-3xl"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onRemove(paste.key);
                  setOpen(undefined);
                  onInsert(paste.text);
                }}
              >
                Insert as text
              </Button>
              <Button type="button" onClick={close}>
                Done
              </Button>
            </>
          }
        >
          <Textarea
            aria-label={pasteLabel(opened)}
            value={paste.text}
            onChange={(event) => onChange(paste.key, event.target.value)}
            className="field-sizing-fixed min-h-40 resize-none font-mono max-md:h-[50dvh] md:h-[60dvh]"
          />
        </ResponsiveDialog>
      )}
    </>
  );
}
