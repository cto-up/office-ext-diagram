import { afterEach, describe, expect, it, vi } from "vitest";
import { readingOrder, wordsOf, type El } from "../panel/src/board";
import { createImages } from "../panel/src/images";

const image = (id: string, more = {}) =>
  ({ type: "image", id: `el-${id}`, x: 0, y: 0, w: 10, h: 10, z: "a", image: id, ...more }) as El;
const bytes = (id: string) => ({
  id,
  type: "image/png",
  data: new TextEncoder().encode(id).buffer as ArrayBuffer,
});
afterEach(() => void vi.useRealTimers());

describe("the images Office keeps", () => {
  it("are read once each, 20 at a time", async () => {
    const images = vi.fn(async (ids: string[]) => ids.map(bytes));
    const kept = createImages({ images });
    const ids = Array.from({ length: 41 }, (_, i) => `i${i}`);
    kept.want(ids);
    kept.want(ids);
    await vi.waitFor(() => expect(kept.urlOf("i40")).toMatch(/^blob:/));
    expect(images.mock.calls.map(([asked]) => asked.length)).toEqual([20, 20, 1]);
    kept.stop();
  });

  it("are asked for again when they could not be read", async () => {
    vi.useFakeTimers();
    const images = vi
      .fn(async (ids: string[]) => ids.map(bytes))
      .mockRejectedValueOnce(new Error("offline"));
    const kept = createImages({ images });
    kept.want(["a"]);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(images).toHaveBeenCalledTimes(1);
    expect(kept.urlOf("a")).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(kept.urlOf("a")).toMatch(/^blob:/);
    kept.stop();
  });

  it("go in a file by their bytes; one that is gone, or in the board, stays as it is", async () => {
    const kept = createImages({
      images: async (ids) =>
        ids.map((id) => (id === "gone" ? { id, gone: true as const } : bytes(id))),
    });
    const own = { type: "image", id: "own", x: 0, y: 0, w: 1, h: 1, z: "b", src: "data:x" } as El;
    const out = await kept.filled([image("a", { alt: "A" }), image("gone"), own]);
    expect(out[0]).toMatchObject({ src: `data:image/png;base64,${btoa("a")}`, alt: "A" });
    expect(out[0]).not.toHaveProperty("image");
    expect(out[1]).toEqual(image("gone"));
    expect(out[2]).toBe(own);
    expect(kept.urlOf("gone")).toBeNull();
  });

  it("stop a file when they cannot be read, rather than leave a hole in it", async () => {
    const kept = createImages({ images: () => Promise.reject(new Error("offline")) });
    await expect(kept.filled([image("a")])).rejects.toThrow("offline");
  });
});

it("the outline lists an image, with what it shows", () => {
  const [{ items }] = readingOrder([image("a", { alt: "A plan" }), image("b")]);
  expect(items.map(wordsOf)).toEqual(["A plan", ""]);
});
