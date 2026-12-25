<template>
  <div
    ref="bar"
    class="seltools"
    role="toolbar"
    :aria-label="w.selection"
    :style="style"
    data-test="wb-selection-toolbar"
    @pointerdown.stop
  >
    <button
      type="button"
      class="tool"
      :class="{ on: locked }"
      :aria-pressed="locked"
      :title="locked ? w.style.unlock : w.style.lock"
      :aria-label="locked ? w.style.unlock : w.style.lock"
      data-test="wb-lock"
      @click="emit('lock')"
    >
      <span v-html="locked ? ICONS.lock : ICONS.unlock" />
    </button>
    <SelectionSegment
      v-for="s in shown"
      :key="s"
      :name="s"
      :elements="elements"
      :w="w"
      v-on="forward"
    />
    <slot />
    <button
      v-if="hidden.length"
      ref="moreButton"
      type="button"
      class="tool"
      :class="{ on: moreOpen }"
      :title="w.more"
      :aria-label="w.more"
      :aria-expanded="moreOpen"
      data-test="wb-more"
      @click="moreOpen = !moreOpen"
      @keydown.esc="closeMore"
    >
      <span v-html="ICONS.more" />
    </button>
    <button
      v-if="!locked"
      type="button"
      class="tool danger"
      :title="w.style.delete"
      :aria-label="w.style.delete"
      data-test="wb-delete"
      @click="emit('remove')"
    >
      <span v-html="ICONS.trash" />
    </button>
    <div
      v-if="moreOpen && hidden.length"
      class="more"
      :class="{ up: !at || at.y > board.h / 2 }"
      role="group"
      :aria-label="w.more"
      data-test="wb-more-panel"
      @keydown.esc="closeMore"
    >
      <SelectionSegment
        v-for="s in hidden"
        :key="s"
        :name="s"
        :elements="elements"
        :w="w"
        v-on="forward"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { commonStyle, type El } from "./board";
import { ICONS } from "./icons";
import type { words } from "./i18n";
import SelectionSegment from "./SelectionSegment.vue";

/** What a selection can change in one click: only the controls
 * every selected type takes. What does not fit goes under More. */
const props = defineProps<{
  elements: El[];
  /** The middle of its top edge, in screen pixels; null: at the bottom, on a phone. */
  at: { x: number; y: number } | null;
  board: { w: number; h: number };
  w: ReturnType<typeof words>;
  /** A button of the board's own that comes later than the others. */
  more?: boolean;
}>();
const emit = defineEmits<{
  patch: [fields: Record<string, unknown>];
  order: [where: "front" | "back"];
  remove: [];
  layout: [kind: "align" | "distribute", how: string];
  lock: [];
}>();
const forward = {
  patch: (f: Record<string, unknown>) => emit("patch", f),
  order: (o: "front" | "back") => emit("order", o),
  layout: (k: "align" | "distribute", how: string) => emit("layout", k, how),
};

/** Any of the selection locked: only Unlock is offered. */
const locked = computed(() => props.elements.some((e) => e.locked));
const segments = computed(() => {
  if (locked.value) return [];
  const f = commonStyle(props.elements.map((e) => e.type)) as string[];
  const out: string[] = [];
  if (f.includes("color")) out.push("color");
  if (["fill", "width", "dash"].some((x) => f.includes(x))) out.push("line");
  if (f.includes("line")) out.push("arrow");
  if (f.includes("size")) out.push("size");
  if (f.includes("align")) out.push("align");
  if (props.elements.length >= 2) out.push("layout");
  return [...out, "order"];
});
/** The first to go under More, when the row is too long. */
const LEAVES = ["order", "align", "size", "line", "arrow", "layout", "color"];

const EDGE = 8;
/** The tools are on the left, except on a phone. */
const LEFT = 72;
const MORE = 48;
const bar = ref<HTMLElement | null>(null);
const moreButton = ref<HTMLButtonElement | null>(null);
const moreOpen = ref(false);
const width = ref(0);
const away = ref<string[]>([]);
const shown = computed(() =>
  segments.value.filter((s) => !away.value.includes(s))
);
const hidden = computed(() =>
  segments.value.filter((s) => away.value.includes(s))
);

function closeMore(e: Event) {
  if (!moreOpen.value) return;
  e.stopPropagation();
  moreOpen.value = false;
  moreButton.value?.focus();
}

/** Measured whole, before the browser paints, then cut to the room there is. */
async function arrange() {
  away.value = [];
  await nextTick();
  if (!bar.value) return;
  const room = props.board.w - EDGE - (props.at ? LEFT : EDGE);
  let need = bar.value.offsetWidth;
  if (need > room) {
    const wide = new Map(
      [...bar.value.querySelectorAll<HTMLElement>(":scope > .seg")].map((s) => [
        s.dataset.seg!,
        s.offsetWidth,
      ])
    );
    need += MORE;
    for (const s of LEAVES) {
      if (need <= room) break;
      if (!wide.has(s)) continue;
      need -= wide.get(s)!;
      away.value = [...away.value, s];
    }
    await nextTick();
  }
  width.value = bar.value?.offsetWidth ?? 0;
}
watch(
  () =>
    [
      segments.value.join(),
      props.elements.length,
      props.board.w,
      !props.at,
      props.more,
    ].join("|"),
  () => {
    moreOpen.value = false;
    void arrange();
  },
  { immediate: true, flush: "post" }
);

const style = computed(() => {
  if (!props.at) return { left: `${EDGE}px`, right: `${EDGE}px` };
  const x = Math.min(
    props.board.w - width.value - EDGE,
    props.at.x - width.value / 2
  );
  return { left: `${Math.max(LEFT, x)}px`, top: `${props.at.y}px` };
});
</script>
