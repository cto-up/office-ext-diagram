import { expect, test, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { officePage, type Person } from "./office-page";

const ana: Person = {
  id: "ana",
  userId: "u-ana",
  name: "Ana",
  color: "#2563eb",
};
const ben: Person = {
  id: "ben",
  userId: "u-ben",
  name: "Ben",
  color: "#16a34a",
};

const box = (x: number, text: string, more = {}) => ({
  type: "shape",
  kind: "rounded",
  x,
  y: 100,
  w: 200,
  h: 100,
  z: `b${x}`,
  color: "#2563eb",
  text,
  ...more,
});
const frame = (x: number, name: string, order: number) => ({
  type: "frame",
  x,
  y: 0,
  w: 400,
  h: 300,
  z: `c${x}`,
  name,
  order,
});
const BOARD = {
  a: box(100, "Order received"),
  b: box(700, "Café payé, 20 €"),
  c: box(1300, "发货 to 東京 🚚"),
  // Named out of the order they are shown in.
  f2: frame(600, "Pay", 1),
  f1: frame(0, "Order", 0),
  f3: frame(1200, "Send", 2),
};

const open = async (
  page: Page,
  people: Person[],
  elements: Record<string, unknown> = structuredClone(BOARD)
) => {
  await page.setContent(await officePage(people, elements));
  for (const p of people)
    await expect(page.locator(`#${p.id}`)).toHaveAttribute(
      "data-status",
      "ready"
    );
  return people.map((p) => page.frameLocator(`#${p.id}`).frameLocator("iframe"));
};
/** The file of the last export, as Office got it. */
const exported = async (page: Page) => {
  const got = await page.evaluate(() => {
    const { png, file } = window.actions.at(-1)!.args as {
      png: string;
      file: { name: string; type: string; data: ArrayBuffer };
    };
    let bytes = "";
    for (const b of new Uint8Array(file.data)) bytes += String.fromCharCode(b);
    return { png, name: file.name, type: file.type, data: btoa(bytes) };
  });
  return { ...got, data: Buffer.from(got.data, "base64") };
};
async function readPdf(data: Buffer) {
  const doc = await getDocument({ data: new Uint8Array(data), verbosity: 0 })
    .promise;
  return Promise.all(
    Array.from({ length: doc.numPages }, async (_, i) => {
      const page = await doc.getPage(i + 1);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      return {
        width,
        height,
        text: items
          .map((t) => ("str" in t ? t.str : ""))
          .join("")
          .trim(),
      };
    })
  );
}

test("frames are shown in turn; the others follow, and stop when they want", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, ben]);
  const stage = (who: typeof a) => who.locator('[data-test="wb-stage"]');
  await a
    .getByRole("button", { name: "Frames: present the board step by step" })
    .click();
  await a.locator('[data-test="wb-present"]').click();
  await expect(stage(a)).toContainText("1 / 3 Order");
  await expect(stage(b)).toContainText("Ana presents 1 / 3 Order");
  await expect(b.locator(".toolbar")).toBeHidden();

  await page.keyboard.press("ArrowRight");
  await expect(stage(a)).toContainText("2 / 3 Pay");
  await expect(stage(b)).toContainText("2 / 3 Pay");
  // The frame fills what each has: its middle is the middle of the screen.
  for (const who of [a, b])
    await expect
      .poll(async () => {
        const shape = await who.getByText("Café payé").boundingBox();
        const all = await stage(who).boundingBox();
        return Math.round(
          Math.abs(shape!.x + shape!.width / 2 - all!.x - all!.width / 2)
        );
      })
      .toBeLessThan(4);

  await b.getByRole("button", { name: "Stop following" }).click();
  await expect(stage(b)).toHaveCount(0);
  await expect(b.locator(".toolbar")).toBeVisible();
  await page.keyboard.press("Tab");
  await a.getByRole("button", { name: "Next frame" }).click();
  await expect(stage(a)).toContainText("3 / 3 Send");
  await expect(stage(b)).toHaveCount(0);
  await expect(a.getByRole("button", { name: "Next frame" })).toBeDisabled();
  await b.locator('[data-test="wb-follow-presenter"]').click();
  await expect(stage(b)).toContainText("3 / 3 Send");

  await a.locator('[data-test="wb-end"]').click();
  await expect(stage(a)).toHaveCount(0);
  await expect(stage(b)).toHaveCount(0);
  await expect(b.getByText("Ana presents")).toHaveCount(0);
});

test("who types is not taken away, and a deleted frame is passed", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, ben]);
  await a.locator('[data-test="wb-open-frames"]').click();
  await b
    .getByRole("button", { name: "Outline: every text as a list" })
    .click();
  await b.locator(".outline textarea").first().fill("half a sen");
  // Two people have two screens, and each its own focus: Ana's takes none from Ben.
  await a.locator("body").evaluate(() => {
    HTMLElement.prototype.focus = () => {};
  });
  await a
    .locator('[data-test="wb-present"]')
    .evaluate((e: HTMLElement) => e.click());
  await expect(b.getByText("Ana presents")).toBeVisible();
  await expect(b.locator('[data-test="wb-stage"]')).toHaveCount(0);
  await expect(b.locator(".outline textarea").first()).toHaveValue(
    "half a sen"
  );
  await b.locator(".outline .tool").first().click();
  await b.locator('[data-test="wb-open-frames"]').click();
  await b.getByRole("button", { name: "Show 1, Order" }).click();
  await b.locator("svg.canvas").press("Delete");
  await expect(a.locator('[data-test="wb-stage"]')).toContainText("1 / 2 Pay");
});

test("a frame goes round the selection, is named, and moved in the order", async ({
  page,
}) => {
  const { f1: _1, f2: _2, f3: _3, ...shapes } = structuredClone(BOARD);
  const [a] = await open(page, [ana], shapes);
  await a.locator("svg.canvas").press("Control+a");
  await a.locator('[data-test="wb-open-frames"]').click();
  await a
    .getByRole("button", { name: "Add a frame around the selection" })
    .click();
  await page.keyboard.type("Everything");
  await page.keyboard.press("Enter");
  await a.locator("svg.canvas").press("Escape");
  await a.locator("svg.canvas").press("f");
  await a.locator("svg.canvas").click({ position: { x: 300, y: 400 } });
  await expect(a.getByLabel("Name of frame 2")).toBeFocused();
  await a.getByRole("button", { name: "Earlier: Frame 2" }).click();
  await expect(a.getByLabel("Name of frame 2")).toHaveValue("Everything");
  const made = await page.evaluate(() =>
    Object.values(window.server.elements)
      .filter((e) => e.type === "frame")
      .sort((x, y) => x.order - y.order)
      .map(({ name, x, y, w, h }) => ({ name, x, y, w, h }))
  );
  expect(made[1]).toEqual({
    name: "Everything",
    x: 68,
    y: 68,
    w: 1464,
    h: 164,
  });
  expect(made[0].name).toBe("Frame 2");
});

test("nothing glides when somebody asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const [a] = await open(page, [ana]);
  await a.locator('[data-test="wb-open-frames"]').click();
  await a.locator('[data-test="wb-present"]').click();
  const at = () =>
    a
      .locator("svg.canvas > g")
      .first()
      .evaluate(async (g) => {
        const seen = new Set([g.getAttribute("transform")]);
        document.querySelector<HTMLElement>('[data-test="wb-next"]')!.click();
        for (let i = 0; i < 20; i++) {
          await new Promise(requestAnimationFrame);
          seen.add(g.getAttribute("transform"));
        }
        return seen.size;
      });
  expect(await at()).toBe(2);
});

test("a PDF has a page a frame, whose text is found, letters of any language included", async ({
  page,
}) => {
  const [a] = await open(page, [ana]);
  await a.locator('[data-test="wb-open-export"]').click();
  await a.getByRole("radio", { name: "PDF" }).check();
  await expect(a.locator('[data-test="wb-export-what"]')).toHaveValue("frames");
  await a.locator('[data-test="wb-export"]').click();
  await expect(a.locator(".toast")).toHaveText(/Downloaded|Posted/);
  const { data, type } = await exported(page);
  expect(type).toBe("pdf");
  expect(await readPdf(data)).toEqual([
    { width: 300, height: 225, text: "Order received" },
    { width: 300, height: 225, text: "Café payé, 20 €" },
    { width: 300, height: 225, text: "发货 to 東京 🚚" },
  ]);
});

test("a selection, a frame or the board leaves as PNG or SVG, at the size said", async ({
  page,
}) => {
  const [a] = await open(page, [ana]);
  const size = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
  await a.getByText("Order received").click();
  await a.locator('[data-test="wb-open-export"]').click();
  await expect(a.locator('[data-test="wb-export-what"]')).toHaveValue(
    "selection"
  );
  await a.getByRole("radio", { name: "4×" }).check();
  await expect(a.getByText("1120 × 720 pixels")).toBeVisible();
  await a.locator('[data-test="wb-export"]').click();
  await expect(a.locator(".toast")).toBeVisible();
  expect(size((await exported(page)).data)).toEqual([1120, 720]);

  await a.locator('[data-test="wb-open-export"]').click();
  await a.getByRole("radio", { name: "SVG" }).check();
  await a.locator('[data-test="wb-export-what"]').selectOption("f2");
  await a.locator('[data-test="wb-export"]').click();
  await expect(a.locator('[data-test="wb-export-panel"]')).toHaveCount(0);
  const { data, name, png } = await exported(page);
  expect(name).toBe("Pay");
  expect(png).toMatch(/^data:image\/png;base64,/);
  const svg = data.toString();
  expect(svg).toContain('viewBox="600 0 400 300"');
  expect(svg).toContain("Café payé");
  expect(svg).not.toContain("Order received");
});

test("2,000 elements become a PDF in under 5 seconds, and the board still answers", async ({
  page,
}) => {
  const elements: Record<string, unknown> = {};
  for (let i = 0; i < 2000; i++)
    elements[`s${i}`] = box((i % 50) * 220, `Step ${i}`, {
      y: Math.floor(i / 50) * 120,
      z: `b${String(i).padStart(5, "0")}`,
    });
  const [a] = await open(page, [ana], elements);
  await a.locator('[data-test="wb-open-export"]').click();
  await a.getByRole("radio", { name: "PDF" }).check();
  const { took, longest } = await a
    .locator('[data-test="wb-export"]')
    .evaluate(async (button) => {
      let last = performance.now(),
        longest = 0;
      const tick = setInterval(() => {
        longest = Math.max(longest, performance.now() - last);
        last = performance.now();
      }, 10);
      const began = performance.now();
      (button as HTMLElement).click();
      while (!document.querySelector(".toast"))
        await new Promise((r) => setTimeout(r, 10));
      clearInterval(tick);
      return { took: performance.now() - began, longest };
    });
  expect(took).toBeLessThan(5000);
  expect(longest).toBeLessThan(500);
  const [only] = await readPdf((await exported(page)).data);
  expect(only.text).toContain("Step 1999");
  console.log(
    `export of 2,000: ${Math.round(took)} ms, held ${Math.round(longest)} ms`
  );
});
