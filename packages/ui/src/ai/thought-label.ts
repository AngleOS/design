// What a model's thinking is called on its folded line: under way, or how long it took. A thought with no time, such
// as one saved before its time was kept, took no time we know of.
export function thoughtLabel(streaming: boolean, ms: number | undefined): string {
  if (streaming) return "Thinking…";
  if (ms === undefined) return "Thoughts";
  if (ms < 1000) return "Thought for less than a second";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `Thought for ${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.round(seconds / 60);
  return `Thought for ${minutes} minute${minutes === 1 ? "" : "s"}`;
}
