// Every story under each other theme, scheme and Angle colourway (`themeGlobals`, below), rendered without its play
// function and checked by axe's colour rules alone (`vitest.config.ts`, project `themes`). Behaviour doesn't change with
// the theme, so play functions and every other axe rule run once, in neutral light (project `storybook`). The eleven
// run in one Chromium page, one after another, so the page, Vite and the stories load once (design#384): one test a
// story and theme, named for both, as eleven browser instances of this file had.
import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import { cleanup, render } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, test } from "vitest";
import preview from "./preview.js";

type StoriesFile = Parameters<typeof composeStories>[0];

// The globals preview.tsx reads, for every theme, scheme and colourway but neutral light. An Angle colourway forces
// its own scheme (preview.tsx).
const themeGlobals = [
  { theme: "neutral", scheme: "dark", colourway: "default" },
  { theme: "angle", scheme: "light", colourway: "default" },
  { theme: "angle", scheme: "dark", colourway: "default" },
  { theme: "demo", scheme: "light", colourway: "default" },
  { theme: "demo", scheme: "dark", colourway: "default" },
  { theme: "angle-games", scheme: "light", colourway: "default" },
  { theme: "angle-games", scheme: "dark", colourway: "default" },
  { theme: "angle", scheme: "dark", colourway: "jet" },
  { theme: "angle", scheme: "dark", colourway: "castleton" },
  { theme: "angle", scheme: "light", colourway: "pear" },
  { theme: "angle", scheme: "light", colourway: "silver" },
];

// The axe rules whose result depends on the theme's colours.
const colourRules = ["color-contrast", "link-in-text-block"];

setProjectAnnotations(preview);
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

for (const initialGlobals of themeGlobals) {
  const { theme, scheme, colourway } = initialGlobals;
  describe(colourway === "default" ? `${theme} ${scheme}` : `${theme} ${colourway}`, () => {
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
  });
}
