/** Two people on one board at once, on what the SDK gives (office#1334). */
import {
  expect,
  test,
  type FrameLocator,
  type Locator,
  type Page,
} from "@playwright/test";
import { editor, field, officePage, rewrite, written } from "./office-page";

const ana = { id: "ana", userId: "u-ana", name: "Ana Lopez", color: "#2563eb" };
const bob = {
  id: "bob",
  userId: "u-bob",
  name: "Bob Martin",
  color: "#16a34a",
};
const NOTE = {
  type: "sticky",
  x: 0,
  y: 0,
  z: "b1",
  w: 200,
  h: 200,
  text: "Price",
  color: "#fde047",
  author: "u-ana",
};

async function two(page: Page) {
  await page.setContent(await officePage([ana, bob], { s1: { ...NOTE } }));
  for (const { id } of [ana, bob])
    await expect(page.locator(`#${id}`)).toHaveAttribute(
      "data-status",
      "ready"
    );
  return [page.frameLocator("#ana"), page.frameLocator("#bob")] as const;
}
const note = (f: FrameLocator) => f.locator("g.sticky").first();
const stored = (page: Page) => page.evaluate(() => window.server.elements.s1);
const undo = (f: FrameLocator) => f.getByRole("button", { name: /^Undo/ });
async function write(f: FrameLocator) {
  await note(f).dblclick();
  await expect(field(f)).toBeFocused();
}
/** Back to the text, by the editor itself: Playwright's own focus puts the
 * caret at the start in Chromium. */
const back = (f: FrameLocator) =>
  editor(f).evaluate((el: HTMLElement) => el.focus());
const box = async (of: Locator) => (await of.boundingBox())!;

test("two people write one sticky at once, and nobody's words are lost", async ({
  page,
}) => {
  const [a, b] = await two(page);
  await write(a);
  // Bob has it closed: he sees who writes, and the words as they come.
  await expect(b.locator(".writes")).toHaveText("Ana Lopez is writing");
  await field(a).press("ControlOrMeta+End");
  await page.keyboard.type(" in euros");
  await expect(b.locator(".sticky-text")).toHaveText("Price in euros");
  const tag = await box(b.locator(".writes"));
  const words = await box(b.locator(".sticky-text"));
  expect(tag.y).toBeGreaterThanOrEqual(words.y + words.height);
  await page.screenshot({ path: test.info().outputPath("writes.png") });

  await write(b);
  await field(b).press("ControlOrMeta+Home");
  await page.keyboard.type("The ");
  await back(a);
  await page.keyboard.type(" only");
  await back(b);
  await page.keyboard.type("new ");
  for (const f of [a, b])
    await expect.poll(() => written(f)).toBe("The new Price in euros only");
  await expect
    .poll(async () => (await stored(page)).text)
    .toBe("The new Price in euros only");
  await expect(a.locator(".caret", { hasText: "Bob Martin" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("carets.png") });

  await field(a).press("Escape");
  await field(b).press("Escape");
  for (const f of [a, b]) {
    await expect(editor(f)).toHaveCount(0);
    await expect(f.locator(".writes")).toHaveCount(0);
  }
});

test("Undo takes back what one did, and leaves what somebody changed since", async ({
  page,
}) => {
  const [a, b] = await two(page);
  await expect(undo(a)).toBeDisabled();
  await note(a).click();
  await board(a).press("ArrowRight");
  await expect.poll(async () => (await stored(page)).x).not.toBe(0);
  await write(b);
  await rewrite(page, b, "Bob's words");
  await field(b).press("Escape");
  await expect(a.locator(".sticky-text")).toHaveText("Bob's words");
  await undo(a).click();
  await expect.poll(async () => (await stored(page)).x).toBe(0);
  expect((await stored(page)).text).toBe("Bob's words");
  await expect(undo(a)).toBeDisabled();
});

test("a new sticky and its first words are one Undo", async ({ page }) => {
  const [a, b] = await two(page);
  await board(a).focus();
  await board(a).press("n");
  await rewrite(page, a, "Mine");
  await field(a).press("Enter");
  await expect(b.locator(".sticky-text", { hasText: "Mine" })).toBeVisible();
  await undo(a).click();
  await expect(b.locator("g.sticky")).toHaveCount(1);
  await expect(undo(a)).toBeDisabled();
});

test("a sticky deleted while one writes in it can be put back, words and all", async ({
  page,
}) => {
  const [a, b] = await two(page);
  await write(a);
  await rewrite(page, a, "Do not lose me");
  await expect(b.locator(".sticky-text")).toHaveText("Do not lose me");
  await note(b).click();
  await board(b).press("Delete");
  await expect(editor(a)).toHaveCount(0);
  const said = a.getByRole("alert");
  await expect(said).toContainText("deleted what you were writing in");
  await said.getByRole("button", { name: "Undo" }).click();
  await expect
    .poll(async () => (await stored(page))?.text)
    .toBe("Do not lose me");
});

test("a text too long for a sticky stays open, and says it", async ({
  page,
}) => {
  const [a] = await two(page);
  await write(a);
  await rewrite(page, a, "x".repeat(501));
  await expect(a.getByRole("alert")).toContainText("501");
  await field(a).press("Enter");
  await expect(editor(a)).toBeVisible();
  expect((await stored(page)).text).toBe("Price");
  await rewrite(page, a, "x".repeat(500));
  await field(a).press("Enter");
  await expect(editor(a)).toHaveCount(0);
  await expect.poll(async () => (await stored(page)).text.length).toBe(500);
});

test("a face is selected to follow somebody, and a pointer shows where they are", async ({
  page,
}) => {
  const [a, b] = await two(page);
  const at = await box(note(a));
  await page.mouse.move(at.x + 20, at.y + 20);
  await page.mouse.move(at.x + 30, at.y + 30);
  const pointer = b.locator(".pointer", { hasText: "Ana Lopez" });
  await expect(pointer).toBeVisible();
  const theirs = await box(note(b));
  await expect
    .poll(async () => {
      const tip = await box(pointer.locator("svg"));
      return Math.hypot(tip.x - theirs.x - 30, tip.y - theirs.y - 30);
    })
    .toBeLessThan(8);
  await b.getByRole("button", { name: "Ana Lopez" }).click();
  await expect(b.getByText("Following Ana Lopez")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("here.png") });
  await b.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(b.getByText("Following Ana Lopez")).toHaveCount(0);
});

function board(f: FrameLocator) {
  return f.locator("svg.canvas");
}
