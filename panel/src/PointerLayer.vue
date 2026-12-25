<template>
  <div class="cursors" aria-hidden="true">
    <template v-for="p in others" :key="p.connId">
      <div
        v-if="p.cursor"
        class="cursor"
        :class="{ idle: now - p.seen > 3000 }"
        :style="at(p.cursor)"
      >
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M1 1l5 14 2-6 6-2z" :fill="p.color" stroke="#fff" />
        </svg>
        <span :style="{ background: p.color }">{{ p.name }}</span>
      </div>
      <div
        v-if="p.laser && now - p.seen < 1500"
        class="laser-dot"
        :style="at(p.laser)"
      />
    </template>
    <div
      v-if="mine && now - mine.at < 1500"
      class="laser-dot"
      :style="at([mine.x, mine.y])"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { View } from "./board";

/** Other people's pointers and laser dots, in screen space so they keep their
 * size. Its own clock fades them, so the board never re-renders for it
 *. */
export interface Other {
  connId: string;
  userId: string;
  name: string;
  color: string;
  seen: number;
  cursor?: [number, number];
  laser?: [number, number];
}

const props = defineProps<{
  others: Other[];
  view: View;
  mine: { x: number; y: number; at: number } | null;
}>();
const now = ref(Date.now());
let clock: ReturnType<typeof setInterval> | undefined;
const at = ([x, y]: [number, number]) => ({
  transform: `translate(${x * props.view.zoom + props.view.tx}px, ${y * props.view.zoom + props.view.ty}px)`,
});
onMounted(() => (clock = setInterval(() => (now.value = Date.now()), 500)));
onBeforeUnmount(() => clearInterval(clock));
</script>
