"use client";
// useWebMcpTool(): registerWebMcpTool() for as long as a component is mounted. The tool registers again only when its
// name, description, schema or annotations change; `execute` is read when the agent calls it, so an inline function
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

/** Registers `tool` while the component is mounted; pass null or false to register nothing. */
export function useWebMcpTool<Input = Record<string, unknown>>(tool: WebMcpTool<Input> | null | false): void {
  const execute = useRef(tool ? tool.execute : undefined);
  useEffect(() => {
    execute.current = tool ? tool.execute : undefined;
  });
  const definition = tool ? JSON.stringify([tool.name, tool.title, tool.description, tool.inputSchema, tool.annotations]) : "";
  useEffect(() => {
    if (!definition) return;
    const [name, title, description, inputSchema, annotations] = JSON.parse(definition) as [
      string,
      string | undefined,
      string,
      WebMcpTool["inputSchema"],
      WebMcpTool["annotations"],
    ];
    return registerWebMcpTool<Input>({
      name,
      ...(title !== undefined && { title }),
      description,
      ...(inputSchema && { inputSchema }),
      ...(annotations && { annotations }),
      execute: (input, options) => {
        if (!execute.current) throw new Error(`WebMCP tool "${name}" is no longer on the page.`);
        return execute.current(input, options);
      },
    });
  }, [definition]);
}
