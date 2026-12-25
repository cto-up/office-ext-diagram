/** A diagram said in words, without positions, and the board's elements for it. */
import dagre from "@dagrejs/dagre";
import {
  INK_COLORS,
  arrowEnds,
  goesThrough,
  measureText,
  unionBox,
  zFront,
  type Arrow,
  type Box,
  type El,
  type Head,
  type Line,
  type ShapeKind,
  type Side,
} from "./board";

export interface GraphNode {
  id: string;
  text: string;
  shape?: ShapeKind;
  /** The group it is in. */
  in?: string;
}
export interface GraphLink {
  from: string;
  to: string;
  text?: string;
  dash?: Arrow["dash"];
  start?: Head;
  end?: Head;
}
export interface Graph {
  direction?: Side;
  /** `calls`: the nodes stand in a row, the links are messages, in order. */
  layout?: "flow" | "calls";
  line?: Line;
  nodes: GraphNode[];
  links: GraphLink[];
  groups?: { id: string; text: string; in?: string }[];
}

export const MAX_NODES = 200;
export const MAX_LINKS = 400;
export const MAX_WORDS = 200;

export class GraphTooLarge extends Error {
  constructor(
    readonly what: "nodes" | "links" | "text",
    readonly size: number,
    readonly limit: number
  ) {
    super(`${what}: ${size}, over ${limit}`);
  }
}
export function checkSize(g: Graph) {
  const over = (what: "nodes" | "links" | "text", size: number, limit: number) => {
    if (size > limit) throw new GraphTooLarge(what, size, limit);
  };
  over("nodes", g.nodes.length, MAX_NODES);
  over("links", g.links.length, MAX_LINKS);
  for (const t of [...g.nodes, ...g.links])
    over("text", [...(t.text ?? "")].length, MAX_WORDS);
  // A section's title is shorter.
  for (const s of g.groups ?? []) over("text", [...s.text].length, 80);
}

const RANKDIR = { right: "LR", left: "RL", bottom: "TB", top: "BT" } as const;
const TEXT = 18;

/** Without what an AI agent got wrong: an id used twice, a link to nothing. */
export function sound(g: Graph): Graph {
  const nodes = [...new Map(g.nodes.map((n) => [n.id, n])).values()];
  const ids = new Set(nodes.map((n) => n.id));
  return {
    ...g,
    nodes,
    links: g.links.filter((l) => ids.has(l.from) && ids.has(l.to)),
  };
}

/** As large as its text needs. The narrow shapes need more room around it. */
function sizeOf(n: GraphNode): { w: number; h: number } {
  const m = measureText(n.text || " ", TEXT, 220);
  const narrow = ["diamond", "triangle", "star", "ellipse", "cloud"].includes(
    n.shape ?? ""
  );
  const k = narrow ? (n.shape === "ellipse" || n.shape === "cloud" ? 1.45 : 2) : 1;
  return {
    w: Math.round(Math.max(120, (m.w + 40) * k)),
    h: Math.round(Math.max(60, (m.h + 28) * k)),
  };
}

type Made = { id: string; el: El };

/** The elements of a graph, laid out, its middle at (cx, cy). */
export function elementsOf(
  g: Graph,
  cx: number,
  cy: number,
  newId: (prefix: string) => string,
  author: string
): Made[] {
  checkSize(g);
  const { nodes, sections, lines } =
    g.layout === "calls" ? inARow(g) : asFlow(g);
  const all = unionBox([...nodes.values(), ...sections.map((s) => s.box)]);
  const dx = Math.round(cx - all.x - all.w / 2),
    dy = Math.round(cy - all.y - all.h / 2);
  const ids = new Map([...nodes.keys()].map((k) => [k, newId("sh")]));
  const sides = clearWays(g, nodes, lines);
  const zs = zFront(lines.length + g.nodes.length);
  const color = INK_COLORS[0];
  const at = (b: Box) => ({
    x: Math.round(b.x) + dx,
    y: Math.round(b.y) + dy,
    w: Math.round(b.w),
    h: Math.round(b.h),
  });
  return [
    ...sections.map(({ box, text }, i) => ({
      id: newId("se"),
      el: {
        type: "section",
        ...at(box),
        z: `a${String(i).padStart(3, "0")}`,
        title: text,
        color: INK_COLORS[2],
      } as El,
    })),
    ...lines.map(({ link, points: [x0, y0, x1, y1] = [0, 0, 0, 0], loose }, i) => ({
      id: newId("ar"),
      el: {
        type: "arrow",
        x: Math.round(x0) + dx,
        y: Math.round(y0) + dy,
        points: [0, 0, Math.round(x1 - x0), Math.round(y1 - y0)],
        z: zs[i],
        color,
        author,
        ...(loose ? {} : { from: ids.get(link.from), to: ids.get(link.to) }),
        ...(loose || !g.line || g.line === "straight" ? {} : { line: g.line }),
        ...sides.get(link),
        ...(link.text ? { text: link.text } : {}),
        ...(link.dash && link.dash !== "solid" ? { dash: link.dash } : {}),
        ...(link.start && link.start !== "none" ? { start: link.start } : {}),
        ...(link.end && link.end !== "arrow" ? { end: link.end } : {}),
      } as El,
    })),
    ...g.nodes.map((n, i) => ({
      id: ids.get(n.id)!,
      el: {
        type: "shape",
        kind: n.shape ?? "rounded",
        ...at(nodes.get(n.id)!),
        z: zs[lines.length + i],
        color,
        author,
        ...(n.text ? { text: n.text } : {}),
      } as El,
    })),
  ];
}

type Sides = Pick<Arrow, "fromSide" | "toSide">;
const ALL: Side[] = ["bottom", "top", "right", "left"];
/** From the same side to the same side goes round what is between. */
const WAYS: Sides[] = [
  ...ALL.map((s) => ({ fromSide: s, toSide: s })),
  ...ALL.flatMap((a) =>
    ALL.filter((b) => b !== a).map((b) => ({ fromSide: a, toSide: b }))
  ),
];
/** The sides of each arrow that would go through a shape: those by which it
 * goes through the fewest. */
function clearWays(
  g: Graph,
  nodes: Map<string, Box>,
  lines: Placed["lines"]
): Map<GraphLink, Sides> {
  const out = new Map<GraphLink, Sides>();
  if (g.line !== "elbow") return out;
  const els = new Map(
    g.nodes.map((n): [string, El] => [
      n.id,
      { type: "shape", kind: n.shape ?? "rounded", ...nodes.get(n.id)! } as El,
    ])
  );
  for (const { link, loose } of lines) {
    if (loose) continue;
    const boxes = [...nodes.entries()].map(([id, b]) =>
      // Its own two shapes are touched, not gone through.
      id === link.from || id === link.to
        ? { x: b.x + 2, y: b.y + 2, w: b.w - 4, h: b.h - 4 }
        : { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 }
    );
    const through = (sides: Sides) => {
      const a = {
        type: "arrow",
        x: 0,
        y: 0,
        points: [0, 0, 0, 0],
        line: "elbow",
        from: link.from,
        to: link.to,
        ...sides,
      } as unknown as Arrow;
      return goesThrough({ ...a, points: arrowEnds(a, els) }, boxes);
    };
    let least = through({});
    for (const sides of WAYS) {
      if (!least) break;
      const n = through(sides);
      if (n < least) {
        least = n;
        out.set(link, sides);
      }
    }
  }
  return out;
}

interface Placed {
  nodes: Map<string, Box>;
  sections: { box: Box; text: string }[];
  lines: { link: GraphLink; points?: number[]; loose?: boolean }[];
}

function asFlow(g: Graph): Placed {
  const d = new dagre.graphlib.Graph({ multigraph: true, compound: true });
  d.setGraph({
    rankdir: RANKDIR[g.direction ?? "right"],
    nodesep: 40,
    ranksep: g.links.some((l) => l.text) ? 110 : 80,
  });
  d.setDefaultEdgeLabel(() => ({}));
  for (const n of g.nodes) {
    const { w, h } = sizeOf(n);
    d.setNode(n.id, { width: w, height: h });
  }
  // A group without a shape in it has nothing to go around.
  const group = (id: string) => `group ${id}`;
  const groups = g.groups ?? [];
  const holds = (id: string): boolean =>
    g.nodes.some((n) => n.in === id) ||
    groups.some((s) => s.in === id && holds(s.id));
  const shown = groups.filter((s) => holds(s.id));
  for (const s of shown) d.setNode(group(s.id), {});
  for (const s of shown) if (s.in) d.setParent(group(s.id), group(s.in));
  for (const n of g.nodes) if (n.in) d.setParent(n.id, group(n.in));
  g.links.forEach((l, i) => {
    if (l.from !== l.to) d.setEdge(l.from, l.to, {}, String(i));
  });
  dagre.layout(d);
  const box = (id: string): Box => {
    const p = d.node(id);
    return { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height };
  };
  const nodes = new Map(g.nodes.map((n) => [n.id, box(n.id)]));
  // Around its shapes, with room for its title; an outer one goes around those
  // in it.
  const around = (id: string): Box => {
    const inner = unionBox([
      ...g.nodes.filter((n) => n.in === id).map((n) => nodes.get(n.id)!),
      ...shown.filter((s) => s.in === id).map((s) => around(s.id)),
    ]);
    return { x: inner.x - 20, y: inner.y - 56, w: inner.w + 40, h: inner.h + 76 };
  };
  const outerFirst = (s: { in?: string }): number =>
    s.in ? 1 + outerFirst(shown.find((o) => o.id === s.in) ?? {}) : 0;
  return {
    nodes,
    sections: [...shown]
      .sort((a, b) => outerFirst(a) - outerFirst(b))
      .map((s) => ({ box: around(s.id), text: s.text })),
    lines: g.links.filter((l) => l.from !== l.to).map((link) => ({ link })),
  };
}

/** Who talks to whom: a column each, a line down from it, the messages below
 * one another. */
function inARow(g: Graph): Placed {
  const nodes = new Map<string, Box>();
  const mid = new Map<string, number>();
  const longest = Math.max(
    0,
    ...g.links.map((l) => measureText(l.text ?? "", TEXT, 180).w)
  );
  const room = Math.max(60, longest + 60 - 120);
  let x = 0;
  for (const n of g.nodes) {
    const s = sizeOf(n);
    nodes.set(n.id, { x, y: 0, ...s });
    mid.set(n.id, x + s.w / 2);
    x += s.w + room;
  }
  const top = Math.max(...[...nodes.values()].map((b) => b.h), 0);
  const step = 70;
  const lines: Placed["lines"] = g.links.map((link, i) => {
    const y = top + (i + 1) * step;
    const a = mid.get(link.from)!;
    // To itself: a short line beside its own.
    const b = link.from === link.to ? a + 50 : mid.get(link.to)!;
    return { link, loose: true, points: [a, y, b, y] };
  });
  const bottom = top + (g.links.length + 1) * step;
  for (const n of g.nodes)
    lines.unshift({
      link: { from: n.id, to: n.id, dash: "dashed", end: "none" },
      loose: true,
      points: [mid.get(n.id)!, nodes.get(n.id)!.h, mid.get(n.id)!, bottom],
    });
  return { nodes, sections: [], lines };
}
