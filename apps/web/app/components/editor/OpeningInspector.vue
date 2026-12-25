<script setup lang="ts">
import type { Opening } from "@zuhause/core";

/** Size, place and swing of the selected door or window. */
const props = defineProps<{ opening: Opening }>();
const editor = useEditor();
const note = ref<string>();
watch(
  () => props.opening.id,
  () => (note.value = undefined),
);

const NOTES = {
  wall: "Das passt nicht: Die Wand ist zu kurz, oder dort ist schon eine Tür oder ein Fenster.",
  height: "Das passt nicht: Die Oberkante läge über der Raumhöhe.",
};
function change(patch: Partial<Opening>) {
  const refused = editor.changeOpening(props.opening.id, patch);
  note.value = refused && NOTES[refused];
}
const valid = (cm: number | null, min: number): cm is number => cm !== null && cm >= min;

const setSize = (key: "width" | "height", cm: number | null) =>
  valid(cm, 1) && change({ [key]: cmToMm(cm) });
const setSill = (cm: number | null) => valid(cm, 0) && change({ sill: cmToMm(cm) });
/** Measured with a tape from the corner to the near side of the opening. */
const corner = computed(() => mmToCm(Math.round(props.opening.at - props.opening.width / 2)));
const setCorner = (cm: number | null) =>
  valid(cm, 0) && change({ at: Math.round(cmToMm(cm) + props.opening.width / 2) });
</script>

<template>
  <h2 id="opening-title" class="display">{{ openingLabel(opening) }}</h2>
  <div class="fields">
    <Field label="Breite (cm)">
      <NumberField
        :model-value="mmToCm(opening.width)"
        :min="1"
        :step="0.5"
        aria-label="Breite in Zentimetern"
        @value-commit="(v: number | null) => setSize('width', v)"
      />
    </Field>
    <Field label="Höhe (cm)">
      <NumberField
        :model-value="mmToCm(opening.height)"
        :min="1"
        :step="0.5"
        aria-label="Höhe in Zentimetern"
        @value-commit="(v: number | null) => setSize('height', v)"
      />
    </Field>
    <Field v-if="opening.kind === 'window'" label="Brüstung (cm)">
      <NumberField
        :model-value="mmToCm(opening.sill)"
        :min="0"
        :step="0.5"
        aria-label="Brüstungshöhe in Zentimetern"
        @value-commit="setSill"
      />
    </Field>
    <Field label="Zur Ecke (cm)">
      <NumberField
        :model-value="corner"
        :min="0"
        :step="0.5"
        aria-label="Abstand zur Ecke in Zentimetern"
        @value-commit="setCorner"
      />
    </Field>
  </div>
  <p v-if="note" class="note" role="alert">{{ note }}</p>
  <div class="actions">
    <template v-if="opening.kind === 'door'">
      <Button @click="change({ hinge: opening.hinge === 'end' ? 'start' : 'end' })"
        >Anschlag wechseln</Button
      >
      <Button @click="change({ swing: opening.swing === 'out' ? 'in' : 'out' })"
        >Zur anderen Seite öffnen</Button
      >
    </template>
    <Button title="Entfernen (Entf)" @click="editor.deleteSelected()">Entfernen</Button>
  </div>
</template>

<style scoped>
h2 {
  font-size: 1.875rem;
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
.note {
  margin: 0;
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-size: 0.875rem;
  font-weight: 500;
}
.actions {
  display: flex;
  flex-wrap: wrap;
}
.actions :deep(.akaza-button) {
  flex: 1 0 auto;
  margin: 0 -1px -1px 0;
}
</style>
