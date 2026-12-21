<script setup lang="ts">
import type { Dimensions } from "@zuhause/core";

defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ pick: [piece: LibraryPiece] }>();

const L = LIBRARY_MM;
/** The piece as a block at the library's single scale, centred in a square cell. */
function block({ width: w, depth: d, height: h }: Dimensions) {
  const o = h * EXTRUSION;
  const x = (L - w - o) / 2;
  const y = (L - d + o) / 2;
  const pts = (dx: number, dy: number) =>
    [
      [x + dx, y + dy],
      [x + w + dx, y + dy],
      [x + w + dx, y + d + dy],
      [x + dx, y + d + dy],
    ]
      .map((p) => p.join(","))
      .join(" ");
  return {
    top: pts(o, -o),
    base: pts(0, 0),
    // The two faces seen from below-left: the front (bottom edge) and the left side.
    front: `${x},${y + d} ${x + w},${y + d} ${x + w + o},${y + d - o} ${x + o},${y + d - o}`,
    left: `${x},${y} ${x},${y + d} ${x + o},${y + d - o} ${x + o},${y - o}`,
  };
}
const cm = (mm: number) => String(mmToCm(mm)).replace(".", ",");
</script>

<template>
  <ul class="library" aria-label="Möbelbibliothek">
    <li v-for="piece in LIBRARY" :key="piece.name">
      <button
        type="button"
        class="cell"
        :disabled="disabled"
        :aria-label="`${piece.name}, ${cm(piece.dimensions.width)} × ${cm(piece.dimensions.depth)} × ${cm(piece.dimensions.height)} cm, ins Zimmer stellen`"
        @click="emit('pick', piece)"
      >
        <svg :viewBox="`0 0 ${L} ${L}`" aria-hidden="true">
          <template v-for="b in [block(piece.dimensions)]" :key="piece.name">
            <polygon :points="b.front" class="side" />
            <polygon :points="b.left" class="side" />
            <polygon :points="b.top" class="top" />
            <polygon :points="b.base" class="base" />
          </template>
        </svg>
        <span class="name">{{ piece.name }}</span>
        <span class="dims"
          >{{ cm(piece.dimensions.width) }} × {{ cm(piece.dimensions.depth) }}</span
        >
      </button>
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
.cell {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.1rem;
  width: 100%;
  height: 100%;
  padding: 0.35rem 0.4rem 0.5rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: var(--paper);
  border: 0;
  border-right: var(--rule-thin);
  border-bottom: var(--rule-thin);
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
svg {
  display: block;
  width: 100%;
  aspect-ratio: 1;
}
.side {
  fill: var(--side);
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.top {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 1.25;
  vector-effect: non-scaling-stroke;
}
.base {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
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
