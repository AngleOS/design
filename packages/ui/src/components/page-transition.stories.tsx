import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowLeft } from "lucide-react";
import { type ComponentProps, startTransition, useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { startPageTransition } from "../lib/page-transition.js";
import { Button } from "./button.js";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "./item.js";
import { Label } from "./label.js";
import { PageTransition } from "./page-transition.js";
import { Switch } from "./switch.js";

const meta = {
  title: "Components/PageTransition",
  component: PageTransition,
  tags: ["!stable", "experimental"],
  args: { children: null },
} satisfies Meta<typeof PageTransition>;
export default meta;
type Story = StoryObj<typeof meta>;

type Job = { id: string; site: string; due: string; open: boolean; notes: string };
const jobs: Job[] = [
  { id: "harbour-road", site: "14 Harbour Road", due: "Thursday 09:00", open: true, notes: "Gate B. Bring the long ladder for the gutter run." },
  { id: "mill-lane", site: "Mill Lane depot", due: "Friday 13:30", open: true, notes: "Ask for Priya at the front office; the yard closes at 16:00." },
  { id: "quay-street", site: "3 Quay Street", due: "Done 2 December", open: false, notes: "Report sent. Photos are in the shared folder." },
];

/** A phone-sized app: a list of jobs, a job's page, and a back button, each move a page push or pop. */
function SurveyApp() {
  const [stack, setStack] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);
  const job = jobs.find((j) => j.id === stack.at(-1));
  // A router's link: a plain <a>, with the click taken over to push the page in a Transition that slides it forward.
  // Made once, so the rows keep their links across renders.
  const [JobLink] = useState(() => ({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
        startPageTransition("forward", () => setStack((s) => [...s, href.slice(1)]));
      }}
      {...props}
    />
  ));

  return (
    <div
      data-testid="survey-app"
      className="mx-auto flex h-112 w-sm max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-background"
    >
      <div data-chrome className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-2">
        {job ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to jobs"
            onClick={() => startPageTransition("back", () => setStack((s) => s.slice(0, -1)))}
          >
            <ArrowLeft aria-hidden />
          </Button>
        ) : null}
        <span className="px-2 text-sm font-medium">{job ? job.site : "Jobs"}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <PageTransition key={job?.id ?? "jobs"}>
          {job ? (
            <div className="flex flex-col gap-3 p-4">
              <h2 className="text-lg font-semibold">{job.site}</h2>
              <p className="text-sm text-muted-foreground">{job.due}</p>
              <p className="text-sm">{job.notes}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 p-4">
              <h2 className="text-lg font-semibold">Jobs</h2>
              <div className="flex items-center gap-2">
                <Switch
                  id="page-transition-done"
                  checked={showDone}
                  // A Transition with no page type: the list changes in place and nothing slides.
                  onCheckedChange={(on) => startTransition(() => setShowDone(on))}
                />
                <Label htmlFor="page-transition-done">Show finished jobs</Label>
              </div>
              <ItemGroup>
                {jobs
                  .filter((j) => showDone || j.open)
                  .map((j) => (
                    <Item key={j.id} href={`#${j.id}`} linkComponent={JobLink}>
                      <ItemContent>
                        <ItemTitle>{j.site}</ItemTitle>
                        <ItemDescription>{j.due}</ItemDescription>
                      </ItemContent>
                    </Item>
                  ))}
              </ItemGroup>
            </div>
          )}
        </PageTransition>
      </div>
    </div>
  );
}

/** Every view-transition animation that runs while `act` and the transition after it play: "::view-transition-new page-transition-in". */
async function transitionAnimations(act: () => Promise<void>) {
  const seen = new Set<string>();
  let watching = true;
  const watch = () => {
    for (const animation of document.documentElement.getAnimations({ subtree: true })) {
      const pseudo = (animation.effect as KeyframeEffect | null)?.pseudoElement;
      if (pseudo?.startsWith("::view-transition") && animation instanceof CSSAnimation)
        seen.add(`${pseudo.slice(0, pseudo.indexOf("("))} ${animation.animationName}`);
    }
    if (watching) requestAnimationFrame(watch);
  };
  watch();
  await act();
  await new Promise((done) => setTimeout(done, 600));
  watching = false;
  return [...seen].filter((s) => s.includes("page-transition")).sort();
}

const slide = ["::view-transition-new page-transition-in", "::view-transition-old page-transition-out"];

// In Chromium (Storybook's test browser): opening a job pushes its page, the back button pops it, each a real View
// Transition with the page classes; a Transition with no page type (the switch) animates nothing.
export const PushAndPop: Story = {
  render: () => <SurveyApp />,
  play: async ({ canvas }) => {
    await expect(typeof document.startViewTransition).toBe("function");

    const opened = await transitionAnimations(() => userEvent.click(canvas.getByRole("link", { name: "14 Harbour Road" })));
    await expect(opened).toEqual(slide);
    await expect(canvas.getByRole("heading", { name: "14 Harbour Road" })).toBeVisible();

    const back = await transitionAnimations(() => userEvent.click(canvas.getByRole("button", { name: "Back to jobs" })));
    await expect(back).toEqual(slide);
    await waitFor(() => expect(canvas.getByRole("heading", { name: "Jobs" })).toBeVisible());

    const filtered = await transitionAnimations(() => userEvent.click(canvas.getByRole("switch", { name: "Show finished jobs" })));
    await expect(filtered).toEqual([]);
    await expect(canvas.getByRole("link", { name: "3 Quay Street" })).toBeVisible();
  },
};
