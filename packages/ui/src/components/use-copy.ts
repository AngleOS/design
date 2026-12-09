"use client";

import { useEffect, useRef, useState } from "react";

// navigator.clipboard exists only in secure contexts (not a self-hosted install on plain HTTP) and can refuse
// without permission or focus; either way the older copy command is tried instead. copy resolves false when even that
// fails, for callers that then show the text to copy by hand.
export function useCopy(): [copied: boolean, copy: (text: string) => Promise<boolean>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(text: string) {
    const ok = await writeText(text);
    if (!ok) return false;
    announce("Copied");
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1000);
    return true;
  }
  return [copied, copy];
}

// Many screen readers don't announce a change to the focused button's name or icon, so a copy also says "Copied" (or
// CopyButton "Couldn't copy") in a polite status beside the button: inside its dialog, where one is open and hides the rest of the page. The status
// lives only as long as the announcement, so the page's own statuses stay the only lasting ones, and is added empty and
// filled a moment later, as a live region added with its text often isn't read.
export function announce(message: string) {
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  status.className = "sr-only";
  const button = document.activeElement;
  const host = button && button !== document.body ? button.parentElement : null;
  (host ?? document.body).append(status);
  setTimeout(() => {
    status.textContent = message;
  }, 100);
  setTimeout(() => status.remove(), 3000);
}

export async function writeText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithSelection(text);
  }
}

function copyWithSelection(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
