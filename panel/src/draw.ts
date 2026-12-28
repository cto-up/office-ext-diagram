/** How the whiteboard draws an element's outline, on screen and in a picture. */
import { getStroke } from "perfect-freehand";
import {
  bounds,
  byZ,
  dashArray,
  labelBox,
  localBox,
  pairs,
  route,
  type Arrow,
  type Box,
  type Dash,
  type El,
  type Head,
  type Stroke,
} from "./board";
import { drawnPath, textBelow } from "./shapes";

/** A stroke's outline, computed once per version of the stroke: elements are
 * replaced, never changed, so the object is the cache key. */
const pathCache = new WeakMap<object, string>();

export function strokePath(s: Stroke): string {
  const hit = pathCache.get(s);
  if (hit !== undefined) return hit;
  const d = computeStrokePath(s);
  pathCache.set(s, d);
  return d;
}

function computeStrokePath(s: Stroke): string {
  const outline = getStroke(pairs(s.points, s.x, s.y), {
    size: s.width,
    thinning: s.tool === "highlighter" ? 0 : 0.5,
    smoothing: 0.5,
    streamline: 0.4,
    simulatePressure: s.tool !== "highlighter",
  });
  if (!outline.length) return "";
  const d = outline.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(
        x0.toFixed(1),
        y0.toFixed(1),
        ((x0 + x1) / 2).toFixed(1),
        ((y0 + y1) / 2).toFixed(1)
      );
      return acc;
    },
    ["M", ...outline[0].map((n) => n.toFixed(1)), "Q"]
  );
  return d.join(" ") + " Z";
}

/** The path of an elbow or a curved arrow. */
export function arrowPath(a: Arrow): string {
  const r = route(a);
  const p = r.map(([x, y]) => `${x} ${y}`);
  if (a.line !== "curved") return `M${p.join(" L")}`;
  return `M${p[0]} ${r.length === 4 ? "C" : "Q"}${p.slice(1).join(" ")}`;
}
/** What an arrow has at an end. */
export const headOf = (a: Arrow, end: "start" | "end"): Head =>
  a[end] ?? (end === "end" ? "arrow" : "none");
/** Where an end is. */
export const tip = (a: Arrow, end: "start" | "end") =>
  route(a).at(end === "end" ? -1 : 0)!;
export const dotSize = (a: Arrow) => (a.width ?? 3) + 3;

export function arrowHead(a: Arrow, end: "start" | "end" = "end"): string {
  const r = route(a);
  if (end === "start") r.reverse();
  const [ex, ey] = r[r.length - 1];
  // The last corner that is not the end itself gives the way it points.
  const [bx, by] =
    r.slice(0, -1).findLast(([x, y]) => x !== ex || y !== ey) ?? r[0];
  const ang = Math.atan2(ey - by, ex - bx);
  const l = 16;
  const p = (da: number) =>
    `${ex - l * Math.cos(ang + da)},${ey - l * Math.sin(ang + da)}`;
  return `${p(0.45)} ${ex},${ey} ${p(-0.45)}`;
}

export const tint = (c?: string) => (c ? c + "1f" : "transparent");

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** wrap breaks text into lines of at most `chars` characters, at spaces. */
export function wrap(text: string, chars: number, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > chars && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out.length > maxLines
    ? [...out.slice(0, maxLines - 1), out[maxLines - 1] + "…"]
    : out;
}

/** pictureSvg draws every element as plain SVG (no HTML inside), so a canvas
 * can turn it into a PNG without being tainted. */
export function pictureSvg(
  all: El[],
  ink: string,
  paper: string,
  /** What it shows; without it, everything and a margin. */
  part?: Box
): { svg: string; w: number; h: number } {
  // A frame says what to show, and is no part of it.
  const els = all.filter((e) => e.type !== "frame");
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const e of els) {
    const b = bounds(e);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  if (!els.length) {
    x0 = 0;
    y0 = 0;
    x1 = 400;
    y1 = 300;
  }
  const m = part ? 0 : 40;
  const w = part?.w ?? Math.ceil(x1 - x0 + m * 2),
    h = part?.h ?? Math.ceil(y1 - y0 + m * 2);
  if (part) [x0, y0] = [part.x, part.y];
  const parts: string[] = [];
  for (const e of [...els].sort(byZ)) {
    const rot = (e as { rot?: number }).rot;
    const lb = localBox(e);
    if (rot)
      parts.push(
        `<g transform="rotate(${rot} ${lb.x + lb.w / 2} ${lb.y + lb.h / 2})">`
      );
    switch (e.type) {
      case "section":
        parts.push(
          `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="16" fill="${tint(e.color)}" stroke="${e.color}" stroke-opacity="0.35"/>`,
          `<text x="${e.x + 20}" y="${e.y + 34}" font-size="22" font-weight="700" fill="${e.color}">${esc(e.title)}</text>`
        );
        break;
      case "stroke":
        parts.push(
          `<path d="${strokePath(e)}" fill="${e.color}" opacity="${e.tool === "highlighter" ? 0.35 : 1}"/>`
        );
        break;
      case "rect":
        parts.push(
          `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="6" fill="${e.fill ? tint(e.color) : "none"}" ${lineAttrs(e)}/>`
        );
        break;
      case "ellipse":
        parts.push(
          `<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="${e.h / 2}" fill="${e.fill ? tint(e.color) : "none"}" ${lineAttrs(e)}/>`
        );
        break;
      case "shape":
        parts.push(
          `<path d="${shapePath(e.kind, e.x, e.y, e.w, e.h)}" fill="${e.fill ? tint(e.color) : "none"}" stroke-linejoin="round" ${lineAttrs(e)}/>`
        );
        break;
      case "arrow":
        parts.push(
          `<g ${lineAttrs(e)} fill="none">${
            !e.line || e.line === "straight"
              ? `<line x1="${e.x + e.points[0]}" y1="${e.y + e.points[1]}" x2="${e.x + e.points[2]}" y2="${e.y + e.points[3]}"/>`
              : `<path d="${arrowPath(e)}" stroke-linejoin="round"/>`
          }${(["start", "end"] as const).map((at) => headSvg(e, at)).join("")}</g>`
        );
        break;
      case "sticky": {
        const size = e.size ?? 20;
        const lines = wrap(
          e.text,
          Math.max(6, Math.floor((e.w - 24) / (size * 0.55))),
          Math.floor((e.h - 20) / (size * 1.25))
        );
        const top =
          e.y + e.h / 2 - ((lines.length - 1) * size * 1.25) / 2 + size * 0.35;
        const [anchor, tx] =
          e.align === "left"
            ? ["start", e.x + 14]
            : e.align === "right"
              ? ["end", e.x + e.w - 14]
              : ["middle", e.x + e.w / 2];
        parts.push(
          `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="6" fill="${e.color}"/>`,
          `<text font-size="${size}" fill="#1a1a1a" text-anchor="${anchor}">${lines.map((l, i) => `<tspan x="${tx}" y="${top + i * size * 1.25}">${esc(l)}</tspan>`).join("")}</text>`
        );
        break;
      }
      case "text": {
        const lines = e.text.split("\n");
        parts.push(
          `<text font-size="${e.size}" font-weight="500" fill="${e.color ?? ink}">${lines.map((l, i) => `<tspan x="${e.x}" y="${e.y + e.size * (i + 1)}">${esc(l)}</tspan>`).join("")}</text>`
        );
        break;
      }
      case "image":
        parts.push(
          e.src
            ? `<image href="${e.src}" x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" preserveAspectRatio="none"/>`
            : `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#e5e7eb"/>`
        );
        break;
      case "dot":
        parts.push(
          `<circle cx="${e.x}" cy="${e.y}" r="10" fill="${e.color}" stroke="#fff" stroke-width="2"/>`
        );
        break;
    }
    parts.push(innerText(e, ink));
    if (rot) parts.push("</g>");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0 - m} ${y0 - m} ${w} ${h}" font-family="Archivo, system-ui, sans-serif"><rect x="${x0 - m}" y="${y0 - m}" width="${w}" height="${h}" fill="${paper}"/>${parts.join("")}</svg>`;
  return { svg, w, h };
}

/** toPng renders an SVG into a PNG data URL, at most `max` pixels wide. */
export async function toPng(
  svg: string,
  w: number,
  h: number,
  max = 2400
): Promise<string> {
  const scale = Math.min(2, max / w);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The font size that fits a sticky's text in its box. */
export function stickyFont(el: { w: number; text: string }): number {
  const n = el.text.length;
  const base = el.w / 9;
  return Math.max(
    12,
    Math.min(
      28,
      n < 30 ? base : n < 80 ? base * 0.75 : n < 160 ? base * 0.6 : base * 0.48
    )
  );
}

function headSvg(a: Arrow, end: "start" | "end"): string {
  const head = headOf(a, end);
  if (head === "none") return "";
  const [x, y] = tip(a, end);
  return head === "dot"
    ? `<circle cx="${x}" cy="${y}" r="${dotSize(a)}" fill="${a.color}" stroke="none"/>`
    : `<polyline points="${arrowHead(a, end)}" stroke-dasharray="none" stroke-linejoin="round"/>`;
}

/** The line attributes of a shape or an arrow in a picture. */
function lineAttrs(e: {
  color?: string;
  width?: number;
  dash?: Dash;
  opacity?: number;
}): string {
  const width = e.width ?? 3;
  const dash = dashArray(e.dash, width);
  return `stroke="${e.color}" stroke-width="${width}" stroke-linecap="round" opacity="${e.opacity ?? 1}"${dash ? ` stroke-dasharray="${dash}"` : ""}`;
}

/** The outline of a shape kind in its box. */
export function shapePath(
  kind: string,
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const r = (v: number) => v.toFixed(1);
  const L = (pts: [number, number][]) =>
    "M" + pts.map(([px, py]) => `${r(px)} ${r(py)}`).join(" L") + " Z";
  switch (kind) {
    case "rounded": {
      const k = Math.min(w, h) * 0.2;
      return `M${r(x + k)} ${r(y)} H${r(x + w - k)} Q${r(x + w)} ${r(y)} ${r(x + w)} ${r(y + k)} V${r(y + h - k)} Q${r(x + w)} ${r(y + h)} ${r(x + w - k)} ${r(y + h)} H${r(x + k)} Q${r(x)} ${r(y + h)} ${r(x)} ${r(y + h - k)} V${r(y + k)} Q${r(x)} ${r(y)} ${r(x + k)} ${r(y)} Z`;
    }
    case "ellipse":
      return `M${r(x)} ${r(y + h / 2)} A${r(w / 2)} ${r(h / 2)} 0 1 0 ${r(x + w)} ${r(y + h / 2)} A${r(w / 2)} ${r(h / 2)} 0 1 0 ${r(x)} ${r(y + h / 2)} Z`;
    case "diamond":
      return L([
        [x + w / 2, y],
        [x + w, y + h / 2],
        [x + w / 2, y + h],
        [x, y + h / 2],
      ]);
    case "triangle":
      return L([
        [x + w / 2, y],
        [x + w, y + h],
        [x, y + h],
      ]);
    case "cylinder": {
      const e = Math.min(h * 0.15, w * 0.25);
      return `M${r(x)} ${r(y + e)} A${r(w / 2)} ${r(e)} 0 0 1 ${r(x + w)} ${r(y + e)} V${r(y + h - e)} A${r(w / 2)} ${r(e)} 0 0 1 ${r(x)} ${r(y + h - e)} Z M${r(x)} ${r(y + e)} A${r(w / 2)} ${r(e)} 0 0 0 ${r(x + w)} ${r(y + e)}`;
    }
    case "cloud": {
      const p = (fx: number, fy: number) => `${r(x + w * fx)} ${r(y + h * fy)}`;
      return `M${p(0.25, 0.8)} C${p(0, 0.8)} ${p(0, 0.45)} ${p(0.2, 0.42)} C${p(0.15, 0.15)} ${p(0.45, 0.05)} ${p(0.55, 0.25)} C${p(0.65, 0.05)} ${p(0.95, 0.15)} ${p(0.85, 0.42)} C${p(1, 0.45)} ${p(1, 0.8)} ${p(0.78, 0.8)} Z`;
    }
    case "callout":
      return L([
        [x, y],
        [x + w, y],
        [x + w, y + h * 0.75],
        [x + w * 0.35, y + h * 0.75],
        [x + w * 0.15, y + h],
        [x + w * 0.2, y + h * 0.75],
        [x, y + h * 0.75],
      ]);
    case "star": {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const k = i % 2 ? 0.45 : 1;
        pts.push([
          x + w / 2 + (Math.cos(a) * w * k) / 2,
          y + h / 2 + (Math.sin(a) * h * k) / 2 + h * 0.05,
        ]);
      }
      return L(pts);
    }
    case "terminal": {
      const k = Math.min(w, h) / 2;
      const arc = `A${r(k)} ${r(k)} 0 0 1`;
      return `M${r(x + k)} ${r(y)} H${r(x + w - k)} ${arc} ${r(x + w)} ${r(y + k)} V${r(y + h - k)} ${arc} ${r(x + w - k)} ${r(y + h)} H${r(x + k)} ${arc} ${r(x)} ${r(y + h - k)} V${r(y + k)} ${arc} ${r(x + k)} ${r(y)} Z`;
    }
    default:
      return (
        drawnPath(kind, x, y, w, h) ??
        L([
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ])
      );
  }
}

/** The box text sits in: inside a shape kind, smaller where the outline
 * narrows, or under a picture of a thing. */
export function textBox(
  kind: string,
  b: { x: number; y: number; w: number; h: number }
) {
  if (textBelow(kind)) {
    const w = Math.max(b.w * 1.4, 140);
    return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h + 4, w, h: 48 };
  }
  if (kind === "browser")
    return {
      x: b.x + b.w * 0.03,
      y: b.y + b.h * 0.14,
      w: b.w * 0.94,
      h: b.h * 0.84,
    };
  const inset =
    kind === "diamond" || kind === "star"
      ? 0.22
      : kind === "triangle"
        ? 0.25
        : ["data", "preparation", "subprocess", "dropdown"].includes(kind)
          ? 0.14
          : kind === "ellipse" || kind === "cloud"
            ? 0.14
            : 0.06;
  const top = kind === "triangle" ? 0.45 : kind === "callout" ? 0.0 : inset;
  const bottom = kind === "callout" ? 0.25 : inset;
  return {
    x: b.x + b.w * inset,
    y: b.y + b.h * top,
    w: b.w * (1 - 2 * inset),
    h: b.h * (1 - top - bottom),
  };
}

/** The picture of the text typed into a shape or onto an arrow. */
function innerText(e: El, ink: string): string {
  const t = (e as { text?: string }).text;
  if (!t) return "";
  let b: { x: number; y: number; w: number; h: number };
  if (e.type === "arrow") b = labelBox(e);
  else if (e.type === "rect" || e.type === "ellipse" || e.type === "shape")
    b = textBox(e.type === "shape" ? e.kind : e.type, localBox(e));
  else return "";
  const size = (e as { size?: number }).size ?? 18;
  const lines = wrap(
    t,
    Math.max(4, Math.floor(b.w / (size * 0.55))),
    Math.max(1, Math.floor(b.h / (size * 1.25)))
  );
  const below = e.type === "shape" && textBelow(e.kind);
  const top = below
    ? b.y + size
    : b.y + b.h / 2 - ((lines.length - 1) * size * 1.25) / 2 + size * 0.35;
  return `<text font-size="${size}" fill="${ink}" text-anchor="middle">${lines.map((l, i) => `<tspan x="${b.x + b.w / 2}" y="${top + i * size * 1.25}">${esc(l)}</tspan>`).join("")}</text>`;
}
