"use client";

import { Mic, Square } from "lucide-react";
import { Button } from "../components/button.js";
import { Spinner } from "../components/spinner.js";
import { cn } from "../lib/utils.js";

export type DictationState = "idle" | "starting" | "recording" | "transcribing";

const labels: Record<DictationState, string> = {
  idle: "Dictate",
  starting: "Starting microphone",
  recording: "Stop dictating",
  transcribing: "Transcribing",
};

/**
 * Dictation's button, for AIComposer's trailing: a microphone that starts it, Stop while recording, a spinner while
 * the microphone starts or the words are written down. One button throughout, aria-disabled while it waits: one that
 * is swapped or turns disabled drops the focus. The recording and transcribing are the app's.
 */
export function DictateButton({
  state,
  onStart,
  onStop,
  className,
}: {
  state: DictationState;
  onStart: () => void;
  onStop: () => void;
  className?: string;
}) {
  const recording = state === "recording";
  const waiting = state === "starting" || state === "transcribing";
  return (
    <Button
      type="button"
      data-slot="dictate-button"
      data-state={state}
      variant={recording ? "destructive" : "ghost"}
      size="icon"
      className={cn("rounded-full aria-disabled:opacity-50", className)}
      aria-label={labels[state]}
      aria-disabled={waiting || undefined}
      onClick={waiting ? undefined : recording ? onStop : onStart}
    >
      {waiting ? (
        <Spinner aria-hidden role={undefined} aria-label={undefined} />
      ) : recording ? (
        <Square className="fill-current" />
      ) : (
        <Mic />
      )}
    </Button>
  );
}
