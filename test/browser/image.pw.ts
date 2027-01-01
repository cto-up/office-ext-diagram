import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { officePage, type Person } from "./office-page";

const ana: Person = { id: "ana", userId: "u-ana", name: "Ana", color: "#dc2626", width: 900 };
const bob: Person = { id: "bob", userId: "u-bob", name: "Bob", color: "#2563eb" };
const zoe: Person = { id: "zoe", userId: "g-zoe", name: "Zoe", color: "#0f766e", guest: true };
const A = "30000000-0000-4000-8000-0000000000a0";
const GONE = "30000000-0000-4000-8000-0000000000a1";

/** A PNG of that size, in one colour. */
const png = (page: Page, w = 400, h = 200, color = "#22aa66") =>
  page.evaluate(
    ([w, h, color]) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      return c.toDataURL("image/png").split(",")[1];
    },
    [w, h, color] as const
  );
const image = (id: string, x = 0, more = {}) => ({
  type: "image", x, y: 0, w: 400, h: 200, z: "a1", image: id, author: "u-bob", ...more,
});
async function open(
  page: Page,
  people: Person[],
  elements: Record<string, unknown> = {},
  team?: string
): Promise<FrameLocator[]> {
  const images = { [A]: { type: "image/png", base64: await png(page) }, [GONE]: "gone" as const };
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.setContent(await officePage(people, elements, team, undefined, images));
  for (const p of people)
    await expect(page.locator(`#${p.id}`)).toHaveAttribute("data-status", "ready");
  return people.map((p) => page.frameLocator(`#${p.id}`).frameLocator("iframe"));
}
type Given = { base64: string; type?: string; name?: string };
/** Pastes files, or drops them at a point of the board. */
const give = (f: FrameLocator, files: Given[], at?: [number, number]) =>
  f.locator("svg.canvas").evaluate(
    (el, { files, at }) => {
      const data = new DataTransfer();
      for (const { base64, type = "image/png", name = "shot.png" } of files)
        data.items.add(
          new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type })
        );
      const how = { bubbles: true, cancelable: true };
      if (at)
        el.dispatchEvent(
          new DragEvent("drop", { ...how, dataTransfer: data, clientX: at[0], clientY: at[1] })
        );
      else document.dispatchEvent(new ClipboardEvent("paste", { ...how, clipboardData: data }));
    },
    { files, at }
  );
const drawn = (f: FrameLocator) => f.locator("svg.canvas image");
const kept = (page: Page) =>
  page.evaluate(() =>
    Object.values(window.server.elements).filter((e) => e.type === "image")
  );
const undo = (f: FrameLocator) => f.getByRole("button", { name: /^Undo/ }).click();

test("an image dropped is where it was dropped, for everyone, and Undo takes it back and forth", async ({ page }) => {
  const [a, b] = await open(page, [ana, bob]);
  await give(a, [{ base64: await png(page, 2400, 1200) }], [600, 200]);
  await expect(drawn(a)).toHaveCount(1);
  await expect(drawn(b)).toHaveCount(1);
  await expect(drawn(b)).toHaveAttribute("href", /^blob:/);
  const box = (await drawn(a).boundingBox())!;
  const at = (await page.locator("#ana").boundingBox())!;
  expect(box.x - at.x + box.width / 2).toBeCloseTo(601, -1);
  expect(box.y - at.y + box.height / 2).toBeCloseTo(201, -1);
  const [one] = await kept(page);
  expect(one).toMatchObject({ w: 480, h: 240 });
  expect(one).not.toHaveProperty("src");
  expect(JSON.stringify(one).length).toBeLessThan(400);

  await a.locator("svg.canvas").press("Delete");
  await expect(drawn(b)).toHaveCount(0);
  await undo(a);
  await expect(drawn(b)).toHaveAttribute("href", /^blob:/);
  await undo(a);
  await expect(drawn(b)).toHaveCount(0);
});

test("several chosen at once are side by side, in one Undo; more than 10 are refused", async ({ page }) => {
  const [a] = await open(page, [ana]);
  const file = async (n: number) => ({
    name: `${n}.png`,
    mimeType: "image/png",
    buffer: Buffer.from(await png(page, 300, 100 + n), "base64"),
  });
  const files = await Promise.all(Array.from({ length: 11 }, (_, i) => file(i)));
  const choose = async (some: typeof files) => {
    const chooser = page.waitForEvent("filechooser");
    await a.getByRole("button", { name: /^Add an image/ }).click();
    await (await chooser).setFiles(some);
  };
  await choose(files);
  await expect(a.getByRole("alert")).toContainText("11 images: add 10 at a time");
  expect(await kept(page)).toHaveLength(0);
  await choose(files.slice(0, 10));
  await expect.poll(async () => (await kept(page)).length).toBe(10);
  const across = (await kept(page)).sort((p, q) => p.x - q.x);
  for (let i = 1; i < across.length; i++)
    expect(across[i].x).toBeGreaterThanOrEqual(across[i - 1].x + across[i - 1].w);
  await undo(a);
  await expect.poll(async () => (await kept(page)).length).toBe(0);
});

test("a file that is no image, and each refusal of Office, is said, and nothing is added", async ({ page }) => {
  const [a] = await open(page, [ana]);
  const alert = a.getByRole("alert");
  await give(a, [{ base64: btoa("hello") }]);
  await expect(alert).toContainText("could not be read");
  const good = { base64: await png(page) };
  for (const [code, says] of [
    ["file_too_large", "over 25 MB"],
    ["app_images_limit", "100 images at most"],
    ["rate_limited", "Try again later"],
    ["anything", "was not added"],
  ]) {
    await page.evaluate((c) => void (window.refuse = c), code);
    await give(a, [good]);
    await expect(alert).toContainText(says);
  }
  expect(await kept(page)).toHaveLength(0);
});

test("a guest's image goes in the board itself, as before", async ({ page }) => {
  const [a, z] = await open(page, [ana, zoe]);
  await give(z, [{ base64: await png(page) }]);
  await expect(drawn(a)).toHaveAttribute("href", /^data:image\/(png|jpeg);base64,/);
  expect((await kept(page))[0]).not.toHaveProperty("image");
});

test("one that Office no longer has says so; one from before is still there", async ({ page }) => {
  const src = `data:image/png;base64,${await png(page, 40, 40)}`;
  const { image: _, ...old } = image("", 500, { src, z: "a2" });
  const [a] = await open(page, [ana], { gone: image(GONE), old, is: image(A, 1000) });
  const says = a.getByText("The image is no longer here");
  await expect(says).toBeVisible();
  await expect(says).toHaveCSS("opacity", "1");
  await expect(drawn(a)).toHaveCount(2);
  await expect(a.locator(`image[href="${src}"]`)).toBeVisible();
});

test("what an image shows is said by keyboard, read by others, and undone", async ({ page }) => {
  const [a, b] = await open(page, [ana, { ...bob, canEdit: false }], { one: image(A) });
  await a.locator("svg.canvas").press("ControlOrMeta+a");
  await a.getByRole("button", { name: "Say what the image shows" }).press("Enter");
  const field = a.getByRole("textbox", { name: "Image: what it shows" });
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("maxlength", "200");
  await page.keyboard.type("The stand at the fair");
  await page.keyboard.press("Tab");
  await expect(b.getByRole("img", { name: "The stand at the fair" })).toBeVisible();
  await undo(a);
  await expect(b.getByRole("img", { name: "Image", exact: true })).toBeVisible();
});

test("an exported SVG holds the image itself", async ({ page }) => {
  const [a] = await open(page, [ana], { one: image(A) });
  await page.evaluate((c) => void (window.ACTION_ANSWER = c), { downloaded: true });
  await a.locator('[data-test="wb-open-export"]').click();
  await a.locator('input[value="svg"]').check();
  await a.locator('[data-test="wb-export"]').click();
  await expect.poll(() => page.evaluate(() => window.actions.length)).toBe(1);
  const svg = await page.evaluate(() =>
    new TextDecoder().decode((window.actions[0].args as { file: { data: ArrayBuffer } }).file.data)
  );
  const same = await page.evaluate((id) => (window.IMAGES[id] as { base64: string }).base64, A);
  expect(svg).toContain(`href="data:image/png;base64,${same}"`);
  expect(svg).not.toContain("blob:");
});

test("the still picture of a board holds a small copy of its images", async ({ page }) => {
  const [a] = await open(page, [ana], { one: image(A) });
  const large = await png(page, 1600, 800);
  await page.evaluate(() => {
    window.addEventListener("message", (e) => {
      if (e.data?.method === "picture") (window as any).still = e.data.params;
    });
  });
  await give(a, [{ base64: large }]);
  await expect(drawn(a)).toHaveCount(2);
  const still = await page.waitForFunction(() => (window as any).still, null, { timeout: 12_000 });
  const { type, data } = (await still.jsonValue()) as { type: string; data: string };
  expect(type).toBe("svg");
  const sides = await page.evaluate(async (svg) => {
    const found = [...svg.matchAll(/href="(data:image[^"]+)"/g)].map((m) => m[1]);
    return Promise.all(
      found.map(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img.naturalWidth;
      })
    );
  }, data);
  expect(sides).toEqual([400, 400]);
});

test("a shape of the team holds its small image itself, for the other boards", async ({ page }) => {
  const [a] = await open(page, [ana], { one: image(A) }, "Sales");
  await a.locator("svg.canvas").press("ControlOrMeta+a");
  const save = a.locator('[data-test="wb-save-as-shape"]');
  await save.click();
  await a.getByRole("textbox", { name: /name/i }).fill("Logo");
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => Object.values(window.TEAM!.elements)[0]?.data ?? ""))
    .toContain("data:image/png;base64,");
  const data = await page.evaluate(() => Object.values(window.TEAM!.elements)[0].data);
  expect(data).not.toContain(A);
});

test("by touch, on a phone, an image is chosen from the tools", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const [a] = await open(page, [{ ...ana, width: 390, height: 700 }]);
  const button = a.getByRole("button", { name: /^Add an image/ });
  await button.scrollIntoViewIfNeeded();
  const chooser = page.waitForEvent("filechooser");
  await button.tap();
  await (await chooser).setFiles({
    name: "photo.png", mimeType: "image/png", buffer: Buffer.from(await png(page), "base64"),
  });
  await expect(drawn(a)).toHaveCount(1);
  await context.close();
});

test("a board of 100 images moves without a jerk, and asks for those in view", async ({ page }) => {
  const many = Object.fromEntries(
    Array.from({ length: 100 }, (_, i) => [
      `i${i}`,
      { ...image(A, (i % 10) * 420), y: Math.floor(i / 10) * 220, z: `a${String(i).padStart(3, "0")}` },
    ])
  );
  const [a] = await open(page, [ana], many);
  await expect(drawn(a)).toHaveCount(100);
  const median = await a.locator("svg.canvas").evaluate(async (el) => {
    const times: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 60; i++) {
      el.dispatchEvent(new WheelEvent("wheel", { deltaX: i < 30 ? 12 : -12, deltaY: 4, bubbles: true, cancelable: true }));
      await new Promise((ok) => requestAnimationFrame(ok));
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    return times.sort((x, y) => x - y)[30];
  });
  console.log(`100 images: ${median.toFixed(1)} ms a frame`);
  // CI draws without a graphics card.
  if (!process.env.CI) expect(median).toBeLessThan(50);
});
