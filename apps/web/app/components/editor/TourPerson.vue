<script setup lang="ts">
import { DEFAULT_CEILING_HEIGHT } from "@zuhause/core";

/** How tall the person on the tour is: a small label that opens the field to change it. */
const { plan } = useEditor();
const { height, setHeight } = usePersonHeight();
const open = ref(false);
const ducking = computed(() => height.value > (plan.value.ceilingHeight ?? DEFAULT_CEILING_HEIGHT));
function commit(cm: number | null) {
  if (cm !== null) setHeight(cmToMm(cm));
}
</script>

<template>
  <div class="person">
    <Button :aria-expanded="open" @click="open = !open"
      >{{ mmToCm(height) }} cm groß{{ ducking ? ", gebückt" : "" }}</Button
    >
    <div v-if="open" class="panel">
      <Field label="Körpergröße (cm)">
        <NumberField
          :model-value="mmToCm(height)"
          :min="mmToCm(PERSON_HEIGHT.min)"
          :max="mmToCm(PERSON_HEIGHT.max)"
          :step="5"
          aria-label="Körpergröße in Zentimetern"
          @value-commit="commit"
        />
      </Field>
      <p v-if="ducking">Die Decke ist niedriger, deshalb geht die Person gebückt.</p>
    </div>
  </div>
</template>

<style scoped>
.person {
  font-size: 0.875rem;
  pointer-events: auto;
}
.person > :deep(.akaza-button) {
  font-size: 0.875rem;
}
.panel {
  width: 13rem;
  margin-top: -1px;
  padding: 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
}
.panel p {
  margin: 0.6rem 0 0;
}
</style>
