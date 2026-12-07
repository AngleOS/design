// Rendering and the container formats build.mjs writes: PNG (resvg), ICO, ICNS, Adobe ASE and GIMP GPL. All plain
// byte layouts, so the build needs no ImageMagick, iconutil or design app, and runs the same on macOS and Linux.
import v8 from "node:v8";
import vm from "node:vm";
import { Resvg } from "@resvg/resvg-js";
import { fontFiles } from "../lib/brand.js";

const root = new URL("..", import.meta.url).pathname;
let collect;

function gc() {
  if (!collect) {
    if (typeof globalThis.gc === "function") {
      collect = globalThis.gc;
    } else {
      v8.setFlagsFromString("--expose_gc");
      collect = vm.runInNewContext("gc");
    }
  }
  collect();
}

/** Renders an SVG document to a PNG `width` pixels wide, with the brand fonts and no system fonts. */
export function png(svg, width) {
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { fontFiles: fontFiles.map((f) => root + f), loadSystemFonts: false, defaultFontFamily: "Geist" },
    shapeRendering: 2,
    textRendering: 2,
  });
  return r.render().asPng();
}

/**
 * Renders an SVG to PNG and reclaims `@resvg/resvg-js`'s native Rust buffers before returning.
 *
 * `@resvg/resvg-js` holds font databases and raw RGBA pixmaps behind N-API wrappers without reporting their size to
 * V8, and Node runs N-API finalizers on the event loop. In a long synchronous loop (`build.mjs`), renders pile up to
 * ~800+ MB RSS and OOM-kill inside `ci-light`'s 1 GiB container; collecting and yielding once keeps RSS bounded.
 */
export async function pngAsync(svg, width) {
  try {
    return png(svg, width);
  } finally {
    gc();
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** A PNG's pixel size, from its IHDR chunk. */
export const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

/** A JPEG's pixel size, from its first start-of-frame marker. */
export function jpegSize(buf) {
  for (let i = 2; i < buf.length;) {
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return {};
}

const u16le = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; };
const u32le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
const u16be = (v) => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b; };
const u32be = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; };

/** A Windows .ico holding PNG images (Vista and later read PNG entries; every browser does). */
export function ico(pngs) {
  const head = Buffer.concat([u16le(0), u16le(1), u16le(pngs.length)]);
  let offset = 6 + 16 * pngs.length;
  const dir = pngs.map((p) => {
    const { w, h } = pngSize(p);
    const e = Buffer.concat([Buffer.from([w % 256, h % 256, 0, 0]), u16le(1), u16le(32), u32le(p.length), u32le(offset)]);
    offset += p.length;
    return e;
  });
  return Buffer.concat([head, ...dir, ...pngs]);
}

// ICNS element types that hold PNG data, by pixel size; the @2x types reuse a size under another name.
const ICNS_TYPES = [["icp4", 16], ["icp5", 32], ["icp6", 64], ["ic07", 128], ["ic08", 256], ["ic09", 512],
  ["ic10", 1024], ["ic11", 32], ["ic12", 64], ["ic13", 256], ["ic14", 512]];

/** A macOS .icns from PNGs keyed by pixel size (16 … 1024). */
export function icns(bySize) {
  const els = ICNS_TYPES.map(([t, px]) => Buffer.concat([Buffer.from(t, "ascii"), u32be(8 + bySize[px].length), bySize[px]]));
  const body = Buffer.concat(els);
  return Buffer.concat([Buffer.from("icns", "ascii"), u32be(8 + body.length), body]);
}

/** An Adobe Swatch Exchange file (Illustrator, Photoshop, InDesign, Affinity) of named RGB colours. */
export function ase(colours) {
  const blocks = colours.map(({ name, rgb }) => {
    const nm = Buffer.from(name + "\0", "utf16le").swap16();
    const f = Buffer.alloc(12);
    rgb.forEach((v, i) => f.writeFloatBE(v / 255, i * 4));
    const data = Buffer.concat([u16be(name.length + 1), nm, Buffer.from("RGB ", "ascii"), f, u16be(0)]);
    return Buffer.concat([u16be(0x0001), u32be(data.length), data]);
  });
  return Buffer.concat([Buffer.from("ASEF", "ascii"), u16be(1), u16be(0), u32be(blocks.length), ...blocks]);
}

/** A GIMP palette (GIMP, Inkscape, Krita, Aseprite). */
export function gpl(name, colours) {
  return `GIMP Palette\nName: ${name}\nColumns: 6\n#\n` +
    colours.map(({ name: nm, rgb }) => `${rgb.map((v) => String(v).padStart(3)).join(" ")}\t${nm}`).join("\n") + "\n";
}
