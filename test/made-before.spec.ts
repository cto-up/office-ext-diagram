// A board made with an older version opens the same. The picture was drawn by
// that version. Add both files for a version that changes what a board holds,
// and never edit an older one.
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import extension from "../extension.json";
import { resolveArrows, type El } from "../panel/src/board";
import { pictureSvg } from "../panel/src/draw";

const [manifest] = extension.apps;

const made = (version: string) =>
  JSON.parse(readFileSync(`test/made-with-${version}.json`, "utf8")) as Record<
    string,
    El
  >;

describe.each(["1.4.0", "1.9.0", "1.11.0", "1.12.0", "1.15.0"])("a board made with %s", (version) => {
  const elements = made(version);

  it("is drawn as that version drew it", () => {
    const list = Object.entries(elements).map(([id, el]) => ({ ...el, id }));
    const drawn = pictureSvg(resolveArrows(list), "#1a1a1a", "#ffffff").svg;
    expect(drawn + "\n").toBe(
      readFileSync(`test/made-with-${version}.svg`, "utf8")
    );
  });

  it("is taken by this version's manifest", () => {
    const schemas = manifest.elements as Record<string, object>;
    const ajv = new Ajv({ strict: false });
    for (const [id, element] of Object.entries(elements))
      expect(
        ajv.validate(schemas[element.type], element),
        `${id}: ${ajv.errorsText()}`
      ).toBe(true);
  });
});

it("the boards made before hold one element of each type", () => {
  const types = ["1.4.0", "1.9.0", "1.12.0"].flatMap((v) =>
    Object.values(made(v)).map((e) => e.type)
  );
  // A suggestion is not drawn until a person keeps it; saved is the team's.
  const drawn = Object.keys(manifest.elements).filter(
    (t) => t !== "suggestion" && t !== "saved"
  );
  expect(new Set(types)).toEqual(new Set(drawn));
});

it("the starters that meeting kinds name are there", () => {
  expect(manifest.starters.map((s) => s.key)).toEqual(
    expect.arrayContaining(["blank", "retro", "brainstorm", "swot"])
  );
});
