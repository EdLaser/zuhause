<script setup lang="ts">
import type { CatalogItem } from "@zuhause/core";

/** Corrects a catalog piece in place, below its row. */
const props = defineProps<{ item: CatalogItem }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();

const catalog = useCatalog();
const fields = useTemplateRef("fields");
const error = ref<string>();

async function save() {
  const piece = fields.value!.read();
  if (!piece) return;
  error.value = undefined;
  try {
    await catalog.update(props.item.id, { ...piece, color: piece.color ?? null });
    emit("saved");
  } catch {
    error.value = "Speichern hat nicht geklappt. Versuch es noch einmal.";
  }
}
</script>

<template>
  <form class="edit" novalidate :aria-label="`${item.name} bearbeiten`" @submit.prevent="save">
    <CatalogPieceFields ref="fields" :initial="item" with-color />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="strip">
      <Button type="submit" class="ink">Speichern</Button>
      <Button @click="emit('cancel')">Abbrechen</Button>
    </div>
  </form>
</template>

<style scoped>
.edit {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 32rem;
  margin: 0 0 1rem 6rem;
  padding: 1rem;
  border: var(--rule-heavy);
  background: var(--paper);
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
.strip {
  display: flex;
}
.strip :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
@media (max-width: 560px) {
  .edit {
    margin-left: 0;
  }
}
</style>
