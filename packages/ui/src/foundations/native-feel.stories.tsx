import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Label } from "../components/label.js";
import { Switch } from "../components/switch.js";

const layers = [
  [
    <code key="c">touch-action: manipulation</code>,
    "Default",
    "Links, buttons, fields and ARIA controls take a quick second tap as a tap, not as double-tap zoom. Panning and pinch zoom are untouched.",
  ],
  [<code key="c">-webkit-tap-highlight-color</code>, "Default", "Tailwind's preflight clears iOS's grey tap flash on <html>."],
  [<code key="c">--control</code>, "Default", "Controls in a row grow from 32 px to 44 px under pointer: coarse."],
  [
    "Hover and press",
    "Default",
    "Tailwind v4's hover: applies only where (hover: hover), so a tap never leaves a stuck hover. Button presses down 1 px. On touch every control shrinks to 97% and every row takes its hover colour (Foundations/Motion); data-press=\"off\" turns that off.",
  ],
  [
    <code key="c">--safe-*, p-safe-*, px-safe-*</code>,
    "Default",
    "Padding at least the notch, rounded corners and home indicator's inset.",
  ],
  [
    "Reduced motion",
    "Default",
    "Under prefers-reduced-motion: reduce, every animation and transition runs in 0.01 ms.",
  ],
  [
    <code key="c">overscroll-behavior: none</code>,
    "App shell",
    "On <html> and <body>: the page doesn't rubber-band, Chrome's pull-to-refresh is off, and Chrome's sideways swipe doesn't go back a page.",
  ],
  [
    <code key="c">user-select: none</code>,
    "App shell",
    "Long-pressing or dragging across chrome selects nothing and opens no iOS link callout.",
  ],
  [
    "Fields in chrome",
    "App shell",
    "Inputs, textareas and contenteditable stay selectable, with a --primary caret.",
  ],
];

const chrome = [
  ["<nav>, role=navigation", "Navigation bars and the links in them"],
  ["role=tablist, toolbar, menubar, menu", "Tabs, tool bars and menus"],
  ["<button>", "Every button label"],
  ['data-slot="sidebar-header", "sidebar-footer", "sidebar-group-label"', "The Sidebar's fixed parts"],
  ["data-chrome", "Anything else an app marks: a chat's top bar, an editor's toolbar"],
];

const heights = [
  [
    <code key="c">h-dvh, min-h-dvh</code>,
    "An app shell's frame. It follows Safari's toolbar as it shows and hides, so the bottom bar stays on screen. Page uses min-h-dvh.",
  ],
  [
    <code key="c">min-h-svh</code>,
    "A first screen that must not resize while the page scrolls (a hero). It is the height with every toolbar showing.",
  ],
  [
    <code key="c">h-lvh</code>,
    "A fixed backdrop that must still cover the screen once the toolbars hide.",
  ],
  [
    <code key="c">var(--visible-height, 100dvh)</code>,
    "Above the software keyboard: iOS keeps 100dvh at full height while the keyboard is open. VisibleViewport sets it.",
  ],
];

const deviceChecks = [
  [
    "iPhone Safari, a content page",
    "Text and links select on a long press, the page bounces at its ends, pull-to-refresh works, the edge swipe goes back.",
  ],
  [
    "iPhone Safari and the Home Screen app, with data-app-shell",
    "Long-pressing a tab, a button or the sidebar header selects nothing; message text and fields still select; the page doesn't bounce or refresh when pulled at the top.",
  ],
  [
    "Android Chrome, with data-app-shell",
    "Pulling down at the top doesn't refresh; chrome doesn't select; fields and content do.",
  ],
  [
    "iPhone Safari and the Home Screen app, a chat with the Sidebar",
    "With a page to go back to, a swipe from the very edge goes back and the sidebar never shows; one that starts 24 to 48 px in opens it. On a page opened fresh, the edge opens it.",
  ],
  [
    'iPhone Safari, the Home Screen app and Android Chrome, Sidebar swipe="anywhere"',
    "A level pan to the right on a message opens the sidebar, even with a page to go back to; scrolling the list, a pan on a code block, a table or a field, a long press, and a pan with text selected don't.",
  ],
  ["Any phone, either layer", "Tapping a button twice quickly runs it twice and never zooms; pinch zoom still works."],
  [
    "iPhone, iOS 26.5 or later, Components/Haptic",
    "Tapping the Switch, the Toggle, another segment and Save ticks once each and toggles once; a swipe that starts on one scrolls the page; with Haptics in this app off, nothing ticks.",
  ],
  [
    "Android Chrome, Components/Haptic",
    "The same taps vibrate, and a double pulse follows Save 0.3 s later; a desktop never vibrates.",
  ],
];

const haptics = [
  [
    <code key="c">{"<Switch /> / <Checkbox />"}</code>,
    "Selection controls (Switch, Toggle, ToggleGroup, SegmentedControl, Checkbox, RadioGroupItem, TabsTrigger) and sheet detents play by default; haptics={false} turns one off.",
  ],
  [
    <code key="c">{"<Button haptics />"}</code>,
    "Buttons, IconAction, menu items and rows stay off by default; haptics turns one on (a primary Send or Confirm).",
  ],
  [
    <code key="c">{"<Haptic />"}</code>,
    "Last inside any other positioned button, link or ARIA control: a tap on it gets a haptic. A nested control is lifted above the overlay and ticks with its own.",
  ],
  [
    <code key="c">useHaptics().play(effect)</code>,
    "selection, light, success or error after the tap, when a save comes back. Android only.",
  ],
  [
    <code key="c">{"<HapticsProvider level=\"…\">"}</code>,
    '"selection" (default), "all" (adds buttons, icon actions, menu items and rows), or "off" (and enabled={false}). prefers-reduced-motion turns haptics off everywhere.',
  ],
];

/** What the browser computed for each specimen part, the same values the play reads. */
function computed(el: Element | null, property: string): string {
  return el ? getComputedStyle(el).getPropertyValue(property) || "–" : "–";
}

function ShellSpecimen() {
  const [on, setOn] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const [readout, setReadout] = useState<string[][]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (on) root.setAttribute("data-app-shell", "");
    else root.removeAttribute("data-app-shell");
    const part = (selector: string) => frame.current?.querySelector(selector) ?? null;
    const select = (el: Element | null) =>
      computed(el, "user-select") === "–" ? computed(el, "-webkit-user-select") : computed(el, "user-select");
    setReadout([
      ["<html>", "overscroll-behavior-y", computed(root, "overscroll-behavior-y")],
      ["The top bar (data-chrome)", "user-select", select(part("[data-chrome]"))],
      ["The search field in it", "user-select", select(part("input"))],
      ["The tabs (nav)", "user-select", select(part("nav"))],
      ["The message", "user-select", select(part("p"))],
    ]);
  }, [on]);
  useEffect(() => () => document.documentElement.removeAttribute("data-app-shell"), []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Switch id="native-feel-shell" checked={on} onCheckedChange={setOn} />
        <Label htmlFor="native-feel-shell">data-app-shell on this page's &lt;html&gt;</Label>
      </div>
      <div ref={frame} data-testid="shell-specimen" className="overflow-hidden rounded-lg border border-border bg-card">
        <div data-chrome className="flex items-center gap-3 border-b border-border px-4 py-2">
          <span className="text-sm font-medium text-card-foreground">Site survey</span>
          <input
            type="search"
            aria-label="Search messages"
            defaultValue="Thursday"
            className="h-(--control) min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-base text-foreground sm:text-sm"
          />
        </div>
        <nav aria-label="Specimen tabs" className="flex gap-4 border-b border-border px-4 py-2 text-sm">
          <a href="#native-feel-messages" className="font-medium text-foreground underline underline-offset-4">
            Messages
          </a>
          <a href="#native-feel-files" className="text-muted-foreground">
            Files
          </a>
        </nav>
        <p className="px-4 py-3 text-sm text-card-foreground">
          The survey is booked for Thursday at 09:00, gate B. Reply here if the time doesn't work, or open the{" "}
          <a href="#native-feel-map" className="text-primary underline underline-offset-4">
            site map
          </a>
          .
        </p>
      </div>
      <DataTable headers={["Part", "Property", "Computed"]} rows={readout} />
    </div>
  );
}

function NativeFeelGuidelines() {
  return (
    <DocPage
      title="Native feel"
      summary="Two layers make a web UI behave like an app on a phone. styles.css gives every page the default layer, which leaves selection, scrolling and overscroll alone. An app opts into the app-shell layer with one attribute on <html>."
    >
      <DocSection
        title="The two layers"
        description="A content site (marketing, docs, a blog) keeps text selection, overscroll bounce, pull-to-refresh and the browser's back swipe, so it takes the default layer alone."
      >
        <DataTable headers={["Rule", "Layer", "What it does"]} rows={layers} />
      </DocSection>

      <DocSection
        title="Opt in to the app shell"
        description={'Set data-app-shell on <html> in an app people install or work in all day: a chat, an inbox, an editor. Leave it off a page people read. data-app-shell="false" turns it off again.'}
      >
        <CodeSnippet
          label="app/layout.tsx (Next.js); in Astro or plain HTML, the same attribute"
          code={`<html lang="en" data-app-shell>
  <body>{children}</body>
</html>`}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Scroll inside the shell">
            The page itself no longer bounces, so a long list scrolls in its own container with overscroll-contain
            (Sheet, SidebarContent and Dialog already do). On iOS 16 to 26, overscroll-behavior has no effect on a
            container that doesn't overflow.
          </RuleCard>
          <RuleCard title="Keep the edge swipe">
            iOS's swipe from the left edge is the system's, and the app-shell layer doesn't take it. useSidebarSwipe
            opens the Sidebar from the edge, or from 24 to 48 px in when iOS has a page to go back to, and Sidebar's
            swipe="anywhere" from anywhere in the main column too.
          </RuleCard>
        </div>
      </DocSection>

      <DocSection
        title="What counts as chrome"
        description={'Under the app shell these select nothing and open no callout. Fields inside them opt back in. Mark an app\'s own bars with data-chrome; data-chrome="false" unmarks one.'}
      >
        <DataTable headers={["Selector", "Covers"]} rows={chrome} />
        <CodeSnippet
          code={`<header data-chrome className="…">
  <h1>{conversation.title}</h1>
  <IconAction label="Share" …>…</IconAction>
</header>`}
        />
        <DoDont
          doContent="Mark bars, tab strips and toolbars as chrome. Leave messages, documents and anything a user might copy as content, links included: a link in content keeps iOS's open-in-new-tab and copy-link callout."
          dontContent="Don't put user-select: none on <body> or a whole screen. A user who can't copy an order number or an error message has to retype it."
        />
      </DocSection>

      <DocSection
        title="Try it"
        description="Switch the app shell on, then long-press the top bar, the tabs and the message on a phone. The table shows what this browser computed."
      >
        <ShellSpecimen />
      </DocSection>

      <DocSection
        title="Haptics"
        description={
          'On by default for selection controls and sheet detents ("selection"); buttons, menu items and rows stay off unless asked for or under HapticsProvider level="all". Android Chrome vibrates through navigator.vibrate. iOS has no vibration API, so on an iPhone a transparent label over the control toggles a hidden switch input, which plays the system\'s tick (Safari 17.4 on). A tap from script doesn\'t tick since iOS 26.5, so iOS gets one tick per tap and nothing later.'
        }
      >
        <DataTable headers={["API", "Use"]} rows={haptics} />
        <DoDont
          doContent="Give a haptic to a tap that changes a setting or a choice: a switch, a segment, a save."
          dontContent="Don't put haptics on every button or link, or vibrate for something the user didn't do. A phone that buzzes on every tap gets its haptics turned off."
        />
      </DocSection>

      <DocSection
        title="Full-height regions"
        description="100vh (h-screen) on iOS is the height with the toolbars hidden, so a bottom bar sized to it sits under Safari's toolbar. Use the viewport unit that matches the job."
      >
        <DataTable headers={["Use", "For"]} rows={heights} />
      </DocSection>

      <DocSection
        title="Check on a device"
        description="Desktop browsers don't rubber-band, show callouts, pull to refresh, tick or vibrate. Before a release that changes either layer or haptics, check these on real phones."
      >
        <DataTable headers={["Device and page", "Expected"]} rows={deviceChecks} />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Native feel",
  component: NativeFeelGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof NativeFeelGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

const style = (el: Element, property: string) => getComputedStyle(el).getPropertyValue(property);

// The layers' computed styles in a real browser, both ways: the default layer leaves selection and overscroll alone,
// and the app shell changes them only while <html> has data-app-shell (and not ="false"). It puts <html> back.
export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const root = document.documentElement;
    const specimen = canvas.getByTestId("shell-specimen");
    const bar = specimen.querySelector("[data-chrome]")!;
    const field = canvas.getByRole("searchbox", { name: "Search messages" });
    const tabs = canvas.getByRole("navigation", { name: "Specimen tabs" });
    const tab = canvas.getByRole("link", { name: "Messages" });
    const message = specimen.querySelector("p")!;
    const contentLink = canvas.getByRole("link", { name: "site map" });

    // The default layer: controls lose double-tap zoom and nothing else; text still selects and the page overscrolls.
    await expect(root).not.toHaveAttribute("data-app-shell");
    await expect(style(tab, "touch-action")).toBe("manipulation");
    await expect(style(field, "touch-action")).toBe("manipulation");
    await expect(style(message, "touch-action")).toBe("auto");
    for (const el of [root, document.body]) await expect(style(el, "overscroll-behavior-y")).toBe("auto");
    for (const el of [bar, tabs, message, contentLink]) await expect(style(el, "user-select")).toBe("auto");
    // The theme's --primary, as the browser resolves a colour.
    const probe = document.createElement("span");
    probe.style.color = "var(--primary)";
    document.body.append(probe);
    const primary = style(probe, "color");
    probe.remove();
    await expect(style(field, "caret-color")).not.toBe(primary);

    await userEvent.click(canvas.getByRole("switch", { name: /data-app-shell/ }));
    await waitFor(() => expect(root).toHaveAttribute("data-app-shell"));
    for (const el of [root, document.body]) {
      await expect(style(el, "overscroll-behavior-x")).toBe("none");
      await expect(style(el, "overscroll-behavior-y")).toBe("none");
    }
    await expect(style(bar, "user-select")).toBe("none");
    await expect(style(tabs, "user-select")).toBe("none");
    await expect(style(field, "user-select")).toBe("text");
    await expect(style(field, "caret-color")).toBe(primary);
    await expect(style(message, "user-select")).toBe("auto");
    await expect(style(contentLink, "user-select")).toBe("auto");
    // The readout: <html>, the top bar and the tabs.
    await waitFor(() => expect(canvas.getAllByRole("cell", { name: "none" })).toHaveLength(3));

    root.setAttribute("data-app-shell", "false");
    await expect(style(root, "overscroll-behavior-y")).toBe("auto");
    await expect(style(tabs, "user-select")).toBe("auto");
    root.setAttribute("data-app-shell", "");
    await expect(style(tabs, "user-select")).toBe("none");

    await userEvent.click(canvas.getByRole("switch", { name: /data-app-shell/ }));
    await waitFor(() => expect(root).not.toHaveAttribute("data-app-shell"));
    await expect(style(tabs, "user-select")).toBe("auto");
  },
};
