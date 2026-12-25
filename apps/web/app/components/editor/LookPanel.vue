<script setup lang="ts">
import {
  DEFAULT_CEILING_HEIGHT,
  DEFAULT_STYLE,
  STYLES,
  type FloorFinish,
  type FurnitureFinish,
  type StyleId,
  type WallFinish,
} from "@zuhause/core";

const editor = useEditor();
const { plan, view, compareStyle, cutWalls, selectedFurniture, focusRoom } = editor;

const current = computed(() => plan.value.style ?? DEFAULT_STYLE);
const styles = (Object.keys(STYLES) as StyleId[]).map((id) => ({
  id,
  label: STYLE_LABELS[id],
  // Floor, wall and the materials of sofa and shelf: enough to tell the styles apart.
  swatches:
    STYLES[id].floor === "plane"
      ? ["--yellow", "--blue", "--red", "--paper"]
      : [
          FLOORS[STYLES[id].floor].color,
          WALLS[STYLES[id].wall].color,
          FURNITURE_FINISHES[STYLES[id].furniture.seating.main].color,
          FURNITURE_FINISHES[STYLES[id].furniture.storage.main].color,
        ],
}));

function choose(id: StyleId) {
  if (compareStyle.value === id) compareStyle.value = undefined;
  if (id !== current.value) editor.setStyle(id);
}

// --- comparing -----------------------------------------------------------------------------
const NONE = "none";
const compareOptions = computed(() => [
  { value: NONE, label: "Nicht vergleichen" },
  ...styles.filter((s) => s.id !== current.value).map((s) => ({ value: s.id, label: s.label })),
]);
const compareModel = computed({
  get: () => compareStyle.value ?? NONE,
  set: (v) => (compareStyle.value = v === NONE ? undefined : (v as StyleId)),
});
/** The compared style becomes the plan's own. */
function takeCompared() {
  const style = compareStyle.value;
  if (!style) return;
  compareStyle.value = undefined;
  editor.setStyle(style);
}
// Undo can bring the compared style back as the plan's own.
watch(current, (id) => compareStyle.value === id && (compareStyle.value = undefined));

// --- finishes of the selected room or piece -----------------------------------------------------
const BY_STYLE = "style";
const options = (finishes: Record<string, Finish>) => [
  { value: BY_STYLE, label: "Wie im Stil" },
  ...Object.entries(finishes).map(([value, f]) => ({ value, label: f.label })),
];
const picked = <T extends string>(v: unknown) => (v === BY_STYLE ? undefined : (v as T));

const floorModel = computed({
  get: () => focusRoom.value?.floor ?? BY_STYLE,
  set: (v) =>
    focusRoom.value && editor.changeRoom(focusRoom.value.id, { floor: picked<FloorFinish>(v) }),
});
const wallModel = computed({
  get: () => focusRoom.value?.wall ?? BY_STYLE,
  set: (v) =>
    focusRoom.value && editor.changeRoom(focusRoom.value.id, { wall: picked<WallFinish>(v) }),
});
const pieceModel = computed({
  get: () => selectedFurniture.value?.finish ?? BY_STYLE,
  set: (v) =>
    selectedFurniture.value &&
    editor.changeFurniture(selectedFurniture.value.id, { finish: picked<FurnitureFinish>(v) }),
});

// --- walls ----------------------------------------------------------------------------------------
const wallOptions = [
  { value: "cut", label: "Angeschnitten" },
  { value: "full", label: "Volle Höhe" },
];
const wallsModel = computed({
  get: () => (cutWalls.value ? "cut" : "full"),
  set: (v) => (cutWalls.value = (Array.isArray(v) ? v[0] : v) !== "full"),
});
function setCeiling(cm: number | null) {
  if (cm === null || !(cm >= 100 && cm <= 1000)) return;
  editor.setCeilingHeight(cmToMm(cm));
}
</script>

<template>
  <div class="look">
    <ul class="styles" aria-label="Stil">
      <li v-for="s in styles" :key="s.id">
        <button type="button" :aria-pressed="s.id === current" @click="choose(s.id)">
          <span class="swatches" aria-hidden="true">
            <i v-for="(color, i) in s.swatches" :key="i" :style="{ background: `var(${color})` }" />
          </span>
          {{ s.label }}
        </button>
      </li>
    </ul>

    <!-- Comparing and cutting walls need a view from outside. -->
    <Field v-if="view === '3d'" label="Vergleichen mit">
      <Select v-model="compareModel" :options="compareOptions" aria-label="Vergleichen mit" />
    </Field>
    <Button v-if="view === '3d' && compareStyle" @click="takeCompared()"
      >„{{ STYLE_LABELS[compareStyle] }}“ übernehmen</Button
    >

    <template v-if="focusRoom">
      <h3>{{ focusRoom.name }}</h3>
      <div class="pair">
        <Field label="Boden">
          <Select v-model="floorModel" :options="options(FLOORS)" aria-label="Boden" />
        </Field>
        <Field label="Wände">
          <Select v-model="wallModel" :options="options(WALLS)" aria-label="Wände" />
        </Field>
      </div>
    </template>
    <template v-if="selectedFurniture">
      <h3>{{ selectedFurniture.name }}</h3>
      <Field label="Material">
        <Select v-model="pieceModel" :options="options(FURNITURE_FINISHES)" aria-label="Material" />
      </Field>
    </template>
    <p v-if="!focusRoom && !selectedFurniture" class="hint">
      Klick einen Raum oder ein Möbel an, um Boden, Wände oder Material einzeln zu wählen.
    </p>

    <h3>Wände im ganzen Plan</h3>
    <div class="pair walls">
      <ToggleGroup
        v-if="view === '3d'"
        v-model="wallsModel"
        :options="wallOptions"
        type="single"
        aria-label="Wände zeigen"
        class="switch"
      />
      <Field label="Raumhöhe (cm)">
        <NumberField
          :model-value="mmToCm(plan.ceilingHeight ?? DEFAULT_CEILING_HEIGHT)"
          :min="100"
          :max="1000"
          :step="1"
          aria-label="Raumhöhe in Zentimetern"
          @value-commit="setCeiling"
        />
      </Field>
    </div>
  </div>
</template>

<style scoped>
.look {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.look :deep(.akaza-select) {
  width: 100%;
}
.styles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0;
  margin: 0;
  padding: 0 1px 1px 0;
  list-style: none;
}
.styles button {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: calc(100% + 1px);
  margin-bottom: -1px;
  padding: 0.6rem;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  text-align: left;
  color: var(--ink);
  background: var(--paper);
  border: var(--rule-thin);
  cursor: pointer;
}
.styles button:hover {
  background: var(--ground);
}
/* The chosen style turns ink: yellow stays with the active tool and the primary action. */
.styles button[aria-pressed="true"] {
  background: var(--ink);
  color: var(--paper);
}
.styles button:focus-visible {
  position: relative;
}
.swatches {
  display: flex;
  height: 1.5rem;
  border: var(--rule-thin);
}
.styles button[aria-pressed="true"] .swatches {
  border-color: var(--paper);
}
.swatches i {
  flex: 1;
}
h3 {
  margin-top: 0.25rem;
  font-size: 0.9375rem;
  font-weight: 600;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  align-items: end;
}
.walls {
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.75rem;
}
.walls :deep(.akaza-toggle-group) {
  display: flex;
}
.walls :deep(.akaza-toggle-group-item) {
  min-height: 2.5rem;
}
.hint {
  margin: 0;
  font-size: 0.875rem;
  color: var(--ink-soft);
}
</style>
