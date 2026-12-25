import { describe, expect, it } from "vitest";
import {
  bounds,
  goesThrough,
  labelBox,
  overlaps,
  resolveArrows,
  route,
  type Arrow,
  type El,
} from "../panel/src/board";
import {
  GraphTooLarge,
  MAX_LINKS,
  MAX_NODES,
  MAX_WORDS,
  checkSize,
  elementsOf,
  sound,
  type Graph,
} from "../panel/src/graph";
import { NotRead, mermaidKind, plain, readMermaid } from "../panel/src/mermaid";

/** A graph in one line each: its shapes, then its arrows. */
const said = (source: string) => {
  const g = readMermaid(source);
  const text = (id: string) => g.nodes.find((n) => n.id === id)!.text;
  return [
    ...g.nodes.map((n) => `${n.shape} ${n.text}`),
    ...g.links.map(
      (l) =>
        `${text(l.from)} ${l.start ?? ""}${l.dash ? "-." : "--"}${l.text ? `|${l.text}|` : ""}${l.end ?? "arrow"} ${text(l.to)}`
    ),
  ];
};
const drawn = (g: Graph) => {
  let n = 0;
  return elementsOf(g, 0, 0, (p) => `${p}-${n++}`, "u");
};

describe("a flowchart", () => {
  it("gives its shapes, texts and arrows", () => {
    expect(
      said(`flowchart LR
        %% how an order goes
        A([Start]) --> B["Read the <b>order</b><br/>twice"]
        B --> C{In stock?}
        C -->|yes| D[(Stock)]
        C -- "no; ask" --> E(Order it)
        D & E -.-> F((End))
        F -. again .-> A
        D <--> E
        E --- F
        style A fill:#f00
        class B big`)
    ).toEqual([
      "ellipse Start",
      "rect Read the order\ntwice",
      "diamond In stock?",
      "cylinder Stock",
      "rounded Order it",
      "ellipse End",
      "Start --arrow Read the order\ntwice",
      "Read the order\ntwice --arrow In stock?",
      "In stock? --|yes|arrow Stock",
      "In stock? --|no; ask|arrow Order it",
      "Stock -.arrow End",
      "Order it -.arrow End",
      "End -.|again|arrow Start",
      "Stock arrow--arrow Order it",
      "Order it --none End",
    ]);
  });

  it("goes the way it says, on one line too", () => {
    expect(readMermaid("graph TD; A-->B; B-->C").direction).toBe("bottom");
    expect(readMermaid("graph TD; A-->B; B-->C").links).toHaveLength(2);
    expect(readMermaid("flowchart RL\nA-->B").direction).toBe("left");
  });

  it("puts a group in a section, around its shapes; an arrow to it goes to its first", () => {
    const g = readMermaid(`flowchart LR
      U[Person] --> shop
      subgraph shop [The shop]
        S[Seller]
        subgraph back["Behind"]
          P[Packer]
        end
      end
      S --> P`);
    expect(g.links.map((l) => [l.from, l.to])).toEqual([
      ["U", "S"],
      ["S", "P"],
    ]);
    const els = drawn(g);
    const box = (name: string) =>
      bounds(
        els.find(
          ({ el }) =>
            (el as { title?: string }).title === name ||
            (el as { text?: string }).text === name
        )!.el
      );
    expect(overlaps(box("The shop"), box("Behind"))).toBe(true);
    expect(overlaps(box("Behind"), box("Packer"))).toBe(true);
    expect(overlaps(box("Behind"), box("Seller"))).toBe(false);
    expect(overlaps(box("The shop"), box("Person"))).toBe(false);
  });

  it("is not guessed when a line is not understood", () => {
    expect(() => readMermaid("flowchart LR\nA --> ")).toThrow(NotRead);
    expect(() => readMermaid("flowchart LR\nA ?? B")).toThrow(NotRead);
  });
});

it("a sequence is read with who, what and in which order", () => {
  const source = `sequenceDiagram
    autonumber
    actor A as Ana
    participant S as Shop
    A->>S: One order
    alt paid
      S-->>A: Thanks
    else
      S--xA: No
    end
    Note over S: Packs it
    S->>S: Checks`;
  expect(said(source)).toEqual([
    "ellipse Ana",
    "rounded Shop",
    "Ana --|One order|arrow Shop",
    "Shop -.|Thanks|arrow Ana",
    "Shop -.|No|dot Ana",
    "Shop --|Packs it|none Shop",
    "Shop --|Checks|arrow Shop",
  ]);
  const messages = drawn(readMermaid(source))
    .map(({ el }) => el)
    .filter((el) => el.type === "arrow" && el.text);
  const ys = messages.map((m) => m.y);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
});

it("a mind map and a timeline are read", () => {
  expect(
    said(`mindmap
  root((Garden))
    Trees
      Apple
    ::icon(fa fa-leaf)
    [Flowers]`)
  ).toEqual([
    "ellipse Garden",
    "rounded Trees",
    "rounded Apple",
    "rect Flowers",
    "Garden --none Trees",
    "Trees --none Apple",
    "Garden --none Flowers",
  ]);
  expect(
    said(`timeline
    title Our year
    2025 : Opened : First client
    2026 : Moved`)
  ).toEqual([
    "rounded 2025",
    "rect Opened",
    "rect First client",
    "rounded 2026",
    "rect Moved",
    "2025 --none Opened",
    "Opened --none First client",
    "2025 --arrow 2026",
    "2026 --none Moved",
  ]);
});

it("only Mermaid is taken for Mermaid", () => {
  expect(mermaidKind("```mermaid\nflowchart LR\nA-->B\n```")).toBe("flowchart");
  expect(mermaidKind("---\ntitle: x\n---\nflowchart LR\nA-->B")).toBe("flowchart");
  expect(mermaidKind("erDiagram\nA ||--o{ B : has")).toBe("erDiagram");
  for (const text of [
    "graph of last year, to discuss",
    "timeline for the launch",
    "Buy milk",
    "pieces of the plan",
    "",
  ])
    expect(mermaidKind(text), text).toBeUndefined();
});

it("a label loses its marks, not its words", () => {
  expect(plain('"#quot;A#quot; &amp; **B** #35;1"')).toBe('"A" & B #1');
});

describe("limits", () => {
  const graph = (nodes: number, links: number, words = 1): Graph => ({
    nodes: Array.from({ length: nodes }, (_, i) => ({
      id: `${i}`,
      text: "é".repeat(words),
    })),
    links: Array.from({ length: links }, (_, i) => ({
      from: `${i % nodes}`,
      to: `${(i + 1) % nodes}`,
    })),
  });

  it("takes a diagram at each limit, and says what is over", () => {
    checkSize(graph(MAX_NODES, MAX_LINKS, MAX_WORDS));
    for (const [g, what, size, limit] of [
      [graph(MAX_NODES + 1, 1), "nodes", 201, 200],
      [graph(2, MAX_LINKS + 1), "links", 401, 400],
      [graph(2, 1, MAX_WORDS + 1), "text", 201, 200],
    ] as const) {
      let error: unknown;
      try {
        elementsOf(g, 0, 0, (p) => p, "");
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(GraphTooLarge);
      expect(error).toMatchObject({ what, size, limit });
    }
  });

  it("leaves out what an agent got wrong", () => {
    const g = sound({
      nodes: [
        { id: "a", text: "A" },
        { id: "a", text: "A again" },
      ],
      links: [
        { from: "a", to: "gone" },
        { from: "a", to: "a" },
      ],
    });
    expect(g.nodes).toEqual([{ id: "a", text: "A again" }]);
    expect(g.links).toHaveLength(1);
    expect(drawn(g)).toHaveLength(1);
  });
});

describe("the way of an arrow", () => {
  it("goes round what is between its two shapes", () => {
    const els = resolveArrows(
      drawn(
        readMermaid(
          "flowchart LR\nA([Order]) --> B{In stock?}\nB -- yes --> C[Pack]\nB -- no --> D[Order from the supplier]\nD --> C"
        )
      ).map(({ id, el }) => ({ ...el, id }) as El)
    );
    const shapes = els.filter((e) => e.type === "shape");
    const arrows = els.filter((e): e is Arrow => e.type === "arrow");
    expect(arrows).toHaveLength(4);
    for (const a of arrows)
      expect(
        goesThrough(
          a,
          shapes.filter((e) => e.id !== a.from && e.id !== a.to).map(bounds)
        ),
        a.text
      ).toBe(0);
  });

  it("goes out and back on one side, its label on the far part", () => {
    const a = {
      type: "arrow",
      x: 100,
      y: 100,
      points: [0, 0, 300, 20],
      line: "elbow",
      fromSide: "bottom",
      toSide: "bottom",
      text: "yes",
    } as unknown as Arrow;
    expect(route(a)).toEqual([
      [100, 100],
      [100, 160],
      [400, 160],
      [400, 120],
    ]);
    const label = labelBox(a);
    expect([label.x + label.w / 2, label.y + label.h / 2]).toEqual([250, 160]);
    expect(route({ ...a, fromSide: "left", toSide: "left" })[1]).toEqual([60, 100]);
    expect(goesThrough(a, [{ x: 200, y: 90, w: 50, h: 40 }])).toBe(0);
    expect(goesThrough(a, [{ x: 200, y: 150, w: 50, h: 40 }])).toBe(1);
  });
});
