// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Plug } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { EmptyNote, EmptyState } from "./empty-state.js";
import { ShellProvider } from "./shell.js";

function Mark({ className }: { className?: string }) {
  return <svg data-testid="mark" className={className} aria-hidden />;
}

describe("EmptyState", () => {
  it("is the page's h1 on a page of its own, and an h2 under a page's h1", () => {
    render(
      <>
        <EmptyState title="No automations yet">Make one.</EmptyState>
        <EmptyState level={2} title="No files yet">
          Add one.
        </EmptyState>
      </>,
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("No automations yet");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("No files yet");
  });

  it("draws the app's mark above the title only when asked", () => {
    render(
      <ShellProvider mark={Mark}>
        <EmptyState title="Good morning" mark>
          Ask anything.
        </EmptyState>
        <EmptyState level={2} title="No files yet">
          Add one.
        </EmptyState>
      </ShellProvider>,
    );

    expect(screen.getAllByTestId("mark")).toHaveLength(1);
  });

  it("does what its action says on this page", async () => {
    const onClick = vi.fn();
    render(
      <EmptyState title="No runs yet" action={{ label: "Run now", onClick }}>
        It runs every morning.
      </EmptyState>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Run now" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("EmptyNote", () => {
  it("names an empty list and links to its next step", () => {
    render(
      <EmptyNote
        title="No connectors yet"
        icon={Plug}
        action={{ href: "/settings/connectors/new", label: "Add a connector" }}
      >
        Connect a tool and chats can use it.
      </EmptyNote>,
    );

    expect(screen.getByText("No connectors yet")).toBeInTheDocument();
    expect(screen.getByText("Connect a tool and chats can use it.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a connector" })).toHaveAttribute("href", "/settings/connectors/new");
  });

  it("draws the app's mark where it has no icon of its own, and nothing without one", () => {
    const { unmount } = render(
      <ShellProvider mark={Mark}>
        <EmptyNote>Nothing here.</EmptyNote>
      </ShellProvider>,
    );
    expect(screen.getByTestId("mark")).toBeInTheDocument();
    unmount();

    const { container } = render(<EmptyNote>Nothing here.</EmptyNote>);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("says a search found nothing and clears it", async () => {
    const onClear = vi.fn();
    render(<EmptyNote variant="search" query="invoices" onClear={onClear} />);

    expect(screen.getByText("Nothing matches ‘invoices’")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
