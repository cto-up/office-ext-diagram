/** Shapes kept to be used again: the team's, and those of a library file. */
import type { AppElement, AppOp, AppTeam } from "office-app-sdk";
import {
  bounds,
  byZ,
  cloneAll,
  unionBox,
  type El,
  type Head,
  type ShapeKind,
} from "./board";

/** The limits of a team's shapes. The manifest has them too. */
export const MAX_SHAPES = 200;
export const MAX_NAME = 60;
export const MAX_ELEMENTS = 100;
export const MAX_DATA = 100_000;
export const MAX_ALL = 2_000_000;
/** The largest library file read, in bytes. */
export const MAX_FILE = 5_000_000;

export interface Kept {
  id: string;
  name: string;
  els: El[];
}
/** Something past its limit; `n` and `max` are in KB where it is a size. */
export interface TooMuch {
  what: "elements" | "size" | "shapes" | "all" | "file" | "name";
  n: number;
  max: number;
}
const kb = (n: number) => Math.ceil(n / 1000);
const TYPES = new Set(
  "stroke sticky text rect ellipse arrow section shape image".split(" ")
);

/** Copies of elements with their corner at 0,0 and no one's name on them. */
export function lifted(els: El[]): El[] {
  const src = els.filter((e) => TYPES.has(e.type)).sort(byZ);
  if (!src.length) return [];
  const all = unionBox(src.map((e) => bounds(e)));
  let id = 0,
    z = 0;
  return cloneAll(
    src,
    -Math.round(all.x),
    -Math.round(all.y),
    () => `e${id++}`,
    () => "b" + String(z++).padStart(4, "0")
  ).map(({ id, el }) => {
    const { author: _a, group: _g, ...rest } = el;
    return { ...rest, id } as unknown as El;
  });
}

const dataOf = (els: El[]) => JSON.stringify(els);
export function tooLarge(els: El[]): TooMuch | undefined {
  if (els.length > MAX_ELEMENTS)
    return { what: "elements", n: els.length, max: MAX_ELEMENTS };
  const n = dataOf(els).length;
  if (n > MAX_DATA) return { what: "size", n: kb(n), max: kb(MAX_DATA) };
}
/** Why `more` cannot join what the team keeps. */
export function noRoom(team: AppTeam, more: Kept[]): TooMuch | undefined {
  const kept = Object.values(team.elements);
  const n = kept.length + more.length;
  if (n > MAX_SHAPES) return { what: "shapes", n, max: MAX_SHAPES };
  const size = JSON.stringify(kept).length + JSON.stringify(more.map(asSaved)).length;
  if (size > MAX_ALL) return { what: "all", n: kb(size), max: kb(MAX_ALL) };
}

export const asSaved = (s: Kept): AppElement => ({
  type: "saved",
  name: s.name,
  author: "",
  data: dataOf(s.els),
});
export const keep = (s: Kept): AppOp => ({
  op: "put",
  id: s.id,
  element: asSaved(s),
});

/** The team's shapes by name, without those this version cannot draw. */
export function keptIn(team: AppTeam, locale: string): Kept[] {
  return Object.entries(team.elements)
    .flatMap(([id, e]) => {
      const els = readData(String(e.data ?? ""));
      return els ? [{ id, name: String(e.name ?? ""), els }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}
function readData(data: string): El[] | undefined {
  try {
    const els = JSON.parse(data) as El[];
    if (!Array.isArray(els) || !els.length || els.length > MAX_ELEMENTS) return;
    if (!els.every((e) => TYPES.has(e.type) && typeof e.z === "string")) return;
    const box = unionBox(els.map((e) => bounds(e)));
    return Object.values(box).every(Number.isFinite) ? els : undefined;
  } catch {
    return undefined;
  }
}

/** Posts of at most 20 ops and about 500 KB. */
export function posts(ops: AppOp[]): AppOp[][] {
  const out: AppOp[][] = [];
  let size = 0;
  for (const op of ops) {
    const n = JSON.stringify(op).length;
    if (!out.length || out.at(-1)!.length === 20 || size + n > 500_000) {
      out.push([]);
      size = 0;
    }
    out.at(-1)!.push(op);
    size += n;
  }
  return out;
}

// ---- A library file of Excalidraw -----------------------------------------
type Drawn = Record<string, unknown> & { type: string };
export interface LibraryFile {
  shapes: Kept[];
  /** The names of those that could not be read. */
  unread: string[];
}

/** A `.excalidrawlib` text; undefined when it is not one. `unnamed` names the
 * nth shape that has no name. */
export function readLibrary(
  text: string,
  newId: () => string,
  unnamed: (n: number) => string
): LibraryFile | undefined {
  let file: { type?: unknown; libraryItems?: unknown; library?: unknown };
  try {
    file = JSON.parse(text);
  } catch {
    return undefined;
  }
  const items = file?.libraryItems ?? file?.library;
  if (file?.type !== "excalidrawlib" || !Array.isArray(items)) return undefined;
  const out: LibraryFile = { shapes: [], unread: [] };
  items.forEach((item, i) => {
    const drawn = (Array.isArray(item) ? item : item?.elements) as Drawn[];
    const given = typeof item?.name === "string" ? item.name.trim() : "";
    const name = given.length > 0 && given.length <= MAX_NAME ? given : unnamed(i + 1);
    const els = Array.isArray(drawn) ? converted(drawn) : undefined;
    const own = els && lifted(els);
    if (own?.length && !tooLarge(own))
      out.shapes.push({ id: newId(), name, els: own });
    else out.unread.push(given || name);
  });
  return out;
}

const num = (v: unknown, or = 0) =>
  typeof v === "number" && Number.isFinite(v) ? v : or;
const between = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
function hex(v: unknown): string | undefined {
  const s = String(v ?? "");
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{8}$/i.test(s)) return s.slice(0, 7);
  if (/^#[0-9a-f]{3}$/i.test(s))
    return "#" + [...s.slice(1)].map((c) => c + c).join("");
  return { black: "#000000", white: "#ffffff", red: "#ff0000" }[s];
}
const HEADS: Record<string, Head> = { dot: "dot", circle: "dot" };
const headOf = (v: unknown): Head =>
  v ? (HEADS[String(v)] ?? "arrow") : "none";

/** Its elements as the board's; undefined when one of them has no like. */
function converted(drawn: Drawn[]): El[] | undefined {
  const out: Record<string, unknown>[] = [];
  const made = new Map<string, Record<string, unknown>>();
  for (const d of drawn) {
    if (!d || typeof d !== "object") return undefined;
    if (d.isDeleted) continue;
    const back = hex(d.backgroundColor);
    const wide = num(d.strokeWidth, 2);
    const style = {
      x: num(d.x),
      y: num(d.y),
      z: "b" + String(out.length).padStart(5, "0"),
      color: hex(d.strokeColor) ?? back ?? "#1e2b43",
      ...(d.angle ? { rot: Math.round((num(d.angle) * 180) / Math.PI) } : {}),
    };
    const opacity = between(num(d.opacity, 100) / 100, 0.1, 1);
    const line = {
      ...style,
      opacity,
      width: between(wide, 1, 32),
      ...(["dashed", "dotted"].includes(String(d.strokeStyle))
        ? { dash: d.strokeStyle }
        : {}),
    };
    const add = (el: Record<string, unknown>) => {
      out.push({ id: `x${out.length}`, ...el });
      if (typeof d.id === "string") made.set(d.id, out.at(-1)!);
    };
    const points = Array.isArray(d.points)
      ? (d.points as unknown[]).map((p) =>
          Array.isArray(p) ? [num(p[0]), num(p[1])] : [0, 0]
        )
      : [];
    switch (d.type) {
      case "rectangle":
      case "ellipse":
      case "diamond": {
        const kind: ShapeKind =
          d.type !== "rectangle" ? d.type : d.roundness ? "rounded" : "rect";
        add({
          ...line,
          type: "shape",
          kind,
          w: Math.abs(num(d.width)),
          h: Math.abs(num(d.height)),
          ...(back ? { fill: true } : {}),
        });
        break;
      }
      case "text": {
        const text = String(d.originalText ?? d.text ?? "");
        const holder = made.get(String(d.containerId ?? ""));
        if (holder && holder.type !== "stroke" && text.length <= 500) {
          holder.text = text;
          holder.size = between(num(d.fontSize, 20), 8, 120);
          break;
        }
        if (text.length > 2000) return undefined;
        const align = String(d.textAlign);
        add({
          ...style,
          type: "text",
          text,
          size: between(num(d.fontSize, 20), 8, 200),
          // Office's font is a little wider than the file's.
          w: Math.ceil(num(d.width, 100) * 1.15),
          ...(["center", "right"].includes(align) ? { align } : {}),
        });
        break;
      }
      case "line":
      case "arrow": {
        if (points.length < 2) return undefined;
        const [start, end] = [headOf(d.startArrowhead), headOf(d.endArrowhead)];
        if (points.length > 2 && (d.roundness || points.length > 13)) {
          add(strokeOf({ ...style, opacity }, points, wide * 1.5));
          break;
        }
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]];
          add({
            ...line,
            type: "arrow",
            x: style.x + a[0],
            y: style.y + a[1],
            points: [0, 0, Math.round(b[0] - a[0]), Math.round(b[1] - a[1])],
            start: i === 1 ? start : "none",
            end: i === points.length - 1 ? end : "none",
          });
        }
        break;
      }
      case "freedraw":
        if (!points.length || points.length > 4000) return undefined;
        add(strokeOf({ ...style, opacity }, points, wide * 4));
        break;
      default:
        return undefined;
    }
  }
  return out as unknown as El[];
}
const strokeOf = (
  style: Record<string, unknown>,
  points: number[][],
  width: number
) => ({
  ...style,
  type: "stroke",
  width: between(width, 1, 64),
  points: points.flat().map(Math.round),
});
