/**
 * The whiteboard's model: its elements as the app's
 * manifest (service/apps/platform/whiteboard.json) defines them, and the pure
 * operations the board does on them. Coordinates are the board's, not the
 * screen's: a view maps one to the other.
 */
import type { AppElement, AppOp } from "office-ext-sdk";

export type Tool =
  | "shape"
  | "select"
  | "pen"
  | "highlighter"
  | "eraser"
  | "sticky"
  | "text"
  | "rect"
  | "ellipse"
  | "arrow"
  | "vote"
  | "laser"
  | "frame";

export interface Base extends AppElement {
  x: number;
  y: number;
  z: string;
  color?: string;
  author?: string;
  opacity?: number;
  /** Elements that select and move as one. */
  group?: string;
  /** A locked element is not moved, resized, edited or deleted until unlocked. */
  locked?: boolean;
}
export type Dash = "solid" | "dashed" | "dotted";
/** The way an arrow takes, and what is at each of its ends. */
export type Line = "straight" | "elbow" | "curved";
export type Head = "none" | "arrow" | "dot";
export type Align = "left" | "center" | "right";
export interface Stroke extends Base {
  type: "stroke";
  points: number[];
  width: number;
  tool?: "pen" | "highlighter";
}
export interface Sticky extends Base {
  type: "sticky";
  w: number;
  h: number;
  text: string;
  size?: number;
  align?: Align;
}
export interface TextEl extends Base {
  type: "text";
  w?: number;
  text: string;
  size: number;
  align?: Align;
}
export interface Shape extends Base {
  type: "rect" | "ellipse";
  w: number;
  h: number;
  fill?: boolean;
  width?: number;
  dash?: Dash;
  text?: string;
  size?: number;
  align?: Align;
}
export type ShapeKind =
  | "rect"
  | "rounded"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "cylinder"
  | "cloud"
  | "callout"
  | "star"
  // Of the ready-made sets (shapes.ts).
  | "terminal"
  | "data"
  | "document"
  | "subprocess"
  | "manual"
  | "preparation"
  | "delay"
  | "offpage"
  | "server"
  | "internet"
  | "router"
  | "switch"
  | "firewall"
  | "desktop"
  | "laptop"
  | "mobile"
  | "bucket"
  | "queue"
  | "box"
  | "lock"
  | "person"
  | "group"
  | "building"
  | "house"
  | "factory"
  | "shop"
  | "truck"
  | "browser"
  | "field"
  | "checkbox"
  | "picture"
  | "list"
  | "table"
  | "dropdown";
/** The nine that the keys 1 to 9 choose. */
export const SHAPE_KINDS: ShapeKind[] = [
  "rect",
  "rounded",
  "ellipse",
  "diamond",
  "triangle",
  "cylinder",
  "cloud",
  "callout",
  "star",
];
/** A shape of any kind, with text inside it. */
export interface ShapeEl extends Base {
  type: "shape";
  kind: ShapeKind;
  w: number;
  h: number;
  fill?: boolean;
  width?: number;
  dash?: Dash;
  text?: string;
  size?: number;
  align?: Align;
}
export interface Arrow extends Base {
  type: "arrow";
  points: [number, number, number, number];
  width?: number;
  dash?: Dash;
  text?: string;
  size?: number;
  /** The elements it joins, if it is bound. */
  from?: string;
  to?: string;
  fromSide?: Side | "auto";
  toSide?: Side | "auto";
  line?: Line;
  /** Without them: nothing where it starts, an arrow where it ends. */
  start?: Head;
  end?: Head;
}
export type Side = "top" | "right" | "bottom" | "left";
export interface Section extends Base {
  type: "section";
  w: number;
  h: number;
  title: string;
}
/** A part of the board that is shown alone: a step of a presentation, a page. */
export interface Frame extends Base {
  type: "frame";
  w: number;
  h: number;
  name: string;
  order: number;
}
export const MAX_FRAMES = 100;
export const MAX_FRAME_NAME = 80;
export const framesOf = <T extends { type: string }>(els: T[]) =>
  els
    .filter((e): e is T & Frame & { id: string } => e.type === "frame")
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
export interface Dot extends Base {
  type: "dot";
  target: string;
}
/** A diagram an AI agent proposes, without positions: a person keeps it or not. */
export interface Suggestion extends AppElement {
  type: "suggestion";
  /** Written by Office; empty for an agent that has no name there. */
  authorAgent?: string;
  title?: string;
  direction?: Side;
  nodes: { id: string; text: string; shape?: ShapeKind }[];
  links: { from: string; to: string; text?: string }[];
}
export type El =
  | Stroke
  | Sticky
  | TextEl
  | Shape
  | ShapeEl
  | Arrow
  | Section
  | Frame
  | Dot
  | ImageEl;

/** A picture that Office keeps, by its id; or, from a guest, a shape of the
 * team or before 1.15.0, a data URL. */
export interface ImageEl extends Base {
  type: "image";
  w: number;
  h: number;
  image?: string;
  src?: string;
  /** What it shows, for who cannot see it. */
  alt?: string;
}

/** A view: board point p is at screen p*zoom + (tx, ty). */
export interface View {
  tx: number;
  ty: number;
  zoom: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
export const STICKY_SIZE = 200;
export const MAX_DOTS = 3;

/** Sticky colours, soft enough to read black text on in both themes. */
export const STICKY_COLORS = [
  "#fde047",
  "#fda4af",
  "#93c5fd",
  "#86efac",
  "#fdba74",
  "#d8b4fe",
];
/** Ink colours for strokes, text and shapes. */
export const INK_COLORS = [
  "#1e2b43",
  "#ef4444",
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#9333ea",
];

export const toBoard = (v: View, sx: number, sy: number) => ({
  x: (sx - v.tx) / v.zoom,
  y: (sy - v.ty) / v.zoom,
});

export const clampZoom = (z: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** zoomAt changes the zoom keeping the board point under (sx, sy) still. */
export function zoomAt(v: View, sx: number, sy: number, zoom: number): View {
  const z = clampZoom(zoom);
  const p = toBoard(v, sx, sy);
  return { zoom: z, tx: sx - p.x * z, ty: sy - p.y * z };
}

/** A new id: short, unique enough for one board, in the manifest's alphabet. */
export function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}${rand}`;
}

/** zTop is a z that sorts above every element made before it; sections sit
 * below ("a…"), everything else above ("b…"). */
export function zTop(): string {
  return (
    "b" +
    Date.now().toString(36).padStart(9, "0") +
    Math.random().toString(36).slice(2, 4)
  );
}

export const byZ = (a: El, b: El) => (a.z < b.z ? -1 : a.z > b.z ? 1 : 0);

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** bounds is the box an element takes on the board. */
/** bounds is the box an element takes on the board, rotation included. */
export function bounds(el: El): Box {
  const b = localBox(el);
  const rot = (el as Base & { rot?: number }).rot;
  if (!rot) return b;
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  const pts = [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ].map(([x, y]) => rotatePoint(x, y, cx, cy, rot));
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/** localBox is an element's own box, before its rotation. */
export function localBox(el: El): Box {
  switch (el.type) {
    case "sticky":
    case "rect":
    case "ellipse":
    case "shape":
    case "image":
    case "section":
    case "frame":
      return { x: el.x, y: el.y, w: el.w, h: el.h };
    case "text": {
      // Sized to its text, wrapped at its width.
      const m = measureText(el.text, el.size, el.w ?? TEXT_MAX_W);
      return { x: el.x, y: el.y, w: el.w ?? Math.max(40, m.w), h: m.h };
    }
    case "dot":
      return { x: el.x - 10, y: el.y - 10, w: 20, h: 20 };
    case "stroke":
    case "arrow": {
      const pts = el.points;
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (let i = 0; i + 1 < pts.length; i += 2) {
        x0 = Math.min(x0, pts[i] + el.x);
        y0 = Math.min(y0, pts[i + 1] + el.y);
        x1 = Math.max(x1, pts[i] + el.x);
        y1 = Math.max(y1, pts[i + 1] + el.y);
      }
      const pad = el.type === "stroke" ? el.width / 2 : 4;
      return {
        x: x0 - pad,
        y: y0 - pad,
        w: x1 - x0 + pad * 2,
        h: y1 - y0 + pad * 2,
      };
    }
  }
}

export const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
export const overlaps = (a: Box, b: Box) =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/** The name of a frame is above it. */
export const FRAME_LABEL = 28;
/** hit is the topmost element under a board point; sections only by their
 * title bar and frames by their name and edges, so what is inside stays easy to pick. */
export function hit(
  els: El[],
  px: number,
  py: number,
  tolerance = 6
): El | undefined {
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i];
    if (el.type === "dot") continue;
    // A rotated element is tested in its own frame.
    const { x, y } = toLocal(el, px, py);
    if (el.type === "section") {
      if (inside({ x: el.x, y: el.y, w: el.w, h: 48 }, x, y)) return el;
      continue;
    }
    if (el.type === "frame") {
      const near = (d: number) => ({
        x: el.x - d,
        y: el.y - d,
        w: el.w + 2 * d,
        h: el.h + 2 * d,
      });
      const label = { x: el.x, y: el.y - FRAME_LABEL, w: el.w, h: FRAME_LABEL };
      if (
        inside(label, x, y) ||
        (inside(near(tolerance), x, y) && !inside(near(-tolerance), x, y))
      )
        return el;
      continue;
    }
    if (el.type === "stroke") {
      if (nearStroke(el, x, y, el.width / 2 + tolerance)) return el;
      continue;
    }
    if (el.type === "arrow") {
      if (nearArrow(el, x, y, (el.width ?? 3) / 2 + tolerance)) return el;
      continue;
    }
    const b = localBox(el);
    if (
      inside(
        {
          x: b.x - tolerance,
          y: b.y - tolerance,
          w: b.w + tolerance * 2,
          h: b.h + tolerance * 2,
        },
        x,
        y
      )
    )
      return el;
  }
  return undefined;
}

function nearStroke(s: Stroke, x: number, y: number, r: number): boolean {
  const p = s.points;
  for (let i = 0; i + 1 < p.length; i += 2) {
    const dx = p[i] + s.x - x,
      dy = p[i + 1] + s.y - y;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/** stickyAt is the sticky under a board point, for votes. */
export const stickyAt = (els: El[], x: number, y: number) =>
  [...els]
    .reverse()
    .find((e): e is Sticky => e.type === "sticky" && inside(bounds(e), x, y));

/** addPoint appends a point to a stroke being drawn, skipping one too close
 * to the last to matter, and keeps points as integers. */
export function addPoint(
  points: number[],
  x: number,
  y: number,
  minGap = 2
): boolean {
  const n = points.length;
  const px = Math.round(x),
    py = Math.round(y);
  if (n >= 2) {
    const dx = px - points[n - 2],
      dy = py - points[n - 1];
    if (dx * dx + dy * dy < minGap * minGap) return false;
  }
  if (n >= 8000) return false;
  points.push(px, py);
  return true;
}

/** pairs turns flat points into [x, y] pairs offset by the element's origin. */
export function pairs(points: number[], ox = 0, oy = 0): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < points.length; i += 2)
    out.push([points[i] + ox, points[i + 1] + oy]);
  return out;
}

/** inverse is what undoes an op, given the element before it. */
export function inverse(op: AppOp, before: El | undefined): AppOp {
  if (op.op === "put" || op.op === "patch")
    return before
      ? { op: "put", id: op.id, element: before }
      : { op: "del", id: op.id };
  return before
    ? { op: "put", id: op.id, element: before }
    : { op: "del", id: op.id };
}

/** dotsOf counts the votes on each sticky, and the voter's own dots. */
export function dotsOf(els: El[], me: string) {
  const count = new Map<string, number>();
  const mine: Dot[] = [];
  for (const e of els) {
    if (e.type !== "dot") continue;
    count.set(e.target, (count.get(e.target) ?? 0) + 1);
    if (e.author === me) mine.push(e);
  }
  return { count, mine };
}

/** The longest text an element takes (the manifest's). */
export const maxText = (type: string) =>
  type === "text" ? 2000 : type === "image" ? 200 : 500;

/** What the outline lists: a shape and an image too, with or without words. */
export type Written = Sticky | TextEl | Shape | ShapeEl | ImageEl;
export const wordsOf = (e: Written) =>
  (e.type === "image" ? e.alt : e.text) ?? "";
/** readingOrder is how the outline lists text: sections, then the stickies,
 * texts and shapes in each from top to bottom, left to right; the rest after. */
export function readingOrder(
  els: El[]
): { section?: Section; items: Written[] }[] {
  const sections = els
    .filter((e): e is Section => e.type === "section")
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const texts = els.filter((e): e is Written =>
    ["sticky", "text", "rect", "ellipse", "shape", "image"].includes(e.type)
  );
  const order = (a: Base, b: Base) => a.y - b.y || a.x - b.x;
  const used = new Set<string>();
  const groups = sections.map((s) => {
    const items = texts
      .filter(
        (t) => !used.has(t.id as string) && inside(bounds(s), t.x + 1, t.y + 1)
      )
      .sort(order);
    items.forEach((t) => used.add(t.id as string));
    return { section: s, items };
  });
  const rest = texts.filter((t) => !used.has(t.id as string)).sort(order);
  if (rest.length || !groups.length)
    groups.push({ section: undefined as unknown as Section, items: rest });
  return groups;
}

/** fit is the view that shows every element, with a margin. */
export function fit(els: El[], width: number, height: number): View {
  if (!els.length) return { tx: width / 2, ty: height / 2, zoom: 1 };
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
  const margin = 48;
  const zoom = clampZoom(
    Math.min(
      (width - margin * 2) / (x1 - x0 || 1),
      (height - margin * 2) / (y1 - y0 || 1),
      1.5
    )
  );
  return {
    zoom,
    tx: width / 2 - ((x0 + x1) / 2) * zoom,
    ty: height / 2 - ((y0 + y1) / 2) * zoom,
  };
}

/** The SVG dash pattern of a line style, scaled to its width. */
export function dashArray(
  dash: Dash | undefined,
  width = 3
): string | undefined {
  if (dash === "dashed") return `${width * 3} ${width * 2.5}`;
  if (dash === "dotted") return `${width * 0.1} ${width * 2.2}`;
  return undefined;
}

/** The style fields an element type takes (the manifest's). */
export type StyleField =
  | "color"
  | "fill"
  | "width"
  | "dash"
  | "size"
  | "align"
  | "line"
  | "start"
  | "end";
const STYLE: Record<string, StyleField[]> = {
  sticky: ["color", "size", "align"],
  text: ["color", "size", "align"],
  rect: ["color", "fill", "width", "dash", "size", "align"],
  ellipse: ["color", "fill", "width", "dash", "size", "align"],
  shape: ["color", "fill", "width", "dash", "size", "align"],
  arrow: ["color", "width", "dash", "size", "line", "start", "end"],
  stroke: ["color"],
  section: ["color"],
};
export const styleFields = (type: string): StyleField[] => STYLE[type] ?? [];

/** The style fields every one of these elements takes. */
export function commonStyle(types: string[]): StyleField[] {
  if (!types.length) return [];
  return styleFields(types[0]).filter((f) =>
    types.every((t) => styleFields(t).includes(f))
  );
}

/** New z values that put n elements above everything, in their order. */
export function zFront(n: number): string[] {
  const base = zTop();
  return Array.from({ length: n }, (_, i) => base + String(i).padStart(3, "0"));
}

/** New z values that put n elements below everything but the sections
 * (whose z is "a" and a digit), in their order; each later send goes lower. */
export function zBack(n: number): string[] {
  const t = (4e12 - Date.now()).toString(36).padStart(9, "0");
  return Array.from(
    { length: n },
    (_, i) => `az${t}${String(i).padStart(3, "0")}`
  );
}

// ---- Handles and rotation ------------------------------------

export type Handle = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
export const MIN_SIZE = 20;

export function rotatePoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  deg: number
) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return {
    x: cx + (x - cx) * c - (y - cy) * s,
    y: cy + (x - cx) * s + (y - cy) * c,
  };
}

/** toLocal maps a board point into an element's unrotated frame. */
export function toLocal(el: El, x: number, y: number) {
  const rot = (el as Base & { rot?: number }).rot;
  if (!rot) return { x, y };
  const b = localBox(el);
  return rotatePoint(x, y, b.x + b.w / 2, b.y + b.h / 2, -rot);
}

/** The point of a handle on a box. */
export function handlePoint(b: Box, h: Handle) {
  const x = h.includes("w") ? b.x : h.includes("e") ? b.x + b.w : b.x + b.w / 2;
  const y = h.includes("n") ? b.y : h.includes("s") ? b.y + b.h : b.y + b.h / 2;
  return { x, y };
}

/** resizeBox drags handle h of b by (dx, dy), the opposite side staying put;
 * keepRatio (Shift on a corner) keeps the box's proportions. */
export function resizeBox(
  b: Box,
  h: Handle,
  dx: number,
  dy: number,
  keepRatio = false
): Box {
  let { x, y, w, h: hh } = b;
  if (h.includes("e")) w = b.w + dx;
  if (h.includes("w")) w = b.w - dx;
  if (h.includes("s")) hh = b.h + dy;
  if (h.includes("n")) hh = b.h - dy;
  if (keepRatio && h.length === 2 && b.w > 0 && b.h > 0) {
    const k = Math.max(w / b.w, hh / b.h);
    w = b.w * k;
    hh = b.h * k;
  }
  w = Math.max(MIN_SIZE, w);
  hh = Math.max(MIN_SIZE, hh);
  if (h.includes("w")) x = b.x + b.w - w;
  if (h.includes("n")) y = b.y + b.h - hh;
  return { x, y, w, h: hh };
}

/** resizeRotated resizes a rotated element's box from handle h by a board
 * delta: the delta is taken in the element's frame, and the box moves so
 * the opposite handle stays where it was on the board. */
export function resizeRotated(
  b: Box,
  rot: number,
  h: Handle,
  dx: number,
  dy: number,
  keepRatio = false
): Box {
  if (!rot) return resizeBox(b, h, dx, dy, keepRatio);
  const d = rotatePoint(dx, dy, 0, 0, -rot);
  const nb = resizeBox(b, h, d.x, d.y, keepRatio);
  const c0 = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const c1 = rotatePoint(nb.x + nb.w / 2, nb.y + nb.h / 2, c0.x, c0.y, rot);
  return { x: c1.x - nb.w / 2, y: c1.y - nb.h / 2, w: nb.w, h: nb.h };
}

/** The angle, in degrees, of a rotate handle dragged to (x, y) around the
 * box's centre; snap (Shift) rounds to 15 degrees. */
export function angleTo(b: Box, x: number, y: number, snap = false): number {
  const deg =
    (Math.atan2(y - (b.y + b.h / 2), x - (b.x + b.w / 2)) * 180) / Math.PI + 90;
  const norm = ((deg + 540) % 360) - 180;
  return Math.round(snap ? Math.round(norm / 15) * 15 : norm);
}

/** The box around several elements. */
export function unionBox(boxes: Box[]): Box {
  const x0 = Math.min(...boxes.map((b) => b.x)),
    y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)),
    y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** scaleFields is how an element changes when the box `from` around a
 * selection becomes `to`: position and size scale; strokes and arrows scale
 * their points. */
export function scaleFields(
  el: El,
  from: Box,
  to: Box
): Record<string, unknown> {
  const sx = to.w / (from.w || 1),
    sy = to.h / (from.h || 1);
  const out: Record<string, unknown> = {
    x: Math.round(to.x + (el.x - from.x) * sx),
    y: Math.round(to.y + (el.y - from.y) * sy),
  };
  const sized = el as El & { w?: number; h?: number };
  if (typeof sized.w === "number")
    out.w = Math.max(MIN_SIZE, Math.round(sized.w * sx));
  if (typeof sized.h === "number")
    out.h = Math.max(MIN_SIZE, Math.round(sized.h * sy));
  if (el.type === "stroke" || el.type === "arrow")
    out.points = el.points.map((v, i) => Math.round(v * (i % 2 ? sy : sx)));
  return out;
}

/** Which types turn and take 8 handles of their own; the others scale with
 * the selection's box. */
export const turns = (type: string) =>
  ["sticky", "rect", "ellipse", "shape", "section", "text", "image"].includes(
    type
  );

/** Which types take text typed into them. */
export const takesText = (type: string) =>
  ["sticky", "text", "rect", "ellipse", "shape", "arrow"].includes(type);

type Way = Pick<Arrow, "x" | "y" | "line" | "fromSide" | "toSide"> & {
  points: number[];
};
/** Whether an arrow leaves (or arrives) across rather than down. */
function goesAcross(a: Way, side: Side | "auto" | undefined): boolean {
  if (side && side !== "auto") return side === "left" || side === "right";
  const [x0, y0, x1, y1] = a.points;
  return Math.abs(x1 - x0) >= Math.abs(y1 - y0);
}
/** How far from both shapes an arrow goes round. */
const ROUND = 40;
/** The two corners of an arrow that leaves and arrives on the same side: out,
 * past both shapes, and back. */
function outAndBack(a: Way): [number, number][] | undefined {
  const [x0, y0, x1, y1] = a.points;
  if (a.fromSide !== a.toSide) return undefined;
  switch (a.fromSide) {
    case "left":
    case "right": {
      const x =
        a.fromSide === "left"
          ? Math.min(x0, x1) - ROUND
          : Math.max(x0, x1) + ROUND;
      return [
        [x, y0],
        [x, y1],
      ];
    }
    case "top":
    case "bottom": {
      const y =
        a.fromSide === "top"
          ? Math.min(y0, y1) - ROUND
          : Math.max(y0, y1) + ROUND;
      return [
        [x0, y],
        [x1, y],
      ];
    }
  }
  return undefined;
}
/** How many of the boxes an arrow's way goes through. */
export function goesThrough(a: Way, boxes: Box[]): number {
  const way = along(a);
  return boxes.filter((b) =>
    way.slice(1).some(([x2, y2], i) => cuts(way[i][0], way[i][1], x2, y2, b))
  ).length;
}
/** Whether the line from (x1, y1) to (x2, y2) goes through the box. */
function cuts(x1: number, y1: number, x2: number, y2: number, b: Box) {
  let from = 0,
    to = 1;
  for (const [start, d, low, high] of [
    [x1, x2 - x1, b.x, b.x + b.w],
    [y1, y2 - y1, b.y, b.y + b.h],
  ]) {
    if (!d) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const t = [(low - start) / d, (high - start) / d].sort((p, q) => p - q);
    from = Math.max(from, t[0]);
    to = Math.min(to, t[1]);
  }
  return from < to;
}
/** The corners of an arrow's way, from its start to its end, as [x, y]; a
 * curved one bends towards those between. */
export function route(a: Way): [number, number][] {
  const [x0, y0, x1, y1] = a.points;
  const p = (x: number, y: number): [number, number] => [a.x + x, a.y + y];
  if (!a.line || a.line === "straight") return [p(x0, y0), p(x1, y1)];
  const out = goesAcross(a, a.fromSide),
    into = goesAcross(a, a.toSide);
  const mx = Math.round((x0 + x1) / 2),
    my = Math.round((y0 + y1) / 2);
  const around = outAndBack(a);
  const between = around
    ? around.map(([x, y]) => p(x, y))
    : out && into
      ? [p(mx, y0), p(mx, y1)]
      : !out && !into
        ? [p(x0, my), p(x1, my)]
        : out
          ? [p(x1, y0)]
          : [p(x0, y1)];
  return [p(x0, y0), ...between, p(x1, y1)];
}
/** Points along an arrow, its curve included. */
function along(a: Way): [number, number][] {
  const r = route(a);
  if (a.line !== "curved") return r;
  const [s, c1, c2 = c1, e] = r.length === 4 ? r : [r[0], r[1], r[1], r[2]];
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16,
      u = 1 - t;
    const at = (k: 0 | 1) =>
      u ** 3 * s[k] +
      3 * u * u * t * c1[k] +
      3 * u * t * t * c2[k] +
      t ** 3 * e[k];
    return [at(0), at(1)];
  });
}
function nearArrow(a: Arrow, x: number, y: number, r: number): boolean {
  const b = labelBox(a);
  if (a.text && inside(b, x, y)) return true;
  const way = along(a);
  return way.slice(1).some(([x2, y2], i) => {
    const [x1, y1] = way[i];
    const dx = x2 - x1,
      dy = y2 - y1;
    const t = Math.max(
      0,
      Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))
    );
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= r;
  });
}

/** The box an arrow's label sits in: centred on the arrow's middle. */
export function labelBox(a: Way & { size?: number }): Box {
  let mx = a.x + (a.points[0] + a.points[2]) / 2,
    my = a.y + (a.points[1] + a.points[3]) / 2;
  if (a.line === "elbow" && route(a).length === 3) [mx, my] = route(a)[1];
  const round = a.line === "elbow" ? outAndBack(a) : undefined;
  if (round)
    [mx, my] = [
      a.x + (round[0][0] + round[1][0]) / 2,
      a.y + (round[0][1] + round[1][1]) / 2,
    ];
  if (a.line === "curved") [mx, my] = along(a)[8];
  const size = a.size ?? 18;
  return { x: mx - 90, y: my - size, w: 180, h: size * 2 };
}

// ---- Snapping and layout --------------------------------------

/** A guide shown while snapping: a line at `at` on one axis, from..to on the other. */
export interface Guide {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

/** How far, in screen pixels, an edge or a centre pulls. */
export const SNAP_PX = 6;

const xs = (b: Box) => [b.x, b.x + b.w / 2, b.x + b.w];
const ys = (b: Box) => [b.y, b.y + b.h / 2, b.y + b.h];

/** snap is the nudge that lines a moving box up with the nearest edge or
 * centre of the others (within SNAP_PX on screen), and the guides to show. */
export function snap(
  moving: Box,
  others: Box[],
  zoom: number
): { dx: number; dy: number; guides: Guide[] } {
  const reach = SNAP_PX / zoom;
  let bestX: { d: number; at: number; o: Box } | null = null;
  let bestY: { d: number; at: number; o: Box } | null = null;
  for (const o of others) {
    for (const m of xs(moving))
      for (const t of xs(o)) {
        const d = t - m;
        if (Math.abs(d) <= reach && (!bestX || Math.abs(d) < Math.abs(bestX.d)))
          bestX = { d, at: t, o };
      }
    for (const m of ys(moving))
      for (const t of ys(o)) {
        const d = t - m;
        if (Math.abs(d) <= reach && (!bestY || Math.abs(d) < Math.abs(bestY.d)))
          bestY = { d, at: t, o };
      }
  }
  const dx = bestX?.d ?? 0,
    dy = bestY?.d ?? 0;
  const moved = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides: Guide[] = [];
  if (bestX)
    guides.push({
      axis: "x",
      at: bestX.at,
      from: Math.min(moved.y, bestX.o.y),
      to: Math.max(moved.y + moved.h, bestX.o.y + bestX.o.h),
    });
  if (bestY)
    guides.push({
      axis: "y",
      at: bestY.at,
      from: Math.min(moved.x, bestY.o.x),
      to: Math.max(moved.x + moved.w, bestY.o.x + bestY.o.w),
    });
  return { dx, dy, guides };
}

/** snapEdge pulls one edge value to the nearest edge or centre of the
 * others on its axis, for a resize. */
export function snapEdge(
  value: number,
  axis: "x" | "y",
  others: Box[],
  zoom: number
): { value: number; guide?: Guide } {
  const reach = SNAP_PX / zoom;
  let best: { d: number; o: Box; at: number } | null = null;
  for (const o of others)
    for (const t of axis === "x" ? xs(o) : ys(o)) {
      const d = t - value;
      if (Math.abs(d) <= reach && (!best || Math.abs(d) < Math.abs(best.d)))
        best = { d, o, at: t };
    }
  if (!best) return { value };
  const g: Guide =
    axis === "x"
      ? { axis, at: best.at, from: best.o.y - 40, to: best.o.y + best.o.h + 40 }
      : {
          axis,
          at: best.at,
          from: best.o.x - 40,
          to: best.o.x + best.o.w + 40,
        };
  return { value: best.at, guide: g };
}

export type AlignHow =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom";

/** align lines boxes up on the selection's edge or centre. */
export function align(
  boxes: (Box & { id: string })[],
  how: AlignHow
): { id: string; dx: number; dy: number }[] {
  const all = unionBox(boxes);
  return boxes.map((b) => {
    switch (how) {
      case "left":
        return { id: b.id, dx: all.x - b.x, dy: 0 };
      case "center":
        return { id: b.id, dx: all.x + all.w / 2 - (b.x + b.w / 2), dy: 0 };
      case "right":
        return { id: b.id, dx: all.x + all.w - (b.x + b.w), dy: 0 };
      case "top":
        return { id: b.id, dx: 0, dy: all.y - b.y };
      case "middle":
        return { id: b.id, dx: 0, dy: all.y + all.h / 2 - (b.y + b.h / 2) };
      case "bottom":
        return { id: b.id, dx: 0, dy: all.y + all.h - (b.y + b.h) };
    }
  });
}

/** distribute spaces boxes evenly between the first and the last on an axis. */
export function distribute(
  boxes: (Box & { id: string })[],
  axis: "x" | "y"
): { id: string; dx: number; dy: number }[] {
  if (boxes.length < 3) return boxes.map((b) => ({ id: b.id, dx: 0, dy: 0 }));
  const pos = (b: Box) => (axis === "x" ? b.x : b.y);
  const len = (b: Box) => (axis === "x" ? b.w : b.h);
  const sorted = [...boxes].sort((a, b) => pos(a) - pos(b));
  const start = pos(sorted[0]);
  const end = pos(sorted[sorted.length - 1]) + len(sorted[sorted.length - 1]);
  const gap =
    (end - start - sorted.reduce((s, b) => s + len(b), 0)) /
    (sorted.length - 1);
  let at = start;
  return sorted.map((b) => {
    const d = at - pos(b);
    at += len(b) + gap;
    return axis === "x"
      ? { id: b.id, dx: d, dy: 0 }
      : { id: b.id, dx: 0, dy: d };
  });
}

// ---- Bound arrows ----------------------------------------------

const SIDES: Side[] = ["top", "right", "bottom", "left"];

/** Whether an arrow may start or end on this element. */
export const bindable = (type: string) =>
  ["sticky", "text", "rect", "ellipse", "shape", "image"].includes(type);

/** The middle of each side of an element, rotation included. */
export function anchors(el: El): Record<Side, { x: number; y: number }> {
  const b = localBox(el);
  const rot = (el as { rot?: number }).rot ?? 0;
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  const at = (x: number, y: number) =>
    rot ? rotatePoint(x, y, cx, cy, rot) : { x, y };
  return {
    top: at(cx, b.y),
    right: at(b.x + b.w, cy),
    bottom: at(cx, b.y + b.h),
    left: at(b.x, cy),
  };
}

/** The side of an element nearest a point. */
export function nearestSide(el: El, toward: { x: number; y: number }): Side {
  const a = anchors(el);
  return SIDES.reduce((best, s) =>
    Math.hypot(a[s].x - toward.x, a[s].y - toward.y) <
    Math.hypot(a[best].x - toward.x, a[best].y - toward.y)
      ? s
      : best
  );
}

/** Where an arrow meets an element: a chosen side, or the side nearest `toward`. */
export function attachPoint(
  el: El,
  side: Side | "auto" | undefined,
  toward: { x: number; y: number }
) {
  return anchors(el)[!side || side === "auto" ? nearestSide(el, toward) : side];
}

const centre = (el: El) => {
  const b = bounds(el);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

/** An arrow's two ends on the board: a bound end follows its element. */
export function arrowEnds(
  a: Arrow,
  byId: Map<string, El>
): [number, number, number, number] {
  const from = a.from ? byId.get(a.from) : undefined;
  const to = a.to ? byId.get(a.to) : undefined;
  let p1 = { x: a.x + a.points[0], y: a.y + a.points[1] };
  let p2 = { x: a.x + a.points[2], y: a.y + a.points[3] };
  if (from) p1 = attachPoint(from, a.fromSide, to ? centre(to) : p2);
  if (to) p2 = attachPoint(to, a.toSide, from ? centre(from) : p1);
  return [p1.x, p1.y, p2.x, p2.y];
}

/** The elements with every bound arrow drawn between its ends' current places. */
export function resolveArrows<T extends El>(els: T[]): T[] {
  if (!els.some((e) => e.type === "arrow" && (e.from || e.to))) return els;
  const byId = new Map(els.map((e) => [e.id as string, e as El]));
  return els.map((e) => {
    if (e.type !== "arrow" || (!e.from && !e.to)) return e;
    const [x1, y1, x2, y2] = arrowEnds(e, byId);
    return { ...e, x: x1, y: y1, points: [0, 0, x2 - x1, y2 - y1] } as T;
  });
}

/** The ids to delete with these: the arrows bound to any of them. */
export function withBoundArrows(ids: string[], els: El[]): string[] {
  const gone = new Set(ids);
  const extra = els
    .filter(
      (e) =>
        e.type === "arrow" &&
        !gone.has(e.id as string) &&
        ((e.from && gone.has(e.from)) || (e.to && gone.has(e.to)))
    )
    .map((e) => e.id as string);
  return [...ids, ...extra];
}

// ---- Copy, groups and images -----------------------------------

/** The ids with every other member of their groups. */
export function withGroups(ids: string[], els: El[]): string[] {
  const groups = new Set(
    els
      .filter((e) => ids.includes(e.id as string) && e.group)
      .map((e) => e.group)
  );
  if (!groups.size) return ids;
  const out = new Set(ids);
  for (const e of els)
    if (e.group && groups.has(e.group)) out.add(e.id as string);
  return [...out];
}

/** Copies of elements, offset, with new ids: arrows bound between copies stay
 * bound to the copies, groups become new groups, locks are dropped. */
export function cloneAll(
  src: El[],
  dx: number,
  dy: number,
  newId: (type: string) => string,
  nextZ: () => string,
  author?: string
): { id: string; el: El }[] {
  const ids = new Map(src.map((e) => [e.id as string, newId(e.type)]));
  const groups = new Map<string, string>();
  return src
    .filter((e) => e.type !== "dot")
    .map((e) => {
      const el: Record<string, unknown> = {
        ...e,
        x: e.x + dx,
        y: e.y + dy,
        z: nextZ(),
      };
      delete el.id;
      delete el.locked;
      if ("author" in el && author) el.author = author;
      if (e.group) {
        if (!groups.has(e.group)) groups.set(e.group, newId("g"));
        el.group = groups.get(e.group);
      }
      if (e.type === "arrow") {
        for (const end of ["from", "to"] as const) {
          const was = e[end];
          if (was && ids.has(was)) el[end] = ids.get(was);
          else delete el[end];
        }
      }
      return { id: ids.get(e.id as string)!, el: el as unknown as El };
    });
}

/** The size an image is drawn at: at most `max` on its long side. */
export function fitImage(
  w: number,
  h: number,
  max = 1600
): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

// ---- Text that fits its content --------------------------------

/** How wide a text grows before it wraps, unless someone set its width. */
export const TEXT_MAX_W = 600;
const LINE = 1.4;
let ctx: CanvasRenderingContext2D | null | undefined;
let family = "sans-serif";
const measured = new Map<string, { w: number; h: number }>();

/** The width of one line in the board's font, or an estimate where there is no canvas. */
function lineWidth(line: string, size: number): number {
  if (ctx === undefined) {
    try {
      ctx =
        typeof document !== "undefined"
          ? document.createElement("canvas").getContext("2d")
          : null;
      if (typeof document !== "undefined" && document.body)
        family = getComputedStyle(document.body).fontFamily || family;
    } catch {
      ctx = null;
    }
  }
  if (!ctx) return line.length * size * 0.55;
  ctx.font = `500 ${size}px ${family}`;
  return ctx.measureText(line).width;
}

/** measureText is the box a text takes: as wide as its longest line, up to
 * maxWidth, where it wraps between words; the height counts every line. */
export function measureText(
  text: string,
  size: number,
  maxWidth: number
): { w: number; h: number } {
  const key = `${size}|${maxWidth}|${text}`;
  const hit = measured.get(key);
  if (hit) return hit;
  let widest = 0,
    lines = 0;
  for (const para of (text || " ").split("\n")) {
    let line = "";
    for (const word of para.split(/(\s+)/)) {
      const next = line + word;
      if (line && lineWidth(next.trimEnd(), size) > maxWidth) {
        widest = Math.max(widest, lineWidth(line.trimEnd(), size));
        lines++;
        line = word.trimStart();
      } else line = next;
    }
    widest = Math.max(widest, lineWidth(line.trimEnd(), size));
    lines++;
  }
  const out = {
    w: Math.ceil(Math.min(maxWidth, widest)) + 4,
    h: Math.ceil(size * LINE * lines),
  };
  if (measured.size > 2000) measured.clear();
  measured.set(key, out);
  return out;
}
