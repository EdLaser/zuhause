<script setup lang="ts">
/** Joystick for walking on touch screens: up and down walks, to the sides turns. */
const emit = defineEmits<{ push: [to: { x: number; y: number }] }>();

const base = ref<HTMLElement>();
const at = ref({ x: 0, y: 0 });
let finger: number | undefined;

function move(to: { x: number; y: number }) {
  at.value = to;
  emit("push", { x: to.x, y: -to.y });
}
function follow(e: PointerEvent) {
  const box = base.value!.getBoundingClientRect();
  const reach = box.width / 2 - 22;
  const x = (e.clientX - box.left - box.width / 2) / reach;
  const y = (e.clientY - box.top - box.height / 2) / reach;
  const over = Math.max(1, Math.hypot(x, y));
  move({ x: x / over, y: y / over });
}
function onDown(e: PointerEvent) {
  if (finger !== undefined) return;
  finger = e.pointerId;
  base.value!.setPointerCapture(e.pointerId);
  follow(e);
}
const onMove = (e: PointerEvent) => e.pointerId === finger && follow(e);
function onUp(e: PointerEvent) {
  if (e.pointerId !== finger) return;
  finger = undefined;
  move({ x: 0, y: 0 });
}
onBeforeUnmount(() => finger !== undefined && emit("push", { x: 0, y: 0 }));
</script>

<template>
  <div
    ref="base"
    class="stick"
    role="group"
    aria-label="Joystick: nach oben gehen, zur Seite drehen"
    @pointerdown.prevent="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @lostpointercapture="onUp"
    @contextmenu.prevent
  >
    <i :style="{ '--x': at.x, '--y': at.y }" />
  </div>
</template>

<style scoped>
/* A ruled square with its axes; the ink handle keeps a paper rim on dark floors. */
.stick {
  --size: 7.5rem;
  --handle: 2.75rem;
  position: relative;
  width: var(--size);
  height: var(--size);
  background:
    linear-gradient(var(--ink), var(--ink)) center / 1px 100% no-repeat,
    linear-gradient(var(--ink), var(--ink)) center / 100% 1px no-repeat,
    var(--paper);
  border: var(--rule-thin);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  cursor: grab;
}
.stick i {
  position: absolute;
  top: calc(50% - var(--handle) / 2);
  left: calc(50% - var(--handle) / 2);
  width: var(--handle);
  height: var(--handle);
  background: var(--ink);
  border: 2px solid var(--paper);
  translate: calc(var(--x) * (var(--size) / 2 - 22px)) calc(var(--y) * (var(--size) / 2 - 22px));
  pointer-events: none;
}
</style>
