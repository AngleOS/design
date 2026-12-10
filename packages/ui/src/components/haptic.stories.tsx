import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bold } from "lucide-react";
import { useEffect, useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { type HapticDevice, pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider, useHaptics } from "../hooks/use-haptics.js";
import { Button } from "./button.js";
import { Haptic } from "./haptic.js";
import { Label } from "./label.js";
import { SegmentedControl } from "./segmented-control.js";
import { Switch } from "./switch.js";
import { Toggle } from "./toggle.js";

type Device = "browser" | HapticDevice;

function Controls() {
  const haptics = useHaptics();
  const [view, setView] = useState<"list" | "board" | "calendar">("list");
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex items-center gap-2">
        <Switch id="haptic-alerts" haptics />
        <Label htmlFor="haptic-alerts">Alerts</Label>
      </div>
      <Toggle haptics variant="outline" aria-label="Bold">
        <Bold />
      </Toggle>
      <SegmentedControl
        label="View"
        value={view}
        onValueChange={setView}
        haptics
        segments={[
          { value: "list", label: "List" },
          { value: "board", label: "Board" },
          { value: "calendar", label: "Calendar" },
        ]}
      />
      <Button
        haptics
        onClick={() =>
          setTimeout(() => {
            // The save comes back later: Android plays success; iOS has nothing to play once the tap is over.
            haptics.play("success");
          }, 300)
        }
      >
        Save
      </Button>
      <p className="text-sm text-muted-foreground">
        Haptic: <output aria-label="Haptic">{haptics.mode ?? "none"}</output>
      </p>
    </div>
  );
}

function Specimen() {
  const [device, setDevice] = useState<Device>("browser");
  const [pretending, setPretending] = useState<Device>("browser");
  const [enabled, setEnabled] = useState(true);
  const [vibrations, setVibrations] = useState<string[]>([]);

  useEffect(() => {
    if (device === "browser") {
      setPretending("browser");
      return;
    }
    const pretend = pretendHapticDevice(device, {
      onVibrate: (pattern) => setVibrations((all) => [...all, [pattern].flat().join("/")]),
    });
    setPretending(device);
    return pretend.undo;
  }, [device]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="Device"
          value={device}
          onValueChange={setDevice}
          segments={[
            { value: "browser", label: "This browser" },
            { value: "iphone", label: "iPhone" },
            { value: "android", label: "Android" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Switch id="haptic-enabled" checked={enabled} onCheckedChange={setEnabled} />
          <Label htmlFor="haptic-enabled">Haptics in this app</Label>
        </div>
      </div>
      <HapticsProvider enabled={enabled}>
        {/* Mounted again for each device, as a page loads on one. */}
        <Controls key={pretending} />
      </HapticsProvider>
      <p className="text-sm text-muted-foreground">
        Vibrations (ms): <output aria-label="Vibrations">{vibrations.join(", ") || "none"}</output>
      </p>
    </div>
  );
}

const meta = {
  title: "Components/Haptic",
  component: Haptic,
  parameters: {
    docs: {
      description: {
        component:
          "A tap on a Switch, Toggle, SegmentedControl or Button with haptics, or on any positioned control holding <Haptic />, ticks on an iPhone (iOS 17.4 on) and vibrates on Android Chrome. Desktops get nothing. HapticsProvider enabled={false} turns it off for the app, and prefers-reduced-motion turns it off everywhere. Open this story on a phone, set Device to This browser, and tap.",
      },
    },
  },
} satisfies Meta<typeof Haptic>;
export default meta;
type Story = StoryObj<typeof meta>;

const label = (host: HTMLElement) => host.querySelector<HTMLLabelElement>(":scope > label[data-haptic=tick]");

// Chromium plays neither haptic, so the play pretends to be each phone (.storybook/haptic-device.ts) and checks what
// the page does: the iPhone's overlay takes a finger's tap and presses the control once, Android vibrates the
// effect's pattern, and the app's off switch silences both.
export const OnAPhone: Story = {
  render: () => <Specimen />,
  parameters: {
    a11y: {
      config: {
        rules: [
          // On an iPhone a Haptic is a <label> wrapping a hidden switch input (tabindex -1, aria-hidden) inside the
          // control, which axe reads as a control in a control. Neither reaches the tab order or the accessibility
          // tree, and it is the one structure a real tap ticks through (WebKit PR 65327).
          { id: "nested-interactive", enabled: false },
        ],
      },
    },
  },
  play: async ({ canvas, canvasElement }) => {
    // Picking a device mounts the controls again, so each is found afresh.
    const haptic = () => canvas.getByRole("status", { name: "Haptic" });
    const vibrations = canvas.getByRole("status", { name: "Vibrations" });
    const alerts = () => canvas.getByRole("switch", { name: "Alerts" });

    // A desktop browser: nothing to tick or vibrate, so nothing is added.
    await expect(haptic()).toHaveTextContent("none");
    await userEvent.click(alerts());
    await expect(alerts()).toBeChecked();
    await expect(canvasElement.querySelectorAll("[data-haptic]")).toHaveLength(0);

    // Android: each tap vibrates, the segment already picked doesn't, and a save that lands later plays success.
    await userEvent.click(canvas.getByRole("radio", { name: "Android" }));
    await waitFor(() => expect(haptic()).toHaveTextContent("vibrate"));
    await userEvent.click(alerts());
    await userEvent.click(canvas.getByRole("button", { name: "Bold" }));
    await userEvent.click(canvas.getByRole("radio", { name: "List" }));
    await userEvent.click(canvas.getByRole("radio", { name: "Board" }));
    await expect(vibrations).toHaveTextContent("10, 10, 10");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(vibrations).toHaveTextContent("10, 10, 10, 15, 15/60/25"));

    // The app's off switch.
    await userEvent.click(canvas.getByRole("switch", { name: "Haptics in this app" }));
    await waitFor(() => expect(haptic()).toHaveTextContent("none"));
    await userEvent.click(alerts());
    await expect(vibrations).toHaveTextContent("10, 10, 10, 15, 15/60/25");
    await userEvent.click(canvas.getByRole("switch", { name: "Haptics in this app" }));

    // iPhone: a finger lands on the overlay, which flips its hidden switch (Safari's tick) and presses the control once.
    await userEvent.click(canvas.getByRole("radio", { name: "iPhone" }));
    await waitFor(() => expect(haptic()).toHaveTextContent("tick"));
    const checked = alerts().getAttribute("aria-checked") === "true";
    const overlay = label(alerts());
    await expect(overlay).not.toBeNull();
    await userEvent.pointer({ keys: "[TouchA]", target: overlay as HTMLLabelElement });
    await expect(alerts()).toHaveAttribute("aria-checked", String(!checked));
    await expect(overlay?.querySelector("input")).toBeChecked();
    // Still one switch to a screen reader, and the overlay is out of the tab order.
    await expect(canvas.getAllByRole("switch", { name: "Alerts" })).toHaveLength(1);
    await expect(overlay?.querySelector("input")).toHaveAttribute("tabindex", "-1");
  },
};

function Invoice() {
  const [tapped, setTapped] = useState("nothing");
  return (
    <div className="flex max-w-sm flex-col gap-3">
      {/* biome-ignore lint/a11y/useSemanticElements: a clickable card with its own button, as an app might make */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setTapped("Invoice")}
        onKeyDown={(event) => event.key === "Enter" && setTapped("Invoice")}
        className="relative flex items-center justify-between gap-4 rounded-lg border p-4"
      >
        <span className="text-sm">Invoice 2026-114</span>
        <Button
          size="sm"
          variant="outline"
          onClick={(event) => {
            event.stopPropagation();
            setTapped("Archive");
          }}
        >
          Archive
        </Button>
        <Haptic />
      </div>
      <p className="text-sm text-muted-foreground">
        Tapped: <output aria-label="Tapped">{tapped}</output>
      </p>
    </div>
  );
}

// A card with its own button: on an iPhone the overlay would cover Archive and press the card, so the card has none
// (and no tick), and a finger on Archive is Archive's.
export const AroundAnotherControl: Story = {
  render: () => <Invoice />,
  beforeEach: () => pretendHapticDevice("iphone").undo,
  parameters: {
    a11y: {
      config: {
        // The card is a control holding a control, which is the case this story is about.
        rules: [{ id: "nested-interactive", enabled: false }],
      },
    },
  },
  play: async ({ canvas }) => {
    const card = canvas.getByRole("button", { name: "Invoice 2026-114 Archive" });
    const archive = canvas.getByRole("button", { name: "Archive" });
    await expect(label(card)).not.toBeVisible();
    // Chromium's own hit test, as a finger's: the middle of Archive is Archive.
    const box = archive.getBoundingClientRect();
    await expect(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)).toBe(archive);
    await userEvent.pointer({ keys: "[TouchA]", target: archive });
    await expect(canvas.getByRole("status", { name: "Tapped" })).toHaveTextContent("Archive");
    await userEvent.pointer({ keys: "[TouchA]", target: canvas.getByText("Invoice 2026-114") });
    await expect(canvas.getByRole("status", { name: "Tapped" })).toHaveTextContent("Invoice");
  },
};
