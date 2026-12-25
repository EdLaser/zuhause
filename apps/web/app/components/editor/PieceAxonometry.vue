<script setup lang="ts">
import type { Dimensions } from "@zuhause/core";

/** The selected piece as a small axonometric block: front face width × height, receding by depth. */
const props = defineProps<{ dimensions: Dimensions; invalid: boolean; color?: string }>();

const BOX = { width: 300, height: 156, pad: 14 };

const shape = computed(() => {
  const { width, depth, height } = props.dimensions;
  const recede = depth * 0.5; // oblique depth at 45°, half length
  const total = { w: width + recede, h: height + recede };
  const s = Math.min(
    (BOX.width - 2 * BOX.pad - 40) / total.w,
    (BOX.height - 2 * BOX.pad) / total.h,
  );
  const w = width * s;
  const h = height * s;
  const r = recede * s;
  const x = BOX.pad + (BOX.width - 40 - 2 * BOX.pad - (w + r)) / 2;
  const y = BOX.pad + r + (BOX.height - 2 * BOX.pad - (h + r)) / 2;
  return {
    front: { x, y, w, h },
    top: `${x},${y} ${x + r},${y - r} ${x + w + r},${y - r} ${x + w},${y}`,
    side: `${x + w},${y} ${x + w + r},${y - r} ${x + w + r},${y + h - r} ${x + w},${y + h}`,
    heightLabel: { x: x + w + r + 14, y: y + h / 2 - r / 2 },
  };
});
</script>

<template>
  <svg
    :viewBox="`0 0 ${BOX.width} ${BOX.height}`"
    class="axo"
    :style="blockColors(color)"
    role="img"
    :aria-label="`Ansicht, ${mmToCm(dimensions.height)} cm hoch`"
  >
    <polygon :points="shape.top" class="top" />
    <polygon :points="shape.side" class="side" :class="{ invalid }" />
    <rect
      :x="shape.front.x"
      :y="shape.front.y"
      :width="shape.front.w"
      :height="shape.front.h"
      class="front"
    />
    <text
      :x="shape.heightLabel.x"
      :y="shape.heightLabel.y"
      class="label"
      :transform="`rotate(90 ${shape.heightLabel.x} ${shape.heightLabel.y})`"
    >
      {{ mmToCm(dimensions.height) }} cm hoch
    </text>
  </svg>
</template>

<style scoped>
.axo {
  display: block;
  width: 100%;
  max-width: 300px;
  margin: 0.25rem auto 0;
}
.top {
  fill: var(--piece, var(--top-face));
  stroke: var(--ink);
}
.side {
  fill: var(--piece-side, var(--side));
  stroke: var(--ink);
}
.side.invalid {
  fill: var(--ink);
}
.front {
  fill: var(--piece, var(--paper));
  stroke: var(--ink);
  stroke-width: 2;
}
.label {
  font-size: 0.8125rem;
  text-anchor: middle;
  fill: var(--ink);
}
</style>
