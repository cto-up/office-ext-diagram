/** Reads what teams write in Mermaid as a graph: flowcharts, sequences, mind
 * maps and timelines. Colours, classes and links to pages are left out. */
import type { Head, ShapeKind, Side } from "./board";
import type { Graph, GraphLink, GraphNode } from "./graph";

export const READ_KINDS = ["flowchart", "sequenceDiagram", "mindmap", "timeline"];
const OTHER_KINDS =
  /^(classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|quadrantChart|requirementDiagram|C4\w+|xychart|block|sankey|packet|architecture|kanban|radar|treemap|zenuml|info)\b/;

export class NotRead extends Error {}

function lines(source: string): string[] {
  const text = source
    .replace(/\r\n?/g, "\n")
    .trim()
    .replace(/^```+\s*mermaid[^\n]*\n([\s\S]*?)\n?```+$/i, "$1")
    // Its settings, before the diagram.
    .replace(/^\s*---\n[\s\S]*?\n---\s*\n/, "")
    .replace(/%%\{[\s\S]*?\}%%/g, "");
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*%%.*$/, "").trimEnd())
    .filter((l) => l.trim());
}

/** The kind of Mermaid a text is, or undefined when it is another text. */
export function mermaidKind(source: string): string | undefined {
  const first = lines(source)[0]?.trim() ?? "";
  if (/^(flowchart|graph)(\s+(TB|TD|BT|RL|LR))?\s*;?$/.test(first))
    return "flowchart";
  if (/^(flowchart|graph)\s+(TB|TD|BT|RL|LR)\s*;/.test(first)) return "flowchart";
  if (/^sequenceDiagram$/.test(first)) return "sequenceDiagram";
  if (/^(mindmap|timeline)$/.test(first)) return first;
  return OTHER_KINDS.exec(first)?.[1];
}

export function readMermaid(source: string): Graph {
  const kind = mermaidKind(source);
  const ls = lines(source);
  switch (kind) {
    case "flowchart":
      return flowchart(ls);
    case "sequenceDiagram":
      return sequence(ls.slice(1));
    case "mindmap":
      return mindmap(ls.slice(1));
    case "timeline":
      return timeline(ls.slice(1));
  }
  throw new NotRead(kind);
}

const NAMED: Record<string, string> = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  nbsp: " ",
  apos: "'",
};
/** The words of a label: no quotes, tags or bold marks. */
export function plain(label: string): string {
  return label
    .trim()
    .replace(/^"([\s\S]*)"$/, "$1")
    .replace(/^`([\s\S]*)`$/, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/[#&](#?\w+);/g, (all, name: string) => {
      const code = Number(name.replace("#", ""));
      if (code > 0 && code < 0x110000) return String.fromCodePoint(code);
      return NAMED[name] ?? all;
    })
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .trim();
}

// ---- Flowchart ------------------------------------------------------------

/** The longest opening first. */
const BRACKETS: [open: string, close: string[], shape: ShapeKind][] = [
  ["(((", [")))"], "ellipse"],
  ["([", ["])"], "ellipse"],
  ["((", ["))"], "ellipse"],
  ["[[", ["]]"], "rect"],
  ["[(", [")]"], "cylinder"],
  ["{{", ["}}"], "rounded"],
  ["[/", ["/]", "\\]"], "rect"],
  ["[\\", ["\\]", "/]"], "rect"],
  ["[", ["]"], "rect"],
  ["(", [")"], "rounded"],
  ["{", ["}"], "diamond"],
  [">", ["]"], "callout"],
];
const SHAPE_NAMES: Record<string, ShapeKind> = {
  diam: "diamond",
  diamond: "diamond",
  decision: "diamond",
  question: "diamond",
  cyl: "cylinder",
  cylinder: "cylinder",
  database: "cylinder",
  db: "cylinder",
  circle: "ellipse",
  circ: "ellipse",
  stadium: "ellipse",
  terminal: "ellipse",
  pill: "ellipse",
  tri: "triangle",
  triangle: "triangle",
  cloud: "cloud",
  rounded: "rounded",
  event: "rounded",
};
const DIRECTIONS: Record<string, Side> = {
  LR: "right",
  RL: "left",
  TB: "bottom",
  TD: "bottom",
  BT: "top",
};
const NODE_ID = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_]|[.-](?=[\p{L}\p{N}_]))*/u;

function flowchart(ls: string[]): Graph {
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const groups: NonNullable<Graph["groups"]> = [];
  const inside: string[] = [];
  let direction: Side = "bottom";
  const [first, ...rest] = ls;
  const head = /^\s*(?:flowchart|graph)\s*(\w+)?\s*;?(.*)$/.exec(first)!;
  if (head[1]) direction = DIRECTIONS[head[1]] ?? direction;

  for (const line of [head[2], ...rest].flatMap(statements)) {
    const word = /^\w+/.exec(line)?.[0];
    if (
      /^(style|classDef|class|linkStyle|click|direction|accTitle|accDescr)\b/.test(
        line
      )
    )
      continue;
    if (word === "end" && line === "end") {
      inside.pop();
      continue;
    }
    if (word === "subgraph") {
      const said = line.slice("subgraph".length).trim();
      const m = /^([^[\]"]+?)\s*\[([\s\S]*)\]$/.exec(said);
      const id = m ? m[1].trim() : plain(said) || `group ${groups.length}`;
      groups.push({ id, text: plain(m ? m[2] : said), in: inside.at(-1) });
      inside.push(id);
      continue;
    }
    readChain(line);
  }
  toShapes();
  return { direction, line: "elbow", nodes: [...nodes.values()], links, groups };

  function readChain(line: string) {
    let rest = line;
    let before: string[] | undefined;
    let link: Omit<GraphLink, "from" | "to"> | null = null;
    while (rest) {
      const ids: string[] = [];
      for (;;) {
        const [id, after] = readNode(rest, line);
        ids.push(id);
        rest = after.trimStart();
        if (!rest.startsWith("&")) break;
        rest = rest.slice(1).trimStart();
      }
      if (before && link)
        for (const from of before) for (const to of ids) links.push({ from, to, ...link });
      if (!rest) return;
      const l = readLink(rest);
      if (!l) throw new NotRead(line);
      [link, rest] = [l.link, l.rest];
      before = ids;
    }
    throw new NotRead(line);
  }

  function readNode(text: string, line: string): [string, string] {
    const id = NODE_ID.exec(text)?.[0];
    if (!id) throw new NotRead(line);
    let rest = text.slice(id.length);
    const known = nodes.get(id);
    const n: GraphNode = known ?? { id, text: id, shape: "rect" };
    nodes.set(id, n);
    if (inside.length && !n.in) n.in = inside.at(-1);
    const data = /^@\{([^}]*)\}/.exec(rest);
    if (data) {
      const shape = /\bshape\s*:\s*"?([\w-]+)/.exec(data[1])?.[1];
      const label = /\blabel\s*:\s*("[^"]*"|[^,]+)/.exec(data[1])?.[1];
      if (shape) n.shape = SHAPE_NAMES[shape] ?? "rect";
      if (label) n.text = plain(label);
      rest = rest.slice(data[0].length);
    } else
      for (const [open, close, shape] of BRACKETS) {
        if (!rest.startsWith(open)) continue;
        const body = rest.slice(open.length);
        const end = closing(body, close);
        if (!end) continue;
        n.text = plain(body.slice(0, end.at));
        n.shape = shape;
        rest = body.slice(end.at + end.length);
        break;
      }
    return [id, rest.replace(/^:::[\w-]+/, "")];
  }

  /** An arrow to a group goes to its first shape; a group is no shape itself. */
  function toShapes() {
    for (const s of groups) {
      if (!nodes.has(s.id)) continue;
      const first = (id: string): string | undefined =>
        [...nodes.values()].find((n) => n.in === id && n.id !== id)?.id ??
        groups.filter((o) => o.in === id).map((o) => first(o.id)).find(Boolean);
      const to = first(s.id);
      if (!to) continue;
      nodes.delete(s.id);
      for (const l of links) {
        if (l.from === s.id) l.from = to;
        if (l.to === s.id) l.to = to;
      }
    }
  }
}

/** The first closing bracket out of quotes. */
function closing(body: string, close: string[]) {
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '"') quoted = !quoted;
    if (quoted) continue;
    const found = close.find((c) => body.startsWith(c, i));
    if (found) return { at: i, length: found.length };
  }
  return undefined;
}

/** A line's statements: a `;` between quotes or in `#quot;` ends none. */
function statements(line: string): string[] {
  const out = [""];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (line[i] === ";" && !quoted && !/[#&]\w+$/.test(line.slice(0, i)))
      out.push("");
    else out[out.length - 1] += line[i];
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

const HEADS: Record<string, Head> = { ">": "arrow", "<": "arrow", o: "dot", x: "dot" };
function readLink(text: string) {
  // --> --- -.-> -.- ==> === --o --x <-->, then |its text|.
  const dotted = /^([<ox])?-\.\s+("[^"]*"|[\s\S]+?)\s*\.-+([>ox])?/.exec(text);
  if (dotted)
    return {
      link: {
        text: plain(dotted[2]),
        dash: "dashed" as const,
        ...(dotted[1] ? { start: HEADS[dotted[1]] } : {}),
        end: dotted[3] ? HEADS[dotted[3]] : ("none" as Head),
      },
      rest: text.slice(dotted[0].length).trimStart(),
    };
  const whole = /^([<ox])?(-{2,}|-\.+-|={2,}|~{3,})([>ox](?![\p{L}\p{N}]*[[({])|>)?/u.exec(text);
  if (!whole) return undefined;
  const [all, start, body, end] = whole;
  let rest = text.slice(all.length);
  let label = "";
  let last = end;
  const dash = body.includes(".") ? "dashed" : "solid";
  const bar = /^\s*\|("[^"]*"|[^|]*)\|/.exec(rest);
  if (bar) {
    label = bar[1];
    rest = rest.slice(bar[0].length);
  } else if (!end && (body === "--" || body === "==")) {
    // -- its text -->
    const m = /^\s*("[^"]*"|[\s\S]+?)\s*(?:-{2,}|={2,})([>ox])?/.exec(rest);
    if (!m) return undefined;
    [label, last] = [m[1], m[2]];
    rest = rest.slice(m[0].length);
  }
  return {
    link: {
      ...(plain(label) ? { text: plain(label) } : {}),
      ...(dash === "dashed" ? { dash } : {}),
      ...(start ? { start: HEADS[start] } : {}),
      end: last ? HEADS[last] : ("none" as Head),
    } as Omit<GraphLink, "from" | "to">,
    rest: rest.trimStart(),
  };
}

// ---- Sequence -------------------------------------------------------------

const MESSAGE =
  /^(.+?)\s*(<<-->>|<<->>|-->>|->>|--x|-x|--\)|-\)|-->|->)\s*([+-]?)\s*([^:]+?)\s*(?::\s*([\s\S]*))?$/;
/** What frames messages, or styles them: the messages in it are read. */
const FRAMES =
  /^(autonumber|activate|deactivate|alt|else|opt|loop|par|and|critical|option|break|rect|end|box|create|destroy|title|accTitle|accDescr|links?)\b/;

function sequence(ls: string[]): Graph {
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const who = (id: string) => {
    if (!nodes.has(id)) nodes.set(id, { id, text: id, shape: "rounded" });
    return id;
  };
  for (const raw of ls) {
    const line = raw.trim().replace(/;$/, "");
    const p = /^(?:create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/.exec(line);
    if (p) {
      const id = p[2].replace(/@\{.*\}$/, "").trim();
      nodes.set(id, {
        id,
        text: plain(p[3] ?? id),
        shape: p[1] === "actor" ? "ellipse" : "rounded",
      });
      continue;
    }
    const note = /^note\s+(?:over|left of|right of)\s+([^:,]+)[^:]*:\s*(.+)$/i.exec(line);
    if (note) {
      const id = who(note[1].trim());
      links.push({ from: id, to: id, text: plain(note[2]), end: "none" });
      continue;
    }
    if (FRAMES.test(line)) continue;
    const m = MESSAGE.exec(line);
    if (!m) throw new NotRead(line);
    const [, from, how, , to, text] = m;
    links.push({
      from: who(from.trim()),
      to: who(to.trim()),
      ...(text ? { text: plain(text) } : {}),
      ...(how.includes("--") ? { dash: "dashed" as const } : {}),
      ...(how.startsWith("<<") ? { start: "arrow" as Head } : {}),
      end: how.endsWith("x") ? "dot" : /^--?>$/.test(how) ? "none" : "arrow",
    });
  }
  return { layout: "calls", nodes: [...nodes.values()], links };
}

// ---- Mind map, timeline ---------------------------------------------------

function mindmap(ls: string[]): Graph {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const above: { depth: number; id: string }[] = [];
  for (const line of ls) {
    const depth = /^\s*/.exec(line)![0].replace(/\t/g, "    ").length;
    const said = line.trim();
    if (/^(::icon|:::)/.test(said)) continue;
    let text = said,
      shape: ShapeKind = "rounded";
    const id = NODE_ID.exec(said)?.[0] ?? "";
    for (const [open, close, kind] of [
      ...BRACKETS,
      ["))", ["(("], "star"],
      [")", ["("], "cloud"],
    ] as typeof BRACKETS) {
      const body = said.slice(id.length);
      const end = close.find((c) => body.endsWith(c));
      if (!body.startsWith(open) || !end || open === ">") continue;
      text = body.slice(open.length, body.length - end.length);
      shape = kind;
      break;
    }
    const n = { id: `m${nodes.length}`, text: plain(text), shape };
    while (above.length && above.at(-1)!.depth >= depth) above.pop();
    const parent = above.at(-1);
    if (!parent && nodes.length) throw new NotRead(line);
    if (parent) links.push({ from: parent.id, to: n.id, end: "none" });
    above.push({ depth, id: n.id });
    nodes.push(n);
  }
  return { direction: "right", line: "curved", nodes, links };
}

function timeline(ls: string[]): Graph {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const groups: NonNullable<Graph["groups"]> = [];
  let last: string | undefined, period: string | undefined, above: string | undefined;
  for (const raw of ls) {
    const line = raw.trim();
    if (/^(accTitle|accDescr)\b/.test(line)) continue;
    const title = /^(title|section)\s+(.+)$/.exec(line);
    if (title) {
      if (title[1] === "section")
        groups.push({ id: `s${groups.length}`, text: plain(title[2]) });
      continue;
    }
    const [when, ...events] = line.split(/\s*:\s+/).map(plain);
    const add = (text: string, shape: ShapeKind) => {
      const id = `t${nodes.length}`;
      nodes.push({ id, text, shape, ...(groups.length ? { in: groups.at(-1)!.id } : {}) });
      return id;
    };
    if (when) {
      period = add(when, "rounded");
      if (last) links.push({ from: last, to: period });
      last = above = period;
    }
    if (!period) throw new NotRead(line);
    for (const e of events) {
      const id = add(e, "rect");
      links.push({ from: above!, to: id, end: "none" });
      above = id;
    }
  }
  return { direction: "right", line: "elbow", nodes, links, groups };
}
