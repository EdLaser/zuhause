<script setup lang="ts">
/**
 * The edge between plan and panel on phones: dragged it gives one of them more room, tapped it
 * switches between half and tall. `height` is the panel's height as a CSS length.
 */
const height = defineModel<string>({ required: true });

/** Only the name, half the screen, or as good as all of it. */
const STOPS = ["6rem", "42%", "72%"] as const;
const HALF = STOPS[1];
const TALL = STOPS[2];
const DRAG_THRESHOLD_PX = 4;

const handle = ref<HTMLButtonElement>();
const tall = computed(() => height.value === TALL);

let drag: { y: number; from: number; whole: number; moved: boolean } | undefined;
function start(e: PointerEvent) {
  const panel = handle.value!.nextElementSibling!;
  handle.value!.setPointerCapture(e.pointerId);
  drag = {
    y: e.clientY,
    from: panel.getBoundingClientRect().height,
    whole: handle.value!.parentElement!.clientHeight,
    moved: false,
  };
}
function move(e: PointerEvent) {
  if (!drag) return;
  const by = drag.y - e.clientY;
  drag.moved ||= Math.abs(by) > DRAG_THRESHOLD_PX;
  if (!drag.moved) return;
  height.value = `${Math.min(drag.whole * 0.72, Math.max(96, drag.from + by))}px`;
}
/** Lets go at the nearest stop. */
function end() {
  if (drag?.moved) {
    const px = Number.parseFloat(height.value);
    const { whole } = drag;
    const at = [96, whole * 0.42, whole * 0.72];
    const distances = at.map((stop) => Math.abs(stop - px));
    height.value = STOPS[distances.indexOf(Math.min(...distances))]!;
  }
}
function toggle() {
  // The click that ends a drag has done its work already.
  if (!drag?.moved) height.value = height.value === HALF ? TALL : HALF;
  drag = undefined;
}
</script>

<template>
  <button
    ref="handle"
    type="button"
    class="handle"
    :aria-expanded="tall"
    :aria-label="height === HALF ? 'Bereich vergrößern' : 'Bereich auf halbe Höhe'"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @click="toggle"
  />
</template>

<style scoped>
.handle {
  position: relative;
  display: none;
  height: 1.25rem;
  padding: 0;
  background: var(--paper);
  border: 0;
  border-top: var(--rule-heavy);
  border-radius: 0;
  cursor: ns-resize;
  touch-action: none;
}
.handle::before {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 2.5rem;
  height: 3px;
  background: var(--ink);
  translate: -50% -50%;
}
/* A finger may also land a little above or below the line. */
.handle::after {
  content: "";
  position: absolute;
  inset: -0.75rem 0 -0.75rem;
}
.handle:focus-visible {
  z-index: 1;
}
@media (max-width: 760px) {
  .handle {
    display: block;
  }
}
/* Lying on its side a phone shows plan and panel next to each other. */
@media (max-width: 760px) and (max-height: 500px) and (orientation: landscape) {
  .handle {
    display: none;
  }
}
</style>
