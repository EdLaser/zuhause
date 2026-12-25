<script setup lang="ts">
import {
  rectangleSides,
  roomEdge,
  sharesWalls,
  type ResizeRefusal,
  type Room,
} from "@zuhause/core";

/** Size of the selected room: width and depth, or every wall's length where it is no rectangle. */
const props = defineProps<{ room: Room }>();
const editor = useEditor();
const { plan, view, markedWall, moveNeighbours } = editor;

const fields = computed(() => {
  const sides = rectangleSides(props.room.outline);
  const walls = sides
    ? [
        { edge: sides.width, label: "Breite" },
        { edge: sides.depth, label: "Tiefe" },
      ]
    : props.room.outline.map((_, edge) => ({ edge, label: `Wand ${edge + 1}` }));
  return walls.flatMap(({ edge, label }) => {
    const length = roomEdge(props.room, edge)?.length;
    // Slanted walls rarely come out at a whole millimetre.
    return length ? { edge, label, cm: mmToCm(Math.round(length)) } : [];
  });
});
const shared = computed(() => sharesWalls(plan.value, props.room));

const note = ref<string>();
/** Goes up with every refused length, so its field shows the real one again. */
const refusals = ref(0);
watch(plan, () => (note.value = undefined));

const NOTES: Record<ResizeRefusal, string> = {
  shape: "Das geht nicht: Eine Wand dieses Raums oder eines Nachbarraums würde zu kurz.",
  opening: "Das geht nicht: Eine Tür oder ein Fenster hätte in der Wand keinen Platz mehr.",
};
function resize(edge: number, was: number, cm: number | null) {
  if (cm === was) return;
  const refused = cm !== null && cm > 0 && editor.resizeWall(props.room.id, edge, cmToMm(cm));
  if (cm !== null && !refused) return;
  note.value = refused ? NOTES[refused] : undefined;
  refusals.value++;
  markedWall.value = undefined;
}
function unmark(edge: number) {
  if (markedWall.value === edge) markedWall.value = undefined;
}
</script>

<template>
  <div class="fields">
    <Field
      v-for="field in fields"
      :key="`${field.edge}-${refusals}`"
      :label="`${field.label} (cm)`"
      @focusin="markedWall = field.edge"
      @focusout="unmark(field.edge)"
    >
      <NumberField
        :model-value="field.cm"
        :min="10"
        :step="1"
        :step-snapping="false"
        :aria-label="`${field.label} des Raums in Zentimetern`"
        @value-commit="(v: number | null) => resize(field.edge, field.cm, v)"
      />
    </Field>
  </div>
  <p v-if="note" class="note" role="alert">{{ note }}</p>
  <Checkbox v-if="shared" v-model="moveNeighbours" label="Nachbarräume mit anpassen" />
  <p class="help">
    Es bewegt sich die rechte oder untere Wand.
    <template v-if="view === '2d'">Auf dem Plan ziehst du jede Wand an ihrem Griff.</template>
  </p>
</template>

<style scoped>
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
.help {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
</style>
