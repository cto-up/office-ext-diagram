<template>
  <div
    ref="root"
    class="stage"
    role="dialog"
    :aria-modal="presenting"
    :aria-label="w.frames.present"
    tabindex="-1"
    data-test="wb-stage"
    @keydown.stop="key"
    @pointerdown="down"
    @pointermove="point"
    @pointerup="up"
    @pointercancel="from = null"
  >
    <div class="bar" @pointerdown.stop @pointerup.stop>
      <template v-if="presenting">
        <button
          type="button"
          class="tool"
          :title="w.frames.previous"
          :aria-label="w.frames.previous"
          :disabled="at === 0"
          data-test="wb-previous"
          @click="emit('go', -1)"
        >
          <span v-html="ICONS.previous" />
        </button>
        <p role="status">
          <span class="count">{{ at + 1 }} / {{ count }}</span> {{ name }}
        </p>
        <button
          type="button"
          class="tool"
          :title="w.frames.next"
          :aria-label="w.frames.next"
          :disabled="at === count - 1"
          data-test="wb-next"
          @click="emit('go', 1)"
        >
          <span v-html="ICONS.next" />
        </button>
        <button
          type="button"
          class="quiet"
          data-test="wb-end"
          @click="emit('end')"
        >
          {{ w.frames.end }}
        </button>
      </template>
      <template v-else>
        <p role="status">
          {{ fill(w.frames.presents, { name: presenter ?? "" }) }}
          <span class="count">{{ at + 1 }} / {{ count }}</span> {{ name }}
        </p>
        <button
          type="button"
          class="quiet"
          data-test="wb-stop-following"
          @click="emit('end')"
        >
          {{ w.frames.stopFollowing }}
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { fill, type Words } from "./i18n";
import { ICONS } from "./icons";

const props = defineProps<{
  w: Words;
  presenting: boolean;
  presenter?: string;
  at: number;
  count: number;
  name: string;
}>();
const emit = defineEmits<{
  go: [by: number];
  to: [at: number];
  end: [];
  laser: [x: number, y: number];
}>();
const root = ref<HTMLElement | null>(null);
// Who follows may be writing beside the board: only a page they are in takes the keys.
onMounted(() => {
  if (props.presenting || document.hasFocus()) root.value?.focus();
});

const BY: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  PageDown: 1,
  " ": 1,
  Enter: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageUp: -1,
};
function key(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    return emit("end");
  }
  const onButton = (e.target as HTMLElement).tagName === "BUTTON";
  if (!props.presenting || (onButton && [" ", "Enter"].includes(e.key))) return;
  const by = BY[e.key];
  if (by) emit("go", by);
  else if (e.key === "Home") emit("to", 0);
  else if (e.key === "End") emit("to", props.count - 1);
  else return;
  e.preventDefault();
}

/** A finger goes on by a swipe, a mouse points with the laser. */
const SWIPE = 40;
const from = ref<{ x: number; y: number } | null>(null);
function down(e: PointerEvent) {
  if (!props.presenting) return;
  from.value = { x: e.clientX, y: e.clientY };
  root.value?.setPointerCapture(e.pointerId);
  point(e);
}
function point(e: PointerEvent) {
  if (!from.value || e.pointerType === "touch") return;
  const r = root.value!.getBoundingClientRect();
  emit("laser", e.clientX - r.left, e.clientY - r.top);
}
function up(e: PointerEvent) {
  const f = from.value;
  from.value = null;
  if (!f || e.pointerType !== "touch") return;
  const by = e.clientX - f.x;
  if (Math.abs(by) > SWIPE && Math.abs(by) > Math.abs(e.clientY - f.y))
    emit("go", by < 0 ? 1 : -1);
}
</script>
