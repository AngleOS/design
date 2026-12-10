import { describe, expect, it } from "vitest";
import { thoughtLabel } from "./thought-label.js";

describe("thoughtLabel", () => {
  it("a thought still streaming with a time", () => {
    expect(thoughtLabel(true, 2000)).toEqual("Thinking…");
  });

  it.each([
    { name: "no time, as a reply saved before times were kept", ms: undefined, label: "Thoughts" },
    { name: "just under a second", ms: 999, label: "Thought for less than a second" },
    { name: "a second exactly", ms: 1000, label: "Thought for 1 second" },
    { name: "just under a second and a half", ms: 1499, label: "Thought for 1 second" },
    { name: "a second and a half", ms: 1500, label: "Thought for 2 seconds" },
    { name: "just under 59.5 seconds", ms: 59_499, label: "Thought for 59 seconds" },
    { name: "59.5 seconds", ms: 59_500, label: "Thought for 1 minute" },
    { name: "a minute and a half", ms: 90_000, label: "Thought for 2 minutes" },
  ])("a finished thought of $name", ({ ms, label }) => {
    expect(thoughtLabel(false, ms)).toEqual(label);
  });
});
