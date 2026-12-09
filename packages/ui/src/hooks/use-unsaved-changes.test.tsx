import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { useUnsavedChanges } from "./use-unsaved-changes.js";

// Whether closing the tab would ask first.
function leaveIsBlocked(): boolean {
  const leave = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leave);
  return leave.defaultPrevented;
}

function Form({ dirty, onLink }: { dirty: boolean; onLink?: () => void }) {
  useUnsavedChanges(dirty);
  return (
    // Stands in for next/link, which takes the click and navigates in the page.
    <div
      onClick={(event) => {
        event.preventDefault();
        onLink?.();
      }}
    >
      <a href="/library">Files</a>
      <a href="#help">Help</a>
      <a href="/library" target="_blank" rel="noopener">
        Files in a new tab
      </a>
    </div>
  );
}

// The page before the form's, and the form's.
function openForm() {
  window.history.pushState(null, "", "/settings");
  window.history.pushState(null, "", "/settings/personalisation");
}

// A link that navigates in the page, as next/link does.
const navigate = (to: string) => () => window.history.pushState(null, "", to);

// The steps history.back() takes, a task later, counted before the hook's own listener can stop one.
let pops = 0;
let popped: (() => void) | undefined;
const countPop = () => {
  pops++;
  popped?.();
};
// Waits for the step itself, not until a deadline: jsdom takes each one several timers on, which a loaded runner can
// run seconds late (design#93). It resumes once every listener of the step has run, the hook's own included.
function popsReach(until: number): Promise<void> {
  return new Promise((resolve) => {
    popped = () => {
      if (pops < until) return;
      popped = undefined;
      resolve();
    };
    popped();
  });
}
async function back(steps: number) {
  const until = pops + steps;
  window.history.back();
  await popsReach(until);
}

const confirm = vi.fn<(message?: string) => boolean>();
// Every step back asked for, by a test or the hook; each is taken, and counted in pops, a few tasks later.
let backs: MockInstance<History["back"]>;
beforeEach(() => {
  window.history.replaceState(null, "", "/settings/personalisation");
  vi.stubGlobal("confirm", confirm);
  pops = 0;
  window.addEventListener("popstate", countPop, true);
  backs = vi.spyOn(window.history, "back");
});
// Closing the form steps off its guard a task later, which mustn't land in the next test: there it would be counted
// as the next test's step, and the hook would still be stepping off. So each test ends once every step asked for is
// taken, however late the runner takes it (design#90, design#93).
afterEach(async () => {
  cleanup();
  await popsReach(backs.mock.calls.length);
  backs.mockRestore();
  window.removeEventListener("popstate", countPop, true);
  confirm.mockReset();
  vi.unstubAllGlobals();
});

describe("useUnsavedChanges", () => {
  it("asks before the tab closes only while there are changes", () => {
    const { rerender } = render(<Form dirty={false} />);
    expect(leaveIsBlocked()).toBe(false);

    rerender(<Form dirty />);
    expect(leaveIsBlocked()).toBe(true);

    rerender(<Form dirty={false} />);
    expect(leaveIsBlocked()).toBe(false);
  });

  it("asks before an in-app link leaves, and stops the link when the answer is to stay", () => {
    const followed = vi.fn();
    render(<Form dirty onLink={followed} />);

    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("link", { name: "Files" }));

    expect(confirm).toHaveBeenCalledOnce();
    expect(followed).not.toHaveBeenCalled();
    expect(leaveIsBlocked()).toBe(true);
  });

  it("follows the link the user lets go once off its guard, so one back step returns to the page", async () => {
    openForm();
    const followed = vi.fn(navigate("/library"));
    const { unmount } = render(<Form dirty onLink={followed} />);
    const steps = pops;

    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole("link", { name: "Files" }));
    await popsReach(steps + 1);
    expect(followed).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe("/library");
    // The page it loads doesn't ask a second time on the way out.
    expect(leaveIsBlocked()).toBe(false);
    unmount();

    await back(1);
    expect(window.location.pathname).toBe("/settings/personalisation");
    await back(1);
    expect(window.location.pathname).toBe("/settings");
  });

  it("lets links that don't leave the page, open a tab, or are clicked with no changes go without asking", () => {
    const { rerender } = render(<Form dirty />);
    fireEvent.click(screen.getByRole("link", { name: "Help" }));
    fireEvent.click(screen.getByRole("link", { name: "Files in a new tab" }));
    fireEvent.click(screen.getByRole("link", { name: "Files" }), { metaKey: true });

    rerender(<Form dirty={false} />);
    fireEvent.click(screen.getByRole("link", { name: "Files" }));

    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks on the back button, and keeps the page when the answer is to stay", async () => {
    openForm();
    const routerSawIt = vi.fn();
    window.addEventListener("popstate", routerSawIt);
    render(<Form dirty />);

    confirm.mockReturnValueOnce(false);
    await back(1);

    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe("/settings/personalisation");
    expect(routerSawIt).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    await back(2);

    expect(window.location.pathname).toBe("/settings");
    expect(routerSawIt).toHaveBeenCalledOnce();
    window.removeEventListener("popstate", routerSawIt);
  });

  it("steps off its guard once the changes are saved, unseen by the router", async () => {
    openForm();
    const routerSawIt = vi.fn();
    window.addEventListener("popstate", routerSawIt);
    const { rerender } = render(<Form dirty />);
    const steps = pops;

    rerender(<Form dirty={false} />);
    await popsReach(steps + 1);
    expect(window.location.pathname).toBe("/settings/personalisation");
    expect(routerSawIt).not.toHaveBeenCalled();
    window.removeEventListener("popstate", routerSawIt);

    navigate("/chats")();
    await back(1);
    expect(window.location.pathname).toBe("/settings/personalisation");
    await back(1);
    expect(window.location.pathname).toBe("/settings");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("steps off its guard when the form closes with changes", async () => {
    openForm();
    const { unmount } = render(<Form dirty />);
    const steps = pops;

    unmount();
    await popsReach(steps + 1);

    await back(1);
    expect(window.location.pathname).toBe("/settings");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks once for several forms with changes, and follows the link", async () => {
    openForm();
    const followed = vi.fn(navigate("/library"));
    render(
      <>
        <Form dirty onLink={followed} />
        <Form dirty />
      </>,
    );
    const steps = pops;

    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getAllByRole("link", { name: "Files" })[0] as HTMLElement);

    await popsReach(steps + 1);
    expect(followed).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("keeps its guard until the last form with changes is saved", async () => {
    openForm();
    const { rerender } = render(
      <>
        <Form dirty />
        <Form dirty />
      </>,
    );
    const steps = pops;

    rerender(
      <>
        <Form dirty={false} />
        <Form dirty />
      </>,
    );
    confirm.mockReturnValueOnce(false);
    await back(1);
    expect(confirm).toHaveBeenCalledOnce();
    expect(pops).toBe(steps + 1);

    rerender(
      <>
        <Form dirty={false} />
        <Form dirty={false} />
      </>,
    );
    await popsReach(steps + 2);
    expect(leaveIsBlocked()).toBe(false);
  });

  it("guards changes made while it steps off the last ones' guard", async () => {
    openForm();
    const { rerender } = render(<Form dirty />);
    const steps = pops;

    rerender(<Form dirty={false} />);
    rerender(<Form dirty />);
    await popsReach(steps + 1);

    confirm.mockReturnValueOnce(false);
    await back(1);
    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe("/settings/personalisation");
  });

  it("leaves without asking once off its guard, so the page it moves on to takes the form's place", async () => {
    openForm();
    let leave: (then: () => void) => void = () => {};
    function Created() {
      leave = useUnsavedChanges(true);
      return null;
    }
    render(<Created />);
    const moved = vi.fn(() => window.history.replaceState(null, "", "/agents/a1/edit"));
    const steps = pops;

    leave(moved);
    await popsReach(steps + 1);
    expect(moved).toHaveBeenCalledOnce();
    cleanup();

    await back(1);
    expect(window.location.pathname).toBe("/settings");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("moves on at once when nothing was changed", () => {
    let leave: (then: () => void) => void = () => {};
    function Untouched() {
      leave = useUnsavedChanges(false);
      return null;
    }
    render(<Untouched />);
    const moved = vi.fn();

    leave(moved);
    expect(moved).toHaveBeenCalledOnce();
  });
});
