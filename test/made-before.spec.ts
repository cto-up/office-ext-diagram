// A board made with an older version opens the same. The picture was drawn by
// that version. Add both files for a version that changes what a board holds,
// and never edit an older one.
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../apps/whiteboard/manifest.json";
import { resolveArrows, type El } from "../panel/src/board";
import { pictureSvg } from "../panel/src/draw";
import saved from "./made-with-1.4.0.json";

const elements = saved as unknown as Record<string, El>;

describe("a board made with 1.4.0", () => {
  it("is drawn as 1.4.0 drew it", () => {
    const list = Object.entries(elements).map(([id, el]) => ({ ...el, id }));
    const drawn = pictureSvg(resolveArrows(list), "#1a1a1a", "#ffffff").svg;
    expect(drawn + "\n").toBe(
      readFileSync("test/made-with-1.4.0.svg", "utf8")
    );
  });

  it("has one element of each type, and this version's manifest takes them", () => {
    const schemas = manifest.elements as Record<string, object>;
    expect(new Set(Object.values(elements).map((e) => e.type))).toEqual(
      new Set(Object.keys(schemas))
    );
    const ajv = new Ajv({ strict: false });
    for (const [id, element] of Object.entries(elements))
      expect(
        ajv.validate(schemas[element.type], element),
        `${id}: ${ajv.errorsText()}`
      ).toBe(true);
  });

  it("keeps the starters that meeting kinds name", () => {
    expect(manifest.starters.map((s) => s.key)).toEqual(
      expect.arrayContaining(["blank", "retro", "brainstorm", "swot"])
    );
  });
});
