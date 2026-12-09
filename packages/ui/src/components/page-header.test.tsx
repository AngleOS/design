// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { BackLink, PageHeader } from "./page-header.js";
import { PageSidebarTriggers } from "./page-sidebar-trigger.js";
import { ShellProvider } from "./shell.js";
import { SidebarProvider } from "./sidebar.js";

const trigger = () => screen.getByRole("button", { name: /^(open|close) sidebar$/i });

function inTheApp(header: ReactNode) {
  return render(
    <SidebarProvider>
      <PageSidebarTriggers>{header}</PageSidebarTriggers>
    </SidebarProvider>,
  );
}

function RouterLink(props: ComponentProps<"a">) {
  return <a data-router {...props} />;
}

describe("BackLink", () => {
  it("links to the parent page by its title, read as the way back", () => {
    render(<BackLink href="/automations" label="Automations" />);

    const link = screen.getByRole("link", { name: /Back to\s?Automations/ });
    expect(link).toHaveAttribute("href", "/automations");
    expect(link).toHaveTextContent("Automations");
  });

  it("shows only the arrow as an icon, still named for where it goes", () => {
    render(<BackLink href="/code" label="Code" variant="icon" />);

    expect(screen.getByRole("link", { name: "Back to Code" })).toHaveAttribute("href", "/code");
    expect(screen.getByRole("link").querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("navigates with the app's router link, or its own", () => {
    const { unmount } = render(
      <ShellProvider linkComponent={RouterLink}>
        <BackLink href="/code" label="Code" />
      </ShellProvider>,
    );
    expect(screen.getByRole("link")).toHaveAttribute("data-router");
    unmount();

    render(<BackLink href="/code" label="Code" linkComponent={RouterLink} />);
    expect(screen.getByRole("link")).toHaveAttribute("data-router");
  });
});

describe("PageHeader", () => {
  it("gives the page one h1 that a navigation can focus, beside the sidebar's button", () => {
    inTheApp(<PageHeader title="Automations" description="Run prompts on a schedule." />);

    const heading = screen.getByRole("heading", { level: 1, name: "Automations" });
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(trigger().parentElement).toContainElement(heading);
    expect(screen.getByText("Run prompts on a schedule.")).toBeInTheDocument();
  });

  it("puts the way back first, with the sidebar's button, and the title, meta and actions below", () => {
    inTheApp(
      <PageHeader
        back={{ href: "/automations", label: "Automations" }}
        title="Morning digest"
        meta={<span>Paused</span>}
        actions={<button type="button">Run now</button>}
        menu={<button type="button">More</button>}
      />,
    );

    const back = screen.getByRole("link", { name: /Automations/ });
    expect(trigger().parentElement).toContainElement(back);
    expect(trigger().parentElement).not.toContainElement(screen.getByRole("heading"));
    const [run, more] = screen.getAllByRole("button", { name: /Run now|More/ });
    expect(run).toHaveTextContent("Run now");
    expect(more).toHaveTextContent("More");
    expect(screen.getByText("Paused")).toBeInTheDocument();
  });

  it("names the area above the title without sticking over SectionNav on phones", () => {
    inTheApp(<PageHeader area="Settings" title="Passkeys" />);

    expect(trigger().parentElement).toHaveTextContent("Settings");
    // Wayfinding in sentence case, not a marketing label.
    expect(screen.getByText("Settings")).not.toHaveClass("uppercase", "tracking-wider");
    expect(trigger().parentElement).not.toHaveClass("max-sm:sticky");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Passkeys");
  });

  it("sticks a back link row on phones", () => {
    inTheApp(<PageHeader back={{ href: "/agents", label: "Agents" }} title="Sous-chef" />);

    expect(trigger().parentElement).toHaveClass("max-sm:sticky", "max-sm:top-0");
  });

  it("fits a full-height tool's header on one row with an icon back link", () => {
    inTheApp(<PageHeader size="compact" back={{ href: "/code", label: "Code" }} title="Fix the upload test" />);

    const row = trigger().parentElement;
    expect(row).toContainElement(screen.getByRole("link", { name: "Back to Code" }));
    expect(row).toContainElement(screen.getByRole("heading", { level: 1, name: "Fix the upload test" }));
  });
});
