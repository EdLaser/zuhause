<script setup lang="ts">
import type { ConfirmedImport } from "~/components/catalog/ImportPreview.vue";

const catalog = useCatalog();
const loadFailed = ref(false);
async function load() {
  loadFailed.value = false;
  loadFailed.value = !(await catalog.load(true));
}
onMounted(load);
onBeforeUnmount(catalog.forgetRemoved);
const managingPalettes = ref(false);

// --- list ----------------------------------------------------------------------------------
const query = ref("");
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return catalog.listed.value;
  return catalog.listed.value.filter((i) =>
    [i.name, i.source.type === "shop" ? i.source.shop : "", categoryLabel(i.category)]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
});
const { options: groupingOptions, model: groupingModel, groups } = useCatalogGrouping(filtered);
/** Every block on the page at one scale, so pieces compare by size. */
const scaleMm = computed(() => libraryScale([...catalog.items.value, ...LIBRARY]));

/** Brings a piece into view and focuses it, also when the search was hiding it. */
async function show(id: string) {
  if (!filtered.value.some((i) => i.id === id)) query.value = "";
  await nextTick();
  const row = document.getElementById(`piece-${id}`);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "center" });
}

// --- adding ----------------------------------------------------------------------------------
/** The piece added last, confirmed at the form it came from. */
const added = ref<{ id: string; name: string; from: "shop" | "own" }>();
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
        <aside class="add" aria-labelledby="add-title">
          <h2 id="add-title" class="sec-title">Hinzufügen</h2>

          <section class="add-block" aria-labelledby="shop-title">
            <h3 id="shop-title" class="sub">Aus dem Shop</h3>
            <CatalogShopImport
              action-label="In den Katalog"
              :ask-remember="false"
              :save="saveImport"
            />
            <CatalogAddedNote
              :name="added?.from === 'shop' ? added.name : undefined"
              @show="show(added!.id)"
            />
          </section>

          <form
            class="add-block"
            novalidate
            aria-labelledby="own-title"
            @submit.prevent="addManual"
          >
            <h3 id="own-title" class="sub">Eigene Maße</h3>
            <CatalogPieceFields
              :key="ownForm"
              ref="ownFields"
              with-color
              name-placeholder="z. B. Omas Kommode"
            />
            <p v-if="formError" class="error" role="alert">{{ formError }}</p>
            <Button type="submit" class="ink">{{
              saving ? "Speichert …" : "In den Katalog"
            }}</Button>
            <CatalogAddedNote
              :name="added?.from === 'own' ? added.name : undefined"
              @show="show(added!.id)"
            />
          </form>

          <section class="add-block" aria-labelledby="palettes-title">
            <h3 id="palettes-title" class="sub">Farbpaletten</h3>
            <p class="hint">Eigene Farben für die Möbel im Katalog und in deinen Wohnungen.</p>
            <Button @click="managingPalettes = true">Eigene Paletten</Button>
            <ColorPaletteDialog v-model="managingPalettes" />
          </section>
        </aside>

        <section class="list" aria-labelledby="list-title">
          <div class="list-head">
            <h2 id="list-title" class="sec-title">
              Möbel
              <span v-if="catalog.loaded.value" class="count">{{
                catalog.items.value.length
              }}</span>
            </h2>
            <ToggleGroup
              v-model="groupingModel"
              :options="groupingOptions"
              type="single"
              aria-label="Katalog gruppieren"
              class="switch"
            />
          </div>
          <Input
            v-if="catalog.items.value.length"
            v-model="query"
            type="search"
            class="search"
            placeholder="Suchen nach Name, Shop oder Kategorie"
            aria-label="Katalog durchsuchen"
          />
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
          <p v-else-if="!filtered.length" class="empty">Nichts gefunden für „{{ query }}“.</p>

          <section v-for="group in groups" :key="group.name" class="group" :aria-label="group.name">
            <h3>
              {{ group.name }}
              <span class="count">{{
                group.items.filter((i) => !catalog.isRemoved(i.id)).length
              }}</span>
            </h3>
            <ul class="items">
              <CatalogRow
                v-for="item in group.items"
                :key="item.id"
                :item="item"
                :scale-mm="scaleMm"
                :show="show"
              />
            </ul>
          </section>
        </section>
      </div>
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
  grid-template-columns: 24rem minmax(0, 1fr);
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
.add {
  position: sticky;
  top: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-top: 1rem;
  border-top: var(--rule-heavy);
}
/* Not ".block": that is the root of PieceBlock, which these styles would reach as well. */
.add-block {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-bottom: 1.25rem;
  border-bottom: var(--rule-thin);
}
.add-block:last-child {
  border-bottom: 0;
}
.hint {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--ink-soft);
}
.sub {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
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
.count {
  margin-left: 0.25rem;
  font-weight: 400;
  color: var(--ink-soft);
  letter-spacing: 0;
}
.search {
  max-width: 28rem;
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
.error p {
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
  font-size: 1.0625rem;
  font-weight: 600;
  border-bottom: var(--rule-thin);
}
.items {
  margin: 0;
  padding: 0;
  list-style: none;
}
@media (max-width: 900px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 2rem;
  }
  .add {
    position: static;
  }
}
@media (max-width: 560px) {
  h1 {
    font-size: 2.25rem;
  }
}
</style>
