<template>
  <aside
    class="outline frames"
    :aria-label="w.frames.title"
    data-test="wb-frames"
  >
    <header>
      <strong>{{ w.frames.title }}</strong>
      <button
        type="button"
        class="tool"
        :aria-label="w.close"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <p class="muted">{{ canEdit ? w.frames.about : w.frames.none }}</p>
    <ol v-if="frames.length">
      <li v-for="(f, i) in frames" :key="f.id">
        <button
          type="button"
          class="tool number"
          :title="fill(w.frames.show, { name: f.name })"
          :aria-label="fill(w.frames.show, { name: `${i + 1}, ${f.name}` })"
          @click="emit('show', f.id)"
        >
          {{ i + 1 }}
        </button>
        <input
          v-if="canEdit"
          type="text"
          :data-frame="f.id"
          :value="typing?.id === f.id ? typing.name : f.name"
          :maxlength="MAX_FRAME_NAME"
          :aria-label="fill(w.frames.name, { n: i + 1 })"
          @input="typing = { id: f.id, name: valueOf($event) }"
          @change="emit('rename', f.id, valueOf($event))"
          @blur="typing = null"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
          @keydown.stop
        />
        <span v-else class="name">{{ f.name }}</span>
        <template v-if="canEdit">
          <button
            type="button"
            class="tool"
            :title="w.frames.earlier"
            :aria-label="`${w.frames.earlier}: ${f.name}`"
            :disabled="i === 0"
            @click="emit('move', i, i - 1)"
          >
            <span v-html="ICONS.up" />
          </button>
          <button
            type="button"
            class="tool"
            :title="w.frames.later"
            :aria-label="`${w.frames.later}: ${f.name}`"
            :disabled="i === frames.length - 1"
            @click="emit('move', i, i + 1)"
          >
            <span v-html="ICONS.down" />
          </button>
        </template>
      </li>
    </ol>
    <button
      v-if="canEdit"
      type="button"
      class="add"
      data-test="wb-add-frame"
      @click="emit('add')"
    >
      + {{ around ? w.frames.addAround : w.frames.add }}
    </button>
    <button
      v-if="frames.length"
      type="button"
      class="act main"
      data-test="wb-present"
      @click="emit('present')"
    >
      <span v-html="ICONS.present" />{{ w.frames.present }}
    </button>
  </aside>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { MAX_FRAME_NAME, type Frame } from "./board";
import { fill, type Words } from "./i18n";
import { ICONS } from "./icons";

defineProps<{
  w: Words;
  frames: (Frame & { id: string })[];
  canEdit: boolean;
  /** Something is selected: a new frame goes round it. */
  around: boolean;
}>();
/** Kept here, so that a change of the board does not undo what is being typed. */
const typing = ref<{ id: string; name: string } | null>(null);
const valueOf = (e: Event) => (e.target as HTMLInputElement).value;
const emit = defineEmits<{
  close: [];
  show: [id: string];
  rename: [id: string, name: string];
  move: [from: number, to: number];
  add: [];
  present: [];
}>();
</script>
