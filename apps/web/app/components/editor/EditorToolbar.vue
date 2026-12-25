<script setup lang="ts">
import type { Tool } from "~/composables/usePlanEditor";

const editor = useEditor();
const { tool, saveState, canUndo, canRedo, name, project, readonly } = editor;
const sharing = ref(false);
const online = useOnline();
const phone = usePhone();

// Phones and narrow windows get shorter tool labels so the tools and Rückgängig fit one row.
const narrow = ref(false);
let query: MediaQueryList | undefined;
const onQuery = () => (narrow.value = query!.matches);
onMounted(() => {
  query = window.matchMedia("(max-width: 1130px)");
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

const errorLabel = computed(() => {
  if (narrow.value) return online.value ? "Nicht gespeichert" : "Offline";
  return online.value ? "Speichern fehlgeschlagen" : "Offline, wird später gespeichert";
});
const saveLabel = computed(
  () =>
    ({
      saved: "Gespeichert",
      saving: "Speichert …",
      unsaved: "Ungespeichert",
      error: errorLabel.value,
      conflict: "Nicht gespeichert",
    })[saveState.value],
);
</script>

<template>
  <header class="toolbar" :class="{ phone }">
    <NuxtLink to="/" class="brand display" aria-label="zuhause, alle Projekte">zuhause</NuxtLink>
    <p v-if="readonly" class="shared-name">
      <strong>{{ name }}</strong>
      <span v-if="project.owner">von {{ project.owner }}</span>
    </p>
    <Input v-else v-model="name" class="project-name" aria-label="Projektname" />
    <div v-if="!readonly" class="cells">
      <ToggleGroup
        v-if="!phone"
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
    <span v-if="readonly" class="save">Nur ansehen</span>
    <template v-else>
      <span class="save" :class="saveState" role="status">{{ saveLabel }}</span>
      <Button class="share" @click="sharing = true">{{
        project.role === "owner" ? "Teilen" : "Geteilt"
      }}</Button>
      <EditorShareDialog v-model="sharing" />
    </template>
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
.shared-name {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  align-content: center;
  gap: 0 0.75rem;
  flex: 1;
  min-width: 0;
  margin: 0 1.25rem;
}
.shared-name strong {
  font-weight: 600;
}
.shared-name span {
  font-size: 0.875rem;
  color: var(--ink-soft);
}
.toolbar :deep(.share) {
  flex: none;
  min-height: 0;
  padding: 0 1.25rem;
  border: 0;
  border-left: var(--rule-thin);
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
.save.error,
.save.conflict {
  color: var(--ink);
  font-weight: 600;
  text-decoration: underline double;
}
/* A phone on its side or a small tablet: still one row, in tighter cells. */
@media (max-width: 1130px) {
  .project-name {
    min-width: 3rem;
    margin: 0 0.5rem;
  }
  .cells :deep(.akaza-toggle-group-item),
  .cells :deep(.akaza-button),
  .toolbar :deep(.share) {
    padding: 0 0.7rem;
    font-size: 0.875rem;
  }
  .brand {
    padding: 0 1rem;
  }
  .save {
    padding: 0 0.75rem;
    font-size: 0.8125rem;
  }
}
/* On phones one row: the name with its state below, Rückgängig, Teilen. The tools are in the bar. */
.toolbar.phone {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  grid-template-rows: 1fr 1fr;
  height: 3.25rem;
}
.phone > :is(.brand, .cells, .share) {
  grid-row: 1 / -1;
}
.phone .brand {
  padding: 0 0.75rem;
  font-size: 1.375rem;
}
.phone .cells {
  grid-column: 3;
}
.phone .history :deep(.akaza-button:last-child) {
  border-right: 0;
}
.phone .history .redo {
  display: none;
}
.phone :is(.project-name, .shared-name, .save) {
  grid-column: 2;
  align-self: end;
  width: auto;
  margin: 0;
  padding: 0 0.75rem;
}
/* The whole height is there to tap, the state lies over its lower part. */
.phone .project-name {
  grid-row: 1 / -1;
  align-self: stretch;
  height: auto;
  padding-bottom: 1.25rem;
}
.phone .shared-name {
  grid-row: 1;
  flex-wrap: nowrap;
  overflow: hidden;
  white-space: nowrap;
}
.phone .save {
  grid-row: 2;
  align-self: start;
  overflow: hidden;
  font-size: 0.75rem;
  text-overflow: ellipsis;
  pointer-events: none;
}
@media (max-width: 350px) {
  .phone .brand {
    padding: 0 0.5rem;
    font-size: 1.125rem;
  }
  .toolbar.phone .history :deep(.akaza-button),
  .toolbar.phone :deep(.share) {
    padding: 0 0.4rem;
    font-size: 0.8125rem;
  }
  .phone :is(.project-name, .shared-name, .save) {
    padding-right: 0.4rem;
    padding-left: 0.4rem;
  }
}
</style>
