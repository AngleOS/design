import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWrapLines } from "./use-wrap-lines.js";

function Code({ name, storageKey = "test.wrap" }: { name: string; storageKey?: string }) {
  const [wrapped, setWrapped] = useWrapLines(storageKey);
  return (
    <button type="button" aria-label={name} aria-pressed={wrapped} onClick={() => setWrapped(!wrapped)}>
      Wrap
    </button>
  );
}

const toggle = (name: string) => screen.getByRole("button", { name });

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  window.innerWidth = 1024;
});

describe("useWrapLines", () => {
  it("leaves lines unwrapped on a wide screen, and wraps them on a phone until the user picks", () => {
    render(<Code name="Editor" />);
    expect(toggle("Editor")).toHaveAttribute("aria-pressed", "false");

    window.innerWidth = 375;
    render(<Code name="Diff" storageKey="test.phone" />);
    expect(toggle("Diff")).toHaveAttribute("aria-pressed", "true");
  });

  it("shares one choice between every view of the same key, and keeps it per browser", async () => {
    render(
      <>
        <Code name="Editor" />
        <Code name="Diff" />
        <Code name="Terminal" storageKey="test.other" />
      </>,
    );

    await userEvent.click(toggle("Editor"));

    expect(toggle("Diff")).toHaveAttribute("aria-pressed", "true");
    expect(toggle("Terminal")).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("test.wrap")).toBe("on");
  });

  it("keeps the choice for the page where the browser won't store it", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    render(<Code name="Editor" storageKey="test.private" />);

    await userEvent.click(toggle("Editor"));

    expect(toggle("Editor")).toHaveAttribute("aria-pressed", "true");
  });

  it("renders lines unwrapped on the server", () => {
    window.innerWidth = 375;
    expect(renderToString(<Code name="Editor" />)).toContain('aria-pressed="false"');
  });
});
