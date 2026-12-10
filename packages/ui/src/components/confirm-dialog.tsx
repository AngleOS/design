"use client";

import {
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import { focusAfterRow } from "../lib/row-focus.js";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog.js";
import { Spinner } from "./spinner.js";

type Props = {
  title: ReactNode;
  description: ReactNode;
  // What the action acts on, under the description: a list, which a description's paragraph can't hold.
  children?: ReactNode;
  confirm: string;
  confirming: string;
  dismiss?: string;
  destructive?: boolean;
  // A returned string, or a thrown error's message, shows inside the dialog, which stays open for another try.
  onConfirm: () => Promise<void | string>;
  // On unless false: back closes it, as Cancel does, rather than leaving the page (AlertDialog's closeOnBack).
  closeOnBack?: boolean;
} & (
  | { trigger: ReactElement; open?: never; onOpenChange?: never; opener?: never }
  // Opened from a menu item, which gives no trigger, so the caller keeps open. opener is the menu's button, to take the
  // focus back once the item has gone with its menu.
  | {
      trigger?: never;
      open: boolean;
      onOpenChange: (open: boolean) => void;
      opener?: RefObject<HTMLElement | null>;
    }
);

// ConfirmDialog asks before an action that loses work or breaks something: it stays open and blocks a second click
// while the action runs, and shows a failure inside itself rather than after it has gone. On a phone it sits at the
// bottom edge, in thumb reach, like the action sheet or action bar it opened from.
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  opener,
  title,
  description,
  confirm,
  confirming,
  dismiss = "Cancel",
  destructive = true,
  onConfirm,
  closeOnBack,
  children,
}: Props) {
  const [shown, setShown] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  // The ref, not running, guards against a second click that lands before the re-render disables the button.
  const busy = useRef(false);
  // Radix returns the focus to the trigger only; opened by a caller without an opener, it goes back to what had it,
  // such as the form's submit button, unless that has gone with the menu it was in.
  const openedFrom = useRef<HTMLElement | null>(null);
  // Where it goes instead when what was confirmed took the opener's row with it, or left the opener nothing to do.
  const focusNextRow = useRef<() => void>(() => {});

  function change(next: boolean) {
    if (busy.current) return;
    if (!next) setError("");
    setShown(next);
    onOpenChange?.(next);
  }

  async function run(event: MouseEvent) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setRunning(true);
    setError("");
    let failure: void | string;
    try {
      failure = await onConfirm();
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
    }
    busy.current = false;
    setRunning(false);
    if (failure) setError(failure);
    else change(false);
  }

  return (
    <AlertDialog open={open ?? shown} onOpenChange={change} closeOnBack={closeOnBack}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent
        onOpenAutoFocus={() => {
          const focused =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          openedFrom.current = opener?.current ?? focused;
          if (openedFrom.current) focusNextRow.current = focusAfterRow(openedFrom.current);
        }}
        onCloseAutoFocus={(event) => {
          const returnTo = opener?.current ?? openedFrom.current;
          if (!returnTo) return;
          if (returnTo.isConnected && !returnTo.matches(":disabled")) {
            event.preventDefault();
            returnTo.focus();
            return;
          }
          // What opened it went with its menu or sheet: the dialog's way back goes on to their button. Only once that
          // has gone too, with the row it was in, does the focus move on. A list that moves the focus on itself
          // already has.
          setTimeout(() => {
            if (document.activeElement === document.body) focusNextRow.current();
          });
        }}
        className="max-sm:top-auto max-sm:bottom-0 max-sm:max-w-none! max-sm:translate-y-0 max-sm:rounded-b-none"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter className="max-sm:rounded-b-none max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          <AlertDialogCancel disabled={running}>{dismiss}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={running}
            onClick={run}
          >
            {running && <Spinner aria-hidden />}
            {running ? confirming : confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
