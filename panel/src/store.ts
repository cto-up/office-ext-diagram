/**
 * The board's elements as Vue sees them: one frozen object per
 * element, replaced when that element changes and never mutated, so a
 * component showing an element re-renders only when its own object changes.
 */
import { computed, ref, shallowRef, triggerRef } from "vue";
import type { OfficeApp } from "office-app-sdk";
import { byZ, type El, type Suggestion } from "./board";

export type Live = El & { id: string };

export function createStore(app: OfficeApp) {
  const map = shallowRef(new Map<string, Live>());
  const rev = ref(0);
  const freeze = (id: string, el: object) =>
    Object.freeze({ ...el, id }) as Live;

  /** load reads every element again: at start, and after a resync. */
  function load() {
    const m = new Map<string, Live>();
    for (const [id, el] of Object.entries(app.elements))
      m.set(id, freeze(id, el));
    map.value = m;
    rev.value++;
  }

  /** sync reads again only the elements of ids. */
  function sync(ids: Iterable<string>) {
    const m = map.value;
    for (const id of ids) {
      const el = app.elements[id];
      if (el) m.set(id, freeze(id, el));
      else m.delete(id);
    }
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

  load();
  return { map, list, suggestions, get, load, sync, rev };
}

export type Store = ReturnType<typeof createStore>;
