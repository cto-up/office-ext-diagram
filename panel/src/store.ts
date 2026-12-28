/**
 * The board's elements as Vue sees them: one frozen object per
 * element, replaced when that element changes and never mutated, so a
 * component showing an element re-renders only when its own object changes.
 */
import { computed, ref, shallowRef, triggerRef } from "vue";
import type { OfficeApp } from "office-ext-sdk";
import { byZ, type El, type Suggestion } from "./board";

export type Live = El & { id: string };

export function createStore(app: OfficeApp) {
  const map = shallowRef(new Map<string, Live>());
  const rev = ref(0);
  /** What each was made from: the SDK changes no element, it puts another. */
  let made: Record<string, object> = {};

  /** read makes again only the elements that are not the same object. */
  function read() {
    const m = map.value;
    const now = { ...app.elements };
    for (const id of m.keys()) if (!now[id]) m.delete(id);
    for (const [id, el] of Object.entries(now))
      if (made[id] !== el) m.set(id, Object.freeze({ ...el, id }) as Live);
    made = now;
    triggerRef(map);
    rev.value++;
  }

  /** Every element, bottom first. */
  const list = computed(() => {
    void rev.value;
    return [...map.value.values()]
      .filter((e) => (e.type as string) !== "suggestion")
      .sort(byZ);
  });
  /** What AI agents propose: not on the board until a person keeps it. */
  const suggestions = computed(() => {
    void rev.value;
    return [...map.value.values()].filter(
      (e): e is never => (e.type as string) === "suggestion"
    ) as unknown as (Suggestion & { id: string })[];
  });
  const get = (id: string) => map.value.get(id);

  read();
  return { map, list, suggestions, get, read, rev };
}

export type Store = ReturnType<typeof createStore>;
