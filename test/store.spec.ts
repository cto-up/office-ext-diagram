import { describe, expect, it } from "vitest";
import type { OfficeApp } from "office-ext-sdk";
import { createStore } from "../panel/src/store";

const sticky = (x: number) => ({
  type: "sticky",
  x,
  y: 0,
  z: "b1",
  w: 200,
  h: 200,
  text: "",
  color: "#fde047",
});

describe("the board's store", () => {
  it("replaces only the elements that changed, so the others keep their object", () => {
    const app = {
      elements: { a: sticky(0), b: sticky(10), c: sticky(20) },
    } as unknown as OfficeApp;
    const store = createStore(app);
    const [a0, b0, c0] = ["a", "b", "c"].map(store.get);
    expect(Object.isFrozen(a0)).toBe(true);
    (app.elements as Record<string, unknown>).a = sticky(99);
    delete (app.elements as Record<string, unknown>).b;
    store.read();
    expect(store.get("a")).not.toBe(a0);
    expect(store.get("a")?.x).toBe(99);
    expect(store.get("b")).toBeUndefined();
    expect(store.get("c")).toBe(c0);
    expect(b0?.x).toBe(10);
    expect(store.list.value.map((e) => e.id)).toEqual(["a", "c"]);
  });
});
