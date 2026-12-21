<script setup lang="ts">
import type { Tool } from "~/composables/usePlanEditor";

const editor = useEditor();
const { tool, saveState, canUndo, canRedo, name } = editor;

// Phones get shorter tool labels so the tools and Rückgängig fit one row.
const narrow = ref(false);
let query: MediaQueryList | undefined;
const onQuery = () => (narrow.value = query!.matches);
onMounted(() => {
  query = window.matchMedia("(max-width: 760px)");
  onQuery();
  query.addEventListener("change", onQuery);
});
onBeforeUnmount(() => query?.removeEventListener("change", onQuery));

const tools = computed(() => [
  { value: "select", label: "Auswählen" },
  { value: "room", label: narrow.value ? "Raum" : "Raum zeichnen" },
  { value: "furniture", label: "Möbel" },
]);
const toolModel = computed({
  get: () => tool.value,
  set: (value) => (tool.value = (Array.isArray(value) ? value[0] : value) as Tool),
});

const saveLabel = computed(
  () =>
    ({
      saved: "Gespeichert",
      saving: "Speichert …",
      unsaved: "Ungespeichert",
      error: "Speichern fehlgeschlagen",
    })[saveState.value],
);
</script>

<template>
  <header class="toolbar">
    <NuxtLink to="/" class="brand display" aria-label="zuhause, alle Projekte">zuhause</NuxtLink>
    <Input v-model="name" class="project-name" aria-label="Projektname" />
    <div class="cells">
      <ToggleGroup
        v-model="toolModel"
        :options="tools"
        type="single"
        aria-label="Werkzeug"
        class="tools"
      />
      <div class="history">
        <Button :disabled="!canUndo" title="Rückgängig (⌘Z)" @click="editor.undo()"
          >Rückgängig</Button
        >
        <Button class="redo" :disabled="!canRedo" title="Wiederholen (⇧⌘Z)" @click="editor.redo()"
          >Wiederholen</Button
        >
      </div>
    </div>
    <span class="save" :class="saveState" role="status">{{ saveLabel }}</span>
  </header>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: stretch;
  gap: 1rem;
  height: 4rem;
  padding-right: 1.5rem;
  background: var(--paper);
  border-bottom: var(--rule-heavy);
}
.brand {
  display: flex;
  align-items: center;
  padding: 0 1.5rem;
  background: var(--ink);
  color: var(--paper);
  font-size: 1.625rem;
  font-weight: 400;
  text-decoration: none;
  letter-spacing: -0.01em;
}
.project-name {
  align-self: center;
  width: 16rem;
  border-color: transparent;
  font-size: 1rem;
}
.project-name,
.project-name :deep(input) {
  text-overflow: ellipsis;
}
.project-name:hover {
  border-color: var(--rule);
}
.cells {
  display: flex;
  align-self: center;
  gap: 1rem;
}
.history {
  display: flex;
}
.history :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
.save {
  align-self: center;
  margin-left: auto;
  font-size: 0.875rem;
  color: var(--ink-soft);
  white-space: nowrap;
}
.save.error {
  color: var(--ink);
  font-weight: 600;
  text-decoration: underline double;
}
@media (max-width: 760px) {
  .toolbar {
    flex-wrap: wrap;
    height: auto;
    gap: 0.5rem 0.75rem;
    padding: 0 0.75rem 0.5rem 0;
  }
  .brand {
    padding: 0.75rem 1rem;
  }
  .project-name {
    width: auto;
    min-width: 0;
    flex: 1;
  }
  .save {
    order: 1;
    margin-left: 0;
    font-size: 0.8125rem;
  }
  .cells {
    order: 2;
    flex: 1 0 100%;
    justify-content: space-between;
    gap: 0.5rem;
    padding-left: 0.75rem;
  }
  .history .redo {
    display: none;
  }
  .cells :deep(.akaza-toggle-group-item),
  .cells :deep(.akaza-button) {
    padding-inline: 0.7rem;
    font-size: 0.875rem;
  }
}
</style>
