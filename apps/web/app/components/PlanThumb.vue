<script setup lang="ts">
import { outerWalls, type Point } from "@zuhause/core";

/**
 * Rooms drawn at a fixed scale (`mmPerPx` millimetres per pixel), so thumbnails of different
 * rooms or plans can be compared by size. Each room keeps its plane colour from the plan.
 */
const props = defineProps<{
  rooms: { outline: Point[]; plane: number }[];
  mmPerPx: number;
  /** Draw the unshared outer walls heavier, as on the plan. */
  shell?: boolean;
}>();

const box = computed(() => {
  const pts = props.rooms.flatMap((r) => r.outline);
  if (!pts.length) return undefined;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const min = { x: Math.min(...xs), y: Math.min(...ys) };
  const size = { w: Math.max(...xs) - min.x, h: Math.max(...ys) - min.y };
  return { min, size, width: size.w / props.mmPerPx, height: size.h / props.mmPerPx };
});
const points = (outline: Point[]) => outline.map((p) => `${p.x},${p.y}`).join(" ");
const shellPath = computed(() =>
  props.shell
    ? outerWalls(props.rooms.map((r) => r.outline))
        .map((s) => `M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}`)
        .join("")
    : "",
);
</script>

<template>
  <svg
    v-if="box"
    class="thumb"
    :width="Math.max(box.width, 1)"
    :height="Math.max(box.height, 1)"
    :viewBox="`${box.min.x} ${box.min.y} ${box.size.w} ${box.size.h}`"
    aria-hidden="true"
    overflow="visible"
  >
    <polygon
      v-for="(room, i) in rooms"
      :key="i"
      :points="points(room.outline)"
      :style="{ fill: roomPlane(room.plane).fill }"
      class="room"
    />
    <path v-if="shellPath" :d="shellPath" class="shell" />
  </svg>
</template>

<style scoped>
.thumb {
  display: block;
  flex: none;
}
.room {
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.shell {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2.5;
  stroke-linecap: square;
  vector-effect: non-scaling-stroke;
}
</style>
