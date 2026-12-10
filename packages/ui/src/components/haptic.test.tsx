import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type HapticDevice, pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider, useHaptics } from "../hooks/use-haptics.js";
import { hapticMode, vibrate } from "../lib/haptics.js";
import { Button } from "./button.js";
import { Haptic } from "./haptic.js";
import { SegmentedControl } from "./segmented-control.js";
import { Switch } from "./switch.js";
import { Toggle } from "./toggle.js";

let undo: (() => void) | undefined;
function on(device: HapticDevice, options?: Parameters<typeof pretendHapticDevice>[1]) {
  const pretend = pretendHapticDevice(device, options);
  undo = pretend.undo;
  return pretend.vibrations;
}

afterEach(() => {
  undo?.();
  undo = undefined;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const overlay = (host: HTMLElement) => host.querySelector<HTMLLabelElement>(":scope > label[data-haptic=tick]");

describe("hapticMode", () => {
  it("is a tick on an iPhone, a vibration on Android and nothing on a desktop", () => {
    on("iphone");
    expect(hapticMode()).toBe("tick");
    undo?.();
    on("android");
    expect(hapticMode()).toBe("vibrate");
    undo?.();
    on("desktop");
    expect(hapticMode()).toBeNull();
  });

  it("is nothing under reduced motion", () => {
    on("iphone", { reducedMotion: true });
    expect(hapticMode()).toBeNull();
    undo?.();
    on("android", { reducedMotion: true });
    expect(hapticMode()).toBeNull();
  });

  it("is nothing on a Mac: Safari has the switch there, but no touch screen to tick", () => {
    on("desktop");
    Object.defineProperty(HTMLInputElement.prototype, "switch", { configurable: true, value: false });
    try {
      expect(hapticMode()).toBeNull();
    } finally {
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).switch;
    }
  });

  it("is nothing, and vibrate does nothing, on the server", () => {
    vi.stubGlobal("window", undefined);
    expect(hapticMode()).toBeNull();
    expect(vibrate("success")).toBe(false);
  });
});

describe("vibrate", () => {
  it("plays each effect's pattern on Android", () => {
    const vibrations = on("android");
    for (const effect of ["selection", "light", "success", "error"] as const) expect(vibrate(effect)).toBe(true);
    expect(vibrations).toEqual([10, 15, [15, 60, 25], [25, 40, 25, 40, 25]]);
  });

  it("waits for the page's first tap, as Chrome would block it and log", () => {
    const vibrations = on("android", { activated: false });
    expect(vibrate("light")).toBe(false);
    expect(vibrations).toEqual([]);
  });

  it("never throws", () => {
    on("android");
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      get: () => () => {
        throw new Error("no motor");
      },
    });
    expect(vibrate("light")).toBe(false);
  });
});

function Play({ effect }: { effect: "success" | "error" }) {
  const haptics = useHaptics();
  return (
    <button type="button" onClick={() => haptics.play(effect)}>
      {haptics.mode ?? "none"}
    </button>
  );
}

describe("useHaptics", () => {
  it("plays a later success on Android and does nothing on an iPhone, which has no haptic a script can play", () => {
    const vibrations = on("android");
    render(<Play effect="success" />);
    fireEvent.click(screen.getByRole("button", { name: "vibrate" }));
    expect(vibrations).toEqual([[15, 60, 25]]);
    undo?.();

    const none = on("iphone");
    render(<Play effect="error" />);
    fireEvent.click(screen.getByRole("button", { name: "tick" }));
    expect(none).toEqual([]);
  });

  it("is off under HapticsProvider enabled={false}", () => {
    const vibrations = on("android");
    render(
      <HapticsProvider enabled={false}>
        <Play effect="success" />
      </HapticsProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "none" }));
    expect(vibrations).toEqual([]);
  });

  it("renders nothing on the server, so hydration matches", () => {
    on("iphone");
    expect(renderToString(<Play effect="success" />)).toContain("none");
    expect(renderToString(<Switch aria-label="Alerts" haptics />)).not.toContain("<label");
  });
});

describe("Haptic on Android", () => {
  it("vibrates on the host's click", () => {
    const vibrations = on("android");
    render(<Switch aria-label="Alerts" haptics />);
    const host = screen.getByRole("switch", { name: "Alerts" });
    expect(host.querySelector("span[hidden][data-haptic=vibrate]")).not.toBeNull();
    fireEvent.click(host);
    expect(host).toBeChecked();
    expect(vibrations).toEqual([10]);
  });

  it("leaves a click on a control inside the host to that control", () => {
    const vibrations = on("android");
    render(
      // biome-ignore lint/a11y/useSemanticElements: a clickable card with a button in it, as an app might make
      <div role="group" className="relative">
        <button type="button">Archive</button>
        <Haptic />
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(vibrations).toEqual([]);
    fireEvent.click(screen.getByRole("group"));
    expect(vibrations).toEqual([15]);
  });

  it("does nothing on an aria-disabled host, and vibrates again once it isn't", () => {
    const vibrations = on("android");
    function Card({ off }: { off: boolean }) {
      return (
        // biome-ignore lint/a11y/useSemanticElements: a clickable card, as an app might make
        <div role="group" aria-disabled={off} className="relative">
          <Haptic />
        </div>
      );
    }
    const { rerender } = render(<Card off />);
    fireEvent.click(screen.getByRole("group"));
    expect(vibrations).toEqual([]);
    rerender(<Card off={false} />);
    fireEvent.click(screen.getByRole("group"));
    expect(vibrations).toEqual([15]);
  });

  it("does nothing on a component that wasn't asked for it", () => {
    const vibrations = on("android");
    render(<Switch aria-label="Alerts" />);
    fireEvent.click(screen.getByRole("switch"));
    expect(vibrations).toEqual([]);
    expect(document.querySelector("[data-haptic]")).toBeNull();
  });

  it("does nothing under HapticsProvider enabled={false} or reduced motion", () => {
    let vibrations = on("android");
    render(
      <HapticsProvider enabled={false}>
        <Switch aria-label="Alerts" haptics />
      </HapticsProvider>,
    );
    fireEvent.click(screen.getByRole("switch"));
    expect(vibrations).toEqual([]);
    expect(document.querySelector("[data-haptic]")).toBeNull();
    undo?.();

    document.body.innerHTML = "";
    vibrations = on("android", { reducedMotion: true });
    render(<Button haptics>Save</Button>);
    fireEvent.click(screen.getByRole("button"));
    expect(vibrations).toEqual([]);
  });
});

describe("Haptic on an iPhone", () => {
  it("lays a hidden switch's label over the host, out of the accessibility tree and the tab order", () => {
    on("iphone");
    render(<Switch aria-label="Alerts" haptics />);
    const host = screen.getByRole("switch", { name: "Alerts" });
    const label = overlay(host);
    expect(label).not.toBeNull();
    expect(label).toHaveAttribute("aria-hidden", "true");
    const input = label?.querySelector("input");
    expect(input).toHaveAttribute("switch");
    expect(input).toHaveAttribute("type", "checkbox");
    expect(input).toHaveAttribute("tabindex", "-1");
    // Still one switch to a screen reader.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("flips the hidden switch and clicks the host once when a finger taps the label", () => {
    on("iphone");
    const onCheckedChange = vi.fn();
    render(<Switch aria-label="Alerts" haptics onCheckedChange={onCheckedChange} />);
    const host = screen.getByRole("switch");
    const label = overlay(host) as HTMLLabelElement;
    const input = label.querySelector("input") as HTMLInputElement;

    fireEvent.click(label);
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    expect(input.checked).toBe(true);

    fireEvent.click(label);
    expect(onCheckedChange.mock.calls).toEqual([[true], [false]]);
    expect(input.checked).toBe(false);
  });

  it("clicks the host once inside a label of the app's (a FieldLabel around a switch)", () => {
    on("iphone");
    const onCheckedChange = vi.fn();
    render(
      // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
      <label>
        Alerts
        <Switch haptics onCheckedChange={onCheckedChange} />
      </label>,
    );
    fireEvent.click(overlay(screen.getByRole("switch")) as HTMLLabelElement);
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
  });

  it("hands the host one click, not two, so a form's button submits once", () => {
    on("iphone");
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const onClick = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" haptics onClick={onClick}>
          Save
        </Button>
      </form>,
    );
    fireEvent.click(overlay(screen.getByRole("button", { name: "Save" })) as HTMLLabelElement);
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("lets a mouse, trackpad or modified tap through to the host until it lifts", () => {
    vi.useFakeTimers();
    on("iphone");
    render(<Button haptics>Save</Button>);
    const label = overlay(screen.getByRole("button")) as HTMLLabelElement;

    fireEvent.pointerDown(label, { pointerType: "touch" });
    expect(label.style.pointerEvents).toBe("");

    fireEvent.pointerDown(label, { pointerType: "mouse" });
    expect(label.style.pointerEvents).toBe("none");
    fireEvent.pointerUp(document.body, { pointerType: "mouse" });
    expect(label.style.pointerEvents).toBe("none");
    act(() => vi.runAllTimers());
    expect(label.style.pointerEvents).toBe("");

    fireEvent.pointerDown(label, { pointerType: "touch", metaKey: true });
    expect(label.style.pointerEvents).toBe("none");
  });

  it("lifts a control inside the host above the label, and keeps the label for the rest of the host", async () => {
    on("iphone");
    function Card({ more }: { more: boolean }) {
      return (
        // biome-ignore lint/a11y/useSemanticElements: a clickable card with a button in it, as an app might make
        <div role="group" className="relative">
          <button type="button">Archive</button>
          <a href="#pinned" style={{ position: "absolute", top: 0 }}>
            Pin
          </a>
          <button type="button" style={{ zIndex: 5 }}>
            Share
          </button>
          {more && <button type="button">More</button>}
          <Haptic />
        </div>
      );
    }
    const { rerender, unmount } = render(<Card more={false} />);
    const label = overlay(screen.getByRole("group")) as HTMLLabelElement;
    expect(label).toBeVisible();
    const archive = screen.getByRole("button", { name: "Archive" });
    expect(archive.style.position).toBe("relative");
    expect(archive.style.zIndex).toBe("2");
    // An absolutely positioned control keeps its layout, and one already above the label keeps its z-index.
    const pin = screen.getByRole("link", { name: "Pin" });
    expect(pin.style.position).toBe("absolute");
    expect(pin.style.zIndex).toBe("2");
    expect(screen.getByRole("button", { name: "Share" }).style.zIndex).toBe("5");
    // The label's own switch stays under it.
    expect(label.querySelector("input")?.style.zIndex).toBe("");

    // The host keeps those z-indexes to itself.
    expect(screen.getByRole("group").style.isolation).toBe("isolate");

    // A control the app adds later is lifted too.
    rerender(<Card more />);
    await waitFor(() => expect(screen.getByRole("button", { name: "More" }).style.zIndex).toBe("2"));
    expect(overlay(screen.getByRole("group"))).toBe(label);

    // Without the Haptic, the controls are as the app left them.
    rerender(
      // biome-ignore lint/a11y/useSemanticElements: as above
      <div role="group" className="relative">
        <button type="button">Archive</button>
      </div>,
    );
    expect(archive.getAttribute("style")).toBe("");
    expect(screen.getByRole("group").getAttribute("style")).toBeNull();
    unmount();
  });

  it("leaves another Haptic's switch inside the host alone, and the control it sits in lifted", () => {
    on("iphone");
    render(
      // biome-ignore lint/a11y/useSemanticElements: a clickable card with a button in it, as an app might make
      <div role="group" className="relative">
        <Button haptics>Archive</Button>
        <Haptic />
      </div>,
    );
    const archive = screen.getByRole("button", { name: "Archive" });
    expect(archive.style.zIndex).toBe("2");
    expect(overlay(archive)?.querySelector("input")?.style.zIndex).toBe("");
  });

  it("presses the host once from its label, and the control inside the host once from that control's", () => {
    on("iphone");
    const onCard = vi.fn();
    const onArchive = vi.fn((event: React.MouseEvent) => event.stopPropagation());
    render(
      // biome-ignore lint/a11y/useSemanticElements: a clickable card with a button in it, as an app might make
      // biome-ignore lint/a11y/useKeyWithClickEvents: the test taps it
      <div role="group" className="relative" onClick={onCard}>
        <Button haptics onClick={onArchive}>
          Archive
        </Button>
        <Haptic />
      </div>,
    );
    const archive = screen.getByRole("button", { name: "Archive" });
    fireEvent.click(overlay(archive) as HTMLLabelElement);
    expect(onArchive).toHaveBeenCalledOnce();
    expect(onCard).not.toHaveBeenCalled();
    expect(overlay(archive)?.querySelector("input")).toBeChecked();
    fireEvent.click(overlay(screen.getByRole("group")) as HTMLLabelElement);
    expect(onCard).toHaveBeenCalledOnce();
    expect(overlay(screen.getByRole("group"))?.querySelector("input")).toBeChecked();
  });

  it("keeps the same label when the host re-renders during the tap", () => {
    on("iphone");
    const onClick = vi.fn();
    function Hold() {
      const [pressed, setPressed] = useState(false);
      return (
        <Button haptics onPointerDown={() => setPressed(true)} onClick={onClick}>
          {pressed ? <strong>Holding</strong> : "Hold"}
        </Button>
      );
    }
    render(<Hold />);
    const label = overlay(screen.getByRole("button")) as HTMLLabelElement;
    fireEvent.pointerDown(label, { pointerType: "touch" });
    expect(screen.getByRole("button")).toHaveTextContent("Holding");
    expect(overlay(screen.getByRole("button"))).toBe(label);
    fireEvent.click(label);
    expect(onClick).toHaveBeenCalledOnce();
    expect(label.querySelector("input")).toBeChecked();
  });

  it("hides the label on a host that is disabled or aria-disabled, and shows it again when it isn't", () => {
    on("iphone");
    // jsdom has no stylesheet, so the label's hidden variants are checked as the selectors Chromium matches them by.
    const hidden = (label: HTMLLabelElement) => label.matches(":disabled>*, [aria-disabled=true]>*");
    const { rerender } = render(<Button haptics>Save</Button>);
    const label = overlay(screen.getByRole("button")) as HTMLLabelElement;
    expect(label.className).toContain("[:disabled>&]:hidden");
    expect(label.className).toContain("[[aria-disabled=true]>&]:hidden");
    expect(hidden(label)).toBe(false);
    rerender(
      <Button haptics disabled>
        Save
      </Button>,
    );
    expect(hidden(label)).toBe(true);
    rerender(
      <Button haptics aria-disabled>
        Save
      </Button>,
    );
    expect(hidden(label)).toBe(true);
    rerender(<Button haptics>Save</Button>);
    expect(hidden(label)).toBe(false);
  });

  it("goes inside the link a Button asChild renders", () => {
    on("iphone");
    render(
      <Button asChild haptics>
        <a href="#settings">Settings</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Settings" });
    expect(link).toHaveAttribute("data-slot", "button");
    expect(overlay(link)).not.toBeNull();
  });

  it("renders a Button asChild without haptics as it always has", () => {
    on("iphone");
    render(
      <Button asChild>
        <a href="#settings">Settings</a>
      </Button>,
    );
    expect(screen.getByRole("link").innerHTML).toBe("Settings");
  });

  it("follows a link once from its overlay", () => {
    on("iphone");
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(
      <Button asChild haptics>
        <a href="#settings" onClick={onClick}>
          Settings
        </a>
      </Button>,
    );
    fireEvent.click(overlay(screen.getByRole("link")) as HTMLLabelElement);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("goes inside the element a Toggle asChild renders, and presses it once", () => {
    on("iphone");
    render(
      <Toggle asChild haptics aria-label="Pin">
        <button type="button" data-own="">
          Pin
        </button>
      </Toggle>,
    );
    const toggle = screen.getByRole("button", { name: "Pin" });
    expect(toggle).toHaveAttribute("data-own");
    expect(toggle).toHaveAttribute("data-slot", "toggle");
    fireEvent.click(overlay(toggle) as HTMLLabelElement);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("presses a Toggle once from its overlay", () => {
    on("iphone");
    render(
      <Toggle haptics aria-label="Bold">
        B
      </Toggle>,
    );
    const toggle = screen.getByRole("button", { name: "Bold" });
    fireEvent.click(overlay(toggle) as HTMLLabelElement);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });
});

function Filter() {
  const [value, setValue] = useState<"all" | "running" | "failed">("all");
  return (
    <SegmentedControl
      label="Status"
      value={value}
      onValueChange={setValue}
      haptics
      segments={[
        { value: "all", label: "All" },
        { value: "running", label: "Running" },
        { value: "failed", label: "Failed" },
      ]}
    />
  );
}

describe("SegmentedControl haptics", () => {
  it("gives every segment but the picked one an overlay, and follows the pick", () => {
    on("iphone");
    render(<Filter />);
    const all = screen.getByRole("radio", { name: "All" });
    const running = screen.getByRole("radio", { name: "Running" });
    expect(overlay(all)).toBeNull();
    expect(overlay(running)).not.toBeNull();

    fireEvent.click(overlay(running) as HTMLLabelElement);
    expect(running).toBeChecked();
    expect(overlay(running)).toBeNull();
    expect(overlay(all)).not.toBeNull();
  });

  it("vibrates on Android only when the pick changes", () => {
    const vibrations = on("android");
    render(<Filter />);
    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(vibrations).toEqual([]);
    fireEvent.click(screen.getByRole("radio", { name: "Failed" }));
    expect(vibrations).toEqual([10]);
  });
});
