/** Shapes to use again: the ready-made sets, the team's, and a library file. */
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { officePage, type Person } from "./office-page";

const ana: Person = { id: "ana", userId: "u-ana", name: "Ana Lopez", color: "#2563eb", width: 700, height: 700 };
const bob: Person = { ...ana, id: "bob", userId: "u-bob", name: "Bob Martin", locale: "fr" };
const box = (x: number, more = {}) => ({ type: "shape", kind: "rect", x, y: 0, w: 100, h: 60, z: `b${x}`, color: "#2563eb", author: "u-ana", ...more });

async function open(page: Page, people: Person[], elements: Record<string, unknown> = {}, team?: string) {
  await page.setViewportSize({ width: 1450, height: 740 });
  await page.setContent(await officePage(people, elements, team));
  for (const p of people) await expect(page.locator(`#${p.id}`)).toHaveAttribute("data-status", "ready");
  return people.map((p) => page.frameLocator(`#${p.id}`).frameLocator("iframe"));
}
const shapes = (f: FrameLocator) => f.locator('[data-test="wb-shapes"]');
const stored = (page: Page) => page.evaluate(() => Object.values(window.server.elements));
const kept = (page: Page) => page.evaluate(() => Object.values(window.TEAM!.elements).map((e) => e.name));

test("what is drawn once is a shape for the whole team", async ({ page }) => {
  const [a, b] = await open(page, [ana, bob], { r1: box(0), r2: box(200, { text: "Disk" }) }, "Sales");
  await a.locator("svg.canvas").focus();
  await page.keyboard.press("Control+a");
  await a.getByRole("button", { name: "Save as a shape" }).click();
  const name = shapes(a).getByLabel("Name of the shape, for everyone in Sales");
  await expect(name).toBeFocused();
  await name.fill("a".repeat(61));
  await expect(shapes(a).getByRole("alert")).toHaveText("61 characters; 60 at most.");
  await expect(shapes(a).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await name.fill("Our server");
  await name.press("Enter");
  await expect(a.locator(".toast")).toContainText("Saved in Shapes, Our team");
  await expect(shapes(a)).toHaveCount(0);

  await b.getByRole("button", { name: "Formes (S)" }).click();
  await b.locator('[data-test="wb-set-team"]').getByRole("button", { name: "Our server", exact: true }).click();
  await expect.poll(async () => (await stored(page)).length).toBe(4);
  const made = (await stored(page)).slice(2);
  expect(made.map((e) => e.author)).toEqual(["u-bob", "u-bob"]);
  expect(made[0].group).toBeTruthy();
  expect(made[1].group).toBe(made[0].group);
  expect(made[1].x - made[0].x).toBe(200);
  await b.locator("svg.canvas").press("Control+z");
  await expect.poll(async () => (await stored(page)).length, "one Undo").toBe(2);

  await a.getByRole("button", { name: "Shapes (S)" }).click();
  await a.locator('[data-test="wb-set-team"] li').hover();
  await a.getByRole("button", { name: "Remove “Our server” from our team" }).click();
  await expect.poll(() => kept(page)).toEqual([]);
  await a.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => kept(page)).toEqual(["Our server"]);
});

test("a word finds a shape in every set, in the person's language, and Enter puts the first", async ({ page }) => {
  const [a, b] = await open(page, [ana, bob], {}, "Sales");
  await a.locator("svg.canvas").focus();
  await page.keyboard.press("s");
  const find = a.getByRole("searchbox", { name: "Find a shape" });
  await expect(find).toBeFocused();
  // Letters are the word's, not the board's shortcuts.
  await page.keyboard.type("database");
  await expect(shapes(a).locator(".shape")).toHaveText(["Database"]);
  await find.press("Enter");
  await expect.poll(async () => (await stored(page)).map((e) => e.kind)).toEqual(["cylinder"]);
  await expect(a.locator("svg.canvas")).toBeFocused();

  await b.getByRole("button", { name: "Formes (S)" }).click();
  await b.getByRole("searchbox").fill("serveur");
  await b.getByRole("button", { name: "Serveur" }).click();
  await b.locator("svg.canvas").click({ position: { x: 350, y: 550 } });
  await expect.poll(async () => (await stored(page)).at(-1)).toMatchObject({ kind: "server", w: 70, h: 90 });
  await b.getByRole("button", { name: "Formes (S)" }).click();
  await b.getByRole("searchbox").fill("qwerty");
  await expect(shapes(b)).toContainText("Aucune forme ne porte ce nom");
});

const line = { x: 0, y: 0, width: 80, height: 40, strokeColor: "#1e1e1e", strokeWidth: 2, opacity: 100 };
const library = JSON.stringify({
  type: "excalidrawlib",
  version: 2,
  libraryItems: [
    { name: "Rack", elements: [{ ...line, type: "rectangle" }, { ...line, type: "ellipse" }] },
    { name: "Logo", elements: [{ ...line, type: "image" }] },
  ],
});
const drop = (f: FrameLocator, name: string, text: string) =>
  f.locator("svg.canvas").evaluate(
    (el, { name, text }) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([text], name));
      el.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }));
    },
    { name, text }
  );

test("a library dropped on the board is the team's, and names what it could not read", async ({ page }) => {
  const [a] = await open(page, [ana], {}, "Sales");
  await drop(a, "servers.excalidrawlib", library);
  const notice = a.locator('[data-test="wb-notice"]');
  await expect(notice).toContainText("1 shape(s) added to Our team.");
  await expect(notice.locator("li")).toHaveText(["Logo"]);
  expect(await kept(page)).toEqual(["Rack"]);
  await drop(a, "notes.txt", "hello");
  await expect(a.locator(".toast")).toContainText("This file cannot be added");
});

test("a board of no team takes a library while it is open, and keeps nothing", async ({ page }) => {
  const [a] = await open(page, [ana], { r1: box(0) });
  await a.locator("svg.canvas").focus();
  await page.keyboard.press("Control+a");
  await expect(a.locator('[data-test="wb-selection-toolbar"]')).toBeVisible();
  await expect(a.getByRole("button", { name: "Save as a shape" })).toHaveCount(0);
  await page.keyboard.press("s");
  await expect(a.locator('[data-test="wb-set-team"]')).toHaveCount(0);
  await a.locator('[data-test="wb-library-file"]').setInputFiles({ name: "a.excalidrawlib", mimeType: "application/json", buffer: Buffer.from(library) });
  await a.locator('[data-test="wb-set-file"]').getByRole("button", { name: "Rack" }).click();
  await expect.poll(async () => (await stored(page)).length).toBe(3);
});
