"use client";

import { CircleCheck, CircleX, ShieldQuestion } from "lucide-react";
import { type ComponentProps, createContext, type ReactNode, useContext } from "react";
import { Button } from "../components/button.js";

// A tool call that waits for the user's approval: it asks with its actions until they decide, then says what they
// decided.

export type ConfirmationDecision = "allow" | "always" | "deny";

const ConfirmationContext = createContext<ConfirmationDecision | undefined>(undefined);

// label names the region, such as "Allow send?"; decision is unset until the user makes one.
export function Confirmation({
  label,
  decision,
  children,
}: {
  label: string;
  decision?: ConfirmationDecision;
  children: ReactNode;
}) {
  return (
    <ConfirmationContext value={decision}>
      <section
        aria-label={label}
        data-decision={decision ?? "requested"}
        className="not-prose my-2 grid gap-3 rounded-2xl border bg-muted/40 p-4 text-sm"
      >
        {children}
      </section>
    </ConfirmationContext>
  );
}

export function ConfirmationRequest({ children }: { children: ReactNode }) {
  if (useContext(ConfirmationContext)) return null;
  return (
    <p className="flex items-center gap-2 font-medium">
      <ShieldQuestion aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function ConfirmationAccepted({ children }: { children: ReactNode }) {
  const decision = useContext(ConfirmationContext);
  if (decision !== "allow" && decision !== "always") return null;
  return (
    <p className="flex items-center gap-2 font-medium">
      <CircleCheck aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function ConfirmationRejected({ children }: { children: ReactNode }) {
  if (useContext(ConfirmationContext) !== "deny") return null;
  return (
    <p className="flex items-center gap-2 font-medium text-muted-foreground">
      <CircleX aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function ConfirmationActions({ children }: { children: ReactNode }) {
  if (useContext(ConfirmationContext)) return null;
  return <div className="flex flex-wrap justify-end gap-2">{children}</div>;
}

export function ConfirmationAction({ type = "button", ...props }: ComponentProps<typeof Button>) {
  return <Button type={props.asChild ? undefined : type} {...props} />;
}
