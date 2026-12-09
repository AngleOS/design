"use client";

import type { ComponentProps } from "react";
import { Button } from "./button.js";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip.js";

type Props = ComponentProps<typeof Button> & { label: string };

// An icon button that names itself in a tooltip on hover and keyboard focus, and to screen readers. Other props,
// such as a dialog trigger's, go to the button. It brings its own tooltip provider, so it works wherever it renders.
// It's type="button" unless told otherwise, so inside a form it never submits it (design#83); one rendered asChild
// takes its child's type.
export function IconAction({ label, children, ...props }: Props) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" type={props.asChild ? undefined : "button"} aria-label={label} {...props}>
            {children}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
