<template>
  <aside
    class="outline export"
    :aria-label="w.export.title"
    data-test="wb-export-panel"
  >
    <header>
      <strong>{{ w.export.title }}</strong>
      <button
        type="button"
        class="tool"
        :aria-label="w.close"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <fieldset>
      <legend>{{ w.export.as }}</legend>
      <div class="choices">
        <label v-for="f in FORMATS" :key="f">
          <input v-model="format" type="radio" name="wb-format" :value="f" />
          <span>{{ f.toUpperCase() }}</span>
        </label>
      </div>
      <p class="muted">{{ w.export.about[format] }}</p>
    </fieldset>
    <label class="field">
      {{ w.export.what }}
      <select v-model="what" data-test="wb-export-what">
        <option v-if="picked" value="selection">
          {{ fill(w.export.selection, { n: picked }) }}
        </option>
        <option value="board">{{ w.export.board }}</option>
        <option v-if="format === 'pdf' && frames.length" value="frames">
          {{ fill(w.export.frames, { n: frames.length }) }}
        </option>
        <option v-for="(f, i) in frames" :key="f.id" :value="f.id">
          {{ fill(w.export.frame, { n: i + 1, name: f.name }) }}
        </option>
      </select>
    </label>
    <fieldset v-if="format === 'png'">
      <legend>{{ w.export.size }}</legend>
      <div class="choices">
        <label v-for="s in SCALES" :key="s">
          <input v-model="scale" type="radio" name="wb-scale" :value="s" />
          <span>{{ s }}×</span>
        </label>
      </div>
      <p class="muted">
        {{
          fill(real < scale ? w.export.capped : w.export.pixels, {
            w: Math.round(box.w * real),
            h: Math.round(box.h * real),
          })
        }}
      </p>
    </fieldset>
    <button
      type="button"
      class="act main"
      :disabled="busy"
      data-test="wb-export"
      @click="emit('make', { what, format, scale })"
    >
      <span v-html="ICONS.export" />{{ busy ? w.export.busy : w.export.make }}
    </button>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Box, Frame } from "./board";
import { FORMATS, SCALES, scaleOf, type Format } from "./export";
import { fill, type Words } from "./i18n";
import { ICONS } from "./icons";

const props = defineProps<{
  w: Words;
  frames: (Frame & { id: string })[];
  /** How many things are selected. */
  picked: number;
  busy: boolean;
  boxOf: (what: string) => Box;
}>();
const emit = defineEmits<{
  close: [];
  make: [choice: { what: string; format: Format; scale: number }];
}>();
const format = ref<Format>("png");
const what = ref(props.picked ? "selection" : "board");
const scale = ref(2);
const box = computed(() => props.boxOf(what.value));
const real = computed(() => scaleOf(box.value, scale.value));

// Slides are what a PDF of a board with frames is made for.
watch(format, (f) => {
  if (f === "pdf" && what.value === "board" && props.frames.length)
    what.value = "frames";
  else if (f !== "pdf" && what.value === "frames") what.value = "board";
});
watch(
  () => [props.picked, props.frames] as const,
  ([n, frames], [had]) => {
    if (n && !had) what.value = "selection";
    const gone =
      what.value === "selection"
        ? !n
        : !["board", "frames"].includes(what.value) &&
          !frames.some((f) => f.id === what.value);
    if (gone) what.value = "board";
  }
);
</script>
