/** Diagrams drawn step by step: the next shape, its place, and Tidy up. */
import dagre from "@dagrejs/dagre";
import {
  bounds,
  overlaps,
  unionBox,
  type Arrow,
  type Box,
  type El,
  type ShapeKind,
  type Side,
} from "./board";

export type Node = El & { id: string; w: number; h: number };
type Item = El & { id: string };

/** The room between a shape and the next, along the way and across it. */
export const GAP = 80;
const ACROSS = 40;

const NODES = ["rect", "ellipse", "shape", "sticky"];
export const isNode = (e: El | undefined): e is Node =>
  !!e && NODES.includes(e.type);

/** Both ends are shapes, and not the same one. */
export function links(els: Item[]): (Arrow & { id: string })[] {
  const nodes = new Set(els.filter(isNode).map((e) => e.id));
  return els.filter(
    (e): e is Arrow & { id: string } =>
      e.type === "arrow" &&
      !!e.from &&
      !!e.to &&
      e.from !== e.to &&
      nodes.has(e.from) &&
      nodes.has(e.to)
  );
}

export function parentOf(id: string, els: Item[]): Node | undefined {
  const from = links(els).find((a) => a.to === id)?.from;
  return els.find((e): e is Node => e.id === from && isNode(e));
}

/** How the arrow to the next shape looks: as the last one after `from`, or
 * the one before it. */
export function linkLike(from: string, els: Item[]): Record<string, unknown> {
  const all = links(els);
  const like =
    all.findLast((a) => a.from === from) ?? all.find((a) => a.to === from);
  if (!like) return { line: "elbow" };
  const out: Record<string, unknown> = {};
  for (const k of ["line", "start", "end", "width", "dash"] as const)
    if (like[k] !== undefined) out[k] = like[k];
  return out;
}

/** Where `to` is, seen from `from`. */
export function sideOf(from: El, to: El): Side {
  const a = bounds(from),
    b = bounds(to);
  const dx = b.x + b.w / 2 - a.x - a.w / 2,
    dy = b.y + b.h / 2 - a.y - a.h / 2;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

/** The way the diagram goes at a shape: on from its parent, else to the right. */
export function wayOn(id: string, els: Item[]): Side {
  const el = els.find((e) => e.id === id);
  const parent = parentOf(id, els);
  return el && parent ? sideOf(parent, el) : "right";
}

const lies = (side: Side) => side === "right" || side === "left";

/** The place nearest to `box` where it covers nothing: tried further and
 * further across the way, on both sides, below or right first. */
export function freePlace(box: Box, side: Side, els: El[]): Box {
  const taken = els
    .filter((e) => !["section", "frame", "dot", "arrow"].includes(e.type))
    .map(bounds);
  const room = (b: Box) => {
    const wide = { x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 };
    return !taken.some((t) => overlaps(t, wide));
  };
  const step = (lies(side) ? box.h : box.w) + ACROSS;
  for (let i = 0; i <= taken.length * 2 + 2; i++) {
    const off = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * step;
    const at = lies(side)
      ? { ...box, y: box.y + off }
      : { ...box, x: box.x + off };
    if (room(at)) return at;
  }
  // Everything beside it is taken: past the last one.
  const all = unionBox(taken);
  return lies(side)
    ? { ...box, y: all.y + all.h + ACROSS }
    : { ...box, x: all.x + all.w + ACROSS };
}

/** Where the next shape goes on a side of `from`. */
export function nextPlace(from: Node, side: Side, els: El[]): Box {
  const b = bounds(from);
  const cx = b.x + b.w / 2 - from.w / 2,
    cy = b.y + b.h / 2 - from.h / 2;
  const box = { x: cx, y: cy, w: from.w, h: from.h };
  if (side === "right") box.x = b.x + b.w + GAP;
  if (side === "left") box.x = b.x - GAP - from.w;
  if (side === "bottom") box.y = b.y + b.h + GAP;
  if (side === "top") box.y = b.y - GAP - from.h;
  const at = freePlace(box, side, els);
  return { ...at, x: Math.round(at.x), y: Math.round(at.y) };
}

/** What the next shape takes from the one before it. A decision is followed by
 * a step, not by another decision. */
export function likeness(from: Node): Record<string, unknown> {
  const f = from as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { type: from.type, w: from.w, h: from.h };
  for (const k of ["kind", "color", "fill", "width", "dash", "size", "align"])
    if (f[k] !== undefined) out[k] = f[k];
  if (out.kind === "diamond") out.kind = "rounded" satisfies ShapeKind;
  return out;
}

/** Where the + of each side are: `out` away from it, further on top, past the
 * handle that turns the shape. */
export function plusAt(el: Node, out: number, top: number) {
  const b = bounds(el);
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2;
  return [
    { side: "right", x: b.x + b.w + out, y: cy },
    { side: "bottom", x: cx, y: b.y + b.h + out },
    { side: "left", x: b.x - out, y: cy },
    { side: "top", x: cx, y: b.y - top },
  ] as { side: Side; x: number; y: number }[];
}

/** The same elements, a diagram's shapes in the order its arrows go. */
export function inOrder<T extends { id?: unknown }>(items: T[], els: Item[]): T[] {
  const arrows = links(els);
  const byId = new Map(items.map((e) => [e.id as string, e]));
  const rank = new Map(items.map((e, i) => [e.id as string, i]));
  const next = new Map<string, string[]>();
  const second = new Set<string>();
  for (const a of arrows) {
    if (!byId.has(a.from!) || !byId.has(a.to!)) continue;
    next.set(a.from!, [...(next.get(a.from!) ?? []), a.to!]);
    second.add(a.to!);
  }
  const seen = new Set<string>();
  const out: T[] = [];
  const walk = (first: string) => {
    const todo = [first];
    while (todo.length) {
      const id = todo.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(byId.get(id)!);
      const then = [...(next.get(id) ?? [])];
      todo.push(...then.sort((a, b) => rank.get(b)! - rank.get(a)!));
    }
  };
  for (const e of items) if (!second.has(e.id as string)) walk(e.id as string);
  // A ring has no first shape.
  for (const e of items) walk(e.id as string);
  return out;
}

const RANKDIR = { right: "LR", left: "RL", bottom: "TB", top: "BT" } as const;

/** The way most of its arrows go. */
export function reads(els: Item[]): Side {
  const byId = new Map(els.map((e) => [e.id, e]));
  let dx = 0,
    dy = 0;
  for (const a of links(els)) {
    const f = bounds(byId.get(a.from!)!),
      t = bounds(byId.get(a.to!)!);
    dx += t.x + t.w / 2 - f.x - f.w / 2;
    dy += t.y + t.h / 2 - f.y - f.h / 2;
  }
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

/** Where every linked shape goes so that the diagram is easy to read: only
 * those of `only`, if there are two or more. A locked shape stays; what is in
 * a group with a shape goes with it. `to` turns the diagram that way. */
export function tidy(
  els: Item[],
  only: string[] = [],
  to?: Side
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const picked = new Set(only);
  const free = els.filter(
    (e) =>
      e.type === "arrow" ||
      (isNode(e) && !e.locked && (picked.size < 2 || picked.has(e.id)))
  );
  const arrows = links(free);
  if (!arrows.length) return out;
  const linked = new Set(arrows.flatMap((a) => [a.from!, a.to!]));
  const nodes = free.filter((e): e is Node => linked.has(e.id) && isNode(e));

  const way = to ?? reads([...nodes, ...arrows]);
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: RANKDIR[way], nodesep: ACROSS, ranksep: GAP });
  g.setDefaultEdgeLabel(() => ({}));
  // In reading order, so that two people who tidy up get the same.
  const across = (e: Node) => (lies(way) ? e.y : e.x);
  nodes.sort((a, b) => across(a) - across(b) || (a.id < b.id ? -1 : 1));
  for (const n of nodes) {
    const b = bounds(n);
    g.setNode(n.id, { width: b.w, height: b.h });
  }
  for (const a of arrows) g.setEdge(a.from!, a.to!, {}, a.id);
  dagre.layout(g);

  const placed = nodes.map((n) => {
    const p = g.node(n.id);
    const b = bounds(n);
    return { n, b, x: p.x - b.w / 2, y: p.y - b.h / 2, w: b.w, h: b.h };
  });
  const before = unionBox(placed.map((p) => p.b));
  const after = unionBox(placed);
  const moving = new Set(nodes.map((n) => n.id));
  const mates = new Map<string, string>();
  for (const n of nodes) if (n.group) mates.set(n.group, n.id);
  const follows = (e: Item) =>
    !!e.group && !e.locked && !moving.has(e.id) && mates.has(e.group);
  const at = freePlace(
    { x: before.x, y: before.y, w: after.w, h: after.h },
    way,
    els.filter((e) => !moving.has(e.id) && !follows(e))
  );
  const by = new Map<string, { dx: number; dy: number }>();
  for (const p of placed) {
    const dx = Math.round(at.x + p.x - after.x - p.b.x),
      dy = Math.round(at.y + p.y - after.y - p.b.y);
    by.set(p.n.id, { dx, dy });
    if (dx || dy) out.set(p.n.id, { x: p.n.x + dx, y: p.n.y + dy });
  }
  for (const e of els) {
    if (!follows(e) || (e.type === "arrow" && e.from && e.to)) continue;
    const d = by.get(mates.get(e.group!)!)!;
    if (d.dx || d.dy) out.set(e.id, { x: e.x + d.dx, y: e.y + d.dy });
  }
  return out;
}
