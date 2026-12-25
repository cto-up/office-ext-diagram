/** The ready-made sets of the Shapes panel. Every drawing here was made for
 * this project. */
import type { ShapeKind } from "./board";

export const SETS = ["general", "flow", "network", "people", "screen"] as const;
export type SetName = (typeof SETS)[number];

/** One choice of the panel: a kind of shape, with its name and usual size. */
export interface Ready {
  id: string;
  set: SetName;
  kind: ShapeKind;
  w: number;
  h: number;
}

const set = (
  name: SetName,
  list: [id: string, kind: ShapeKind, w: number, h: number][]
): Ready[] => list.map(([id, kind, w, h]) => ({ id, set: name, kind, w, h }));

export const READY: Ready[] = [
  ...set("general", [
    ["rect", "rect", 160, 80],
    ["rounded", "rounded", 160, 80],
    ["ellipse", "ellipse", 160, 80],
    ["diamond", "diamond", 160, 100],
    ["triangle", "triangle", 120, 100],
    ["cylinder", "cylinder", 100, 100],
    ["cloud", "cloud", 160, 100],
    ["callout", "callout", 160, 100],
    ["star", "star", 110, 110],
  ]),
  ...set("flow", [
    ["terminal", "terminal", 160, 60],
    ["process", "rect", 160, 80],
    ["decision", "diamond", 170, 110],
    ["data", "data", 160, 80],
    ["document", "document", 160, 90],
    ["subprocess", "subprocess", 160, 80],
    ["manual", "manual", 160, 80],
    ["preparation", "preparation", 170, 80],
    ["delay", "delay", 140, 80],
    ["offpage", "offpage", 90, 90],
  ]),
  ...set("network", [
    ["server", "server", 70, 90],
    ["database", "cylinder", 100, 100],
    ["cloudService", "cloud", 160, 100],
    ["internet", "internet", 90, 90],
    ["router", "router", 100, 70],
    ["switch", "switch", 110, 70],
    ["firewall", "firewall", 90, 80],
    ["desktop", "desktop", 110, 90],
    ["laptop", "laptop", 120, 80],
    ["mobile", "mobile", 50, 90],
    ["bucket", "bucket", 80, 80],
    ["queue", "queue", 120, 60],
    ["box", "box", 80, 90],
    ["lock", "lock", 60, 80],
  ]),
  ...set("people", [
    ["person", "person", 70, 90],
    ["group", "group", 130, 80],
    ["building", "building", 80, 110],
    ["house", "house", 100, 90],
    ["factory", "factory", 120, 90],
    ["shop", "shop", 110, 90],
    ["truck", "truck", 130, 80],
  ]),
  ...set("screen", [
    ["browser", "browser", 420, 280],
    ["phoneScreen", "mobile", 200, 380],
    ["button", "rounded", 130, 44],
    ["field", "field", 220, 44],
    ["checkbox", "checkbox", 28, 28],
    ["picture", "picture", 180, 120],
    ["list", "list", 200, 160],
    ["table", "table", 260, 160],
    ["dropdown", "dropdown", 180, 44],
  ]),
];

/** Outlines in a box of 100 by 100, with the letters M L H V C A Z only. */
const DRAWN: Partial<Record<ShapeKind, string>> = {
  data: "M20 0 H100 L80 100 H0 Z",
  document: "M0 0 H100 V88 C78 74 62 76 50 88 C38 100 20 100 0 90 Z",
  subprocess: "M0 0 H100 V100 H0 Z M9 0 V100 M91 0 V100",
  manual: "M0 28 L100 0 V100 H0 Z",
  preparation: "M16 0 H84 L100 50 L84 100 H16 L0 50 Z",
  delay: "M0 0 H65 C112 0 112 100 65 100 H0 Z",
  offpage: "M0 0 H100 V62 L50 100 L0 62 Z",
  server:
    "M0 0 H100 V30 H0 Z M0 35 H100 V65 H0 Z M0 70 H100 V100 H0 Z M14 15 H24 M14 50 H24 M14 85 H24 M56 15 H86 M56 50 H86 M56 85 H86",
  internet:
    "M50 0 A50 50 0 0 0 50 100 A50 50 0 0 0 50 0 Z M0 50 H100 M50 0 C18 26 18 74 50 100 M50 0 C82 26 82 74 50 100",
  router:
    "M0 42 H100 V96 H0 Z M14 69 H22 M32 69 H40 M60 69 H86 M26 42 L12 4 M74 42 L88 4",
  switch:
    "M0 14 H100 V86 H0 Z M18 38 H80 M66 26 L80 38 L66 50 M82 64 H20 M34 52 L20 64 L34 76",
  firewall:
    "M0 0 H100 V100 H0 Z M0 33 H100 M0 67 H100 M50 0 V33 M25 33 V67 M75 33 V67 M50 67 V100",
  desktop: "M0 0 H100 V74 H0 Z M42 74 V98 M58 74 V98 M26 98 H74",
  laptop: "M14 0 H86 V72 H14 Z M14 72 L0 98 H100 L86 72",
  mobile:
    "M14 0 H86 C96 0 100 3 100 8 V92 C100 97 96 100 86 100 H14 C4 100 0 97 0 92 V8 C0 3 4 0 14 0 Z M0 12 H100 M0 88 H100 M42 94 H58",
  bucket:
    "M0 12 A50 12 0 0 1 100 12 L84 92 A34 8 0 0 1 16 92 Z M100 12 A50 12 0 0 1 0 12",
  queue: "M0 0 H100 V100 H0 Z M25 0 V100 M50 0 V100 M75 0 V100",
  box: "M50 0 L100 25 V75 L50 100 L0 75 V25 Z M100 25 L50 50 L0 25 M50 50 V100",
  lock: "M0 42 H100 V100 H0 Z M20 42 V26 A30 26 0 0 1 80 26 V42 M50 62 V80",
  person:
    "M50 0 A26 20 0 0 0 50 40 A26 20 0 0 0 50 0 Z M4 100 V86 C4 60 24 50 50 50 C76 50 96 60 96 86 V100 Z",
  group:
    "M50 4 A14 20 0 0 0 50 44 A14 20 0 0 0 50 4 Z M24 100 V88 C24 64 34 54 50 54 C66 54 76 64 76 88 V100 Z M18 20 A10 14 0 0 0 18 48 A10 14 0 0 0 18 20 Z M16 100 H0 V88 C0 68 8 57 24 57 M82 20 A10 14 0 0 0 82 48 A10 14 0 0 0 82 20 Z M84 100 H100 V88 C100 68 92 57 76 57",
  building:
    "M8 0 H92 V100 H8 Z M26 18 H40 M60 18 H74 M26 38 H40 M60 38 H74 M26 58 H40 M60 58 H74 M38 100 V78 H62 V100",
  house: "M0 48 L50 0 L100 48 M12 37 V100 H88 V37 M40 100 V66 H60 V100",
  factory:
    "M0 100 V42 L30 62 V42 L60 62 V8 H82 L88 100 Z M14 80 H26 M40 80 H52",
  shop: "M10 0 H90 L100 32 H0 Z M8 32 V100 H92 V32 M58 100 V54 H80 V100 M20 54 H46 V80 H20 Z",
  truck:
    "M0 8 H62 V80 H0 Z M62 32 H84 L100 54 V80 H62 M14 82 A8 14 0 0 0 30 82 A8 14 0 0 0 14 82 Z M70 82 A8 14 0 0 0 86 82 A8 14 0 0 0 70 82 Z",
  browser: "M0 0 H100 V100 H0 Z M0 12 H100 M3 6 H4 M7 6 H8 M11 6 H12",
  field: "M0 0 H100 V100 H0 Z M4 24 V76",
  checkbox: "M0 0 H100 V100 H0 Z M22 52 L42 74 L80 26",
  picture: "M0 0 H100 V100 H0 Z M0 0 L100 100 M100 0 L0 100",
  list: "M0 0 H100 V100 H0 Z M0 25 H100 M0 50 H100 M0 75 H100",
  table:
    "M0 0 H100 V100 H0 Z M0 25 H100 M0 50 H100 M0 75 H100 M33 0 V100 M67 0 V100",
  dropdown: "M0 0 H100 V100 H0 Z M86 38 L91 62 L96 38",
};

/** The kinds that are a picture of a thing: their text is under them. */
const PICTURES = new Set<string>([
  "server", "internet", "router", "switch", "firewall", "desktop", "laptop",
  "mobile", "bucket", "queue", "box", "lock", "person", "group", "building",
  "house", "factory", "shop", "truck", "checkbox", "picture", "list", "table",
]);
export const textBelow = (kind: string) => PICTURES.has(kind);

/** The outline of a kind drawn here, in its box. */
export function drawnPath(
  kind: string,
  x: number,
  y: number,
  w: number,
  h: number
): string | undefined {
  const at = DRAWN[kind as ShapeKind];
  if (!at) return undefined;
  const X = (v: number) => (x + (v * w) / 100).toFixed(1);
  const Y = (v: number) => (y + (v * h) / 100).toFixed(1);
  return at.replace(/([MLHVCA])([^MLHVCAZ]*)/g, (_, letter: string, rest) => {
    const n = (rest as string).trim().split(/\s+/).map(Number);
    if (letter === "H") return `H${X(n[0])} `;
    if (letter === "V") return `V${Y(n[0])} `;
    if (letter === "A")
      return `A${((n[0] * w) / 100).toFixed(1)} ${((n[1] * h) / 100).toFixed(1)} ${n[2]} ${n[3]} ${n[4]} ${X(n[5])} ${Y(n[6])} `;
    return letter + n.map((v, i) => (i % 2 ? Y(v) : X(v))).join(" ") + " ";
  });
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Those of `all` with every word of `query` in their name or their other
 * words; the ones whose name starts with it first. */
export function search<T>(
  all: T[],
  query: string,
  words: (t: T) => { name: string; also?: string }
): T[] {
  const q = plain(query).trim();
  if (!q) return [];
  const parts = q.split(/\s+/);
  return all
    .map((t, i) => {
      const { name, also = "" } = words(t);
      const own = plain(name);
      const text = " " + own + " " + plain(also);
      if (!parts.every((p) => text.includes(p))) return undefined;
      const rank = own.startsWith(q) ? 0 : (" " + own).includes(" " + q) ? 1 : 2;
      return { t, i, rank };
    })
    .filter((r) => r !== undefined)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((r) => r.t);
}
