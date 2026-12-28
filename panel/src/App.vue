<template>
  <div
    class="wb"
    :class="{ phone, readonly: !app.canEdit, dropping, staged: onStage }"
    @keydown="onKey"
    @keyup="onKeyUp"
    @dragover.prevent="dropping = app.canEdit"
    @dragleave="dropping = false"
    @drop.prevent="onDrop"
  >
    <!-- The board -->
    <svg
      ref="svg"
      class="canvas"
      :class="[`tool-${spaceDown ? 'pan' : tool}`, { 'over-el': overMovable }]"
      role="application"
      :aria-label="app.context.app.name"
      tabindex="0"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="cancel"
      @wheel.prevent="wheel"
      @dblclick="dblclick"
    >
      <g :transform="`translate(${view.tx} ${view.ty}) scale(${view.zoom})`">
        <BoardElement
          v-for="el in visible"
          :key="el.id"
          :el="el"
          :editing="editing === el.id"
          :dots="el.type === 'sticky' ? (dots.count.get(el.id) ?? 0) : 0"
          :settle="settling.has(el.id)"
          :w="w"
        />

        <!-- Only the frame that is shown -->
        <path v-if="onStage" class="curtain" fill-rule="evenodd" :d="curtain" />

        <!-- What the pointer is over -->
        <rect
          v-if="hoverBox"
          :x="hoverBox.b.x - 3"
          :y="hoverBox.b.y - 3"
          :width="hoverBox.b.w + 6"
          :height="hoverBox.b.h + 6"
          :transform="hoverBox.tf"
          class="hover-outline"
          :stroke-width="1.5 / view.zoom"
          rx="4"
        />

        <!-- Selection -->
        <rect
          v-for="o in outlines"
          :key="'sel-' + o.id"
          :x="o.b.x - 4"
          :y="o.b.y - 4"
          :width="o.b.w + 8"
          :height="o.b.h + 8"
          :transform="o.tf"
          class="selection"
          :class="{ locked: o.locked }"
          :stroke-width="2 / view.zoom"
          rx="4"
        />
        <!-- Handles: 8 to resize, one to turn -->
        <g v-if="frame" :transform="frame.tf" class="handles">
          <rect
            v-if="frame.many"
            :x="frame.box.x"
            :y="frame.box.y"
            :width="frame.box.w"
            :height="frame.box.h"
            class="selection group"
            :stroke-width="1.5 / view.zoom"
          />
          <template v-if="frame.rotate">
            <line
              :x1="frame.box.x + frame.box.w / 2"
              :y1="frame.box.y"
              :x2="frame.box.x + frame.box.w / 2"
              :y2="frame.box.y - 28 / view.zoom"
              class="rotate-stem"
              :stroke-width="1.5 / view.zoom"
            />
            <circle
              :cx="frame.box.x + frame.box.w / 2"
              :cy="frame.box.y - 28 / view.zoom"
              :r="7 / view.zoom"
              class="handle rotate"
              data-handle="rotate"
            />
          </template>
          <rect
            v-for="h in frame.handles"
            :key="h.h"
            :x="h.x - 6 / view.zoom"
            :y="h.y - 6 / view.zoom"
            :width="12 / view.zoom"
            :height="12 / view.zoom"
            class="handle"
            :class="`h-${h.h}`"
            :data-handle="h.h"
          />
        </g>
        <rect
          v-if="marquee"
          class="marquee"
          :stroke-width="1 / view.zoom"
          :x="Math.min(marquee.x0, marquee.x1)"
          :y="Math.min(marquee.y0, marquee.y1)"
          :width="Math.abs(marquee.x1 - marquee.x0)"
          :height="Math.abs(marquee.y1 - marquee.y0)"
        />

        <!-- Where an arrow will attach -->
        <circle
          v-for="d in anchorDots"
          :key="'anchor-' + d.side"
          :cx="d.x"
          :cy="d.y"
          :r="(d.on ? 6 : 4) / view.zoom"
          class="anchor"
          :class="{ on: d.on }"
          :stroke-width="1.5 / view.zoom"
        />

        <!-- Alignment guides while snapping -->
        <line
          v-for="(g, i) in guides"
          :key="'guide-' + i"
          class="guide"
          :x1="g.axis === 'x' ? g.at : g.from"
          :x2="g.axis === 'x' ? g.at : g.to"
          :y1="g.axis === 'x' ? g.from : g.at"
          :y2="g.axis === 'x' ? g.to : g.at"
          :stroke-width="1 / view.zoom"
        />

        <!-- What is being drawn: mine, then the others' -->
        <path
          v-if="draft?.type === 'stroke'"
          :d="strokePath(draft)"
          :fill="draft.color"
          :opacity="draft.tool === 'highlighter' ? 0.35 : 1"
        />
        <rect
          v-if="draft?.type === 'rect'"
          :x="draft.x"
          :y="draft.y"
          :width="draft.w"
          :height="draft.h"
          rx="6"
          fill="none"
          :stroke="draft.color"
          stroke-width="3"
        />
        <ellipse
          v-if="draft?.type === 'ellipse'"
          :cx="draft.x + draft.w / 2"
          :cy="draft.y + draft.h / 2"
          :rx="draft.w / 2"
          :ry="draft.h / 2"
          fill="none"
          :stroke="draft.color"
          stroke-width="3"
        />
        <line
          v-if="draft?.type === 'arrow'"
          :x1="draft.x + draft.points[0]"
          :y1="draft.y + draft.points[1]"
          :x2="draft.x + draft.points[2]"
          :y2="draft.y + draft.points[3]"
          :stroke="draft.color"
          stroke-width="3"
        />
        <template v-for="p in others" :key="'draw-' + p.connId">
          <path
            v-if="p.drawing"
            :d="strokePath(p.drawing)"
            :fill="p.drawing.color"
            :opacity="p.drawing.tool === 'highlighter' ? 0.35 : 0.8"
          />
        </template>
        <g v-if="proposed" class="proposed" data-test="wb-proposed">
          <BoardElement
            v-for="p in proposed.shown"
            :key="p.id"
            :el="p"
            :editing="false"
            :dots="0"
            :settle="false"
          />
        </g>
      </g>
    </svg>

    <!-- What an AI agent proposes: kept or not by a person -->
    <div
      v-if="proposed"
      class="proposal"
      role="group"
      :aria-label="proposed.says"
      data-test="wb-proposal"
    >
      <p>
        <strong>{{ proposed.says }}</strong>
        <span v-if="proposed.title">{{ proposed.title }}</span>
        <span class="muted">{{
          fill(w.proposal.size, { n: proposed.shapes })
        }}</span>
      </p>
      <button type="button" class="quiet" @click="showProposal">
        {{ w.proposal.show }}
      </button>
      <template v-if="app.canEdit">
        <button type="button" class="quiet" @click="decline">
          {{ w.proposal.decline }}
        </button>
        <button type="button" class="act" @click="accept">
          {{ w.proposal.accept }}
        </button>
      </template>
    </div>

    <!-- Other people's pointers, and laser dots with their own clock -->
    <PointerLayer :others="others" :view="view" :mine="myLaser" />
    <office-cursors ref="cursors" />

    <!-- Who writes in what is not open here -->
    <p
      v-for="m in writing"
      :key="'writes-' + m.id"
      class="writes"
      :style="m.style"
    >
      {{ m.says }}
    </p>

    <!-- Editing a sticky or a text -->
    <office-text
      v-if="editingEl"
      ref="editor"
      plain
      multiline
      class="editor"
      :class="editingEl.type"
      :style="editorStyle"
      :placeholder="w.stickyPlaceholder"
      :label="w.stickyPlaceholder"
      :max="maxText(editingEl.type)"
      @blur="blurred"
      @change="typed"
      @gone="lost"
      @refused="notTaken"
      @keydown.capture="onEditorKey"
      @keydown.stop
    />

    <!-- The next shape, on each side of the selected one -->
    <template v-if="!editing">
      <button
        v-for="p in pluses"
        :key="'plus-' + p.side"
        type="button"
        class="plus"
        :style="{ left: `${p.x}px`, top: `${p.y}px` }"
        :title="w.flow.next[p.side]"
        :aria-label="w.flow.next[p.side]"
        :data-test="`wb-next-${p.side}`"
        @pointerdown.stop
        @click="addNext(p.side)"
      >
        +
      </button>
    </template>

    <!-- Tools -->
    <nav
      v-if="app.canEdit"
      ref="toolsBar"
      class="toolbar"
      :aria-label="app.context.app.name"
    >
      <button
        v-for="t in TOOLS"
        :key="t.id"
        type="button"
        class="tool"
        :class="{ on: tool === t.id }"
        :aria-pressed="tool === t.id"
        :title="w.tools[t.id]"
        :aria-label="w.tools[t.id]"
        :aria-expanded="t.id === 'shape' ? shapesOpen : undefined"
        :data-tool="t.id"
        @click="pick(t.id)"
      >
        <span v-html="t.icon" />
      </button>
      <button
        type="button"
        class="tool"
        :title="w.image.add"
        :aria-label="w.image.add"
        data-test="wb-add-image"
        @click="imageField?.click()"
      >
        <span v-html="ICONS.image" />
      </button>
      <input
        ref="imageField"
        type="file"
        multiple
        hidden
        :accept="IMAGE_TYPES.join()"
        @change="pickedImages"
      />
      <span class="sep" />
      <button
        v-for="c in palette"
        :key="c"
        type="button"
        class="swatch"
        :class="{ on: color === c }"
        :style="{ background: c }"
        :title="w.colour"
        :aria-label="`${w.colour} ${c}`"
        :aria-pressed="color === c"
        @click="color = c"
      />
      <template v-if="tool === 'pen' || tool === 'highlighter'">
        <span class="sep" />
        <button
          v-for="s in [2, 4, 8, 16]"
          :key="s"
          type="button"
          class="tool width"
          :class="{ on: width === s }"
          :title="w.width"
          :aria-label="`${w.width} ${s}`"
          @click="width = s"
        >
          <span
            class="width-dot"
            :style="{
              width: Math.min(s, 14) + 'px',
              height: Math.min(s, 14) + 'px',
            }"
          />
        </button>
      </template>
      <span v-if="tool === 'vote'" class="votes">{{
        fill(w.votesLeft, { n: MAX_DOTS - dots.mine.length, max: MAX_DOTS })
      }}</span>
    </nav>
    <div v-else class="banner" role="status">{{ w.viewOnly }}</div>

    <ShapesPanel
      v-if="shapesOpen"
      ref="shapesPanel"
      :style="phone ? undefined : { top: `${shapesTop}px` }"
      :w="w"
      :kind="kindShown"
      :changing="changingKind"
      :team="teamShown"
      :from-file="fromFile"
      :saving="saving"
      :busy="keeping"
      :notice="notice"
      @pick="pickShape"
      @put="putReady"
      @place="placeKept"
      @save="saveShape"
      @cancel="closeShapes"
      @remove="removeKept"
      @file="readFile"
      @read="notice = null"
    />

    <!-- People, follow, zoom, undo -->
    <div class="top">
      <office-people
        v-if="people.length"
        pick
        class="people"
        :people="people"
        :text-here="w.follow"
        @pick="(e: CustomEvent) => followPerson(e.detail.userId)"
      />
      <div v-if="presenter && !onStage" class="following" role="status">
        {{ fill(w.frames.presents, { name: presenter.name }) }}
        <button type="button" data-test="wb-follow-presenter" @click="follow">
          {{ w.frames.watch }}
        </button>
      </div>
      <div v-if="followed" class="following" role="status">
        {{ fill(w.following, { name: followed.name }) }}
        <button type="button" @click="following = null">
          {{ w.stopFollowing }}
        </button>
      </div>
      <div class="group">
        <button
          v-if="app.canEdit"
          type="button"
          class="tool"
          :title="w.undo"
          :aria-label="w.undo"
          :disabled="!canUndo"
          @click="undo"
        >
          <span v-html="ICONS.undo" />
        </button>
        <button
          v-if="app.canEdit"
          type="button"
          class="tool"
          :title="w.redo"
          :aria-label="w.redo"
          :disabled="!canRedo"
          @click="redo"
        >
          <span v-html="ICONS.redo" />
        </button>
        <button
          v-if="app.canEdit && hasFlow"
          type="button"
          class="tool"
          :title="w.flow.tidy"
          :aria-label="w.flow.tidy"
          data-test="wb-tidy"
          @click="tidyUp"
        >
          <span v-html="ICONS.tidy" />
        </button>
      </div>
      <div class="group">
        <button
          type="button"
          class="tool"
          :title="w.zoomOut"
          :aria-label="w.zoomOut"
          @click="zoomBy(1 / 1.25)"
        >
          −
        </button>
        <button
          type="button"
          class="zoom"
          :title="w.fit"
          :aria-label="w.fit"
          @click="fitAll"
        >
          {{ Math.round(view.zoom * 100) }}%
        </button>
        <button
          type="button"
          class="tool"
          :title="w.zoomIn"
          :aria-label="w.zoomIn"
          @click="zoomBy(1.25)"
        >
          +
        </button>
      </div>
      <div class="group">
        <button
          type="button"
          class="tool"
          :class="{ on: side === 'frames' }"
          :title="w.frames.open"
          :aria-label="w.frames.open"
          :aria-pressed="side === 'frames'"
          data-test="wb-open-frames"
          @click="toggleSide('frames')"
        >
          <span v-html="ICONS.present" />
        </button>
        <button
          v-if="canShare"
          type="button"
          class="tool"
          :class="{ on: side === 'export' }"
          :title="w.export.title"
          :aria-label="w.export.title"
          :aria-pressed="side === 'export'"
          data-test="wb-open-export"
          @click="toggleSide('export')"
        >
          <span v-html="ICONS.export" />
        </button>
      </div>
      <div class="group">
        <button
          type="button"
          class="tool"
          :class="{ on: outlineOpen }"
          :title="w.outline"
          :aria-label="w.outline"
          :aria-pressed="outlineOpen"
          @click="toggleSide('outline')"
        >
          <span v-html="ICONS.list" />
        </button>
        <button
          type="button"
          class="tool"
          :title="w.shortcuts"
          :aria-label="w.shortcuts"
          @click="helpOpen = true"
        >
          ?
        </button>
      </div>
    </div>

    <!-- What the selection can change, and Make cards -->
    <SelectionToolbar
      v-if="
        app.canEdit && selectedEls.length && !moving && !preview && !editing
      "
      :elements="selectedEls"
      :at="toolbarAt"
      :board="size"
      :w="w"
      :more="canKeep"
      @patch="restyle"
      @order="reorder"
      @layout="layout"
      @lock="toggleLock"
      @remove="deleteSelected"
    >
      <button
        v-if="kindable"
        type="button"
        class="tool"
        :class="{ on: shapesOpen }"
        :title="w.flow.kind"
        :aria-label="w.flow.kind"
        :aria-expanded="shapesOpen"
        data-test="wb-kind"
        @click="shapesOpen ? (shapesOpen = false) : openShapes()"
      >
        <span v-html="ICONS.shape" />
      </button>
      <button
        v-if="oneImage"
        type="button"
        class="tool"
        :title="w.image.describe"
        :aria-label="w.image.describe"
        data-test="wb-describe-image"
        @click="describeImage"
      >
        <span v-html="ICONS.describe" />
      </button>
      <button
        v-if="canKeep"
        type="button"
        class="tool"
        :title="w.kept.saveAs"
        :aria-label="w.kept.saveAs"
        data-test="wb-save-as-shape"
        @click="startSaving"
      >
        <span v-html="ICONS.keep" />
      </button>
      <template v-if="selectedStickies.length && canMakeCards">
        <button
          type="button"
          class="act"
          data-test="wb-make-cards"
          @click="makeCards"
        >
          <span v-html="ICONS.cards" />{{
            fill(w.makeCards, { n: selectedStickies.length })
          }}
        </button>
        <span class="sep" />
      </template>
    </SelectionToolbar>

    <!-- First steps -->
    <div v-if="showHint" class="hint" role="note">
      <strong>{{ w.hintTitle }}</strong>
      <p>{{ phone || coarse ? w.hintTouch : w.hint }}</p>
      <div
        v-if="!els.length"
        class="starters"
        role="group"
        :aria-label="w.starters.title"
      >
        <span class="muted">{{ w.starters.title }}</span>
        <button
          v-for="s in startersShown"
          :key="s"
          type="button"
          :data-test="`wb-starter-${s}`"
          @click="start(s)"
        >
          {{ w.starters[s] }}
        </button>
        <button
          v-if="!allStarters"
          type="button"
          aria-expanded="false"
          data-test="wb-starter-more"
          @click="allStarters = true"
        >
          {{ w.starters.more }}
        </button>
      </div>
    </div>

    <!-- Outline: every note as a list, for keyboards and screen readers -->
    <aside v-if="outlineOpen" class="outline" :aria-label="w.outline">
      <header>
        <strong>{{ w.outline }}</strong>
        <button
          type="button"
          class="tool"
          :aria-label="w.close"
          @click="outlineOpen = false"
        >
          ×
        </button>
      </header>
      <p
        v-if="
          !outlineGroups.some((g) => g.items.length) &&
          !outlineGroups.some((g) => g.section)
        "
        class="muted"
      >
        {{ w.outlineEmpty }}
      </p>
      <section
        v-for="(g, i) in outlineGroups"
        :key="g.section?.id ?? 'rest' + i"
      >
        <h3 :style="{ color: g.section?.color }">
          {{ g.section?.title ?? w.untitled }}
        </h3>
        <ul>
          <li v-for="(it, n) in g.items" :key="it.id">
            <textarea
              :data-item="it.id"
              :aria-label="
                it.type === 'image'
                  ? w.image.shows
                  : fill(w.flow.item, { n: n + 1 })
              "
              :placeholder="it.type === 'image' ? w.image.shows : undefined"
              :aria-describedby="
                nextNames.has(it.id) ? `then-${it.id}` : undefined
              "
              :value="drafts[it.id] ?? wordsOf(it)"
              :readonly="!app.canEdit"
              rows="2"
              :maxlength="maxText(it.type)"
              :style="{
                borderColor: it.type === 'sticky' ? it.color : undefined,
              }"
              @input="
                (e) => (drafts[it.id] = (e.target as HTMLTextAreaElement).value)
              "
              @change="
                (e) => saveDraft(it.id, (e.target as HTMLTextAreaElement).value)
              "
              @keydown.stop
            />
            <span v-if="(dots.count.get(it.id) ?? 0) > 0" class="muted">{{
              fill(w.dots, { n: dots.count.get(it.id)! })
            }}</span>
            <p
              v-if="nextNames.has(it.id)"
              :id="`then-${it.id}`"
              class="muted then"
            >
              {{ fill(w.flow.then, { names: nextNames.get(it.id)! }) }}
            </p>
            <button
              v-if="app.canEdit && isNode(it)"
              type="button"
              class="add"
              data-test="wb-outline-next"
              @click="addNextInOutline(it.id)"
            >
              + {{ w.flow.nextStep }}
            </button>
          </li>
        </ul>
        <button
          v-if="app.canEdit"
          type="button"
          class="add"
          @click="addStickyIn(g.section)"
        >
          + {{ w.addSticky }}
        </button>
      </section>
    </aside>

    <FramesPanel
      v-if="side === 'frames'"
      :w="w"
      :frames="frames"
      :can-edit="app.canEdit"
      :around="aroundSelection.length > 0"
      @close="side = null"
      @show="showFrame"
      @rename="renameFrame"
      @move="moveFrame"
      @add="addFrame"
      @present="startPresenting"
    />
    <ExportPanel
      v-if="side === 'export'"
      :w="w"
      :frames="frames"
      :picked="aroundSelection.length"
      :busy="exporting"
      :box-of="(what) => partsOf(what)[0].box"
      @close="side = null"
      @make="exportPart"
    />
    <PresentBar
      v-if="onStage"
      :w="w"
      :presenting="!!showing"
      :presenter="presenter?.name"
      :at="stageAt"
      :count="frames.length"
      :name="onStage.name"
      @go="go"
      @to="goTo"
      @end="leaveStage"
      @laser="stageLaser"
    />

    <!-- Shortcuts -->
    <div
      v-if="helpOpen"
      class="help"
      role="dialog"
      aria-modal="true"
      :aria-label="w.shortcutsTitle"
      @keydown.esc.stop.prevent="helpOpen = false"
    >
      <div class="help-card">
        <header>
          <strong>{{ w.shortcutsTitle }}</strong>
          <button
            ref="helpClose"
            type="button"
            class="tool"
            :aria-label="w.close"
            @click="helpOpen = false"
          >
            ×
          </button>
        </header>
        <dl>
          <template v-for="[k, d] in w.shortcutList" :key="k">
            <dt>
              <kbd>{{ k }}</kbd>
            </dt>
            <dd>{{ d }}</dd>
          </template>
        </dl>
      </div>
    </div>

    <div v-if="adding && !toast" class="toast" role="status">
      {{ w.image.adding }}
    </div>
    <div v-if="toast" class="toast" role="alert">
      {{ toast }}
      <button v-if="toastUndo" type="button" @click="toastUndo">
        {{ w.kept.undo }}
      </button>
    </div>
    <div class="sr-only" aria-live="polite">{{ announcement }}</div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  MAX_CHANGE_OPS,
  type AppOp,
  type AppPerson,
  type AppPresence,
  type AppTeam,
  type OfficeApp,
} from "office-ext-sdk";
import type { OfficeCursors } from "office-ext-sdk/parts";
import type { OfficeText } from "office-ext-sdk/parts/text";
import {
  HANDLES,
  INK_COLORS,
  TEXT_MAX_W,
  maxText,
  measureText,
  cloneAll,
  fitImage,
  withGroups,
  anchors,
  bindable,
  nearestSide,
  resolveArrows,
  withBoundArrows,
  type Side,
  SHAPE_KINDS,
  type ShapeEl,
  labelBox,
  takesText,
  type ShapeKind,
  MIN_SIZE,
  align,
  distribute,
  snap,
  snapEdge,
  type AlignHow,
  type Guide,
  angleTo,
  byZ,
  handlePoint,
  localBox,
  resizeBox,
  resizeRotated,
  scaleFields,
  turns,
  unionBox,
  type Handle,
  styleFields,
  zBack,
  zFront,
  MAX_DOTS,
  MAX_FRAMES,
  MAX_FRAME_NAME,
  framesOf,
  STICKY_COLORS,
  STICKY_SIZE,
  addPoint,
  bounds,
  dotsOf,
  fit,
  hit,
  newId,
  overlaps,
  readingOrder,
  stickyAt,
  toBoard,
  zTop,
  zoomAt,
  type Box,
  type El,
  type Frame,
  type Section,
  type Sticky,
  type Stroke,
  type TextEl,
  type Tool,
  type View,
  type ImageEl,
  type Written,
  wordsOf,
} from "./board";
import { fill, words } from "./i18n";
import {
  GraphTooLarge,
  checkSize,
  elementsOf,
  sound,
  type Graph,
} from "./graph";
import { READ_KINDS, mermaidKind, readMermaid } from "./mermaid";
import {
  inOrder,
  isNode,
  likeness,
  linkLike,
  links,
  nextPlace,
  parentOf,
  plusAt,
  tidy,
  wayOn,
  type Node,
} from "./flow";
import {
  FIRST_STARTERS,
  RUNS_ACROSS,
  STARTERS,
  starter,
  type Starter,
} from "./starters";
import { ICONS, TOOLS } from "./icons";
import {
  MAX_FILE,
  MAX_SHAPES,
  keep,
  keptIn,
  lifted,
  noRoom,
  posts,
  readLibrary,
  tooLarge as tooMuchIn,
  type Kept,
  type TooMuch,
} from "./library";
import { textBelow, type Ready } from "./shapes";
import ShapesPanel from "./ShapesPanel.vue";
import { pictureSvg, stickyFont, strokePath, textBox, toPng } from "./draw";
import { createStore, type Live } from "./store";
import BoardElement from "./BoardElement.vue";
import SelectionToolbar from "./SelectionToolbar.vue";
import ExportPanel from "./ExportPanel.vue";
import FramesPanel from "./FramesPanel.vue";
import PresentBar from "./PresentBar.vue";
import { framePart, made, partOf, type Format } from "./export";
import { usePresentation } from "./present";
import { createImages, IMAGES, IMAGE_TYPES, MAX_ADDED } from "./images";
import PointerLayer, { type Other as Pointer } from "./PointerLayer.vue";

const props = defineProps<{ app: OfficeApp }>();
const app = props.app;
const w = words(app.context.locale);
const me = app.context.me;

// ---- Elements -----------------------------------------------------------
/** Above it, a board of images goes as a PNG, smaller. */
const MAX_SVG = 300_000;
const PICTURE_WIDTH = 900;
const store = createStore(app);
const canUndo = ref(app.canUndo);
const canRedo = ref(app.canRedo);
app.onChange((source, batch) => {
  const theirs = source === "remote" && batch && batch.userId !== me.userId;
  if (theirs) noteRemote(batch.userId, batch.ops);
  store.read();
  canUndo.value = app.canUndo;
  canRedo.value = app.canRedo;
  if (!theirs) return;
  // Their post lands where it says: their drag no longer shows.
  for (const [connId, o] of othersMap)
    if (o.userId === batch.userId) clearDrag(connId);
});
const els = store.list;
// White paper whatever the theme: the same picture is shown to everybody.
const images = createImages(app);
provide(IMAGES, images);
app.keepPicture(async () => {
  const drawn = await images.filled(liveEls.value as El[], true);
  const { svg, w: pw, h: ph } = pictureSvg(drawn, "#1f2937", "#ffffff");
  return svg.length < MAX_SVG ? svg : toPng(svg, pw, ph, PICTURE_WIDTH);
});
const byId = {
  get value() {
    return store.map.value;
  },
};
/** While moving or erasing, the elements as they look before they are sent. */
const moving = ref<{ dx: number; dy: number; ids: Set<string> } | null>(null);
const erasing = reactive(new Set<string>());
/** The board's size limit (the manifest's maxBytes), with room for the envelope. */
const MAX_BOARD_BYTES = 2_000_000;
/** The box a text being typed takes: its width, or as wide as the line. */
function grownText(el: TextEl) {
  const m = measureText(editText.value || " ", el.size, el.w ?? TEXT_MAX_W);
  return { w: el.w ?? Math.max(160, m.w + el.size), h: m.h + el.size * 0.4 };
}
/** The element under the pointer, outlined, and whether a drag would move it. */
const hovered = ref<string | null>(null);
const hoverBox = computed(() => {
  const id = hovered.value;
  if (!id || selected.value.has(id) || moving.value || preview.value)
    return null;
  const el = shown.value.find((e) => e.id === id);
  if (!el) return null;
  const b = localBox(el);
  const rot = (el as { rot?: number }).rot;
  return {
    b,
    tf: rot ? `rotate(${rot} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined,
  };
});
const overMovable = computed(
  () => !!hovered.value && app.canEdit && !isLocked(hovered.value)
);
function hoverAt(x: number, y: number) {
  const h =
    tool.value === "select" && !spaceDown.value
      ? (hit(liveEls.value, x, y) as Live | undefined)
      : undefined;
  const id = h && h.type !== "dot" ? h.id : null;
  if (id !== hovered.value) hovered.value = id;
}
/** Elements just dropped: they settle with a short ease. */
const settling = ref(new Set<string>());
function settle(ids: Iterable<string>) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  settling.value = new Set(ids);
  setTimeout(() => (settling.value = new Set()), 160);
}
/** The kind the Shapes tool draws next. */
const shapeKind = ref<ShapeKind>("rounded");
/** The size it takes when it is not drawn. */
const shapeSize = ref({ w: 160, h: 80 });
/** The kind the panel of shapes shows as chosen. */
const kindShown = computed(() => {
  if (tool.value === "shape" || !kindable.value) return shapeKind.value;
  const kinds = selectedEls.value.map((e) =>
    e.type === "shape" ? e.kind : e.type
  );
  return kinds.every((k) => k === kinds[0]) ? kinds[0] : undefined;
});
/** The guides a move or a resize lines up with, while it lasts. */
const guides = ref<Guide[]>([]);
/** Guides change only when they appear or go, not on every pointer move. */
function setGuides(g: Guide[]) {
  if (!g.length && !guides.value.length) return;
  guides.value = g;
}
/** A resize, a turn or a scale in progress: the fields each element shows
 * before they are sent. */
const preview = ref<Record<string, Record<string, unknown>> | null>(null);
/** How each element looks while someone moves or resizes it, me or the
 * others: never stored, gone once their post lands. */
const inFlight = computed(() => {
  const out = new Map<
    string,
    { dx: number; dy: number; fields?: Record<string, unknown> }
  >();
  const put = (
    id: string,
    dx: number,
    dy: number,
    fields?: Record<string, unknown>
  ) => out.set(id, { dx, dy, fields });
  for (const o of others.value) {
    if (o.drag) for (const id of o.drag.ids) put(id, o.drag.dx, o.drag.dy);
    if (o.pv) for (const [id, f] of Object.entries(o.pv)) put(id, 0, 0, f);
  }
  if (moving.value)
    for (const id of moving.value.ids)
      put(id, moving.value.dx, moving.value.dy);
  if (preview.value)
    for (const [id, f] of Object.entries(preview.value)) put(id, 0, 0, f);
  return out;
});
const shown = computed<Live[]>(() =>
  resolveArrows(
    els.value
      .filter((e) => !erasing.has(e.id))
      .map((e) => {
        const f = inFlight.value.get(e.id);
        if (!f) return e;
        const moved = {
          ...e,
          x: e.x + f.dx,
          y: e.y + f.dy,
          ...(f.fields ?? {}),
        };
        return moved as Live;
      })
  )
);
/** The stored elements, each bound arrow where it is drawn. */
const liveEls = computed<Live[]>(() => resolveArrows(els.value));
/** The element an arrow drawn at (x, y) binds to, if any. */
function bindTarget(x: number, y: number, skip?: string): Live | undefined {
  const h = hit(
    liveEls.value.filter((e) => bindable(e.type) && e.id !== skip),
    x,
    y,
    4 / view.value.zoom
  );
  return h as Live | undefined;
}
/** The element under the Arrow tool, its anchors shown, the nearest lit. */
const anchorAt = ref<{ id: string; side: Side } | null>(null);
const anchorDots = computed(() => {
  const a = anchorAt.value;
  const el = a && shown.value.find((e) => e.id === a.id);
  if (!a || !el) return [];
  return Object.entries(anchors(el)).map(([side, p]) => ({
    side,
    ...p,
    on: side === a.side,
  }));
});
function hoverAnchor(x: number, y: number, skip?: string) {
  const t = tool.value === "arrow" ? bindTarget(x, y, skip) : undefined;
  const next = t ? { id: t.id, side: nearestSide(t, { x, y }) } : null;
  if (next?.id !== anchorAt.value?.id || next?.side !== anchorAt.value?.side)
    anchorAt.value = next;
}
/** What is drawn: the elements that touch the view, with a margin, so a
 * large board renders only what can be seen. */
const visible = computed<Live[]>(() => {
  const z = view.value.zoom;
  const m = 400 / z;
  const box = {
    x: -view.value.tx / z - m,
    y: -view.value.ty / z - m,
    w: size.w / z + 2 * m,
    h: size.h / z + 2 * m,
  };
  return shown.value.filter(
    (e) => e.type === "section" || overlaps(box, bounds(e))
  );
});
const dots = computed(() => dotsOf(els.value, me.userId));

// ---- View ---------------------------------------------------------------
const svg = ref<SVGSVGElement | null>(null);
const view = ref<View>({ tx: 0, ty: 0, zoom: 1 });
const size = reactive({ w: 0, h: 0 });
const phone = ref(false);
const coarse = matchMedia("(pointer: coarse)").matches;

function measure() {
  const r = svg.value?.getBoundingClientRect();
  if (!r) return;
  size.w = r.width;
  size.h = r.height;
  phone.value = r.width < 640;
}
function fitAll() {
  fitTo(els.value);
}
function fitTo(list: El[]) {
  // Beside the tools, or between them on a phone.
  const left = phone.value || !app.canEdit ? 0 : 72,
    above = phone.value ? 56 : 0,
    below = phone.value && app.canEdit ? 72 : 0;
  const v = fit(list, size.w - left, size.h - above - below);
  view.value = { ...v, tx: v.tx + left, ty: v.ty + above };
}
function zoomBy(f: number) {
  view.value = zoomAt(view.value, size.w / 2, size.h / 2, view.value.zoom * f);
}
function wheel(e: WheelEvent) {
  if (e.ctrlKey || e.metaKey) {
    view.value = zoomAt(
      view.value,
      e.offsetX,
      e.offsetY,
      view.value.zoom * Math.exp(-e.deltaY / 300)
    );
  } else {
    view.value = {
      ...view.value,
      tx: view.value.tx - e.deltaX,
      ty: view.value.ty - e.deltaY,
    };
  }
  following.value = null;
  sendView();
}

// ---- Tools --------------------------------------------------------------
const tool = ref<Tool>(app.canEdit ? "select" : "select");
const color = ref(STICKY_COLORS[hashOf(me.userId) % STICKY_COLORS.length]);
const width = ref(4);
const palette = computed(() =>
  tool.value === "sticky" || tool.value === "vote" ? STICKY_COLORS : INK_COLORS
);
watch(tool, (t, before) => {
  const sticky = (x: Tool) => x === "sticky" || x === "vote";
  if (sticky(t) !== sticky(before))
    color.value =
      palette.value[sticky(t) ? hashOf(me.userId) % palette.value.length : 0];
});
function pick(t: Tool) {
  if (!app.canEdit && t !== "select" && t !== "laser") return;
  const again = tool.value === t;
  tool.value = t;
  if (t === "shape" && !(again && shapesOpen.value)) return void openShapes();
  shapesOpen.value = false;
  svg.value?.focus();
}

// The shapes, beside their button, or above the tools on a phone.
const toolsBar = ref<HTMLElement | null>(null);
const shapesPanel = ref<InstanceType<typeof ShapesPanel> | null>(null);
const shapesOpen = ref(false);
const shapesTop = ref(0);
const changingKind = computed(() => tool.value !== "shape" && kindable.value);
async function openShapes() {
  shapesOpen.value = true;
  if (!changingKind.value) void loadTeam();
  await nextTick();
  placeShapes();
}
function placeShapes() {
  const panel = shapesPanel.value?.$el as HTMLElement | undefined;
  const button = toolsBar.value?.querySelector('[data-tool="shape"]');
  if (!panel || !button || !svg.value) return;
  const r = button.getBoundingClientRect();
  const y = r.top + r.height / 2 - svg.value.getBoundingClientRect().top;
  const h = panel.offsetHeight;
  shapesTop.value = Math.max(8, Math.min(size.h - h - 8, y - h / 2));
}
function closeShapes() {
  shapesOpen.value = false;
  svg.value?.focus();
}
watch(shapesOpen, (open) => {
  if (open) return;
  saving.value = null;
  notice.value = null;
});
function pickShape(r: Ready) {
  if (changingKind.value) setKind(r.kind, r);
  else {
    tool.value = "shape";
    shapeKind.value = r.kind;
    shapeSize.value = { w: r.w, h: r.h };
  }
  closeShapes();
}
watch(tool, (t) => {
  if (t !== "shape") shapesOpen.value = false;
});

// ---- Shapes to use again --------------------------------------------------
/** What the team of this board keeps; null when there is no team. */
const team = shallowRef<AppTeam | null>(null);
const teamShown = computed(
  () =>
    team.value && {
      name: team.value.name,
      canEdit: team.value.canEdit,
      shapes: keptIn(team.value, app.context.locale),
    }
);
const fromFile = shallowRef<Kept[]>([]);
const saving = shallowRef<El[] | null>(null);
const keeping = ref(false);
const notice = ref<{ text: string; names?: string[] } | null>(null);
const dropping = ref(false);
let asked = false;
async function loadTeam() {
  asked = true;
  try {
    team.value = await app.team();
    await nextTick();
    if (shapesOpen.value) placeShapes();
  } catch {
    // An Office older than this keeps nothing for a team.
  }
}
const canKeep = computed(
  () =>
    !!team.value?.canEdit &&
    selectedEls.value.some((e) => e.type !== "dot" && !e.locked)
);
const over = (t: TooMuch) => fill(w.kept.over[t.what], { n: t.n, max: t.max });

async function startSaving() {
  // The team's shapes are not in this board, where Office keeps its images.
  const all = await images.filled(selectedLive()).catch(() => null);
  if (!all) return showToast(w.kept.failed);
  const own = lifted(all);
  if (!own.length) return;
  const much = tooMuchIn(own);
  if (much) return showToast(over(much));
  saving.value = own;
  void openShapes();
}
/** Changes what the team keeps, then reads it again; false when it is refused. */
async function changeTeam(ops: AppOp[]): Promise<boolean> {
  keeping.value = true;
  try {
    for (const post of posts(ops)) await app.applyTeam(post);
    return true;
  } catch {
    showToast(w.kept.failed);
    return false;
  } finally {
    await loadTeam();
    keeping.value = false;
  }
}
async function saveShape(name: string) {
  if (!saving.value || !team.value || keeping.value) return;
  const shape = { id: newId("sv"), name, els: saving.value };
  const much = noRoom(team.value, [shape]);
  if (much) return showToast(over(much));
  if (!(await changeTeam([keep(shape)]))) return;
  closeShapes();
  showToast(w.kept.saved);
}
async function removeKept(shape: Kept) {
  if (!(await changeTeam([{ op: "del", id: shape.id }]))) return;
  showToast(fill(w.kept.removed, { name: shape.name }), () =>
    changeTeam([keep(shape)])
  );
}
function placeKept(shape: Kept) {
  const box = unionBox(shape.els.map((e) => bounds(e)));
  const c = viewCentre();
  const g = shape.els.length > 1 ? newId("g") : undefined;
  addCopies(
    shape.els.map((e) => ({
      ...e,
      author: me.userId,
      ...(g ? { group: g } : {}),
    })),
    Math.round(c.x - box.w / 2),
    Math.round(c.y - box.h / 2)
  );
  placed(shape.name);
}
function putReady(r: Ready) {
  shapeKind.value = r.kind;
  shapeSize.value = { w: r.w, h: r.h };
  tool.value = "shape";
  addShapeAtCenter(false);
  placed((w.shapes as Record<string, string>)[r.id]);
}
function placed(name: string) {
  tool.value = "select";
  announcement.value = fill(w.kept.put, { name });
  closeShapes();
}
function onDrop(e: DragEvent) {
  dropping.value = false;
  const files = [...(e.dataTransfer?.files ?? [])];
  if (!files.length || !app.canEdit) return;
  const pictures = files.filter((f) => IMAGE_TYPES.includes(f.type));
  if (!pictures.length) return void readFile(files[0]);
  const r = svg.value!.getBoundingClientRect();
  void addImages(
    pictures,
    toBoard(view.value, e.clientX - r.left, e.clientY - r.top)
  );
}
/** Shapes of a library go to the team; without one, or without room, they are
 * in the panel while the board is open. */
async function readFile(file: File) {
  if (!file.name.toLowerCase().endsWith(".excalidrawlib"))
    return showToast(w.kept.notLibrary);
  if (file.size > MAX_FILE)
    return showToast(
      over({
        what: "file",
        n: Math.ceil(file.size / 1000),
        max: MAX_FILE / 1000,
      })
    );
  const title = file.name.replace(/\.excalidrawlib$/i, "").slice(0, 40);
  const read = readLibrary(
    await file.text(),
    () => newId("sv"),
    (n) => `${title} ${n}`
  );
  if (!read) return showToast(w.kept.notLibrary);
  if (!read.shapes.length && !read.unread.length)
    return showToast(w.kept.noFile);
  await loadTeam();
  const n = read.shapes.length;
  const much = team.value?.canEdit
    ? noRoom(team.value, read.shapes)
    : n > MAX_SHAPES
      ? { what: "shapes" as const, n, max: MAX_SHAPES }
      : undefined;
  let text = n ? fill(w.kept.ready, { n }) : w.kept.noFile;
  if (n && team.value?.canEdit && !much) {
    if (!(await changeTeam(read.shapes.map(keep)))) return;
    text = fill(w.kept.added, { n });
  } else fromFile.value = [...read.shapes, ...fromFile.value];
  if (much) text = `${over(much)} ${text}`;
  if (read.unread.length) text += ` ${w.kept.unread}`;
  tool.value = "shape";
  await openShapes();
  notice.value = { text, names: read.unread };
}

// ---- Changes, undo ------------------------------------------------------
const toast = ref("");
/** What the message offers to take back. */
const toastUndo = shallowRef<(() => void) | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** commit shows ops at once and sends them; Undo takes them back together. */
async function commit(ops: AppOp[]) {
  if (!ops.length || !app.canEdit) return;
  const parts: AppOp[][] = [];
  for (let i = 0; i < ops.length; i += MAX_CHANGE_OPS)
    parts.push(ops.slice(i, i + MAX_CHANGE_OPS));
  await tried(Promise.all(parts.map((part) => app.change(part))));
}
const tried = (done: Promise<unknown>) => done.catch(() => showToast(w.failed));
const undo = () => tried(app.undo());
const redo = () => tried(app.redo());
function showToast(text: string, back?: () => unknown) {
  toast.value = text;
  toastUndo.value = back
    ? () => {
        toast.value = "";
        void back();
      }
    : null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ""), back ? 10_000 : 4000);
}
/** strip drops the in-memory id: the manifest allows only its own fields. */
function strip(el: Live | undefined): El | undefined {
  if (!el) return undefined;
  const rest: Record<string, unknown> = { ...el };
  delete rest.id;
  return rest as El;
}
const put = (id: string, element: El): AppOp => ({ op: "put", id, element });

// ---- Selection ----------------------------------------------------------
const selected = ref(new Set<string>());
const selectedBoxes = computed(() =>
  shown.value
    .filter((e) => selected.value.has(e.id))
    .map((e) => ({ id: e.id, ...bounds(e) }))
);
/** The selected elements as they are, dots left out. */
const selectedEls = computed(() =>
  els.value.filter((e) => selected.value.has(e.id) && e.type !== "dot")
);
// Whether to offer Save as a shape.
watch(
  () => app.canEdit && selected.value.size > 0,
  (some) => {
    if (some && !asked) void loadTeam();
  }
);
/** The middle of the selection toolbar, above the selection and kept in the
 * frame; at the bottom on a phone (null). */
const toolbarAt = computed(() => {
  if (phone.value || !selectedBoxes.value.length) return null;
  const z = view.value.zoom;
  const x0 = Math.min(...selectedBoxes.value.map((b) => b.x));
  const x1 = Math.max(...selectedBoxes.value.map((b) => b.x + b.w));
  const y0 = Math.min(...selectedBoxes.value.map((b) => b.y));
  const cx = ((x0 + x1) / 2) * z + view.value.tx;
  // Above the + and the handle that turns it.
  const top = y0 * z + view.value.ty - (pluses.value.length ? 108 : 56);
  return {
    x: cx,
    y: Math.max(56, Math.min(size.h - 56, top)),
  };
});
/** One style change for every selected element that takes it, in one post. */
function restyle(fields: Record<string, unknown>) {
  const ops = selectedEls.value.flatMap((e) => {
    const own = Object.fromEntries(
      Object.entries(fields).filter(([k]) =>
        styleFields(e.type).includes(k as never)
      )
    );
    return Object.keys(own).length
      ? [{ op: "patch", id: e.id, fields: own } as AppOp]
      : [];
  });
  void commit(ops);
}
/** Bring the selection to the front or send it to the back, keeping its order. */
function reorder(where: "front" | "back") {
  const sel = [...selectedEls.value].sort(byZ);
  const zs = where === "front" ? zFront(sel.length) : zBack(sel.length);
  void commit(
    sel.map(
      (e, i) => ({ op: "patch", id: e.id, fields: { z: zs[i] } }) as AppOp
    )
  );
}
/** Each selected element's outline, in its own rotation. */
const outlines = computed(() =>
  shown.value
    .filter((e) => selected.value.has(e.id))
    .map((e) => {
      const b = localBox(e);
      const rot = (e as { rot?: number }).rot;
      return {
        id: e.id,
        locked: !!(e as { locked?: boolean }).locked,
        b,
        tf: rot
          ? `rotate(${rot} ${b.x + b.w / 2} ${b.y + b.h / 2})`
          : undefined,
      };
    })
);
/** The handles: one element that turns gets its own 8 and a rotate handle;
 * several (or a stroke, an arrow) get the 8 of the box around them. */
const frame = computed(() => {
  if (
    !app.canEdit ||
    !selected.value.size ||
    moving.value ||
    selectionLocked.value
  )
    return null;
  const sel = shown.value.filter(
    (e) => selected.value.has(e.id) && e.type !== "dot"
  );
  if (!sel.length) return null;
  if (sel.length === 1 && turns(sel[0].type)) {
    const el = sel[0];
    const box = localBox(el);
    const rot = (el as { rot?: number }).rot ?? 0;
    const hs = el.type === "text" ? (["e", "w"] as Handle[]) : HANDLES;
    return {
      ids: [el.id],
      box,
      rot,
      many: false,
      rotate: true,
      tf: rot
        ? `rotate(${rot} ${box.x + box.w / 2} ${box.y + box.h / 2})`
        : undefined,
      handles: hs.map((h) => ({ h, ...handlePoint(box, h) })),
    };
  }
  const box = unionBox(sel.map(bounds));
  return {
    ids: sel.map((e) => e.id),
    box,
    rot: 0,
    many: sel.length > 1,
    rotate: false,
    tf: undefined,
    handles: HANDLES.map((h) => ({ h, ...handlePoint(box, h) })),
  };
});
function select(ids: string[], add = false) {
  const next = new Set(add ? selected.value : []);
  for (const id of withGroups(ids, els.value as El[])) {
    if (add && next.has(id)) next.delete(id);
    else next.add(id);
  }
  selected.value = next;
}
function deleteSelected() {
  const ids = [...selected.value].filter(
    (id) => byId.value.has(id) && !isLocked(id)
  );
  if (!ids.length) return;
  const dotIds = els.value
    .filter(
      (e) => e.type === "dot" && ids.includes((e as { target: string }).target)
    )
    .map((e) => e.id);
  selected.value = new Set();
  void commit(
    withBoundArrows([...ids, ...dotIds], els.value as El[]).map(
      (id) => ({ op: "del", id }) as AppOp
    )
  );
}
function nudge(dx: number, dy: number) {
  const ops = [...selected.value].flatMap((id) => {
    const el = isLocked(id) ? undefined : byId.value.get(id);
    return el
      ? [
          {
            op: "patch",
            id,
            fields: { x: Math.round(el.x + dx), y: Math.round(el.y + dy) },
          } as AppOp,
        ]
      : [];
  });
  void commit(ops);
}
function duplicate() {
  pasteCopies(selectedLive(), 24);
}
/** The selection as drawn: bound arrows where they are. */
function selectedLive(): El[] {
  return liveEls.value.filter((e) => selected.value.has(e.id)) as El[];
}
/** Puts copies of elements on the board, offset, selected, in one post. */
function pasteCopies(src: El[], offset: number) {
  addCopies(src, offset, offset);
}
function addCopies(src: El[], dx: number, dy: number) {
  const z = zFront(src.length);
  let order = nextOrder();
  let room = MAX_FRAMES - frames.value.length;
  const copies = cloneAll(
    src.filter((e) => e.type !== "frame" || room-- > 0),
    dx,
    dy,
    newId,
    () => z.shift()!,
    me.userId
  );
  for (const { el } of copies) if (el.type === "frame") el.order = order++;
  if (room < 0) showToast(fill(w.frames.many, { max: MAX_FRAMES }));
  if (!copies.length) return;
  void commit(copies.map((c) => put(c.id, c.el))).then(
    () => (selected.value = new Set(copies.map((c) => c.id)))
  );
}

// ---- Clipboard, groups, locks -------------------------------
/** What Ctrl+C took, and how many times it was pasted (each paste steps on). */
let clip: El[] = [];
let clipText = "";
let pastes = 0;
/** Ctrl+V waits for the browser's paste event; without one, it pastes the copy. */
let pasteFallback: ReturnType<typeof setTimeout> | undefined;
function copySelected() {
  clip = selectedLive().filter((e) => e.type !== "dot");
  clipText = clip
    .map((e) => (e as { text?: string }).text ?? "")
    .filter(Boolean)
    .join("\n");
  pastes = 0;
}
function pasteClip() {
  if (!clip.length) return;
  pastes++;
  pasteCopies(clip, 24 * pastes);
}
const inField = (e: Event) =>
  ["TEXTAREA", "INPUT", "OFFICE-TEXT"].includes(
    (e.target as HTMLElement)?.tagName
  );
function onCopy(e: ClipboardEvent) {
  if (inField(e) || editing.value || !selected.value.size) return;
  copySelected();
  if (clipText) e.clipboardData?.setData("text/plain", clipText);
  e.preventDefault();
}
function onPaste(e: ClipboardEvent) {
  if (editing.value || !app.canEdit || inField(e)) return;
  clearTimeout(pasteFallback);
  e.preventDefault();
  const pictures = [...(e.clipboardData?.files ?? [])].filter((f) =>
    IMAGE_TYPES.includes(f.type)
  );
  if (pictures.length) return void addImages(pictures);
  const text = e.clipboardData?.getData("text/plain") ?? "";
  if (clip.length && (!text || text === clipText)) return pasteClip();
  if (!text.trim()) return;
  addWords(text);
}
/** Shapes for a Mermaid text that is read, its words for any other. */
function addWords(text: string) {
  const kind = mermaidKind(text);
  if (kind && pasteMermaid(text)) return;
  if (pasteWords(text.trim()) && kind)
    showToast(fill(w.mermaid.notRead, { kinds: READ_KINDS.join(", ") }));
}
/** A note, or a text when it is too long for one. Never cut. */
function pasteWords(text: string): boolean {
  const c = viewCentre();
  const n = text.length;
  if (n > maxText("text")) {
    showToast(fill(w.pasteTooLong, { n, max: maxText("text") }));
    return false;
  }
  if (n <= maxText("sticky"))
    void addSticky(c.x - STICKY_SIZE / 2, c.y - STICKY_SIZE / 2, false, text);
  else {
    const id = newId("tx");
    void commit([
      put(id, {
        type: "text",
        x: Math.round(c.x - 250),
        y: Math.round(c.y - 100),
        w: 500,
        z: zTop(),
        text,
        size: 16,
        color: color.value,
        author: me.userId,
      } as TextEl),
    ]);
    justMade(id);
  }
  return true;
}
/** Shapes and arrows for a Mermaid text; false when it is not read. */
function pasteMermaid(text: string): boolean {
  let g: Graph;
  try {
    g = readMermaid(text);
    if (!g.nodes.length) return false;
    checkSize(g);
  } catch (e) {
    if (!(e instanceof GraphTooLarge)) return false;
    showToast(tooLarge(e));
    return true;
  }
  const at = beside(g);
  const made = elementsOf(g, at.x, at.y, newId, me.userId);
  void commit(made.map((m) => put(m.id, m.el)));
  selected.value = new Set(
    made.filter((m) => m.el.type === "shape").map((m) => m.id)
  );
  tool.value = "select";
  svg.value?.focus();
  fitAll();
  announcement.value = fill(w.mermaid.read, { n: g.nodes.length });
  return true;
}
const tooLarge = (e: GraphTooLarge) =>
  fill(w.mermaid.tooLarge[e.what], { n: e.size, max: e.limit });
/** The middle of the place for a diagram: right of what is there. */
function beside(g: Graph): { x: number; y: number } {
  if (!els.value.length) return viewCentre();
  const all = unionBox(liveEls.value.map((e) => bounds(e)));
  const own = unionBox(
    elementsOf(g, 0, 0, (p) => p, "")
      .filter((m) => m.el.type !== "arrow")
      .map((m) => bounds(m.el))
  );
  return { x: all.x + all.w + 120 + own.w / 2, y: all.y + all.h / 2 };
}

// ---- What an AI agent proposes ------------------------------------------
const proposed = computed(() => {
  for (const s of store.suggestions.value) {
    const g = sound({ ...s, line: "elbow" });
    if (!g.nodes.length) continue;
    const at = beside(g);
    let n = 0;
    const made = elementsOf(g, at.x, at.y, (p) => `${p}-${n++}`, "");
    return {
      id: s.id,
      title: s.title,
      says: s.authorAgent
        ? fill(w.proposal.titleBy, { name: s.authorAgent })
        : w.proposal.title,
      shapes: g.nodes.length,
      graph: g,
      at,
      shown: resolveArrows(made.map((m) => ({ ...m.el, id: m.id }) as Live)),
    };
  }
  return undefined;
});
watch(
  () => proposed.value?.id,
  (id) => {
    if (id) announcement.value = proposed.value!.says;
  },
  { flush: "post" }
);
function showProposal() {
  const all = proposed.value?.shown;
  if (all) fitTo(all);
}
function accept() {
  const p = proposed.value;
  if (!p) return;
  const made = elementsOf(p.graph, p.at.x, p.at.y, newId, me.userId);
  void commit([{ op: "del", id: p.id }, ...made.map((m) => put(m.id, m.el))]);
  selected.value = new Set(
    made.filter((m) => m.el.type === "shape").map((m) => m.id)
  );
  tool.value = "select";
  svg.value?.focus();
}
function decline() {
  const p = proposed.value;
  if (p) void commit([{ op: "del", id: p.id }]);
  svg.value?.focus();
}
function viewCentre() {
  const z = view.value.zoom;
  return {
    x: (size.w / 2 - view.value.tx) / z,
    y: (size.h / 2 - view.value.ty) / z,
  };
}
const imageField = ref<HTMLInputElement | null>(null);
function pickedImages() {
  const files = [...(imageField.value!.files ?? [])];
  imageField.value!.value = "";
  svg.value?.focus();
  void addImages(files);
}
/** How many are on their way to Office. */
const adding = ref(0);
type Taken = Pick<ImageEl, "image" | "w" | "h"> & { src?: string };
/** Images side by side round a point, in one Undo. */
async function addImages(files: File[], at?: { x: number; y: number }) {
  if (!files.length) return;
  if (files.length > MAX_ADDED)
    return showToast(fill(w.image.many, { n: files.length, max: MAX_ADDED }));
  const taken: Taken[] = [];
  let why = "";
  adding.value += files.length;
  for (const file of files) {
    try {
      taken.push(await take(file, taken));
    } catch (e) {
      why = whyNot((e as { code?: string })?.code);
    } finally {
      adding.value--;
    }
  }
  if (taken.length) {
    const GAP = 24;
    const shown = taken.map((t) => ({ ...t, ...fitImage(t.w, t.h, 480) }));
    const c = at ?? viewCentre();
    let x = c.x - shown.reduce((n, s) => n + s.w + GAP, -GAP) / 2;
    const z = zFront(shown.length);
    const ops = shown.map((s) => {
      const op = put(newId("image"), {
        type: "image",
        ...s,
        x: Math.round(x),
        y: Math.round(c.y - s.h / 2),
        z: z.shift()!,
        author: me.userId,
      } as El);
      x += s.w + GAP;
      return op;
    });
    await commit(ops);
    tool.value = "select";
    selected.value = new Set(ops.map((o) => o.id));
    announcement.value = w.image.added;
  }
  if (why) showToast(why);
}
function whyNot(code?: string) {
  if (code === "not_an_image") return w.image.unreadable;
  if (code === "file_too_large") return w.image.tooLarge;
  if (code === "app_images_limit") return w.image.limit;
  if (code === "rate_limited") return w.image.often;
  if (code === "no_room") return w.image.noRoom;
  return w.image.failed;
}
async function take(file: File, before: Taken[]): Promise<Taken> {
  try {
    const { id, width, height } = await app.addImage(file);
    return { image: id, w: width, h: height };
  } catch (e) {
    // Office keeps none for a guest: theirs goes in the board itself.
    if ((e as { code?: string })?.code !== "not_available") throw e;
    return inBoard(file, before);
  }
}
/** An image as a PNG or JPEG data URL, at most 1600 px, if the board has room. */
async function inBoard(file: File, before: Taken[]): Promise<Taken> {
  const bmp = await createImageBitmap(file).catch(() => {
    throw { code: "not_an_image" };
  });
  const fit = fitImage(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = fit.w;
  canvas.height = fit.h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, fit.w, fit.h);
  const png = canvas.toDataURL("image/png");
  const jpeg = canvas.toDataURL("image/jpeg", 0.85);
  const src =
    file.type === "image/png" && png.length <= jpeg.length * 1.5 ? png : jpeg;
  const used = JSON.stringify([els.value, before]).length;
  if (src.length > 1_500_000 || used + src.length > MAX_BOARD_BYTES)
    throw { code: "no_room" };
  return { src, ...fit };
}
/** The one image that is selected, to say what it shows. */
const oneImage = computed(() => {
  const [el, more] = selectedEls.value;
  return el?.type === "image" && !more && !el.locked ? el : undefined;
});
async function describeImage() {
  const id = oneImage.value!.id;
  side.value = null;
  outlineOpen.value = true;
  await nextTick();
  outlineField(id)?.focus();
}
function isLocked(id: string) {
  return !!(byId.value.get(id) as { locked?: boolean } | undefined)?.locked;
}
/** Ctrl+G groups the selection; Ctrl+Shift+G takes it apart. */
function group(apart: boolean) {
  const sel = [...selected.value]
    .map((id) => byId.value.get(id))
    .filter(Boolean) as Live[];
  if (apart) {
    const grouped = sel.filter((e) => (e as { group?: string }).group);
    if (!grouped.length) return;
    void commit(
      grouped.map((e) => {
        const rest = { ...strip(e) } as El & { group?: string };
        delete rest.group;
        return put(e.id, rest as El);
      })
    );
    return;
  }
  if (sel.length < 2) return;
  const g = newId("g");
  void commit(
    sel.map((e) => ({ op: "patch", id: e.id, fields: { group: g } }) as AppOp)
  );
}
/** Lock the selection, or unlock it when any of it is locked. */
function toggleLock() {
  const ids = [...selected.value].filter((id) => byId.value.has(id));
  const lock = !ids.some(isLocked);
  void commit(
    ids.map((id) => ({ op: "patch", id, fields: { locked: lock } }) as AppOp)
  );
}
const selectionLocked = computed(() => [...selected.value].some(isLocked));

// ---- Editing text -------------------------------------------------------
const editing = ref<string | null>(null);
const editText = ref("");
const editor = ref<OfficeText | null>(null);
const editingEl = computed(
  () =>
    (editing.value ? byId.value.get(editing.value) : undefined) as
      Sticky | TextEl | undefined
);
const editorStyle = computed(() => {
  const el = editingEl.value;
  if (!el) return {};
  const z = view.value.zoom;
  if (el.type !== "sticky" && el.type !== "text") {
    // Text inside a shape, or an arrow's label.
    const o = el as El & { kind?: string; size?: number };
    const b =
      o.type === "arrow"
        ? labelBox(o)
        : textBox(
            o.type === "shape" ? (o.kind ?? "rect") : o.type,
            localBox(o)
          );
    return {
      left: `${b.x * z + view.value.tx}px`,
      top: `${b.y * z + view.value.ty}px`,
      width: `${b.w * z}px`,
      height: `${b.h * z}px`,
      fontSize: `${(o.size ?? 18) * z}px`,
      background: "hsl(var(--background) / 0.85)",
      color: "hsl(var(--foreground))",
      textAlign: "center" as const,
    };
  }
  // Exactly over the element at any zoom and rotation; a text
  // grows with what is typed.
  const own = localBox(el);
  const b = el.type === "text" ? { ...own, ...grownText(el) } : own;
  const rot = (el as { rot?: number }).rot ?? 0;
  return {
    left: `${b.x * z + view.value.tx}px`,
    top: `${b.y * z + view.value.ty}px`,
    width: `${b.w * z}px`,
    height: `${b.h * z}px`,
    fontSize: `${(el.type === "sticky" ? (el.size ?? stickyFont(el)) : el.size) * z}px`,
    background: el.type === "sticky" ? el.color : "transparent",
    color: el.type === "text" ? el.color : "#1a1a1a",
    transform: rot ? `rotate(${rot}deg)` : undefined,
    padding: el.type === "sticky" ? `${14 * z}px` : `0 ${2 * z}px`,
  };
});
/** The element as it was last here: for who writes in one that goes. */
let written: Live | undefined;
watch(editingEl, (el) => el && (written = el as Live), { flush: "sync" });
async function startEdit(id: string) {
  if (editing.value) finishEdit();
  const el = byId.value.get(id);
  if (editing.value || !el || !takesText(el.type)) return;
  if (!app.canEdit || isLocked(id)) return;
  editing.value = id;
  editText.value = (el as { text?: string }).text ?? "";
  await nextTick();
  const field = editor.value;
  if (!field) return;
  field.join(app, { id, field: "text" });
  field.select();
  field.focus();
}
const tooLong = () =>
  !!editingEl.value &&
  [...editText.value].length > maxText(editingEl.value.type);
/** What is typed is kept as it goes, unless it is too long. */
function typed() {
  editText.value = editor.value?.value ?? "";
  app.setUnsaved(tooLong());
}
/** Too long, it stays open with all that was typed. */
function finishEdit() {
  const id = editing.value;
  if (!id || tooLong()) return;
  const empty = editingEl.value?.type === "text" && !editText.value.trim();
  leaveText();
  // Somebody else may be about to write in it.
  if (empty && !writers.value.has(id)) void commit([{ op: "del", id }]);
  svg.value?.focus();
}
function leaveText() {
  editor.value?.leave();
  editing.value = null;
  app.setUnsaved(false);
}
/** Going to another window is not leaving it: that is known once the focus
 * went there. */
function blurred() {
  const id = editing.value;
  setTimeout(() => {
    const here = document.activeElement === editor.value;
    if (document.hasFocus() && editing.value === id && !here) finishEdit();
  });
}
/** Before the editor has the key: Enter ends all but a text. */
function onEditorKey(e: KeyboardEvent) {
  if (e.isComposing) return;
  if (e.key === "Tab") return onEditorTab(e);
  const ends =
    e.key === "Escape" ||
    (e.key === "Enter" &&
      !(e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) &&
      editingEl.value?.type !== "text");
  if (!ends) return;
  e.preventDefault();
  e.stopPropagation();
  finishEdit();
}
/** Somebody took off what this person writes in: they can have it back. */
function lost() {
  const was = written;
  leaveText();
  if (was) showToast(w.lost, () => commit([put(was.id, strip(was)!)]));
}
/** The field says it while it is open. */
function notTaken(e: Event) {
  if (!(e.target as Element).isConnected) showToast(w.failed);
}
const writers = shallowRef(app.editing);
app.onEditing(() => (writers.value = app.editing));
/** Where others write, but for the element open here, which has their carets. */
const writing = computed(() =>
  [...writers.value].flatMap(([id, who]) => {
    const el = shown.value.find((e) => e.id === id);
    if (!el || !who.length || id === editing.value) return [];
    const b = el.type === "arrow" ? labelBox(el) : bounds(el);
    const { zoom, tx, ty } = view.value;
    return {
      id,
      says: fill(who.length > 1 ? w.writeMore : w.writes, {
        name: who[0]!.name,
        n: who.length - 1,
      }),
      style: {
        borderColor: who[0]!.color,
        transform: `translate(${b.x * zoom + tx}px, ${(b.y + b.h) * zoom + ty + 4}px)`,
      },
    };
  })
);
function setText(id: string, text: string) {
  const field = byId.value.get(id)?.type === "image" ? "alt" : "text";
  void commit([{ op: "patch", id, fields: { [field]: text } }]);
}

// ---- Making things ------------------------------------------------------
/** As in draw.io: what was just made is selected and the tool goes back to
 * Select. Pen, highlighter, eraser, dots and laser stay on: they are used in runs. */
const ONE_SHOT: Tool[] = [
  "sticky",
  "text",
  "rect",
  "ellipse",
  "shape",
  "arrow",
];
function justMade(id: string) {
  selected.value = new Set([id]);
  if (ONE_SHOT.includes(tool.value)) tool.value = "select";
}
async function addSticky(x: number, y: number, edit = true, text = "") {
  const id = newId("st");
  await commit([
    put(id, {
      type: "sticky",
      x: Math.round(x),
      y: Math.round(y),
      w: STICKY_SIZE,
      h: STICKY_SIZE,
      z: zTop(),
      text,
      color:
        tool.value === "sticky"
          ? color.value
          : STICKY_COLORS[hashOf(me.userId) % STICKY_COLORS.length],
      author: me.userId,
    }),
  ]);
  justMade(id);
  if (edit) void startEdit(id);
}
function addStickyAtCenter() {
  const c = toBoard(view.value, size.w / 2, size.h / 2);
  void addSticky(
    c.x - STICKY_SIZE / 2 + jitter(),
    c.y - STICKY_SIZE / 2 + jitter()
  );
}
/** addStickyIn puts a sticky in the next free place of a section. */
function addStickyIn(section?: Section) {
  if (!section) return addStickyAtCenter();
  const gap = 20,
    size2 = STICKY_SIZE;
  const cols = Math.max(1, Math.floor((section.w - gap) / (size2 + gap)));
  const taken = els.value.filter((e) => e.type === "sticky").map(bounds);
  for (let i = 0; i < 60; i++) {
    const x = section.x + gap + (i % cols) * (size2 + gap);
    const y = section.y + 60 + Math.floor(i / cols) * (size2 + gap);
    const box = { x: x + 2, y: y + 2, w: size2 - 4, h: size2 - 4 };
    if (!taken.some((t) => overlaps(t, box)))
      return void addSticky(x, y, !outlineOpen.value);
  }
  void addSticky(section.x + gap, section.y + 60, !outlineOpen.value);
}
async function addText(x: number, y: number) {
  const id = newId("tx");
  await commit([
    put(id, {
      type: "text",
      x: Math.round(x),
      y: Math.round(y),
      z: zTop(),
      text: "",
      size: 24,
      color: color.value,
      author: me.userId,
    } as TextEl),
  ]);
  justMade(id);
  void startEdit(id);
}
function toggleDot(x: number, y: number) {
  const s = stickyAt(els.value, x, y);
  if (!s) return;
  const sid = s.id as string;
  const own = dots.value.mine.find((d) => d.target === sid);
  if (own) return void commit([{ op: "del", id: own.id as string }]);
  if (dots.value.mine.length >= MAX_DOTS)
    return showToast(fill(w.votesLeft, { n: 0, max: MAX_DOTS }));
  const n = dots.value.count.get(sid) ?? 0;
  void commit([
    put(
      `dot:${me.userId.replace(/[^A-Za-z0-9_-]/g, "_")}:${sid}`.slice(0, 80),
      {
        type: "dot",
        target: sid,
        x: Math.round(s.x + 24 + (n % 6) * 26),
        y: Math.round(s.y + s.h - 20),
        z: zTop(),
        color: me.color.match(/^#[0-9a-fA-F]{6}$/) ? me.color : "#1e2b43",
        author: me.userId,
      } as El
    ),
  ]);
}

// ---- Pointer ------------------------------------------------------------
type Drag =
  | {
      kind: "pan";
      sx: number;
      sy: number;
      tx: number;
      ty: number;
      tap?: { x: number; y: number };
    }
  | { kind: "move"; x0: number; y0: number; ids: Set<string> }
  | {
      kind: "transform";
      handle: Handle | "rotate";
      x0: number;
      y0: number;
      box: Box;
      rot: number;
      single: boolean;
      orig: Live[];
    }
  | { kind: "marquee" }
  | { kind: "draw" }
  | { kind: "shape"; x0: number; y0: number }
  | { kind: "erase" }
  | { kind: "laser" }
  | {
      kind: "pinch";
      d0: number;
      z0: number;
      mid: { x: number; y: number };
      v0: View;
    };
let drag: Drag | null = null;
const pointers = new Map<number, { x: number; y: number }>();
const draft = shallowRef<
  | ((Stroke | (El & { w: number; h: number }) | El) & Record<string, unknown>)
  | null
>(null);
const marquee = ref<{ x0: number; y0: number; x1: number; y1: number } | null>(
  null
);
const spaceDown = ref(false);
const myLaser = ref<{ x: number; y: number; at: number } | null>(null);

function point(e: PointerEvent) {
  const r = svg.value!.getBoundingClientRect();
  const sx = e.clientX - r.left,
    sy = e.clientY - r.top;
  return { sx, sy, ...toBoard(view.value, sx, sy) };
}

function down(e: PointerEvent) {
  shapesOpen.value = false;
  finishEdit();
  if (editing.value) return;
  svg.value?.setPointerCapture(e.pointerId);
  const p = point(e);
  pointers.set(e.pointerId, { x: p.sx, y: p.sy });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    drag = {
      kind: "pinch",
      d0: Math.hypot(a.x - b.x, a.y - b.y),
      z0: view.value.zoom,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      v0: { ...view.value },
    };
    draft.value = null;
    return;
  }
  const touch = e.pointerType === "touch";
  const t = !app.canEdit && tool.value !== "laser" ? "select" : tool.value;
  if (e.button === 1 || spaceDown.value) return startPan(p);
  following.value = null;

  if (frame.value && (e.target as Element).getAttribute?.("data-handle")) {
    const f = frame.value;
    drag = {
      kind: "transform",
      handle: (e.target as Element).getAttribute("data-handle") as
        Handle | "rotate",
      x0: p.x,
      y0: p.y,
      box: { ...f.box },
      rot: f.rot,
      single: !f.many && f.rotate,
      orig: f.ids.map((id) => byId.value.get(id)!).filter(Boolean),
    };
    return;
  }
  switch (t) {
    case "select": {
      const h = hit(liveEls.value, p.x, p.y);
      if (h && app.canEdit) {
        if (!selected.value.has(h.id as string))
          select([h.id as string], e.shiftKey);
        else if (e.shiftKey) select([h.id as string], true);
        const free = [...selected.value].filter((id) => !isLocked(id));
        drag = { kind: "move", x0: p.x, y0: p.y, ids: new Set(free) };
      } else if (touch || !app.canEdit) {
        if (!e.shiftKey) selected.value = new Set();
        startPan(p);
      } else {
        if (!e.shiftKey) selected.value = new Set();
        drag = { kind: "marquee" };
        marquee.value = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      }
      return;
    }
    case "pen":
    case "highlighter": {
      const points: number[] = [];
      addPoint(points, 0, 0);
      draft.value = {
        type: "stroke",
        x: Math.round(p.x),
        y: Math.round(p.y),
        z: zTop(),
        points,
        width:
          t === "highlighter" ? Math.max(12, width.value * 3) : width.value,
        tool: t,
        color: color.value,
        author: me.userId,
      };
      drag = { kind: "draw" };
      return;
    }
    case "eraser":
      drag = { kind: "erase" };
      eraseAt(p.x, p.y);
      return;
    case "shape":
      draft.value = {
        type: "shape",
        kind: shapeKind.value,
        x: p.x,
        y: p.y,
        w: 0,
        h: 0,
        z: zTop(),
        color: color.value,
        author: me.userId,
      };
      drag = { kind: "shape", x0: p.x, y0: p.y };
      return;
    case "frame":
      draft.value = {
        type: "frame",
        x: p.x,
        y: p.y,
        w: 0,
        h: 0,
        z: zTop(),
        name: "",
        order: 0,
      } as El;
      drag = { kind: "shape", x0: p.x, y0: p.y };
      return;
    case "rect":
    case "ellipse":
      draft.value = {
        type: t,
        x: p.x,
        y: p.y,
        w: 0,
        h: 0,
        z: zTop(),
        color: color.value,
        author: me.userId,
      };
      drag = { kind: "shape", x0: p.x, y0: p.y };
      return;
    case "arrow": {
      const src = bindTarget(p.x, p.y);
      draft.value = {
        type: "arrow",
        x: Math.round(p.x),
        y: Math.round(p.y),
        points: [0, 0, 0, 0],
        z: zTop(),
        color: color.value,
        author: me.userId,
        ...(src ? { from: src.id } : {}),
      };
      drag = { kind: "shape", x0: p.x, y0: p.y };
      return;
    }
    case "laser":
      drag = { kind: "laser" };
      laserAt(p.x, p.y);
      return;
    default:
      // sticky, text, vote: a tap acts, a drag on a phone moves around.
      drag = {
        kind: "pan",
        sx: p.sx,
        sy: p.sy,
        tx: view.value.tx,
        ty: view.value.ty,
        tap: { x: p.x, y: p.y },
      };
  }
}

function startPan(p: { sx: number; sy: number }) {
  drag = {
    kind: "pan",
    sx: p.sx,
    sy: p.sy,
    tx: view.value.tx,
    ty: view.value.ty,
  };
}

function move(e: PointerEvent) {
  const p = point(e);
  if (pointers.has(e.pointerId))
    pointers.set(e.pointerId, { x: p.sx, y: p.sy });
  sendCursor(p.x, p.y, presenceOf(drag));
  if (!drag) hoverAt(p.x, p.y);
  if (!drag || drag.kind === "shape")
    hoverAnchor(p.x, p.y, (draft.value as { from?: string } | null)?.from);
  if (!drag) return;
  switch (drag.kind) {
    case "pinch": {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const v = zoomAt(
        drag.v0,
        drag.mid.x,
        drag.mid.y,
        drag.z0 * (d / (drag.d0 || 1))
      );
      view.value = {
        ...v,
        tx: v.tx + mid.x - drag.mid.x,
        ty: v.ty + mid.y - drag.mid.y,
      };
      return;
    }
    case "pan":
      if (drag.tap && Math.hypot(p.sx - drag.sx, p.sy - drag.sy) > 6)
        drag.tap = undefined;
      if (!drag.tap)
        view.value = {
          ...view.value,
          tx: drag.tx + p.sx - drag.sx,
          ty: drag.ty + p.sy - drag.sy,
        };
      sendView();
      return;
    case "move": {
      let dx = p.x - drag.x0,
        dy = p.y - drag.y0;
      let found: Guide[] = [];
      if (!e.altKey) {
        // Line up with the nearest edge or centre; Alt turns it off.
        const start = unionBox(
          [...drag.ids]
            .map((id) => byId.value.get(id))
            .filter(Boolean)
            .map((el) => bounds(el!))
        );
        const sn = snap(
          { ...start, x: start.x + dx, y: start.y + dy },
          snapTargets(drag.ids),
          view.value.zoom
        );
        dx += sn.dx;
        dy += sn.dy;
        found = sn.guides;
      }
      setGuides(found);
      moving.value = { dx, dy, ids: drag.ids };
      return;
    }
    case "transform":
      preview.value = transformed(drag, p.x, p.y, e.shiftKey, e.altKey);
      return;
    case "marquee":
      if (marquee.value) marquee.value = { ...marquee.value, x1: p.x, y1: p.y };
      return;
    case "draw": {
      const d = draft.value as Stroke;
      if (addPoint(d.points, p.x - d.x, p.y - d.y)) {
        draft.value = { ...d, points: d.points };
        sendDrawing(d);
      }
      return;
    }
    case "shape": {
      const d = draft.value!;
      if (d.type === "arrow")
        draft.value = {
          ...d,
          points: [0, 0, Math.round(p.x - d.x), Math.round(p.y - d.y)],
        } as never;
      else
        draft.value = {
          ...d,
          x: Math.min(drag.x0, p.x),
          y: Math.min(drag.y0, p.y),
          w: Math.abs(p.x - drag.x0),
          h: Math.abs(p.y - drag.y0),
        } as never;
      return;
    }
    case "erase":
      eraseAt(p.x, p.y);
      return;
    case "laser":
      laserAt(p.x, p.y);
  }
}

function up(e: PointerEvent) {
  pointers.delete(e.pointerId);
  const d = drag;
  drag = null;
  if (!d) return;
  const p = point(e);
  switch (d.kind) {
    case "pinch":
      return;
    case "pan":
      if (d.tap) {
        if (tool.value === "sticky")
          void addSticky(d.tap.x - STICKY_SIZE / 2, d.tap.y - STICKY_SIZE / 2);
        else if (tool.value === "text") void addText(d.tap.x, d.tap.y - 12);
        else if (tool.value === "vote") toggleDot(d.tap.x, d.tap.y);
      }
      return;
    case "move": {
      const m = moving.value;
      moving.value = null;
      guides.value = [];
      if (m) settle(m.ids);
      say({ drag: null, pv: null });
      if (!m || (Math.abs(m.dx) < 1 && Math.abs(m.dy) < 1)) return;
      const ids = new Set(m.ids);
      // A section or a frame carries what is in it; a sticky carries its dots.
      for (const id of m.ids) {
        const el = byId.value.get(id);
        if (el?.type === "section" || el?.type === "frame")
          for (const o of els.value)
            if (
              (o.type !== "section" || el.type === "frame") &&
              o.id !== id &&
              overlaps(bounds(el), bounds(o)) &&
              insideBox(bounds(el), bounds(o))
            )
              ids.add(o.id);
      }
      for (const o of els.value)
        if (o.type === "dot" && ids.has((o as { target: string }).target))
          ids.add(o.id);
      void commit(
        [...ids].flatMap((id) => {
          const el = byId.value.get(id);
          return el
            ? [
                {
                  op: "patch",
                  id,
                  fields: {
                    x: Math.round(el.x + m.dx),
                    y: Math.round(el.y + m.dy),
                  },
                } as AppOp,
              ]
            : [];
        })
      );
      return;
    }
    case "transform": {
      const pv = preview.value;
      preview.value = null;
      guides.value = [];
      if (pv) settle(Object.keys(pv));
      say({ drag: null, pv: null });
      if (pv)
        void commit(
          Object.entries(pv).map(
            ([id, fields]) => ({ op: "patch", id, fields }) as AppOp
          )
        );
      return;
    }
    case "marquee": {
      const m = marquee.value;
      marquee.value = null;
      if (!m) return;
      const box = {
        x: Math.min(m.x0, m.x1),
        y: Math.min(m.y0, m.y1),
        w: Math.abs(m.x1 - m.x0),
        h: Math.abs(m.y1 - m.y0),
      };
      if (box.w < 3 && box.h < 3) return;
      select(
        els.value
          .filter(
            (e) =>
              e.type !== "dot" &&
              e.type !== "section" &&
              e.type !== "frame" &&
              insideBox(box, bounds(e))
          )
          .map((e) => e.id),
        e.shiftKey
      );
      return;
    }
    case "draw": {
      const s = draft.value as Stroke;
      draft.value = null;
      sendDrawing(null);
      if (s.points.length >= 2)
        void commit([
          put(newId("sk"), {
            ...s,
            points: s.points.length === 2 ? [0, 0, 1, 1] : s.points,
          }),
        ]);
      return;
    }
    case "shape": {
      const s = draft.value!;
      draft.value = null;
      if (s.type === "arrow") {
        const pts = (s as { points: number[] }).points;
        anchorAt.value = null;
        if (Math.hypot(pts[2], pts[3]) < 8) return;
        const from = (s as { from?: string }).from;
        const dst = bindTarget(p.x, p.y, from);
        const id = newId("ar");
        void commit([put(id, (dst ? { ...s, to: dst.id } : s) as El)]);
        justMade(id);
      } else {
        const sh = s as El & { w: number; h: number };
        const small = sh.w < 8 && sh.h < 8;
        if (sh.type === "frame") {
          tool.value = "select";
          if (small) return void addFrame();
          return void makeFrame(sh);
        }
        const usual = sh.type === "shape" ? shapeSize.value : { w: 120, h: 80 };
        const id = newId(sh.type);
        void commit([
          put(id, {
            ...sh,
            x: Math.round(small ? p.x - usual.w / 2 : sh.x),
            y: Math.round(small ? p.y - usual.h / 2 : sh.y),
            w: Math.round(small ? usual.w : sh.w),
            h: Math.round(small ? usual.h : sh.h),
          } as El),
        ]);
        justMade(id);
      }
      return;
    }
    case "erase": {
      const ids = withBoundArrows([...erasing], els.value as El[]);
      erasing.clear();
      if (ids.length)
        void commit(ids.map((id) => ({ op: "del", id }) as AppOp));
      return;
    }
  }
}

function cancel(e: PointerEvent) {
  pointers.delete(e.pointerId);
  drag = null;
  draft.value = null;
  moving.value = null;
  preview.value = null;
  guides.value = [];
  marquee.value = null;
  erasing.clear();
  sendDrawing(null);
}

function dblclick(e: MouseEvent) {
  const p = toBoard(view.value, e.offsetX, e.offsetY);
  const h = hit(liveEls.value, p.x, p.y);
  if (h && takesText(h.type)) void startEdit(h.id as string);
  else if (!h && app.canEdit && tool.value === "select")
    void addSticky(p.x - STICKY_SIZE / 2, p.y - STICKY_SIZE / 2);
}

const insideBox = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

function eraseAt(x: number, y: number) {
  const h = hit(
    liveEls.value.filter(
      (e) => !erasing.has(e.id) && !["section", "frame"].includes(e.type)
    ),
    x,
    y,
    8 / view.value.zoom
  );
  if (h) erasing.add(h.id as string);
}

// ---- Diagrams, step by step ---------------------------------------------
const hasFlow = computed(() => links(els.value).length > 0);
const oneNode = computed(() => {
  const [el] = selectedEls.value;
  return selected.value.size === 1 && isNode(el) ? el : undefined;
});
const pluses = computed(() => {
  const el = oneNode.value;
  if (!el || !app.canEdit || tool.value !== "select") return [];
  if (moving.value || preview.value) return [];
  const { zoom, tx, ty } = view.value;
  // Too small to work on: they would cover the shapes beside it.
  if (Math.min(el.w * zoom, el.h * zoom * 2) < 60) return [];
  // Not where the tools cover it.
  const left = phone.value ? 12 : 84,
    bottom = size.h - (phone.value ? 84 : 12);
  return plusAt(el, 26 / zoom, 52 / zoom)
    .map((p) => ({
      side: p.side,
      x: p.x * zoom + tx,
      y: p.y * zoom + ty,
    }))
    .filter((p) => p.x > left && p.x < size.w - 12 && p.y > 12 && p.y < bottom);
});
/** Moves the view just enough to show a box. */
function reveal(b: Box) {
  const { zoom, tx, ty } = view.value;
  const shift = (from: number, len: number, room: number, before: number) => {
    const end = from + len;
    if (from < before) return before - from;
    return end > room - 70 ? Math.max(before - from, room - 70 - end) : 0;
  };
  view.value = {
    zoom,
    tx: tx + shift(b.x * zoom + tx, b.w * zoom, size.w, phone.value ? 16 : 84),
    ty: ty + shift(b.y * zoom + ty, b.h * zoom, size.h, 70),
  };
}
/** The next shape on a side of one, linked to it, or to `linked`. */
function putNext(from: Node, side: Side, linked: Node | undefined): string {
  const at = nextPlace(from, side, liveEls.value);
  const id = newId("sh");
  const ops = [
    put(id, {
      ...likeness(from),
      x: at.x,
      y: at.y,
      z: zTop(),
      ...(from.type === "sticky" ? { text: "" } : {}),
      author: me.userId,
    } as El),
  ];
  if (linked)
    ops.push(
      put(newId("ar"), {
        type: "arrow",
        x: at.x,
        y: at.y,
        points: [0, 0, 0, 0],
        z: zTop(),
        color: linked.type === "sticky" ? INK_COLORS[0] : linked.color,
        author: me.userId,
        from: linked.id,
        to: id,
        ...linkLike(linked.id, els.value),
      } as El)
    );
  // Not awaited: what is typed next must not wait for the server.
  void commit(ops);
  following.value = null;
  reveal(at);
  announcement.value = w.flow.added;
  return id;
}
function addNext(side?: Side) {
  const from = oneNode.value;
  if (!from) return;
  const id = putNext(from, side ?? wayOn(from.id, liveEls.value), from);
  justMade(id);
  void startEdit(id);
}
/** One more beside it, after the same shape. */
function addSibling() {
  const el = oneNode.value;
  const parent = el && parentOf(el.id, els.value);
  if (!el || !parent) return;
  const way = wayOn(el.id, liveEls.value);
  const across = way === "right" || way === "left" ? "bottom" : "right";
  const id = putNext(el, across, parent);
  justMade(id);
  void startEdit(id);
}
function toParent() {
  const el = oneNode.value;
  const parent = el && parentOf(el.id, els.value);
  if (!parent) return false;
  select([parent.id]);
  reveal(bounds(parent));
  announcement.value = textOf(parent) || w.flow.noText;
  return true;
}
/** Tab while typing in a shape: its text is kept, then as on the shape. */
function onEditorTab(e: KeyboardEvent) {
  const id = editing.value;
  if (!id || !isNode(byId.value.get(id))) return;
  e.preventDefault();
  e.stopPropagation();
  finishEdit();
  if (editing.value) return;
  selected.value = new Set([id]);
  if (e.shiftKey) toParent();
  else addNext();
}
const textOf = (e: Live | El) => ((e as { text?: string }).text ?? "").trim();

const kindable = computed(
  () =>
    app.canEdit &&
    selectedEls.value.length > 0 &&
    selectedEls.value.every(
      (e) => ["shape", "rect", "ellipse"].includes(e.type) && !e.locked
    )
);
function setKind(kind: ShapeKind, usual?: { w: number; h: number }) {
  void commit(
    selectedEls.value.map((e) => {
      const was = strip(e) as ShapeEl;
      // A picture of a thing would be stretched in the box of a step.
      const box =
        usual && textBelow(kind) !== textBelow(was.kind)
          ? {
              x: Math.round(was.x + (was.w - usual.w) / 2),
              y: Math.round(was.y + (was.h - usual.h) / 2),
              w: usual.w,
              h: usual.h,
            }
          : {};
      return put(e.id, { ...was, ...box, type: "shape", kind } as El);
    })
  );
}
/** The chosen shape in the middle of the view, for who has no pointer. */
function addShapeAtCenter(type = true) {
  const c = toBoard(view.value, size.w / 2, size.h / 2);
  const usual = tool.value === "shape" ? shapeSize.value : { w: 160, h: 80 };
  const id = newId("sh");
  void commit([
    put(id, {
      type: "shape",
      kind: tool.value === "shape" ? shapeKind.value : tool.value,
      x: Math.round(c.x - usual.w / 2),
      y: Math.round(c.y - usual.h / 2),
      ...usual,
      z: zTop(),
      color: color.value,
      author: me.userId,
    } as El),
  ]);
  justMade(id);
  if (!type) return;
  void startEdit(id);
}

/** Above it, a phone would show the way there in jerks. */
const MAX_ANIMATED = 100;
async function tidyUp() {
  const to = tidy(els.value, [...selected.value]);
  if (!to.size) return showToast(w.flow.alreadyTidy);
  const from = new Map([...to.keys()].map((id) => [id, byId.value.get(id)!]));
  const at = (t: number) =>
    Object.fromEntries(
      [...to].map(([id, p]) => {
        const f = from.get(id)!;
        return [id, { x: f.x + (p.x - f.x) * t, y: f.y + (p.y - f.y) * t }];
      })
    );
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && to.size <= MAX_ANIMATED) {
    const began = performance.now();
    for (let t = 0; t < 1;) {
      t = Math.min(1, (performance.now() - began) / 220);
      preview.value = at(1 - (1 - t) ** 3);
      await new Promise(requestAnimationFrame);
    }
  }
  // Kept until all is posted: 200 shapes are ten posts, and none shows half.
  const last = at(1);
  preview.value = last;
  const sided = links(els.value).filter(
    (a) =>
      (to.has(a.from!) || to.has(a.to!)) &&
      ((a.fromSide ?? "auto") !== "auto" || (a.toSide ?? "auto") !== "auto")
  );
  const done = commit([
    ...[...to].map(
      ([id, p]) => ({ op: "patch", id, fields: { ...p } }) as AppOp
    ),
    ...sided.map(
      (a) =>
        ({
          op: "patch",
          id: a.id,
          fields: { fromSide: "auto", toSide: "auto" },
        }) as AppOp
    ),
  ]);
  const all = unionBox(shown.value.filter((e) => to.has(e.id)).map(bounds));
  const a = toBoard(view.value, 0, 0),
    b = toBoard(view.value, size.w, size.h);
  if (!insideBox({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, all)) fitAll();
  await done;
  if (preview.value === last) preview.value = null;
  announcement.value = w.flow.tidied;
}

const allStarters = ref(false);
const startersShown = computed(() =>
  allStarters.value ? STARTERS : STARTERS.slice(0, FIRST_STARTERS)
);
function start(which: Starter) {
  const c = toBoard(view.value, size.w / 2, size.h / 2);
  const made = starter(which, w.starterWords, c.x, c.y, newId, me.userId);
  // On a phone held upright it goes down, large enough to read.
  if (size.w < size.h && RUNS_ACROSS.includes(which)) {
    const down = tidy(
      made.map((m) => ({ ...m.el, id: m.id })),
      [],
      "bottom"
    );
    for (const m of made) Object.assign(m.el, down.get(m.id));
  }
  void commit(made.map((m) => put(m.id, m.el)));
  fitAll();
  const first = made.find((m) => m.el.type === "shape")!;
  selected.value = new Set([first.id]);
  tool.value = "select";
  svg.value?.focus();
}

/** What follows each shape, for the outline. */
const nextNames = computed(() => {
  const out = new Map<string, string>();
  if (!outlineOpen.value) return out;
  for (const a of links(els.value)) {
    const to = textOf(byId.value.get(a.to!)!) || w.flow.noText;
    const name = a.text?.trim() ? `${a.text.trim()} → ${to}` : to;
    const before = out.get(a.from!);
    out.set(a.from!, before ? `${before}, ${name}` : name);
  }
  return out;
});
const outlineField = (id: string) =>
  document.querySelector<HTMLElement>(`.outline [data-item="${id}"]`);
async function addNextInOutline(id: string) {
  const from = byId.value.get(id);
  if (!isNode(from)) return;
  const made = putNext(from, wayOn(id, liveEls.value), from);
  await nextTick();
  outlineField(made)?.focus();
}

// ---- Keyboard -----------------------------------------------------------
const KEYS: Record<string, Tool> = {
  v: "select",
  p: "pen",
  h: "highlighter",
  e: "eraser",
  n: "sticky",
  t: "text",
  r: "rect",
  o: "ellipse",
  s: "shape",
  a: "arrow",
  d: "vote",
  l: "laser",
  f: "frame",
};
function onKey(e: KeyboardEvent) {
  if (editing.value || (inField(e) && e.key !== "Escape")) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const onBoard = e.target === svg.value;
  // A button keeps its own keys.
  if (!onBoard && ["Enter", " ", "Tab"].includes(e.key)) return;
  if (mod && k === "z")
    return void (e.preventDefault(), e.shiftKey ? redo() : undo());
  if (mod && k === "y") return void (e.preventDefault(), redo());
  if (mod && k === "a")
    return void (
      e.preventDefault(),
      select(
        els.value
          .filter((x) => !["dot", "section", "frame"].includes(x.type))
          .map((x) => x.id)
      )
    );
  if (mod && k === "d") return void (e.preventDefault(), duplicate());
  if (mod && k === "c") return copySelected();
  if (mod && k === "x") {
    copySelected();
    return deleteSelected();
  }
  if (mod && k === "v") {
    clearTimeout(pasteFallback);
    pasteFallback = setTimeout(pasteClip, 120);
    return;
  }
  if (mod && k === "g") return void (e.preventDefault(), group(e.shiftKey));
  if (mod) return;
  if (e.key === " ") return void (e.preventDefault(), (spaceDown.value = true));
  if (e.key === "Escape" && shapesOpen.value) {
    e.preventDefault();
    return closeShapes();
  }
  if (e.key === "Escape" && side.value) {
    e.preventDefault();
    side.value = null;
    return svg.value?.focus();
  }
  if (e.key === "Escape") {
    if (helpOpen.value || selected.value.size || tool.value !== "select") {
      e.preventDefault();
      helpOpen.value = false;
      selected.value = new Set();
      tool.value = "select";
    }
    return;
  }
  if ((e.key === "Delete" || e.key === "Backspace") && selected.value.size)
    return void (e.preventDefault(), deleteSelected());
  if (e.key === "Tab" && oneNode.value && app.canEdit) {
    if (!e.shiftKey) return void (e.preventDefault(), addNext());
    if (toParent()) e.preventDefault();
    return;
  }
  if (e.key === "Enter" && selected.value.size === 1) {
    e.preventDefault();
    const el = oneNode.value;
    if (app.canEdit && el && textOf(el) && parentOf(el.id, els.value))
      return addSibling();
    return void startEdit([...selected.value][0]);
  }
  if (e.key === "F2" && selected.value.size === 1)
    return void (e.preventDefault(), startEdit([...selected.value][0]));
  if (
    e.key === "Enter" &&
    app.canEdit &&
    ["shape", "rect", "ellipse"].includes(tool.value)
  )
    return void (e.preventDefault(), addShapeAtCenter());
  if (kindable.value && SHAPE_KINDS[Number(e.key) - 1])
    return void (e.preventDefault(), setKind(SHAPE_KINDS[Number(e.key) - 1]));
  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  if (arrows[e.key] && selected.value.size) {
    e.preventDefault();
    const s = e.shiftKey ? 50 : 10;
    return nudge(arrows[e.key][0] * s, arrows[e.key][1] * s);
  }
  if (e.key === "+" || e.key === "=") return zoomBy(1.25);
  if (e.key === "-") return zoomBy(1 / 1.25);
  if (e.key === "0") return fitAll();
  if (e.key === "?") return void (helpOpen.value = true);
  if (k === "i" && app.canEdit)
    return void (e.preventDefault(), imageField.value?.click());
  if (k === "n" && app.canEdit) {
    tool.value = "sticky";
    return addStickyAtCenter();
  }
  if (KEYS[k]) {
    // Shapes opens with the cursor in its search.
    e.preventDefault();
    pick(KEYS[k]);
  }
}
function onKeyUp(e: KeyboardEvent) {
  if (e.key === " ") spaceDown.value = false;
}

// ---- Presence, people, follow ------------------------------------------
interface Other extends Pointer {
  viewport?: { cx: number; cy: number; zoom: number };
  /** Elements they are moving, and by how much; one they are resizing. */
  drag?: { ids: string[]; dx: number; dy: number };
  pv?: Record<string, Record<string, unknown>>;
  drawing?: Stroke | null;
  laser?: [number, number];
  /** The frame they present. */
  shows?: string;
}
const othersMap = reactive(new Map<string, Other>());
const others = computed(() =>
  [...othersMap.values()].filter((o) => o.userId !== me.userId)
);
const people = ref<AppPerson[]>([]);
const cursors = ref<OfficeCursors | null>(null);
onMounted(
  () =>
    (cursors.value!.toScreen = ({ x, y }) => ({
      x: x * view.value.zoom + view.value.tx,
      y: y * view.value.zoom + view.value.ty,
    }))
);
watch(view, () => cursors.value?.redraw(), { deep: true, flush: "post" });
const following = ref<string | null>(null);
const followed = computed(() =>
  people.value.find((p) => p.userId === following.value)
);

const frames = computed(() => framesOf(els.value));
const nextOrder = () =>
  Math.min(100_000, (frames.value.at(-1)?.order ?? -1) + 1);
const {
  say,
  frame: onStage,
  at: stageAt,
  mine: showing,
  presenter,
  start: startShowing,
  go,
  goTo,
  end: endShowing,
  follow,
} = usePresentation({
  app,
  frames,
  others,
  view,
  size,
  busy: () => !!drag || !!editing.value || inPanel(),
});
/** Typing in a panel: nothing takes the person away from it. */
const inPanel = () =>
  ["TEXTAREA", "INPUT"].includes(document.activeElement?.tagName ?? "");

app.onPeople((list) => {
  people.value = list.filter((p) => p.userId !== me.userId);
  cursors.value?.keep(list);
  const here = new Set(list.map((p) => p.userId));
  for (const [k, o] of othersMap) if (!here.has(o.userId)) othersMap.delete(k);
});
/** A drag whose tab went quiet for 2 s is undone on my screen. */
const dragTimers = new Map<string, ReturnType<typeof setTimeout>>();
function forgetDragLater(connId: string) {
  clearTimeout(dragTimers.get(connId));
  dragTimers.set(
    connId,
    setTimeout(() => clearDrag(connId), 2000)
  );
}
function clearDrag(connId: string) {
  const o = othersMap.get(connId);
  if (o && (o.drag || o.pv))
    othersMap.set(connId, { ...o, drag: undefined, pv: undefined });
}
app.onPresence((p: AppPresence) => {
  const d = (p.data ?? {}) as {
    c?: [number, number];
    v?: Other["viewport"];
    s?: Stroke | null;
    l?: [number, number];
    drag?: Other["drag"] | null;
    pv?: Other["pv"] | null;
    p?: string | null;
  };
  const o: Other = othersMap.get(p.connId) ?? {
    connId: p.connId,
    userId: p.userId,
    name: p.name,
    color: p.color,
    seen: 0,
  };
  o.seen = Date.now();
  if (d.c && p.userId !== me.userId)
    cursors.value?.show(p, { x: d.c[0], y: d.c[1] });
  if (d.v) o.viewport = d.v;
  if ("s" in d) o.drawing = d.s ?? null;
  if (d.l) o.laser = d.l;
  if ("p" in d) o.shows = d.p ?? undefined;
  if ("drag" in d) o.drag = d.drag ?? undefined;
  if ("pv" in d) o.pv = d.pv ?? undefined;
  if (o.drag || o.pv) forgetDragLater(p.connId);
  othersMap.set(p.connId, { ...o });
  if (following.value === p.userId && d.v) {
    view.value = {
      zoom: d.v.zoom,
      tx: size.w / 2 - d.v.cx * d.v.zoom,
      ty: size.h / 2 - d.v.cy * d.v.zoom,
    };
  }
});
function followPerson(userId: string) {
  following.value = following.value === userId ? null : userId;
  const o = others.value.find((x) => x.userId === userId && x.viewport);
  if (following.value && o?.viewport)
    view.value = {
      zoom: o.viewport.zoom,
      tx: size.w / 2 - o.viewport.cx * o.viewport.zoom,
      ty: size.h / 2 - o.viewport.cy * o.viewport.zoom,
    };
}
function viewport() {
  const c = toBoard(view.value, size.w / 2, size.h / 2);
  return {
    cx: Math.round(c.x),
    cy: Math.round(c.y),
    zoom: Number(view.value.zoom.toFixed(3)),
  };
}
function sendCursor(x: number, y: number, extra: Record<string, unknown> = {}) {
  say({
    c: [Math.round(x), Math.round(y)],
    v: viewport(),
    ...extra,
  });
}
/** The fields each element takes for a handle dragged to (x, y): a turn, a
 * resize in the element's own frame, or a scale of the selection's box. */
function transformed(
  d: Extract<Drag, { kind: "transform" }>,
  x: number,
  y: number,
  shift: boolean,
  alt = false
) {
  const out: Record<string, Record<string, unknown>> = {};
  const dx = x - d.x0,
    dy = y - d.y0;
  if (d.handle === "rotate") {
    out[d.orig[0].id] = { rot: angleTo(d.box, x, y, shift) };
    return out;
  }
  if (d.single) {
    const el = d.orig[0];
    let nb = resizeRotated(d.box, d.rot, d.handle, dx, dy, shift);
    if (!d.rot && !alt) nb = snapResize(nb, d.handle, new Set([el.id]));
    const f: Record<string, unknown> = {
      x: Math.round(nb.x),
      y: Math.round(nb.y),
      w: Math.round(nb.w),
    };
    if (el.type !== "text") f.h = Math.round(nb.h);
    out[el.id] = f;
    return out;
  }
  const nb = resizeBox(d.box, d.handle, dx, dy, shift);
  for (const el of d.orig) out[el.id] = scaleFields(el, d.box, nb);
  return out;
}
/** What a move or a resize lines up with: the other elements in view. */
function snapTargets(skip: Set<string>): Box[] {
  return visible.value
    .filter((e) => !skip.has(e.id) && e.type !== "dot")
    .map(bounds);
}
/** The moving edges of an unturned resize, pulled to the nearest lines. */
function snapResize(b: Box, h: Handle, skip: Set<string>): Box {
  const targets = snapTargets(skip);
  const out = { ...b };
  const found: Guide[] = [];
  const pull = (value: number, axis: "x" | "y") => {
    const r = snapEdge(value, axis, targets, view.value.zoom);
    if (r.guide) found.push(r.guide);
    return r.value;
  };
  if (h.includes("e")) out.w = Math.max(MIN_SIZE, pull(b.x + b.w, "x") - b.x);
  if (h.includes("w")) {
    const left = pull(b.x, "x");
    out.w = Math.max(MIN_SIZE, b.x + b.w - left);
    out.x = b.x + b.w - out.w;
  }
  if (h.includes("s")) out.h = Math.max(MIN_SIZE, pull(b.y + b.h, "y") - b.y);
  if (h.includes("n")) {
    const top = pull(b.y, "y");
    out.h = Math.max(MIN_SIZE, b.y + b.h - top);
    out.y = b.y + b.h - out.h;
  }
  setGuides(found);
  return out;
}
/** Align or distribute the selection, in one post. */
function layout(kind: "align" | "distribute", how: string) {
  const boxes = selectedEls.value.map((e) => ({ id: e.id, ...bounds(e) }));
  const moves =
    kind === "align"
      ? align(boxes, how as AlignHow)
      : distribute(boxes, how as "x" | "y");
  void commit(
    moves
      .filter((m) => Math.abs(m.dx) >= 0.5 || Math.abs(m.dy) >= 0.5)
      .map((m) => {
        const el = byId.value.get(m.id)!;
        return {
          op: "patch",
          id: m.id,
          fields: { x: Math.round(el.x + m.dx), y: Math.round(el.y + m.dy) },
        } as AppOp;
      })
  );
}
/** What my drag shows the others while it lasts. */
function presenceOf(d: Drag | null): Record<string, unknown> {
  if (d?.kind === "move" && moving.value)
    return {
      drag: {
        ids: [...moving.value.ids],
        dx: Math.round(moving.value.dx),
        dy: Math.round(moving.value.dy),
      },
    };
  if (d?.kind === "transform" && preview.value) return { pv: preview.value };
  return {};
}
function sendView() {
  say({ v: viewport() });
}
function sendDrawing(s: Stroke | null) {
  say({
    s: s ? { ...s, points: s.points.slice(-1200) } : null,
    v: viewport(),
  });
}
function laserAt(x: number, y: number) {
  myLaser.value = { x, y, at: Date.now() };
  say({ l: [Math.round(x), Math.round(y)], v: viewport() });
}

// ---- Screen readers: one summary every 10 s ----------------------------
const announcement = ref("");
/** By person: the elements they changed, and the stickies among them that are
 * new. What is typed comes in many posts. */
const pending = new Map<
  string,
  { changed: Set<string>; stickies: Set<string> }
>();
function noteRemote(userId: string, ops: AppOp[]) {
  const e = pending.get(userId) ?? { changed: new Set(), stickies: new Set() };
  for (const o of ops) {
    e.changed.add(o.id);
    if (o.op === "put" && o.element.type === "sticky" && !byId.value.has(o.id))
      e.stickies.add(o.id);
  }
  pending.set(userId, e);
}
let announcer: ReturnType<typeof setInterval> | undefined;
function announce() {
  if (!pending.size) return;
  const names = [...pending.keys()]
    .map((u) => people.value.find((p) => p.userId === u)?.name ?? "…")
    .join(", ");
  const all = [...pending.values()];
  const changes = all.reduce((n, e) => n + e.changed.size, 0);
  const stickies = all.reduce((n, e) => n + e.stickies.size, 0);
  announcement.value =
    stickies && stickies === changes
      ? fill(w.announceStickies, { names, n: stickies })
      : fill(w.announce, { names, n: changes });
  pending.clear();
}

// ---- Outline, help, hint -----------------------------------------------
const outlineOpen = ref(false);
/** What is being typed in the outline: kept over re-renders until saved. */
const drafts = reactive<Record<string, string>>({});
function saveDraft(id: string, text: string) {
  delete drafts[id];
  const el = byId.value.get(id);
  if (el && wordsOf(el as Written) !== text) setText(id, text);
}
const helpOpen = ref(false);
const helpClose = ref<HTMLButtonElement | null>(null);
watch(helpOpen, async (open) => {
  if (open) {
    await nextTick();
    helpClose.value?.focus();
  } else svg.value?.focus();
});
const outlineGroups = computed(() =>
  readingOrder(els.value as El[]).map((g) => ({
    section: g.section as (Section & { id: string }) | undefined,
    items: inOrder(g.items as (Written & { id: string })[], els.value),
  }))
);
const showHint = computed(
  () =>
    app.canEdit &&
    !draft.value &&
    !proposed.value &&
    !els.value.some((e) => e.type !== "section")
);

// ---- Asking Office: cards, a picture ----------------
const can = (perm: string) => app.context.app.permissions.includes(perm);
const canMakeCards = computed(() => can("cards:create") && !app.context.guest);
const canShare = computed(() => can("image:export") && els.value.length > 0);
const selectedStickies = computed(() =>
  els.value.filter(
    (e): e is Sticky & { id: string } =>
      e.type === "sticky" &&
      selected.value.has(e.id) &&
      !!(e as Sticky).text.trim()
  )
);
const cancelled = (e: unknown) =>
  (e as { code?: string })?.code === "cancelled";
async function makeCards() {
  const cards = selectedStickies.value.slice(0, 20).map((s) => ({
    title: s.text.trim().slice(0, 200),
    sourceElementId: s.id,
  }));
  try {
    const made = await app.action<{ elementId: string; itemId: string }[]>(
      "cards.create",
      { cards }
    );
    showToast(fill(w.cardsMade, { n: made.length }));
  } catch (e) {
    if (!cancelled(e)) showToast(w.failed);
  }
}
const exporting = ref(false);
/** What each choice of the panel holds: one part, or a page a frame. */
function partsOf(what: string) {
  const all = liveEls.value as El[];
  const name = app.context.app.name;
  if (what === "frames") return frames.value.map((f) => framePart(f, all));
  const f = frames.value.find((x) => x.id === what);
  if (f) return [framePart(f, all)];
  return [partOf(what === "selection" ? aroundSelection.value : all, name)];
}
async function exportPart(c: { what: string; format: Format; scale: number }) {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const parts = await Promise.all(
      partsOf(c.what).map(async (p) => ({
        ...p,
        els: await images.filled(p.els),
      }))
    );
    const name = c.what === "frames" ? app.context.app.name : parts[0].name;
    const args = await made(parts, c.format, c.scale, name);
    const res = await app.action<{ posted?: boolean }>("image.export", args);
    showToast(res?.posted ? w.export.posted : w.export.downloaded);
    side.value = null;
  } catch (e) {
    if (cancelled(e)) return;
    const large = (e as { code?: string })?.code === "app_file_too_large";
    showToast(large ? w.export.tooLarge : w.export.failed);
  } finally {
    exporting.value = false;
  }
}

// ---- Frames, and showing them ---------------------------------------------
type SidePanel = "frames" | "export";
const side = ref<SidePanel | null>(null);
function toggleSide(which: SidePanel | "outline") {
  const open = which === "outline" ? outlineOpen.value : side.value === which;
  outlineOpen.value = which === "outline" && !open;
  side.value = which === "outline" || open ? null : which;
}
/** What is selected and can be shown: not a frame itself. */
const aroundSelection = computed(() =>
  selectedLive().filter((e) => e.type !== "frame" && e.type !== "dot")
);
async function makeFrame(b: Box) {
  if (frames.value.length >= MAX_FRAMES)
    return showToast(fill(w.frames.many, { max: MAX_FRAMES }));
  const id = newId("fr");
  void commit([
    put(id, {
      type: "frame",
      x: Math.round(b.x),
      y: Math.round(b.y),
      w: Math.round(b.w),
      h: Math.round(b.h),
      z: zTop(),
      name: fill(w.frames.nth, { n: frames.value.length + 1 }),
      order: nextOrder(),
      author: me.userId,
    } as Frame),
  ]);
  outlineOpen.value = false;
  side.value = "frames";
  await nextTick();
  const name = document.querySelector<HTMLInputElement>(`[data-frame="${id}"]`);
  name?.focus();
  name?.select();
}
/** Round what is selected, or what is on the screen. */
function addFrame() {
  const PAD = 32;
  if (aroundSelection.value.length) {
    const b = unionBox(aroundSelection.value.map((e) => bounds(e)));
    return makeFrame({
      x: b.x - PAD,
      y: b.y - PAD,
      w: b.w + 2 * PAD,
      h: b.h + 2 * PAD,
    });
  }
  const left = phone.value ? 16 : 84;
  const a = toBoard(view.value, left, 72),
    b = toBoard(view.value, size.w - 16, size.h - (phone.value ? 84 : 16));
  return makeFrame({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
}
function renameFrame(id: string, to: string) {
  const name = to.trim().slice(0, MAX_FRAME_NAME);
  const f = byId.value.get(id) as Frame | undefined;
  if (f && name && name !== f.name)
    void commit([{ op: "patch", id, fields: { name } }]);
}
function moveFrame(from: number, to: number) {
  const list = [...frames.value];
  list.splice(to, 0, ...list.splice(from, 1));
  announcement.value = fill(w.frames.moved, {
    name: list[to].name,
    n: to + 1,
  });
  void commit(
    list.flatMap((f, order) =>
      f.order === order
        ? []
        : [{ op: "patch", id: f.id, fields: { order } } as AppOp]
    )
  );
}
function showFrame(id: string) {
  const f = byId.value.get(id);
  if (!f) return;
  fitTo([f]);
  if (app.canEdit) selected.value = new Set([id]);
}
/** All of the board but the frame that is shown. */
const curtain = computed(() => {
  const f = onStage.value;
  if (!f) return "";
  const far = 300_000;
  return `M${-far} ${-far}H${far}V${far}H${-far}Z M${f.x} ${f.y}h${f.w}v${f.h}h${-f.w}Z`;
});
function startPresenting() {
  side.value = null;
  selected.value = new Set();
  tool.value = "select";
  following.value = null;
  startShowing();
}
async function leaveStage() {
  endShowing();
  await nextTick();
  svg.value?.focus();
}
function stageLaser(x: number, y: number) {
  const p = toBoard(view.value, x, y);
  myLaser.value = { ...p, at: Date.now() };
  say({ l: [Math.round(p.x), Math.round(p.y)] });
}

// ---- Drawing helpers ----
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
function hashOf(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}
const jitter = () => Math.round(Math.random() * 40 - 20);

// ---- Life ---------------------------------------------------------------
watch(
  () =>
    visible.value
      .flatMap((e) => (e.type === "image" && e.image ? [e.image] : []))
      .join(),
  (ids) => ids && images.want(ids.split(",")),
  { immediate: true }
);
let resize: ResizeObserver | undefined;
onMounted(() => {
  measure();
  view.value = els.value.length
    ? fit(els.value, size.w, size.h)
    : { tx: size.w / 2, ty: size.h / 2, zoom: 1 };
  resize = new ResizeObserver(measure);
  if (svg.value) resize.observe(svg.value);
  announcer = setInterval(announce, 10_000);
  // On a card the person may be typing its name.
  if (app.context.surface !== "card_panel") svg.value?.focus();
  document.addEventListener("copy", onCopy);
  document.addEventListener("paste", onPaste);
  // A page's diagram written as text, turned into this board.
  const { source } = app.context;
  if (source && app.canEdit && !els.value.length) addWords(source.text);
});
onBeforeUnmount(() => {
  document.removeEventListener("copy", onCopy);
  document.removeEventListener("paste", onPaste);
  resize?.disconnect();
  clearInterval(announcer);
  images.stop();
});
</script>
