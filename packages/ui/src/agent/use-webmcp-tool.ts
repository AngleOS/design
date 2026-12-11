"use client";
// useWebMcpTool(): registerWebMcpTool() for as long as a component is mounted. The tool registers again only when its
// name, title, description, schema or annotations change; `execute` is read when the agent calls it, so an inline function
// that sees the latest state is fine.
import { useEffect, useRef } from "react";
import { registerWebMcpTool, type WebMcpTool } from "./webmcp.js";

declare module "react" {
  // The declarative WebMCP attributes, so `<form toolname tooldescription>` and webMcpFormProps() type-check.
  interface FormHTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
    toolautosubmit?: "";
  }
  interface InputHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface SelectHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface TextareaHTMLAttributes<T> {
    toolparamdescription?: string;
  }
}

/**
 * Registers `tool` while the component is mounted; pass null or false to register nothing. A tool the page can't take
 * (a name another tool has, a 41st tool, a bad schema) is logged with console.error, not thrown, so it never unmounts
 * the app; call registerWebMcpTool() directly to have it throw.
 */
export function useWebMcpTool<Input = Record<string, unknown>>(tool: WebMcpTool<Input> | null | false): void {
  const execute = useRef(tool ? tool.execute : undefined);
  useEffect(() => {
    execute.current = tool ? tool.execute : undefined;
  });
  // An object, so an unset title, schema or annotations stays unset through the round trip (an array would make it null).
  const definition = tool
    ? JSON.stringify({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: tool.annotations,
      })
    : "";
  useEffect(() => {
    if (!definition) return;
    const fields = JSON.parse(definition) as Omit<WebMcpTool<Input>, "execute">;
    try {
      return registerWebMcpTool<Input>({
        ...fields,
        execute: (input, options) => {
          if (!execute.current) throw new Error(`WebMCP tool "${fields.name}" is no longer on the page.`);
          return execute.current(input, options);
        },
      });
    } catch (error) {
      console.error(`WebMCP: "${fields.name}" was not registered.`, error);
      return undefined;
    }
  }, [definition]);
}
