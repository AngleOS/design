// axe on an email's own document. Storybook's a11y check (addon-a11y) stops at an iframe that has no axe in it, and the
// frame a story shows the email in runs no script. So each Email/* story, once it has played, loads the frame's document
// into a hidden frame of this page's origin, runs axe-core there and fails on a violation.
import type { AxeResults, RunOptions } from "axe-core";
import axeSource from "axe-core/axe.min.js?raw";
import { expect, waitFor } from "storybook/test";

type AxeWindow = Window & { axe: { run(context: Document, options: RunOptions): Promise<AxeResults> } };

// A mail client shows the email inside its own page, which has the landmarks: the email can't.
const notInEmail = ["region", "landmark-one-main"];
// A component on its own is a piece of an email, not one: its document has no h1 unless it is the heading.
const notInPiece = ["page-has-heading-one"];

/** Each of axe's violations in `srcdoc`, as "rule selector: what to fix". */
export async function emailViolations(srcdoc: string, { piece = false } = {}): Promise<string[]> {
  const off = [...notInEmail, ...(piece ? notInPiece : [])];
  const options: RunOptions = {
    resultTypes: ["violations"],
    rules: Object.fromEntries(off.map((rule) => [rule, { enabled: false }])),
  };
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:600px;height:800px;border:0";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  document.body.append(frame);
  try {
    const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
    frame.srcdoc = srcdoc;
    await loaded;
    const win = frame.contentWindow as AxeWindow & { eval(source: string): void };
    win.eval(axeSource);
    const { violations } = await win.axe.run(win.document, options);
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(" ")}: ${n.failureSummary}`));
  } finally {
    frame.remove();
  }
}

/** A story's afterEach: the email it shows, if it shows one, passes axe in the scheme it's shown in. */
export function expectAccessibleEmail({ piece = false } = {}) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
    let srcdoc: string | null | undefined;
    await waitFor(() => {
      srcdoc = canvasElement.querySelector("iframe")?.getAttribute("srcdoc");
      // A plain-text or HTML view has no email frame; a component story's frame comes once render() resolves.
      if (canvasElement.querySelector("pre")) return;
      expect(srcdoc).toBeTruthy();
    }, { timeout: 10_000 });
    if (!srcdoc) return;
    await expect(await emailViolations(srcdoc, { piece })).toEqual([]);
  };
}
