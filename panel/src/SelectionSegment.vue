<template>
  <div class="seg" :data-seg="name">
    <template v-if="name === 'color'">
      <button
        v-for="c in palette"
        :key="c"
        type="button"
        class="swatch small"
        :class="{ on: value('color') === c }"
        :style="{ background: c }"
        :aria-label="`${w.colour} ${c}`"
        :aria-pressed="value('color') === c"
        @click="emit('patch', { color: c })"
      />
    </template>
    <template v-else-if="name === 'line'">
      <button
        v-if="fields.includes('fill')"
        type="button"
        class="tool"
        :class="{ on: value('fill') === true }"
        :aria-pressed="value('fill') === true"
        :title="w.style.fill"
        :aria-label="w.style.fill"
        data-test="wb-style-fill"
        @click="emit('patch', { fill: value('fill') !== true })"
      >
        <span v-html="ICONS.fill" />
      </button>
      <template v-if="fields.includes('width')">
        <button
          v-for="n in [2, 4, 8]"
          :key="n"
          type="button"
          class="tool"
          :class="{ on: (value('width') ?? 3) === n }"
          :title="`${w.width} ${n}`"
          :aria-label="`${w.width} ${n}`"
          @click="emit('patch', { width: n })"
        >
          <span class="line-sample" :style="{ height: n + 'px' }" />
        </button>
      </template>
      <template v-if="fields.includes('dash')">
        <button
          v-for="d in DASHES"
          :key="d"
          type="button"
          class="tool"
          :class="{ on: (value('dash') ?? 'solid') === d }"
          :title="w.style[d]"
          :aria-label="w.style[d]"
          :data-test="`wb-style-${d}`"
          @click="emit('patch', { dash: d })"
        >
          <span class="dash-sample" :class="d" />
        </button>
      </template>
    </template>
    <template v-else-if="name === 'arrow'">
      <button
        v-for="l in LINES"
        :key="l"
        type="button"
        class="tool"
        :class="{ on: (value('line') ?? 'straight') === l }"
        :aria-pressed="(value('line') ?? 'straight') === l"
        :title="w.arrow[l]"
        :aria-label="w.arrow[l]"
        :data-test="`wb-line-${l}`"
        @click="emit('patch', { line: l })"
      >
        <span v-html="ICONS[`line_${l}`]" />
      </button>
      <button
        v-for="end in ENDS"
        :key="end"
        type="button"
        class="tool"
        :title="`${w.arrow[end]}: ${w.arrow.heads[head(end)]}`"
        :aria-label="`${w.arrow[end]}: ${w.arrow.heads[head(end)]}`"
        :data-test="`wb-${end}`"
        @click="emit('patch', { [end]: nextHead(end) })"
      >
        <span
          :style="end === 'start' ? { transform: 'scaleX(-1)' } : undefined"
          v-html="ICONS[`head_${head(end)}`]"
        />
      </button>
    </template>
    <template v-else-if="name === 'size'">
      <button
        v-for="(px, label) in SIZES"
        :key="label"
        type="button"
        class="tool"
        :class="{ on: value('size') === px }"
        :title="`${w.style.size} ${label}`"
        :aria-label="`${w.style.size} ${label}`"
        @click="emit('patch', { size: px })"
      >
        {{ label }}
      </button>
    </template>
    <template v-else-if="name === 'align'">
      <button
        v-for="a in ALIGNS"
        :key="a"
        type="button"
        class="tool"
        :class="{ on: value('align') === a }"
        :title="w.style[a]"
        :aria-label="w.style[a]"
        @click="emit('patch', { align: a })"
      >
        <span v-html="ICONS[`align_${a}`]" />
      </button>
    </template>
    <template v-else-if="name === 'layout'">
      <button
        v-for="a in ALIGN_BOXES"
        :key="a"
        type="button"
        class="tool"
        :title="w.layout[a]"
        :aria-label="w.layout[a]"
        :data-test="`wb-align-${a}`"
        @click="emit('layout', 'align', a)"
      >
        <span v-html="ICONS[`box_${a}`]" />
      </button>
      <template v-if="elements.length >= 3">
        <button
          v-for="axis in ['x', 'y'] as const"
          :key="axis"
          type="button"
          class="tool"
          :title="w.layout[axis]"
          :aria-label="w.layout[axis]"
          :data-test="`wb-distribute-${axis}`"
          @click="emit('layout', 'distribute', axis)"
        >
          <span v-html="ICONS[`spread_${axis}`]" />
        </button>
      </template>
    </template>
    <template v-else>
      <button
        type="button"
        class="tool"
        :title="w.style.front"
        :aria-label="w.style.front"
        data-test="wb-front"
        @click="emit('order', 'front')"
      >
        <span v-html="ICONS.front" />
      </button>
      <button
        type="button"
        class="tool"
        :title="w.style.back"
        :aria-label="w.style.back"
        data-test="wb-back"
        @click="emit('order', 'back')"
      >
        <span v-html="ICONS.back" />
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  INK_COLORS,
  STICKY_COLORS,
  commonStyle,
  type El,
  type Head,
  type StyleField,
} from "./board";
import { ICONS } from "./icons";
import type { words } from "./i18n";

/** One group of the selection toolbar: in its row, or under More. */
const props = defineProps<{
  name: string;
  elements: El[];
  w: ReturnType<typeof words>;
}>();
const emit = defineEmits<{
  patch: [fields: Record<string, unknown>];
  order: [where: "front" | "back"];
  layout: [kind: "align" | "distribute", how: string];
}>();

const ALIGN_BOXES = [
  "left",
  "center",
  "right",
  "top",
  "middle",
  "bottom",
] as const;
const LINES = ["straight", "elbow", "curved"] as const;
const ENDS = ["start", "end"] as const;
const HEADS: Head[] = ["none", "arrow", "dot"];
const DASHES = ["solid", "dashed", "dotted"] as const;
const ALIGNS = ["left", "center", "right"] as const;
const SIZES = { S: 16, M: 24, L: 36, XL: 48 } as const;

const fields = computed(() => commonStyle(props.elements.map((e) => e.type)));
const palette = computed(() =>
  props.elements.every((e) => e.type === "sticky") ? STICKY_COLORS : INK_COLORS
);
/** The value the selection shares for a field, if they all share one. */
function value(f: StyleField): unknown {
  const vals = props.elements.map((e) => (e as Record<string, unknown>)[f]);
  return vals.every((v) => v === vals[0]) ? vals[0] : undefined;
}
const head = (end: "start" | "end") =>
  (value(end) as Head | undefined) ?? (end === "end" ? "arrow" : "none");
/** Each click shows the next one. */
const nextHead = (end: "start" | "end") =>
  HEADS[(HEADS.indexOf(head(end)) + 1) % HEADS.length];
</script>
