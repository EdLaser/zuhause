<script setup lang="ts">
import type { Project } from "@zuhause/core";
import type { PlanView } from "~/composables/usePlanEditor";

const props = defineProps<{ project: Project; shareToken?: string }>();
const editor = usePlanEditor(props.project, props.shareToken);
provide(PlanEditorKey, editor);
const touch = useTouch();
const phoneEditor = usePhoneEditor(editor);
provide(PhoneEditorKey, phoneEditor);
const { phone, part, covers } = phoneEditor;
/** What the keyboard leaves of the screen while something in the panel is typed. */
const inField = ref(false);
const TYPED = "input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file])";
const onFocus = (e: FocusEvent) =>
  (inField.value = e.type === "focusin" && (e.target as Element).matches(TYPED));
const typing = computed(() =>
  phone.value ? inField.value : editor.markedWall.value !== undefined,
);
const strip = useKeyboardStrip(editor, typing);

/** A length tapped on the plan opens its field. */
function measureWall(edge: number) {
  part.value = "size";
  editor.askedWall.value = edge;
}
const { plan, selection, selectedFurniture, viewport, tool, view, showMeasurements, canRedo } =
  editor;

const viewOptions: { value: PlanView; label: string }[] = [
  { value: "2d", label: "2D" },
  { value: "3d", label: "3D" },
  { value: "tour", label: "Rundgang" },
];
const viewModel = computed({
  get: () => view.value,
  set: (v) => (view.value = ((Array.isArray(v) ? v[0] : v) as PlanView | undefined) ?? view.value),
});
/** The 3D views and three.js are only loaded once they are opened. */
const scene = ref<{
  fit: () => void;
  fromAbove: () => void;
  overview: () => void;
  eyeLevel: () => void;
  zoomBy: (factor: number) => void;
}>();
const tour = ref<{ zoomBy: (factor: number) => void; resetView: () => void }>();
const zoomBy = (factor: number) =>
  ({ "2d": editor, "3d": scene.value, tour: tour.value })[view.value]?.zoomBy(factor);
const fit = () =>
  ({ "2d": editor.fitView, "3d": scene.value?.fit, tour: tour.value?.resetView })[view.value]?.();

// Deep links: ?piece=<id> or ?room=<id> select on load, ?view=3d or ?view=tour open those views.
const route = useRoute();
onMounted(() => {
  const piece = route.query.piece;
  const room = route.query.room;
  if (typeof piece === "string" && plan.value.furniture.some((f) => f.id === piece)) {
    selection.value = { kind: "furniture", id: piece };
  } else if (typeof room === "string" && plan.value.rooms.some((r) => r.id === room)) {
    editor.fitRoom(room);
  }
  const wanted = route.query.view;
  if ((wanted === "3d" || wanted === "tour") && plan.value.rooms.length) view.value = wanted;
});

/** Scale bar of 0.5, 1, 2 or 5 m, whichever is closest to 100 px at the current zoom. */
const scaleBar = computed(() => {
  const lengths = [500, 1000, 2000, 5000];
  const best = lengths.reduce((a, b) =>
    Math.abs(b * viewport.value.scale - 100) < Math.abs(a * viewport.value.scale - 100) ? b : a,
  );
  return {
    px: `${Math.round(best * viewport.value.scale)}px`,
    label: best < 1000 ? "50 cm" : `${best / 1000} m`,
  };
});
</script>

<template>
  <div
    class="editor"
    :class="{
      drawing: tool === 'room',
      typing: strip,
      phone,
      open: phone && part,
      covered: phone && covers,
      styling: phone && part === 'look',
      scanning: phone && part === 'scan',
    }"
    :style="strip && { '--strip-top': `${strip.top}px`, '--strip-height': `${strip.height}px` }"
  >
    <EditorToolbar class="bar" />
    <main class="stage">
      <!-- The plan stays mounted under the 3D view: it keeps its zoom and the shortcuts. -->
      <div class="plan-layer" :class="{ covered: view !== '2d' }">
        <EditorPlanCanvas @measure="measureWall" />
      </div>
      <LazyEditorPlanScene v-if="view === '3d'" ref="scene" />
      <LazyEditorTourScene v-else-if="view === 'tour'" ref="tour" />
      <ToggleGroup
        v-if="plan.rooms.length"
        v-model="viewModel"
        :options="viewOptions"
        type="single"
        aria-label="Ansicht"
        class="view-switch switch"
      />
      <div v-if="editor.saveState.value === 'conflict'" class="notice" role="alert">
        <h2 class="display">Ihr habt dasselbe geändert.</h2>
        <p>
          Jemand hat gleichzeitig etwas geändert, woran du auch gearbeitet hast. Welcher Stand soll
          gelten?
        </p>
        <div class="start-actions">
          <Button class="primary" @click="editor.resolveConflict('theirs')"
            >Neuen Stand laden</Button
          >
          <Button @click="editor.resolveConflict('mine')">Meinen Stand behalten</Button>
        </div>
      </div>
      <div
        v-else-if="
          !editor.readonly &&
          !plan.rooms.length &&
          !plan.underlay &&
          tool === 'select' &&
          !editor.scan.pending.value
        "
        class="start"
      >
        <h2 class="display">Zeichne deinen ersten Raum.</h2>
        <p>
          {{ touch ? "Tipp" : "Klick" }} die Ecken nacheinander ab. Wände rasten im 10-cm-Raster und
          in 45°-Schritten ein. Hast du einen Grundriss als Foto, Scan oder PDF, lade ihn als
          Vorlage hoch.
        </p>
        <div class="start-actions">
          <Button class="primary" @click="tool = 'room'">Raum zeichnen</Button>
          <Button @click="editor.scan.uploadRequests.value++">Grundriss hochladen</Button>
        </div>
      </div>
      <div v-if="view === '3d'" class="angles">
        <Button @click="scene?.overview()">Schräg</Button>
        <Button @click="scene?.fromAbove()">Von oben</Button>
        <Button @click="scene?.eyeLevel()">Augenhöhe</Button>
      </div>
      <div
        v-else-if="view === '2d'"
        class="scale"
        aria-hidden="true"
        :style="{ '--scale-px': scaleBar.px }"
      >
        <i />{{ scaleBar.label }}
      </div>
      <div class="corner">
        <Button
          v-if="phone && canRedo && !editor.readonly && view === '2d' && tool !== 'room'"
          class="redo"
          @click="editor.redo()"
          >Wiederholen</Button
        >
        <Button
          v-if="plan.rooms.length && view !== 'tour' && !phone"
          class="measurements"
          :class="{ ink: showMeasurements }"
          :aria-pressed="showMeasurements"
          title="Maße aller Räume und Möbel zeigen"
          @click="showMeasurements = !showMeasurements"
          >Maße</Button
        >
        <div class="zoom">
          <Button aria-label="Verkleinern" @click="zoomBy(1 / 1.25)">−</Button>
          <Button aria-label="Vergrößern" @click="zoomBy(1.25)">+</Button>
          <Button @click="fit()">{{ view === "tour" ? "Geradeaus" : "Einpassen" }}</Button>
        </div>
      </div>
    </main>
    <EditorSidebar class="side" @focusin="onFocus" @focusout="onFocus" />
    <EditorPhoneBar
      v-if="phone && tool !== 'room' && part !== 'scan' && (view !== 'tour' || selectedFurniture)"
      v-show="!strip"
      class="phone-bar"
    />
  </div>
</template>

<style scoped>
.editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 25rem;
  grid-template-rows: auto minmax(0, 1fr);
  grid-template-areas: "bar bar" "stage side";
  height: calc(100dvh - env(safe-area-inset-bottom));
}
.bar {
  grid-area: bar;
}
.side {
  grid-area: side;
}
.stage {
  grid-area: stage;
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--ground);
}
.plan-layer {
  height: 100%;
}
.plan-layer.covered {
  visibility: hidden;
}
.view-switch {
  position: absolute;
  top: 1.25rem;
  right: 1.5rem;
  display: flex;
}
.view-switch :deep(.akaza-toggle-group-item) {
  min-height: 2.25rem;
  padding: 0 0.9rem;
  font-size: 0.9375rem;
}
.angles {
  position: absolute;
  left: 1.5rem;
  bottom: 1.25rem;
  display: flex;
}
.angles :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
.start,
.notice {
  position: absolute;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  width: min(26rem, calc(100% - 3rem));
  padding: 1.5rem;
  background: var(--paper);
  border: var(--rule-heavy);
}
.notice {
  width: min(29rem, calc(100% - 3rem));
}
.start h2,
.notice h2 {
  margin: 0;
  font-size: 1.875rem;
  line-height: 1.15;
}
.start-actions {
  display: flex;
  flex-wrap: wrap;
}
.start-actions :deep(.akaza-button) {
  margin: 0 -1px -1px 0;
}
.start p,
.notice p {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--ink-soft);
}
.scale {
  position: absolute;
  left: 1.5rem;
  bottom: 1.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  pointer-events: none;
}
.scale i {
  display: block;
  width: var(--scale-px, 100px);
  height: 0.5rem;
  border: 1px solid var(--ink);
  background: linear-gradient(90deg, var(--ink) 50%, var(--paper) 50%);
}
.corner {
  position: absolute;
  right: 1.5rem;
  bottom: 1.25rem;
  display: flex;
  gap: 0.75rem;
}
.zoom {
  display: flex;
}
.zoom :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
@media (max-width: 1130px) {
  .editor {
    grid-template-columns: minmax(0, 1fr) min(25rem, 45%);
  }
  /* Next to the panel or on a phone the stage is narrow: zoom moves to the top so the scale bar keeps the bottom. */
  .corner {
    display: contents;
  }
  .measurements {
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
  }
  .zoom {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    bottom: auto;
  }
  .view-switch {
    top: 0.75rem;
    right: auto;
    left: 0.75rem;
  }
  /* Three views and the zoom group share one row. */
  .view-switch :deep(.akaza-toggle-group-item),
  .zoom :deep(.akaza-button) {
    min-height: 2.5rem;
    padding: 0 0.45rem;
    font-size: 0.875rem;
  }
  .zoom :deep(.akaza-button) {
    min-width: 2.25rem;
  }
  /* The angles of the 3D view and "Maße" share the bottom row. */
  .angles :deep(.akaza-button),
  .measurements {
    padding: 0 0.6rem;
    font-size: 0.875rem;
  }
  .scale,
  .angles {
    left: 0.75rem;
    bottom: 0.75rem;
  }
  /* While drawing, the bottom row holds the buttons for it. */
  .drawing .scale,
  .drawing .measurements {
    display: none;
  }
}
/* A length typed with the keyboard open: only the room and its lengths in what is left. */
.editor.typing {
  position: fixed;
  top: var(--strip-top);
  right: 0;
  left: 0;
  height: var(--strip-height);
  grid-template-rows: minmax(0, 1fr);
  grid-template-areas: "stage side";
}
.typing :is(.bar, .corner, .view-switch, .scale) {
  display: none;
}

/* Phones: the plan has the screen. The bar at the thumb opens either a few controls, right above
   it, or a list that covers the plan. */
.editor.phone {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto auto;
  grid-template-areas: "bar" "stage" "side" "thumb";
}
.phone-bar {
  grid-area: thumb;
}
.phone .side {
  display: none;
  max-height: min(50dvh, 22rem);
  border-top: var(--rule-heavy);
  border-left: 0;
  animation: rise 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.phone.open .side {
  display: flex;
}
/* The open part leaves the plan little height; the bar would lie across the rooms. */
.phone.open .scale {
  display: none;
}
/* What a style does shows in the rooms above. */
.phone.styling .side {
  max-height: min(40dvh, 14rem);
}
/* One height for all steps of a scan: the template stays where it is while measuring. */
.phone.scanning .side {
  height: min(45dvh, 15rem);
}
.phone.covered .side {
  height: auto;
  z-index: 2;
  grid-area: stage;
  max-height: none;
  border-top: 0;
}
.phone.open:not(.covered) .phone-bar {
  border-top-width: 1px;
}
@keyframes rise {
  from {
    translate: 0 1.5rem;
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .phone .side {
    animation: none;
  }
}
.redo {
  position: absolute;
  right: 0.75rem;
  bottom: 0.75rem;
}
.phone .zoom :deep(.akaza-button),
.phone .view-switch :deep(.akaza-toggle-group-item),
.phone .redo {
  min-height: 2.75rem;
}
.phone .zoom :deep(.akaza-button) {
  min-width: 2.75rem;
}
.phone.typing {
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas: "stage" "side";
}
.phone.typing .side {
  max-height: calc(0.6 * var(--strip-height));
}
.phone.typing.covered .side {
  grid-area: 1 / 1 / -1 / -1;
  max-height: none;
}
/* The smallest screens: the zoom group needs two rows beside the views. */
@media (max-width: 350px) {
  .phone .zoom {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .phone .zoom :deep(.akaza-button:last-child) {
    grid-area: 1 / 1 / 2 / -1;
    margin-bottom: -1px;
    border-left: var(--rule-thin);
  }
}
/* On its side a phone has no height to spare: whatever opens stands next to the plan. */
@media (min-width: 600px) {
  .phone.open {
    grid-template-columns: minmax(0, 1fr) 20rem;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: "bar bar" "stage side" "thumb thumb";
  }
  .phone.open .side,
  .phone.typing.open .side {
    grid-area: side;
    height: auto;
    max-height: none;
    border-top: 0;
    border-left: var(--rule-heavy);
  }
  .phone.open:not(.covered) .phone-bar {
    border-top-width: 3px;
  }
  .phone.typing.open {
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "stage side";
  }
}
</style>
