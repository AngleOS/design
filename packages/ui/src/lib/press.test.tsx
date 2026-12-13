// Every pressable ui component takes the one press treatment (src/lib/press.ts, design#139): the gallery below renders
// each, and every button, link, menu item, tab, switch, checkbox, radio and option in it has to carry pressControl or
// pressRow. The source scan fails on a component file with something pressable in it that is neither in the gallery
// nor exempt with a reason, so a new pressable component can't skip it.
import { render } from "@testing-library/react";
import { FileText, Search, Wrench } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { pretendHapticDevice } from "../../.storybook/haptic-device.js";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentTitle,
  AttachmentTrigger,
} from "../ai/attachment.js";
import { Bubble, BubbleContent } from "../ai/bubble.js";
import {
  InlineCitationCard,
  InlineCitationCardTrigger,
  InlineCitationLink,
  InlineCitationPageCard,
} from "../ai/inline-citation.js";
import { Plan, PlanTrigger } from "../ai/plan.js";
import { Reasoning, ReasoningTrigger } from "../ai/reasoning.js";
import { Source, Sources, SourcesContent, SourcesTrigger } from "../ai/sources.js";
import { Task, TaskItem } from "../ai/task.js";
import { ToolCall, ToolCallHeader } from "../ai/tool-call.js";
import { HapticsProvider } from "../hooks/use-haptics.js";
import { Badge } from "../components/badge.js";
import { BottomSheetRow } from "../components/bottom-sheet.js";
import { Button } from "../components/button.js";
import { Checkbox } from "../components/checkbox.js";
import { ColorSchemeToggle } from "../components/color-scheme-toggle.js";
import { Command, CommandGroup, CommandItem, CommandList } from "../components/command.js";
import { CopyButton } from "../components/copy-button.js";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../components/dropdown-menu.js";
import { Field, FieldLabel } from "../components/field.js";
import { IconAction } from "../components/icon-action.js";
import { Item, ItemContent, ItemTitle } from "../components/item.js";
import { BackLink } from "../components/page-header.js";
import { RadioGroup, RadioGroupItem } from "../components/radio-group.js";
import { SectionNav } from "../components/section-nav.js";
import { SegmentedControl } from "../components/segmented-control.js";
import { ShellProvider } from "../components/shell.js";
import {
  SidebarGroupAction,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuSubButton,
  SidebarProvider,
} from "../components/sidebar.js";
import { Switch } from "../components/switch.js";
import { Tabs, TabsList, TabsTrigger } from "../components/tabs.js";
import { Toggle } from "../components/toggle.js";
import { ToggleGroup, ToggleGroupItem } from "../components/toggle-group.js";
import { DocsCard } from "../docs/docs-card.js";
import { SiteHeader } from "../marketing/site-header.js";
import { pressControl, pressRow } from "./press.js";

const CONTROL = "press:scale-(--press-scale)";
const ROW = "press:delay-(--press-delay)";

// What a finger can press: the elements the sweep checks.
const PRESSABLE =
  "button, a[href], summary, [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=tab], [role=switch], [role=checkbox], [role=radio]";

// Pressable elements the gallery renders that take no press, and why.
const EXEMPT: [selector: string, reason: string][] = [
  ['[data-slot="site-header-nav"] a', "a text link in a row of text links: its colour is its hover, as for inline links"],
  ['[data-slot="site-header-brand"] a', "the brand mark's link, as a text link"],
  ['ol[aria-label="Sources"] a', "an inline text link in a sources list"],
];

// Pressable elements that intentionally carry no haptic even under HapticsProvider level="all", and why.
const HAPTIC_EXEMPT: [selector: string, reason: string][] = [
  ...EXEMPT,
  ['[data-slot="docs-card"]', "a content-site docs link (@angleos/ui/docs), kept free of client JS"],
  ['[data-slot="toggle-group-item"][aria-checked="true"]', "the already-picked segment stays silent"],
  ['nav[aria-label="Console"] a[aria-current="page"]', "the current section-nav page stays silent"],
];

// Selection controls in the gallery: on by default at level="selection" (unpicked items).
const SELECTION_SLOTS = new Set([
  "switch",
  "toggle",
  "toggle-group-item",
  "checkbox",
  "radio-group-item",
  "tabs-trigger",
]);

// The rendered element's press: its own, or the row's it belongs to. A link Item's press is on the Item, under the
// ItemTitle's link stretched over it; an AttachmentTrigger's press is on the Attachment under it.
function pressOf(el: Element): "control" | "row" | undefined {
  const host = el.matches('[data-slot="attachment-trigger"]')
    ? (el.closest('[data-slot="attachment"]') ?? el)
    : (el.closest('[data-slot="item"][data-link]') ?? el);
  const classes = host.getAttribute("class") ?? "";
  if (classes.includes(CONTROL)) return "control";
  if (classes.includes(ROW)) return "row";
  return undefined;
}

function Gallery() {
  return (
    <ShellProvider path="/console/keys">
      <SidebarProvider>
        <Button>Save</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
        <Button asChild>
          <a href="/docs">Docs</a>
        </Button>
        <IconAction label="Edit">✎</IconAction>
        <CopyButton text="npm i @angleos/ui" label="Copy command" />
        <ColorSchemeToggle />
        <BackLink href="/console" label="Console" />
        <Toggle aria-label="Bold">B</Toggle>
        <ToggleGroup type="single" aria-label="Align">
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
        </ToggleGroup>
        <SegmentedControl
          label="Show"
          value="all"
          onValueChange={() => {}}
          segments={[
            { value: "all", label: "All" },
            { value: "failed", label: "Failed" },
          ]}
        />
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">A</TabsTrigger>
            <TabsTrigger value="b">B</TabsTrigger>
          </TabsList>
        </Tabs>
        <Switch aria-label="Notifications" />
        <Checkbox aria-label="Remember me" />
        <RadioGroup aria-label="Plan">
          <RadioGroupItem value="free" aria-label="Free" />
        </RadioGroup>
        <Item href="/projects/rome">
          <ItemContent>
            <ItemTitle>Trip to Rome</ItemTitle>
          </ItemContent>
        </Item>
        <BottomSheetRow>Rename</BottomSheetRow>
        <Badge asChild>
          <a href="/changelog">New</a>
        </Badge>
        <Command>
          <CommandList>
            <CommandGroup>
              <CommandItem>Open file</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
        <SidebarMenuButton>Inbox</SidebarMenuButton>
        <SidebarMenuSubButton href="/inbox/starred">Starred</SidebarMenuSubButton>
        <SidebarMenuAction aria-label="More" />
        <SidebarGroupAction aria-label="Add project" />
        <SectionNav
          area="Console"
          groups={[
            {
              title: "Account",
              pages: [
                { href: "/console/keys", label: "Keys" },
                { href: "/console/billing", label: "Billing" },
              ],
            },
          ]}
          footer={{ href: "/help", label: "Help" }}
        />
        <DocsCard href="/docs/start" title="Start" description="Install and set up." />
        <SiteHeader
          brand="Acme"
          brandLabel="Acme home"
          links={[
            { href: "/pricing", label: "Pricing" },
            { href: "/blog", label: "Blog" },
          ]}
        />
        <DropdownMenu open modal={false}>
          <DropdownMenuTrigger asChild>
            <Button>Menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Rename</DropdownMenuItem>
            <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
            <DropdownMenuCheckboxItem checked>Pinned</DropdownMenuCheckboxItem>
            <DropdownMenuRadioGroup value="a">
              <DropdownMenuRadioItem value="a">Newest</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
        <Attachment>
          <AttachmentContent>
            <AttachmentTitle>notes.txt</AttachmentTitle>
          </AttachmentContent>
          <AttachmentTrigger aria-label="Open notes.txt" />
          <AttachmentActions>
            <AttachmentAction label="Remove notes.txt">×</AttachmentAction>
          </AttachmentActions>
        </Attachment>
        <Bubble>
          <BubbleContent asChild>
            <button type="button">Retry send</button>
          </BubbleContent>
        </Bubble>
        <Bubble variant="muted">
          <BubbleContent asChild>
            <a href="/threads/1">Open thread</a>
          </BubbleContent>
        </Bubble>
        <InlineCitationLink href="https://example.com" label="Source 1">
          example.com
        </InlineCitationLink>
        <InlineCitationPageCard
          href="https://example.com/guide"
          label="Source 2"
          site="example.com"
          title="Guide"
          snippet="Short summary."
        />
        <InlineCitationCard>
          <InlineCitationCardTrigger label="Source 3">notes.md</InlineCitationCardTrigger>
        </InlineCitationCard>
        <Plan open={false}>
          <PlanTrigger icon={FileText} title="Drafting plan" streaming={false} />
        </Plan>
        <Reasoning streaming={false} durationMs={1200}>
          <ReasoningTrigger />
        </Reasoning>
        <Sources defaultOpen>
          <SourcesTrigger count={1} />
          <SourcesContent>
            <Source href="https://example.com" title="Reference" />
          </SourcesContent>
        </Sources>
        <Task icon={Search} title="Searched codebase">
          <TaskItem>Found 3 matches</TaskItem>
        </Task>
        <ToolCall>
          <ToolCallHeader icon={Wrench} title="Read file" state="done" />
        </ToolCall>
      </SidebarProvider>
    </ShellProvider>
  );
}

describe("the press treatment", () => {
  it("is on every pressable element of every pressable component", () => {
    render(<Gallery />);
    const exempt = EXEMPT.map(([selector]) => selector).join(", ");
    const pressables = [...document.body.querySelectorAll(PRESSABLE)].filter((el) => !el.matches(exempt));
    expect(pressables.length).toBeGreaterThan(40);
    const bare = pressables.filter((el) => !pressOf(el)).map((el) => el.outerHTML.slice(0, 160));
    expect(bare).toEqual([]);
  });

  it("shrinks a control and lights a row", () => {
    render(<Gallery />);
    const kind = (selector: string) => pressOf(document.querySelector(selector) as Element);
    for (const control of ["button", "toggle", "tabs-trigger", "switch", "checkbox", "radio-group-item"]) {
      expect(kind(`[data-slot="${control}"]`), control).toBe("control");
    }
    for (const row of ["dropdown-menu-item", "command-item", "sidebar-menu-button", "docs-card", "attachment-trigger", "bubble-content"]) {
      expect(kind(`[data-slot="${row}"]`), row).toBe("row");
    }
    expect(kind('[data-slot="attachment-action"]'), "attachment-action").toBe("control");
    const collapsibles = [...document.querySelectorAll('[data-slot="collapsible-trigger"]')];
    expect(collapsibles.length).toBe(5);
    expect(collapsibles.every((el) => pressOf(el) === "row")).toBe(true);
    expect(pressOf(document.querySelector("[data-citation]") as Element)).toBe("row");
    // A bottom sheet's row is a ghost Button that lights rather than shrinks.
    const sheetRow = document.querySelector('[data-slot="button"].h-11') as Element;
    expect(pressOf(sheetRow)).toBe("row");
    expect(sheetRow.className).toContain("press:scale-100");
    expect(sheetRow.className).not.toContain(CONTROL);
  });

  it("lights a choice card, a label around a field", () => {
    render(
      <FieldLabel>
        <Field orientation="horizontal">
          <Checkbox aria-label="Email me" />
        </Field>
      </FieldLabel>,
    );
    expect(document.querySelector('[data-slot="field-label"]')?.className).toContain(ROW);
  });

  it("presses only on touch, and lets go over --duration-fast", () => {
    for (const press of [pressControl, pressRow]) {
      const variants = press.split(" ").filter((c) => c.includes(":"));
      expect(variants.every((c) => c.startsWith("press:") || c.startsWith("pointer-coarse:"))).toBe(true);
      expect(press).toContain("duration-(--duration-fast)");
      expect(press).toContain("press:duration-0");
      expect(press).not.toMatch(/\btransition-all\b|width|height|padding|margin|\btop\b|\bleft\b/);
    }
  });
});

describe("the press treatment and haptics stay in step", () => {
  let undo: (() => void) | undefined;
  afterEach(() => {
    undo?.();
    undo = undefined;
  });

  const hasHaptic = (el: Element) => el.querySelector(":scope > [data-haptic]") !== null;
  const isSelection = (el: Element) => {
    const slot = el.getAttribute("data-slot") ?? "";
    if (!SELECTION_SLOTS.has(slot)) return false;
    // The already-picked SegmentedControl segment stays silent.
    if (slot === "toggle-group-item" && el.getAttribute("aria-checked") === "true") return false;
    return true;
  };

  for (const device of ["iphone", "android"] as const) {
    it(`matches every pressable element in the gallery on ${device} across selection, all, and off`, () => {
      undo = pretendHapticDevice(device).undo;
      const exempt = HAPTIC_EXEMPT.map(([selector]) => selector).join(", ");

      // Default (no provider, level="selection"): selection controls only.
      const { rerender } = render(<Gallery />);
      const defaultPressables = [...document.body.querySelectorAll(PRESSABLE)].filter((el) => !el.matches(exempt));
      expect(defaultPressables.filter((el) => isSelection(el) && !hasHaptic(el)).map((el) => el.outerHTML.slice(0, 120))).toEqual([]);
      expect(defaultPressables.filter((el) => !isSelection(el) && hasHaptic(el)).map((el) => el.outerHTML.slice(0, 120))).toEqual([]);
      expect(defaultPressables.filter(isSelection).length).toBeGreaterThanOrEqual(8);

      // level="all": every pressable element in the gallery (bar explicit exemptions) gets a haptic.
      rerender(
        <HapticsProvider level="all">
          <Gallery />
        </HapticsProvider>,
      );
      const allPressables = [...document.body.querySelectorAll(PRESSABLE)].filter((el) => !el.matches(exempt));
      expect(allPressables.filter((el) => !hasHaptic(el)).map((el) => el.outerHTML.slice(0, 120))).toEqual([]);

      // level="off": nothing gets a haptic.
      rerender(
        <HapticsProvider level="off">
          <Gallery />
        </HapticsProvider>,
      );
      expect(document.body.querySelectorAll("[data-haptic]")).toHaveLength(0);
    });
  }
});

// Every component file with something pressable in it (a button, link, summary, Radix item or trigger, a Button it
// renders, or an asChild Comp), and where its press comes from.
const sources = import.meta.glob<string>(
  ["../components/*.tsx", "../marketing/*.tsx", "../docs/*.tsx", "../ai/*.tsx", "!../**/*.test.tsx", "!../**/*.stories.tsx"],
  { query: "?raw", import: "default", eager: true },
);
const PRESSABLE_SOURCE =
  /<(button|a|Link|summary|Comp|Button|BottomSheetRow|IconAction|CopyButton|CollapsibleTrigger|AttachmentTrigger)\b|Primitive\.(Trigger|CollapsibleTrigger|Item|CheckboxItem|RadioItem|SubTrigger|Close|Action|Cancel)\b|(Switch|Checkbox|Toggle)Primitive\.Root\b/;

const COVERED: Record<string, string> = {
  "ai/active-tools.tsx": "its chips are Buttons",
  "ai/ai-composer.tsx": "its buttons are IconActions, and its attachment rows use AttachmentAction",
  "ai/ai-composer-plus.tsx": "its trigger is an IconAction and its items are DropdownMenuItems",
  "ai/attachment.tsx": "AttachmentTrigger lights the Attachment; AttachmentAction is an IconAction",
  "ai/bubble.tsx": "BubbleContent asChild lights as a row",
  "ai/confirmation.tsx": "ConfirmationAction is a Button",
  "ai/context.tsx": "its trigger is a Button",
  "ai/dictate-button.tsx": "DictateButton is a Button",
  "ai/inline-citation.tsx": "InlineCitationLink, InlineCitationPageCard and InlineCitationCardTrigger light as rows; Open page is a Button",
  "ai/message-scroller.tsx": "its jump-to-bottom control is a Button",
  "ai/model-picker.tsx": "its trigger is a Button and its choices are CommandItems",
  "ai/pasted-text.tsx": "its chips use AttachmentTrigger and AttachmentAction; its dialog actions are Buttons",
  "ai/plan.tsx": "PlanTrigger lights as a row",
  "ai/queue.tsx": "QueueAction is an IconAction",
  "ai/reasoning.tsx": "ReasoningTrigger lights as a row; Show full thinking is a Button",
  "ai/sources.tsx": "SourcesTrigger lights as a row; Source links are inline text links (exempt above)",
  "ai/suggestion.tsx": "Suggestion is a Button",
  "ai/task.tsx": "Task's CollapsibleTrigger lights as a row",
  "ai/tool-call.tsx": "ToolCallHeader lights as a row",
  "components/alert-dialog.tsx": "Action and Cancel are Buttons; the Trigger is unstyled",
  "components/badge.tsx": "the gallery's link badge",
  "components/bottom-sheet.tsx": "BottomSheetRow, and its close is a Button",
  "components/button.tsx": "Button",
  "components/checkbox.tsx": "Checkbox",
  "components/code-block.tsx": "its wrap, copy and unfold buttons are Buttons",
  "components/code-line.tsx": "its copy is a CopyButton",
  "components/color-scheme-toggle.tsx": "ColorSchemeToggle",
  "components/command.tsx": "CommandItem",
  "components/composer.tsx": "ComposerSubmit is a Button",
  "components/copy-button.tsx": "CopyButton",
  "components/dialog.tsx": "its close is a Button; the Trigger and Close are unstyled",
  "components/dropdown-menu.tsx": "every item and the sub-trigger; the Trigger is unstyled",
  "components/empty-state.tsx": "its action is a Button",
  "components/icon-action.tsx": "IconAction",
  "components/input-group.tsx": "InputGroupButton is a Button",
  "components/item.tsx": "a link Item",
  "components/page-header.tsx": "BackLink",
  "components/radio-group.tsx": "RadioGroupItem",
  "components/section-nav.tsx": "the rail's links and footer; the sheet's are BottomSheetRows",
  "components/sheet.tsx": "its close is a Button; the Trigger and Close are unstyled",
  "components/sidebar.tsx": "the menu and sub buttons and both actions; its trigger is a Button",
  "components/switch.tsx": "Switch",
  "components/tabs.tsx": "TabsTrigger",
  "components/toast.tsx": "its action, cancel and close are Buttons",
  "components/toggle-group.tsx": "ToggleGroupItem",
  "components/toggle.tsx": "Toggle",
  "docs/docs-card.tsx": "DocsCard",
  "marketing/site-header.tsx": "the menu's links and buttons; the bar's links are exempt above",
};
const EXEMPT_FILES: Record<string, string> = {
  "ai/streaming-markdown.tsx": "inline text links in rendered markdown",
  "components/alert.tsx": "an inline text link",
  "components/collapsible.tsx": "the Trigger is unstyled: it takes the element or classes the caller passes",
  "components/popover.tsx": "the Trigger is unstyled: it takes the element it wraps, usually a Button",
  "components/shell.tsx": "no element of its own; the link in its comment",
  "components/tooltip.tsx": "the Trigger is unstyled: it takes the element it wraps, usually a Button",
  "docs/link.tsx": "an inline text link",
  "docs/mdx.tsx": "inline text links",
  "marketing/faq-list.tsx": "a disclosure's summary with no fill to light; the answer opening under it is the feedback",
  "marketing/feature-grid.tsx": "an inline text link",
  "marketing/posts.tsx": "text links: a post's title, its feeds and its back link",
  "marketing/site-footer.tsx": "text links",
};

describe("every pressable component file", () => {
  it("is in the gallery or exempt with a reason", () => {
    const files = Object.entries(sources)
      .filter(([, source]) => PRESSABLE_SOURCE.test(source))
      .map(([file]) => file.replace("../", ""));
    expect(files.length).toBeGreaterThan(30);
    expect(files.filter((file) => !(file in COVERED) && !(file in EXEMPT_FILES))).toEqual([]);
    // And neither list names a file that has gone.
    expect([...Object.keys(COVERED), ...Object.keys(EXEMPT_FILES)].filter((file) => !files.includes(file))).toEqual(
      [],
    );
  });
});
