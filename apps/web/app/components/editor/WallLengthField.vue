<script setup lang="ts">
/** A wall's length in centimetres, to the millimetre. Shows the real length again if a new one is refused. */
const props = defineProps<{ label: string; cm: number }>();
const emit = defineEmits<{ commit: [cm: number] }>();

const MIN_CM = 10;
const value = ref<number | null>(props.cm);
const showReal = () => (value.value = props.cm);
watch(() => props.cm, showReal);

async function commit(cm: number | null) {
  if (cm !== null && cm !== props.cm) emit("commit", cm);
  await nextTick();
  showReal();
}
/** Enter confirms like leaving the field does, and stays in it. */
function confirm(event: KeyboardEvent) {
  const input = event.target as HTMLInputElement;
  input.blur();
  input.focus();
}

const root = ref<HTMLElement>();
onMounted(() => {
  const input = root.value!.querySelector("input")!;
  // The number field keeps to the minimum itself. The browser would also call every length
  // between two steps (523.5 cm) wrong, and every first digit too small.
  input.step = "any";
  input.removeAttribute("min");
  // Its buttons only have English names. The arrow keys do the same from the field, so Tab
  // goes from one length to the next.
  const buttons = root.value!.querySelectorAll("button");
  buttons.forEach((button, i) => {
    button.ariaLabel = `${props.label} ${i ? "vergrößern" : "verkleinern"}`;
    button.tabIndex = -1;
  });
});
</script>

<template>
  <div ref="root" class="wall-length">
    <Field :label="`${label} (cm)`">
      <NumberField
        v-model="value"
        :min="MIN_CM"
        :step="1"
        :step-snapping="false"
        :aria-label="`${label} des Raums in Zentimetern`"
        @value-commit="commit"
        @keydown.enter.prevent="confirm"
      />
    </Field>
  </div>
</template>

<style scoped>
.wall-length {
  min-width: 0;
}
@media (max-width: 760px) {
  .wall-length :deep(.akaza-number-field-input) {
    min-height: 2.75rem;
  }
  .wall-length :deep(button) {
    flex-basis: 2.75rem;
    min-height: 2.75rem;
  }
}
</style>
