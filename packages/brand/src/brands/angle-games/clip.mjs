import { createRequire } from "node:module";
const ClipperLib = createRequire(import.meta.url)("clipper-lib");
import { area } from "./geom.mjs";

const SCALE = 1e5;
const toClip = (r) => r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }));
const fromClip = (p) => p.map((q) => [q.X / SCALE, q.Y / SCALE]);

function offset(rings, delta, arcTol) {
  const co = new ClipperLib.ClipperOffset(2, arcTol * SCALE);
  for (const r of rings) co.AddPath(toClip(r), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const sol = new ClipperLib.Paths();
  co.Execute(sol, delta * SCALE);
  return sol.map(fromClip);
}

/** Even-odd rings (a polygon soup) → offset by delta with round joins. */
// Clipper reads orientation as outer/hole. Angle's paths mix orientations, so give every ring the same one.
const orient = (r) => (area(r) < 0 ? r.slice().reverse() : r);

export function buffer(rings, delta) {
  rings = rings.map(orient);
  // normalise orientation doesn't matter for ClipperOffset closed polygons; it uses orientation to decide.
  return offset(rings, delta, 0.002);
}

/** shapely's _soften: erode r, dilate r, dilate r, erode r — rounds every corner by r. */
export function soften(rings, r) {
  let g = buffer(rings, -r);
  g = buffer(g, r);
  g = buffer(g, r);
  g = buffer(g, -r);
  return g;
}

const f = (x) => (Math.round(x * 1000) / 1000).toString();
export const ringsPath = (rings) => rings.map((r) => "M" + r.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z").join("");
