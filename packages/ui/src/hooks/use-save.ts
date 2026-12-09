"use client";

import { useRef, useState } from "react";

export type SaveState = { saving: boolean; saved: boolean; error: string };

/** A save under way, resolving to why it failed, if it did, or to false when the user thought better of it. */
export type Saving = Promise<string | false | undefined> | Promise<void>;

/**
 * One setting's save and what came of it. store() returns, or throws, why it failed; failure replaces a thrown error's
 * message, which for a server action is Next's own. A second save while one is under way is dropped.
 */
export function useSave(failure?: string) {
  const [state, setState] = useState<SaveState>({ saving: false, saved: false, error: "" });
  const busy = useRef(false);

  async function save(store: () => Saving): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setState({ saving: true, saved: false, error: "" });
    let saved = false;
    let error = "";
    try {
      const refusal = await store();
      saved = refusal === undefined || refusal === "";
      error = refusal || "";
    } catch (err) {
      error = failure ?? (err instanceof Error ? err.message : String(err));
    }
    busy.current = false;
    setState({ saving: false, saved, error });
    return saved;
  }

  return { ...state, save };
}
