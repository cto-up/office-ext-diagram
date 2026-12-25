/** What leaves the board as a file: a part of it, as PNG, SVG or PDF. */
import {
  bounds,
  overlaps,
  unionBox,
  type Box,
  type El,
  type Frame,
} from "./board";
import { pictureSvg } from "./draw";
import { pdfOf } from "./pdf";

export type Format = "png" | "svg" | "pdf";
export const FORMATS: Format[] = ["png", "svg", "pdf"];
export const SCALES = [1, 2, 4];
/** What a browser draws at once: a phone's less than a computer's. */
const MAX_SIDE = 16_384;
const MAX_PIXELS = matchMedia("(pointer: coarse)").matches ? 16e6 : 100e6;
const PREVIEW = 1200;
/** Paper is white, whatever the theme. */
const INK = "#1f2937";
const PAPER = "#ffffff";
const MARGIN = 40;

export interface Part {
  name: string;
  box: Box;
  els: El[];
}

const drawn = (els: El[]) => els.filter((e) => e.type !== "frame");

/** A frame holds what is seen through it, cut at its edges. */
export const framePart = (f: Frame, els: El[]): Part => {
  const box = { x: f.x, y: f.y, w: f.w, h: f.h };
  return {
    name: f.name,
    box,
    els: drawn(els).filter((e) => overlaps(box, bounds(e))),
  };
};
export function partOf(els: El[], name: string): Part {
  const all = drawn(els);
  const b = all.length
    ? unionBox(all.map(bounds))
    : { x: 0, y: 0, w: 400, h: 300 };
  return {
    name,
    els: all,
    box: {
      x: b.x - MARGIN,
      y: b.y - MARGIN,
      w: Math.ceil(b.w + MARGIN * 2),
      h: Math.ceil(b.h + MARGIN * 2),
    },
  };
}

/** An SVG that every program reads: usual fonts, and no colour of eight digits. */
export const svgOf = (p: Part) =>
  pictureSvg(p.els, INK, PAPER, p.box)
    .svg.replace("Archivo, system-ui,", "Archivo, Helvetica, Arial,")
    .replace(/fill="(#[0-9a-f]{6})1f"/gi, 'fill="$1" fill-opacity="0.12"')
    .replace(/fill="transparent"/g, 'fill="none"');

/** The scale a picture can really have: past it, a browser draws nothing. */
export const scaleOf = ({ w, h }: Box, wished: number) =>
  Math.min(wished, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));

export function bytesOf(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b ? resolve(b.arrayBuffer()) : reject(new Error("nothing was drawn")),
      type,
      quality
    )
  );
}

async function canvasOf(svg: string, { w, h }: Box, scale: number) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What Office asks the person about: the file, and a picture of its first page. */
export async function made(
  parts: Part[],
  format: Format,
  scale: number,
  name: string
) {
  const [first] = parts;
  const svg = svgOf(first);
  const png = (
    await canvasOf(
      svg,
      first.box,
      Math.min(1, PREVIEW / Math.max(first.box.w, first.box.h))
    )
  ).toDataURL("image/png");
  let data: ArrayBuffer;
  if (format === "svg") data = new TextEncoder().encode(svg).buffer;
  else if (format === "pdf")
    data = await pdfOf(
      parts.map((p) => ({ svg: svgOf(p), ...p.box })),
      name
    );
  else
    data = await bytesOf(
      await canvasOf(svg, first.box, scaleOf(first.box, scale)),
      "image/png"
    );
  return { png, file: { name: name.slice(0, 80), type: format, data } };
}
