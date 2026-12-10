import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";

// Served beside Storybook (.storybook/main.ts staticDirs), relative to iframe.html so it works under any base path.
const example = "examples/cross-document/index.html";

const navigations = [
  [
    "A link or router.push with pageTransitionTypes.forward",
    "Forward: the old page moves toward the start and fades out, the new one comes in from the end.",
  ],
  [
    "The app's own back button: a link to the parent with pageTransitionTypes.back",
    "Back: the same, mirrored.",
  ],
  [
    "The browser's back and forward buttons, iOS Safari's edge swipe, Android's back gesture",
    "No slide from ui. They arrive as popstate, which React and Next.js don't animate, so the browser's own gesture animation is the only one. router.back() is a popstate too.",
  ],
  [
    "A Navigation API router (navigation.addEventListener(\"navigate\"))",
    "pageTransitionDirection(event): forward for a push, back or forward for a traverse, null for a replace, a reload, or when hasUAVisualTransition says the browser already animated it.",
  ],
  ["Any other Transition: a filter, a tab, a Suspense reveal", "Nothing moves. PageTransition only answers its two types."],
];

const speculation = [
  [
    <code key="c">script-src 'self'</code>,
    "Blocked: Chrome logs that applying inline speculation rules violates the policy, and nothing is prefetched.",
  ],
  [<code key="c">script-src 'self' 'inline-speculation-rules'</code>, "Applied. Allows any inline rules, never script."],
  [<code key="c">script-src 'self' 'sha256-…'</code>, "Applied: the hash of the script element's text, as for an inline script."],
  [
    <code key="c">Speculation-Rules: "/speculation-rules.json"</code>,
    "Applied, even under script-src 'none'. Serve the file as application/speculationrules+json. Chrome 121; Safari 27.3 (beta).",
  ],
];

const deviceChecks = [
  [
    "iPhone Safari 18.2 or later, an app with PageTransition",
    "Opening a page and the app's back button each move the page once. The edge swipe back shows Safari's own slide and the page doesn't move again after it.",
  ],
  [
    "Android Chrome, an app with PageTransition",
    "The predictive back gesture previews the previous page; letting go shows it without a second slide.",
  ],
  [
    "Firefox 147 or later, and an older Firefox or Safari",
    "147 and later slide as Chrome does. An older browser changes the page at once, with no error in the console.",
  ],
  [
    "iPhone Safari and Android Chrome, the cross-document example",
    "A link fades through to the next page with the header still. A back swipe shows the browser's own animation, and the page doesn't fade again after it.",
  ],
  ["Any device with Reduce Motion on", "In an app the page fades without moving; on a content site it changes at once."],
];

function PageTransitionGuidelines() {
  return (
    <DocPage
      title="Page transitions"
      summary="A route change in an app moves its page forward or back, as a phone's navigation stack does, and a multi-page site can fade from page to page. Both are off until an app or site opts in, and each takes 300 ms."
    >
      <DocSection
        title="In an app"
        description="Wrap the part of the layout that changes with the route in PageTransition, inside the frame that stays (the sidebar, the top bar). A navigation carrying pageTransitionTypes.forward fades the old page out over 90 ms as it moves 2 rem toward the start, then fades the new one in over 210 ms from 2 rem toward the end. Back runs the other way, and both mirror under dir=&quot;rtl&quot;. It needs React 19.3 and Chrome 125, Safari 18.2 or Firefox 147; anywhere else the page changes at once."
      >
        <CodeSnippet
          label="app/(app)/layout.tsx (Next.js 16)"
          code={`import { PageTransition } from "@angleos/ui";

<SidebarInset>
  <TopBar />
  <PageTransition>{children}</PageTransition>
</SidebarInset>`}
        />
        <CodeSnippet
          label="A link and the back button (Next.js 16.2 or later)"
          code={`import { pageTransitionTypes } from "@angleos/ui";

<Link href={\`/jobs/\${job.id}\`} transitionTypes={[pageTransitionTypes.forward]}>{job.site}</Link>
<Link href="/jobs" transitionTypes={[pageTransitionTypes.back]} aria-label="Back to jobs">…</Link>
router.push(\`/jobs/\${id}\`, { transitionTypes: [pageTransitionTypes.forward] });`}
        />
        <CodeSnippet
          label="Any other router: run its navigation in startPageTransition"
          code={`import { startPageTransition } from "@angleos/ui";

startPageTransition("forward", () => navigate(\`/jobs/\${id}\`));
startPageTransition("back", () => navigate("/jobs"));`}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Key PageTransition itself">
            Keyed by the route, each page mounts fresh; unkeyed, the same move plays as the page changes in place. A key
            on a div around it loses the animation: React only runs a ViewTransition that mounts before any element.
          </RuleCard>
          <RuleCard title="A fade-through">
            The old page is gone before the new one arrives. A full-width slide, as iOS draws it, would show both pages'
            text over each other: the snapshots have no background of their own.
          </RuleCard>
        </div>
      </DocSection>

      <DocSection
        title="Back and the swipe gesture"
        description="The system's gesture animates the page under the finger. A second slide after it would play the same move twice, so ui never adds one to a navigation the browser has animated."
      >
        <DataTable headers={["Navigation", "What moves"]} rows={navigations} />
        <CodeSnippet
          label="A router built on the Navigation API"
          code={`import { pageTransitionDirection, startPageTransition } from "@angleos/ui";

navigation.addEventListener("navigate", (event) => {
  if (!event.canIntercept) return;
  // Before intercept()'s handler runs: by then the destination is the current entry.
  const direction = pageTransitionDirection(event);
  event.intercept({
    handler: () => startPageTransition(direction, () => show(event.destination.url)),
  });
});`}
        />
        <p className="text-sm text-muted-foreground">
          See it in Components / PageTransition: open a job, then go back.
        </p>
      </DocSection>

      <DocSection
        title="On a content site"
        description="A multi-page site (marketing, docs, a blog) imports one stylesheet after styles.css. A same-origin link then fades the old page out and the new one in, in Chrome 126, Safari 18.2 and Firefox 162. Without the import, nothing changes."
      >
        <CodeSnippet
          label="The site's stylesheet, and its header"
          code={`@import "@angleos/ui/styles.css";
@import "@angleos/ui/transitions/cross-document.css";

<header data-page-transition="header" class="sticky top-0">…</header>`}
        />
        <DoDont
          doContent='Mark one header per page data-page-transition="header" when it sits in the same place on every page: it stays still while the page under it fades, and its current link changes at once.'
          dontContent="Don't mark a header that scrolls away with the page. A named element that was off screen travels back down to its place on the next page."
        />
        <div className="flex flex-col gap-3">
          <iframe
            title="Harbour walks, the cross-document example"
            src={example}
            className="h-96 w-full rounded-lg border border-border bg-background"
          />
          <a href={example} target="_blank" rel="noreferrer" className="text-sm text-primary underline underline-offset-4">
            Open the example in its own tab
          </a>
        </div>
      </DocSection>

      <DocSection
        title="Prerender the next page"
        description="Speculation rules start loading a page before it is clicked, so the fade plays without waiting on the network. moderate prerenders a link after a 200 ms hover on desktop, and on a phone when it is in view after scrolling stops. Chrome prerenders; Safari 27.3 (beta) only prefetches; Firefox ignores them."
      >
        <CodeSnippet
          label="In each page's <head>"
          code={`<script type="speculationrules">
  {
    "prerender": [{
      "where": { "and": [{ "href_matches": "/*" }, { "not": { "href_matches": "/logout" } }] },
      "eagerness": "moderate"
    }]
  }
</script>`}
        />
        <DataTable headers={["The site's Content-Security-Policy", "In Chrome 159"]} rows={speculation} />
      </DocSection>

      <DocSection
        title="Reduced motion"
        description="Under prefers-reduced-motion: reduce, an app's page fades without moving, and a content site's page changes at once: cross-document.css opts in only under no-preference."
      >
        <p className="text-sm text-muted-foreground">
          styles.css's reduced-motion clamp matches elements, not the ::view-transition pseudo-elements, so the page
          transition sets its own.
        </p>
      </DocSection>

      <DocSection
        title="Check on a device"
        description="Desktop browsers have no edge swipe or predictive back. Before a release that changes a page transition, check these on real phones."
      >
        <DataTable headers={["Device and page", "Expected"]} rows={deviceChecks} />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Page transitions",
  component: PageTransitionGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof PageTransitionGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

// The example is served, and a link in it starts a cross-document view transition of the page-navigation type: the old
// document's pageswap carries it, in an iframe as at the top level.
export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const frame = canvas.getByTitle<HTMLIFrameElement>("Harbour walks, the cross-document example");
    await waitFor(() => expect(frame.contentDocument?.querySelector("h1")?.textContent).toBe("Two walks from the ferry terminal"));
    const old = frame.contentWindow!;
    // A browser skips a cross-document transition from a page it hasn't painted yet, as on a loaded test machine.
    await new Promise((painted) => old.requestAnimationFrame(() => old.requestAnimationFrame(painted)));
    const swap = new Promise<string[] | null>((done) =>
      old.addEventListener("pageswap", (event) => {
        const transition = (event as PageSwapEvent).viewTransition;
        done(transition ? [...transition.types] : null);
      }),
    );
    frame.contentDocument!.querySelector<HTMLAnchorElement>('header a[href="north-pier.html"]')!.click();
    await expect(await swap).toEqual(["page-navigation"]);
    await waitFor(() => expect(frame.contentDocument?.title).toMatch(/North pier/));
  },
};
