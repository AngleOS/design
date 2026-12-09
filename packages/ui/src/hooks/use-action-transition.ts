"use client";

import { useTransition } from "react";
import { isNetworkError, OFFLINE_MESSAGE } from "../lib/user-error.js";

/**
 * useTransition for work that calls a server action. An action that can't reach the server rejects with the browser's
 * TypeError ("Failed to fetch", "Load failed"), and React hands an async transition that rejects to the nearest error
 * boundary: the form, and what was typed in it, gives way to the error page. Here that rejection becomes the form's own
 * error, offlineMessage handed to showError. Any other rejection, a TypeError from a bug among them, still reaches the
 * boundary, so a redirect still navigates and a bug still shows the error page.
 */
export function useActionTransition(showError: (message: string) => void, offlineMessage = OFFLINE_MESSAGE) {
  const [pending, startTransition] = useTransition();

  function startAction(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        await action();
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        showError(offlineMessage);
      }
    });
  }

  return [pending, startAction] as const;
}
