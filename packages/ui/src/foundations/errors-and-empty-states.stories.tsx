import type { Meta, StoryObj } from "@storybook/react-vite";
import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";
import { formatUserError } from "../lib/user-error.js";

type ErrorScenario = {
  id: string;
  label: string;
  raw: string;
  produce: () => string;
};

const ERROR_SCENARIOS: readonly ErrorScenario[] = [
  {
    id: "chromium-offline",
    label: "Chromium offline",
    raw: 'new TypeError("Failed to fetch")',
    produce: () => formatUserError(new TypeError("Failed to fetch")),
  },
  {
    id: "safari-offline",
    label: "Safari offline",
    raw: 'new TypeError("Load failed")',
    produce: () => formatUserError(new TypeError("Load failed")),
  },
  {
    id: "local-service",
    label: "Local runtime down",
    raw: 'new TypeError("Failed to fetch") with { localService: true }',
    produce: () => formatUserError(new TypeError("Failed to fetch"), { localService: true }),
  },
  {
    id: "server-error",
    label: "Server message",
    raw: 'new Error("Workspace name is already taken.")',
    produce: () => formatUserError(new Error("Workspace name is already taken.")),
  },
  {
    id: "unknown",
    label: "Unknown / empty",
    raw: "null",
    produce: () => formatUserError(null),
  },
];

function ErrorsAndEmptyStatesGuidelines() {
  const [selectedId, setSelectedId] = useState<string>(ERROR_SCENARIOS[0]?.id ?? "chromium-offline");
  const scenario = ERROR_SCENARIOS.find((s) => s.id === selectedId) ?? ERROR_SCENARIOS[0];
  const formatted = scenario ? scenario.produce() : "";

  return (
    <DocPage
      title="Errors and Empty States"
      summary="Never show raw browser errors and never leave a user at a dead end. Every failure and empty view explains what happened in plain language and offers a clear next step."
    >
      <DocSection
        title="Never pass raw error.message to a toast"
        description='A request that never reaches the server rejects with browser-internal strings ("Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."). Map every thrown error through formatUserError() first.'
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2" data-slot="toolbar">
            {ERROR_SCENARIOS.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={item.id === selectedId ? "default" : "outline"}
                onClick={() => setSelectedId(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-border bg-muted p-3">
              <p className="text-xs font-medium text-muted-foreground">Thrown error</p>
              <p className="mt-1 font-mono text-xs text-foreground">{scenario?.raw}</p>
            </div>
            <div
              data-testid="formatted-error"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3"
            >
              <p className="text-xs font-medium text-destructive">Shown to user via formatUserError()</p>
              <p className="mt-1 text-sm font-medium text-foreground">{formatted}</p>
            </div>
          </div>
        </div>

        <DoDont
          doContent={
            <>
              Map caught errors through <code className="font-mono text-xs">formatUserError(err)</code> and pass{" "}
              <code className="font-mono text-xs">{"{ localService: true }"}</code> for loopback/desktop runtimes so a
              stopped local daemon is never mislabelled as offline.
            </>
          }
          dontContent={
            <>
              Never write <code className="font-mono text-xs">toast.error(err.message)</code> or{" "}
              <code className="font-mono text-xs">toast.error(String(err))</code>. The shipped{" "}
              <code className="font-mono text-xs">checkRawErrorToasts</code> rule rejects both in CI.
            </>
          }
        />
      </DocSection>

      <DocSection
        title="Pattern hierarchy"
        description="Choose the lightest surface that fits the scope of the problem, and keep toasts clear of both the top bar and bottom composer controls on portrait and landscape phones."
      >
        <DataTable
          headers={["Situation", "Pattern", "Required elements"]}
          rows={[
            ["Field validation", "Inline field error", "aria-invalid on the control + aria-describedby message"],
            [
              "Transient action failure",
              "Toast notification",
              "Plain message via formatUserError(), positioned clear of toolbars and top bars",
            ],
            [
              "Whole page / panel failed",
              "StatusScreen",
              'Centered h1 (data-slot="state-title"), plain cause, Retry / Go back action',
            ],
            [
              "No items yet",
              "EmptyState",
              "Explain what lives here + primary creation action (no dead ends)",
            ],
            [
              "Search / filter returned 0",
              "Filtered EmptyState",
              'Name the active query and offer a one-click "Clear filters" action',
            ],
          ]}
        />
      </DocSection>

      <DocSection
        title="Live specimens"
        description="Both states keep concise copy, balanced spacing, and a concrete next action."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Inbox className="size-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 data-slot="state-title" className="text-base font-semibold text-foreground">
                No webhooks yet
              </h3>
              <p className="max-w-xs text-sm text-muted-foreground">
                Deliver run events to your own endpoint whenever a job finishes or fails.
              </p>
            </div>
            <Button size="sm">Create webhook</Button>
          </div>

          <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 data-slot="state-title" className="text-base font-semibold text-foreground">
                Couldn&apos;t load runs
              </h3>
              <p className="max-w-xs text-sm text-muted-foreground">
                You&apos;re offline. Check your connection and try again.
              </p>
            </div>
            <Button variant="outline" size="sm">
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </div>

        <CodeSnippet
          label="Enforce no raw error toasts with @angleos/ui/checks"
          code={`import { formatUserError } from "@angleos/ui";
import { assertNoViolations, checkRawErrorToasts } from "@angleos/ui/checks";

// In app code:
toast.error(formatUserError(err));

// In your test suite:
assertNoViolations(checkRawErrorToasts("src"));`}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Errors and Empty States",
  component: ErrorsAndEmptyStatesGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ErrorsAndEmptyStatesGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const out = canvas.getByTestId("formatted-error");
    await expect(out).toHaveTextContent("You're offline. Check your connection and try again.");

    await userEvent.click(canvas.getByRole("button", { name: "Local runtime down" }));
    await expect(out).toHaveTextContent("The local service didn't answer. Try again.");

    await userEvent.click(canvas.getByRole("button", { name: "Server message" }));
    await expect(out).toHaveTextContent("Workspace name is already taken.");

    await userEvent.click(canvas.getByRole("button", { name: "Unknown / empty" }));
    await expect(out).toHaveTextContent("Something went wrong. Please try again.");

    await userEvent.click(canvas.getByRole("button", { name: "Chromium offline" }));
    await expect(out).toHaveTextContent("You're offline. Check your connection and try again.");
  },
};
