<script setup lang="ts">
/**
 * A length in centimetres, kept to the millimetre as it was typed. A text field rather than a
 * number field: browsers read "80,5" by their own language, round to a step and complain in
 * their own words.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    invalid?: boolean;
    /** Id of the message that says what is wrong. */
    describedBy?: string;
    /** What the up and down keys change it by, in centimetres. */
    step?: number;
  }>(),
  { step: 1 },
);
const cm = defineModel<number | null>({ required: true });

const text = ref(formatCm(cm.value));
watch(cm, (value) => {
  if (parseCm(text.value) !== value) text.value = formatCm(value);
});

function type(value: string) {
  text.value = value;
  cm.value = parseCm(value);
}
/** Leaving the field tidies "80.5 cm" into "80,5"; what is no number stays, to be corrected. */
function tidy() {
  if (cm.value !== null) text.value = formatCm(cm.value);
}
function stepBy(direction: 1 | -1) {
  const next = Math.round(((cm.value ?? 0) + direction * props.step) * 10) / 10;
  if (next > 0) type(formatCm(next));
}
</script>

<template>
  <Field :label="`${label} (cm)`" :invalid="invalid">
    <Input
      :model-value="text"
      class="num"
      inputmode="decimal"
      autocomplete="off"
      :aria-describedby="describedBy"
      @update:model-value="type"
      @blur="tidy"
      @keydown.up.prevent="stepBy(1)"
      @keydown.down.prevent="stepBy(-1)"
    />
  </Field>
</template>
