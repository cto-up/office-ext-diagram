/** Showing the board frame by frame, and following whoever does. */
import { computed, onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { OfficeApp } from "office-app-sdk";
import type { Box, Frame, View } from "./board";

export interface Presenter {
  connId: string;
  name: string;
  /** The frame they show, while they present. */
  shows?: string;
}
type Step = Frame & { id: string };

const GLIDE_MS = 350;
/** Whoever opens the board meanwhile hears of it within this. */
const REPEAT_MS = 3_000;
/** The last word of a presentation is said until the others surely have it. */
const ENDED_MS = 1_000;
/** Room for the buttons under the frame. */
const BAR = 60;

export function usePresentation(o: {
  app: OfficeApp;
  frames: Ref<Step[]>;
  others: Ref<Presenter[]>;
  view: Ref<View>;
  size: { w: number; h: number };
  /** Not to be taken away from what they do. */
  busy: () => boolean;
}) {
  const { app, frames, others, view, size } = o;
  const mine = ref<string | null>(null);
  const followed = ref<string | null>(null);
  let ended = 0;
  let wasFull = false;
  let before: View | null = null;
  let repeat: ReturnType<typeof setInterval> | undefined;
  let glide = 0;

  /** Tells the others something; what they follow goes with everything said. */
  function say(data: Record<string, unknown>) {
    const p = mine.value
      ? { p: mine.value }
      : Date.now() < ended
        ? { p: null }
        : {};
    app.sendPresence({ ...data, ...p });
  }

  const presenter = computed(() =>
    others.value.find(
      (x) => x.shows && frames.value.some((f) => f.id === x.shows)
    )
  );
  const frame = computed(() => {
    const id =
      mine.value ??
      (presenter.value?.connId === followed.value
        ? presenter.value?.shows
        : undefined);
    return frames.value.find((f) => f.id === id);
  });
  const at = computed(() =>
    frames.value.findIndex((f) => f.id === frame.value?.id)
  );

  function placed(b: Box): View {
    const h = size.h - BAR;
    const zoom = Math.min(size.w / b.w, h / b.h) * 0.98;
    return {
      zoom,
      tx: (size.w - b.w * zoom) / 2 - b.x * zoom,
      ty: (h - b.h * zoom) / 2 - b.y * zoom,
    };
  }
  function moveTo(to: View, still: boolean) {
    cancelAnimationFrame(glide);
    const from = { ...view.value };
    if (still || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      view.value = to;
      return;
    }
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / GLIDE_MS);
      const k = 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * k;
      view.value = {
        zoom: mix(from.zoom, to.zoom),
        tx: mix(from.tx, to.tx),
        ty: mix(from.ty, to.ty),
      };
      if (t < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  let shown: string | undefined;
  watch(
    () => {
      const f = frame.value;
      return f && [f.id, f.x, f.y, f.w, f.h, size.w, size.h];
    },
    (now, was) => {
      if (String(now) === String(was)) return;
      if (!frame.value) {
        cancelAnimationFrame(glide);
        if (before) view.value = before;
        before = null;
        shown = undefined;
        return;
      }
      before ??= { ...view.value };
      moveTo(placed(frame.value), shown === frame.value.id);
      shown = frame.value.id;
    }
  );

  function start(id?: string) {
    const first = frames.value.find((f) => f.id === id) ?? frames.value[0];
    if (!first) return;
    mine.value = first.id;
    wasFull = app.full;
    if (!wasFull) app.setFull(true).catch(() => {}); // Then in its place.
    say({});
    clearInterval(repeat);
    repeat = setInterval(() => say({}), REPEAT_MS);
  }
  function go(by: number) {
    const next = frames.value[at.value + by];
    if (!mine.value || !next) return;
    mine.value = next.id;
    say({});
  }
  function goTo(i: number) {
    go(i - at.value);
  }
  function end() {
    if (!mine.value) return void (followed.value = null);
    mine.value = null;
    clearInterval(repeat);
    ended = Date.now() + ENDED_MS;
    say({});
    setTimeout(() => say({}), ENDED_MS / 2);
    if (!wasFull && app.full) app.setFull(false).catch(() => {});
  }
  app.onFull((on) => {
    if (!on && !wasFull) end();
  });

  // The frame on screen was deleted: the one that took its place, or the end.
  let last = 0;
  watch(at, (i) => {
    if (i >= 0) return void (last = i);
    if (!mine.value) return;
    const next = frames.value[Math.min(last, frames.value.length - 1)];
    if (next) mine.value = next.id;
    else end();
  });

  watch(
    () => presenter.value?.connId,
    (id) => {
      followed.value = null;
      if (id && app.context.surface === "meeting_panel" && !o.busy())
        followed.value = id;
    }
  );
  const follow = () => (followed.value = presenter.value?.connId ?? null);

  onBeforeUnmount(() => {
    clearInterval(repeat);
    cancelAnimationFrame(glide);
  });
  return { say, frame, at, mine, presenter, start, go, goTo, end, follow };
}
