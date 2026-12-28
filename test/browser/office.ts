/**
 * What Office does for a board, for a page of tests: each frame is one person,
 * and a server in memory orders what they post, as Office's does.
 */
import {
  applyOps,
  type AppElement,
  type AppOp,
  type AppPerson,
} from "office-ext-sdk";
import { appSrcdoc } from "office-ext-sdk/frame";

type Request = {
  v: 1;
  id: number;
  method: string;
  params?: unknown;
};

declare global {
  interface Window {
    BUNDLE: string;
    APP: {
      key: string;
      name: Record<string, string>;
      version: string;
      permissions: string[];
    };
    PEOPLE: (AppPerson & {
      id: string;
      canEdit: boolean;
      locale: string;
      guest?: boolean;
    })[];
    /** What Office keeps of each image; "gone" once it deleted it. */
    IMAGES: Record<string, { type: string; base64: string } | "gone">;
    /** Why Office takes no image, when it does not. */
    refuse?: string;
    ELEMENTS: Record<string, AppElement>;
    server: {
      version: number;
      // A test reads the fields of the type it looks for.
      elements: Record<string, any>;
      posts: number;
    };
    actions: { name: string; args: unknown; who: string }[];
    ACTION_ANSWER: unknown;
    /** The text of a page that the board is made of. */
    SOURCE?: { kind: "mermaid"; text: string };
    /** What the board's team keeps; null for a board of no team. */
    TEAM: { name: string; elements: Record<string, any>; version: number } | null;
  }
}

const server = { version: 0, elements: window.ELEMENTS, posts: 0 };
window.server = server;
window.actions = [];

const frames = window.PEOPLE.map((person) => ({
  person,
  frame: document.getElementById(person.id) as HTMLIFrameElement,
}));
type Seat = (typeof frames)[number];

const send = (to: Seat, event: string, data: unknown) =>
  setTimeout(() => to.frame.contentWindow!.postMessage({ v: 1, event, data }, "*"), 5);
const others = (me: Seat) => frames.filter((f) => f !== me);
const asPerson = ({ person: { id, userId, name, color } }: Seat) => ({
  connId: id,
  userId,
  name,
  color,
});

async function addImage({ person }: Seat, { type, data }: { type: string; data: ArrayBuffer }) {
  if (person.guest) throw new Error("not_available");
  if (window.refuse) throw new Error(window.refuse);
  const { width, height } = await createImageBitmap(new Blob([data], { type })).catch(() => {
    throw new Error("not_an_image");
  });
  const n = Object.keys(window.IMAGES).length;
  const id = `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  let text = "";
  for (const b of new Uint8Array(data)) text += String.fromCharCode(b);
  window.IMAGES[id] = { type, base64: btoa(text) };
  const k = Math.min(1, 1600 / Math.max(width, height));
  return { id, width: Math.round(width * k), height: Math.round(height * k) };
}

/** What was changed, in order: a text op is refused when its text changed
 * after the version it was written on. */
const changed: { version: number; op: AppOp }[] = [];
/** The version that somebody's last change of a text made: the next goes on
 * from it, unless that one was refused. */
const wrote = new Map<string, number>();
type TextOp = AppOp & { op: "text" };

/** As Office does: a text op becomes a patch with the whole text. */
function patchOf(op: AppOp): AppOp {
  if (op.op !== "text") return op;
  const was = String(server.elements[op.id]?.[op.field] ?? "");
  let at = 0;
  let text = "";
  for (const part of op.changes as (number | [number, ...string[]])[]) {
    const [units, ...lines] = typeof part === "number" ? [part] : part;
    text += typeof part === "number" ? was.slice(at, at + part) : lines.join("\n");
    at += units;
  }
  const { id, field, base, changes } = op;
  return { op: "patch", id, fields: { [field]: text }, base, changes };
}

function takeOps({ person }: Seat, given: AppOp[]) {
  const ops = given.map(patchOf);
  // Office writes who made an element itself.
  for (const op of ops)
    if (op.op === "put" && "author" in op.element)
      op.element.author = person.userId;
  applyOps(server.elements, ops);
  server.version++;
  server.posts++;
  const { version } = server;
  for (const op of ops) changed.push({ version, op });
  for (const f of frames)
    send(f, "ops", { version, ops, userId: person.userId, clientId: person.id });
  return { version };
}

function takeText(me: Seat, op: TextOp) {
  const key = `${me.person.id} ${op.id} ${op.field}`;
  const base = op.base ?? wrote.get(key) ?? -1;
  wrote.delete(key);
  const since = changed.some(
    (c) =>
      c.version > base &&
      c.op.id === op.id &&
      (c.op.op !== "patch" || op.field in c.op.fields)
  );
  if (base < 0 || since || !server.elements[op.id]) throw new Error("text_moved");
  const taken = takeOps(me, [op]);
  wrote.set(key, taken.version);
  return taken;
}

function answer(me: Seat, { method, params }: Request): unknown {
  const { person } = me;
  switch (method) {
    case "connect":
      me.frame.setAttribute("data-status", "ready");
      send(me, "people", others(me).map(asPerson));
      return {
        app: { ...window.APP, name: window.APP.name[person.locale.slice(0, 2)] },
        stateId: "board-1",
        me: { userId: person.userId, name: person.name, color: person.color },
        clientId: person.id,
        locale: person.locale,
        theme: { dark: false, vars: {} },
        guest: !!person.guest,
        surface: "meeting_panel",
        full: false,
        version: server.version,
        canEdit: person.canEdit,
        elements: server.elements,
        source: window.SOURCE,
      };
    case "apply": {
      if (!person.canEdit) throw new Error("app_read_only");
      const { ops } = params as { ops: AppOp[] };
      return ops[0]?.op === "text" ? takeText(me, ops[0]) : takeOps(me, ops);
    }
    case "addImage":
      return addImage(me, params as { type: string; data: ArrayBuffer });
    case "images": {
      const { ids } = params as { ids: string[] };
      if (ids.length > 20) throw new Error("field_invalid");
      return ids.map((id) => {
        const kept = window.IMAGES[id];
        if (!kept || kept === "gone") return { id, gone: true };
        const data = Uint8Array.from(atob(kept.base64), (c) => c.charCodeAt(0)).buffer;
        return { id, type: kept.type, data };
      });
    }
    case "team":
      if (!window.TEAM) throw new Error("app_no_team");
      return { ...window.TEAM, canEdit: person.canEdit };
    case "applyTeam": {
      const { ops } = params as { ops: AppOp[] };
      if (!window.TEAM || ops.length > 20) throw new Error("invalid_op");
      applyOps(window.TEAM.elements, ops);
      return { version: ++window.TEAM.version };
    }
    case "presence":
      for (const f of others(me))
        send(f, "presence", { ...asPerson(me), data: params });
      return true;
    case "editing": {
      const { element, caret } = params as { element: string | null; caret?: object };
      for (const f of others(me))
        send(f, "editing", { ...asPerson(me), element, ...caret });
      return true;
    }
    case "action":
      window.actions.push({
        ...(params as { name: string; args: unknown }),
        who: person.userId,
      });
      return window.ACTION_ANSWER;
    default:
      return true;
  }
}

window.addEventListener("message", async (e) => {
  const me = frames.find((f) => f.frame.contentWindow === e.source);
  const request = e.data as Request;
  if (!me || request?.v !== 1 || !request.method) return;
  const reply = (more: object) =>
    me.frame.contentWindow!.postMessage({ v: 1, id: request.id, ...more }, "*");
  try {
    reply({ result: await answer(me, request) });
  } catch (error) {
    const { message } = error as Error;
    reply({ error: { code: message, message, version: server.version } });
  }
});
for (const { frame } of frames) frame.srcdoc = appSrcdoc(window.BUNDLE);
