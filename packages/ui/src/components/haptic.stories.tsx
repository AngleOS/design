import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bold, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DataTable } from "../../.storybook/doc-page.js";
import { type HapticDevice, pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider, useHaptics } from "../hooks/use-haptics.js";
import { type HapticsLevel, hapticMode } from "../lib/haptics.js";
import { BottomSheet, BottomSheetRow } from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Checkbox } from "./checkbox.js";
import { Haptic } from "./haptic.js";
import { IconAction } from "./icon-action.js";
import { Item, ItemContent, ItemGroup, ItemTitle } from "./item.js";
import { Label } from "./label.js";
import { RadioGroup, RadioGroupItem } from "./radio-group.js";
import { SegmentedControl } from "./segmented-control.js";
import { Switch } from "./switch.js";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs.js";
import { Toggle } from "./toggle.js";

type Device = "browser" | HapticDevice;

function Controls() {
  const haptics = useHaptics();
  const [view, setView] = useState<"list" | "board" | "calendar">("list");
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex items-center gap-2">
        <Switch id="haptic-alerts" />
        <Label htmlFor="haptic-alerts">Alerts</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="haptic-digest" />
        <Label htmlFor="haptic-digest">Weekly digest</Label>
      </div>
      <Toggle variant="outline" aria-label="Bold">
        <Bold />
      </Toggle>
      <SegmentedControl
        label="View"
        value={view}
        onValueChange={setView}
        segments={[
          { value: "list", label: "List" },
          { value: "board", label: "Board" },
          { value: "calendar", label: "Calendar" },
        ]}
      />
      <div className="flex items-center gap-2">
        <Button variant="outline">Cancel</Button>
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
      </div>
      <p className="text-sm text-muted-foreground">
        Haptic: <output aria-label="Haptic">{haptics.mode ?? "none"}</output> · Level:{" "}
        <output aria-label="Level">{haptics.level}</output>
      </p>
    </div>
  );
}

function Specimen() {
  const [device, setDevice] = useState<Device>("browser");
  const [pretending, setPretending] = useState<Device>("browser");
  const [level, setLevel] = useState<HapticsLevel>("selection");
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
      <div className="flex flex-col items-start gap-3">
        <SegmentedControl
          label="Device"
          haptics={false}
          value={device}
          onValueChange={setDevice}
          segments={[
            { value: "browser", label: "This browser" },
            { value: "iphone", label: "iPhone" },
            { value: "android", label: "Android" },
          ]}
        />
        <SegmentedControl
          label="Haptics level"
          haptics={false}
          value={level}
          onValueChange={setLevel}
          segments={[
            { value: "selection", label: "Selection" },
            { value: "all", label: "All" },
            { value: "off", label: "Off" },
          ]}
        />
      </div>
      <HapticsProvider level={level}>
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
          'Selection controls (Switch, Toggle, ToggleGroup, SegmentedControl, Checkbox, RadioGroupItem, TabsTrigger) and sheet detents have haptics on by default; buttons, icon actions, menu items and rows stay off unless asked for with haptics or HapticsProvider level="all". HapticsProvider level="off" (or enabled={false}) turns everything off, and prefers-reduced-motion turns it off everywhere. Open this story on a phone, set Device to This browser, and tap.',
      },
    },
  },
} satisfies Meta<typeof Haptic>;
export default meta;
type Story = StoryObj<typeof meta>;

const label = (host: HTMLElement) => host.querySelector<HTMLLabelElement>(":scope > label[data-haptic=tick]");

// On an iPhone a Haptic is a <label> wrapping a hidden switch input (tabindex -1, aria-hidden) inside the control,
// which axe reads as a control in a control. Neither reaches the tab order or the accessibility tree, and it is the one
// structure a real tap ticks through (WebKit PR 65327).
const tickOverlay = { a11y: { config: { rules: [{ id: "nested-interactive", enabled: false }] } } };

// The stories below are for a finger: on a phone each is the phone's own, and anywhere else (the test's Chromium) it
// pretends to be an iPhone, and the play checks the page as a finger would meet it. The play only runs then.
let pretending = false;
function pretendIPhone() {
  if (hapticMode()) return;
  const pretend = pretendHapticDevice("iphone");
  pretending = true;
  return () => {
    pretend.undo();
    pretending = false;
  };
}

// Chromium's own hit test, as a finger's: what is under the middle of el.
function under(el: Element) {
  const box = el.getBoundingClientRect();
  return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
}

// A finger on at (the host, or text inside it) lands on the host's label, which flips its hidden switch: Safari's tick.
async function tap(host: HTMLElement, at: Element = host) {
  const overlay = label(host);
  await expect(overlay).toBeVisible();
  await expect(under(at)).toBe(overlay);
  const input = overlay?.querySelector("input") as HTMLInputElement;
  const was = input.checked;
  await userEvent.pointer({ keys: "[TouchA]", target: overlay as HTMLLabelElement });
  await expect(input.checked).toBe(!was);
}

// Chromium plays neither haptic, so the play pretends to be each phone (.storybook/haptic-device.ts) and checks what
// the page does: the iPhone's overlay takes a finger's tap and presses the control once, Android vibrates the
// effect's pattern, and the app's off switch silences both.
export const OnAPhone: Story = {
  render: () => <Specimen />,
  parameters: tickOverlay,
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

    // Android: selection controls vibrate by default; Cancel (a default Button) stays silent; Save (haptics) vibrates and plays success.
    await userEvent.click(canvas.getByRole("radio", { name: "Android" }));
    await waitFor(() => expect(haptic()).toHaveTextContent("vibrate"));
    await userEvent.click(alerts());
    await userEvent.click(canvas.getByRole("checkbox", { name: "Weekly digest" }));
    await userEvent.click(canvas.getByRole("button", { name: "Bold" }));
    await userEvent.click(canvas.getByRole("radio", { name: "List" }));
    await userEvent.click(canvas.getByRole("radio", { name: "Board" }));
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await expect(vibrations).toHaveTextContent("10, 10, 10, 10");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(vibrations).toHaveTextContent("10, 10, 10, 10, 15, 15/60/25"));

    // level="all" turns Cancel on too.
    await userEvent.click(canvas.getByRole("radio", { name: "All" }));
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await expect(vibrations).toHaveTextContent("10, 10, 10, 10, 15, 15/60/25, 15");

    // level="off" silences everything.
    await userEvent.click(canvas.getByRole("radio", { name: "Off" }));
    await waitFor(() => expect(haptic()).toHaveTextContent("none"));
    await userEvent.click(alerts());
    await expect(vibrations).toHaveTextContent("10, 10, 10, 10, 15, 15/60/25, 15");
    await userEvent.click(canvas.getByRole("radio", { name: "Selection" }));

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

function LevelBoard({ level }: { level: HapticsLevel }) {
  const [plan, setPlan] = useState("free");
  return (
    <HapticsProvider level={level}>
      <div className="flex max-w-sm flex-col items-start gap-4">
        <div className="flex items-center gap-2">
          <Switch id={`haptic-level-${level}-alerts`} />
          <Label htmlFor={`haptic-level-${level}-alerts`}>Alerts</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id={`haptic-level-${level}-quiet`} haptics={false} />
          <Label htmlFor={`haptic-level-${level}-quiet`}>Quiet switch (haptics off)</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id={`haptic-level-${level}-digest`} />
          <Label htmlFor={`haptic-level-${level}-digest`}>Weekly digest</Label>
        </div>
        <RadioGroup value={plan} onValueChange={setPlan} aria-label="Plan" className="flex gap-4">
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`haptic-level-${level}-free`} value="free" />
            <Label htmlFor={`haptic-level-${level}-free`}>Free</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`haptic-level-${level}-pro`} value="pro" />
            <Label htmlFor={`haptic-level-${level}-pro`}>Pro</Label>
          </div>
        </RadioGroup>
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Overview</TabsTrigger>
            <TabsTrigger value="b">Activity</TabsTrigger>
          </TabsList>
          <TabsContent value="a" className="text-xs text-muted-foreground">
            Overview panel
          </TabsContent>
          <TabsContent value="b" className="text-xs text-muted-foreground">
            Activity panel
          </TabsContent>
        </Tabs>
        <div className="flex items-center gap-2">
          <Button variant="outline">Cancel</Button>
          <Button haptics>Send</Button>
          <Button variant="ghost" haptics={false}>
            Skip
          </Button>
          <IconAction label="Edit">
            <Pencil />
          </IconAction>
        </div>
        <ItemGroup className="w-full">
          <Item href="#haptic-row">
            <ItemContent>
              <ItemTitle>Trip to Rome</ItemTitle>
            </ItemContent>
          </Item>
        </ItemGroup>
      </div>
    </HapticsProvider>
  );
}

// Default (and HapticsProvider level="selection"): selection controls tick by default, haptics={false} turns one off,
// buttons and rows stay silent unless a button passes haptics (Send).
export const LevelSelection: Story = {
  render: () => <LevelBoard level="selection" />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    await expect(label(canvas.getByRole("switch", { name: "Alerts" }))).not.toBeNull();
    await expect(label(canvas.getByRole("switch", { name: "Quiet switch (haptics off)" }))).toBeNull();
    await expect(label(canvas.getByRole("checkbox", { name: "Weekly digest" }))).not.toBeNull();
    await expect(label(canvas.getByRole("radio", { name: "Free" }))).toBeNull();
    await expect(label(canvas.getByRole("radio", { name: "Pro" }))).not.toBeNull();
    await expect(label(canvas.getByRole("tab", { name: "Activity" }))).not.toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Send" }))).not.toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Cancel" }))).toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Edit" }))).toBeNull();
    await expect(label(canvas.getByRole("link", { name: "Trip to Rome" }))).toBeNull();
  },
};

// HapticsProvider level="all": adds Button, IconAction, menu items and rows; haptics={false} still turns one off.
export const LevelAll: Story = {
  render: () => <LevelBoard level="all" />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    await expect(label(canvas.getByRole("switch", { name: "Alerts" }))).not.toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Cancel" }))).not.toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Send" }))).not.toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Skip" }))).toBeNull();
    await expect(label(canvas.getByRole("button", { name: "Edit" }))).not.toBeNull();
    await expect(label(canvas.getByRole("link", { name: "Trip to Rome" }))).not.toBeNull();
  },
};

// HapticsProvider level="off" (and enabled={false}): silences every control, even selection controls and Button haptics.
export const LevelOff: Story = {
  render: () => <LevelBoard level="off" />,
  beforeEach: pretendIPhone,
  play: async ({ canvasElement }) => {
    if (!pretending) return;
    await expect(canvasElement.querySelectorAll("[data-haptic]")).toHaveLength(0);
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
          haptics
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

// A card with its own button. The card's overlay covers the card, and Archive is lifted above it: a finger on the card
// ticks and opens the invoice, and a finger on Archive is Archive's, which ticks with its own.
export const AroundAnotherControl: Story = {
  render: () => <Invoice />,
  beforeEach: pretendIPhone,
  parameters: {
    a11y: {
      config: {
        // The card is a control holding a control, which is the case this story is about.
        rules: [{ id: "nested-interactive", enabled: false }],
      },
    },
  },
  play: async ({ canvas }) => {
    if (!pretending) return;
    const card = canvas.getByRole("button", { name: "Invoice 2026-114 Archive" });
    const archive = canvas.getByRole("button", { name: "Archive" });
    const tapped = canvas.getByRole("status", { name: "Tapped" });
    const cardSwitch = label(card)?.querySelector("input");

    await tap(card, canvas.getByText("Invoice 2026-114"));
    await expect(tapped).toHaveTextContent("Invoice");
    await expect(getComputedStyle(archive).zIndex).toBe("2");
    await tap(archive);
    await expect(tapped).toHaveTextContent("Archive");
    // The card's tick was the card's: Archive's tap didn't flip it.
    await expect(cardSwitch).toBeChecked();
  },
};

function Links() {
  const [opened, setOpened] = useState("nothing");
  const open = (name: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    setOpened(name);
  };
  return (
    <div className="flex max-w-sm flex-col items-start gap-3">
      <Button asChild haptics variant="outline">
        <a href="#haptic-settings" onClick={open("Settings")}>
          Settings
        </a>
      </Button>
      <a href="#haptic-north-pier" onClick={open("North pier")} className="relative block rounded-lg border p-4 text-sm">
        North pier, a walk from the ferry terminal
        <Haptic />
      </a>
      <p className="text-sm text-muted-foreground">
        Opened: <output aria-label="Opened">{opened}</output>
      </p>
    </div>
  );
}

// A link ticks and opens once. A tap with a keyboard's Cmd held goes through to the link, so it opens a new tab without
// a tick. On a phone a long press should still open the link's preview, as the label is inside the link: the device
// matrix (On each device) checks it.
export const OnALink: Story = {
  render: () => <Links />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    const opened = canvas.getByRole("status", { name: "Opened" });
    await tap(canvas.getByRole("link", { name: "Settings" }));
    await expect(opened).toHaveTextContent("Settings");
    const card = canvas.getByRole("link", { name: /North pier/ });
    await tap(card, canvas.getByText(/North pier/));
    await expect(opened).toHaveTextContent("North pier");
    // A tap with Cmd held takes the label out of the way until it lifts.
    const press = (type: string, target: Element) =>
      target.dispatchEvent(new PointerEvent(type, { pointerType: "touch", metaKey: true, bubbles: true }));
    press("pointerdown", label(card) as HTMLLabelElement);
    await expect(label(card)).toHaveStyle({ pointerEvents: "none" });
    await expect(under(card)).not.toBe(label(card));
    press("pointerup", card);
    await waitFor(() => expect(label(card)).not.toHaveStyle({ pointerEvents: "none" }));
  },
};

function Form() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(0);
  return (
    <form
      aria-label="Rename"
      className="flex max-w-sm flex-col items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setSaved((count) => count + 1);
        setSaving(false);
      }}
    >
      {/* Re-renders as the finger lands, as a button that shows it is pressed might. */}
      <Button type="submit" haptics onPointerDown={() => setSaving(true)}>
        {saving ? "Saving…" : "Save"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Submitted: <output aria-label="Submitted">{saved}</output>
      </p>
    </form>
  );
}

// A submit button ticks and submits its form once, though it re-renders while the finger is down.
export const InAForm: Story = {
  render: () => <Form />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    const save = canvas.getByRole("button", { name: "Save" });
    const overlay = label(save);
    await tap(save);
    await expect(canvas.getByRole("status", { name: "Submitted" })).toHaveTextContent("1");
    await expect(label(save)).toBe(overlay);
  },
};

function Lockable() {
  const [locked, setLocked] = useState(false);
  const [deleted, setDeleted] = useState(0);
  const [archived, setArchived] = useState(0);
  return (
    <div className="flex max-w-sm flex-col items-start gap-3">
      <div className="flex items-center gap-2">
        <Switch id="haptic-lock" checked={locked} onCheckedChange={setLocked} />
        <Label htmlFor="haptic-lock">Locked</Label>
      </div>
      <Button variant="destructive" haptics disabled={locked} onClick={() => setDeleted((count) => count + 1)}>
        Delete
      </Button>
      {/* Stays focusable while locked, as a disabled button would not: its click handler checks the lock itself. */}
      <Button
        variant="outline"
        haptics
        aria-disabled={locked}
        onClick={() => {
          if (!locked) setArchived((count) => count + 1);
        }}
      >
        Archive
      </Button>
      <p className="text-sm text-muted-foreground">
        Deleted: <output aria-label="Deleted">{deleted}</output>, archived: <output aria-label="Archived">{archived}</output>
      </p>
    </div>
  );
}

// A control disabled while it is on the page neither ticks nor acts, and ticks again once it is enabled. Archive is
// disabled with `aria-disabled`, which hides the tick the same way.
export const DisabledWhileMounted: Story = {
  render: () => <Lockable />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    const remove = canvas.getByRole("button", { name: "Delete" });
    const archive = canvas.getByRole("button", { name: "Archive" });
    const deleted = canvas.getByRole("status", { name: "Deleted" });
    const archived = canvas.getByRole("status", { name: "Archived" });
    await tap(remove);
    await expect(deleted).toHaveTextContent("1");
    await tap(archive);
    await expect(archived).toHaveTextContent("1");

    await userEvent.click(canvas.getByRole("switch", { name: "Locked" }));
    await expect(remove).toBeDisabled();
    await expect(label(remove)).not.toBeVisible();
    await expect(under(remove)).not.toBe(label(remove));
    await expect(archive).toHaveAttribute("aria-disabled", "true");
    await expect(label(archive)).not.toBeVisible();
    await expect(under(archive)).not.toBe(label(archive));
    await userEvent.click(archive);
    await expect(archived).toHaveTextContent("1");

    await userEvent.click(canvas.getByRole("switch", { name: "Locked" }));
    await expect(remove).toBeEnabled();
    await tap(remove);
    await expect(deleted).toHaveTextContent("2");
    await expect(label(archive)).toBeVisible();
    await tap(archive);
    await expect(archived).toHaveTextContent("2");
  },
};

function Share() {
  const [open, setOpen] = useState(false);
  const [shared, setShared] = useState("nothing");
  const share = (how: string) => () => {
    setShared(how);
    setOpen(false);
  };
  return (
    <div className="flex flex-col items-start gap-3">
      <BottomSheet open={open} onOpenChange={setOpen} title="Share" trigger={<Button haptics>Share</Button>}>
        <BottomSheetRow haptics onClick={share("Copy link")}>
          Copy link
        </BottomSheetRow>
        <BottomSheetRow haptics onClick={share("Email")}>
          Email
        </BottomSheetRow>
      </BottomSheet>
      <p className="text-sm text-muted-foreground">
        Shared: <output aria-label="Shared">{shared}</output>
      </p>
    </div>
  );
}

// A row in a sheet ticks as the sheet rises, while it is still moving: the label moves with the row.
export const InASheet: Story = {
  render: () => <Share />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas, canvasElement }) => {
    if (!pretending) return;
    // Found now, as the open sheet hides the page from the accessibility tree.
    const shared = canvas.getByRole("status", { name: "Shared" });
    await tap(canvas.getByRole("button", { name: "Share" }));
    const sheet = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "Share" });
    // Held three quarters of the way up, still moving.
    const rising = sheet.getAnimations();
    await expect(rising.length).toBeGreaterThan(0);
    for (const animation of rising) {
      animation.pause();
      animation.currentTime = Number(animation.effect?.getTiming().duration) * 0.75;
    }
    await tap(within(sheet).getByRole("button", { name: "Copy link" }));
    for (const animation of rising) animation.play();
    await expect(shared).toHaveTextContent("Copy link");
  },
};

function Inbox() {
  const [opened, setOpened] = useState("nothing");
  const subjects = ["Ferry times", "Invoice 2026-114", "North pier", "Tide tables", "Harbour dues", "Mooring", "Fuel"];
  return (
    <div className="flex max-w-sm flex-col gap-3">
      <div data-testid="inbox" className="flex h-48 flex-col overflow-y-auto overscroll-contain rounded-lg border p-1">
        <h3 className="sticky top-0 z-1 shrink-0 bg-background px-3 py-2 text-sm font-medium">Today</h3>
        {subjects.map((subject) => (
          <Button
            key={subject}
            variant="ghost"
            haptics
            className="h-11 shrink-0 justify-start"
            onClick={() => setOpened(subject)}
          >
            {subject}
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Opened: <output aria-label="Opened">{opened}</output>
      </p>
    </div>
  );
}

// A list of controls that scrolls. A swipe that starts on one scrolls the list, with no tick and no tap: the label is
// nothing to drag, and the browser cancels a tap that moves. A tap on one ticks. A row scrolled under the sticky
// heading (z-index 1) stays under it, label and all.
export const InAScrollingList: Story = {
  render: () => <Inbox />,
  beforeEach: pretendIPhone,
  parameters: tickOverlay,
  play: async ({ canvas }) => {
    if (!pretending) return;
    const row = canvas.getByRole("button", { name: "North pier" });
    // Nothing on the label or the list keeps a finger from panning (manipulation only drops double-tap zoom).
    const pans = ["auto", "manipulation"];
    await expect(pans).toContain(getComputedStyle(label(row) as HTMLLabelElement).touchAction);
    await expect(pans).toContain(getComputedStyle(canvas.getByTestId("inbox")).touchAction);
    await tap(row);
    await expect(canvas.getByRole("status", { name: "Opened" })).toHaveTextContent("North pier");

    const heading = canvas.getByRole("heading", { name: "Today" });
    canvas.getByTestId("inbox").scrollTop = 20;
    const box = heading.getBoundingClientRect();
    const stack = () => document.elementsFromPoint(box.x + box.width / 2, box.bottom - 4);
    // A row's label is there, under the heading.
    await waitFor(() => expect(stack().some((el) => el.matches("label[data-haptic]"))).toBe(true));
    await expect(stack()[0]).toBe(heading);
  },
};

// What each story does on each phone, expected from how each platform plays a haptic. On Android a tick is a short
// vibration. The real-device lane (angle-ai#6390) runs each row on the phones; a cell it finds silent where it should
// tick becomes "silent (bug)" until it is fixed.
const devices = ["iPhone Safari (iOS 26.x)", "iOS Home Screen app", "Android Chrome"] as const;
const matrix: [story: string, tap: string, cells: [string, string, string]][] = [
  ["On a phone", "Switch, Checkbox, Toggle, another segment, Save", ["ticks", "ticks", "ticks"]],
  ["On a phone", "The segment already picked, Cancel at Selection", ["silent (expected)", "silent (expected)", "silent (expected)"]],
  ["On a phone", "Cancel at All", ["ticks", "ticks", "ticks"]],
  ["On a phone", "Any control at Off", ["silent (expected)", "silent (expected)", "silent (expected)"]],
  [
    "On a phone",
    "Save's success, 300 ms later",
    ["silent (expected): no tap to tick", "silent (expected): no tap to tick", "ticks"],
  ],
  ["On a phone", "The first tap after the page loads", ["ticks", "ticks", "ticks"]],
  ["Level selection / all / off", "Selection controls, Button, IconAction, Item row", ["matches level", "matches level", "matches level"]],
  ["Around another control", "The card", ["ticks", "ticks", "ticks"]],
  ["Around another control", "Archive, inside the card", ["ticks", "ticks", "ticks"]],
  ["On a link", "Settings, the North pier card", ["ticks", "ticks", "ticks"]],
  [
    "On a link",
    "A long press on Settings",
    ["preview opens, silent (expected)", "preview opens, silent (expected)", "menu opens, silent (expected)"],
  ],
  ["In a form", "Save: submits once", ["ticks", "ticks", "ticks"]],
  ["Disabled while mounted", "Delete, locked", ["silent (expected)", "silent (expected)", "silent (expected)"]],
  ["Disabled while mounted", "Archive, locked", ["silent (expected)", "silent (expected)", "silent (expected)"]],
  ["Disabled while mounted", "Delete and Archive, unlocked again", ["ticks", "ticks", "ticks"]],
  ["In a sheet", "Copy link as the sheet rises", ["ticks", "ticks", "ticks"]],
  ["In a scrolling list", "A swipe that scrolls the list", ["silent (expected)", "silent (expected)", "silent (expected)"]],
  ["In a scrolling list", "A tap on a row", ["ticks", "ticks", "ticks"]],
];

export const OnEachDevice: Story = {
  render: () => (
    <div className="flex max-w-4xl flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        What each story should do on a phone. A real-device run confirms each cell; one that stays silent where it should
        tick is a bug. On Android a tick is a short vibration.
      </p>
      <DataTable
        headers={["Story", "Tap", ...devices]}
        rows={matrix.map(([story, what, cells]) => [story, what, ...cells])}
      />
    </div>
  ),
};
