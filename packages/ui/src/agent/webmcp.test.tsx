import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWebMcpTool } from "./use-webmcp-tool.js";
import { getModelContext, registerWebMcpTool, WEBMCP_MAX_TOOLS, webMcpToolCount, type WebMcpTool } from "./webmcp.js";

/** A browser registry as the spec has it: registerTool(tool, { signal }) resolves, and the signal's abort removes it. */
function fakeModelContext() {
  const tools = new Map<string, { tool: WebMcpTool; signal?: AbortSignal }>();
  const registerTool = vi.fn((tool: WebMcpTool, options?: { signal?: AbortSignal }) => {
    if (tools.has(tool.name)) return Promise.reject(new DOMException("Duplicate", "InvalidStateError"));
    tools.set(tool.name, { tool, signal: options?.signal });
    options?.signal?.addEventListener("abort", () => tools.delete(tool.name));
    return Promise.resolve();
  });
  return { tools, registerTool };
}

function install(target: object, mc: object) {
  Object.defineProperty(target, "modelContext", { value: mc, configurable: true });
}

const tool = (name: string, execute: WebMcpTool["execute"] = () => name): WebMcpTool => ({
  name,
  description: `The ${name} tool.`,
  execute,
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  delete (document as { modelContext?: unknown }).modelContext;
  delete (navigator as { modelContext?: unknown }).modelContext;
  document.body.innerHTML = "";
});

describe("registerWebMcpTool", () => {
  it("does nothing in a browser without WebMCP, and still counts the tool", () => {
    expect(getModelContext()).toBeUndefined();
    const unregister = registerWebMcpTool(tool("a"));
    expect(webMcpToolCount()).toBe(1);
    unregister();
    unregister();
    expect(webMcpToolCount()).toBe(0);
  });

  it("registers with document.modelContext, with an empty schema by default, and unregisters by aborting", async () => {
    const mc = fakeModelContext();
    install(document, mc);
    const unregister = registerWebMcpTool(tool("search"));
    cleanups.push(unregister);
    expect(mc.registerTool).toHaveBeenCalledTimes(1);
    const registered = mc.tools.get("search")!.tool;
    expect(registered.inputSchema).toEqual({ type: "object", properties: {} });
    await expect(Promise.resolve(registered.execute({}, {}))).resolves.toBe("search");
    unregister();
    expect(mc.tools.has("search")).toBe(false);
  });

  it("falls back to navigator.modelContext, and prefers document's when both exist", () => {
    const old = fakeModelContext();
    install(navigator, old);
    cleanups.push(registerWebMcpTool(tool("a")));
    expect(old.registerTool).toHaveBeenCalledTimes(1);
    const current = fakeModelContext();
    install(document, current);
    cleanups.push(registerWebMcpTool(tool("b")));
    expect(current.registerTool).toHaveBeenCalledTimes(1);
    expect(old.registerTool).toHaveBeenCalledTimes(1);
  });

  it("unregisters through an early preview's handle or unregisterTool when the signal isn't honoured", () => {
    const handle = { unregister: vi.fn() };
    install(document, { registerTool: () => handle });
    registerWebMcpTool(tool("a"))();
    expect(handle.unregister).toHaveBeenCalledTimes(1);
    const unregisterTool = vi.fn(() => Promise.reject(new Error("gone")));
    install(document, { registerTool: () => undefined, unregisterTool });
    registerWebMcpTool(tool("b"))();
    expect(unregisterTool).toHaveBeenCalledWith("b");
  });

  it("unregisters when the caller's signal aborts, and skips an already-aborted one", () => {
    const mc = fakeModelContext();
    install(document, mc);
    const controller = new AbortController();
    registerWebMcpTool(tool("a"), { signal: controller.signal });
    expect(mc.tools.has("a")).toBe(true);
    controller.abort();
    expect(mc.tools.has("a")).toBe(false);
    expect(webMcpToolCount()).toBe(0);
    registerWebMcpTool(tool("b"), { signal: controller.signal });
    expect(mc.registerTool).toHaveBeenCalledTimes(1);
  });

  it("logs the browser's refusal instead of throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    install(document, { registerTool: () => Promise.reject(new DOMException("Taken", "InvalidStateError")) });
    cleanups.push(registerWebMcpTool(tool("a")));
    install(document, {
      registerTool: () => {
        throw new TypeError("Bad schema");
      },
    });
    cleanups.push(registerWebMcpTool(tool("b")));
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.map(([message]) => String(message)).sort()).toEqual([
      'WebMCP: "a" was not registered.',
      'WebMCP: "b" was not registered.',
    ]);
    warn.mockRestore();
  });

  it("throws on a bad name, an empty description, a schema that isn't an object, or a name already registered", () => {
    expect(() => registerWebMcpTool(tool("has space"))).toThrow(TypeError);
    expect(() => registerWebMcpTool(tool("x".repeat(129)))).toThrow(TypeError);
    expect(() => registerWebMcpTool({ ...tool("a"), description: "" })).toThrow(/needs a description/);
    expect(() => registerWebMcpTool({ ...tool("a"), inputSchema: { type: "string" } as never })).toThrow(/type "object"/);
    cleanups.push(registerWebMcpTool(tool("a")));
    expect(() => registerWebMcpTool(tool("a"))).toThrow(/already registered/);
  });

  it(`stops at ${WEBMCP_MAX_TOOLS} tools on a page, counting each <form toolname>`, () => {
    document.body.innerHTML = '<form toolname="f1" tooldescription="x"></form><form toolname="f2" tooldescription="y"></form><form></form>';
    for (let i = 0; i < WEBMCP_MAX_TOOLS - 2; i++) cleanups.push(registerWebMcpTool(tool(`t${i}`)));
    expect(webMcpToolCount()).toBe(WEBMCP_MAX_TOOLS);
    expect(() => registerWebMcpTool(tool("one_more"))).toThrow(RangeError);
    cleanups.pop()!();
    cleanups.push(registerWebMcpTool(tool("one_more")));
  });
});

function Tool({ description, count }: { description: string; count: number }) {
  useWebMcpTool({ name: "get_count", description, annotations: { readOnlyHint: true }, execute: () => ({ count }) });
  return null;
}

function Titled({ title }: { title?: string }) {
  useWebMcpTool({ name: "titled", ...(title !== undefined && { title }), description: "A tool.", execute: () => null });
  return null;
}

function Twice() {
  useWebMcpTool(tool("same"));
  return null;
}

function Maybe({ on }: { on: boolean }) {
  useWebMcpTool(on && tool("maybe"));
  return null;
}

describe("useWebMcpTool", () => {
  it("registers while mounted, runs the latest execute without registering again, and re-registers on a new description", async () => {
    const mc = fakeModelContext();
    install(document, mc);
    const view = render(<Tool description="The count." count={1} />);
    expect(mc.registerTool).toHaveBeenCalledTimes(1);
    view.rerender(<Tool description="The count." count={2} />);
    expect(mc.registerTool).toHaveBeenCalledTimes(1);
    const registered = mc.tools.get("get_count")!.tool;
    expect(registered.annotations).toEqual({ readOnlyHint: true });
    await expect(Promise.resolve(registered.execute({}, {}))).resolves.toEqual({ count: 2 });
    view.rerender(<Tool description="The current count." count={2} />);
    expect(mc.registerTool).toHaveBeenCalledTimes(2);
    expect(mc.tools.get("get_count")!.tool.description).toBe("The current count.");
    view.unmount();
    expect(mc.tools.size).toBe(0);
    expect(webMcpToolCount()).toBe(0);
  });

  it("passes a title only when the tool has one", () => {
    const mc = fakeModelContext();
    install(document, mc);
    const view = render(<Titled />);
    const registered = mc.tools.get("titled")!.tool;
    expect(registered).not.toHaveProperty("title");
    expect(registered).not.toHaveProperty("annotations");
    view.rerender(<Titled title="Titled tool" />);
    expect(mc.tools.get("titled")!.tool.title).toBe("Titled tool");
    view.unmount();
  });

  it("logs a tool the page can't take instead of throwing, and keeps the first", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const mc = fakeModelContext();
    install(document, mc);
    const view = render(
      <>
        <Twice />
        <Twice />
      </>,
    );
    expect(mc.registerTool).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('WebMCP: "same" was not registered.', expect.any(Error));
    view.unmount();
    expect(webMcpToolCount()).toBe(0);
    error.mockRestore();
  });

  it("registers nothing for false, and registers when it turns true", () => {
    const mc = fakeModelContext();
    install(document, mc);
    const view = render(<Maybe on={false} />);
    expect(mc.registerTool).not.toHaveBeenCalled();
    act(() => view.rerender(<Maybe on />));
    expect(mc.tools.has("maybe")).toBe(true);
    view.unmount();
  });
});
