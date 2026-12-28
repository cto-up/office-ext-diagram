import type { OfficeApp } from "office-ext-sdk";
import { shallowReactive, type InjectionKey } from "vue";
import type { El, ImageEl } from "./board";

/** Those that Office takes. */
export const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];
/** Added at once, at most. */
export const MAX_ADDED = 10;
const MAX_ASKED = 20;
/** Until those that could not be read are asked for again. */
const AGAIN = 10_000;
/** The long side of an image in the still picture of the board. */
const SMALL = 400;

/** Null: Office no longer has it. */
type Got = { url: string; blob: Blob } | null;

/** A blob as a data URL. */
export const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function smaller(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const k = SMALL / Math.max(bmp.width, bmp.height);
  if (k >= 1) return dataUrl(blob);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  // Only a JPEG has no part one sees through.
  return canvas.toDataURL(
    blob.type === "image/jpeg" ? "image/jpeg" : "image/png",
    0.85
  );
}

/** The images that Office keeps for the board, read once each. */
export function createImages(app: Pick<OfficeApp, "images">) {
  const got = shallowReactive(new Map<string, Got>());
  const reading = new Map<string, Promise<void>>();
  const waiting = new Set<string>();
  const small = new Map<string, Promise<string>>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let over = false;

  async function ask(ids: string[]) {
    const answers = await app.images(ids);
    if (over) return;
    for (const a of answers) {
      if ("gone" in a) got.set(a.id, null);
      else {
        const blob = new Blob([a.data], { type: a.type });
        got.set(a.id, { blob, url: URL.createObjectURL(blob) });
      }
    }
  }
  /** Reads those not read yet; rejects when one could not be. */
  function read(ids: string[]) {
    const fresh = [...new Set(ids)].filter(
      (id) => !got.has(id) && !reading.has(id)
    );
    for (let i = 0; i < fresh.length; i += MAX_ASKED) {
      const some = fresh.slice(i, i + MAX_ASKED);
      const asked = ask(some).finally(() => {
        for (const id of some) reading.delete(id);
      });
      for (const id of some) reading.set(id, asked);
    }
    return Promise.all(ids.map((id) => reading.get(id)));
  }
  /** Those in view, asked for until they are read. */
  function want(ids: string[]) {
    const missing = ids.filter((id) => !got.has(id) && !waiting.has(id));
    if (!missing.length) return;
    for (const id of missing) waiting.add(id);
    read(missing).then(
      () => missing.forEach((id) => waiting.delete(id)),
      () => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          for (const id of missing) waiting.delete(id);
          want(missing);
        }, AGAIN);
        timers.add(timer);
      }
    );
  }
  /** The elements with the bytes of their images in them, for a file. `little`:
   * for a picture seen small. One that Office no longer has stays without. */
  async function filled(els: El[], little = false): Promise<El[]> {
    const own = els.flatMap((e) =>
      e.type === "image" && e.image ? [e.image] : []
    );
    if (!own.length) return els;
    await read(own);
    return Promise.all(
      els.map(async (e) => {
        const kept = e.type === "image" && e.image && got.get(e.image);
        if (!kept) return e;
        const { image, ...rest } = e as ImageEl;
        if (!little) return { ...rest, src: await dataUrl(kept.blob) } as El;
        if (!small.has(image!)) small.set(image!, smaller(kept.blob));
        return { ...rest, src: await small.get(image!) } as El;
      })
    );
  }
  function stop() {
    over = true;
    timers.forEach(clearTimeout);
    for (const g of got.values()) if (g) URL.revokeObjectURL(g.url);
  }
  return {
    want,
    filled,
    stop,
    /** Undefined while it is read, null when Office no longer has it. */
    urlOf: (id: string) => {
      const g = got.get(id);
      return g && g.url;
    },
  };
}
export type Images = ReturnType<typeof createImages>;
export const IMAGES: InjectionKey<Images> = Symbol("images");
