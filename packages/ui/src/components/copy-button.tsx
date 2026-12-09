"use client";

import { Check, CircleAlert, Copy } from "lucide-react";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { Button } from "./button.js";
import { IconAction } from "./icon-action.js";
import { announce, useCopy } from "./use-copy.js";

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
// sr-only "for invite …" that tells several apart. Where even the fallback can't copy, the button says so itself for
// two seconds, an alert icon and "Couldn't copy" in the same status, and onFailed lets the caller show the text to copy
// by hand. It shows no toast: a toast library injects a <style> element, which a strict CSP blocks (design#71).
export function CopyButton({ text, onCopied, onFailed, ...props }: CopyButtonProps) {
  const [copied, copy] = useCopy();
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copyText() {
    if (await copy(typeof text === "string" ? text : text())) {
      clearTimeout(timer.current);
      setFailed(false);
      onCopied?.();
      return;
    }
    announce("Couldn't copy");
    setFailed(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFailed(false), 2000);
    onFailed?.();
  }
  return <CopyButtonView copied={copied} failed={failed} onClick={copyText} {...props} />;
}

type CopyButtonViewProps = Omit<CopyButtonProps, "text" | "onCopied" | "onFailed"> & {
  copied: boolean;
  failed?: boolean;
  onClick?: () => void;
};

// Rendered on its own by a catalogue (Storybook) that holds the copied state still.
export function CopyButtonView({
  copied,
  failed = false,
  label,
  variant = "icon",
  buttonVariant,
  children,
  ...props
}: CopyButtonViewProps) {
  const icon = failed ? (
    <CircleAlert aria-hidden className="text-destructive" />
  ) : copied ? (
    <Check aria-hidden />
  ) : (
    <Copy aria-hidden />
  );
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
      {failed ? "Couldn't copy" : copied ? "Copied" : label}
      {children}
    </Button>
  );
}
