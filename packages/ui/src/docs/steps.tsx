import type * as React from "react";
import { cn } from "../lib/utils.js";

export interface StepsProps extends React.ComponentProps<"ol"> {}

export function Steps({ className, ...props }: StepsProps) {
  return (
    <ol
      data-slot="steps"
      className={cn(
        "my-6 ml-3 flex flex-col gap-6 border-l border-border pl-6 [counter-reset:doc-step]",
        className,
      )}
      {...props}
    />
  );
}

export interface StepProps extends Omit<React.ComponentProps<"li">, "title"> {
  title: React.ReactNode;
  headingAs?: "h2" | "h3" | "h4";
}

export function Step({ title, headingAs: Heading = "h3", className, children, ...props }: StepProps) {
  return (
    <li
      data-slot="step"
      className={cn(
        "relative flex flex-col gap-2 [counter-increment:doc-step] before:absolute before:-left-[2.25rem] before:top-0 before:flex before:size-6 before:items-center before:justify-center before:rounded-full before:border before:border-border before:bg-muted before:font-mono before:text-xs before:font-medium before:text-foreground before:content-[counter(doc-step)]",
        className,
      )}
      {...props}
    >
      <Heading className="text-base font-semibold leading-6 tracking-tight text-foreground">{title}</Heading>
      <div className="text-sm leading-relaxed text-muted-foreground">{children}</div>
    </li>
  );
}
