// WebMCP (webmachinelearning.github.io/webmcp): tools a page offers to an AI agent in the visitor's browser.
// registerWebMcpTool() is the imperative API, feature-detected: `document.modelContext`, or `navigator.modelContext`
// in Chrome builds before the move. Without either (a server render, or a browser without WebMCP) it registers
// nothing and returns an unregister function that does nothing. webMcpFormProps() is the declarative API: the
// attributes that make a <form> a tool.

/** A JSON Schema for a tool's input: an object, whose properties are the tool's parameters. */
export interface WebMcpInputSchema {
  type: "object";
  properties?: Record<string, Record<string, unknown>>;
  required?: readonly string[];
  [keyword: string]: unknown;
}

export interface WebMcpTool<Input = Record<string, unknown>> {
  /** 1 to 128 of `A-Z a-z 0-9 _ - .`, unique on the page. */
  name: string;
  title?: string;
  /** What the tool does and returns, for the model choosing a tool. */
  description: string;
  /** Defaults to an object with no properties: a tool that takes no input. */
  inputSchema?: WebMcpInputSchema;
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean; consequentialHint?: boolean };
  /** Its result goes back to the model as JSON. */
  execute: (input: Input, options: { signal?: AbortSignal }) => unknown;
}

/** The browser's tool registry, as much of it as this module uses. */
export interface ModelContext {
  registerTool(tool: object, options?: { signal?: AbortSignal }): unknown;
  /** Chrome's early preview only. */
  unregisterTool?(name: string): unknown;
}

/** Lighthouse's `webmcp-registered-tools` warns above 40 tools on a page, declarative forms included. */
export const WEBMCP_MAX_TOOLS = 40;
const NAME = /^[A-Za-z0-9_.-]{1,128}$/;
const NO_INPUT: WebMcpInputSchema = { type: "object", properties: {} };

/** The page's tool registry, or undefined on the server and in browsers without WebMCP. */
export function getModelContext(): ModelContext | undefined {
  const has = (o: unknown): ModelContext | undefined => {
    const mc = (o as { modelContext?: ModelContext } | undefined)?.modelContext;
    return typeof mc?.registerTool === "function" ? mc : undefined;
  };
  return typeof document === "undefined" ? undefined : (has(document) ?? has(globalThis.navigator));
}

// Tools registered through this module, by name: so a page's 41st tool or a second tool of the same name fails in
// every browser, WebMCP or not, rather than only where an agent would see it.
const registered = new Set<string>();

/** The tools on this page: those registered here and each `<form toolname>`. */
export function webMcpToolCount(): number {
  const forms = typeof document === "undefined" ? 0 : document.querySelectorAll("form[toolname]").length;
  return registered.size + forms;
}

function validate(tool: WebMcpTool<never>) {
  if (!NAME.test(tool.name)) throw new TypeError(`WebMCP tool name "${tool.name}": use 1 to 128 of A-Z a-z 0-9 _ - .`);
  if (!tool.description?.trim()) throw new TypeError(`WebMCP tool "${tool.name}" needs a description.`);
  const schema = tool.inputSchema;
  if (schema && (typeof schema !== "object" || schema.type !== "object"))
    throw new TypeError(`WebMCP tool "${tool.name}": inputSchema must be a JSON Schema with type "object".`);
}

/**
 * Registers a tool with the browser's WebMCP registry and returns the function that unregisters it (also run when
 * `options.signal` aborts). Throws a TypeError on an invalid name, description or schema, an Error on a name already
 * registered, and a RangeError past WEBMCP_MAX_TOOLS, in any browser; the browser's own refusal is logged, not thrown.
 */
export function registerWebMcpTool<Input = Record<string, unknown>>(
  tool: WebMcpTool<Input>,
  options: { signal?: AbortSignal } = {},
): () => void {
  validate(tool as WebMcpTool<never>);
  if (typeof document === "undefined" || options.signal?.aborted) return () => {};
  if (registered.has(tool.name)) throw new Error(`WebMCP tool "${tool.name}" is already registered on this page.`);
  if (webMcpToolCount() >= WEBMCP_MAX_TOOLS)
    throw new RangeError(`WebMCP tool "${tool.name}" would be this page's tool ${webMcpToolCount() + 1}; keep it to ${WEBMCP_MAX_TOOLS}.`);
  registered.add(tool.name);

  const controller = new AbortController();
  const mc = getModelContext();
  let handle: unknown;
  if (mc) {
    const { inputSchema = NO_INPUT, ...rest } = tool;
    const warn = (error: unknown) => console.warn(`WebMCP: "${tool.name}" was not registered.`, error);
    try {
      // A promise in the spec and Chrome 151 on, nothing before; a refusal (a name taken by a <form>) is logged.
      handle = mc.registerTool({ ...rest, inputSchema }, { signal: controller.signal });
      if (typeof (handle as PromiseLike<unknown> | undefined)?.then === "function") Promise.resolve(handle).catch(warn);
    } catch (error) {
      warn(error);
    }
  }

  let done = false;
  const unregister = () => {
    if (done) return;
    done = true;
    registered.delete(tool.name);
    options.signal?.removeEventListener("abort", unregister);
    controller.abort();
    // An early Chrome preview ignored the signal: it returned { unregister() }, or had unregisterTool(name).
    try {
      const legacy = handle as { unregister?: () => void } | undefined;
      if (typeof legacy?.unregister === "function") legacy.unregister();
      else if (mc?.unregisterTool) Promise.resolve(mc.unregisterTool(tool.name)).catch(() => {});
    } catch {
      // Already gone.
    }
  };
  options.signal?.addEventListener("abort", unregister);
  return unregister;
}

export interface WebMcpFormOptions {
  /** The tool's name, as for registerWebMcpTool. */
  name: string;
  description: string;
  /** Submit when the agent invokes the tool, without the visitor pressing the button. */
  autoSubmit?: boolean;
}

/**
 * The attributes that make a `<form>` a WebMCP tool, to spread onto it: `toolname`, `tooldescription` and, with
 * `autoSubmit`, `toolautosubmit`. Each named field is a parameter, described by its `<label>`, or by
 * webMcpParamProps() where the label isn't enough.
 */
export function webMcpFormProps({ name, description, autoSubmit }: WebMcpFormOptions) {
  validate({ name, description, execute: () => undefined });
  return { toolname: name, tooldescription: description, ...(autoSubmit ? { toolautosubmit: "" } : {}) } as {
    toolname: string;
    tooldescription: string;
    toolautosubmit?: "";
  };
}

/** `toolparamdescription`, for a form field whose label doesn't tell an agent what to enter. */
export function webMcpParamProps(description: string) {
  return { toolparamdescription: description };
}
