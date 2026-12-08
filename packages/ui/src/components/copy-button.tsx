"use client";

import { Check, Copy } from "lucide-react";
import type { ComponentProps } from "react";
import { toast } from "sonner";
import { Button } from "./button.js";
import { IconAction } from "./icon-action.js";
import { useCopy } from "./use-copy.js";

type ButtonProps = ComponentProps<typeof Button>;

type CopyButtonProps = Omit<ButtonProps, "variant" | "onClick"> & {
  text: string | (() => string);
  label: string;
  variant?: "icon" | "labelled";
  buttonVariant?: ButtonProps["variant"];
  onCopied?: () => void;
  onFailed?: () => void;
};

// The one copy affordance: a Copy icon named in a tooltip, or a labelled button, that shows a check for a second, and
// a labelled one reads "Copied". The icon keeps its name, as screen readers seldom announce a focused button's new
// name; useCopy says "Copied" in a status instead (angle-ai#3436). A labelled button's children follow its label, such as an
// sr-only "for invite …" that tells several apart. Where even the fallback can't copy it says so in a toast, unless
// the caller shows the text to copy by hand.
export function CopyButton({ text, onCopied, onFailed = couldNotCopy, ...props }: CopyButtonProps) {
  const [copied, copy] = useCopy();
  async function copyText() {
    if (await copy(typeof text === "string" ? text : text())) onCopied?.();
    else onFailed();
  }
  return <CopyButtonView copied={copied} onClick={copyText} {...props} />;
}

function couldNotCopy() {
  toast.error("Couldn't copy");
}

type CopyButtonViewProps = Omit<CopyButtonProps, "text" | "onCopied" | "onFailed"> & {
  copied: boolean;
  onClick?: () => void;
};

// Rendered on its own by a catalogue (Storybook) that holds the copied state still.
export function CopyButtonView({
  copied,
  label,
  variant = "icon",
  buttonVariant,
  children,
  ...props
}: CopyButtonViewProps) {
  const icon = copied ? <Check aria-hidden /> : <Copy aria-hidden />;
  if (variant === "icon") {
    return (
      <IconAction
        type="button"
        variant={buttonVariant ?? "ghost"}
        label={label}
        {...props}
      >
        {icon}
      </IconAction>
    );
  }
  return (
    <Button type="button" variant={buttonVariant ?? "outline"} {...props}>
      {icon}
      {copied ? "Copied" : label}
      {children}
    </Button>
  );
}
