/** Ready-made diagrams, for an empty board. */
import {
  INK_COLORS,
  zFront,
  type El,
  type Head,
  type Line,
  type ShapeKind,
} from "./board";

export const STARTERS = [
  "flowchart",
  "mindmap",
  "timeline",
  "swimlanes",
  "orgchart",
  "network",
  "wireframe",
] as const;
export type Starter = (typeof STARTERS)[number];
/** Offered at once; the others are under More. */
export const FIRST_STARTERS = 3;

/** Those that may go down instead, where there is no room across. */
export const RUNS_ACROSS: Starter[] = ["flowchart", "timeline", "network"];

type Word = string;
type Node = [
  key: string,
  kind: ShapeKind,
  x: number,
  y: number,
  w: number,
  h: number,
  word: Word,
];
interface Plan {
  nodes: Node[];
  links?: [from: string, to: string][];
  /** The way its arrows take: corners, unless said. */
  line?: Line;
  end?: Head;
  lanes?: [x: number, y: number, w: number, h: number, word: Word][];
}

const PLANS: Record<Starter, Plan> = {
  flowchart: {
    nodes: [
      ["a", "ellipse", 0, 20, 160, 80, "start"],
      ["b", "rounded", 240, 20, 160, 80, "step"],
      ["c", "diamond", 480, 0, 180, 120, "question"],
      ["d", "rounded", 740, -60, 160, 80, "yes"],
      ["e", "rounded", 740, 100, 160, 80, "no"],
      ["f", "ellipse", 980, 20, 160, 80, "end"],
    ],
    links: [
      ["a", "b"],
      ["b", "c"],
      ["c", "d"],
      ["c", "e"],
      ["d", "f"],
      ["e", "f"],
    ],
  },
  mindmap: {
    line: "curved",
    end: "none",
    nodes: [
      ["a", "ellipse", 0, 0, 200, 100, "topic"],
      ["b", "rounded", 300, -110, 160, 70, "idea"],
      ["c", "rounded", 300, 15, 160, 70, "idea"],
      ["d", "rounded", 300, 140, 160, 70, "idea"],
      ["e", "rounded", -260, -110, 160, 70, "idea"],
      ["f", "rounded", -260, 15, 160, 70, "idea"],
      ["g", "rounded", -260, 140, 160, 70, "idea"],
    ],
    links: [
      ["a", "b"],
      ["a", "c"],
      ["a", "d"],
      ["a", "e"],
      ["a", "f"],
      ["a", "g"],
    ],
  },
  timeline: {
    nodes: [
      ["a", "rounded", 0, 0, 180, 80, "month"],
      ["b", "rounded", 260, 0, 180, 80, "month"],
      ["c", "rounded", 520, 0, 180, 80, "month"],
      ["d", "rounded", 780, 0, 180, 80, "month"],
      ["e", "star", 1040, -30, 140, 140, "launch"],
    ],
    links: [
      ["a", "b"],
      ["b", "c"],
      ["c", "d"],
      ["d", "e"],
    ],
  },
  swimlanes: {
    lanes: [
      [0, 0, 1000, 180, "customer"],
      [0, 200, 1000, 180, "team"],
      [0, 400, 1000, 180, "partner"],
    ],
    nodes: [
      ["a", "ellipse", 60, 60, 160, 80, "start"],
      ["b", "rounded", 300, 260, 160, 80, "step"],
      ["c", "rounded", 540, 460, 160, 80, "step"],
      ["d", "ellipse", 780, 60, 160, 80, "end"],
    ],
    links: [
      ["a", "b"],
      ["b", "c"],
      ["c", "d"],
    ],
  },
  orgchart: {
    end: "none",
    nodes: [
      ["a", "rounded", 300, 0, 180, 80, "lead"],
      ["b", "rounded", 0, 160, 180, 80, "role"],
      ["c", "rounded", 300, 160, 180, 80, "role"],
      ["d", "rounded", 600, 160, 180, 80, "role"],
      ["e", "rounded", 0, 320, 180, 80, "role"],
      ["f", "rounded", 600, 320, 180, 80, "role"],
    ],
    links: [
      ["a", "b"],
      ["a", "c"],
      ["a", "d"],
      ["b", "e"],
      ["d", "f"],
    ],
  },
  network: {
    nodes: [
      ["a", "cloud", 0, 60, 200, 120, "internet"],
      ["b", "rect", 280, 80, 160, 80, "firewall"],
      ["c", "rect", 520, 0, 160, 80, "server"],
      ["d", "rect", 520, 160, 160, 80, "server"],
      ["e", "cylinder", 760, 60, 140, 120, "database"],
    ],
    links: [
      ["a", "b"],
      ["b", "c"],
      ["b", "d"],
      ["c", "e"],
      ["d", "e"],
    ],
  },
  wireframe: {
    nodes: [
      ["a", "rect", 0, 0, 800, 560, ""],
      ["b", "rect", 20, 20, 760, 60, "header"],
      ["c", "rect", 20, 100, 180, 440, "menu"],
      ["d", "rect", 220, 100, 560, 260, "picture"],
      ["e", "rounded", 220, 380, 260, 160, "text"],
      ["f", "rounded", 520, 440, 260, 60, "button"],
    ],
  },
};

/** The elements of a ready-made diagram, its middle at (cx, cy). */
export function starter(
  which: Starter,
  words: Record<string, string>,
  cx: number,
  cy: number,
  newId: (prefix: string) => string,
  author: string
): { id: string; el: El }[] {
  const { nodes, links = [], lanes = [], line = "elbow", end } = PLANS[which];
  const boxes = [
    ...nodes.map(([, , x, y, w, h]) => [x, y, w, h]),
    ...lanes.map(([x, y, w, h]) => [x, y, w, h]),
  ];
  const mid = (i: 0 | 1) =>
    (Math.min(...boxes.map((b) => b[i])) +
      Math.max(...boxes.map((b) => b[i] + b[i + 2]))) /
    2;
  const dx = Math.round(cx - mid(0)),
    dy = Math.round(cy - mid(1));
  const ids = new Map(nodes.map(([k]) => [k, newId("sh")]));
  const zs = zFront(links.length + nodes.length);
  const color = INK_COLORS[0];
  return [
    ...lanes.map(([x, y, w, h, word], i) => ({
      id: newId("se"),
      el: {
        type: "section",
        x: x + dx,
        y: y + dy,
        w,
        h,
        z: `a${i}`,
        title: words[word],
        color: INK_COLORS[2],
      } as El,
    })),
    ...links.map(([from, to], i) => ({
      id: newId("ar"),
      el: {
        type: "arrow",
        x: dx,
        y: dy,
        points: [0, 0, 0, 0],
        z: zs[i],
        color,
        author,
        from: ids.get(from),
        to: ids.get(to),
        line,
        ...(end ? { end } : {}),
      } as El,
    })),
    ...nodes.map(([key, kind, x, y, w, h, word], i) => ({
      id: ids.get(key)!,
      el: {
        type: "shape",
        kind,
        x: x + dx,
        y: y + dy,
        w,
        h,
        z: zs[links.length + i],
        color,
        author,
        ...(word ? { text: words[word] } : {}),
      } as El,
    })),
  ];
}
