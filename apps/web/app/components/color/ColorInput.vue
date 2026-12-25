<script setup lang="ts">
/** Any colour: the browser's own colour picker next to its hex code, for codes from shops or paints. */
const props = defineProps<{ modelValue: string; label: string }>();
const emit = defineEmits<{ "update:modelValue": [color: string] }>();

const text = ref(props.modelValue);
const invalid = ref(false);
watch(
  () => props.modelValue,
  (color) => {
    text.value = color;
    invalid.value = false;
  },
);

function commit(value: string) {
  const color = parseHex(value);
  invalid.value = !color;
  if (!color) return;
  text.value = color;
  if (color !== props.modelValue) emit("update:modelValue", color);
}
</script>

<template>
  <span class="color-input">
    <!-- `change` comes once the picker closes, so trying colours is one step to undo. -->
    <input
      type="color"
      :value="modelValue"
      :aria-label="`${label} auswählen`"
      @change="commit(($event.target as HTMLInputElement).value)"
    />
    <Input
      v-model="text"
      :aria-label="`${label} als Hex-Code`"
      :aria-invalid="invalid"
      :data-akaza-invalid="invalid || undefined"
      spellcheck="false"
      autocomplete="off"
      @change="commit(text)"
      @keydown.enter.prevent="commit(text)"
    />
  </span>
</template>

<style scoped>
.color-input {
  display: flex;
  min-width: 0;
}
input[type="color"] {
  flex: 0 0 2.75rem;
  width: 2.75rem;
  height: 2.5rem;
  padding: 0.25rem;
  background: var(--paper);
  border: var(--rule-thin);
  border-right: 0;
  border-radius: 0;
  cursor: pointer;
}
.color-input :deep(.akaza-input) {
  min-width: 0;
}
</style>
