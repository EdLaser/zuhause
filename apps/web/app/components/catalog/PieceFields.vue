<script setup lang="ts">
import { guessCategory, type Color, type Dimensions, type FurnitureCategory } from "@zuhause/core";

export interface PieceInput {
  name: string;
  dimensions: Dimensions;
  category: FurnitureCategory;
  color?: Color;
}

/**
 * Name, dimensions, category and colour of a catalog piece, the same in every form. The form
 * around it calls `read()`, which marks and focuses what is missing, or returns the piece.
 */
const props = defineProps<{
  initial?: Partial<Omit<PieceInput, "dimensions">> & { dimensions?: Partial<Dimensions> };
  /** Mark missing dimensions right away instead of on the first try to save. */
  eager?: boolean;
  /** Offer a colour of its own. */
  withColor?: boolean;
  namePlaceholder?: string;
}>();

type Dim = keyof Dimensions;
const DIMS: ReadonlyArray<[Dim, string]> = [
  ["width", "Breite"],
  ["depth", "Tiefe"],
  ["height", "Höhe"],
];
/** Larger than this is more often a slip (millimetres, a missing comma) than furniture. */
const LARGE_CM = 500;

const start = () => {
  const { name = "", dimensions = {}, category, color } = props.initial ?? {};
  const cm = (d: Dim) => (dimensions[d] ? mmToCm(dimensions[d]) : null);
  return {
    name,
    width: cm("width"),
    depth: cm("depth"),
    height: cm("height"),
    category: category ?? guessCategory(name),
    color,
  };
};
const values = reactive(start());
const before = JSON.stringify(values);
const changed = computed(() => JSON.stringify(values) !== before);

// The category follows the name until it was chosen by hand.
let categoryChosen = props.initial?.category !== undefined;
watch(
  () => values.name,
  (name) => {
    if (!categoryChosen) values.category = guessCategory(name);
  },
);
const categoryOptions = CATEGORIES.map((c) => ({ value: c.value, label: c.label }));
function chooseCategory(category: unknown) {
  categoryChosen = true;
  values.category = category as FurnitureCategory;
}

// --- checking --------------------------------------------------------------------------------
const id = useId();
const root = ref<HTMLElement>();
const tried = ref(false);
const nameMissing = computed(() => tried.value && !values.name.trim());
const missing = computed(() => DIMS.filter(([dim]) => !(values[dim]! > 0)));
const marked = (dim: Dim) =>
  (tried.value || props.eager) && missing.value.some(([other]) => other === dim);

/** The large dimensions someone was asked about, so that saving again confirms them. */
const asked = ref<string>();
const large = computed(() =>
  DIMS.filter(([dim]) => values[dim]! > LARGE_CM)
    .map(([dim, label]) => `${label} ${formatCm(values[dim])} cm`)
    .join(", "),
);
const dimsMessage = computed(() => {
  if (tried.value && missing.value.length) {
    const labels = missing.value.map(([, label]) => label);
    const list = [labels.slice(0, -1).join(", "), labels.at(-1)].filter(Boolean).join(" und ");
    return labels.length > 1
      ? `${list} brauchen Werte über 0 cm, zum Beispiel 80,5.`
      : `${list} braucht einen Wert über 0 cm, zum Beispiel 80,5.`;
  }
  return asked.value && asked.value === large.value
    ? `${large.value}: Stimmt das? Dann bestätige noch einmal.`
    : undefined;
});

function read(): PieceInput | undefined {
  tried.value = true;
  if (!values.name.trim() || missing.value.length) {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid]")?.focus());
    return undefined;
  }
  if (large.value && asked.value !== large.value) {
    asked.value = large.value;
    return undefined;
  }
  return {
    name: values.name.trim(),
    dimensions: {
      width: cmToMm(values.width!),
      depth: cmToMm(values.depth!),
      height: cmToMm(values.height!),
    },
    category: values.category,
    ...(values.color && { color: values.color }),
  };
}
const focus = () => root.value?.querySelector("input")?.focus();
defineExpose({ read, focus, changed });

// --- drawing ---------------------------------------------------------------------------------
/** What is typed so far, seen from above like on the plan; half-size stand-ins until then. */
const drawn = computed<Dimensions>(() => ({
  width: cmToMm(values.width || 120),
  depth: cmToMm(values.depth || 60),
  height: cmToMm(values.height || 80),
}));
const drawnScale = computed(() => {
  const { width, depth, height } = drawn.value;
  return (Math.max(width, depth) + height * EXTRUSION) * 1.1;
});
</script>

<template>
  <div ref="root" class="piece-fields">
    <Field label="Name" :invalid="nameMissing">
      <Input
        v-model="values.name"
        :maxlength="200"
        :placeholder="namePlaceholder"
        :aria-describedby="nameMissing ? `${id}-name` : undefined"
      />
    </Field>
    <p v-if="nameMissing" :id="`${id}-name`" class="error" role="alert">
      Gib dem Möbel einen Namen, zum Beispiel „Sofa“.
    </p>
    <div class="dims">
      <CmField
        v-for="[dim, label] in DIMS"
        :key="dim"
        v-model="values[dim]"
        :label="label"
        :invalid="marked(dim)"
        :described-by="dimsMessage ? `${id}-dims` : undefined"
      />
    </div>
    <p v-if="dimsMessage" :id="`${id}-dims`" class="error" role="alert">{{ dimsMessage }}</p>
    <div class="sketch">
      <span class="drawing"
        ><PieceBlock :dimensions="drawn" :scale-mm="drawnScale" :color="values.color"
      /></span>
      <p>
        Von vorne gesehen: Die Breite geht von links nach rechts, die Tiefe von vorne nach hinten.
      </p>
    </div>
    <Field label="Kategorie">
      <Select
        :model-value="values.category"
        :options="categoryOptions"
        :teleport="false"
        aria-label="Kategorie"
        @update:model-value="chooseCategory"
      />
    </Field>
    <ColorField v-if="withColor" v-model="values.color" />
  </div>
</template>

<style scoped>
.piece-fields {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.dims {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}
.sketch {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.sketch p {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.drawing {
  flex: 0 0 4rem;
  height: 4rem;
  border: var(--rule-thin);
  background: var(--paper);
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
</style>
