/** A process drawn step by step, in the built page. */
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { overlaps, type Box } from "../../panel/src/board";
import { officePage } from "./office-page";

const ana = { id: "ana", userId: "u-ana", name: "Ana Lopez", color: "#2563eb" };

async function open(page: Page, elements: Record<string, unknown> = {}, width = 640) {
  await page.setContent(await officePage([{ ...ana, width }], elements));
  await expect(page.locator("#ana")).toHaveAttribute("data-status", "ready");
  return page.frameLocator("#ana");
}
const board = (f: FrameLocator) => f.locator("svg.canvas");
const editor = (f: FrameLocator) => f.locator("textarea.editor");
type Stored = Box & { id: string; type: string; kind?: string; text?: string; from?: string; to?: string };
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.entries(window.server.elements).map(([id, e]) => ({ id, ...e }))
  ) as Promise<Stored[]>;
/** The arrows, by the texts they join. */
async function drawn(page: Page) {
  const els = await stored(page);
  const text = (id?: string) => els.find((e) => e.id === id)?.text;
  return els
    .filter((e) => e.type === "arrow")
    .map((e) => `${text(e.from)} > ${text(e.to)}`)
    .sort();
}
async function covered(page: Page) {
  const shapes = (await stored(page)).filter((e) => e.type === "shape");
  return shapes.flatMap((a, i) =>
    shapes
      .slice(i + 1)
      .filter((b) => overlaps(a, b))
      .map((b) => `${a.text} over ${b.text}`)
  );
}

test("ten steps and a decision with the keyboard alone, nothing over anything", async ({
  page,
}) => {
  const f = await open(page);
  const keys = page.keyboard;
  await board(f).focus();
  await keys.press("s");
  await board(f).focus();
  await keys.press("Enter");
  await expect(editor(f)).toBeFocused();
  await keys.type("Request");
  for (const step of ["Read", "Check"]) {
    await keys.press("Tab");
    await keys.type(step);
  }
  await keys.press("Tab");
  await keys.type("Complete?");
  await keys.press("Enter");
  await keys.press("4");
  for (const step of ["Price", "Approve", "Order"]) {
    await keys.press("Tab");
    await keys.type(step);
  }
  // Back to the decision, for its other answer.
  for (let i = 0; i < 3; i++) await keys.press("Shift+Tab");
  await keys.press("Tab");
  await keys.type("Ask again");
  // One more beside it, from the same decision.
  await keys.press("Enter");
  await keys.press("Enter");
  await keys.type("Refuse");
  await keys.press("Tab");
  await keys.type("Tell them");
  await keys.press("Enter");

  await expect.poll(() => drawn(page)).toEqual(
    [
      "Request > Read",
      "Read > Check",
      "Check > Complete?",
      "Complete? > Price",
      "Price > Approve",
      "Approve > Order",
      "Complete? > Ask again",
      "Complete? > Refuse",
      "Refuse > Tell them",
    ].sort()
  );
  const els = await stored(page);
  expect(els.filter((e) => e.type === "shape")).toHaveLength(10);
  expect(els.find((e) => e.text === "Complete?")?.kind).toBe("diamond");
  expect(els.find((e) => e.text === "Price")?.kind).toBe("rounded");
  expect(await covered(page)).toEqual([]);

  // One Undo takes back a shape, its arrow and its text.
  await keys.press("ControlOrMeta+z");
  await expect.poll(async () => (await drawn(page)).length).toBe(8);
});

test("nobody is caught in the board: Tab goes on when nothing is selected", async ({
  page,
}) => {
  const f = await open(page);
  await f.locator('[data-test="wb-starter-flowchart"]').click();
  await expect(board(f)).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect(board(f)).not.toBeFocused();
  expect((await stored(page)).filter((e) => e.type === "shape")).toHaveLength(6);
});

test("an empty board offers ready-made diagrams, which go at the first stroke", async ({
  page,
}) => {
  const f = await open(page);
  const offered = f.locator(".starters button");
  await expect(offered).toHaveText(["Flowchart", "Mind map", "Timeline", "More"]);
  await f.locator('[data-test="wb-starter-more"]').click();
  await expect(offered).toHaveCount(7);
  await f.locator('[data-test="wb-starter-swimlanes"]').click();
  await expect(offered).toHaveCount(0);
  await expect(f.locator(".section-title", { hasText: "Our team" })).toBeVisible();
  await board(f).focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(offered).not.toHaveCount(0);

  const box = (await board(f).boundingBox())!;
  await f.getByRole("button", { name: "Pen (P)" }).click();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 140, box.y + 140);
  await expect(offered).toHaveCount(0);
  await page.mouse.up();
});

test("the + of each side adds the next shape there", async ({ page }) => {
  const f = await open(page, {
    a: { type: "shape", kind: "rounded", x: 0, y: 0, w: 160, h: 80, z: "b0", color: "#1e2b43", text: "A" },
  }, 1200);
  const sides = { right: [1, 0], bottom: [0, 1], left: [-1, 0], top: [0, -1] };
  for (const [side, [dx, dy]] of Object.entries(sides)) {
    await f.locator(".shape-text", { hasText: /^A$/ }).click();
    await f.locator(`[data-test="wb-next-${side}"]`).click();
    await editor(f).fill(side);
    await editor(f).press("Enter");
    await expect
      .poll(async () => (await stored(page)).find((e) => e.text === side)?.x)
      .toBe(dx * 240);
    const made = (await stored(page)).find((e) => e.text === side)!;
    expect(made.y).toBe(dy * 160);
  }
});

test("Tidy up lays a messy diagram out, and one Undo puts all back", async ({
  page,
}) => {
  const shape = (x: number, y: number, text: string) => ({ type: "shape", kind: "rounded", x, y, w: 160, h: 80, z: "b0", color: "#1e2b43", text });
  const arrow = (from: string, to: string) => ({ type: "arrow", x: 0, y: 0, points: [0, 0, 0, 0], z: "b1", color: "#1e2b43", from, to });
  const f = await open(page, {
    a: shape(0, 0, "A"),
    b: shape(120, 30, "B"),
    c: shape(300, 40, "C"),
    d: shape(320, 60, "D"),
    ab: arrow("a", "b"),
    bc: arrow("b", "c"),
    bd: arrow("b", "d"),
  });
  const places = async () =>
    (await stored(page)).map((e) => [e.id, e.x, e.y]);
  const before = await places();
  expect(await covered(page)).not.toEqual([]);
  await f.locator('[data-test="wb-tidy"]').click();
  await expect.poll(() => covered(page)).toEqual([]);
  await expect(f.getByText("Diagram tidied up")).toBeAttached();
  await board(f).focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(places).toEqual(before);
});

test("Tidy up of 200 shapes shows no half-done diagram and is quick", async ({
  page,
  browserName,
}) => {
  const els: Record<string, unknown> = {};
  for (let i = 0; i < 200; i++) {
    els[`s${i}`] = { type: "shape", kind: "rounded", x: (i * 37) % 900, y: (i * 91) % 700, w: 160, h: 80, z: "b0", color: "#1e2b43", text: `${i}` };
    if (i) els[`a${i}`] = { type: "arrow", x: 0, y: 0, points: [0, 0, 0, 0], z: "b1", color: "#1e2b43", from: `s${(i - 1) >> 1}`, to: `s${i}` };
  }
  const f = await open(page, els);
  await expect(f.locator(".shape-text")).toHaveCount(200);
  // A phone of 2022 is about four times slower than a computer: only Chromium can play one.
  if (browserName === "chromium" && !process.env.CI)
    await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const took = await board(f).evaluate(async (svg) => {
    const button = document.querySelector<HTMLElement>('[data-test="wb-tidy"]')!;
    const place = () => svg.querySelector("g")!.innerHTML.length + svg.innerHTML;
    const before = place();
    const began = performance.now();
    button.click();
    while (place() === before) await new Promise(requestAnimationFrame);
    return performance.now() - began;
  });
  console.info(`tidy up of 200 shapes on the screen: ${Math.round(took)} ms`);
  // A slow shared machine says nothing of a phone.
  if (!process.env.CI) expect(took).toBeLessThan(1000);
  await expect.poll(() => covered(page)).toEqual([]);
});

test("an arrow gets corners, a curve and its ends, in two clicks", async ({
  page,
}) => {
  const shape = (x: number, y: number) => ({ type: "shape", kind: "rounded", x, y, w: 160, h: 80, z: "b0", color: "#1e2b43" });
  const f = await open(page, {
    a: shape(-200, -100),
    b: shape(100, 100),
    ab: { type: "arrow", x: 0, y: 0, points: [0, 0, 0, 0], z: "b1", color: "#1e2b43", from: "a", to: "b" },
  }, 1200);
  const box = (await board(f).boundingBox())!;
  await expect(f.locator("svg.canvas line")).toHaveCount(1);
  const mid = await f.locator("svg.canvas line").evaluate((l) => {
    const r = l.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(box.x + mid.x, box.y + mid.y);
  const tool = async (id: string) => {
    const b = f.locator(`[data-test="${id}"]`);
    if (!(await b.isVisible())) await f.locator('[data-test="wb-more"]').click();
    await b.click();
  };
  await tool("wb-line-elbow");
  await tool("wb-start");
  const arrow = async () => {
    const { line, start, end } = await page.evaluate(() => window.server.elements.ab);
    return { line, start, end };
  };
  await expect.poll(arrow).toEqual({ line: "elbow", start: "arrow", end: undefined });
  await tool("wb-line-curved");
  await tool("wb-end");
  await expect.poll(arrow).toEqual({ line: "curved", start: "arrow", end: "dot" });
});

test("the outline says what follows each shape, and adds the next", async ({
  page,
}) => {
  const f = await open(page);
  await f.locator('[data-test="wb-starter-flowchart"]').click();
  await f.getByRole("button", { name: /^Outline/ }).click();
  const texts = f.locator(".outline textarea");
  await expect(texts.first()).toHaveValue("Start");
  await expect(texts.first()).toHaveAccessibleDescription("Then: Step");
  await expect(texts.nth(2)).toHaveAccessibleDescription("Then: If yes, If no");
  await f.locator('[data-test="wb-outline-next"]').nth(1).focus();
  await page.keyboard.press("Enter");
  const made = f.locator(".outline textarea:focus");
  await expect(made).toHaveValue("");
  await page.keyboard.type("Ship");
  await page.keyboard.press("Tab");
  await expect.poll(() => drawn(page)).toContain("Step > Ship");
  expect(await covered(page)).toEqual([]);
});

/** The browser gives a page no clipboard here: the event it would send. */
const paste = (f: FrameLocator, text: string) =>
  board(f).evaluate((svg, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    svg.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })
    );
  }, text);

test("a pasted Mermaid flowchart becomes shapes, and one Undo removes them", async ({
  page,
}) => {
  const f = await open(page);
  await paste(f, "flowchart LR\nA[Ask] --> B{Clear?}\nB -- yes --> C[Answer]\nB -- no --> A");
  await expect.poll(() => drawn(page)).toEqual(
    ["Answer", "Ask"].map((t) => `Clear? > ${t}`).concat("Ask > Clear?").sort()
  );
  expect(await covered(page)).toEqual([]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await stored(page)).length).toBe(0);
});

test("Mermaid that is not read stays, whole, as text", async ({ page }) => {
  const f = await open(page);
  const long = `erDiagram\n${"A ||--o{ B : has\n".repeat(40)}`.trim();
  await paste(f, long);
  await expect(f.getByRole("alert")).toContainText("flowchart, sequenceDiagram");
  await expect.poll(async () => (await stored(page)).map((e) => e.text)).toEqual([long]);
  await paste(f, "x".repeat(2001));
  await expect(f.getByRole("alert")).toContainText("2001");
  expect(await stored(page)).toHaveLength(1);
});

test("what an AI agent suggests is on the board once a person keeps it", async ({
  page,
}) => {
  const suggestion = {
    type: "suggestion",
    authorAgent: "Vera",
    title: "How an order is handled",
    nodes: [
      { id: "a", text: "Order" },
      { id: "b", text: "Pack", shape: "diamond" },
    ],
    links: [{ from: "a", to: "b" }],
  };
  const f = await open(page, { s: suggestion });
  const card = f.locator('[data-test="wb-proposal"]');
  await expect(card).toContainText("Vera, an AI agent, suggests a diagram");
  await expect(card).toContainText("How an order is handled");
  await expect(f.locator('[data-test="wb-proposed"] .shape-text')).toHaveCount(2);
  await card.getByRole("button", { name: "Keep it" }).click();
  await expect.poll(() => drawn(page)).toEqual(["Order > Pack"]);
  await expect(card).toHaveCount(0);

  // Undo brings the suggestion back; it can then be removed.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Remove it" }).click();
  await expect.poll(async () => (await stored(page)).length).toBe(0);
});

test("a page's diagram written as text becomes shapes when its board opens", async ({
  page,
}) => {
  await page.setContent(
    await officePage([ana], {}, undefined, "flowchart LR\n  a[Order] --> b{Paid?}")
  );
  await expect.poll(() => drawn(page)).toEqual(["Order > Paid?"]);
});
