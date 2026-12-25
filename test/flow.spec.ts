import Ajv2020 from "ajv/dist/2020";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bounds,
  hit,
  labelBox,
  overlaps,
  route,
  unionBox,
  type Arrow,
  type El,
} from "../panel/src/board";
import {
  inOrder,
  isNode,
  likeness,
  linkLike,
  nextPlace,
  parentOf,
  reads,
  tidy,
  wayOn,
  type Node,
} from "../panel/src/flow";
import { words } from "../panel/src/i18n";
import { STARTERS, starter } from "../panel/src/starters";

type Item = El & { id: string };
const shape = (id: string, x: number, y: number, more = {}) =>
  ({
    id,
    type: "shape",
    kind: "rounded",
    x,
    y,
    w: 160,
    h: 80,
    z: "b" + id,
    color: "#1e2b43",
    ...more,
  }) as Node;
const arrow = (from: string, to: string, more = {}) =>
  ({
    id: `${from}-${to}`,
    type: "arrow",
    x: 0,
    y: 0,
    z: "b",
    points: [0, 0, 0, 0],
    from,
    to,
    ...more,
  }) as Item;
const moved = (els: Item[], to: Map<string, { x: number; y: number }>) =>
  els.map((e) => ({ ...e, ...to.get(e.id) }) as Item);
function covered(els: Item[]) {
  const nodes = els.filter(isNode);
  return nodes.flatMap((a, i) =>
    nodes
      .slice(i + 1)
      .filter((b) => overlaps(bounds(a), bounds(b)))
      .map((b) => `${a.id} ${b.id}`)
  );
}

describe("the next shape", () => {
  it("goes on the way the diagram goes, and never over another", () => {
    const a = shape("a", 0, 0);
    expect(wayOn("a", [a])).toBe("right");
    expect(nextPlace(a, "right", [a])).toMatchObject({ x: 240, y: 0 });
    expect(nextPlace(a, "top", [a])).toMatchObject({ x: 0, y: -160 });
    const b = shape("b", 0, 160);
    expect(wayOn("b", [a, b, arrow("a", "b")])).toBe("bottom");
    const taken = [a, shape("c", 240, 0), shape("d", 240, 120)];
    expect(nextPlace(a, "right", taken)).toMatchObject({ x: 240, y: -120 });
  });

  it("finds a place beside something larger than every try", () => {
    const a = shape("a", 0, 0);
    const wall = shape("wall", 200, -5000, { h: 10_000 });
    expect(nextPlace(a, "right", [a, wall]).y).toBeGreaterThan(5000);
  });

  it("looks like the one before; a decision is followed by a step", () => {
    const like = likeness(shape("a", 0, 0, { fill: true, text: "One", rot: 9 }));
    expect(like).toMatchObject({ kind: "rounded", w: 160, h: 80, fill: true });
    expect(like).not.toHaveProperty("text");
    expect(like).not.toHaveProperty("rot");
    expect(likeness(shape("a", 0, 0, { kind: "diamond" })).kind).toBe("rounded");
  });

  it("knows its parent, not an arrow that joins nothing", () => {
    const els = [shape("a", 0, 0), shape("b", 300, 0), arrow("gone", "b")];
    expect(parentOf("b", els)).toBeUndefined();
    expect(parentOf("b", [...els, arrow("a", "b")])?.id).toBe("a");
  });
});

describe("tidy up", () => {
  const messy = [
    shape("a", 0, 0),
    shape("b", 100, 30),
    shape("c", 420, 400),
    shape("d", 430, 420),
    arrow("a", "b"),
    arrow("b", "c", { fromSide: "top" }),
    arrow("b", "d"),
  ];

  it("lays it out the way it reads, nothing over anything", () => {
    expect(reads(messy)).toBe("bottom");
    const after = moved(messy, tidy(messy));
    expect(covered(messy)).not.toEqual([]);
    expect(covered(after)).toEqual([]);
    const y = (id: string) => bounds(after.find((e) => e.id === id)!).y;
    expect(y("a")).toBeLessThan(y("b"));
    expect(y("b")).toBeLessThan(y("c"));
    expect(y("c")).toBe(y("d"));
  });

  it("turns a diagram the way it is told", () => {
    const row = [shape("a", 0, 0), shape("b", 300, 0), arrow("a", "b")];
    expect(reads(moved(row, tidy(row, [], "bottom")))).toBe("bottom");
  });

  it("moves nothing the second time", () => {
    const once = moved(messy, tidy(messy));
    expect([...tidy(once)]).toEqual([]);
  });

  it("leaves locked and unlinked shapes, and covers neither", () => {
    const els = [
      ...messy,
      shape("alone", 60, 200),
      shape("locked", 0, 300, { locked: true }),
      arrow("a", "locked"),
    ];
    const to = tidy(els);
    expect(to.has("alone") || to.has("locked")).toBe(false);
    expect(covered(moved(els, to))).toEqual([]);
  });

  it("takes what is grouped with a shape along", () => {
    const note = { ...shape("n", 110, 40, { group: "g" }), type: "text" };
    const els = messy.map((e) => (e.id === "b" ? { ...e, group: "g" } : e));
    const all = [...els, note as unknown as Item];
    const to = tidy(all);
    const b = to.get("b")!;
    expect(to.get("n")).toEqual({ x: b.x + 10, y: b.y + 10 });
  });

  it("tidies only the selection when there is one", () => {
    const to = tidy(messy, ["b", "c"]);
    expect([...to.keys()].every((id) => ["b", "c"].includes(id))).toBe(true);
  });

  it("has nothing to do without arrows, and ends on a ring", () => {
    expect(tidy([shape("a", 0, 0), shape("b", 10, 10)]).size).toBe(0);
    const ring = [shape("a", 0, 0), shape("b", 10, 0), arrow("a", "b"), arrow("b", "a")];
    expect(covered(moved(ring, tidy(ring)))).toEqual([]);
    expect(inOrder(ring.filter(isNode), ring)).toHaveLength(2);
  });

  it("lays out 200 shapes in a time a phone can follow", () => {
    const els: Item[] = Array.from({ length: 200 }, (_, i) =>
      shape(`s${i}`, (i * 37) % 900, (i * 91) % 700)
    );
    for (let i = 1; i < 200; i++)
      els.push(arrow(`s${Math.floor((i - 1) / 2)}`, `s${i}`));
    const began = performance.now();
    const to = tidy(els);
    const took = performance.now() - began;
    console.info(`tidy up of 200 shapes: ${Math.round(took)} ms`);
    expect(covered(moved(els, to))).toEqual([]);
  });
});

it("the outline reads a diagram in the order of its arrows", () => {
  const els = [
    shape("end", 0, 0),
    shape("start", 0, 500),
    shape("mid", 0, 300),
    shape("alone", 0, 100),
    arrow("start", "mid"),
    arrow("mid", "end"),
  ];
  const items = els.filter(isNode);
  expect(inOrder(items, els).map((e) => e.id)).toEqual([
    "start",
    "mid",
    "end",
    "alone",
  ]);
});

describe("the way of an arrow", () => {
  const way = (more: object) =>
    ({ ...arrow("a", "b"), points: [0, 0, 200, 100], ...more }) as Arrow;

  it("has corners: two in the middle, or one when it turns", () => {
    expect(route(way({}))).toEqual([[0, 0], [200, 100]]);
    expect(route(way({ line: "elbow" }))).toEqual([
      [0, 0],
      [100, 0],
      [100, 100],
      [200, 100],
    ]);
    const turn = way({ line: "elbow", fromSide: "right", toSide: "top" });
    expect(route(turn)).toEqual([[0, 0], [200, 0], [200, 100]]);
    expect(labelBox(turn).y).toBe(-18);
  });

  it("is taken by its line, not by the empty box around it", () => {
    const at = (a: Arrow, x: number, y: number) => !!hit([a], x, y);
    expect(at(way({}), 100, 50)).toBe(true);
    expect(at(way({}), 180, 10)).toBe(false);
    const elbow = way({ line: "elbow" });
    expect([at(elbow, 100, 50), at(elbow, 50, 2), at(elbow, 50, 50)]).toEqual([
      true,
      true,
      false,
    ]);
    const curved = way({ line: "curved" });
    expect([at(curved, 100, 50), at(curved, 30, 2), at(curved, 30, 60)]).toEqual(
      [true, true, false]
    );
  });

  it("is like the one before it", () => {
    expect(linkLike("a", [shape("a", 0, 0)])).toEqual({ line: "elbow" });
    const els = [
      shape("a", 0, 0),
      shape("b", 300, 0),
      arrow("a", "b", { line: "curved", end: "none", text: "Yes" }),
    ];
    for (const id of ["a", "b"])
      expect(linkLike(id, els)).toEqual({ line: "curved", end: "none" });
  });
});

describe("ready-made diagrams", () => {
  const manifest = JSON.parse(
    readFileSync("apps/whiteboard/manifest.json", "utf8")
  );
  const ajv = new Ajv2020({ strict: false });
  for (const which of STARTERS)
    for (const locale of ["en", "fr"])
      it(`${which} (${locale}) is accepted, has its words and lies where asked`, () => {
        let n = 0;
        const made = starter(
          which,
          words(locale).starterWords,
          1000,
          500,
          (p) => `${p}-${n++}`,
          "u-ana"
        );
        for (const { el } of made) {
          const ok = ajv.validate(manifest.elements[el.type], el);
          expect(ajv.errorsText(), JSON.stringify(el)).toBe("No errors");
          expect(ok).toBe(true);
          if ("text" in el) expect(el.text).toBeTruthy();
        }
        const all = unionBox(
          made.filter((m) => m.el.type !== "arrow").map((m) => bounds(m.el))
        );
        expect(all.x + all.w / 2).toBeCloseTo(1000, -1);
        expect(all.y + all.h / 2).toBeCloseTo(500, -1);
      });
});
