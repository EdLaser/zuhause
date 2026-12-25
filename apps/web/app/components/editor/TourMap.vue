<script setup lang="ts">
import { placeOpening, type Opening, type Point, type Room, planeOf } from "@zuhause/core";

/** Small plan for the room tour: where one is, where one looks, and every room to go to. */
const props = defineProps<{
  rooms: Room[];
  openings: Opening[];
  position: Point;
  /** Viewing direction in radians, clockwise from the plan's top. */
  yaw: number;
  /** Horizontal field of view in radians. */
  view: number;
  /** The room one stands in. */
  current?: string;
}>();
const emit = defineEmits<{ go: [room: string] }>();

/** Longest sides of the map on a desktop; phones scale it down in CSS. */
const MAX = { width: 208, height: 168 };
const box = computed(() => {
  const points = props.rooms.flatMap((r) => r.outline);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x, Math.max(...ys) - y];
  // Millimetres per pixel; small apartments are not blown up beyond 1:40.
  const scale = Math.max(w / MAX.width, h / MAX.height, 40);
  return { x, y, w, h, scale };
});
const points = (outline: Point[]) => outline.map((p) => `${p.x},${p.y}`).join(" ");

/** Doors and doorways between two rooms: gaps in the walls. */
const doors = computed(() =>
  props.openings.flatMap((o) => {
    const placed = o.kind === "window" ? undefined : placeOpening(props.rooms, o);
    if (!placed?.between) return [];
    const { a, b, inward, gap } = placed;
    const back = (p: Point) => ({ x: p.x - inward.x * gap, y: p.y - inward.y * gap });
    return [{ id: o.id, points: points([a, b, back(b), back(a)]) }];
  }),
);

/** What one sees, as a wedge opening up from one's own position. */
const wedge = computed(() => {
  const reach = 34 * box.value.scale;
  const half = Math.min(props.view / 2, 1.2);
  const at = (angle: number) => ({
    x: props.position.x + Math.sin(angle) * reach,
    y: props.position.y - Math.cos(angle) * reach,
  });
  return points([props.position, at(props.yaw - half), at(props.yaw + half)]);
});
</script>

<template>
  <svg
    class="map"
    role="group"
    aria-label="Karte"
    :width="box.w / box.scale + 12"
    :height="box.h / box.scale + 12"
    :viewBox="`${box.x - 6 * box.scale} ${box.y - 6 * box.scale} ${box.w + 12 * box.scale} ${box.h + 12 * box.scale}`"
  >
    <g
      v-for="(room, i) in rooms"
      :key="room.id"
      class="room"
      :class="{ current: room.id === current }"
      role="button"
      tabindex="0"
      :aria-label="room.id === current ? `${room.name}, hier bist du` : `${room.name}, hingehen`"
      @click="emit('go', room.id)"
      @keydown.enter.prevent="emit('go', room.id)"
      @keydown.space.prevent="emit('go', room.id)"
    >
      <title>{{ room.name }}</title>
      <polygon
        :points="points(room.outline)"
        :style="{ fill: roomPlane(planeOf(rooms, i)).fill }"
      />
    </g>
    <polygon v-for="d in doors" :key="d.id" :points="d.points" class="door" />
    <polygon :points="wedge" class="wedge" />
    <circle :cx="position.x" :cy="position.y" :r="5 * box.scale" class="me" />
  </svg>
</template>

<style scoped>
.map {
  display: block;
  background: var(--paper);
  border: var(--rule-thin);
}
.room {
  cursor: pointer;
}
.room polygon {
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.room.current polygon,
.room:hover polygon {
  stroke-width: 3;
}
.room:focus-visible {
  outline: none;
}
.room:focus-visible polygon {
  stroke-width: 4;
  stroke-dasharray: 4 3;
}
.door {
  fill: var(--paper);
  stroke: var(--paper);
  stroke-width: 3;
  vector-effect: non-scaling-stroke;
}
.door,
.wedge,
.me {
  pointer-events: none;
}
/* Readable on every room plane: ink with a paper rim. */
.wedge {
  fill: var(--ink);
  fill-opacity: 0.35;
  stroke: var(--ink);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.me {
  fill: var(--ink);
  stroke: var(--paper);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
@media (max-width: 760px) {
  .map {
    width: auto;
    height: auto;
    max-width: 8.5rem;
    max-height: 7.5rem;
  }
}
</style>
