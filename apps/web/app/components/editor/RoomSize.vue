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
const { plan, view, markedWall, moveNeighbours, wallRefusal } = editor;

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

const NOTES: Record<ResizeRefusal, string> = {
  shape: "Das geht nicht: Eine Wand dieses Raums oder eines Nachbarraums würde zu kurz.",
  opening: "Das geht nicht: Eine Tür oder ein Fenster hätte in der Wand keinen Platz mehr.",
};
function unmark(edge: number) {
  if (markedWall.value === edge) markedWall.value = undefined;
}
</script>

<template>
  <div class="fields">
    <EditorWallLengthField
      v-for="field in fields"
      :key="field.edge"
      :label="field.label"
      :cm="field.cm"
      @commit="editor.resizeWall(room.id, field.edge, cmToMm($event))"
      @focusin="markedWall = field.edge"
      @focusout="unmark(field.edge)"
    />
  </div>
  <p v-if="wallRefusal" class="note" role="alert">{{ NOTES[wallRefusal] }}</p>
  <Checkbox v-if="shared" v-model="moveNeighbours" label="Nachbarräume mit anpassen" />
  <!-- The plan shows which wall moves; without it, words have to. -->
  <p v-if="view !== '2d'" class="help">Es bewegt sich die rechte oder untere Wand.</p>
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
