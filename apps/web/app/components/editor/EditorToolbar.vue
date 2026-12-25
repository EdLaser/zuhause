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
  { value: "opening", label: narrow.value ? "Tür" : "Tür, Fenster" },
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
/* The bar is ruled into full-height cells: brand, name, tools, history, save state. */
.toolbar {
  display: flex;
  align-items: stretch;
  height: 4rem;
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
  flex: 0 1 16rem;
  min-width: 6rem;
  margin: 0 1rem;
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
.cells,
.history,
.cells :deep(.akaza-toggle-group) {
  display: flex;
  align-items: stretch;
}
.cells :deep(.akaza-toggle-group) {
  border: 0;
  border-right: var(--rule-thin);
}
.cells :deep(.akaza-toggle-group-item),
.cells :deep(.akaza-button) {
  min-height: 0;
  height: 100%;
  padding: 0 1.25rem;
  border: 0;
  border-left: var(--rule-thin);
}
.history :deep(.akaza-button:last-child) {
  border-right: var(--rule-thin);
}
.cells {
  flex: none;
}
/* Undo stays; redo keeps its shortcut when the bar gets tight. */
@media (max-width: 1240px) {
  .history .redo {
    display: none;
  }
}
.save {
  align-self: center;
  margin-left: auto;
  padding: 0 1.5rem;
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
  }
  .brand {
    padding: 0.75rem 1rem;
  }
  .project-name {
    width: auto;
    min-width: 0;
    flex: 1;
    margin: 0 0.5rem;
  }
  .save {
    order: 1;
    padding: 0 0.75rem 0 0;
    font-size: 0.8125rem;
  }
  /* Row two: the tools and Rückgängig as equal ruled cells across the full width. */
  .cells {
    order: 2;
    flex: 1 0 100%;
    height: 2.75rem;
    border-top: var(--rule-thin);
  }
  .cells :deep(.akaza-toggle-group) {
    flex: 3;
  }
  .cells :deep(.akaza-toggle-group-item) {
    flex: 1 1 auto;
  }
  .history {
    flex: 1.2;
  }
  .cells :deep(.akaza-toggle-group-item),
  .cells :deep(.akaza-button) {
    padding: 0 0.4rem;
    font-size: 0.8125rem;
  }
  .cells :deep(.akaza-toggle-group-item:first-child) {
    border-left: 0;
  }
  .history :deep(.akaza-button) {
    flex: 1;
  }
  .history :deep(.akaza-button:last-child) {
    border-right: 0;
  }
  .history .redo {
    display: none;
  }
}
</style>
