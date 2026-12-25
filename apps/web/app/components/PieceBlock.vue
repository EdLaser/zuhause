<script setup lang="ts">
import type { Dimensions } from "@zuhause/core";

/**
 * A piece of furniture drawn as on the plan, a block in its own colour or white, extruded up-right by its height,
 * centred in a square of `scaleMm` millimetres. Blocks drawn with the same `scaleMm` compare by size.
 */
const props = defineProps<{ dimensions: Dimensions; scaleMm: number; color?: string }>();

const shape = computed(() => {
  const { width: w, depth: d, height: h } = props.dimensions;
  const L = props.scaleMm;
  const o = h * EXTRUSION;
  const x = (L - w - o) / 2;
  const y = (L - d + o) / 2;
  const rect = (dx: number, dy: number) =>
    [
      [x + dx, y + dy],
      [x + w + dx, y + dy],
      [x + w + dx, y + d + dy],
      [x + dx, y + d + dy],
    ]
      .map((p) => p.join(","))
      .join(" ");
  return {
    top: rect(o, -o),
    base: rect(0, 0),
    // The two faces seen from below-left: the front (bottom edge) and the left side.
    front: `${x},${y + d} ${x + w},${y + d} ${x + w + o},${y + d - o} ${x + o},${y + d - o}`,
    left: `${x},${y} ${x},${y + d} ${x + o},${y + d - o} ${x + o},${y - o}`,
  };
});
</script>

<template>
  <svg
    class="block"
    :viewBox="`0 0 ${scaleMm} ${scaleMm}`"
    :style="blockColors(color)"
    aria-hidden="true"
  >
    <polygon :points="shape.front" class="side" />
    <polygon :points="shape.left" class="side" />
    <polygon :points="shape.top" class="top" />
    <polygon :points="shape.base" class="base" />
  </svg>
</template>

<style scoped>
.block {
  display: block;
  width: 100%;
  aspect-ratio: 1;
}
.side {
  fill: var(--piece-side, var(--side));
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.top {
  fill: var(--piece, var(--paper));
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
</style>
