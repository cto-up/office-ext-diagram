import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import type { AppTeam } from "office-app-sdk";
import extension from "../extension.json";
import type { El } from "../panel/src/board";
import { shapePath, textBox } from "../panel/src/draw";
import { words } from "../panel/src/i18n";
import {
  MAX_DATA,
  MAX_ELEMENTS,
  MAX_NAME,
  MAX_SHAPES,
  asSaved,
  keep,
  keptIn,
  lifted,
  noRoom,
  posts,
  readLibrary,
  tooLarge,
  type Kept,
} from "../panel/src/library";
import { READY, search } from "../panel/src/shapes";

const [manifest] = extension.apps;

const schemas = manifest.elements as unknown as Record<
  string,
  { properties: Record<string, { maxLength?: number; enum?: string[] }> }
>;
const ajv = new Ajv({ strict: false });
function takes(el: object & { type: string }) {
  const { id: _, ...bare } = el as { id?: string; type: string };
  expect(ajv.validate(schemas[el.type], bare), ajv.errorsText()).toBe(true);
}
const rect = (x: number, more = {}): El =>
  ({ id: `r${x}`, type: "shape", kind: "rect", x, y: 50, w: 10, h: 10, z: `b${x}`, color: "#2563eb", author: "ana", ...more }) as El;
const shape = (id: string, els = lifted([rect(0)])): Kept => ({ id, name: id, els });
const team = (elements: AppTeam["elements"] = {}): AppTeam => ({ name: "Sales", version: 1, canEdit: true, elements });

describe("a shape that is kept", () => {
  it("starts at 0,0, keeps its links and order, and names nobody", () => {
    const own = lifted([
      { ...rect(300), group: "g1", locked: true } as El,
      rect(100),
      { id: "a", type: "arrow", x: 110, y: 55, z: "c", points: [0, 0, 190, 0], color: "#2563eb", from: "r100", to: "r300", author: "ana" } as El,
      { id: "v", type: "dot", x: 0, y: 0, z: "d", target: "r100" } as El,
    ]);
    expect(own.map((e) => [e.type, e.x, e.y])).toEqual([["shape", 0, 0], ["shape", 200, 0], ["arrow", 10, 5]]);
    expect(own[2]).toMatchObject({ from: own[0].id, to: own[1].id });
    expect(JSON.stringify(own)).not.toMatch(/ana|g1|locked/);
    takes(asSaved(shape("s1", own)));
    expect(keptIn(team({ s1: asSaved(shape("s1", own)) }), "en")).toEqual([shape("s1", own)]);
  });

  it("is refused just past each limit, with the size and the limit", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => rect(i));
    expect(tooLarge(many(MAX_ELEMENTS))).toBeUndefined();
    expect(tooLarge(many(MAX_ELEMENTS + 1))).toEqual({ what: "elements", n: 101, max: 100 });
    const sized = (n: number) => {
      const el = rect(0, { text: "" }) as El & { text: string };
      el.text = "a".repeat(n - JSON.stringify([el]).length);
      return [el];
    };
    expect(tooLarge(sized(MAX_DATA))).toBeUndefined();
    expect(tooLarge(sized(MAX_DATA + 1))).toEqual({ what: "size", n: 101, max: 100 });

    const kept = Object.fromEntries(Array.from({ length: MAX_SHAPES - 1 }, (_, i) => [`k${i}`, asSaved(shape(`k${i}`))]));
    expect(noRoom(team(kept), [shape("a")])).toBeUndefined();
    expect(noRoom(team(kept), [shape("a"), shape("b")])).toEqual({ what: "shapes", n: 201, max: 200 });
    const big = Array.from({ length: 21 }, (_, i) => shape(`b${i}`, sized(98_000)));
    expect(noRoom(team(), big.slice(1))).toBeUndefined();
    expect(noRoom(team(), big)).toMatchObject({ what: "all", max: 2000 });
  });

  it("has the limits Office applies", () => {
    expect(schemas.saved.properties.name.maxLength).toBe(MAX_NAME);
    expect(schemas.saved.properties.data.maxLength).toBe(MAX_DATA);
    expect(manifest.team).toEqual({ elements: ["saved"], max: MAX_SHAPES });
  });

  it("is left out when it cannot be drawn, and the others stay", () => {
    const bad = ["", "{", "[]", "{}", '[{"type":"script","z":"b"}]', '[{"type":"rect","z":"b"}]'];
    const elements = Object.fromEntries(bad.map((data, i) => [`x${i}`, { type: "saved", name: "x", data }]));
    expect(keptIn(team({ ...elements, ok: asSaved(shape("ok")) }), "en").map((s) => s.id)).toEqual(["ok"]);
  });

  it("goes to Office in posts of 20", () => {
    expect(posts(Array.from({ length: 41 }, (_, i) => keep(shape(`s${i}`)))).map((p) => p.length)).toEqual([20, 20, 1]);
  });
});

describe("a library file of Excalidraw", () => {
  const base = { x: 10, y: 20, width: 100, height: 60, strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeWidth: 2, strokeStyle: "solid", opacity: 100, angle: 0, roundness: null };
  const read = (items: unknown, version = 2) =>
    readLibrary(JSON.stringify({ type: "excalidrawlib", version, [version === 2 ? "libraryItems" : "library"]: items }), () => "id", (n) => `Shapes ${n}`)!;

  it("becomes shapes that Office takes", () => {
    const { shapes, unread } = read([
      {
        name: "Server",
        elements: [
          { ...base, id: "box", type: "rectangle", roundness: { type: 3 }, backgroundColor: "#a5d8ff", angle: Math.PI / 2 },
          { ...base, type: "text", containerId: "box", text: "wrap\nped", originalText: "wrapped", fontSize: 20 },
          { ...base, type: "diamond", strokeColor: "#abc", opacity: 0, strokeStyle: "dashed" },
          { ...base, type: "ellipse", strokeWidth: 0.5 },
          { ...base, type: "text", text: "Alone", fontSize: 4, textAlign: "center" },
          { ...base, type: "arrow", points: [[0, 0], [50.4, 0], [50, 50]], startArrowhead: "dot", endArrowhead: "triangle" },
          { ...base, type: "line", roundness: { type: 2 }, points: [[0, 0], [5, 9], [20, 3]] },
          { ...base, type: "freedraw", points: [[0, 0], [1, 2.5]] },
          { type: "rectangle", isDeleted: true },
        ],
      },
    ]);
    expect(unread).toEqual([]);
    const [{ name, els }] = shapes;
    expect(name).toBe("Server");
    els.forEach(takes);
    expect(els.map((e) => e.type)).toEqual(["shape", "shape", "shape", "text", "arrow", "arrow", "stroke", "stroke"]);
    expect(els[0]).toMatchObject({ kind: "rounded", fill: true, text: "wrapped", rot: 90 });
    expect(els[1]).toMatchObject({ kind: "diamond", color: "#aabbcc", dash: "dashed" });
    expect(els.slice(4, 6)).toMatchObject([{ start: "dot", end: "none" }, { start: "none", end: "arrow" }]);
  });

  it("names those it cannot read, and reads the older form of the file", () => {
    const one = { ...base, type: "rectangle" };
    const crowd = Array.from({ length: 101 }, () => one);
    const { shapes, unread } = read([
      { name: "Logo", elements: [{ ...base, type: "image" }] },
      { name: "Crowd", elements: crowd },
      { elements: [one] },
      { name: "a".repeat(61), elements: [one] },
      { elements: [] },
      null,
    ]);
    expect(unread).toEqual(["Logo", "Crowd", "Shapes 5", "Shapes 6"]);
    expect(shapes.map((s) => s.name)).toEqual(["Shapes 3", "Shapes 4"]);
    expect(read([[one]], 1).shapes).toHaveLength(1);
  });

  it("is refused when it is something else", () => {
    for (const text of ["", "null", "[]", '{"type":"excalidraw","elements":[]}'])
      expect(readLibrary(text, () => "id", String)).toBeUndefined();
  });
});

describe("the ready-made sets", () => {
  it("are kinds Office takes, drawn, and named in both languages", () => {
    const kinds = new Set(schemas.shape.properties.kind.enum);
    expect(new Set(READY.map((r) => r.kind))).toEqual(kinds);
    expect(new Set(READY.map((r) => r.id)).size).toBe(READY.length);
    const plain = shapePath("rect", 0, 0, 100, 100);
    for (const { id, kind } of READY) {
      const d = shapePath(kind, 0, 0, 100, 100);
      expect(d, kind).not.toMatch(/NaN|undefined/);
      if (kind !== "rect") expect(d, kind).not.toBe(plain);
      expect(textBox(kind, { x: 0, y: 0, w: 100, h: 100 }).h).toBeGreaterThan(20);
      for (const locale of ["en", "fr"])
        expect((words(locale).shapes as Record<string, string>)[id], id).toBeTruthy();
    }
  });

  it("are found in the person's language, without accents, the name first", () => {
    const find = (query: string, locale: string) => {
      const w = words(locale);
      const names = w.shapes as Record<string, string>;
      return search(READY, query, (r) => ({ name: names[r.id], also: w.alsoCalled[r.id] })).map((r) => r.id);
    };
    expect(find("database", "en")[0]).toBe("database");
    expect(find("base de donnees", "fr")).toEqual(["database"]);
    expect(find("DÉCISION", "fr")[0]).toBe("decision");
    expect(find("person", "en")[0]).toBe("person");
    expect(find("smartphone", "en")).toContain("mobile");
    expect(find("zzz", "en")).toEqual([]);
    expect(find(" ", "en")).toEqual([]);
  });
});
