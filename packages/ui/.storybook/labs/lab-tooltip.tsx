// design#147's tooltip behind a feature check: the CSS version (css-tooltip.tsx) where the browser has popovers and
// anchor positioning, Radix's Tooltip elsewhere. Storybook only.
import { useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../src/components/tooltip.js";
import { CssTooltip, supportsCssTooltip, type Side, type TriggerProps } from "./css-tooltip.js";

type Mode = "auto" | "css" | "radix";

const noSubscribe = () => () => {};

/**
 * `mode` forces one implementation for comparison; "auto" picks CSS where the browser has it, after hydration (the
 * server renders the Radix version, which is the trigger alone until it opens).
 */
export function LabTooltip({
  content,
  side = "top",
  mode = "auto",
  children,
}: {
  content: ReactNode;
  side?: Side;
  mode?: Mode;
  children: ReactElement<TriggerProps>;
}) {
  const supported = useSyncExternalStore(noSubscribe, supportsCssTooltip, () => false);
  if (mode === "radix" || (mode === "auto" && !supported)) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side}>{content}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <CssTooltip content={content} side={side}>
      {children}
    </CssTooltip>
  );
}
