import { describe, expect, it } from "vitest";
import {
  addPoint,
  bounds,
  dotsOf,
  fit,
  hit,
  inverse,
  readingOrder,
  toBoard,
  zoomAt,
  type El,
} from "../panel/src/board";

const sticky = (id: string, x: number, y: number, text = "") =>
  ({
    id,
    type: "sticky",
    x,
    y,
    w: 200,
    h: 200,
    z: "b" + id,
    text,
    color: "#fde047",
  }) as El & { id: string };
const section = (id: string, x: number, y: number, title: string) =>
  ({
    id,
    type: "section",
    x,
    y,
    w: 600,
    h: 800,
    z: "a" + id,
    title,
    color: "#22c55e",
  }) as El & { id: string };

describe("the whiteboard's model", () => {
  it("zooms about the pointer, keeping the board point under it", () => {
    const v = zoomAt({ tx: 0, ty: 0, zoom: 1 }, 100, 50, 2);
    expect(toBoard(v, 100, 50)).toEqual({ x: 100, y: 50 });
    expect(zoomAt(v, 0, 0, 100).zoom).toBe(4);
  });

  it("picks the topmost element, and a section only by its title bar", () => {
    const els = [
      section("s", 0, 0, "Start"),
      sticky("a", 20, 100),
      sticky("b", 60, 120),
    ];
    expect(hit(els, 70, 130)?.id).toBe("b");
    expect(hit(els, 300, 400)).toBeUndefined();
    expect(hit(els, 300, 20)?.id).toBe("s");
  });

  it("keeps stroke points as integers and skips points too close", () => {
    const pts: number[] = [];
    expect(addPoint(pts, 0.4, 0.4)).toBe(true);
    expect(addPoint(pts, 1, 1)).toBe(false);
    expect(addPoint(pts, 10.6, 0)).toBe(true);
    expect(pts).toEqual([0, 0, 11, 0]);
    const stroke = {
      type: "stroke",
      x: 100,
      y: 100,
      z: "b",
      points: pts,
      width: 4,
    } as El;
    expect(bounds(stroke)).toEqual({ x: 98, y: 98, w: 15, h: 4 });
  });

  it("undoes a put by deleting, and a change by putting back what was there", () => {
    expect(
      inverse({ op: "put", id: "a", element: { type: "sticky" } }, undefined)
    ).toEqual({ op: "del", id: "a" });
    const before = sticky("a", 0, 0, "x");
    expect(
      inverse({ op: "patch", id: "a", fields: { text: "y" } }, before)
    ).toEqual({ op: "put", id: "a", element: before });
    expect(inverse({ op: "del", id: "a" }, before)).toEqual({
      op: "put",
      id: "a",
      element: before,
    });
  });

  it("counts votes per sticky and the voter's own dots", () => {
    const els = [
      { id: "d1", type: "dot", target: "a", author: "ana", x: 0, y: 0, z: "c" },
      { id: "d2", type: "dot", target: "a", author: "bob", x: 0, y: 0, z: "c" },
    ] as El[];
    const { count, mine } = dotsOf(els, "ana");
    expect(count.get("a")).toBe(2);
    expect(mine).toHaveLength(1);
  });

  it("lists notes by section, top to bottom, then the rest", () => {
    const els = [
      section("s1", 0, 0, "Start"),
      section("s2", 640, 0, "Stop"),
      sticky("b", 40, 400, "second"),
      sticky("a", 40, 100, "first"),
      sticky("c", 700, 100, "stop"),
      sticky("x", 2000, 0, "away"),
    ];
    const groups = readingOrder(els);
    expect(groups.map((g) => g.section?.title ?? "rest")).toEqual([
      "Start",
      "Stop",
      "rest",
    ]);
    expect(groups[0].items.map((i) => i.text)).toEqual(["first", "second"]);
    expect(groups[2].items.map((i) => i.text)).toEqual(["away"]);
  });

  it("fits everything in view", () => {
    const v = fit([sticky("a", 0, 0), sticky("b", 1000, 1000)], 600, 400);
    const tl = { x: 0 * v.zoom + v.tx, y: 0 * v.zoom + v.ty };
    expect(tl.x).toBeGreaterThanOrEqual(0);
    expect(tl.y).toBeGreaterThanOrEqual(0);
    expect(1200 * v.zoom + v.tx).toBeLessThanOrEqual(600);
  });
});

describe("styles and order", () => {
  it("offers only the style fields every selected type takes", async () => {
    const { commonStyle, styleFields } = await import("../panel/src/board");
    expect(commonStyle(["sticky", "text"])).toEqual(["color", "size", "align"]);
    expect(commonStyle(["rect", "arrow"])).toEqual([
      "color",
      "width",
      "dash",
      "size",
    ]);
    expect(commonStyle(["sticky", "rect"])).toEqual(["color", "size", "align"]);
    expect(commonStyle(["sticky", "stroke"])).toEqual(["color"]);
    expect(styleFields("dot")).toEqual([]);
  });

  it("puts elements in front of everything, or behind everything but the sections", async () => {
    const { zBack, zFront } = await import("../panel/src/board");
    const front = zFront(2);
    expect(front[0] < front[1]).toBe(true);
    expect(front[0] > "b0").toBe(true);
    const back = zBack(2);
    expect(back[0] < back[1]).toBe(true);
    expect(back[0] > "a9" && back[1] < "b").toBe(true);
  });

  it("draws dashes scaled to the line", async () => {
    const { dashArray } = await import("../panel/src/board");
    expect(dashArray("dashed", 4)).toBe("12 10");
    expect(dashArray("solid", 4)).toBeUndefined();
  });
});

describe("handles and rotation", () => {
  it("resizes from a side, the opposite side staying put, and keeps the ratio on a corner", async () => {
    const { resizeBox } = await import("../panel/src/board");
    expect(resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "w", 30, 0)).toEqual({
      x: 30,
      y: 0,
      w: 70,
      h: 50,
    });
    expect(
      resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "se", 100, 0, true)
    ).toEqual({ x: 0, y: 0, w: 200, h: 100 });
    expect(resizeBox({ x: 0, y: 0, w: 100, h: 50 }, "e", -500, 0).w).toBe(20);
  });

  it("keeps the opposite handle where it was on the board when a turned box is resized", async () => {
    const { handlePoint, resizeRotated, rotatePoint } = await import("../panel/src/board");
    const b = { x: 0, y: 0, w: 100, h: 50 };
    const world = (box: typeof b, h: "nw") => {
      const p = handlePoint(box, h);
      return rotatePoint(p.x, p.y, box.x + box.w / 2, box.y + box.h / 2, 30);
    };
    const before = world(b, "nw");
    const after = world(resizeRotated(b, 30, "se", 40, 25), "nw");
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("turns toward the pointer, by 15 degree steps with Shift, and hits in the turned frame", async () => {
    const { angleTo, hit } = await import("../panel/src/board");
    const b = { x: 0, y: 0, w: 100, h: 100 };
    expect(angleTo(b, 150, 50)).toBe(90);
    expect(angleTo(b, 120, -10, true) % 15).toBe(0);
    const bar = {
      id: "r",
      type: "rect",
      x: 0,
      y: 45,
      w: 100,
      h: 10,
      z: "b",
      rot: 90,
      color: "#000000",
    } as never;
    expect(hit([bar], 50, 10)).toBeTruthy();
    expect(hit([bar], 5, 50)).toBeUndefined();
  });

  it("scales a selection's elements with its box, points included", async () => {
    const { scaleFields } = await import("../panel/src/board");
    const from = { x: 0, y: 0, w: 100, h: 100 },
      to = { x: 0, y: 0, w: 200, h: 100 };
    expect(
      scaleFields(
        {
          type: "sticky",
          x: 50,
          y: 10,
          w: 40,
          h: 40,
          z: "b",
          text: "",
        } as never,
        from,
        to
      )
    ).toEqual({ x: 100, y: 10, w: 80, h: 40 });
    expect(
      scaleFields(
        {
          type: "stroke",
          x: 0,
          y: 0,
          z: "b",
          points: [0, 0, 10, 10],
          width: 4,
        } as never,
        from,
        to
      )
    ).toEqual({ x: 0, y: 0, points: [0, 0, 20, 10] });
  });
});

describe("snapping and layout", () => {
  it("pulls a moving box to the nearest edge or centre within 6 screen pixels, with a guide", async () => {
    const { snap } = await import("../panel/src/board");
    const other = { x: 100, y: 0, w: 100, h: 100 };
    const near = snap({ x: 104, y: 300, w: 50, h: 50 }, [other], 1);
    expect(near.dx).toBe(-4);
    expect(near.guides[0]).toMatchObject({ axis: "x", at: 100 });
    expect(snap({ x: 104, y: 300, w: 50, h: 50 }, [other], 0.5).dx).toBe(-4);
    expect(snap({ x: 160, y: 300, w: 50, h: 50 }, [other], 1).dx).toBe(0);
  });

  it("aligns to the selection's edge and spaces evenly between the first and the last", async () => {
    const { align, distribute } = await import("../panel/src/board");
    const boxes = [
      { id: "a", x: 0, y: 0, w: 10, h: 10 },
      { id: "b", x: 30, y: 5, w: 10, h: 10 },
      { id: "c", x: 100, y: 9, w: 20, h: 10 },
    ];
    expect(align(boxes, "top").map((m) => m.dy)).toEqual([0, -5, -9]);
    expect(align(boxes, "right").map((m) => m.dx)).toEqual([110, 80, 0]);
    expect(distribute(boxes, "x").map((m) => m.dx)).toEqual([0, 20, 0]);
  });
});

describe("shapes and text inside them", () => {
  it("draws each of the nine kinds as a closed outline inside its box", async () => {
    const { SHAPE_KINDS } = await import("../panel/src/board");
    const { shapePath } = await import("../panel/src/draw");
    for (const k of SHAPE_KINDS) {
      const d = shapePath(k, 10, 20, 100, 80);
      expect(d, k).toMatch(/Z/);
      const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      expect(Math.min(...nums), k).toBeGreaterThanOrEqual(0);
      expect(Math.max(...nums), k).toBeLessThanOrEqual(110);
    }
  });

  it("puts text in a narrower box where the outline narrows, and an arrow's label on its middle", async () => {
    const { labelBox } = await import("../panel/src/board");
    const { textBox } = await import("../panel/src/draw");
    const b = { x: 0, y: 0, w: 100, h: 100 };
    expect(textBox("diamond", b).w).toBeLessThan(textBox("rect", b).w);
    const l = labelBox({ x: 0, y: 0, points: [0, 0, 200, 0] });
    expect(l.x + l.w / 2).toBe(100);
    expect(l.y + l.h / 2).toBe(0);
  });

  it("shows the typed text in the picture", async () => {
    const { pictureSvg } = await import("../panel/src/draw");
    const { svg } = pictureSvg(
      [
        {
          id: "s",
          type: "shape",
          kind: "diamond",
          x: 0,
          y: 0,
          w: 160,
          h: 120,
          z: "b",
          color: "#000000",
          text: "Decide",
        },
        {
          id: "a",
          type: "arrow",
          x: 0,
          y: 200,
          points: [0, 0, 200, 0],
          z: "c",
          color: "#000000",
          text: "yes",
        },
      ] as never,
      "#111111",
      "#ffffff"
    );
    expect(svg).toContain("Decide");
    expect(svg).toContain("yes");
  });
});

describe("bound arrows", () => {
  const a = {
    id: "A",
    type: "sticky",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    z: "a",
    text: "",
    color: "#fde047",
  };
  const b = {
    id: "B",
    type: "rect",
    x: 300,
    y: 0,
    w: 100,
    h: 100,
    z: "b",
    color: "#000000",
  };
  const ar = {
    id: "r",
    type: "arrow",
    x: 0,
    y: 0,
    points: [0, 0, 1, 1],
    z: "c",
    color: "#000000",
    from: "A",
    to: "B",
  };

  it("draws a bound arrow between the nearest sides, and follows a moved end", async () => {
    const { arrowEnds, resolveArrows } = await import("../panel/src/board");
    const byId = new Map<string, never>([
      ["A", a as never],
      ["B", b as never],
    ]);
    expect(arrowEnds(ar as never, byId)).toEqual([100, 50, 300, 50]);
    const [, , moved] = resolveArrows([
      a,
      { ...b, x: 0, y: 300 },
      ar,
    ] as never[]) as unknown as { x: number; y: number; points: number[] }[];
    expect([
      moved.x,
      moved.y,
      moved.x + moved.points[2],
      moved.y + moved.points[3],
    ]).toEqual([50, 100, 50, 300]);
  });

  it("keeps an unbound end where it was, and deletes bound arrows with their element", async () => {
    const { arrowEnds, withBoundArrows } = await import("../panel/src/board");
    const half = { ...ar, to: undefined, x: 0, y: 0, points: [0, 0, 500, 400] };
    expect(arrowEnds(half as never, new Map([["A", a as never]]))).toEqual([
      100, 50, 500, 400,
    ]);
    expect(withBoundArrows(["B"], [a, b, ar] as never[])).toEqual(["B", "r"]);
    expect(withBoundArrows(["A"], [a, b] as never[])).toEqual(["A"]);
  });
});

describe("copy, groups and images", () => {
  it("selects a whole group from one member", async () => {
    const { withGroups } = await import("../panel/src/board");
    const els = [
      { id: "a", type: "rect", group: "g1" },
      { id: "b", type: "rect", group: "g1" },
      { id: "c", type: "rect" },
    ] as never[];
    expect(withGroups(["a"], els).sort()).toEqual(["a", "b"]);
    expect(withGroups(["c"], els)).toEqual(["c"]);
  });

  it("copies with new ids, keeps arrows bound between copies, makes new groups and drops locks", async () => {
    const { cloneAll } = await import("../panel/src/board");
    let n = 0;
    const copies = cloneAll(
      [
        {
          id: "A",
          type: "rect",
          x: 0,
          y: 0,
          w: 10,
          h: 10,
          z: "a",
          color: "#000000",
          group: "g1",
          locked: true,
        },
        {
          id: "B",
          type: "rect",
          x: 50,
          y: 0,
          w: 10,
          h: 10,
          z: "b",
          color: "#000000",
          group: "g1",
        },
        {
          id: "r",
          type: "arrow",
          x: 10,
          y: 5,
          points: [0, 0, 40, 0],
          z: "c",
          color: "#000000",
          from: "A",
          to: "X",
        },
      ] as never[],
      24,
      24,
      (t) => `${t}-${++n}`,
      () => "z"
    );
    const [a, b, r] = copies.map(
      (c) => c.el as unknown as Record<string, unknown>
    );
    expect(copies.map((c) => c.id)).toEqual(["rect-1", "rect-2", "arrow-3"]);
    expect([a.x, a.y, a.locked, a.id]).toEqual([24, 24, undefined, undefined]);
    expect(a.group).toBe(b.group);
    expect(a.group).not.toBe("g1");
    expect([r.from, r.to]).toEqual(["rect-1", undefined]);
  });

  it("fits a pasted image within 1600 px on its long side", async () => {
    const { fitImage } = await import("../panel/src/board");
    expect(fitImage(3200, 1600)).toEqual({ w: 1600, h: 800 });
    expect(fitImage(800, 600)).toEqual({ w: 800, h: 600 });
  });
});

describe("text that fits its content", () => {
  it("grows with its longest line, then wraps at its width and counts the lines", async () => {
    const { measureText } = await import("../panel/src/board");
    const short = measureText("Hi", 20, 600);
    const long = measureText("Hi there, this line is longer", 20, 600);
    expect(long.w).toBeGreaterThan(short.w);
    expect(long.h).toBe(short.h);
    const wrapped = measureText(
      "one two three four five six seven eight",
      20,
      120
    );
    expect(wrapped.w).toBeLessThanOrEqual(124);
    expect(wrapped.h).toBeGreaterThan(short.h * 2);
    expect(measureText("a\nb", 20, 600).h).toBe(short.h * 2);
  });

  it("sizes a text element's box from its text", async () => {
    const { bounds } = await import("../panel/src/board");
    const b = bounds({
      type: "text",
      x: 0,
      y: 0,
      z: "a",
      text: "a\nb\nc",
      size: 20,
    } as never);
    expect(b.h).toBe(Math.ceil(20 * 1.4 * 3));
  });
});
