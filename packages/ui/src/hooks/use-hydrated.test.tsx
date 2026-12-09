import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useHydrated } from "./use-hydrated.js";

function Probe() {
  return <output>{useHydrated() ? "browser" : "server"}</output>;
}

describe("useHydrated", () => {
  it("is false on the server and true once rendered in the browser", () => {
    expect(renderToString(<Probe />)).toContain("server");

    render(<Probe />);
    expect(screen.getByRole("status")).toHaveTextContent("browser");
  });
});
