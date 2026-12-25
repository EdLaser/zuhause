<script setup lang="ts">
import { guessCategory, type CatalogItem, type FurnitureCategory } from "@zuhause/core";
import type { ConfirmedImport } from "~/components/catalog/ImportPreview.vue";

const catalog = useCatalog();
const loadError = ref<string>();
onMounted(async () => {
  if (!(await catalog.load(true)))
    loadError.value = "Der Katalog konnte nicht geladen werden. Läuft der Server?";
});
const notice = ref<string>();
const managingPalettes = ref(false);

// --- list ----------------------------------------------------------------------------------
const query = ref("");
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return catalog.items.value;
  return catalog.items.value.filter((i) =>
    [i.name, i.source.type === "shop" ? i.source.shop : "", categoryLabel(i.category)]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
});
const { options: groupingOptions, model: groupingModel, groups } = useCatalogGrouping(filtered);
/** Every block on the page at one scale, so pieces compare by size. */
const scaleMm = computed(() => libraryScale([...catalog.items.value, ...LIBRARY]));
const categoryOptions = CATEGORIES.map((c) => ({ value: c.value, label: c.label }));

const cm = (mm: number) => String(mmToCm(mm)).replace(".", ",");
const added = (iso: string) =>
  new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });

// --- adding ----------------------------------------------------------------------------------
async function saveImport(piece: ConfirmedImport) {
  const { remember: _remember, ...item } = piece;
  try {
    await catalog.add(item);
    notice.value = `„${item.name}“ ist jetzt im Katalog.`;
  } catch {
    notice.value = "Speichern hat nicht geklappt. Versuch es noch einmal.";
  }
}

const form = reactive({
  name: "",
  width: null as number | null,
  depth: null as number | null,
  height: null as number | null,
  category: "other" as FurnitureCategory,
  categoryTouched: false,
  color: undefined as string | undefined,
});
const formError = ref<string>();
watch(
  () => form.name,
  (name) => {
    if (!form.categoryTouched) form.category = guessCategory(name);
  },
);

async function addManual() {
  formError.value = undefined;
  const name = form.name.trim();
  if (!name) return (formError.value = "Gib dem Möbel einen Namen, zum Beispiel „Sofa“.");
  if ([form.width, form.depth, form.height].some((d) => !(d! > 0)))
    return (formError.value = "Breite, Tiefe und Höhe müssen größer als 0 cm sein.");
  try {
    await catalog.add({
      name,
      dimensions: {
        width: cmToMm(form.width!),
        depth: cmToMm(form.depth!),
        height: cmToMm(form.height!),
      },
      source: { type: "manual" },
      category: form.category,
      ...(form.color && { color: form.color }),
    });
    notice.value = `„${name}“ ist jetzt im Katalog.`;
    Object.assign(form, {
      name: "",
      width: null,
      depth: null,
      height: null,
      categoryTouched: false,
      color: undefined,
    });
  } catch {
    formError.value = "Speichern hat nicht geklappt. Versuch es noch einmal.";
  }
}

// --- editing and removing --------------------------------------------------------------------
const editing = ref<string>();
const draft = reactive({
  name: "",
  width: 0 as number | null,
  depth: 0 as number | null,
  height: 0 as number | null,
  category: "other" as FurnitureCategory,
  color: undefined as string | undefined,
});
const draftError = ref<string>();

function startEdit(item: CatalogItem) {
  confirming.value = undefined;
  editing.value = item.id;
  draftError.value = undefined;
  Object.assign(draft, {
    name: item.name,
    width: mmToCm(item.dimensions.width),
    depth: mmToCm(item.dimensions.depth),
    height: mmToCm(item.dimensions.height),
    category: item.category,
    color: item.color,
  });
}

async function saveEdit(id: string) {
  draftError.value = undefined;
  if (!draft.name.trim()) return (draftError.value = "Gib dem Möbel einen Namen.");
  if ([draft.width, draft.depth, draft.height].some((d) => !(d! > 0)))
    return (draftError.value = "Breite, Tiefe und Höhe müssen größer als 0 cm sein.");
  try {
    await catalog.update(id, {
      name: draft.name.trim(),
      dimensions: {
        width: cmToMm(draft.width!),
        depth: cmToMm(draft.depth!),
        height: cmToMm(draft.height!),
      },
      category: draft.category,
      color: draft.color ?? null,
    });
    editing.value = undefined;
  } catch {
    draftError.value = "Speichern hat nicht geklappt. Versuch es noch einmal.";
  }
}

const confirming = ref<string>();
async function remove(item: CatalogItem) {
  try {
    await catalog.remove(item.id);
    notice.value = `„${item.name}“ ist aus dem Katalog entfernt. Bereits geplante Möbel bleiben stehen.`;
  } catch {
    notice.value = "Entfernen hat nicht geklappt. Versuch es noch einmal.";
  }
  confirming.value = undefined;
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
              @confirm="saveImport"
            />
          </section>

          <form
            class="add-block"
            novalidate
            aria-labelledby="own-title"
            @submit.prevent="addManual"
          >
            <h3 id="own-title" class="sub">Eigene Maße</h3>
            <Field label="Name">
              <Input v-model="form.name" placeholder="z. B. Omas Kommode" />
            </Field>
            <div class="dims">
              <Field label="Breite (cm)"
                ><NumberField
                  v-model="form.width"
                  :min="1"
                  :step="0.5"
                  aria-label="Breite in Zentimetern"
              /></Field>
              <Field label="Tiefe (cm)"
                ><NumberField
                  v-model="form.depth"
                  :min="1"
                  :step="0.5"
                  aria-label="Tiefe in Zentimetern"
              /></Field>
              <Field label="Höhe (cm)"
                ><NumberField
                  v-model="form.height"
                  :min="1"
                  :step="0.5"
                  aria-label="Höhe in Zentimetern"
              /></Field>
            </div>
            <Field label="Kategorie">
              <Select
                :model-value="form.category"
                :options="categoryOptions"
                :teleport="false"
                aria-label="Kategorie"
                @update:model-value="
                  (v: unknown) => {
                    form.category = v as FurnitureCategory;
                    form.categoryTouched = true;
                  }
                "
              />
            </Field>
            <ColorField v-model="form.color" />
            <p v-if="formError" class="error" role="alert">{{ formError }}</p>
            <Button type="submit" class="ink">In den Katalog</Button>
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
              Möbel <span class="count">{{ catalog.items.value.length }}</span>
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
          <p v-if="notice" class="notice" role="status">{{ notice }}</p>
          <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>

          <p v-if="!catalog.items.value.length && !loadError" class="empty">
            Noch nichts im Katalog. Hol links ein Möbel per Link aus dem Shop oder trag eigene Maße
            ein.
          </p>
          <p v-else-if="!filtered.length" class="empty">Nichts gefunden für „{{ query }}“.</p>

          <section v-for="group in groups" :key="group.name" class="group" :aria-label="group.name">
            <h3>{{ group.name }} <span class="count">{{ group.items.length }}</span></h3>
            <ul class="items">
              <li v-for="item in group.items" :key="item.id" class="item">
                <div class="row">
                  <span class="thumb"
                    ><PieceBlock
                      :dimensions="item.dimensions"
                      :scale-mm="scaleMm"
                      :color="item.color"
                  /></span>
                  <span v-if="item.image" class="photo"
                    ><img :src="item.image" alt="" referrerpolicy="no-referrer" loading="lazy"
                  /></span>
                  <span class="info">
                    <strong>{{ item.name }}</strong>
                    <span class="dims-text num"
                      >{{ cm(item.dimensions.width) }} × {{ cm(item.dimensions.depth) }} ×
                      {{ cm(item.dimensions.height) }} cm</span
                    >
                    <span class="meta">
                      {{ categoryLabel(item.category) }} ·
                      <a
                        v-if="item.source.type === 'shop'"
                        :href="item.source.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        >{{ item.source.shop }}</a
                      ><template v-else>Eigene Maße</template> · {{ added(item.createdAt) }}
                    </span>
                  </span>
                  <span class="actions">
                    <template v-if="confirming === item.id">
                      <Button class="ink" @click="remove(item)">Ja, entfernen</Button>
                      <Button @click="confirming = undefined">Behalten</Button>
                    </template>
                    <template v-else>
                      <Button
                        :aria-expanded="editing === item.id"
                        @click="editing === item.id ? (editing = undefined) : startEdit(item)"
                        >Bearbeiten</Button
                      >
                      <Button
                        :aria-label="`${item.name} entfernen`"
                        @click="((confirming = item.id), (editing = undefined))"
                        >Entfernen</Button
                      >
                    </template>
                  </span>
                </div>

                <form
                  v-if="editing === item.id"
                  class="edit"
                  novalidate
                  :aria-label="`${item.name} bearbeiten`"
                  @submit.prevent="saveEdit(item.id)"
                >
                  <Field label="Name"><Input v-model="draft.name" /></Field>
                  <div class="dims">
                    <Field label="Breite (cm)"
                      ><NumberField v-model="draft.width" :min="1" :step="0.5"
                    /></Field>
                    <Field label="Tiefe (cm)"
                      ><NumberField v-model="draft.depth" :min="1" :step="0.5"
                    /></Field>
                    <Field label="Höhe (cm)"
                      ><NumberField v-model="draft.height" :min="1" :step="0.5"
                    /></Field>
                  </div>
                  <Field label="Kategorie">
                    <Select
                      :model-value="draft.category"
                      :options="categoryOptions"
                      :teleport="false"
                      aria-label="Kategorie"
                      @update:model-value="
                        (v: unknown) => (draft.category = v as FurnitureCategory)
                      "
                    />
                  </Field>
                  <ColorField v-model="draft.color" />
                  <p v-if="draftError" class="error" role="alert">{{ draftError }}</p>
                  <div class="edit-actions">
                    <Button type="submit" class="ink">Speichern</Button>
                    <Button @click="editing = undefined">Abbrechen</Button>
                  </div>
                </form>
              </li>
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
.dims {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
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
.notice,
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  border: 2px solid var(--ink);
}
.error {
  font-weight: 500;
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
.item {
  border-bottom: 1px solid var(--rule);
}
.row {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem 0;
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
  overflow-wrap: anywhere;
}
.dims-text {
  font-size: 0.9375rem;
}
.meta {
  font-size: 0.875rem;
  color: var(--ink-soft);
}
.actions,
.edit-actions {
  display: flex;
  flex: none;
}
.actions :deep(.akaza-button + .akaza-button),
.edit-actions :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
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
  .row {
    flex-wrap: wrap;
  }
  .photo {
    display: none;
  }
  .actions {
    flex-basis: 100%;
  }
  .actions :deep(.akaza-button) {
    flex: 1;
  }
  .edit {
    margin-left: 0;
  }
}
</style>
