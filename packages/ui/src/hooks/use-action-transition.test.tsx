import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Component, type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { OFFLINE_MESSAGE } from "../lib/user-error.js";
import { useActionTransition } from "./use-action-transition.js";

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>Something went wrong.</p> : this.props.children;
  }
}

function NameForm({ action, offline }: { action: () => Promise<void>; offline?: string }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useActionTransition(setError, offline);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          await action();
          setError("");
        });
      }}
    >
      <input aria-label="Name" />
      <button type="submit" disabled={pending}>
        Save
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

async function submit(action: () => Promise<void>, offline?: string) {
  render(
    <Boundary>
      <NameForm action={action} offline={offline} />
    </Boundary>,
  );
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "ci");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
}

describe("useActionTransition", () => {
  it.each([
    "Failed to fetch",
    "Load failed",
    "NetworkError when attempting to fetch resource.",
  ])("keeps the form and what was typed, and says so, when the action can't reach the server: %s", async (message) => {
    await submit(() => Promise.reject(new TypeError(message)));

    expect(await screen.findByRole("alert")).toHaveTextContent(OFFLINE_MESSAGE);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("ci");
    // The alert can render a commit before the transition ends and the button is enabled again.
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  });

  it.each([
    ["a redirect", new Error("NEXT_REDIRECT")],
    ["a bug", new TypeError("Cannot read properties of undefined (reading 'ok')")],
  ])("leaves any other failure to the error boundary: %s", async (_, err) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await submit(() => Promise.reject(err));

    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
    vi.mocked(console.error).mockRestore();
  });

  it("says the app's own words for it when given them", async () => {
    await submit(() => Promise.reject(new TypeError("Failed to fetch")), "No connection. Your name is kept.");

    expect(await screen.findByRole("alert")).toHaveTextContent("No connection. Your name is kept.");
  });

  it("runs the action to the end when it answers", async () => {
    const action = vi.fn(() => Promise.resolve());
    await submit(action);

    expect(action).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
