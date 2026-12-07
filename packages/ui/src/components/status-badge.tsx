import { Check, CircleX, Loader2, Lock, TriangleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";
import { Badge } from "./badge.js";

// What a thing is doing, said the same way in every list: failed, needs attention (expiring, paused by a limit),
// running, done, or a plain state (Paused, Expired, Revoked). Each but neutral has its own icon, so it doesn't rest
// on colour alone.
export type Status = "failed" | "attention" | "running" | "done" | "neutral";

const statusClasses: Record<Status, string> = {
  failed: "bg-destructive/10 text-destructive dark:bg-destructive/20",
  attention: "bg-caution/10 text-caution dark:bg-caution/15",
  running: "",
  done: "",
  neutral: "",
};

function StatusIcon({ status }: { status: Status }) {
  switch (status) {
    case "failed":
      return <CircleX aria-hidden />;
    case "attention":
      return <TriangleAlert aria-hidden />;
    case "running":
      return <Loader2 aria-hidden className="animate-spin motion-reduce:animate-none" />;
    case "done":
      return <Check aria-hidden />;
    case "neutral":
      return null;
  }
}

export function StatusBadge({
  status,
  className,
  children,
  ...props
}: { status: Status } & Omit<ComponentProps<typeof Badge>, "variant">) {
  return (
    <Badge
      variant="secondary"
      data-status={status}
      className={cn(statusClasses[status], className)}
      {...props}
    >
      <StatusIcon status={status} />
      {children}
    </Badge>
  );
}

// A lock badge beside what a plan gates, which reads as "needs <plan>": the prefix is sr-only, not an aria-label on
// the control, so the control's name still starts with the text it shows. "Locked" when no plan name is given.
export function PlanBadge({
  plan,
  ...props
}: { plan: string } & Omit<ComponentProps<typeof Badge>, "variant" | "children">) {
  return (
    <StatusBadge status="neutral" {...props}>
      <Lock aria-hidden />
      <span className="sr-only">{plan ? "needs " : ""}</span>
      {plan || "Locked"}
    </StatusBadge>
  );
}
