// Pure-JS SVG vector parser and opentype.js text outliner for @angleos/print.
// Converts SVG logos (paths, shapes, transforms, and even <text>) and card typography into uniform
// cubic/linear path commands so both press PDFs and SVG mockups share identical, font-free geometry.

const KAPPA = 0.5522847498307936; // 4/3 * (sqrt(2) - 1) for exact circle-to-cubic-Bezier approximation

/** Formats a coordinate compactly for SVG and PDF output. */
export function fmt(v) {
  const r = Math.abs(v) < 1e-6 ? 0 : +v.toFixed(4);
  return String(r);
}

// ---------------------------------------------------------------- 2D affine transforms [a, b, c, d, e, f]

export const IDENTITY = [1, 0, 0, 1, 0, 0];

export function multiplyMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function matrixScale(m) {
  return Math.hypot(m[0], m[1]);
}

export function parseTransform(raw) {
  if (!raw) return IDENTITY;
  let m = IDENTITY;
  for (const match of raw.matchAll(/(translate|scale|rotate|matrix)\s*\(([^)]+)\)/gi)) {
    const fn = match[1].toLowerCase();
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let next = IDENTITY;
    if (fn === "translate") {
      next = [1, 0, 0, 1, nums[0] || 0, nums[1] || 0];
    } else if (fn === "scale") {
      const sx = nums[0] ?? 1;
      const sy = nums[1] ?? sx;
      next = [sx, 0, 0, sy, 0, 0];
    } else if (fn === "rotate") {
      const rad = ((nums[0] || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const [, cx, cy] = nums;
        next = multiplyMatrix([1, 0, 0, 1, cx, cy], multiplyMatrix([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy]));
      } else {
        next = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === "matrix" && nums.length === 6) {
      next = nums;
    }
    m = multiplyMatrix(m, next);
  }
  return m;
}

// ---------------------------------------------------------------- SVG path `d` parser -> absolute M/L/C/Z commands

function quadToCubic(x0, y0, qx, qy, x, y) {
  return {
    type: "C",
    x1: x0 + (2 / 3) * (qx - x0),
    y1: y0 + (2 / 3) * (qy - y0),
    x2: x + (2 / 3) * (qx - x),
    y2: y + (2 / 3) * (qy - y),
    x,
    y,
  };
}

/** Converts an SVG elliptical arc (A) segment into 1..4 cubic Bezier curves (W3C SVG 1.1 F.6.5). */
function arcToCubics(x1, y1, rxIn, ryIn, phiDeg, largeArc, sweep, x2, y2) {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-9) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-9 || ry < 1e-9) return [{ type: "L", x: x2, y: y2 }];

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(den > 0 ? num / den : 0);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const angle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const ratio = Math.min(1, Math.max(-1, dot / (len || 1)));
    return (ux * vy - uy * vx < 0 ? -1 : 1) * Math.acos(ratio);
  };

  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);
  const out = [];

  for (let i = 0; i < segs; i++) {
    const t1 = theta1 + i * delta;
    const t2 = t1 + delta;
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const c2 = Math.cos(t2);
    const s2 = Math.sin(t2);

    const p1x = c1 - alpha * s1;
    const p1y = s1 + alpha * c1;
    const p2x = c2 + alpha * s2;
    const p2y = s2 - alpha * c2;

    const map = (ux, uy) => [cosPhi * rx * ux - sinPhi * ry * uy + cx, sinPhi * rx * ux + cosPhi * ry * uy + cy];
    const [bx1, by1] = map(p1x, p1y);
    const [bx2, by2] = map(p2x, p2y);
    const [bx, by] = map(c2, s2);
    out.push({ type: "C", x1: bx1, y1: by1, x2: bx2, y2: by2, x: bx, y: by });
  }
  return out;
}

const PARAM_COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Parses an SVG path `d` attribute into absolute M / L / C / Z commands. */
export function parseSvgPathData(d) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  if (!tokens) return [];

  const cmds = [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let lastCx = 0;
  let lastCy = 0;
  let lastQx = 0;
  let lastQy = 0;
  let prevType = "";

  const nextNum = () => Number(tokens[i++]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      break;
    }
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const need = PARAM_COUNT[upper];
    if (need === undefined) break;
    if (upper === "Z") {
      cmds.push({ type: "Z" });
      x = sx;
      y = sy;
      prevType = "Z";
      cmd = "";
      continue;
    }
    if (i + need > tokens.length) break;

    if (upper === "M") {
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      x = nx;
      y = ny;
      sx = nx;
      sy = ny;
      cmds.push({ type: "M", x, y });
      cmd = rel ? "l" : "L";
      prevType = "M";
    } else if (upper === "L") {
      x = nextNum() + (rel ? x : 0);
      y = nextNum() + (rel ? y : 0);
      cmds.push({ type: "L", x, y });
      prevType = "L";
    } else if (upper === "H") {
      x = nextNum() + (rel ? x : 0);
      cmds.push({ type: "L", x, y });
      prevType = "H";
    } else if (upper === "V") {
      y = nextNum() + (rel ? y : 0);
      cmds.push({ type: "L", x, y });
      prevType = "V";
    } else if (upper === "C") {
      const x1 = nextNum() + (rel ? x : 0);
      const y1 = nextNum() + (rel ? y : 0);
      const x2 = nextNum() + (rel ? x : 0);
      const y2 = nextNum() + (rel ? y : 0);
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      cmds.push({ type: "C", x1, y1, x2, y2, x: nx, y: ny });
      lastCx = x2;
      lastCy = y2;
      x = nx;
      y = ny;
      prevType = "C";
    } else if (upper === "S") {
      const x1 = prevType === "C" || prevType === "S" ? 2 * x - lastCx : x;
      const y1 = prevType === "C" || prevType === "S" ? 2 * y - lastCy : y;
      const x2 = nextNum() + (rel ? x : 0);
      const y2 = nextNum() + (rel ? y : 0);
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      cmds.push({ type: "C", x1, y1, x2, y2, x: nx, y: ny });
      lastCx = x2;
      lastCy = y2;
      x = nx;
      y = ny;
      prevType = "S";
    } else if (upper === "Q") {
      const qx = nextNum() + (rel ? x : 0);
      const qy = nextNum() + (rel ? y : 0);
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      cmds.push(quadToCubic(x, y, qx, qy, nx, ny));
      lastQx = qx;
      lastQy = qy;
      x = nx;
      y = ny;
      prevType = "Q";
    } else if (upper === "T") {
      const qx = prevType === "Q" || prevType === "T" ? 2 * x - lastQx : x;
      const qy = prevType === "Q" || prevType === "T" ? 2 * y - lastQy : y;
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      cmds.push(quadToCubic(x, y, qx, qy, nx, ny));
      lastQx = qx;
      lastQy = qy;
      x = nx;
      y = ny;
      prevType = "T";
    } else if (upper === "A") {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const large = nextNum() !== 0;
      const sweep = nextNum() !== 0;
      const nx = nextNum() + (rel ? x : 0);
      const ny = nextNum() + (rel ? y : 0);
      cmds.push(...arcToCubics(x, y, rx, ry, rot, large, sweep, nx, ny));
      x = nx;
      y = ny;
      prevType = "A";
    }
  }
  return cmds;
}

/** Transforms M/L/Q/C/Z commands by 2D affine matrix `m` and elevates Q to C. */
export function transformCommands(commands, m) {
  const out = [];
  let cx = 0;
  let cy = 0;
  for (const c of commands) {
    if (c.type === "M") {
      const [x, y] = applyMatrix(m, c.x, c.y);
      cx = x;
      cy = y;
      out.push({ type: "M", x, y });
    } else if (c.type === "L") {
      const [x, y] = applyMatrix(m, c.x, c.y);
      cx = x;
      cy = y;
      out.push({ type: "L", x, y });
    } else if (c.type === "Q") {
      const [qx, qy] = applyMatrix(m, c.x1, c.y1);
      const [x, y] = applyMatrix(m, c.x, c.y);
      out.push(quadToCubic(cx, cy, qx, qy, x, y));
      cx = x;
      cy = y;
    } else if (c.type === "C") {
      const [x1, y1] = applyMatrix(m, c.x1, c.y1);
      const [x2, y2] = applyMatrix(m, c.x2, c.y2);
      const [x, y] = applyMatrix(m, c.x, c.y);
      out.push({ type: "C", x1, y1, x2, y2, x, y });
      cx = x;
      cy = y;
    } else if (c.type === "Z") {
      out.push({ type: "Z" });
    }
  }
  return out;
}

/** Converts M/L/C/Z commands back into an SVG `d` string. */
export function commandsToSvgPath(commands) {
  let d = "";
  for (const c of commands) {
    if (c.type === "M") d += `M${fmt(c.x)} ${fmt(c.y)}`;
    else if (c.type === "L") d += `L${fmt(c.x)} ${fmt(c.y)}`;
    else if (c.type === "C") d += `C${fmt(c.x1)} ${fmt(c.y1)} ${fmt(c.x2)} ${fmt(c.y2)} ${fmt(c.x)} ${fmt(c.y)}`;
    else if (c.type === "Z") d += "Z";
  }
  return d;
}

// ---------------------------------------------------------------- opentype.js text outlining

function textToGlyphs(font, text) {
  return [...String(text ?? "")].map((ch) => font.charToGlyph(ch));
}

/**
 * Outlines a string with an opentype.js Font instance into exact absolute M/L/C/Z path commands.
 * Supports kerning, tracking (`trackingEm`), and alignment (`left` | `center` | `right`).
 */
export function outlineText(font, text, { x = 0, y = 0, fontSize = 10, trackingEm = 0, align = "left", kerning = true } = {}) {
  const scale = fontSize / font.unitsPerEm;
  const glyphs = textToGlyphs(font, text);
  const track = trackingEm * fontSize;

  let totalWidth = 0;
  const positions = [];
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (kerning && i > 0) {
      totalWidth += font.getKerningValue(glyphs[i - 1], g) * scale;
    }
    positions.push(totalWidth);
    totalWidth += (g.advanceWidth ?? 0) * scale;
    if (i < glyphs.length - 1) totalWidth += track;
  }

  const startX = align === "center" ? x - totalWidth / 2 : align === "right" ? x - totalWidth : x;
  const commands = [];
  for (let i = 0; i < glyphs.length; i++) {
    const path = glyphs[i].getPath(startX + positions[i], y, fontSize);
    let px = 0;
    let py = 0;
    for (const c of path.commands) {
      if (c.type === "M") {
        commands.push({ type: "M", x: c.x, y: c.y });
        px = c.x;
        py = c.y;
      } else if (c.type === "L") {
        commands.push({ type: "L", x: c.x, y: c.y });
        px = c.x;
        py = c.y;
      } else if (c.type === "Q") {
        commands.push(quadToCubic(px, py, c.x1, c.y1, c.x, c.y));
        px = c.x;
        py = c.y;
      } else if (c.type === "C") {
        commands.push({ type: "C", x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, x: c.x, y: c.y });
        px = c.x;
        py = c.y;
      } else if (c.type === "Z") {
        commands.push({ type: "Z" });
      }
    }
  }

  const os2Cap = font.tables?.os2?.sCapHeight;
  const capHeight = (os2Cap && os2Cap > 0 ? os2Cap : font.ascender * 0.72) * scale;
  const ascent = font.ascender * scale;
  const descent = Math.abs(font.descender) * scale;

  return {
    commands,
    width: totalWidth,
    x: startX,
    y: y - capHeight,
    height: capHeight,
    capHeight,
    ascent,
    descent,
    bbox: { x: startX, y: y - capHeight, w: totalWidth, h: capHeight + descent * 0.35 },
  };
}

/** Measures the width in pt of `text` at `fontSize` without building full outline commands. */
export function measureTextWidth(font, text, { fontSize = 10, trackingEm = 0, kerning = true } = {}) {
  const scale = fontSize / font.unitsPerEm;
  const glyphs = textToGlyphs(font, text);
  const track = trackingEm * fontSize;
  let w = 0;
  for (let i = 0; i < glyphs.length; i++) {
    if (kerning && i > 0) w += font.getKerningValue(glyphs[i - 1], glyphs[i]) * scale;
    w += (glyphs[i].advanceWidth ?? 0) * scale;
    if (i < glyphs.length - 1) w += track;
  }
  return w;
}

// ---------------------------------------------------------------- SVG document parser -> vector shapes

function parseAttrs(raw) {
  const attrs = {};
  for (const m of raw.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[m[1]] = m[2] ?? m[3] ?? "";
  }
  if (attrs.style) {
    for (const part of attrs.style.split(";")) {
      const idx = part.indexOf(":");
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k && v) attrs[k] = v;
    }
  }
  return attrs;
}

function unescapeXml(s) {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function ellipseCommands(cx, cy, rx, ry) {
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  return [
    { type: "M", x: cx + rx, y: cy },
    { type: "C", x1: cx + rx, y1: cy + oy, x2: cx + ox, y2: cy + ry, x: cx, y: cy + ry },
    { type: "C", x1: cx - ox, y1: cy + ry, x2: cx - rx, y2: cy + oy, x: cx - rx, y: cy },
    { type: "C", x1: cx - rx, y1: cy - oy, x2: cx - ox, y2: cy - ry, x: cx, y: cy - ry },
    { type: "C", x1: cx + ox, y1: cy - ry, x2: cx + rx, y2: cy - oy, x: cx + rx, y: cy },
    { type: "Z" },
  ];
}

function rectCommands(x, y, w, h, rxIn = 0, ryIn = 0) {
  const rx = Math.min(rxIn || ryIn || 0, w / 2);
  const ry = Math.min(ryIn || rxIn || 0, h / 2);
  if (rx <= 0 || ry <= 0) {
    return [
      { type: "M", x, y },
      { type: "L", x: x + w, y },
      { type: "L", x: x + w, y: y + h },
      { type: "L", x, y: y + h },
      { type: "Z" },
    ];
  }
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  return [
    { type: "M", x: x + rx, y },
    { type: "L", x: x + w - rx, y },
    { type: "C", x1: x + w - rx + ox, y1: y, x2: x + w, y2: y + ry - oy, x: x + w, y: y + ry },
    { type: "L", x: x + w, y: y + h - ry },
    { type: "C", x1: x + w, y1: y + h - ry + oy, x2: x + w - rx + ox, y2: y + h, x: x + w - rx, y: y + h },
    { type: "L", x: x + rx, y: y + h },
    { type: "C", x1: x + rx - ox, y1: y + h, x2: x, y2: y + h - ry + oy, x: x, y: y + h - ry },
    { type: "L", x, y: y + ry },
    { type: "C", x1: x, y1: y + ry - oy, x2: x + rx - ox, y2: y, x: x + rx, y },
    { type: "Z" },
  ];
}

/**
 * Parses an SVG string into its viewBox and a flat list of transformed vector shapes (all `<path>`, `<rect>`,
 * `<circle>`, `<ellipse>`, `<line>`, `<polyline>`, `<polygon>`, and `<text>` outlined via `fallbackFont`).
 */
export function parseSvgToVectorShapes(svg, { fallbackFont } = {}) {
  const rootMatch = svg.match(/<svg\b([^>]*)>/i);
  if (!rootMatch) throw new Error("parseSvgToVectorShapes: missing <svg> root element");
  const rootAttrs = parseAttrs(rootMatch[1]);
  let vb = [0, 0, 100, 100];
  if (rootAttrs.viewBox) {
    const parts = rootAttrs.viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) vb = parts;
  } else if (rootAttrs.width && rootAttrs.height) {
    vb = [0, 0, parseFloat(rootAttrs.width), parseFloat(rootAttrs.height)];
  }

  const shapes = [];
  const stack = [
    {
      matrix: IDENTITY,
      fill: rootAttrs.fill ?? "#000000",
      stroke: rootAttrs.stroke ?? "none",
      strokeWidth: parseFloat(rootAttrs["stroke-width"] ?? "1") || 1,
      strokeLinecap: rootAttrs["stroke-linecap"] ?? "butt",
      strokeLinejoin: rootAttrs["stroke-linejoin"] ?? "miter",
      opacity: parseFloat(rootAttrs.opacity ?? "1") || 1,
      inDefs: false,
    },
  ];

  // Tokenize tags and text content while skipping <title>, <desc>, <defs>.
  const tagRe = /<\/?([a-zA-Z][\w:-]*)([^>]*?)\/?>|([^<]+)/g;
  let activeText = null;
  let skipDepth = 0;

  for (const m of svg.matchAll(tagRe)) {
    const [full, tagNameRaw, attrsRaw = "", textChunk] = m;
    if (textChunk !== undefined) {
      if (activeText) activeText.text += textChunk;
      continue;
    }
    const tag = tagNameRaw.toLowerCase();
    const isClose = full.startsWith("</");
    const isSelfClose = full.endsWith("/>");

    if (tag === "svg") continue;
    if (tag === "defs" || tag === "title" || tag === "desc" || tag === "metadata") {
      if (!isSelfClose) skipDepth += isClose ? -1 : 1;
      continue;
    }
    if (skipDepth > 0) continue;

    if (isClose) {
      if (tag === "text" && activeText) {
        const content = unescapeXml(activeText.text).replace(/\s+/g, " ").trim();
        if (content && fallbackFont) {
          const outlined = outlineText(fallbackFont, content, {
            x: activeText.x,
            y: activeText.y,
            fontSize: activeText.fontSize,
            align: activeText.align,
          });
          if (outlined.commands.length > 0) {
            shapes.push({
              commands: transformCommands(outlined.commands, activeText.state.matrix),
              fill: activeText.state.fill,
              stroke: activeText.state.stroke,
              strokeWidth: activeText.state.strokeWidth * matrixScale(activeText.state.matrix),
              strokeLinecap: activeText.state.strokeLinecap,
              strokeLinejoin: activeText.state.strokeLinejoin,
              opacity: activeText.state.opacity,
            });
          }
        }
        activeText = null;
      }
      if (tag === "g" && stack.length > 1) stack.pop();
      continue;
    }

    const attrs = parseAttrs(attrsRaw);
    const parent = stack[stack.length - 1];
    const state = {
      matrix: attrs.transform ? multiplyMatrix(parent.matrix, parseTransform(attrs.transform)) : parent.matrix,
      fill: attrs.fill !== undefined ? attrs.fill : parent.fill,
      stroke: attrs.stroke !== undefined ? attrs.stroke : parent.stroke,
      strokeWidth: attrs["stroke-width"] !== undefined ? parseFloat(attrs["stroke-width"]) : parent.strokeWidth,
      strokeLinecap: attrs["stroke-linecap"] ?? parent.strokeLinecap,
      strokeLinejoin: attrs["stroke-linejoin"] ?? parent.strokeLinejoin,
      opacity: parent.opacity * (attrs.opacity !== undefined ? parseFloat(attrs.opacity) : 1),
    };

    if (tag === "g") {
      if (!isSelfClose) stack.push(state);
      continue;
    }

    if (tag === "text") {
      const anchor = attrs["text-anchor"];
      activeText = {
        x: parseFloat(attrs.x ?? "0") || 0,
        y: parseFloat(attrs.y ?? "0") || 0,
        fontSize: parseFloat(attrs["font-size"] ?? "16") || 16,
        align: anchor === "middle" ? "center" : anchor === "end" ? "right" : "left",
        state,
        text: "",
      };
      if (isSelfClose) activeText = null;
      continue;
    }

    let rawCmds = null;
    if (tag === "path" && attrs.d) {
      rawCmds = parseSvgPathData(attrs.d);
    } else if (tag === "rect") {
      const rx = parseFloat(attrs.rx ?? "0") || 0;
      const ry = parseFloat(attrs.ry ?? "0") || 0;
      rawCmds = rectCommands(
        parseFloat(attrs.x ?? "0") || 0,
        parseFloat(attrs.y ?? "0") || 0,
        parseFloat(attrs.width ?? "0") || 0,
        parseFloat(attrs.height ?? "0") || 0,
        rx,
        ry,
      );
    } else if (tag === "circle") {
      const r = parseFloat(attrs.r ?? "0") || 0;
      rawCmds = ellipseCommands(parseFloat(attrs.cx ?? "0") || 0, parseFloat(attrs.cy ?? "0") || 0, r, r);
    } else if (tag === "ellipse") {
      rawCmds = ellipseCommands(
        parseFloat(attrs.cx ?? "0") || 0,
        parseFloat(attrs.cy ?? "0") || 0,
        parseFloat(attrs.rx ?? "0") || 0,
        parseFloat(attrs.ry ?? "0") || 0,
      );
    } else if (tag === "line") {
      rawCmds = [
        { type: "M", x: parseFloat(attrs.x1 ?? "0") || 0, y: parseFloat(attrs.y1 ?? "0") || 0 },
        { type: "L", x: parseFloat(attrs.x2 ?? "0") || 0, y: parseFloat(attrs.y2 ?? "0") || 0 },
      ];
    } else if ((tag === "polygon" || tag === "polyline") && attrs.points) {
      const pts = attrs.points.trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (pts.length >= 4) {
        rawCmds = [{ type: "M", x: pts[0], y: pts[1] }];
        for (let k = 2; k + 1 < pts.length; k += 2) rawCmds.push({ type: "L", x: pts[k], y: pts[k + 1] });
        if (tag === "polygon") rawCmds.push({ type: "Z" });
      }
    }

    if (rawCmds && rawCmds.length > 0) {
      shapes.push({
        commands: transformCommands(rawCmds, state.matrix),
        fill: state.fill,
        stroke: state.stroke,
        strokeWidth: state.strokeWidth * matrixScale(state.matrix),
        strokeLinecap: state.strokeLinecap,
        strokeLinejoin: state.strokeLinejoin,
        opacity: state.opacity,
      });
    }
  }

  return {
    viewBox: { x: vb[0], y: vb[1], w: vb[2], h: vb[3] },
    shapes,
  };
}
