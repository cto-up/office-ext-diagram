<template>
  <g :class="{ settle }">
    <g :transform="turned">
      <g v-if="el.type === 'section'" class="section">
        <rect
          :x="el.x"
          :y="el.y"
          :width="el.w"
          :height="el.h"
          rx="16"
          :fill="tint(el.color)"
          :stroke="el.color"
          stroke-opacity="0.35"
        />
        <text
          :x="el.x + 20"
          :y="el.y + 34"
          class="section-title"
          :fill="el.color"
        >
          {{ el.title }}
        </text>
      </g>
      <g v-else-if="el.type === 'frame'" class="frame">
        <rect :x="el.x" :y="el.y" :width="el.w" :height="el.h" rx="2" />
        <text :x="el.x" :y="el.y - 9">{{ el.name }}</text>
      </g>
      <path
        v-else-if="el.type === 'stroke'"
        :d="strokePath(el)"
        :fill="el.color"
        :opacity="(el.tool === 'highlighter' ? 0.35 : 1) * (el.opacity ?? 1)"
      />
      <rect
        v-else-if="el.type === 'rect'"
        :x="el.x"
        :y="el.y"
        :width="el.w"
        :height="el.h"
        rx="6"
        v-bind="line(el)"
        :fill="el.fill ? tint(el.color) : 'none'"
      />
      <ellipse
        v-else-if="el.type === 'ellipse'"
        :cx="el.x + el.w / 2"
        :cy="el.y + el.h / 2"
        :rx="el.w / 2"
        :ry="el.h / 2"
        v-bind="line(el)"
        :fill="el.fill ? tint(el.color) : 'none'"
      />
      <path
        v-else-if="el.type === 'shape'"
        :d="shapePath(el.kind, el.x, el.y, el.w, el.h)"
        v-bind="line(el)"
        :fill="el.fill ? tint(el.color) : 'none'"
        stroke-linejoin="round"
      />
      <g v-else-if="el.type === 'arrow'" v-bind="line(el)" fill="none">
        <path
          v-if="el.line && el.line !== 'straight'"
          :d="arrowPath(el)"
          stroke-linejoin="round"
        />
        <line
          v-else
          :x1="el.x + el.points[0]"
          :y1="el.y + el.points[1]"
          :x2="el.x + el.points[2]"
          :y2="el.y + el.points[3]"
        />
        <template v-for="end in ['start', 'end'] as const" :key="end">
          <polyline
            v-if="headOf(el, end) === 'arrow'"
            :points="arrowHead(el, end)"
            stroke-dasharray="none"
            stroke-linejoin="round"
          />
          <circle
            v-else-if="headOf(el, end) === 'dot'"
            :cx="tip(el, end)[0]"
            :cy="tip(el, end)[1]"
            :r="dotSize(el)"
            :fill="el.color"
            stroke="none"
          />
        </template>
      </g>
      <g v-else-if="el.type === 'sticky'" class="sticky">
        <rect
          :x="el.x + 3"
          :y="el.y + 5"
          :width="el.w"
          :height="el.h"
          rx="6"
          fill="rgba(0,0,0,.12)"
        />
        <rect
          :x="el.x"
          :y="el.y"
          :width="el.w"
          :height="el.h"
          rx="6"
          :fill="el.color"
        />
        <foreignObject :x="el.x" :y="el.y" :width="el.w" :height="el.h">
          <div
            class="sticky-text"
            :style="{
              fontSize: (el.size ?? stickyFont(el)) + 'px',
              textAlign: el.align ?? 'center',
              justifyContent: justify(el.align),
            }"
          >
            {{ editing ? "" : el.text }}
          </div>
        </foreignObject>
        <g v-if="dots > 0" class="dot-count">
          <circle :cx="el.x + el.w - 6" :cy="el.y + 6" r="16" />
          <text :x="el.x + el.w - 6" :y="el.y + 11" text-anchor="middle">{{
            dots
          }}</text>
        </g>
      </g>
      <foreignObject
        v-else-if="el.type === 'text'"
        :x="el.x"
        :y="el.y"
        :width="localBox(el).w + 8"
        :height="localBox(el).h + 8"
      >
        <div
          class="text-el"
          :style="{
            fontSize: el.size + 'px',
            color: el.color,
            textAlign: el.align ?? 'left',
            width: localBox(el).w + 'px',
          }"
        >
          {{ editing ? "" : el.text }}
        </div>
      </foreignObject>
      <image
        v-else-if="el.type === 'image' && href"
        :href="href"
        :x="el.x"
        :y="el.y"
        :width="el.w"
        :height="el.h"
        preserveAspectRatio="none"
        :opacity="el.opacity ?? 1"
        role="img"
        :aria-label="el.alt || w?.image.one"
      />
      <g v-else-if="el.type === 'image'" class="no-image">
        <rect :x="el.x" :y="el.y" :width="el.w" :height="el.h" rx="6" />
        <foreignObject
          v-if="href === null"
          :x="el.x"
          :y="el.y"
          :width="el.w"
          :height="el.h"
        >
          <div xmlns="http://www.w3.org/1999/xhtml" class="lost">
            {{ w?.image.gone }}
          </div>
        </foreignObject>
      </g>
      <circle
        v-else-if="el.type === 'dot'"
        :cx="el.x"
        :cy="el.y"
        r="10"
        :fill="el.color"
        stroke="#fff"
        stroke-width="2"
      />
      <!-- Text inside a shape, or an arrow's label -->
      <foreignObject
        v-if="inner"
        :x="inner.x"
        :y="inner.y"
        :width="inner.w"
        :height="inner.h"
      >
        <div
          class="shape-text"
          :class="{
            label: el.type === 'arrow',
            below: el.type === 'shape' && textBelow(el.kind),
          }"
          :style="innerStyle"
        >
          <span>{{ editing ? "" : innerText }}</span>
        </div>
      </foreignObject>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { textBelow } from "./shapes";
import {
  dashArray,
  labelBox,
  localBox,
  type Align,
  type Dash,
  type El,
} from "./board";
import {
  arrowHead,
  arrowPath,
  dotSize,
  headOf,
  tip,
  shapePath,
  stickyFont,
  strokePath,
  textBox,
  tint,
} from "./draw";
import type { Words } from "./i18n";
import { IMAGES } from "./images";

/** One element of the board, re-rendered only when its object changes
 *, in its own style. */
const props = withDefaults(
  defineProps<{
    el: El & { id: string };
    editing?: boolean;
    dots?: number;
    /** Just dropped: settles with a short ease. */
    settle?: boolean;
    w?: Words;
  }>(),
  {
    editing: false,
    dots: 0,
    settle: false,
  }
);

const images = inject(IMAGES);
/** Null: Office no longer has it. */
const href = computed(() => {
  if (props.el.type !== "image") return undefined;
  return props.el.image ? images?.urlOf(props.el.image) : props.el.src;
});

/** The element's rotation about its centre. */
const turned = computed(() => {
  const rot = (props.el as { rot?: number }).rot;
  if (!rot) return undefined;
  const b = localBox(props.el);
  return `rotate(${rot} ${b.x + b.w / 2} ${b.y + b.h / 2})`;
});

/** Where an element's typed text sits, if it has any. */
const inner = computed(() => {
  const el = props.el as El & { text?: string; kind?: string };
  if (!el.text) return null;
  if (el.type === "arrow") return labelBox(el);
  if (el.type === "rect" || el.type === "ellipse" || el.type === "shape")
    return textBox(
      el.type === "shape" ? (el.kind ?? "rect") : el.type,
      localBox(el)
    );
  return null;
});

const innerText = computed(() => (props.el as { text?: string }).text ?? "");
const innerStyle = computed(() => {
  const el = props.el as { size?: number; align?: Align };
  return { fontSize: (el.size ?? 18) + "px", textAlign: el.align ?? "center" };
});

const justify = (a?: Align) =>
  a === "left" ? "flex-start" : a === "right" ? "flex-end" : "center";

/** A shape's or an arrow's line: colour, width, dash, opacity. */
function line(el: {
  color?: string;
  width?: number;
  dash?: Dash;
  opacity?: number;
}) {
  const width = el.width ?? 3;
  return {
    stroke: el.color,
    "stroke-width": width,
    "stroke-dasharray": dashArray(el.dash, width),
    "stroke-linecap": "round" as const,
    opacity: el.opacity ?? 1,
  };
}
</script>
