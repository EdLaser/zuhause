<script setup lang="ts">
import type { CatalogItem } from "@zuhause/core";
import type { ConfirmedImport } from "~/components/catalog/ImportPreview.vue";

const catalog = useCatalog();
const loadFailed = ref(false);
async function load() {
  loadFailed.value = false;
  loadFailed.value = !(await catalog.load(true));
}
onMounted(load);
onBeforeUnmount(catalog.forgetRemoved);

// --- list ----------------------------------------------------------------------------------
const SORT_KEY = "zuhause:catalog-sort";
const sort = ref<CatalogSort>("newest");
onMounted(() => {
  const saved = localStorage.getItem(SORT_KEY);
  sort.value = CATALOG_SORTS.find((s) => s.value === saved)?.value ?? "newest";
});
watch(sort, (s) => localStorage.setItem(SORT_KEY, s));

const query = ref("");
const search = ref<HTMLElement>();
const found = computed(() =>
  sortCatalog(searchCatalog(catalog.listed.value, query.value), sort.value),
);
const {
  grouping,
  options: groupingOptions,
  model: groupingModel,
  groups,
} = useCatalogGrouping(found);
/** Without a piece that was just removed and only stands there to be taken back. */
const count = (items: readonly { id: string }[]) =>
  items.filter((i) => !catalog.isRemoved(i.id)).length;
const total = computed(() => {
  const all = catalog.items.value.length;
  return query.value.trim() ? `${count(found.value)} von ${all}` : `${all}`;
});
/** Every block on the page at one scale, so pieces compare by size. */
const scaleMm = computed(() => libraryScale([...catalog.items.value, ...LIBRARY]));

function clearSearch() {
  query.value = "";
  search.value?.querySelector("input")?.focus();
}
/** Brings a piece into view and focuses it, also when the search was hiding it. */
async function show(id: string) {
  if (!found.value.some((i) => i.id === id)) query.value = "";
  await nextTick();
  const row = document.getElementById(`piece-${id}`);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "center" });
}

/** The piece that goes into an apartment, while the dialog asks which. */
const placing = ref<CatalogItem>();
const choosing = ref(false);
function place(item: CatalogItem) {
  placing.value = item;
  choosing.value = true;
}

// --- adding ----------------------------------------------------------------------------------
type Way = "shop" | "own";
const way = ref<Way>("shop");
const ways = [
  { value: "shop", label: "Aus dem Shop" },
  { value: "own", label: "Eigene Maße" },
];
/** v-model for akaza's ToggleGroup, which may emit an array, or nothing for the pressed half. */
const wayModel = computed({
  get: () => way.value,
  set: (v: unknown) => (way.value = ((Array.isArray(v) ? v[0] : v) as Way) || way.value),
});
const addTitle = ref<HTMLElement>();
function goToAdd() {
  addTitle.value?.focus({ preventScroll: true });
  addTitle.value?.scrollIntoView({ block: "start" });
}

/** The piece added last, confirmed at the form it came from. */
const added = ref<{ id: string; name: string; from: Way }>();
async function saveImport(piece: ConfirmedImport) {
  added.value = undefined;
  const { remember: _remember, ...item } = piece;
  const { id, name } = await catalog.add(item);
  added.value = { id, name, from: "shop" };
}

const ownFields = useTemplateRef("ownFields");
/** Counts the pieces added by hand; the next one starts with empty fields. */
const ownForm = ref(0);
const { saving, error: formError, run } = useSaving();

async function addManual() {
  if (saving.value) return;
  added.value = undefined;
  const piece = ownFields.value!.read();
  if (!piece) return;
  await run(async () => {
    const { id, name } = await catalog.add({ ...piece, source: { type: "manual" } });
    ownForm.value++;
    added.value = { id, name, from: "own" };
  });
}

useHead({ title: "Katalog · zuhause" });
</script>

<template>
  <div class="catalog-page">
    <AppHeader />
    <main class="page">
      <h1>Dein Katalog</h1>
      <p class="lead">
        Möbel aus Shops und eigene Maße an einem Ort. Von hier stellst du sie in jede Wohnung.
      </p>

      <div class="columns">
        <!-- The list comes first, for the eye, the keyboard and on phones. -->
        <section class="list" aria-labelledby="list-title">
          <div class="list-head">
            <h2 id="list-title" class="sec-title">
              Möbel <span v-if="catalog.loaded.value" class="count" role="status">{{ total }}</span>
            </h2>
            <Button class="to-add" @click="goToAdd">Möbel hinzufügen</Button>
          </div>
          <div v-if="catalog.listed.value.length" class="tools">
            <div ref="search" class="search">
              <Input
                v-model="query"
                type="search"
                placeholder="Name, Shop oder Maß"
                aria-label="Katalog durchsuchen"
              />
            </div>
            <Select v-model="sort" :options="[...CATALOG_SORTS]" aria-label="Sortieren" />
            <ToggleGroup
              v-model="groupingModel"
              :options="groupingOptions"
              type="single"
              aria-label="Katalog gruppieren"
              class="switch"
            />
          </div>
          <div v-if="loadFailed" class="error" role="alert">
            <p>Dein Katalog konnte nicht geladen werden. Prüf deine Internetverbindung.</p>
            <Button @click="load">Noch einmal laden</Button>
          </div>
          <p v-else-if="!catalog.loaded.value" class="empty" role="status">
            Dein Katalog wird geladen …
          </p>
          <p v-else-if="!catalog.listed.value.length" class="empty">
            Noch nichts im Katalog. Hol ein Möbel per Link aus dem Shop oder trag eigene Maße ein.
          </p>
          <div v-else-if="!found.length" class="empty">
            <p>Nichts gefunden für „{{ query.trim() }}“. Fehlt das Möbel noch, füg es hinzu.</p>
            <Button @click="clearSearch">Suche löschen</Button>
          </div>

          <section v-for="group in groups" :key="group.name" class="group" :aria-label="group.name">
            <h3>{{ group.name }} <span class="count">{{ count(group.items) }}</span></h3>
            <ul class="items">
              <CatalogRow
                v-for="item in group.items"
                :key="item.id"
                :item="item"
                :scale-mm="scaleMm"
                :grouping="grouping"
                :show="show"
                @place="place(item)"
              />
            </ul>
          </section>
        </section>

        <aside class="add" aria-labelledby="add-title">
          <h2 id="add-title" ref="addTitle" class="sec-title" tabindex="-1">Hinzufügen</h2>
          <ToggleGroup
            v-model="wayModel"
            :options="ways"
            type="single"
            aria-label="Woher kommt das Möbel?"
            class="ways"
          />

          <!-- Both stay mounted, so switching between them loses nothing. -->
          <section v-show="way === 'shop'" class="way" aria-label="Aus dem Shop">
            <CatalogShopImport
              action-label="In den Katalog"
              :ask-remember="false"
              primary
              :save="saveImport"
            />
            <CatalogAddedNote
              :name="added?.from === 'shop' ? added.name : undefined"
              @show="show(added!.id)"
            />
          </section>

          <form
            v-show="way === 'own'"
            class="way"
            novalidate
            aria-label="Eigene Maße"
            @submit.prevent="addManual"
          >
            <CatalogPieceFields
              :key="ownForm"
              ref="ownFields"
              with-color
              name-placeholder="z. B. Omas Kommode"
            />
            <p v-if="formError" class="error" role="alert">{{ formError }}</p>
            <Button type="submit" class="primary">{{
              saving ? "Speichert …" : "In den Katalog"
            }}</Button>
            <CatalogAddedNote
              :name="added?.from === 'own' ? added.name : undefined"
              @show="show(added!.id)"
            />
          </form>
        </aside>
      </div>
      <CatalogPlaceDialog v-model="choosing" :item="placing" />
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 72rem;
  margin: 0 auto;
  padding: 3rem 1.5rem 4rem;
}
h1 {
  font-size: 3rem;
}
.lead {
  margin: 0.75rem 0 2.5rem;
  font-size: 1.125rem;
  max-width: 52ch;
  color: var(--ink-soft);
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 24rem;
  gap: 3rem;
  align-items: start;
}
.sec-title {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
/* Unfolded it can outgrow the window; then it scrolls by itself. The padding keeps focus rings
   from being cut off. */
.add {
  position: sticky;
  top: 1rem;
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin: 0 -0.5rem;
  padding: 0 0.5rem 0.5rem;
}
.add > .sec-title {
  padding-top: 1rem;
  border-top: var(--rule-heavy);
}
.ways {
  display: flex;
}
.ways :deep(.akaza-toggle-group-item) {
  flex: 1 0 auto;
  padding: 0 0.5rem;
}
/* Yellow stays with the action below. */
.ways :deep(.akaza-toggle-group-item[aria-pressed="true"]) {
  background: var(--ink);
  color: var(--paper);
}
.way {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 1rem;
  border-top: var(--rule-heavy);
}
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.to-add {
  display: none;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 0.5rem;
}
.search {
  flex: 1 1 14rem;
}
.tools :deep(.akaza-select) {
  flex: 0 0 9rem;
}
.tools .switch {
  display: flex;
}
.count {
  margin-left: 0.25rem;
  font-weight: 400;
  color: var(--ink-soft);
  letter-spacing: 0;
  text-transform: none;
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
.error p,
.empty p {
  margin: 0 0 0.6rem;
}
.empty {
  margin: 0;
  max-width: 48ch;
  color: var(--ink-soft);
}
.group h3 {
  margin: 0.5rem 0 0;
  padding-bottom: 0.4rem;
  font-size: 1rem;
  font-weight: 600;
  border-bottom: var(--rule-thin);
}
.items {
  margin: 0;
  padding: 0;
  list-style: none;
}
@media (max-width: 1100px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 3rem;
  }
  .add {
    position: static;
    max-height: none;
    overflow: visible;
    max-width: 33rem;
  }
  .to-add {
    display: inline-flex;
    align-items: center;
  }
}
@media (max-width: 560px) {
  .page {
    padding-top: 2rem;
  }
  h1 {
    font-size: 2.25rem;
  }
  .lead {
    margin-bottom: 1.5rem;
  }
  .search {
    flex-basis: 100%;
  }
  .tools :deep(.akaza-select) {
    flex: 1 1 7rem;
  }
  .tools .switch {
    flex: 1 0 auto;
  }
  .tools .switch :deep(.akaza-toggle-group-item) {
    flex: 1 0 auto;
  }
  /* Thumbs need 44px. */
  .catalog-page
    main
    :deep(
      :is(
        .akaza-button,
        .akaza-input,
        .akaza-select-trigger,
        .akaza-select-option,
        .akaza-toggle-group-item,
        .color-field .trigger
      )
    ) {
    min-height: 2.75rem;
  }
  .catalog-page main :deep(.color-field ul) {
    grid-template-columns: repeat(auto-fill, 2.75rem);
  }
  .catalog-page main :deep(.color-field .choice .swatch) {
    height: calc(2.75rem + 1px);
  }
}
</style>
