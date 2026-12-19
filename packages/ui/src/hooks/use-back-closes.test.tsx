import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type MouseEvent, type ReactNode, StrictMode, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { guardKey, overlayIds } from "../lib/page-history.js";
import { useBackCloses } from "./use-back-closes.js";
import { useUnsavedChanges } from "./use-unsaved-changes.js";

// An overlay with its own open state, as a Sheet or Dialog root keeps it.
function Overlay({ name, children }: { name: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  useBackCloses(name, open, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open {name}
      </button>
      {open && (
        <div role="dialog" aria-label={name}>
          <button type="button" onClick={() => setOpen(false)}>
            Close {name}
          </button>
          {children}
        </div>
      )}
    </>
  );
}

const openOne = (name: string) => fireEvent.click(screen.getByRole("button", { name: `Open ${name}` }));
const closeOne = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Close ${name}` }));
const isOpen = (name: string) => screen.queryByRole("dialog", { name }) !== null;
const entries = () => overlayIds(window.history.state);
// Each history step is taken a few tasks on, which a loaded runner can run late (design#93): wait for it, not a time.
const settled = (count: number) => vi.waitFor(() => expect(entries()).toHaveLength(count));
// A few tasks, for a step that should not come.
const tasks = () => new Promise((resolve) => setTimeout(resolve, 50));

// The app's router, listening as next/navigation does: on window, not capturing.
const router = vi.fn();
beforeAll(() => window.addEventListener("popstate", router));
beforeEach(() => {
  window.history.replaceState(null, "", "/page");
  router.mockClear();
});
// Closing an overlay steps off its entry a task later, which mustn't land in the next test.
afterEach(async () => {
  cleanup();
  await settled(0);
  await tasks();
});

describe("useBackCloses", () => {
  it("gives an open overlay an entry of its own, so back closes it rather than leaving the page", async () => {
    render(<Overlay name="viewer" />);
    openOne("viewer");
    await settled(1);
    expect(window.location.pathname).toBe("/page");

    window.history.back();

    await vi.waitFor(() => expect(isOpen("viewer")).toBe(false));
    expect(entries()).toEqual([]);
    expect(window.location.pathname).toBe("/page");
  });

  it("closes only the overlay on top when going back from one opened over another", async () => {
    render(
      <>
        <Overlay name="sheet" />
        <Overlay name="dialog" />
      </>,
    );
    openOne("sheet");
    await settled(1);
    openOne("dialog");
    await settled(2);

    window.history.back();
    await vi.waitFor(() => expect(isOpen("dialog")).toBe(false));
    expect(isOpen("sheet")).toBe(true);
    expect(entries()).toHaveLength(1);

    window.history.back();
    await vi.waitFor(() => expect(isOpen("sheet")).toBe(false));
    expect(entries()).toEqual([]);
  });

  it("steps off its entry when it closes another way, out of the router's sight, leaving no entry behind", async () => {
    render(<Overlay name="lightbox" />);
    openOne("lightbox");
    await settled(1);
    const length = window.history.length;

    for (let time = 0; time < 5; time++) {
      closeOne("lightbox");
      await settled(0);
      openOne("lightbox");
      await settled(1);
    }
    closeOne("lightbox");
    await settled(0);
    await tasks();

    expect(window.history.length).toBe(length);
    expect(router).not.toHaveBeenCalled();
  });

  it("hands its entry to an overlay that opens as it closes", async () => {
    function Menu() {
      const [menu, setMenu] = useState(true);
      const [rename, setRename] = useState(false);
      useBackCloses("menu", menu, () => setMenu(false));
      useBackCloses("rename", rename, () => setRename(false));
      return (
        <button
          type="button"
          onClick={() => {
            setMenu(false);
            setRename(true);
          }}
        >
          {rename ? "Renaming" : "Rename"}
        </button>
      );
    }
    render(<Menu />);
    await settled(1);
    const [menu] = entries();
    const length = window.history.length;

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    await vi.waitFor(() => expect(entries()).not.toEqual([menu]));

    expect(entries()).toHaveLength(1);
    expect(window.history.length).toBe(length);
    window.history.back();
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Rename" })).not.toBeNull());
  });

  it("waits for a step off under way before an overlay opened meanwhile takes an entry", async () => {
    render(
      <>
        <Overlay name="sheet" />
        <Overlay name="dialog" />
      </>,
    );
    openOne("sheet");
    await settled(1);
    const go = window.history.go.bind(window.history);
    const opening = vi.spyOn(window.history, "go").mockImplementationOnce((delta) => {
      go(delta);
      openOne("dialog");
    });

    closeOne("sheet");

    await vi.waitFor(() => expect(opening).toHaveBeenCalledWith(-1));
    await settled(1);
    await tasks();
    expect(isOpen("dialog")).toBe(true);
    expect(entries()).toHaveLength(1);
    window.history.back();
    await vi.waitFor(() => expect(isOpen("dialog")).toBe(false));
    opening.mockRestore();
  });

  it("steps over the entry of an overlay a navigation closed, so one back reaches the page before it", async () => {
    render(<Overlay name="palette" />);
    openOne("palette");
    await settled(1);

    // A button in it pushes the next page, as router.push() does, and the overlay goes with the page it was on.
    act(() => window.history.pushState({ next: true }, "", "/next"));
    cleanup();
    await tasks();
    expect(window.location.pathname).toBe("/next");

    window.history.back();

    // The page's own entry, which the router sees.
    await vi.waitFor(() => expect(window.history.state).toBeNull());
    expect(window.location.pathname).toBe("/page");
    expect(router).toHaveBeenLastCalledWith(expect.objectContaining({ state: null }));
  });

  it("holds a navigation made as an overlay closes until its entry is off, so the next page's entry takes its place", async () => {
    render(<Overlay name="palette" />);
    openOne("palette");
    await settled(1);
    // The next page's entry takes the overlay's place: history ends as long as this.
    const length = window.history.length;

    // A command in it closes it and pushes the next page in the same task, as router.push() from the palette can.
    closeOne("palette");
    window.history.pushState({ next: true }, "", "/next");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    await tasks();
    expect(window.history.state).toEqual({ next: true });
    expect(window.history.length).toBe(length);
    expect(router).not.toHaveBeenCalled();

    // One back reaches the page, which the router sees once.
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/page"));
    await tasks();
    expect(entries()).toEqual([]);
    expect(router).toHaveBeenCalledTimes(1);
  });

  it("holds a navigation that lands while the step off is under way, and never puts the old URL back over it", async () => {
    render(<Overlay name="confirm" />);
    openOne("confirm");
    await settled(1);
    const length = window.history.length;
    // Where the push left the page: held, until the step has landed.
    const pushedTo: string[] = [];
    const go = window.history.go.bind(window.history);
    const step = vi.spyOn(window.history, "go").mockImplementationOnce((delta) => {
      go(delta);
      // A delete's redirect, which the router commits after the step is taken but before it lands.
      window.history.pushState({ next: true }, "", "/next");
      pushedTo.push(window.location.pathname);
    });

    closeOne("confirm");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    await tasks();
    expect(pushedTo).toEqual(["/page"]);
    expect(window.history.state).toEqual({ next: true });
    expect(window.history.length).toBe(length);
    expect(router).not.toHaveBeenCalled();
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/page"));
    await tasks();
    expect(router).toHaveBeenCalledTimes(1);
    expect(entries()).toEqual([]);
    step.mockRestore();
  });

  it("holds a replaceState to another URL made during the step, which then replaces the page's entry", async () => {
    window.history.replaceState({ before: true }, "", "/before");
    window.history.pushState(null, "", "/page");
    render(<Overlay name="upgrade" />);
    openOne("upgrade");
    await settled(1);
    const go = window.history.go.bind(window.history);
    const step = vi.spyOn(window.history, "go").mockImplementationOnce((delta) => {
      go(delta);
      window.history.replaceState({ next: true }, "", "/next");
    });

    closeOne("upgrade");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    await tasks();
    expect(window.history.state).toEqual({ next: true });
    expect(router).not.toHaveBeenCalled();
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/before"));
    expect(router).toHaveBeenCalledTimes(1);
    step.mockRestore();
  });

  it("replays held navigations in order, a replaceState of state alone after one held landing on its entry", async () => {
    render(<Overlay name="picker" />);
    openOne("picker");
    await settled(1);
    const go = window.history.go.bind(window.history);
    const step = vi.spyOn(window.history, "go").mockImplementationOnce((delta) => {
      go(delta);
      window.history.pushState({ next: 1 }, "", "/next");
      window.history.replaceState({ next: 2 }, "", "/next?agent=a");
      window.history.replaceState({ next: 3 }, "");
    });

    closeOne("picker");

    await vi.waitFor(() => expect(window.location.search).toBe("?agent=a"));
    await tasks();
    expect(window.location.pathname).toBe("/next");
    expect(window.history.state).toEqual({ next: 3 });
    expect(router).not.toHaveBeenCalled();
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/page"));
    await tasks();
    expect(entries()).toEqual([]);
    expect(router).toHaveBeenCalledTimes(1);
    step.mockRestore();
  });

  it("replays a held navigation under a router's own history wrapper, which sees it once", async () => {
    render(<Overlay name="palette" />);
    openOne("palette");
    await settled(1);
    // Next's app router wraps pushState too, and tells the router of the URL each call it wraps pushes.
    const wrapper = vi.spyOn(window.history, "pushState");

    closeOne("palette");
    window.history.pushState({ next: true }, "", "/next");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    expect(wrapper).toHaveBeenCalledTimes(1);
    wrapper.mockRestore();
  });

  it("leaves a replaceState of state alone unheld when nothing is held", async () => {
    render(<Overlay name="filters" />);
    openOne("filters");
    await settled(1);

    closeOne("filters");
    window.history.replaceState({ __NA: true, tree: "refreshed" }, "");

    // At once, on the overlay's entry, whose marks it keeps; then carried down with the step.
    expect(window.history.state).toMatchObject({ __NA: true, tree: "refreshed" });
    expect(entries()).toHaveLength(1);
    await settled(0);
    await tasks();
    expect(window.history.state).toEqual({ __NA: true, tree: "refreshed" });
  });

  it("steps off two stacked overlays closed together before a navigation then made goes on", async () => {
    render(
      <>
        <Overlay name="sheet" />
        <Overlay name="dialog" />
      </>,
    );
    openOne("sheet");
    await settled(1);
    const length = window.history.length;
    openOne("dialog");
    await settled(2);

    closeOne("dialog");
    closeOne("sheet");
    window.history.pushState({ next: true }, "", "/next");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    await tasks();
    expect(window.history.length).toBe(length);
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/page"));
    await tasks();
    expect(entries()).toEqual([]);
    expect(router).toHaveBeenCalledTimes(1);
  });

  it("steps off the overlay beneath too when it closes while the step off the top one is under way", async () => {
    render(
      <>
        <Overlay name="sidebar" />
        <Overlay name="agents" />
      </>,
    );
    openOne("sidebar");
    await settled(1);
    const length = window.history.length;
    openOne("agents");
    await settled(2);
    const go = window.history.go.bind(window.history);
    const step = vi.spyOn(window.history, "go").mockImplementationOnce((delta) => {
      go(delta);
      // The phone sidebar's New chat: it closes and pushes the new chat.
      closeOne("sidebar");
      window.history.pushState({ next: true }, "", "/next");
    });

    closeOne("agents");

    await vi.waitFor(() => expect(window.location.pathname).toBe("/next"));
    await tasks();
    expect(window.history.state).toEqual({ next: true });
    expect(window.history.length).toBe(length);
    window.history.back();
    await vi.waitFor(() => expect(window.location.pathname).toBe("/page"));
    await tasks();
    expect(entries()).toEqual([]);
    expect(router).toHaveBeenCalledTimes(1);
    step.mockRestore();
  });

  it("steps off the overlays' entries before a link in one is followed, so the next page's entry takes their place", async () => {
    // How many overlay entries there were when the router took the click.
    const followed: number[] = [];
    const follow = (event: MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      followed.push(entries().length);
    };
    render(
      // Stands in for next/link, which takes the click and pushes the next page.
      <div onClick={follow}>
        <Overlay name="menu">
          <a href="/library">Library</a>
        </Overlay>
      </div>,
    );
    openOne("menu");
    await settled(1);

    fireEvent.click(screen.getByRole("link", { name: "Library" }));

    // The router saw the click once, after the overlay's entry was off, and never saw the step off it.
    await vi.waitFor(() => expect(followed).toEqual([0]));
    expect(router).not.toHaveBeenCalled();
  });

  it("leaves the unsaved-changes guard under it: back closes the overlay, and the guard asks only after", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    function Form() {
      useUnsavedChanges(true);
      return <Overlay name="picker" />;
    }
    render(<Form />);
    await vi.waitFor(() => expect(window.history.state?.[guardKey]).toBe(true));
    openOne("picker");
    await settled(1);
    expect(window.history.state?.[guardKey]).toBeUndefined();

    window.history.back();

    await vi.waitFor(() => expect(isOpen("picker")).toBe(false));
    expect(window.history.state?.[guardKey]).toBe(true);
    expect(window.confirm).not.toHaveBeenCalled();
    cleanup();
    await vi.waitFor(() => expect(window.history.state?.[guardKey]).toBeUndefined());
    vi.unstubAllGlobals();
  });

  it("takes one entry in development mode, whose effects run twice", async () => {
    render(
      <StrictMode>
        <Overlay name="strict" />
      </StrictMode>,
    );
    openOne("strict");
    await settled(1);
    await tasks();

    // A second entry would leave the overlay open, on the first.
    window.history.back();
    await vi.waitFor(() => expect(isOpen("strict")).toBe(false));
    expect(entries()).toEqual([]);
  });

  it("still steps off its entry when a router has replaced its state, as Next's does on router.refresh()", async () => {
    render(<Overlay name="confirm" />);
    openOne("confirm");
    await settled(1);
    const length = window.history.length;

    // Next's HistoryUpdater, after a refresh while the dialog waits on its action: a state of its own, nothing kept.
    act(() => window.history.replaceState({ __NA: true, tree: "refreshed" }, ""));
    expect(entries()).toHaveLength(1);
    closeOne("confirm");
    await settled(0);
    await tasks();

    // Off the entry, onto the page's, with what the router last put there.
    expect(window.history.state).toEqual({ __NA: true, tree: "refreshed" });
    expect(router).not.toHaveBeenCalled();
    // Opening again pushes where the stepped-off entry was: no stray entry under it.
    openOne("confirm");
    await settled(1);
    expect(window.history.length).toBe(length);
  });

  it("keeps a URL a router replaced while it was open, as a filter in a sheet sets with router.replace()", async () => {
    render(<Overlay name="filters" />);
    openOne("filters");
    await settled(1);

    act(() => window.history.replaceState({ __NA: true, tree: "filtered" }, "", "/page?status=open"));
    closeOne("filters");
    await settled(0);
    await tasks();

    expect(window.location.search).toBe("?status=open");
    expect(window.history.state).toEqual({ __NA: true, tree: "filtered" });
    expect(router).not.toHaveBeenCalled();
  });

  it("steps over its closed entry out of the router's sight when the guard of a form in it steps off", async () => {
    function Form() {
      const [dirty, setDirty] = useState(false);
      useUnsavedChanges(dirty);
      return (
        <button type="button" onClick={() => setDirty(true)}>
          Edit
        </button>
      );
    }
    render(
      <Overlay name="editor">
        <Form />
      </Overlay>,
    );
    openOne("editor");
    await settled(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await vi.waitFor(() => expect(window.history.state?.[guardKey]).toBe(true));

    closeOne("editor");

    await settled(0);
    await vi.waitFor(() => expect(window.history.state?.[guardKey]).toBeUndefined());
    await tasks();
    expect(router).not.toHaveBeenCalled();
  });
});
