import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSave } from "./use-save.js";

describe("useSave", () => {
  it("is saving while the store runs, then saved", async () => {
    const { result } = renderHook(() => useSave());
    let finish = () => {};
    let saved: Promise<boolean> = Promise.resolve(false);

    act(() => {
      saved = result.current.save(() => new Promise<void>((resolve) => (finish = resolve)));
    });
    expect(result.current).toMatchObject({ saving: true, saved: false, error: "" });

    await act(async () => finish());
    expect(await saved).toBe(true);
    expect(result.current).toMatchObject({ saving: false, saved: true, error: "" });
  });

  it("shows why the store refused, and that the user thought better of it as neither saved nor failed", async () => {
    const { result } = renderHook(() => useSave());

    await act(() => result.current.save(() => Promise.resolve("That name is taken.")));
    expect(result.current).toMatchObject({ saved: false, error: "That name is taken." });

    await act(() => result.current.save(() => Promise.resolve<false>(false)));
    expect(result.current).toMatchObject({ saved: false, error: "" });
  });

  it("shows a thrown error's message, or the failure it was given in its place", async () => {
    const thrown = renderHook(() => useSave());
    await act(() => thrown.result.current.save(() => Promise.reject<void>(new Error("Disk full"))));
    expect(thrown.result.current.error).toBe("Disk full");

    const given = renderHook(() => useSave("Couldn't save your name."));
    await act(() => given.result.current.save(() => Promise.reject<void>(new Error("An internal error occurred"))));
    expect(given.result.current.error).toBe("Couldn't save your name.");
  });

  it("drops a second save while one is under way", async () => {
    const { result } = renderHook(() => useSave());
    let finish = () => {};
    let stores = 0;
    const store = () => {
      stores++;
      return new Promise<void>((resolve) => (finish = resolve));
    };

    let first: Promise<boolean> = Promise.resolve(false);
    let second: Promise<boolean> = Promise.resolve(true);
    act(() => {
      first = result.current.save(store);
      second = result.current.save(store);
    });
    await act(async () => finish());

    expect(stores).toBe(1);
    expect(await first).toBe(true);
    expect(await second).toBe(false);
  });
});
