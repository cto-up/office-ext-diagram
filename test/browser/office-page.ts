/** The page of tests: one frame a person, on the retro starter's board. */
import { build } from "esbuild";
import type { FrameLocator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { OfficeText } from "office-ext-sdk/parts/text";

export interface Person {
  id: string;
  userId: string;
  name: string;
  color: string;
  canEdit?: boolean;
  guest?: boolean;
  locale?: string;
  width?: number;
  height?: number;
}

const app = new URL("../../apps/whiteboard/", import.meta.url);

/** The text open on the board: its box, where one types, and what it holds. */
export const editor = (f: FrameLocator) => f.locator("office-text.editor");
export const field = (f: FrameLocator) => editor(f).getByRole("textbox");
export const written = (f: FrameLocator) =>
  editor(f).evaluate((el) => (el as OfficeText).value);

/** Writes over all that is there, by the keyboard: Playwright's own fill does
 * not reach it in WebKit. */
export async function rewrite(page: Page, f: FrameLocator, text: string) {
  await field(f).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
}

export async function officePage(
  people: Person[],
  elements?: Record<string, unknown>,
  team?: string,
  source?: string,
  images: Record<string, { type: string; base64: string } | "gone"> = {}
): Promise<string> {
  const extension = JSON.parse(
    readFileSync(new URL("../../extension.json", import.meta.url), "utf8")
  );
  const { key, name, version, permissions, starters } = {
    ...extension,
    ...extension.apps[0],
  };
  const retro = starters.find((s: { key: string }) => s.key === "retro");
  const js = await build({
    entryPoints: [new URL("office.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
  });
  const values = {
    BUNDLE: readFileSync(new URL("index.html", app), "utf8"),
    APP: { key, name, version, permissions },
    PEOPLE: people.map((p) => ({ canEdit: true, locale: "en-US", ...p })),
    ELEMENTS: elements ?? retro.elements,
    TEAM: team ? { name: team, elements: {}, version: 0 } : null,
    IMAGES: images,
    SOURCE: source ? { kind: "mermaid", text: source } : undefined,
  };
  const frames = people.map(
    (p) =>
      `<iframe id="${p.id}" sandbox="allow-scripts" allow="fullscreen" title="${p.name}" style="width:${p.width ?? 640}px;height:${p.height ?? 600}px;border:1px solid #ccc"></iframe>`
  );
  return `<!doctype html><html><head><title>office</title></head><body style="margin:0;display:flex;gap:8px">${frames.join("")}
<script>Object.assign(window, ${JSON.stringify(values).replace(/</g, "\\u003c")});</script>
<script>${js.outputFiles[0].text.replace(/<\/script/g, "<\\/script")}</script></body></html>`;
}
