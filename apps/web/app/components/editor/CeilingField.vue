<script setup lang="ts">
import { DEFAULT_CEILING_HEIGHT } from "@zuhause/core";

const { plan, setCeilingHeight } = useEditor();

function commit(cm: number | null) {
  if (cm === null || !(cm >= 100 && cm <= 1000)) return;
  setCeilingHeight(cmToMm(cm));
}
</script>

<template>
  <Field label="Raumhöhe (cm)">
    <NumberField
      :model-value="mmToCm(plan.ceilingHeight ?? DEFAULT_CEILING_HEIGHT)"
      :min="100"
      :max="1000"
      :step="1"
      aria-label="Raumhöhe in Zentimetern"
      @value-commit="commit"
    />
  </Field>
</template>
