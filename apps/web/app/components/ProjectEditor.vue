<script setup lang="ts">
import type { Project } from "@zuhause/core";
import type { PlanView } from "~/composables/usePlanEditor";

const props = defineProps<{ project: Project; shareToken?: string }>();
const editor = usePlanEditor(props.project, props.shareToken);
provide(PlanEditorKey, editor);
/** What the keyboard leaves of the screen while a wall's length is typed. */
const strip = useKeyboardStrip(editor);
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
/** Height of the panel on phones, set by its handle. */
const panelHeight = ref("42%");

const zoomBy = (factor: number) =>
  ({ "2d": editor, "3d": scene.value, tour: tour.value })[view.value]?.zoomBy(factor);
const fit = () =>
  ({ "2d": editor.fitView, "3d": scene.value?.fit, tour: tour.value?.resetView })[view.value]?.();

// The selected room's button stays in view, also when the room was chosen on the plan.
const roomSwitch = ref<HTMLElement>();
function showSelectedRoom() {
  roomSwitch.value
    ?.querySelector("[aria-pressed='true']")
    ?.scrollIntoView({ block: "nearest", inline: "center" });
}
watch(() => editor.selectedRoom.value?.id, showSelectedRoom, { flush: "post" });
// The names get wider once their typeface has loaded.
onMounted(async () => {
  await document.fonts.ready;
  showSelectedRoom();
});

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
      touring: view === 'tour' && !selectedFurniture,
      drawing: tool === 'room',
      typing: strip,
    }"
    :style="{
      '--panel': panelHeight,
      ...(strip && { '--strip-top': `${strip.top}px`, '--strip-height': `${strip.height}px` }),
    }"
  >
    <EditorToolbar class="bar" />
    <nav v-if="plan.rooms.length" ref="roomSwitch" class="room-switch" aria-label="Räume">
      <button
        v-for="(room, index) in plan.rooms"
        :key="room.id"
        type="button"
        :aria-pressed="selection?.kind === 'room' && selection.id === room.id"
        @click="editor.fitRoom(room.id)"
      >
        <i :style="{ background: roomPlane(index).fill }" />{{ room.name }}
      </button>
    </nav>
    <main class="stage">
      <!-- The plan stays mounted under the 3D view: it keeps its zoom and the shortcuts. -->
      <div class="plan-layer" :class="{ covered: view !== '2d' }">
        <EditorPlanCanvas />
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
          Klick die Ecken nacheinander ab. Wände rasten im 10-cm-Raster und in 45°-Schritten ein.
          Hast du einen Grundriss als Foto, Scan oder PDF, lade ihn als Vorlage hoch.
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
          v-if="canRedo && !editor.readonly && view === '2d' && tool !== 'room'"
          class="redo"
          @click="editor.redo()"
          >Wiederholen</Button
        >
        <Button
          v-if="plan.rooms.length && view !== 'tour'"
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
    <EditorPanelHandle
      v-if="tool !== 'room' && (view !== 'tour' || selectedFurniture)"
      v-model="panelHeight"
      class="handle"
    />
    <EditorSidebar class="side" />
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
.handle {
  grid-area: handle;
}
/* Only phones offer it here, once there is something to redo: their toolbar has no space. */
.redo {
  display: none;
}
.room-switch {
  display: none;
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
@media (max-width: 760px) {
  .editor {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr) auto var(--panel);
    grid-template-areas: "bar" "rooms" "stage" "handle" "side";
  }
  /* On the tour the rooms fill the screen; the panel comes up for a chosen piece. Drawing needs
     the space just as much. */
  .touring,
  .drawing {
    grid-template-rows: auto auto minmax(0, 1fr);
    grid-template-areas: "bar" "rooms" "stage";
  }
  .touring .side,
  .drawing .side {
    display: none;
  }
  .side {
    border-left: 0;
  }
  .room-switch {
    grid-area: rooms;
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    border-bottom: var(--rule-thin);
    background: var(--paper);
  }
  .room-switch button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: 0 0 auto;
    scroll-snap-align: start;
    min-height: 2.75rem;
    padding: 0 1rem;
    font: inherit;
    font-size: 0.9375rem;
    background: none;
    border: 0;
    border-right: var(--rule-thin);
  }
  .room-switch button[aria-pressed="true"] {
    background: var(--yellow);
  }
  .room-switch i {
    width: 0.75rem;
    height: 0.75rem;
    border: 1px solid var(--ink);
  }
  .redo {
    display: block;
    position: absolute;
    right: 5.25rem;
    bottom: 0.75rem;
    padding: 0 0.6rem;
    font-size: 0.875rem;
  }
  /* With the panel pulled up only a strip of the plan is left. */
  .editor:has(.handle[aria-expanded="true"]) :is(.scale, .measurements, .redo) {
    display: none;
  }
}
/* A small phone on its side: plan and panel next to each other, as on larger screens. */
@media (max-width: 760px) and (max-height: 500px) and (orientation: landscape) {
  .editor {
    grid-template-columns: minmax(0, 1fr) 45%;
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: "bar bar" "stage side";
  }
  .touring,
  .drawing {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "bar" "stage";
  }
  .room-switch {
    display: none;
  }
  .side {
    border-left: var(--rule-heavy);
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
.typing :is(.bar, .room-switch, .handle, .corner, .view-switch, .scale) {
  display: none;
}
@media (max-width: 600px) {
  .editor.typing {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 45% minmax(0, 1fr);
    grid-template-areas: "stage" "side";
  }
  .typing .side {
    border-top: var(--rule-heavy);
    border-left: 0;
  }
}
</style>
