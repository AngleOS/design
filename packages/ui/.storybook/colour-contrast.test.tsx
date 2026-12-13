// Every story under one theme, scheme or Angle colourway (`vitest.config.ts`, project `themes`, one instance each but
// neutral light): rendered without its play function and checked by axe's colour rules alone. Behaviour doesn't change
// with the theme, so play functions and every other axe rule run once, in neutral light (project `storybook`). One
// file for all the stories keeps the browser's per-file setup to once a theme.
import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import { cleanup, render } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, inject, test } from "vitest";
import preview from "./preview.js";

declare module "vitest" {
  export interface ProvidedContext {
    "storybook/test-initial-globals": { theme: string; scheme: string; colourway: string };
  }
}

type StoriesFile = Parameters<typeof composeStories>[0];

// The axe rules whose result depends on the theme's colours.
const colourRules = ["color-contrast", "link-in-text-block"];

setProjectAnnotations(preview);
const initialGlobals = inject("storybook/test-initial-globals");
// The stories main.ts serves: the library's, Print & Merch, and Storybook's own (the Welcome sections).
const files = import.meta.glob<StoriesFile>(["../src/**/*.stories.tsx", "./*.stories.tsx", "./print/**/*.stories.tsx"], { eager: true });
afterEach(cleanup);

// What fades in as it mounts (a toast, from its @starting-style) is checked once it's there: axe skips what is still
// transparent. Looping spinners never finish, so only finite animations count.
async function settled() {
  for (let round = 0; round < 3; round++) {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const running = document
      .getAnimations()
      .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));
    if (running.length === 0) return;
    await Promise.all(running.map((a) => a.finished.catch(() => {})));
  }
}

for (const file of Object.values(files)) {
  for (const [name, Story] of Object.entries(composeStories(file, { initialGlobals }))) {
    test(`${file.default.title} › ${name}`, async () => {
      await Story.load();
      render(<Story />);
      await settled();
      const { violations } = await axe.run(document.body, {
        runOnly: { type: "rule", values: colourRules },
        resultTypes: ["violations"],
      });
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(" ")}: ${n.failureSummary}`))).toEqual([]);
    });
  }
}
