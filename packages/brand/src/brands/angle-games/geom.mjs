// Path geometry for the Angle Games mark variations: Angle's own path data flattened to polygons, then corners
// rounded by a polygon offset with round joins (the same result as shapely's buffer). No dependencies.

const TOK = /[MLCZmlczHhVv]|-?\d*\.?\d+(?:e-?\d+)?/g;

function bez(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
      u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]]);
  }
  return out;
}

/** Subpaths of absolute M/L/C/Z/H/V path data, as point rings. */
export function subpaths(d, steps = 24) {
  const t = d.match(TOK) ?? [];
  let i = 0; const subs = []; let cur = null; let pos = [0, 0];
  const num = () => Number(t[i++]);
  while (i < t.length) {
    const c = t[i++];
    if (c === "M") { if (cur) subs.push(cur); pos = [num(), num()]; cur = [pos]; }
    else if (c === "L") { pos = [num(), num()]; cur.push(pos); }
    else if (c === "H") { pos = [num(), pos[1]]; cur.push(pos); }
    else if (c === "V") { pos = [pos[0], num()]; cur.push(pos); }
    else if (c === "C") { const p1 = [num(), num()], p2 = [num(), num()], p3 = [num(), num()]; cur.push(...bez(pos, p1, p2, p3, steps)); pos = p3; }
    else if (c === "Z" || c === "z") { /* closed */ }
    else throw new Error(`unsupported path command ${c}`);
  }
  if (cur) subs.push(cur);
  return subs.map(clean);
}

function clean(ring) {
  const out = [];
  for (const p of ring) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < 1e-9) out.pop();
  return out;
}

export const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

function inside(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Rings → polygons with holes, by even-odd nesting (Angle's icon paths are even-odd filled). */
export function polygons(rings) {
  const rs = rings.filter((r) => r.length >= 3);
  const depth = rs.map((r, i) => rs.filter((o, j) => j !== i && inside(r[0], o)).length);
  const polys = [];
  rs.forEach((r, i) => { if (depth[i] % 2 === 0) polys.push({ outer: r, holes: [] }); });
  rs.forEach((r, i) => {
    if (depth[i] % 2 === 0) return;
    // its parent: the containing ring one level up
    const parent = rs.findIndex((o, j) => depth[j] === depth[i] - 1 && inside(r[0], o));
    const poly = polys[rs.slice(0, parent + 1).filter((_, j) => depth[j] % 2 === 0).length - 1];
    poly.holes.push(r);
  });
  return polys;
}

/** Offset one ring by d (>0 grows the filled side of a CCW ring... orientation handled by caller). Round joins. */
function offsetRing(ring, d, quadSegs = 12) {
  // work on a CCW ring so that the interior is on the left; offset by -d moves outward for CW? We'll normalise to CCW.
  let r = ring.slice();
  const ccw = area(r) > 0;
  if (!ccw) r.reverse();
  const n = r.length;
  const out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); return [dy / l, -dx / l]; }; // right normal (outward for CCW)
  for (let i = 0; i < n; i++) {
    const p = r[i], a = r[(i - 1 + n) % n], b = r[(i + 1) % n];
    const n1 = nrm(a, p), n2 = nrm(p, b);
    const q1 = [p[0] + n1[0] * d, p[1] + n1[1] * d];
    const q2 = [p[0] + n2[0] * d, p[1] + n2[1] * d];
    // turn direction: cross of edge directions
    const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]];
    const cross = e1[0] * e2[1] - e1[1] * e2[0];
    const convexForOffset = d > 0 ? cross < 0 : cross > 0; // expanding a CCW ring: right turns are convex? CCW polygon interior left; convex vertex turns left (cross>0). Expanding outward at convex vertex needs arc.
    if (Math.abs(cross) < 1e-12) { out.push(q1); continue; }
    if (convexForOffset) {
      // arc around p from q1 to q2
      let a1 = Math.atan2(q1[1] - p[1], q1[0] - p[0]);
      let a2 = Math.atan2(q2[1] - p[1], q2[0] - p[0]);
      let da = a2 - a1;
      // choose the short sweep consistent with the join
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const steps = Math.max(1, Math.ceil((Math.abs(da) / (Math.PI / 2)) * quadSegs));
      for (let s = 0; s <= steps; s++) { const ang = a1 + (da * s) / steps; out.push([p[0] + Math.abs(d) * Math.cos(ang), p[1] + Math.abs(d) * Math.sin(ang)]); }
    } else {
      // concave: intersection of the two offset lines (a miter point); keeps the corner
      const den = e1[0] * e2[1] - e1[1] * e2[0];
      const t = ((q2[0] - q1[0]) * e2[1] - (q2[1] - q1[1]) * e2[0]) / den;
      out.push([q1[0] + e1[0] * t, q1[1] + e1[1] * t]);
    }
  }
  return out;
}

// ---- polygon boolean via polygon-clipping-free approach: round corners by offset algebra on clipper? Use martinez? 
