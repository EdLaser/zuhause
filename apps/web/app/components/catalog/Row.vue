<script setup lang="ts">
import type { CatalogItem } from "@zuhause/core";
import type { Grouping } from "~/composables/useCatalogGrouping";

/** One piece of the catalog: its drawing, photo and dimensions, and the form to correct it. */
const props = defineProps<{
  item: CatalogItem;
  scaleMm: number;
  /** What the group's heading already says is left out of the row. */
  grouping: Grouping;
  /** Brings a piece into view. No event, because a piece taken back has a new row by then. */
  show: (id: string) => void;
}>();
const emit = defineEmits<{ place: [] }>();

const catalog = useCatalog();
const row = ref<HTMLElement>();
const editing = ref(false);
const saved = ref(false);
const imageFailed = ref(false);
const removed = computed(() => catalog.isRemoved(props.item.id));

const cm = (mm: number) => formatCm(mmToCm(mm));
function edit() {
  saved.value = false;
  editing.value = true;
}
/** Closes the form and hands the focus to the button that stands where it was opened. */
async function close(withSave = false) {
  editing.value = false;
  saved.value = withSave;
  await nextTick();
  row.value?.querySelector<HTMLElement>(".actions button:last-child")?.focus();
}

// Removed from its form: the offer to take it back gets the focus.
watch(removed, (gone) => void (gone && editing.value && close()));

const undo = useSaving("Zurückholen hat nicht geklappt. Versuch es noch einmal.");
async function restore() {
  let id: string | undefined;
  await undo.run(async () => (id = (await catalog.restore())?.id));
  if (id) props.show(id);
}
</script>

<template>
  <li :id="`piece-${item.id}`" ref="row" class="item" tabindex="-1">
    <div v-if="removed" class="gone">
      <p :id="`gone-${item.id}`">
        „{{ item.name }}“ ist aus dem Katalog entfernt. Bereits geplante Möbel bleiben stehen.
      </p>
      <p v-if="undo.error.value" role="alert">{{ undo.error.value }}</p>
      <span class="actions"
        ><Button :aria-describedby="`gone-${item.id}`" @click="restore">Rückgängig</Button></span
      >
    </div>
    <template v-else>
      <div class="row">
        <span class="thumb"
          ><PieceBlock :dimensions="item.dimensions" :scale-mm="scaleMm" :color="item.color"
        /></span>
        <span v-if="item.image && !imageFailed" class="photo"
          ><img
            :src="item.image"
            alt=""
            referrerpolicy="no-referrer"
            loading="lazy"
            @error="imageFailed = true"
        /></span>
        <span class="info">
          <strong>{{ item.name }}</strong>
          <span class="dims-text num"
            >{{ cm(item.dimensions.width) }} × {{ cm(item.dimensions.depth) }} ×
            {{ cm(item.dimensions.height) }} cm</span
          >
          <span class="meta">
            <template v-if="grouping === 'shop'">{{ categoryLabel(item.category) }}</template>
            <template v-else-if="item.source.type === 'manual'">Eigene Maße</template>
            <a
              v-if="item.source.type === 'shop'"
              :href="item.source.url"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="`${item.name} bei ${item.source.shop} ansehen`"
              >{{ grouping === "shop" ? "Zum Shop" : item.source.shop }}</a
            >
            <span class="saved" role="status">{{ saved ? "Gespeichert" : "" }}</span>
          </span>
        </span>
        <span class="actions">
          <template v-if="!editing">
            <Button :aria-label="`${item.name} einplanen`" @click="emit('place')">Einplanen</Button>
            <Button :aria-label="`${item.name} bearbeiten`" @click="edit">Bearbeiten</Button>
          </template>
        </span>
      </div>
      <CatalogEditForm v-if="editing" :item="item" @saved="close(true)" @cancel="close()" />
    </template>
  </li>
</template>

<style scoped>
.item {
  border-bottom: 1px solid var(--rule);
}
.row,
.gone {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem 0;
}
.gone p {
  flex: 1;
  margin: 0;
  font-size: 0.9375rem;
  overflow-wrap: anywhere;
}
.thumb,
.photo {
  flex: 0 0 5rem;
  width: 5rem;
  height: 5rem;
  border: var(--rule-thin);
  background: var(--paper);
}
.photo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}
.info strong {
  font-weight: 600;
  hyphens: auto;
  overflow-wrap: anywhere;
}
.dims-text {
  font-size: 0.9375rem;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.75rem;
  font-size: 0.9375rem;
  color: var(--ink-soft);
}
/* One above the other they are as high as the drawing and leave the name its room. */
.actions {
  display: flex;
  flex: none;
  flex-direction: column;
}
.actions :deep(.akaza-button + .akaza-button) {
  margin-top: -1px;
}
.saved {
  font-weight: 500;
  color: var(--ink);
}
@media (max-width: 560px) {
  .photo {
    display: none;
  }
  .row {
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }
  .row .actions {
    flex-basis: 100%;
    flex-direction: row;
  }
  .row .actions :deep(.akaza-button) {
    flex: 1;
  }
  .row .actions :deep(.akaza-button + .akaza-button) {
    margin: 0 0 0 -1px;
  }
  .meta {
    align-items: center;
  }
  .meta a {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
  }
}
</style>
