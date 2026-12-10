"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useScrollEdges } from "../hooks/use-scroll-edges.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group.js";

export type Segment<T extends string> = { value: T; label: ReactNode; disabled?: boolean };

// One choice of a few, all in view: a list's filter (All · Running · Failed) or a view (Grid · List). The picked
// segment is raised out of a muted track. One is always picked: tapping it again keeps it, where a ToggleGroup of one
// would clear it. label names the choice for a screen reader, which hears radio buttons. haptics gives a tap on another
// segment a haptic (Haptic); the picked one stays silent, as it doesn't change.
export function SegmentedControl<T extends string>({
  label,
  value,
  onValueChange,
  segments,
  className,
  haptics = false,
}: {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  segments: readonly Segment<T>[];
  className?: string;
  haptics?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(track);
  // On a phone the track scrolls: a filter picked by the page's address could start out of view.
  useLayoutEffect(() => {
    const box = track.current;
    const picked = box?.querySelector("[data-state=on]");
    if (!box || !picked) return;
    const { left, right } = box.getBoundingClientRect();
    const segment = picked.getBoundingClientRect();
    if (segment.right > right) box.scrollLeft += segment.right - right;
    else if (segment.left < left) box.scrollLeft -= left - segment.left;
    edges.update();
  }, [value]);

  return (
    <div className={cn("relative inline-flex max-w-full overflow-hidden rounded-lg", className)}>
      <ToggleGroup
        ref={track}
        type="single"
        aria-label={label}
        value={value}
        onValueChange={(next) => next && onValueChange(next as T)}
        onScroll={edges.update}
        spacing={0.5}
        className="no-scrollbar h-(--control) pointer-coarse:h-12 w-full overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-lg bg-muted p-0.5"
      >
        {segments.map((segment) => (
          <ToggleGroupItem
            key={segment.value}
            value={segment.value}
            disabled={segment.disabled}
            className="h-full shrink-0 grow rounded-md px-2.5 text-muted-foreground hover:bg-transparent pointer-coarse:min-w-11 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {segment.label}
            {haptics && <Haptic effect="selection" silent={segment.value === value} />}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {edges.left && (
        <div
          data-fade="left"
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-linear-to-r from-muted to-transparent"
        />
      )}
      {edges.right && (
        <div
          data-fade="right"
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-linear-to-l from-muted to-transparent"
        />
      )}
    </div>
  );
}
