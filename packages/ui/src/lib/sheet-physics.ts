// The arithmetic of a bottom sheet under the finger, pure so it can be tested without a browser. Positions are offsets
// in px below where the sheet sits at its tallest detent: 0 at the tallest, larger further down, negative above it.

// How hard the sheet resists a drag past its tallest detent: UIScrollView's rubber-band constant.
export const rubberBandCoefficient = 0.55;
// How far ahead a release is projected: where the sheet would coast to in this long at its release speed. A flick
// lands further on than a slow drag let go at the same place.
export const releaseProjectionMs = 200;
// Only the last stretch of a drag says how fast it was let go: a finger that stopped before lifting has no speed.
export const velocitySampleMs = 100;
// A release faster than this counts as this fast: one stray event a millisecond after the last can't fling the sheet.
export const maxVelocityPxPerMs = 4;
// A projection past the lowest detent by this much closes the sheet (BottomSheet's swipeCloseDistancePx).
export const closeDistancePx = 80;

// rubberBand is how far the sheet moves for a finger `overshoot` px past its limit: about half as far at first, then
// less and less, approaching but never reaching `room`.
export function rubberBand(
  overshoot: number,
  room: number,
  coefficient = rubberBandCoefficient,
): number {
  if (overshoot <= 0 || room <= 0) return 0;
  return (1 - 1 / ((overshoot * coefficient) / room + 1)) * room;
}

export type DragSample = { y: number; t: number };

// releaseVelocity is the finger's speed in px/ms (positive downward) over the last velocitySampleMs before it lifted.
export function releaseVelocity(samples: readonly DragSample[], windowMs = velocitySampleMs): number {
  const last = samples.at(-1);
  if (!last) return 0;
  const first = samples.find((sample) => sample.t >= last.t - windowMs) ?? last;
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return Math.max(-maxVelocityPxPerMs, Math.min(maxVelocityPxPerMs, (last.y - first.y) / dt));
}

export function projectRelease(
  position: number,
  velocity: number,
  projectionMs = releaseProjectionMs,
): number {
  return position + velocity * projectionMs;
}

// detentOffsets turns detent heights in px into their offsets below the tallest.
export function detentOffsets(heights: readonly number[]): number[] {
  const tallest = Math.max(0, ...heights);
  return heights.map((height) => tallest - height);
}

// snapTarget is the index of the detent a sheet released at `position` with `velocity` settles at, or -1 to close it:
// the release is projected ahead, then lands on the nearest detent, or closes once it is past the lowest one by
// closeDistance.
export function snapTarget({
  offsets,
  position,
  velocity,
  closeDistance = closeDistancePx,
  projectionMs = releaseProjectionMs,
}: {
  offsets: readonly number[];
  position: number;
  velocity: number;
  closeDistance?: number;
  projectionMs?: number;
}): number {
  if (offsets.length === 0) return -1;
  const projected = projectRelease(position, velocity, projectionMs);
  if (projected >= Math.max(...offsets) + closeDistance) return -1;
  let nearest = 0;
  offsets.forEach((offset, index) => {
    if (Math.abs(offset - projected) < Math.abs(offsets[nearest]! - projected)) nearest = index;
  });
  return nearest;
}
