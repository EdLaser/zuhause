<script setup lang="ts">
const props = defineProps<{
  pieces: readonly (LibraryPiece & { id?: string; color?: string })[];
  /** Cell size in mm; pass the same value to several libraries so they share one scale. */
  scaleMm: number;
  label: string;
  disabled?: boolean;
  /** Offer "Entfernen" under each cell (for the personal catalog). */
  removable?: boolean;
  /** A piece that was just removed: its cell offers to take that back. */
  removedId?: string;
}>();
const emit = defineEmits<{ pick: [piece: LibraryPiece]; remove: [id: string]; restore: [] }>();

const list = ref<HTMLElement>();
// The pressed button is gone with the piece; the one that takes it back gets the focus.
watch(
  () => props.removedId,
  async (id) => {
    await nextTick();
    if (id) list.value?.querySelector<HTMLElement>(".gone button")?.focus();
  },
);

const cm = (mm: number) => String(mmToCm(mm)).replace(".", ",");
</script>

<template>
  <ul ref="list" class="library" :aria-label="label">
    <li v-for="piece in pieces" :key="piece.id ?? piece.name">
      <div v-if="piece.id && piece.id === removedId" class="gone">
        <span class="name">{{ piece.name }}</span>
        <span class="dims">Aus dem Katalog entfernt</span>
        <button
          type="button"
          class="remove"
          :aria-label="`${piece.name} zurück in den Katalog holen`"
          @click="emit('restore')"
        >
          Rückgängig
        </button>
      </div>
      <template v-else>
        <button
          type="button"
          class="cell"
          :data-id="piece.id"
          :disabled="disabled"
          :aria-label="`${piece.name}, ${cm(piece.dimensions.width)} × ${cm(piece.dimensions.depth)} × ${cm(piece.dimensions.height)} cm, ins Zimmer stellen`"
          @click="emit('pick', piece)"
        >
          <PieceBlock :dimensions="piece.dimensions" :scale-mm="scaleMm" :color="piece.color" />
          <span class="name">{{ piece.name }}</span>
          <span class="dims"
            >{{ cm(piece.dimensions.width) }} × {{ cm(piece.dimensions.depth) }}</span
          >
        </button>
        <button
          v-if="removable && piece.id"
          type="button"
          class="remove"
          :aria-label="`${piece.name} aus dem Katalog entfernen`"
          @click="emit('remove', piece.id)"
        >
          Entfernen
        </button>
      </template>
    </li>
  </ul>
</template>

<style scoped>
/* Equal cells at one scale: a sofa and a stool can be compared by eye. */
.library {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: var(--rule-thin);
  border-left: var(--rule-thin);
}
.library li {
  display: flex;
  flex-direction: column;
  border-right: var(--rule-thin);
  border-bottom: var(--rule-thin);
}
.cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.1rem;
  width: 100%;
  padding: 0.35rem 0.4rem 0.5rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: var(--paper);
  border: 0;
  cursor: pointer;
}
.cell:hover:not(:disabled) {
  background: var(--ground);
}
.cell:active:not(:disabled) {
  background: var(--top-face);
}
.cell:disabled {
  cursor: default;
  opacity: 0.45;
}
.remove {
  padding: 0.25rem 0.4rem;
  font: inherit;
  font-size: 0.6875rem;
  text-align: left;
  color: var(--ink-soft);
  background: var(--paper);
  border: 0;
  border-top: 1px solid var(--rule);
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
.remove:hover {
  color: var(--ink);
  background: var(--ground);
}
.gone {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.35rem 0 0 0.4rem;
  background: var(--paper);
}
.gone .remove {
  margin: auto 0 0 -0.4rem;
}
.name {
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25;
  hyphens: auto;
  overflow-wrap: anywhere;
}
.dims {
  font-size: 0.6875rem;
  color: var(--ink-soft);
}
</style>
