"use client";

import { useEffect, useRef } from "react";

// Calls poll on an interval while active, for a page whose data is still changing. A hidden tab doesn't poll; showing
// it polls at once, since minutes may have passed.
export function usePollWhileVisible(poll: () => void, active: boolean, everyMs = 5000) {
  const latest = useRef(poll);
  useEffect(() => {
    latest.current = poll;
  });

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const pause = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const resume = () => {
      if (timer === undefined) timer = setInterval(() => latest.current(), everyMs);
    };
    const follow = () => {
      if (document.hidden) {
        pause();
        return;
      }
      latest.current();
      resume();
    };

    if (!document.hidden) resume();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      pause();
    };
  }, [active, everyMs]);
}
