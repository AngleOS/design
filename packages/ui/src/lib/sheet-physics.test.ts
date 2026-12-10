import { describe, expect, it } from "vitest";
import {
  closeDistancePx,
  detentOffsets,
  maxVelocityPxPerMs,
  projectRelease,
  releaseVelocity,
  rubberBand,
  snapTarget,
} from "./sheet-physics.js";

describe("rubberBand", () => {
  it("moves about half as far as the finger at first, then less and less, never reaching its room", () => {
    expect(rubberBand(0, 300)).toBe(0);
    expect(rubberBand(-10, 300)).toBe(0);
    expect(rubberBand(2, 300)).toBeCloseTo(2 * 0.55, 1);
    // Each further 100 px of finger moves the sheet less than the 100 px before it.
    const steps = [0, 100, 200, 300, 400].map((overshoot) => rubberBand(overshoot, 300));
    for (let i = 2; i < steps.length; i++) {
      expect(steps[i]! - steps[i - 1]!).toBeLessThan(steps[i - 1]! - steps[i - 2]!);
    }
    expect(rubberBand(1e9, 300)).toBeLessThan(300);
    expect(rubberBand(100, 0)).toBe(0);
  });
});

describe("releaseVelocity", () => {
  it("is the speed over the drag's last 100 ms, in px/ms, positive downward", () => {
    const samples = [
      { y: 0, t: 0 },
      { y: 10, t: 200 },
      { y: 30, t: 260 },
      { y: 70, t: 300 },
    ];
    // Only the samples from t = 200 count: (70 - 10) / 100.
    expect(releaseVelocity(samples)).toBeCloseTo(0.6);
    expect(releaseVelocity([{ y: 300, t: 0 }, { y: 100, t: 50 }])).toBeCloseTo(-4);
  });

  it("is zero for a finger that stopped before lifting, a single sample or a zero-duration drag", () => {
    expect(releaseVelocity([{ y: 0, t: 0 }, { y: 100, t: 50 }, { y: 100, t: 400 }])).toBe(0);
    expect(releaseVelocity([{ y: 40, t: 10 }])).toBe(0);
    expect(releaseVelocity([])).toBe(0);
    expect(releaseVelocity([{ y: 0, t: 5 }, { y: 200, t: 5 }])).toBe(0);
  });

  it("caps a flick at maxVelocityPxPerMs", () => {
    expect(releaseVelocity([{ y: 0, t: 0 }, { y: 500, t: 1 }])).toBe(maxVelocityPxPerMs);
    expect(releaseVelocity([{ y: 500, t: 0 }, { y: 0, t: 1 }])).toBe(-maxVelocityPxPerMs);
  });
});

describe("projectRelease", () => {
  it("adds 200 ms of the release speed to where the sheet was let go", () => {
    expect(projectRelease(100, 0)).toBe(100);
    expect(projectRelease(100, 1)).toBe(300);
    expect(projectRelease(100, -0.5)).toBe(0);
    expect(projectRelease(100, 1, 50)).toBe(150);
  });
});

describe("detentOffsets", () => {
  it("measures each detent down from the tallest", () => {
    expect(detentOffsets([400, 680])).toEqual([280, 0]);
    expect(detentOffsets([680, 200, 400])).toEqual([0, 480, 280]);
    expect(detentOffsets([0])).toEqual([0]);
  });
});

describe("snapTarget", () => {
  // A phone 800 px tall: medium is 400 px, large 680 px.
  const offsets = [280, 0];

  it("lands a slow release on the nearest detent", () => {
    expect(snapTarget({ offsets, position: 150, velocity: 0 })).toBe(0);
    expect(snapTarget({ offsets, position: 130, velocity: 0 })).toBe(1);
    expect(snapTarget({ offsets, position: -40, velocity: 0 })).toBe(1);
  });

  it("projects a flick ahead, so a short fast drag reaches the next detent", () => {
    // Let go 60 px up from medium: alone it falls back, flicked at 1 px/ms it projects to 20 px and reaches large.
    expect(snapTarget({ offsets, position: 220, velocity: 0 })).toBe(0);
    expect(snapTarget({ offsets, position: 220, velocity: -1 })).toBe(1);
    // A downward flick from large lands on medium.
    expect(snapTarget({ offsets, position: 40, velocity: 1 })).toBe(0);
  });

  it("closes once the projection passes the lowest detent by closeDistancePx", () => {
    expect(snapTarget({ offsets, position: 280 + closeDistancePx - 1, velocity: 0 })).toBe(0);
    expect(snapTarget({ offsets, position: 280 + closeDistancePx, velocity: 0 })).toBe(-1);
    // A 30 px flick down at 0.5 px/ms projects 130 px past medium.
    expect(snapTarget({ offsets, position: 310, velocity: 0.5 })).toBe(-1);
    // A hard flick from large closes it outright.
    expect(snapTarget({ offsets, position: 60, velocity: 2 })).toBe(-1);
    // An upward flick never closes, however far down it was let go.
    expect(snapTarget({ offsets, position: 400, velocity: -1 })).toBe(0);
  });

  it("treats a single detent as the sheet's own height: back to it, or closed", () => {
    expect(snapTarget({ offsets: [0], position: 30, velocity: 0 })).toBe(0);
    expect(snapTarget({ offsets: [0], position: 30, velocity: 0.3 })).toBe(-1);
    expect(snapTarget({ offsets: [0], position: 10, velocity: 0.3 })).toBe(0);
    expect(snapTarget({ offsets: [], position: 0, velocity: 0 })).toBe(-1);
  });
});
