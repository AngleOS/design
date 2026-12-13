// Deterministic, zero-dependency pure-JS PDF 1.4 vector writer for @angleos/print.
// Runs identically in Node and browsers (byte-for-byte identical output between CLI and Storybook).
// Emits /MediaBox, /BleedBox, /TrimBox, /ArtBox (safe area), press crop marks, /DeviceCMYK or /DeviceRGB
// colour operators, vector paths (including outlined glyphs), and zero /Font objects.
import { hexToCmyk, hexToRgbUnit, normalizeHex } from "./color.mjs";

const enc = new TextEncoder();

const pf = (v) => {
  const r = Math.abs(v) < 1e-5 ? 0 : +v.toFixed(4);
  return String(r);
};

const pdfString = (s) =>
  "(" +
  String(s)
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)")
    .replace(/[^\x20-\x7E]/g, " ") +
  ")";

function colorOps(hex, colorMode, isStroke) {
  const norm = normalizeHex(hex);
  if (colorMode === "rgb") {
    const [r, g, b] = hexToRgbUnit(norm);
    return `${pf(r)} ${pf(g)} ${pf(b)} ${isStroke ? "RG" : "rg"}`;
  }
  const [c, m, y, k] = hexToCmyk(norm);
  return `${pf(c)} ${pf(m)} ${pf(y)} ${pf(k)} ${isStroke ? "K" : "k"}`;
}

function capCode(cap) {
  if (cap === "round") return 1;
  if (cap === "square") return 2;
  return 0;
}

function joinCode(join) {
  if (join === "round") return 1;
  if (join === "bevel") return 2;
  return 0;
}

/**
 * Compiles one page's vector ops (in top-left card coordinates where TrimBox starts at (trimOffsetX, trimOffsetY))
 * into a PDF 1.4 content stream, including press crop marks strictly outside BleedBox.
 */
function buildPageStream(page, { mediaW, mediaH, bleedBox, trimBox, colorMode, cropMarks }) {
  const lines = [];
  const py = (y) => mediaH - y;

  // Clip card artwork cleanly to BleedBox so nothing spills into the crop-mark gutter.
  lines.push("q");
  lines.push(`${pf(bleedBox.x)} ${pf(mediaH - (bleedBox.y + bleedBox.h))} ${pf(bleedBox.w)} ${pf(bleedBox.h)} re W n`);

  const emitShape = (op) => {
    const hasFill = op.fill && op.fill !== "none";
    const hasStroke = op.stroke && op.stroke !== "none" && (op.strokeWidth ?? 0) > 0;
    if (!hasFill && !hasStroke) return;

    lines.push("q");
    if (op.clip) {
      const c = op.clip;
      lines.push(`${pf(c.x)} ${pf(mediaH - (c.y + c.h))} ${pf(c.w)} ${pf(c.h)} re W n`);
    }
    if (hasFill) lines.push(colorOps(op.fill, colorMode, false));
    if (hasStroke) {
      lines.push(colorOps(op.stroke, colorMode, true));
      lines.push(`${pf(op.strokeWidth)} w`);
      if (op.strokeLinecap) lines.push(`${capCode(op.strokeLinecap)} J`);
      if (op.strokeLinejoin) lines.push(`${joinCode(op.strokeLinejoin)} j`);
    }

    if (op.type === "rect") {
      lines.push(`${pf(op.x)} ${pf(mediaH - (op.y + op.h))} ${pf(op.w)} ${pf(op.h)} re`);
    } else if (op.type === "line") {
      lines.push(`${pf(op.x1)} ${pf(py(op.y1))} m ${pf(op.x2)} ${pf(py(op.y2))} l`);
    } else if (op.type === "path") {
      for (const c of op.commands) {
        if (c.type === "M") lines.push(`${pf(c.x)} ${pf(py(c.y))} m`);
        else if (c.type === "L") lines.push(`${pf(c.x)} ${pf(py(c.y))} l`);
        else if (c.type === "C") {
          lines.push(`${pf(c.x1)} ${pf(py(c.y1))} ${pf(c.x2)} ${pf(py(c.y2))} ${pf(c.x)} ${pf(py(c.y))} c`);
        } else if (c.type === "Z") lines.push("h");
      }
    }

    if (hasFill && hasStroke) lines.push("B");
    else if (hasFill) lines.push("f");
    else lines.push("S");
    lines.push("Q");
  };

  for (const op of page.ops) emitShape(op);
  lines.push("Q");

  // Press crop marks outside BleedBox indicating exact TrimBox corners.
  if (cropMarks) {
    const offset = 3; // 3 pt gap beyond bleed edge
    const len = 15; // 15 pt hairline crop tick
    const tx0 = trimBox.x;
    const tx1 = trimBox.x + trimBox.w;
    const ty0 = trimBox.y;
    const ty1 = trimBox.y + trimBox.h;
    const bx0 = bleedBox.x;
    const bx1 = bleedBox.x + bleedBox.w;
    const by0 = bleedBox.y;
    const by1 = bleedBox.y + bleedBox.h;

    lines.push("q");
    // Registration black (100% all plates in CMYK, pure black in RGB)
    lines.push(colorMode === "rgb" ? "0 0 0 RG" : "1 1 1 1 K");
    lines.push("0.25 w 0 J");

    const mark = (x1, y1, x2, y2) => lines.push(`${pf(x1)} ${pf(py(y1))} m ${pf(x2)} ${pf(py(y2))} l S`);
    // Top-left trim corner
    mark(tx0, by0 - offset, tx0, by0 - offset - len);
    mark(bx0 - offset, ty0, bx0 - offset - len, ty0);
    // Top-right trim corner
    mark(tx1, by0 - offset, tx1, by0 - offset - len);
    mark(bx1 + offset, ty0, bx1 + offset + len, ty0);
    // Bottom-left trim corner
    mark(tx0, by1 + offset, tx0, by1 + offset + len);
    mark(bx0 - offset, ty1, bx0 - offset - len, ty1);
    // Bottom-right trim corner
    mark(tx1, by1 + offset, tx1, by1 + offset + len);
    mark(bx1 + offset, ty1, bx1 + offset + len, ty1);
    lines.push("Q");
  }

  return lines.join("\n") + "\n";
}

/**
 * Writes a multi-page vector PDF 1.4 document with exact print geometry boxes (/MediaBox, /BleedBox, /TrimBox, /ArtBox).
 * Every text glyph must already be outlined as path commands (zero /Font objects).
 */
export function writeVectorPdf({
  title = "Business Card",
  author = "Angle",
  creator = "@angleos/print",
  mediaW,
  mediaH,
  bleedBox,
  trimBox,
  artBox,
  colorMode = "cmyk",
  cropMarks = true,
  pages,
}) {
  const toPdfRect = (box) =>
    `[${pf(box.x)} ${pf(mediaH - (box.y + box.h))} ${pf(box.x + box.w)} ${pf(mediaH - box.y)}]`;

  const mediaRect = `[0 0 ${pf(mediaW)} ${pf(mediaH)}]`;
  const bleedRect = toPdfRect(bleedBox);
  const trimRect = toPdfRect(trimBox);
  const artRect = toPdfRect(artBox);

  // Object allocation:
  // 1: Catalog
  // 2: Pages
  // 3: Info
  // 4 + 2*i: Page i
  // 5 + 2*i: Content stream i
  const objects = [];
  const pageRefs = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");

  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  objects.push(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`);
  objects.push(
    `<< /Title ${pdfString(title)} /Author ${pdfString(author)} /Creator ${pdfString(creator)} /Producer ${pdfString("@angleos/print vector PDF 1.4")} >>`,
  );

  for (let i = 0; i < pages.length; i++) {
    const contentId = 5 + i * 2;
    const page = pages[i];
    const pW = page.mediaW ?? mediaW;
    const pH = page.mediaH ?? mediaH;
    const pBleed = page.bleedBox ?? bleedBox;
    const pTrim = page.trimBox ?? trimBox;
    const pArt = page.artBox ?? artBox;
    const pCrop = page.cropMarks ?? cropMarks;
    const toRect = (box) => `[${pf(box.x)} ${pf(pH - (box.y + box.h))} ${pf(box.x + box.w)} ${pf(pH - box.y)}]`;
    const stream = buildPageStream(page, {
      mediaW: pW,
      mediaH: pH,
      bleedBox: pBleed,
      trimBox: pTrim,
      colorMode,
      cropMarks: pCrop,
    });
    const streamLen = enc.encode(stream).length;

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pf(pW)} ${pf(pH)}] /BleedBox ${toRect(pBleed)} /TrimBox ${toRect(pTrim)} /ArtBox ${toRect(pArt)} /Resources << /ProcSet [/PDF] >> /Contents ${contentId} 0 R >>`,
    );
    objects.push(`<< /Length ${streamLen} >>\nstream\n${stream}endstream`);
  }

  // Assemble deterministic PDF bytes with exact xref byte offsets.
  const chunks = [];
  let offset = 0;
  const push = (str) => {
    const bytes = enc.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };

  // Binary comment line (% followed by 4 bytes >= 0x80) per PDF 1.4 section 3.4.1
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefStart = offset;
  push(`xref\n0 ${objects.length + 1}\n`);
  push("0000000000 65535 f \n");
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }

  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const total = chunks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const b of chunks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}
