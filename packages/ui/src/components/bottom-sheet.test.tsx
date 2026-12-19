import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider } from "../hooks/use-haptics.js";
import {
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  swipeCloseDistancePx,
  useRowFocus,
} from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Input } from "./input.js";

describe("BottomSheet", () => {
  it("closes on a downward drag past swipeCloseDistancePx and ignores a short drag", () => {
    const onOpenChange = vi.fn();
    render(
      <BottomSheet open onOpenChange={onOpenChange} title="Actions">
        <BottomSheetRow>Share</BottomSheetRow>
      </BottomSheet>,
    );

    const header = screen.getByRole("heading", { name: "Actions" }).parentElement as HTMLElement;

    // Short, slow drag springs back without closing. The events' timeStamp is pinned, or on a slow runner the pointerUp
    // lands 16-60ms after pointerDown and the 30px read as a flick (>= 0.5 px/ms). The getter, not Date.now: under
    // vitest.config.ts's vm pool, jsdom's clock is outside the test's realm.
    const now = vi.spyOn(Event.prototype, "timeStamp", "get").mockReturnValue(1_000);
    try {
      fireEvent.pointerDown(header, { clientY: 100, pointerId: 1 });
      fireEvent.pointerMove(header, { clientY: 130, pointerId: 1 });
      now.mockReturnValue(1_500);
      fireEvent.pointerUp(header, { clientY: 130, pointerId: 1 });
    } finally {
      now.mockRestore();
    }
    expect(onOpenChange).not.toHaveBeenCalled();

    // Drag past threshold closes.
    fireEvent.pointerDown(header, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(header, { clientY: 100 + swipeCloseDistancePx, pointerId: 1 });
    fireEvent.pointerUp(header, { clientY: 100 + swipeCloseDistancePx, pointerId: 1 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("moves focus between a sheet's main view and sub-view via useRowFocus", async () => {
    const user = userEvent.setup();
    function SubViewSheet() {
      const [open, setOpen] = useState(true);
      const [sub, setSub] = useState(false);
      const { rows, focusRow } = useRowFocus();
      return (
        <BottomSheet
          open={open}
          onOpenChange={setOpen}
          trigger={<Button>Open</Button>}
          title="Options"
        >
          <div ref={rows} className="flex flex-col">
            {sub ? (
              <BottomSheetBackRow
                onClick={() => {
                  focusRow("more");
                  setSub(false);
                }}
              />
            ) : (
              <BottomSheetRow
                data-row="more"
                onClick={() => {
                  focusRow("back");
                  setSub(true);
                }}
              >
                More options
              </BottomSheetRow>
            )}
          </div>
        </BottomSheet>
      );
    }

    render(<SubViewSheet />);
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "More options" })).toHaveFocus();
  });
});

// jsdom lays nothing out, so the sheet gets a phone's: 800 px tall, the sheet's height from its detent (large 680 px,
// medium 400 px, its content 300 px) and its top lowered by --sheet-drag.
function fakeLayout() {
  const real = HTMLElement.prototype.getBoundingClientRect;
  return vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.dataset.slot !== "sheet-content") return real.call(this);
    const { height: css } = this.style;
    const height = css.includes("0.85") ? 680 : css.includes("0.5") ? 400 : 300;
    const top = 800 - height + (Number.parseFloat(this.style.getPropertyValue("--sheet-drag")) || 0);
    return DOMRect.fromRect({ x: 0, y: top, width: 400, height });
  });
}

const touch = (y: number, x = 200) => {
  const finger = { clientX: x, clientY: y };
  return { touches: [finger], changedTouches: [finger] };
};

describe("BottomSheet physics", () => {
  let now = 1_000;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    now = 1_000;
    vi.spyOn(Event.prototype, "timeStamp", "get").mockImplementation(() => now);
    fakeLayout();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function Detents(props: Partial<Parameters<typeof BottomSheet>[0]>) {
    return (
      <BottomSheet
        open
        onOpenChange={() => {}}
        title="Places"
        detents={["medium", "large"]}
        {...props}
      >
        <div data-testid="rows">
          <BottomSheetRow>Home</BottomSheetRow>
          <Input aria-label="Search" />
        </div>
      </BottomSheet>
    );
  }
  const sheet = () => screen.getByRole("dialog");
  const header = () => screen.getByRole("heading", { name: "Places" }).parentElement as HTMLElement;
  const body = () => screen.getByTestId("rows").parentElement as HTMLElement;
  const offset = () => sheet().style.getPropertyValue("--sheet-drag");
  const settled = () => act(() => vi.advanceTimersByTime(1_000));

  it("opens at its first detent and rests at each detent's height", () => {
    render(<Detents onOpenAutoFocus={(event) => event.preventDefault()} />);
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.5)");
    expect(offset()).toBe("");
  });

  it("opens at defaultDetent", () => {
    render(<Detents defaultDetent="large" onOpenAutoFocus={(event) => event.preventDefault()} />);
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
  });

  it("follows a header drag at its tallest height and snaps by where and how fast it was let go", () => {
    const onDetentChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Detents
        onDetentChange={onDetentChange}
        onOpenChange={onOpenChange}
        onOpenAutoFocus={(event) => event.preventDefault()}
      />,
    );
    // At medium, the drag starts 280 px below large's top, at large's height.
    fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
    expect(offset()).toBe("280px");
    expect(sheet().style.willChange).toBe("transform");
    // 100 px up, slowly: back to medium.
    now += 500;
    fireEvent.pointerMove(header(), { clientY: 400, pointerId: 1 });
    expect(offset()).toBe("180px");
    now += 500;
    fireEvent.pointerUp(header(), { clientY: 400, pointerId: 1 });
    expect(sheet().style.transition).toContain("translate 400ms");
    expect(offset()).toBe("280px");
    settled();
    expect(onDetentChange).not.toHaveBeenCalled();
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.5)");
    expect(sheet().style.willChange).toBe("");

    // The same 100 px flicked up in 50 ms: projected to large.
    fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
    now += 50;
    fireEvent.pointerMove(header(), { clientY: 400, pointerId: 1 });
    fireEvent.pointerUp(header(), { clientY: 400, pointerId: 1 });
    expect(offset()).toBe("0px");
    expect(onDetentChange).toHaveBeenLastCalledWith("large");
    settled();
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");

    // Dragged above large, it gives less than the finger, and comes back.
    fireEvent.pointerDown(header(), { clientY: 200, pointerId: 1 });
    now += 500;
    fireEvent.pointerMove(header(), { clientY: 100, pointerId: 1 });
    const stretched = Number.parseFloat(offset());
    expect(stretched).toBeLessThan(0);
    expect(stretched).toBeGreaterThan(-100);
    now += 500;
    fireEvent.pointerUp(header(), { clientY: 100, pointerId: 1 });
    expect(offset()).toBe("0px");
    settled();

    // Dragged from large to past medium by closeDistancePx: closed, left where the finger let it go.
    fireEvent.pointerDown(header(), { clientY: 200, pointerId: 1 });
    now += 500;
    fireEvent.pointerMove(header(), { clientY: 200 + 280 + swipeCloseDistancePx, pointerId: 1 });
    now += 500;
    fireEvent.pointerUp(header(), { clientY: 200 + 280 + swipeCloseDistancePx, pointerId: 1 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(offset()).toBe(`${280 + swipeCloseDistancePx}px`);
    // Its owner kept it open, so it springs back to the detent it was at.
    settled();
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
    expect(offset()).toBe("");
  });

  it("drags from a body scrolled to the top and scrolls a body that isn't", () => {
    const onOpenChange = vi.fn();
    render(
      <Detents
        detents={["large"]}
        onOpenChange={onOpenChange}
        onOpenAutoFocus={(event) => event.preventDefault()}
      />,
    );
    const scroller = body();
    scroller.style.overflowY = "auto";
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 2_000 });
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 600 });
    const row = screen.getByRole("button", { name: "Home" });

    // Scrolled down, a downward drag scrolls: nothing stops it and the sheet stays put.
    scroller.scrollTop = 120;
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(340))).toBe(true);
    fireEvent.touchEnd(row, touch(340));
    expect(offset()).toBe("");

    // At the top, the same drag moves the sheet, and the scroll never starts.
    scroller.scrollTop = 0;
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(305))).toBe(true);
    expect(fireEvent.touchMove(row, touch(340))).toBe(false);
    expect(offset()).toBe("40px");
    // At its tallest detent, an upward drag in a body that scrolls is the body's.
    fireEvent.touchEnd(row, touch(340));
    settled();
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(260))).toBe(true);
    fireEvent.touchEnd(row, touch(260));
    // A sideways move is never the sheet's.
    fireEvent.touchStart(row, touch(300, 100));
    expect(fireEvent.touchMove(row, touch(310, 160))).toBe(true);
    fireEvent.touchEnd(row, touch(310, 160));
    expect(offset()).toBe("");

    // A long drag down from the top closes it.
    fireEvent.touchStart(row, touch(300));
    now += 300;
    fireEvent.touchMove(row, touch(300 + swipeCloseDistancePx + 10));
    now += 300;
    fireEvent.touchEnd(row, { touches: [], changedTouches: [{ clientX: 200, clientY: 400 }] });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("lets go of a body drag whose touchend never reached the body when the next touch starts", () => {
    render(<Detents detents={["large"]} onOpenAutoFocus={(event) => event.preventDefault()} />);
    const scroller = body();
    scroller.style.overflowY = "auto";
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 2_000 });
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 600 });
    const row = screen.getByRole("button", { name: "Home" });
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(340))).toBe(false);
    expect(offset()).toBe("40px");

    // The row unmounted mid-drag, so its touchend went nowhere; the next gesture, scrolled down, is the body's.
    scroller.scrollTop = 120;
    fireEvent.touchStart(row, touch(300));
    settled();
    expect(fireEvent.touchMove(row, touch(340))).toBe(true);
    expect(offset()).toBe("");
  });

  it("raises a sheet below its tallest detent with an upward drag before its body scrolls", () => {
    render(<Detents onOpenAutoFocus={(event) => event.preventDefault()} />);
    const scroller = body();
    scroller.style.overflowY = "auto";
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 2_000 });
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 300 });
    const row = screen.getByRole("button", { name: "Home" });
    fireEvent.touchStart(row, touch(500));
    expect(fireEvent.touchMove(row, touch(450))).toBe(false);
    expect(offset()).toBe("230px");
  });

  it("leaves the body to scroll with bodyDrag={false}, and an element marked data-sheet-no-drag always", () => {
    const { rerender } = render(
      <Detents bodyDrag={false} onOpenAutoFocus={(event) => event.preventDefault()} />,
    );
    const row = screen.getByRole("button", { name: "Home" });
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(360))).toBe(true);
    fireEvent.touchEnd(row, touch(360));
    expect(offset()).toBe("");

    rerender(<Detents onOpenAutoFocus={(event) => event.preventDefault()} />);
    row.setAttribute("data-sheet-no-drag", "");
    fireEvent.touchStart(row, touch(300));
    expect(fireEvent.touchMove(row, touch(360))).toBe(true);
    expect(offset()).toBe("");
  });

  it("rises to its tallest detent when a text field in it takes focus", () => {
    const onDetentChange = vi.fn();
    render(
      <Detents onDetentChange={onDetentChange} onOpenAutoFocus={(event) => event.preventDefault()} />,
    );
    act(() => screen.getByRole("button", { name: "Home" }).focus());
    expect(onDetentChange).not.toHaveBeenCalled();
    act(() => screen.getByRole("textbox", { name: "Search" }).focus());
    expect(onDetentChange).toHaveBeenCalledWith("large");
    settled();
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
  });

  it("snaps at once under reduced motion", () => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((query) =>
      query.includes("reduce")
        ? ({ ...matchMedia(query), matches: true } as MediaQueryList)
        : matchMedia(query),
    );
    render(<Detents onOpenAutoFocus={(event) => event.preventDefault()} />);
    fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
    now += 50;
    fireEvent.pointerMove(header(), { clientY: 400, pointerId: 1 });
    fireEvent.pointerUp(header(), { clientY: 400, pointerId: 1 });
    expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
    expect(offset()).toBe("");
  });

  it("plays a selection haptic on Android for detent changes and snaps, and stays silent with haptics={false} or level='off'", () => {
    const pretend = pretendHapticDevice("android");
    try {
      const { rerender } = render(<Detents onOpenAutoFocus={(event) => event.preventDefault()} />);

      // Tapping the header without dragging stays silent.
      fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
      now += 20;
      fireEvent.pointerUp(header(), { clientY: 500, pointerId: 1 });
      expect(pretend.vibrations).toEqual([]);

      // Dragging up to the large detent plays a selection pulse.
      fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
      now += 50;
      fireEvent.pointerMove(header(), { clientY: 300, pointerId: 1 });
      fireEvent.pointerUp(header(), { clientY: 300, pointerId: 1 });
      settled();
      expect(pretend.vibrations).toEqual([10]);

      // Dragging slowly back down to medium plays another selection pulse.
      fireEvent.pointerDown(header(), { clientY: 200, pointerId: 1 });
      now += 500;
      fireEvent.pointerMove(header(), { clientY: 450, pointerId: 1 });
      now += 200;
      fireEvent.pointerUp(header(), { clientY: 450, pointerId: 1 });
      settled();
      expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.5)");
      expect(pretend.vibrations).toEqual([10, 10]);

      // Focusing a text field snaps from medium to large and plays a selection pulse.
      act(() => screen.getByRole("textbox", { name: "Search" }).focus());
      settled();
      expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
      expect(pretend.vibrations).toEqual([10, 10, 10]);

      // haptics={false} silences detent snaps.
      rerender(<Detents haptics={false} onOpenAutoFocus={(event) => event.preventDefault()} />);
      fireEvent.pointerDown(header(), { clientY: 200, pointerId: 1 });
      now += 500;
      fireEvent.pointerMove(header(), { clientY: 450, pointerId: 1 });
      now += 200;
      fireEvent.pointerUp(header(), { clientY: 450, pointerId: 1 });
      settled();
      expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.5)");
      expect(pretend.vibrations).toEqual([10, 10, 10]);

      // HapticsProvider level="off" silences detent snaps even with haptics={true}.
      rerender(
        <HapticsProvider level="off">
          <Detents haptics onOpenAutoFocus={(event) => event.preventDefault()} />
        </HapticsProvider>,
      );
      fireEvent.pointerDown(header(), { clientY: 500, pointerId: 1 });
      now += 50;
      fireEvent.pointerMove(header(), { clientY: 300, pointerId: 1 });
      fireEvent.pointerUp(header(), { clientY: 300, pointerId: 1 });
      settled();
      expect(sheet().style.height).toBe("calc(var(--visible-height,100dvh)*0.85)");
      expect(pretend.vibrations).toEqual([10, 10, 10]);
    } finally {
      pretend.undo();
    }
  });
});
