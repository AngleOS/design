// Pure-JS 2D vector contour geometry for @angleos/print die-cut stickers.
// Computes smooth, self-intersection-free die-cut contours (Minkowski sum of convex hull + disk),
// parallel bleed contours, geometric badge/chamfer contours, and exact point-to-contour clearance checks.
// Runs identically in Node and browsers.

const KAPPA = 0.5522847498307936; // 4/3 * (sqrt(2) - 1)

/** Evaluates a cubic Bezier at parameter t in [0, 1]. */
function evalCubic(x0, y0, x1, y1, x2, y2, x3, y3, t) {
  const u = 1 - t;
  const u2 = u * u;
  const u3 = u2 * u;
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    u3 * x0 + 3 * u2 * t * x1 + 3 * u * t2 * x2 + t3 * x3,
    u3 * y0 + 3 * u2 * t * y1 + 3 * u * t2 * y2 + t3 * y3,
  ];
}

/** Samples M/L/C/Z path commands into an array of subpaths (each an array of [x, y] points). */
export function sampleCommands(commands, stepsPerCubic = 16) {
  const subpaths = [];
  let current = null;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  for (const c of commands) {
    if (c.type === "M") {
      if (current && current.length > 0) subpaths.push(current);
      cx = c.x;
      cy = c.y;
      sx = cx;
      sy = cy;
      current = [[cx, cy]];
    } else if (c.type === "L") {
      if (!current) current = [[cx, cy]];
      cx = c.x;
      cy = c.y;
      current.push([cx, cy]);
    } else if (c.type === "C") {
      if (!current) current = [[cx, cy]];
      const x0 = cx;
      const y0 = cy;
      for (let i = 1; i <= stepsPerCubic; i++) {
        current.push(evalCubic(x0, y0, c.x1, c.y1, c.x2, c.y2, c.x, c.y, i / stepsPerCubic));
      }
      cx = c.x;
      cy = c.y;
    } else if (c.type === "Z") {
      if (current && current.length > 0) {
        if (Math.hypot(cx - sx, cy - sy) > 1e-6) {
          current.push([sx, sy]);
        }
        subpaths.push(current);
      }
      current = null;
      cx = sx;
      cy = sy;
    }
  }
  if (current && current.length > 0) subpaths.push(current);
  return subpaths;
}

/** Computes the axis-aligned bounding box of a list of [x, y] points. */
export function pointsBbox(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * Collects dense boundary points for a list of artwork VectorOps (accounting for stroke half-width on stroked shapes).
 */
export function collectArtworkPoints(ops, { stepsPerCubic = 16 } = {}) {
  const points = [];
  const pushWithStroke = (x, y, halfStroke) => {
    if (halfStroke <= 0) {
      points.push([x, y]);
      return;
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      points.push([x + Math.cos(a) * halfStroke, y + Math.sin(a) * halfStroke]);
    }
  };

  for (const op of ops) {
    const hasFill = op.fill && op.fill !== "none";
    const hasStroke = op.stroke && op.stroke !== "none" && (op.strokeWidth ?? 0) > 0;
    if (!hasFill && !hasStroke) continue;
    const halfStroke = hasStroke ? op.strokeWidth / 2 : 0;

    if (op.type === "rect") {
      const corners = [
        [op.x, op.y],
        [op.x + op.w, op.y],
        [op.x + op.w, op.y + op.h],
        [op.x, op.y + op.h],
      ];
      for (const [px, py] of corners) pushWithStroke(px, py, halfStroke);
    } else if (op.type === "line") {
      pushWithStroke(op.x1, op.y1, halfStroke);
      pushWithStroke(op.x2, op.y2, halfStroke);
    } else if (op.type === "path" && Array.isArray(op.commands)) {
      const subpaths = sampleCommands(op.commands, stepsPerCubic);
      for (const sp of subpaths) {
        for (const [px, py] of sp) pushWithStroke(px, py, halfStroke);
      }
    }
  }
  return { points, bbox: pointsBbox(points) };
}

/** Signed double area of a polygon in SVG (y-down) coordinates (> 0 is visually clockwise). */
function signedDoubleArea(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}

/**
 * Computes the 2D convex hull of `points` using Andrew's monotone chain algorithm.
 * Returns vertices ordered with positive signed area in SVG y-down space (outward normal is (dy, -dx) / len).
 */
export function convexHull(points) {
  if (!points || points.length === 0) return [];
  const sorted = [...points].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  const unique = [];
  for (const p of sorted) {
    const prev = unique[unique.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-5) {
      unique.push(p);
    }
  }
  if (unique.length <= 2) return unique;

  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const lower = [];
  for (const p of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-7) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const p = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-7) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = [...lower, ...upper];
  if (hull.length >= 3 && signedDoubleArea(hull) < 0) hull.reverse();
  return hull;
}

/** Emits cubic Bezier commands approximating a circular arc of radius `r` from `startAngle` sweeping `+deltaAngle`. */
function arcCubics(cx, cy, r, startAngle, deltaAngle) {
  if (Math.abs(deltaAngle) < 1e-6 || r <= 0) return [];
  const segs = Math.max(1, Math.ceil(Math.abs(deltaAngle) / (Math.PI / 2)));
  const step = deltaAngle / segs;
  const alpha = (4 / 3) * Math.tan(step / 4);
  const out = [];
  for (let i = 0; i < segs; i++) {
    const a1 = startAngle + i * step;
    const a2 = a1 + step;
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const c2 = Math.cos(a2);
    const s2 = Math.sin(a2);
    out.push({
      type: "C",
      x1: cx + r * (c1 - alpha * s1),
      y1: cy + r * (s1 + alpha * c1),
      x2: cx + r * (c2 + alpha * s2),
      y2: cy + r * (s2 - alpha * c2),
      x: cx + r * c2,
      y: cy + r * s2,
    });
  }
  return out;
}

/** Exact 4-cubic-Bezier closed circle centered at (cx, cy) with radius `r`. */
export function circleContourCommands(cx, cy, r) {
  const k = r * KAPPA;
  return [
    { type: "M", x: cx + r, y: cy },
    { type: "C", x1: cx + r, y1: cy + k, x2: cx + k, y2: cy + r, x: cx, y: cy + r },
    { type: "C", x1: cx - k, y1: cy + r, x2: cx - r, y2: cy + k, x: cx - r, y: cy },
    { type: "C", x1: cx - r, y1: cy - k, x2: cx - k, y2: cy - r, x: cx, y: cy - r },
    { type: "C", x1: cx + k, y1: cy - r, x2: cx + r, y2: cy - k, x: cx + r, y: cy },
    { type: "Z" },
  ];
}

/**
 * Computes the exact C1-smooth Minkowski sum `hull ⊕ Disk(radius)` as closed M/L/C/Z commands.
 * Guarantees every vertex and interior point of `hull` lies strictly inside the resulting contour
 * by at least `radius`, with zero self-intersections and smooth circular corner fillets.
 */
export function offsetConvexPolygon(hullIn, radius) {
  if (!hullIn || hullIn.length === 0) {
    throw new Error("offsetConvexPolygon requires at least 1 vertex");
  }
  if (radius <= 0) {
    if (hullIn.length < 3) throw new Error("offsetConvexPolygon with radius <= 0 requires >= 3 vertices");
    return [
      { type: "M", x: hullIn[0][0], y: hullIn[0][1] },
      ...hullIn.slice(1).map(([x, y]) => ({ type: "L", x, y })),
      { type: "Z" },
    ];
  }
  if (hullIn.length === 1) {
    return circleContourCommands(hullIn[0][0], hullIn[0][1], radius);
  }
  if (hullIn.length === 2) {
    const [a, b] = hullIn;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return circleContourCommands(a[0], a[1], radius);
    const nx = dy / len;
    const ny = -dx / len;
    const ang1 = Math.atan2(ny, nx);
    const ang2 = Math.atan2(-ny, -nx);
    return [
      { type: "M", x: a[0] + nx * radius, y: a[1] + ny * radius },
      { type: "L", x: b[0] + nx * radius, y: b[1] + ny * radius },
      ...arcCubics(b[0], b[1], radius, ang1, Math.PI),
      { type: "L", x: a[0] - nx * radius, y: a[1] - ny * radius },
      ...arcCubics(a[0], a[1], radius, ang2, Math.PI),
      { type: "Z" },
    ];
  }

  const hull = signedDoubleArea(hullIn) < 0 ? [...hullIn].reverse() : hullIn;
  const n = hull.length;
  const normals = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = hull[i];
    const [x2, y2] = hull[(i + 1) % n];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    normals.push([dy / len, -dx / len]);
  }

  const commands = [];
  for (let i = 0; i < n; i++) {
    const [vx, vy] = hull[i];
    const [nx, ny] = normals[i];
    const [x2, y2] = hull[(i + 1) % n];
    const sx = vx + nx * radius;
    const sy = vy + ny * radius;
    const ex = x2 + nx * radius;
    const ey = y2 + ny * radius;

    if (i === 0) {
      commands.push({ type: "M", x: sx, y: sy });
    }
    commands.push({ type: "L", x: ex, y: ey });

    const nextIdx = (i + 1) % n;
    const [nnx, nny] = normals[nextIdx];
    const a1 = Math.atan2(ny, nx);
    const a2 = Math.atan2(nny, nnx);
    let delta = a2 - a1;
    while (delta < 0) delta += 2 * Math.PI;
    while (delta > 2 * Math.PI) delta -= 2 * Math.PI;
    if (delta > 1e-5 && delta < 2 * Math.PI - 1e-5) {
      commands.push(...arcCubics(x2, y2, radius, a1, delta));
    }
  }
  commands.push({ type: "Z" });
  return commands;
}

/**
 * Returns the convex core polygon for a rounded rectangle `[x, y, w, h]` with corner radius `r`.
 * Offsetting this core by `r` gives the exact rounded rectangle; offsetting by `r + bleed` gives its exact parallel bleed.
 */
export function roundedRectCore(x, y, w, h, r) {
  const cr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
  return [
    [x + cr, y + cr],
    [x + w - cr, y + cr],
    [x + w - cr, y + h - cr],
    [x + cr, y + h - cr],
  ];
}

/**
 * Returns the 5-vertex convex core polygon for a rounded rectangle `[x, y, w, h]` with a 45-degree top-right chamfer
 * of `chamfer` pt and corner fillet radius `r`.
 * Offsetting this core by `r` matches `[x, y, w, h]` with exact `chamfer` and `r`; offsetting by `r + bleed` gives exact parallel bleed.
 */
export function chamferedRoundedRectCore(x, y, w, h, chamfer, r) {
  const cr = Math.min(r, w / 4, h / 4);
  const shift = cr * (Math.SQRT2 - 1);
  const c = Math.max(chamfer, cr * 1.2);
  return [
    [x + cr, y + cr],
    [x + w - c - shift, y + cr],
    [x + w - cr, y + c + shift],
    [x + w - cr, y + h - cr],
    [x + cr, y + h - cr],
  ];
}

/** Ray-casting point-in-polygon check for a closed ring of [x, y] points. */
function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Minimum Euclidean distance from point (px, py) to line segment (ax, ay)-(bx, by). */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Measures whether every point in `artworkPoints` lies strictly inside the closed `contourCommands`
 * and computes the minimum Euclidean clearance (in pt) from any artwork point to the cut contour boundary.
 * Returns a negative `minClearancePt` if any point lies on or outside the contour.
 */
export function measureCutContourClearance(artworkPoints, contourCommands, { stepsPerCubic = 24 } = {}) {
  const subpaths = sampleCommands(contourCommands, stepsPerCubic);
  if (subpaths.length === 0 || subpaths[0].length < 3) {
    return { allInside: false, minClearancePt: -Infinity, outsideCount: artworkPoints.length, contourBbox: { x: 0, y: 0, w: 0, h: 0 } };
  }
  const ring = subpaths[0];
  const contourBbox = pointsBbox(ring);

  let minSignedDist = Infinity;
  let outsideCount = 0;

  for (const [px, py] of artworkPoints) {
    const inside = pointInRing(px, py, ring);
    let best = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      const d = distToSegment(px, py, ax, ay, bx, by);
      if (d < best) best = d;
    }
    const signed = inside ? best : -best;
    if (!inside) outsideCount++;
    if (signed < minSignedDist) minSignedDist = signed;
  }

  return {
    allInside: outsideCount === 0 && artworkPoints.length > 0,
    minClearancePt: Number.isFinite(minSignedDist) ? minSignedDist : 0,
    outsideCount,
    contourBbox,
  };
}
