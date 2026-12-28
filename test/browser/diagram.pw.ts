/**
 * Diagram as Office runs it (sandboxed frame, SDK, built page), for two people
 * at once, against a server in memory. `npm run build` makes the page.
 */
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { officePage, type Person } from "./office-page";

const ana: Person = {
  id: "ana",
  userId: "u-ana",
  name: "Ana Lopez",
  color: "#2563eb",
};
const bob: Person = {
  id: "bob",
  userId: "u-bob",
  name: "Bob Martin",
  color: "#16a34a",
};

async function open(
  page: Page,
  people: Person[],
  opts: { elements?: Record<string, unknown> } = {}
) {
  await page.setContent(await officePage(people, opts.elements));
  for (const p of people)
    await expect(page.locator(`#${p.id}`)).toHaveAttribute(
      "data-status",
      "ready"
    );
  return people.map((p) => page.frameLocator(`#${p.id}`));
}

const board = (f: FrameLocator) => f.locator("svg.canvas");

/** A tool of the selection: in its toolbar, or under More when that is narrow. */
async function selectionTool(f: FrameLocator, id: string) {
  await expect(f.locator('[data-test="wb-selection-toolbar"]')).toBeVisible();
  const tool = f.locator(`[data-test="${id}"]`);
  if (!(await tool.isVisible()))
    await f.locator('[data-test="wb-more"]').click();
  return tool;
}

test("two people see each other's stickies, strokes and pointers, and undo is per person", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);

  // The retro starter's three columns, for both.
  for (const f of [a, b])
    for (const t of ["Start", "Stop", "Continue"])
      await expect(f.locator(".section-title", { hasText: t })).toBeVisible();

  // Ana: N, type, Enter. Bob sees the note.
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Slow CI builds");
  await a.locator("textarea.editor").press("Enter");
  await expect(
    b.locator(".sticky-text", { hasText: "Slow CI builds" })
  ).toBeVisible();

  // Bob draws with the pen; Ana sees the stroke.
  await b.getByRole("button", { name: "Pen (P)" }).click();
  const box = (await board(b).boundingBox())!;
  await page.mouse.move(box.x + 120, box.y + 420);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(box.x + 120 + i * 12, box.y + 420 + (i % 3) * 8);
  await page.mouse.up();
  await expect(a.locator("svg.canvas path")).toHaveCount(1);

  // Bob's pointer shows on Ana's board with his name.
  await page.mouse.move(box.x + 300, box.y + 300);
  await expect(a.locator(".cursor", { hasText: "Bob Martin" })).toBeVisible();

  // Ana's undo takes back her note, not Bob's stroke.
  await board(a).focus();
  await board(a).press("Control+z");
  await expect(
    b.locator(".sticky-text", { hasText: "Slow CI builds" })
  ).toHaveCount(0);
  await expect(b.locator("svg.canvas path")).toHaveCount(1);
  await board(a).press("Control+Shift+z");
  await expect(
    b.locator(".sticky-text", { hasText: "Slow CI builds" })
  ).toBeVisible();

  // Both tabs end on the server's state.
  const server = await page.evaluate(
    () => Object.keys(window.server.elements).length
  );
  expect(server).toBe(5);
});

test("votes are three dots a person, shown as a count on the sticky", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Pricing");
  await a.locator("textarea.editor").press("Enter");
  await b.getByRole("button", { name: "Vote with dots (D)" }).click();
  const sticky = b.locator("g.sticky").first();
  await expect(b.getByText("3 of 3 dots left")).toBeVisible();
  await sticky.click();
  await expect(a.locator(".dot-count text")).toHaveText("1");
  await expect(b.getByText("2 of 3 dots left")).toBeVisible();
  await sticky.click({ position: { x: 40, y: 40 } });
  await expect(a.locator(".dot-count")).toHaveCount(0);
});

test("the outline lists every note by column, edits it, and adds one in a column", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await a.getByRole("button", { name: /Outline/ }).click();
  const outline = a.getByRole("complementary", { name: /Outline/ });
  await expect(outline.getByRole("heading", { name: "Start" })).toBeVisible();
  await outline
    .locator("section", { has: a.getByRole("heading", { name: "Stop" }) })
    .getByRole("button", { name: /Add a sticky/ })
    .click();
  const field = outline
    .locator("section", { has: a.getByRole("heading", { name: "Stop" }) })
    .locator("textarea");
  await field.fill("Long meetings");
  await field.blur();
  await expect(
    b.locator(".sticky-text", { hasText: "Long meetings" })
  ).toBeVisible();
});

test("a view-only guest sees the board without tools, and French reads Diagramme", async ({
  page,
}) => {
  const [a, g] = await open(page, [
    { ...ana, locale: "fr-FR" },
    {
      id: "dan",
      userId: "guest:dan",
      name: "Dan",
      color: "#f59e0b",
      canEdit: false,
    },
  ]);
  await expect(a.getByRole("button", { name: "Note (N)" })).toBeVisible();
  await expect(a.locator("svg.canvas")).toHaveAttribute(
    "aria-label",
    "Diagramme"
  );
  await expect(
    g.getByText("View only: you can look, not change")
  ).toBeVisible();
  await expect(g.getByRole("button", { name: "Pen (P)" })).toHaveCount(0);
});

test("on a phone the tools sit along the bottom with large targets", async ({
  page,
}) => {
  const [a] = await open(page, [{ ...ana, width: 390 }]);
  const toolbar = a.locator("nav.toolbar");
  const frameBox = (await page.locator("#ana").boundingBox())!;
  const tb = (await toolbar.boundingBox())!;
  expect(tb.y).toBeGreaterThan(frameBox.y + frameBox.height - 80);
  const pen = (await a.getByRole("button", { name: "Pen (P)" }).boundingBox())!;
  expect(pen.height).toBeGreaterThanOrEqual(44);
});

test("selected stickies become cards, and the board becomes a picture, both asked of Office", async ({
  page,
}) => {
  const [a] = await open(page, [ana]);
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Fix flaky tests");
  await a.locator("textarea.editor").press("Enter");
  await page.evaluate(
    () => (window.ACTION_ANSWER = [{ elementId: "x", itemId: "card-1" }])
  );
  await a.getByRole("button", { name: "Make 1 card(s)" }).click();
  await expect(a.getByText("1 card(s) made")).toBeVisible();
  const cards = await page.evaluate(() => window.actions[0]);
  expect(cards.name).toBe("cards.create");
  expect((cards.args as { cards: { title: string }[] }).cards[0].title).toBe(
    "Fix flaky tests"
  );

  await page.evaluate(() => (window.ACTION_ANSWER = { posted: true }));
  await a.getByRole("button", { name: "Export", exact: true }).click();
  await a.locator('[data-test="wb-export"]').click();
  await expect(a.getByText("Posted in the meeting chat")).toBeVisible();
  const picture = await page.evaluate(() => window.actions[1]);
  expect(picture.name).toBe("image.export");
  expect((picture.args as { png: string }).png).toMatch(
    /^data:image\/png;base64,/
  );
});

test("a board of 2,000 elements stays smooth while a sticky is dragged", async ({
  page,
}) => {
  const elements: Record<string, unknown> = {};
  for (let i = 0; i < 2000; i++)
    elements[`s${i}`] = {
      type: "sticky",
      x: (i % 50) * 220,
      y: Math.floor(i / 50) * 220,
      z: `b${String(i).padStart(5, "0")}`,
      w: 200,
      h: 200,
      text: `Note ${i}`,
      color: "#fde047",
    };
  await page.setContent(await officePage([ana], elements));
  await expect(page.locator("#ana")).toHaveAttribute("data-status", "ready");
  const a = page.frameLocator("#ana");
  const frame = page.frames().find((f) => f !== page.mainFrame())!;
  await frame.evaluate(() => {
    const w = window as unknown as { longTasks: number[] };
    w.longTasks = [];
    new PerformanceObserver((list) =>
      list.getEntries().forEach((e) => w.longTasks.push(e.duration))
    ).observe({ type: "longtask", buffered: false });
  });
  // Zoomed in, as people work: the elements off screen are not drawn.
  await a.locator("svg.canvas").focus();
  for (let i = 0; i < 8; i++) await a.locator("svg.canvas").press("+");
  // The first in the page is off screen: take one in sight.
  const inSight = await frame.evaluate(() =>
    [...document.querySelectorAll("g.sticky")].findIndex((g) => {
      const { left, top } = g.getBoundingClientRect();
      return left > 150 && top > 150;
    })
  );
  const sticky = a.locator("g.sticky").nth(inSight);
  const box = (await sticky.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 44, box.y + 42);
  await expect(a.locator('[data-test="wb-selection-toolbar"]')).toHaveCount(0);
  await frame.evaluate(() => {
    const w = window as unknown as { redrawn: Set<Element> };
    w.redrawn = new Set();
    new MutationObserver((changes) => {
      for (const { target } of changes) {
        const at = target instanceof Element ? target : target.parentElement;
        const note = at?.closest("g.sticky");
        if (note) w.redrawn.add(note);
      }
    }).observe(document.querySelector("svg.canvas")!, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
  for (let i = 1; i <= 30; i++)
    await page.mouse.move(box.x + 40 + i * 5, box.y + 40 + i * 3);
  await page.mouse.up();
  expect(
    await frame.evaluate(
      () => (window as unknown as { redrawn: Set<Element> }).redrawn.size
    ),
    "only the note that is dragged is drawn again"
  ).toBe(1);
  const longTasks = await frame.evaluate(
    () => (window as unknown as { longTasks: number[] }).longTasks
  );
  // A shared machine of GitHub is too slow and too uneven to be timed.
  if (!process.env.CI)
    expect(
      longTasks.filter((d) => d > 50),
      "no task over 50 ms while dragging"
    ).toEqual([]);
  await expect
    .poll(() => page.evaluate(() => window.server.posts), "it was dragged")
    .toBeGreaterThan(0);
  expect(
    await a.locator("g.sticky").count(),
    "only the elements in view are drawn"
  ).toBeLessThan(2000);
});

test("others see a sticky move while it is dragged, and land where the post says", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Moving");
  await a.locator("textarea.editor").press("Enter");
  await expect(b.locator(".sticky-text", { hasText: "Moving" })).toBeVisible();
  const bobX = () => b.locator("g.sticky rect").nth(1).getAttribute("x");
  const before = await bobX();

  await a.getByRole("button", { name: "Select and move (V)" }).click();
  const box = (await a.locator("g.sticky").first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(
      box.x + box.width / 2 + i * 12,
      box.y + box.height / 2
    );
  await expect
    .poll(bobX, { message: "Bob sees it move before the drop" })
    .not.toBe(before);
  const posts = await page.evaluate(() => window.server.posts);
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.server.posts))
    .toBe(posts + 1);
  const landed = await page.evaluate(() => {
    const st = Object.values(window.server.elements).find(
      (e) => e.type === "sticky"
    ) as { x: number };
    return String(st.x);
  });
  await expect.poll(bobX).toBe(landed);
});

test("the selection toolbar restyles several elements in one step, for both people", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  for (const text of ["One", "Two"]) {
    await board(a).press("n");
    await a.locator("textarea.editor").fill(text);
    await a.locator("textarea.editor").press("Enter");
  }
  await board(a).press("Control+a");
  const toolbar = a.locator('[data-test="wb-selection-toolbar"]');
  await expect(toolbar).toBeVisible();
  await expect(
    toolbar.getByRole("button", { name: "Dashed line" })
  ).toHaveCount(0);
  const posts = await page.evaluate(() => window.server.posts);
  await toolbar.getByRole("button", { name: "Colour #fda4af" }).click();
  await expect
    .poll(() => page.evaluate(() => window.server.posts))
    .toBe(posts + 1);
  await expect(b.locator('g.sticky rect[fill="#fda4af"]')).toHaveCount(2);
  await board(a).press("Control+z");
  await expect(b.locator('g.sticky rect[fill="#fda4af"]')).toHaveCount(0);

  await a.getByRole("button", { name: "Rectangle (R)" }).click();
  const box = (await board(a).boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 220, box.y + 180);
  await page.mouse.up();
  await a.getByRole("button", { name: "Select and move (V)" }).click();
  await page.mouse.click(box.x + 100, box.y + 140);
  await (await selectionTool(a, "wb-style-dashed")).click();
  await expect(b.locator("svg.canvas rect[stroke-dasharray]")).toHaveCount(1);
  await (await selectionTool(a, "wb-back")).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Object.values(window.server.elements).find((e) => e.type === "rect")
            ?.z as string
      )
    )
    .toMatch(/^az/);
});

test("eight handles resize from any side, the rotate handle turns, and a group scales together", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  for (const text of ["One", "Two"]) {
    await board(a).press("n");
    await a.locator("textarea.editor").fill(text);
    await a.locator("textarea.editor").press("Enter");
  }
  const stickies = () =>
    page.evaluate(() =>
      Object.entries(window.server.elements)
        .filter(([, e]) => e.type === "sticky")
        .map(([id, e]) => ({
          id,
          ...(e as {
            x: number;
            y: number;
            w: number;
            h: number;
            rot?: number;
          }),
        }))
    );
  const [last] = (await stickies()).slice(-1);
  // The last sticky is still selected: drag its left handle right.
  const right = last.x + last.w;
  const w = a.locator(".handle.h-w");
  const wb = (await w.boundingBox())!;
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
  await page.mouse.down();
  await page.mouse.move(wb.x + 15, wb.y + wb.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => (await stickies()).slice(-1)[0].w)
    .toBeLessThan(last.w);
  const narrowed = (await stickies()).slice(-1)[0];
  expect(Math.abs(narrowed.x + narrowed.w - right)).toBeLessThanOrEqual(1);

  const rot = a.locator(".handle.rotate");
  const rb = (await rot.boundingBox())!;
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.mouse.down();
  await page.mouse.move(rb.x + 120, rb.y + 80, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => (await stickies()).slice(-1)[0].rot ?? 0)
    .not.toBe(0);
  await expect(b.locator("svg.canvas g[transform^='rotate']")).toHaveCount(1);

  await board(a).press("Control+a");
  const before = await stickies();
  const se = a.locator(".handle.h-se");
  const sb = (await se.boundingBox())!;
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await page.mouse.down();
  await page.mouse.move(sb.x + 60, sb.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => (await stickies()).every((s, i) => s.w > before[i].w))
    .toBe(true);
});

test("a dragged sticky snaps to another's edge with a guide, Alt turns it off, and Align lines a selection up", async ({
  page,
}) => {
  // Two stickies and nothing else, so no other line is near enough to snap to.
  const note = (x: number, y: number, text: string) => ({
    type: "sticky",
    x,
    y,
    w: 200,
    h: 200,
    z: `a${x}`,
    text,
    color: "#fde047",
  });
  const [a] = await open(page, [ana], {
    elements: { s1: note(0, 0, "One"), s2: note(400, 300, "Two") },
  });
  await board(a).focus();
  const stickies = () =>
    page.evaluate(() =>
      Object.values(window.server.elements)
        .filter((e) => e.type === "sticky")
        .map((e) => e as { x: number; y: number; w: number })
    );
  await board(a).press("Control+a");
  await (await selectionTool(a, "wb-align-left")).click();
  await expect
    .poll(async () => new Set((await stickies()).map((s) => s.x)).size)
    .toBe(1);
  await (await selectionTool(a, "wb-align-top")).click();
  await expect
    .poll(async () => new Set((await stickies()).map((s) => s.y)).size)
    .toBe(1);
  await board(a).press("Escape");
  // Move one away along x by a little: it snaps back onto the other's edge.
  const box = (await a.locator("g.sticky").last().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 1,
    box.y + box.height / 2 + 120,
    { steps: 4 }
  );
  await expect(a.locator("line.guide")).not.toHaveCount(0);
  await page.mouse.up();
  await expect
    .poll(async () => new Set((await stickies()).map((s) => s.x)).size)
    .toBe(1);
  // With Alt, the same move keeps its offset.
  const box2 = (await a.locator("g.sticky").last().boundingBox())!;
  await page.keyboard.down("Alt");
  await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box2.x + box2.width / 2 + 1,
    box2.y + box2.height / 2 + 40,
    { steps: 4 }
  );
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await expect
    .poll(async () => new Set((await stickies()).map((s) => s.x)).size)
    .toBe(2);
});

test("the Shapes tool draws a diamond, and typing into it and onto an arrow shows for the others", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  await board(a).press("s");
  await a.locator('[data-test="wb-shape-diamond"]').click();
  const box = (await board(a).boundingBox())!;
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  await page.mouse.move(cx - 80, cy - 60);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy + 60, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.values(window.server.elements)
          .filter((e) => e.type === "shape")
          .map((e) => (e as { kind: string }).kind)
      )
    )
    .toEqual(["diamond"]);
  await board(a).press("v");
  await page.mouse.dblclick(cx, cy);
  await a.locator("textarea.editor").fill("Approved?");
  await a.locator("textarea.editor").press("Enter");
  await expect(b.locator(".shape-text")).toHaveText("Approved?");

  await board(a).press("a");
  await page.mouse.move(cx + 120, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 320, cy, { steps: 4 });
  await page.mouse.up();
  await board(a).press("v");
  await page.mouse.dblclick(cx + 220, cy);
  await a.locator("textarea.editor").fill("yes");
  await a.locator("textarea.editor").press("Enter");
  await expect(b.locator(".shape-text.label")).toHaveText("yes");
});

test("an arrow drawn from one sticky onto another stays bound when either moves, and goes when one is deleted", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  for (const text of ["Cause", "Effect"]) {
    await board(a).press("n");
    await a.locator("textarea.editor").fill(text);
    await a.locator("textarea.editor").press("Enter");
  }
  // Put them side by side with room between.
  await board(a).press("Control+a");
  await (await selectionTool(a, "wb-align-top")).click();
  await board(a).press("Escape");
  const notes = a.locator("g.sticky");
  const second = (await notes.last().boundingBox())!;
  await page.mouse.move(
    second.x + second.width / 2,
    second.y + second.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    second.x + second.width / 2 + 260,
    second.y + second.height / 2 + 40,
    { steps: 5 }
  );
  await page.mouse.up();
  const [p1, p2] = [
    (await notes.first().boundingBox())!,
    (await notes.last().boundingBox())!,
  ];
  await board(a).press("a");
  await page.mouse.move(p1.x + p1.width / 2, p1.y + p1.height / 2);
  await expect(a.locator("circle.anchor")).toHaveCount(4);
  await page.mouse.down();
  await page.mouse.move(p2.x + p2.width / 2, p2.y + p2.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  const arrows = () =>
    page.evaluate(
      () =>
        Object.values(window.server.elements).filter(
          (e) => e.type === "arrow"
        ) as { from?: string; to?: string }[]
    );
  await expect
    .poll(async () => (await arrows()).map((x) => !!x.from && !!x.to))
    .toEqual([true]);

  // Bob sees the arrow follow while Ana drags the second sticky down.
  const line = b.locator("svg.canvas line").first();
  const y0 = Number(await line.getAttribute("y2"));
  await board(a).press("v");
  await page.mouse.move(p2.x + p2.width / 2, p2.y + p2.height / 2);
  await page.mouse.down();
  await page.mouse.move(p2.x + p2.width / 2, p2.y + p2.height / 2 + 150, {
    steps: 5,
  });
  await expect
    .poll(async () => Number(await line.getAttribute("y2")))
    .toBeGreaterThan(y0 + 20);
  await page.mouse.up();

  await board(a).press("Delete");
  await expect.poll(async () => (await arrows()).length).toBe(0);
  await board(a).press("Control+z");
  await expect.poll(async () => (await arrows()).length).toBe(1);
});

test("copy and paste, a pasted image, a group that selects as one, and a lock that holds", async ({
  page,
}) => {
  const [a, b] = await open(page, [ana, bob]);
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Copy me");
  await a.locator("textarea.editor").press("Enter");
  const stickies = () =>
    page.evaluate(() =>
      Object.entries(window.server.elements)
        .filter(([, e]) => e.type === "sticky")
        .map(([id, e]) => ({
          id,
          ...(e as {
            x: number;
            y: number;
            group?: string;
            locked?: boolean;
            text: string;
          }),
        }))
    );
  await board(a).press("ControlOrMeta+c");
  await board(a).press("ControlOrMeta+v");
  await expect
    .poll(async () => (await stickies()).map((s) => s.text))
    .toEqual(["Copy me", "Copy me"]);
  await expect(b.locator("g.sticky")).toHaveCount(2);

  // A screenshot on the clipboard becomes an image for everyone.
  const anaFrame = await (await page
    .locator("#ana")
    .elementHandle())!.contentFrame();
  await anaFrame!.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 1200;
    const g = c.getContext("2d")!;
    g.fillStyle = "#2563eb";
    g.fillRect(0, 0, 2400, 1200);
    const blob = await new Promise<Blob>((ok) =>
      c.toBlob((b) => ok(b!), "image/png")
    );
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "shot.png", { type: "image/png" }));
    document.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      })
    );
  });
  await expect(b.locator("svg.canvas image")).toHaveCount(1);
  const img = await page.evaluate(
    () =>
      Object.values(window.server.elements).find((e) => e.type === "image") as {
        image: string;
        w: number;
        h: number;
      }
  );
  expect(img).toMatchObject({ w: 480, h: 240 });
  expect(await page.evaluate((id) => id in window.IMAGES, img.image)).toBe(true);

  // Group the two stickies: a click on one selects both.
  await board(a).press("Escape");
  await board(a).press("Control+a");
  await board(a).press("ControlOrMeta+g");
  await expect
    .poll(async () => new Set((await stickies()).map((s) => s.group)).size)
    .toBe(1);
  await expect.poll(async () => (await stickies())[0].group).toBeTruthy();
  await board(a).press("Escape");
  const first = (await a.locator("g.sticky").first().boundingBox())!;
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  // Ctrl+A took the image too: the group is three.
  await expect(a.locator("rect.selection:not(.group)")).toHaveCount(3);

  // Lock them: a drag and Delete do nothing until unlocked.
  await a.locator('[data-test="wb-lock"]').click();
  await expect
    .poll(async () => (await stickies()).every((s) => s.locked))
    .toBe(true);
  const before = await stickies();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    first.x + first.width / 2 + 100,
    first.y + first.height / 2 + 100,
    { steps: 4 }
  );
  await page.mouse.up();
  await board(a).press("Delete");
  expect((await stickies()).map((s) => [s.x, s.y])).toEqual(
    before.map((s) => [s.x, s.y])
  );
  await expect(a.locator(".handle")).toHaveCount(0);
  await a.locator('[data-test="wb-lock"]').click();
  await expect
    .poll(async () => (await stickies()).some((s) => s.locked))
    .toBe(false);
});

test("hover outlines what a drag would move, the editor sits on its element at any zoom, and a text grows as typed", async ({
  page,
}) => {
  const [a] = await open(page, [ana]);
  await board(a).focus();
  await board(a).press("n");
  await a.locator("textarea.editor").fill("Hover me");
  await a.locator("textarea.editor").press("Enter");
  await board(a).press("Escape");
  const note = a.locator("g.sticky").first();
  const nb = (await note.boundingBox())!;
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
  await expect(a.locator("rect.hover-outline")).toHaveCount(1);
  await expect(board(a)).toHaveClass(/over-el/);

  // The starting zoom, then the board's limits: 400% and 10%.
  for (const [key, presses, label] of [
    ["=", 0, null],
    ["=", 20, "400%"],
    ["-", 40, "10%"],
  ] as const) {
    for (let i = 0; i < presses; i++) await board(a).press(key);
    if (label) await expect(a.locator("button.zoom")).toHaveText(label);
    const box = (await a.locator("g.sticky rect").nth(1).boundingBox())!;
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    const ed = (await a.locator("textarea.editor").boundingBox())!;
    for (const k of ["x", "y", "width", "height"] as const)
      expect(Math.abs(ed[k] - box[k])).toBeLessThanOrEqual(2);
    await a.locator("textarea.editor").press("Escape");
  }

  await board(a).press("t");
  await expect(a.getByRole("button", { name: "Text (T)" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  const c = (await board(a).boundingBox())!;
  await page.mouse.click(c.x + 160, c.y + c.height - 100);
  const ed = a.locator("textarea.editor");
  await ed.fill("Short");
  const w1 = (await ed.boundingBox())!.width;
  await ed.fill("Short, then a good deal longer than before");
  await expect
    .poll(async () => (await ed.boundingBox())!.width)
    .toBeGreaterThan(w1);
});

test("as in draw.io, a shape or sticky just made is selected and the tool goes back to Select; the pen stays on", async ({
  page,
}) => {
  const [a] = await open(page, [ana]);
  const selectTool = a.getByRole("button", { name: "Select and move (V)" });
  await board(a).focus();
  await board(a).press("s");
  const c = (await board(a).boundingBox())!;
  await page.mouse.move(c.x + 420, c.y + 200);
  await page.mouse.down();
  await page.mouse.move(c.x + 540, c.y + 280, { steps: 4 });
  await page.mouse.up();
  await expect(selectTool).toHaveAttribute("aria-pressed", "true");
  await expect(a.locator('[data-test="wb-selection-toolbar"]')).toBeVisible();
  await expect(a.locator(".handle.h-se")).toHaveCount(1);

  await board(a).press("p");
  for (const y of [350, 400]) {
    await page.mouse.move(c.x + 200, c.y + y);
    await page.mouse.down();
    await page.mouse.move(c.x + 300, c.y + y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(a.getByRole("button", { name: /^Pen/ })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Object.values(window.server.elements).filter(
            (e) => e.type === "stroke"
          ).length
      )
    )
    .toBe(2);
});

const inside = (
  part: { x: number; y: number; width: number; height: number },
  frame: { x: number; y: number; width: number; height: number }
) =>
  part.x >= frame.x &&
  part.y >= frame.y &&
  part.x + part.width <= frame.x + frame.width &&
  part.y + part.height <= frame.y + frame.height;

test("on a phone the first advice is for a finger, whole in French", async ({
  page,
}) => {
  const [en, fr, wide] = await open(page, [
    { ...ana, width: 390 },
    { ...bob, width: 390, locale: "fr" },
    { ...ana, id: "wide", width: 1280 },
  ]);
  await expect(en.locator(".hint")).toContainText("two fingers");
  await expect(en.locator(".hint")).not.toContainText("Press N");
  await expect(fr.locator(".hint")).toContainText("deux doigts");
  await expect(wide.locator(".hint")).toContainText("Press N");
  const hint = (await fr.locator(".hint").boundingBox())!;
  expect(inside(hint, (await page.locator("#bob").boundingBox())!)).toBe(true);
});

for (const width of [390, 1280])
  test(`Shapes opens its nine shapes in sight, with their names, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 820 });
    const [a] = await open(page, [
      { ...ana, width, height: 800, locale: "fr" },
    ]);
    const frame = (await page.locator("#ana").boundingBox())!;
    const button = a.getByRole("button", { name: "Formes (S)" });
    await button.click();
    const panel = a.locator('[data-test="wb-shapes"]');
    const general = panel.locator('[data-test="wb-set-general"]');
    await expect(general.getByRole("button")).toHaveCount(9);
    await expect(
      panel.getByRole("button", { name: "Rectangle arrondi" })
    ).toBeVisible();
    for (const s of await general.getByRole("button").all()) {
      const box = (await s.boundingBox())!;
      expect(inside(box, frame)).toBe(true);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(await s.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
        true
      );
    }
    const p = (await panel.boundingBox())!,
      b = (await button.boundingBox())!;
    if (width === 390) expect(p.y + p.height).toBeLessThanOrEqual(b.y);
    else expect(p.x).toBeGreaterThanOrEqual(b.x + b.width);

    const swatch = (await a.locator(".toolbar .swatch").first().boundingBox())!;
    expect(swatch.width).toBeCloseTo(swatch.height, 0);

    await button.press("Escape");
    await expect(panel).toHaveCount(0);
    await button.click();
    await panel.getByRole("button", { name: "Étoile" }).click();
    await expect(panel).toHaveCount(0);
  });

for (const width of [390, 768, 1280])
  test(`every tool of a selection is in sight or under More at ${width} px, wherever the shape is`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 820 });
    const [a] = await open(page, [
      { ...ana, width, height: 800, locale: "fr" },
    ]);
    const frame = (await page.locator("#ana").boundingBox())!;
    const bar = a.locator('[data-test="wb-selection-toolbar"]');
    const phone = width < 640;
    for (const [fx, fy] of [
      [phone ? 0.05 : 0.1, 0.15],
      [0.5, 0.4],
      [0.75, 0.7],
    ]) {
      await board(a).focus();
      await board(a).press("s");
      await a.locator('[data-test="wb-shape-diamond"]').click();
      const x = frame.x + width * fx,
        y = frame.y + 800 * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 70, y + 50, { steps: 3 });
      await page.mouse.up();
      await expect(bar).toBeVisible();
      await expect
        .poll(async () => inside((await bar.boundingBox())!, frame))
        .toBe(true);
      const more = bar.locator('[data-test="wb-more"]');
      if (phone) await expect(more).toBeVisible();
      if (await more.isVisible()) await more.click();
      for (const name of [
        "Remplissage",
        "Pointillés",
        "Taille du texte XL",
        "Aligner à droite",
        "Premier plan",
        "Arrière-plan",
        "Supprimer",
        "Verrouiller",
      ]) {
        const box = (await bar
          .getByRole("button", { name, exact: true })
          .boundingBox())!;
        expect(inside(box, frame), `${name} at ${fx}, ${fy}`).toBe(true);
      }
      if (await more.isVisible()) {
        await more.press("Escape");
        await expect(a.locator('[data-test="wb-more-panel"]')).toHaveCount(0);
        await expect(bar).toBeVisible();
      }
      await bar.locator('[data-test="wb-delete"]').click();
    }
  });
