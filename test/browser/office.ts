/**
 * What Office does for a board, for a page of tests: each frame is one person,
 * and a server in memory orders what they post, as Office's does.
 */
import {
  applyOps,
  type AppElement,
  type AppOp,
  type AppPerson,
} from "office-app-sdk";
import { appSrcdoc } from "office-app-sdk/frame";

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
    PEOPLE: (AppPerson & { id: string; canEdit: boolean; locale: string })[];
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
        locale: person.locale,
        theme: { dark: false, vars: {} },
        guest: false,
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
      // Office writes who made an element itself.
      for (const op of ops)
        if (op.op === "put" && "author" in op.element)
          op.element.author = person.userId;
      applyOps(server.elements, ops);
      server.version++;
      server.posts++;
      const { version } = server;
      for (const f of frames)
        send(f, "ops", { version, ops, userId: person.userId, clientId: person.id });
      return { version };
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

window.addEventListener("message", (e) => {
  const me = frames.find((f) => f.frame.contentWindow === e.source);
  const request = e.data as Request;
  if (!me || request?.v !== 1 || !request.method) return;
  const reply = (more: object) =>
    me.frame.contentWindow!.postMessage({ v: 1, id: request.id, ...more }, "*");
  try {
    reply({ result: answer(me, request) });
  } catch (error) {
    const { message } = error as Error;
    reply({ error: { code: message, message } });
  }
});
for (const { frame } of frames) frame.srcdoc = appSrcdoc(window.BUNDLE);
