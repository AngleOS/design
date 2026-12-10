// design#147's written result: what was measured, in which engines, and what to do with each feature. The numbers
// come from measure-bundles.mjs and probe-engines.mjs in this folder; support versions from @mdn/browser-compat-data
// 8.1.12 and web-features 3.49.0.
import { useEffect } from "react";
import { DataTable, DocPage, DocSection, RuleCard } from "../doc-page.js";
import { Button } from "../../src/components/button.js";
import { Toaster, toast } from "../../src/components/sonner.js";
import { clearLabToasts, LabToaster, labToast } from "./css-toaster.js";
import { LabTooltip } from "./lab-tooltip.js";

const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`;

// measure-bundles.mjs, 2026-12-10: Vite, minified, React and React DOM external.
const bundles: [string, number, number, number][] = [
  ["cn (clsx + tailwind-merge), in every app", 29661, 9213, 0],
  ["Tooltip (Radix)", 87189, 29149, 0],
  ["CSS tooltip", 1496, 765, 409],
  ["CSS tooltip, Radix where unsupported", 88231, 29652, 409],
  ["Popover + DropdownMenu (Radix)", 115484, 37764, 0],
  ["Popover + DropdownMenu + Tooltip (Radix)", 125029, 40296, 0],
  ["Toaster + toast (sonner)", 39187, 11487, 0],
  ["CSS toaster + toast", 1616, 862, 480],
];

// probe-engines.mjs, 2026-12-10, against this Storybook's static build.
const engines = [
  ["The 6 stories' play tests", "Pass", "Pass", "Pass"],
  ["Tab opens the tooltip, Escape closes it, focus stays on the trigger", "Yes", "Yes", "Yes"],
  ['The same with popover="manual" (Safari before 27.3)', "Yes", "Yes", "Yes"],
  ["Tooltip after a tap on a 390 × 844 touch screen", "None", "None", "None"],
  ["Toast's top edge on that screen", "72 px", "72 px", "72 px"],
  ["Tooltip once its trigger scrolls out of its box", "Hidden", "Still painted", "Hidden"],
];

const support = [
  ["Popover API", "116", "125", "17 (iOS 18.3)", "Baseline 2025-01-27"],
  [<code key="c">popover="hint"</code>, "151", "153", "27.3", "No"],
  ["Anchor positioning", "125–129", "147", "26", "No: position-anchor is complete in 151, 151 and 27"],
  [<code key="c">@starting-style</code>, "117", "129", "17.5", "Baseline 2024-08-06"],
  [<code key="c">transition-behavior: allow-discrete</code>, "117", "129", "17.4", "Baseline 2024-08-06"],
  [<code key="c">overlay</code>, "117", "No", "No", "No"],
  ["Anchored container queries", "143", "No", "No", "No"],
  [<code key="c">appearance: base-select</code>, "135", "Behind a flag (149)", "27", "No"],
  [<code key="c">interpolate-size</code>, "129", "No", "No", "No"],
];

const deviceChecks = [
  [
    "iPhone Safari 27",
    "Tapping a trigger opens no tooltip. A toast sits below the top bar, clear of the notch, and stays above an open menu. VoiceOver reads each toast once.",
  ],
  [
    "iPhone Safari 26",
    'No popover="hint": the tooltip runs as a manual popover, and Escape on a hardware keyboard still closes it.',
  ],
  [
    "Android Chrome",
    "The same tooltip and toast checks. TalkBack reads each toast once. The Undo button is 44 px tall or more.",
  ],
];

export function CssOverlaysFindings() {
  useEffect(() => clearLabToasts, []);
  return (
    <DocPage
      eyebrow="Labs"
      title="CSS-first overlays"
      summary="Can Tooltip and toasts run on the Popover API, CSS anchor positioning and @starting-style in place of Radix Tooltip and sonner? Measured on 2026-12-10 with the two prototypes on this page, in Chromium 159, Firefox 159 and WebKit 27.2. Nothing here ships in @angleos/ui."
    >
      <DocSection title="Recommendation">
        <div className="grid gap-4 md:grid-cols-2">
          <RuleCard title="Tooltip: keep Radix for now">
            The CSS tooltip saves 2.5 KB gzip at most: an app that already uses Popover or DropdownMenu ships Radix's
            positioning code, and Tooltip adds 2.5 KB to it (40.3 KB against 37.8 KB). With a Radix fallback for older
            browsers it weighs more than Radix alone. Firefox 159 keeps painting it after its trigger scrolls out of
            view, where Radix closes it. It has no arrow: Lightning CSS 1.33, which Vite and Tailwind minify with, can't
            parse the anchored container query that would flip one. In its favour, it opens above a native popover or
            dialog, where Radix's opens underneath. Look again when Firefox and Lightning CSS catch up.
          </RuleCard>
          <RuleCard title="Toasts: adopt, in their own issue">
            sonner is 11.5 KB gzip of JavaScript; the prototype is 0.9 KB of JavaScript and 0.5 KB of CSS. It writes no
            &lt;style&gt; element at runtime, so it works under a Content-Security-Policy without 'unsafe-inline' styles
            (CopyButton shows no toast for that reason). It opens above dialogs and menus in the top layer. Still to
            build: swipe to dismiss, the stacked deck, promise toasts, the Alt+T shortcut, and success and error types.
            Ship it after the phone checks below.
          </RuleCard>
          <RuleCard title="NativeSelect: no base-select">
            <code>appearance: base-select</code> is in Chrome 135 and Safari 27, and behind a flag in Firefox. On a
            phone it replaces the system picker, the reason to use a native &lt;select&gt;. If a styled picker is wanted
            on desktop, add it under <code>(pointer: fine)</code> only, so phones keep their own.
          </RuleCard>
          <RuleCard title="interpolate-size: no">
            Only Chrome has it, from 129. Collapsible already animates its height from Radix's{" "}
            <code>--radix-collapsible-content-height</code>.
          </RuleCard>
        </div>
      </DocSection>

      <DocSection
        title="Try them"
        description="Hover or Tab to the first button. The toasts appear bottom right, or at the top on a phone."
      >
        {/* Out of the column's flow: sonner's region is an in-flow element that would take a gap. */}
        <div className="absolute">
          <LabToaster />
          <Toaster />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LabTooltip content="Saved 2 minutes ago">
            <Button variant="outline">CSS tooltip</Button>
          </LabTooltip>
          <LabTooltip content="Saved 2 minutes ago" mode="radix">
            <Button variant="outline">Radix tooltip</Button>
          </LabTooltip>
          <Button
            variant="outline"
            onClick={() =>
              labToast("Moved 3 files to Archive", {
                action: { label: "Undo", onClick: () => {} },
              })
            }
          >
            CSS toast
          </Button>
          <Button variant="outline" onClick={() => toast("Moved 3 files to Archive")}>
            sonner toast
          </Button>
        </div>
      </DocSection>

      <DocSection
        title="Bundle size"
        description="What each adds to an app's JavaScript and CSS, built with Vite and minified, with React external."
      >
        <DataTable
          headers={["Bundle", "JS minified", "JS gzip", "CSS gzip"]}
          rows={bundles.map(([name, min, gzip, css]) => [name, kb(min), kb(gzip), css ? kb(css) : "None"])}
        />
      </DocSection>

      <DocSection
        title="Engines"
        description="WebKit 27.2 is Playwright's Linux build, so Apple's Safari on a Mac or iPhone still needs its own check."
      >
        <DataTable headers={["Check", "Chromium 159", "Firefox 159", "WebKit 27.2"]} rows={engines} />
      </DocSection>

      <DocSection
        title="Browser support"
        description="The first version with each feature, from MDN's browser-compat-data 8.1.12 and web-features 3.49.0."
      >
        <DataTable headers={["Feature", "Chrome", "Firefox", "Safari", "Baseline"]} rows={support} />
      </DocSection>

      <DocSection title="Phone checks" description="Tracked in angle-ai#6390, on real devices.">
        <DataTable headers={["Device", "Check"]} rows={deviceChecks} />
      </DocSection>
    </DocPage>
  );
}
