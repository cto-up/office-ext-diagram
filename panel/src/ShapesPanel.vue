<template>
  <div
    class="shapes"
    role="group"
    :aria-label="w.tools.shape"
    data-test="wb-shapes"
  >
    <!-- Not a form: an app's frame may not send one. -->
    <div
      v-if="saving"
      class="save-shape"
      data-test="wb-save-shape"
      @keydown.esc.stop.prevent="emit('cancel')"
    >
      <img :src="pictureOf(saving)" alt="" />
      <label>
        {{ fill(w.kept.name, { team: team?.name ?? "" }) }}
        <input
          ref="nameField"
          v-model="name"
          type="text"
          @keydown.enter.prevent="save"
          :aria-invalid="tooLong"
          :aria-describedby="tooLong ? 'wb-name-long' : undefined"
        />
      </label>
      <p v-if="tooLong" id="wb-name-long" class="wrong" role="alert">
        {{ fill(w.kept.over.name, { n: name.trim().length, max: MAX_NAME }) }}
      </p>
      <div class="row">
        <button type="button" class="act" @click="emit('cancel')">
          {{ w.kept.cancel }}
        </button>
        <button
          type="button"
          class="act main"
          :disabled="busy || !name.trim() || tooLong"
          @click="save"
        >
          {{ w.kept.save }}
        </button>
      </div>
    </div>
    <template v-else>
      <input
        ref="searchField"
        v-model="query"
        type="search"
        class="find"
        :placeholder="w.kept.search"
        :aria-label="w.kept.search"
        data-test="wb-find-shape"
        @keydown.enter.prevent="first"
      />
      <div v-if="notice" class="notice" role="status" data-test="wb-notice">
        <p>{{ notice.text }}</p>
        <ul v-if="notice.names?.length">
          <li v-for="(n, i) in notice.names" :key="i">{{ n }}</li>
        </ul>
        <button type="button" class="act" @click="emit('read')">
          {{ w.close }}
        </button>
      </div>
      <p v-if="query.trim() && !sections.length" class="none" role="status">
        {{ w.kept.none }}
      </p>
      <section v-for="s in sections" :key="s.id" :data-test="`wb-set-${s.id}`">
        <h3>{{ s.title }}</h3>
        <p v-if="s.empty" class="none">{{ s.empty }}</p>
        <ul class="grid">
          <li v-for="c in s.items" :key="c.key">
            <button
              type="button"
              class="shape"
              :class="{ on: c.on }"
              :aria-pressed="c.ready ? c.on : undefined"
              :data-test="`wb-shape-${c.key}`"
              @click="choose(c)"
            >
              <svg
                v-if="c.ready"
                viewBox="0 0 40 28"
                width="40"
                height="28"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
              >
                <path :d="iconOf(c.ready)" stroke-linejoin="round" />
              </svg>
              <img v-else :src="pictureOf(c.kept!.els)" alt="" />
              <span>{{ c.name }}</span>
            </button>
            <button
              v-if="c.mine"
              type="button"
              class="gone"
              :title="fill(w.kept.remove, { name: c.name })"
              :aria-label="fill(w.kept.remove, { name: c.name })"
              @click="emit('remove', c.kept!)"
            >
              <span v-html="ICONS.trash" />
            </button>
          </li>
        </ul>
      </section>
      <label v-if="!changing" class="act file">
        {{ w.kept.file }}
        <input
          type="file"
          accept=".excalidrawlib"
          data-test="wb-library-file"
          @change="picked"
        />
      </label>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { pictureSvg, shapePath } from "./draw";
import { fill, type words } from "./i18n";
import { ICONS } from "./icons";
import { MAX_NAME, type Kept } from "./library";
import { READY, SETS, search, type Ready } from "./shapes";
import type { El } from "./board";

const props = defineProps<{
  w: ReturnType<typeof words>;
  /** The kind that is chosen. */
  kind?: string;
  /** The choice changes the selected shapes: only ready-made ones do. */
  changing: boolean;
  team: { name: string; shapes: Kept[]; canEdit: boolean } | null;
  /** Read from a file and kept only while the board is open. */
  fromFile: Kept[];
  /** The selection to keep: asks its name. */
  saving: El[] | null;
  busy: boolean;
  notice: { text: string; names?: string[] } | null;
}>();
const emit = defineEmits<{
  pick: [shape: Ready];
  put: [shape: Ready];
  place: [shape: Kept];
  save: [name: string];
  cancel: [];
  remove: [shape: Kept];
  file: [file: File];
  read: [];
}>();

interface Choice {
  key: string;
  name: string;
  on?: boolean;
  ready?: Ready;
  kept?: Kept;
  mine?: boolean;
}
const query = ref("");
const readyNames = computed(
  () => props.w.shapes as unknown as Record<string, string>
);
const ofReady = (r: Ready): Choice => ({
  key: r.id,
  name: readyNames.value[r.id],
  ready: r,
  on: r.id === r.kind && r.kind === props.kind,
});
const ofKept = (k: Kept, mine: boolean): Choice => ({
  key: k.id,
  name: k.name,
  kept: k,
  mine: mine && props.team?.canEdit,
});
const groups = computed(() => {
  const out: { id: string; title: string; items: Choice[]; empty?: string }[] =
    SETS.map((id) => ({
      id,
      title: props.w.sets[id],
      items: READY.filter((r) => r.set === id).map(ofReady),
    }));
  if (props.changing) return out;
  const own: typeof out = [];
  if (props.fromFile.length)
    own.push({
      id: "file",
      title: props.w.kept.fromFile,
      items: props.fromFile.map((k) => ofKept(k, false)),
    });
  if (props.team)
    own.push({
      id: "team",
      title: props.w.kept.team,
      items: props.team.shapes.map((k) => ofKept(k, true)),
      empty: props.team.shapes.length ? undefined : props.w.kept.empty,
    });
  out.splice(1, 0, ...own);
  return out;
});
const found = computed(() =>
  search(
    groups.value.flatMap((g) => g.items),
    query.value,
    (c) => ({ name: c.name, also: c.ready && props.w.alsoCalled[c.ready.id] })
  )
);
const sections = computed(() =>
  !query.value.trim()
    ? groups.value
    : found.value.length
      ? [{ id: "found", title: props.w.kept.found, items: found.value, empty: undefined }]
      : []
);

function choose(c: Choice) {
  if (c.ready) emit("pick", c.ready);
  else emit("place", c.kept!);
}
function first() {
  const c = found.value[0];
  if (!c) return;
  if (c.kept) emit("place", c.kept);
  else if (props.changing) emit("pick", c.ready!);
  else emit("put", c.ready!);
}

const iconOf = (r: Ready) => {
  const k = Math.min(36 / r.w, 24 / r.h);
  const [w, h] = [r.w * k, r.h * k];
  return shapePath(r.kind, 20 - w / 2, 14 - h / 2, w, h);
};
const pictures = new WeakMap<object, string>();
/** As an image: what a file says is drawn, never run. */
function pictureOf(els: El[]): string {
  let url = pictures.get(els);
  if (!url) {
    const { svg } = pictureSvg(els, "#1e2b43", "#ffffff");
    url = "data:image/svg+xml," + encodeURIComponent(svg);
    pictures.set(els, url);
  }
  return url;
}

function picked(e: Event) {
  const field = e.target as HTMLInputElement;
  const file = field.files?.[0];
  if (file) emit("file", file);
  field.value = "";
}

const name = ref("");
const tooLong = computed(() => name.value.trim().length > MAX_NAME);
const nameField = ref<HTMLInputElement | null>(null);
const searchField = ref<HTMLInputElement | null>(null);
function save() {
  if (name.value.trim() && !tooLong.value) emit("save", name.value.trim());
}
async function focus() {
  await nextTick();
  if (props.saving) nameField.value?.focus();
  // A phone's keyboard would hide the shapes.
  else if (matchMedia("(pointer: fine)").matches) searchField.value?.focus();
}
watch(
  () => props.saving,
  () => {
    name.value = "";
    void focus();
  }
);
onMounted(focus);
</script>
