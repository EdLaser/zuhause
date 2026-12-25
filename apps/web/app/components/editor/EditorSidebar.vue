<script setup lang="ts">
import { area, containsPoint, guessCategory, type CreateCatalogItem, planeOf } from "@zuhause/core";
import type { ConfirmedImport } from "../catalog/ImportPreview.vue";

const editor = useEditor();
const {
  plan,
  issues,
  selectedFurniture,
  selectedRoom,
  removedRoom,
  selectedOpening,
  focusRoom,
  selection,
  tool,
  unseen,
  view,
  readonly,
} = editor;

// --- add furniture -------------------------------------------------------------------
const catalog = useCatalog();
const route = useRoute();
const router = useRouter();
onMounted(async () => {
  if (readonly) return;
  await catalog.load();
  // Sent here from the catalog with ?moebel=<id>. The id leaves the address before the piece is
  // placed, so that loading the page again does not place it twice.
  const { moebel, ...query } = route.query;
  if (!moebel) return;
  await router.replace({ query });
  const item = catalog.items.value.find((i) => i.id === moebel);
  const [largest] = plan.value.rooms.toSorted((a, b) => area(b.outline) - area(a.outline));
  if (!item || !largest) return;
  editor.fitRoom(largest.id);
  place(item, false);
});
onBeforeUnmount(catalog.forgetRemoved);
const catalogNote = ref<string>();

/** Places a piece in the view's centre and, if asked, keeps it in the personal catalog. */
function place(piece: CreateCatalogItem, remember: boolean) {
  const { name, dimensions, source, color } = piece;
  editor.createFurniture({ name, dimensions, source, ...(color && { color }) });
  catalogNote.value = undefined;
  if (remember)
    catalog.add(piece).catch(() => {
      catalogNote.value =
        "Das Möbel steht im Plan, konnte aber nicht im Katalog gespeichert werden.";
    });
}

/** Library and catalog cells share one scale, so every cell compares with every other. */
const libraryMm = computed(() => libraryScale([...LIBRARY, ...catalog.items.value]));

function addFromLibrary(piece: LibraryPiece) {
  place(
    { name: piece.name, dimensions: { ...piece.dimensions }, source: { type: "manual" } },
    false,
  );
}
function addFromCatalog(piece: LibraryPiece & { id?: string }) {
  const item = catalog.items.value.find((i) => i.id === piece.id);
  if (item) place(item, false);
}
// The catalog can be read by shop (all IKEA pieces together) or by kind of furniture.
const { model: groupingModel, groups: catalogGroups } = useCatalogGrouping(catalog.listed);
/** Short labels: the sidebar is narrow. */
const groupingOptions = [
  { value: "shop", label: "Shop" },
  { value: "category", label: "Kategorie" },
];

function removeFromCatalog(id: string) {
  catalog.remove(id).catch(() => {
    catalogNote.value = "Das Möbel konnte nicht aus dem Katalog entfernt werden.";
  });
}

function restoreToCatalog() {
  catalogNote.value = undefined;
  catalog
    .restore()
    .then(async (item) => {
      await nextTick();
      addSection.value?.querySelector<HTMLElement>(`[data-id="${item?.id}"]`)?.focus();
    })
    .catch(() => {
      catalogNote.value = "Das Möbel konnte nicht zurückgeholt werden. Versuch es noch einmal.";
    });
}

function placeImport(piece: ConfirmedImport) {
  const { remember, ...item } = piece;
  place(item, remember);
}

// Own measurements.
const form = reactive({
  name: "",
  width: 200 as number | null,
  depth: 90 as number | null,
  height: 85 as number | null,
  remember: false,
});
const formError = ref<string>();

function addPiece() {
  formError.value = undefined;
  const name = form.name.trim();
  const dims = [form.width, form.depth, form.height];
  if (!name) return (formError.value = "Gib dem Möbel einen Namen, zum Beispiel „Sofa“.");
  if (dims.some((d) => d === null || !(d > 0)))
    return (formError.value = "Breite, Tiefe und Höhe müssen größer als 0 cm sein.");
  place(
    {
      name,
      dimensions: {
        width: cmToMm(form.width!),
        depth: cmToMm(form.depth!),
        height: cmToMm(form.height!),
      },
      source: { type: "manual" },
      category: guessCategory(name),
    },
    form.remember,
  );
  form.name = "";
}

/** Room thumbnails share the project list's scale (1 px = 12 cm), so rooms compare by size. */
const ROOM_THUMB_MM_PER_PX = PLAN_THUMB_MM_PER_PX;

// --- inspector ------------------------------------------------------------------------
type Dim = "width" | "depth" | "height";
const dimLabels: Record<Dim, string> = { width: "Breite", depth: "Tiefe", height: "Höhe" };

function setDimension(dim: Dim, cm: number | null) {
  const item = selectedFurniture.value;
  if (!item || cm === null || !(cm > 0)) return;
  editor.changeFurniture(item.id, { dimensions: { ...item.dimensions, [dim]: cmToMm(cm) } });
}
function rename(name: string) {
  const item = selectedFurniture.value;
  if (item) editor.changeFurniture(item.id, { name });
}
function renameRoom(name: string) {
  const room = selectedRoom.value;
  if (room) editor.changeRoom(room.id, { name });
}

const colorModel = computed({
  get: () => selectedFurniture.value?.color,
  set: (color) =>
    selectedFurniture.value && editor.changeFurniture(selectedFurniture.value.id, { color }),
});

const verdict = computed(() =>
  selectedFurniture.value
    ? describePlacement(
        selectedFurniture.value,
        issues.value.get(selectedFurniture.value.id) ?? [],
        plan.value,
      )
    : undefined,
);

const sqm = (outline: { x: number; y: number }[]) =>
  (area(outline) / 1e6).toFixed(1).replace(".", ",");
const totalArea = computed(
  () => plan.value.rooms.reduce((sum, r) => sum + area(r.outline), 0) / 1e6,
);

// --- furniture table, scoped to the room in focus -------------------------------------
const showAll = ref(false);
watch(focusRoom, () => (showAll.value = false));
const scope = computed(() => (showAll.value ? undefined : focusRoom.value));
const listed = computed(() => {
  const room = scope.value;
  return room
    ? plan.value.furniture.filter((f) => containsPoint(room.outline, f.position))
    : plan.value.furniture;
});

// --- the Möbel tool brings the add form up and focuses it --------------------------------
const addSection = ref<HTMLElement>();
const scanSection = ref<HTMLElement>();
const { scan } = editor;
watch(
  () => scan.pending.value,
  async (pending) => {
    if (!pending) return;
    await nextTick();
    scanSection.value?.scrollIntoView({ block: "start" });
  },
);
// On phones the button that removes a room is further down than the message about it.
const removedSection = ref<HTMLElement>();
watch(removedRoom, () => removedSection.value?.scrollIntoView({ block: "nearest" }), {
  flush: "post",
});
watch(tool, async (t, before) => {
  // A scan tool raises the Vorlage section; show it from its top.
  if (SCAN_TOOLS.includes(t) && !SCAN_TOOLS.includes(before)) {
    await nextTick();
    scanSection.value?.scrollIntoView({ block: "start" });
  }
  if (t !== "furniture") return;
  await nextTick();
  // The raised section opens the panel: show it from its top, library first.
  addSection.value?.scrollIntoView({ block: "start" });
  addSection.value
    ?.querySelector<HTMLInputElement>("input:not(:disabled)")
    ?.focus({ preventScroll: true });
});
</script>

<template>
  <aside class="sidebar">
    <section v-if="view !== '2d' && !readonly" class="sec" aria-labelledby="look-title">
      <h2 id="look-title" class="sec-title">Stil und Material</h2>
      <EditorLookPanel />
    </section>

    <!-- Always there, so screen readers hear what appears in it. -->
    <div role="status">
      <section v-if="removedRoom" ref="removedSection" class="sec removed">
        <p>
          <strong>{{ removedRoom.name }}</strong> ist entfernt.
          <template v-if="removedRoom.left === 1">Ein Möbelstück bleibt im Plan stehen.</template>
          <template v-else-if="removedRoom.left"
            >{{ removedRoom.left }} Möbelstücke bleiben im Plan stehen.</template
          >
        </p>
        <Button @click="editor.undo()">Raum zurückholen</Button>
      </section>
    </div>

    <section
      v-if="selectedFurniture && verdict"
      class="sec inspector"
      aria-labelledby="inspector-title"
    >
      <h2 id="inspector-title" class="display">{{ selectedFurniture.name }}</h2>
      <EditorPieceAxonometry
        class="axo"
        :dimensions="selectedFurniture.dimensions"
        :color="selectedFurniture.color"
        :invalid="!verdict.fits"
      />

      <p v-if="readonly" class="meta">
        {{ mmToCm(selectedFurniture.dimensions.width) }} ×
        {{ mmToCm(selectedFurniture.dimensions.depth) }} ×
        {{ mmToCm(selectedFurniture.dimensions.height) }} cm (Breite × Tiefe × Höhe)
      </p>
      <div v-else class="dims">
        <Field
          v-for="dim in ['width', 'depth', 'height'] as Dim[]"
          :key="dim"
          :label="`${dimLabels[dim]} (cm)`"
        >
          <NumberField
            :model-value="mmToCm(selectedFurniture.dimensions[dim])"
            :min="1"
            :step="0.5"
            :aria-label="`${dimLabels[dim]} in Zentimetern`"
            @value-commit="(v: number | null) => setDimension(dim, v)"
          />
        </Field>
      </div>

      <p v-if="selectedFurniture.source.type === 'shop'" class="src">
        Aus dem Shop
        <a :href="selectedFurniture.source.url" target="_blank" rel="noopener noreferrer">{{
          selectedFurniture.source.shop
        }}</a>
      </p>

      <div class="verdict" :class="{ fits: verdict.fits }" role="status">
        <strong class="display">{{ verdict.headline }}</strong>
        <span v-for="finding in verdict.findings" :key="finding">{{ finding }}</span>
        <span v-if="verdict.suggestion">{{ verdict.suggestion }}</span>
      </div>

      <div v-if="!readonly" class="strip">
        <Button class="primary" title="Drehen (R)" @click="editor.rotateSelected(90)"
          >Drehen 90°</Button
        >
        <Button @click="editor.rotateSelected(-15)">−15°</Button>
        <Button @click="editor.rotateSelected(15)">+15°</Button>
        <Button title="Entfernen (Entf)" @click="editor.deleteSelected()">Entfernen</Button>
      </div>

      <!-- Keyed, so the choice closes when another piece is selected. -->
      <ColorField v-if="!readonly" :key="selectedFurniture.id" v-model="colorModel" />

      <EditorNameField
        v-if="!readonly"
        :key="selectedFurniture.id"
        :name="selectedFurniture.name"
        :maxlength="200"
        @rename="rename"
      />
    </section>

    <section v-else-if="selectedRoom" class="sec inspector room" aria-labelledby="room-title">
      <h2 id="room-title" class="display">{{ selectedRoom.name }}</h2>
      <p class="meta">
        {{ sqm(selectedRoom.outline) }} m² · {{ selectedRoom.outline.length }} Ecken
      </p>
      <EditorRoomSize v-if="!readonly" :key="selectedRoom.id" :room="selectedRoom" />
      <EditorNameField
        v-if="!readonly"
        :key="selectedRoom.id"
        :name="selectedRoom.name"
        :maxlength="100"
        @rename="renameRoom"
      />
      <div v-if="view !== 'tour' || !readonly" class="strip">
        <Button v-if="view !== 'tour'" class="fit" @click="editor.fitRoom(selectedRoom.id)"
          >Raum einpassen</Button
        >
        <Button
          v-if="!readonly"
          :title="view === 'tour' ? undefined : 'Raum entfernen (Entf)'"
          @click="editor.deleteSelected()"
          >Raum entfernen</Button
        >
      </div>
    </section>

    <section v-else-if="selectedOpening && !readonly" class="sec" aria-labelledby="opening-title">
      <EditorOpeningInspector :opening="selectedOpening" />
    </section>

    <section v-if="tool === 'opening'" class="sec raised" aria-labelledby="openings-title">
      <h2 id="openings-title" class="sec-title">Türen und Fenster</h2>
      <p v-if="!plan.rooms.length" class="empty">
        Zeichne zuerst einen Raum, dann setzt du Türen und Fenster in seine Wände.
      </p>
      <EditorOpeningPanel v-else />
    </section>

    <section v-if="plan.furniture.length" class="sec" aria-labelledby="furniture-title">
      <h2 id="furniture-title" class="sec-title">
        {{ scope ? `Möbel · ${scope.name}` : "Möbel" }}
        <button
          v-if="focusRoom && (scope ? listed.length < plan.furniture.length : true)"
          type="button"
          class="meta scope"
          @click="showAll = !showAll"
        >
          {{ scope ? `Alle ${plan.furniture.length} zeigen` : `Nur ${focusRoom.name}` }}
        </button>
      </h2>
      <p v-if="!listed.length" class="empty">In diesem Raum steht noch nichts.</p>
      <table v-else class="pieces">
        <thead class="sr-only">
          <tr>
            <th>Markierung</th>
            <th>Name</th>
            <th>Maße</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in listed"
            :key="item.id"
            :class="{
              bad: issues.has(item.id),
              active: selection?.kind === 'furniture' && selection.id === item.id,
              unseen: unseen.has(item.id),
            }"
            @mouseenter="editor.markSeen(item.id)"
          >
            <td class="c"><i class="chip" :class="{ ink: issues.has(item.id) }" /></td>
            <td>
              <button
                type="button"
                class="link"
                @click="selection = { kind: 'furniture', id: item.id }"
              >
                {{ item.name }}
              </button>
            </td>
            <td class="num">
              {{ mmToCm(item.dimensions.width) }} × {{ mmToCm(item.dimensions.depth) }}
            </td>
            <td class="status">
              {{ statusLabel(issues.get(item.id))
              }}<span v-if="unseen.has(item.id)" class="new">neu</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="sec" aria-labelledby="rooms-title">
      <h2 id="rooms-title" class="sec-title">
        Räume <span class="meta">{{ totalArea.toFixed(1).replace(".", ",") }} m²</span>
      </h2>
      <p v-if="!plan.rooms.length" class="empty">
        {{
          tool === "room"
            ? "Klick auf dem Plan die Ecken deines Raums ab."
            : "Noch kein Raum gezeichnet."
        }}
      </p>
      <ul v-else class="rooms">
        <li v-for="(room, index) in plan.rooms" :key="room.id">
          <button
            type="button"
            class="row"
            :aria-pressed="selection?.kind === 'room' && selection.id === room.id"
            @click="editor.fitRoom(room.id)"
          >
            <span class="thumb-cell">
              <PlanThumb
                :rooms="[{ outline: room.outline, plane: planeOf(plan.rooms, index) }]"
                :mm-per-px="ROOM_THUMB_MM_PER_PX"
              />
            </span>
            <span>{{ room.name }}</span>
            <span class="num">{{ sqm(room.outline) }} m²</span>
          </button>
        </li>
      </ul>
      <!-- In 3D and on the tour it stands with the walls, under "Stil und Material". -->
      <EditorCeilingField v-if="view === '2d' && plan.rooms.length && !readonly" />
    </section>

    <section
      v-if="!readonly"
      ref="scanSection"
      class="sec"
      :class="{ raised: SCAN_TOOLS.includes(tool) || scan.pending.value }"
      aria-labelledby="scan-title"
    >
      <h2 id="scan-title" class="sec-title">Grundriss-Vorlage</h2>
      <EditorScanPanel />
    </section>

    <section
      v-if="!readonly"
      ref="addSection"
      class="sec add"
      :class="{ raised: tool === 'furniture' }"
      aria-labelledby="add-title"
    >
      <h2 id="add-title" class="sec-title">Möbel hinzufügen</h2>
      <p v-if="!plan.rooms.length" class="empty">
        Zeichne zuerst einen Raum, dann stellst du Möbel hinein.
      </p>
      <div class="group">
        <h3 class="sec-title">Aus dem Shop</h3>
        <CatalogShopImport :disabled="!plan.rooms.length" :save="placeImport" />
      </div>

      <div v-if="catalog.listed.value.length" class="group">
        <div class="group-head">
          <h3 class="sec-title">
            Dein Katalog <NuxtLink to="/catalog" class="manage">Verwalten</NuxtLink>
          </h3>
          <ToggleGroup
            v-model="groupingModel"
            :options="groupingOptions"
            type="single"
            aria-label="Katalog gruppieren nach"
            class="switch"
          />
        </div>
        <section
          v-for="group in catalogGroups"
          :key="group.name"
          class="catalog-group"
          :aria-label="group.name"
        >
          <h4>
            {{ group.name }}
            <span class="meta">{{
              group.items.filter((i) => !catalog.isRemoved(i.id)).length
            }}</span>
          </h4>
          <EditorFurnitureLibrary
            :label="group.name"
            :pieces="group.items"
            :scale-mm="libraryMm"
            :disabled="!plan.rooms.length"
            removable
            :removed-id="group.items.find((i) => catalog.isRemoved(i.id))?.id"
            @pick="addFromCatalog"
            @remove="removeFromCatalog"
            @restore="restoreToCatalog"
          />
        </section>
      </div>
      <p v-if="catalogNote" class="error" role="status">{{ catalogNote }}</p>

      <div class="group">
        <h3 class="sec-title">Standardgrößen</h3>
        <EditorFurnitureLibrary
          label="Standardgrößen"
          :pieces="LIBRARY"
          :scale-mm="libraryMm"
          :disabled="!plan.rooms.length"
          @pick="addFromLibrary"
        />
      </div>

      <form class="form" novalidate @submit.prevent="addPiece">
        <fieldset :disabled="!plan.rooms.length">
          <h3 class="sec-title">Eigene Maße</h3>
          <Field label="Name">
            <Input v-model="form.name" placeholder="z. B. Sofa" />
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
          <Checkbox v-model="form.remember" label="Im Katalog merken" />
          <p v-if="formError" class="error" role="alert">{{ formError }}</p>
          <Button type="submit" class="ink">Ins Zimmer stellen</Button>
        </fieldset>
      </form>
    </section>
  </aside>
</template>

<style scoped>
.removed {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}
.removed p {
  margin: 0;
}
.sidebar {
  /* Contains the absolutely positioned screen-reader table header, so it cannot stretch the page. */
  position: relative;
  overflow-y: auto;
  background: var(--paper);
  border-left: var(--rule-heavy);
  display: flex;
  flex-direction: column;
}
.sec {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem 1.5rem 1.5rem;
  border-bottom: var(--rule-thin);
}
.sec.raised {
  order: -1;
}
.sec-title {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sec-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
  overflow-wrap: anywhere;
}
h2:not(.sec-title) {
  font-size: 1.875rem;
  overflow-wrap: anywhere;
}
/* The size belongs to the name above it. */
h2 + .meta {
  margin-top: -0.5rem;
}
.scope {
  flex: none;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.875rem;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
.meta {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: none;
  color: var(--ink-soft);
}
.dims {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}
.src {
  margin: 0;
  font-size: 0.9375rem;
}
.verdict {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.9rem 1rem;
  background: var(--ink);
  color: var(--paper);
  font-size: 0.9375rem;
  line-height: 1.4;
}
.verdict strong {
  font-size: 1.5rem;
  font-weight: 400;
  color: var(--yellow);
}
.verdict.fits {
  background: var(--paper);
  color: var(--ink);
  border: var(--rule-heavy);
}
.verdict.fits strong {
  color: var(--ink);
}
.strip {
  display: flex;
  flex-wrap: wrap;
  /* Room for the shared borders, so the strip ends flush with the fields. */
  padding: 0 1px 1px 0;
}
.strip :deep(.akaza-button) {
  flex: 1 0 auto;
  margin: 0 -1px -1px 0;
}
.strip :deep(.akaza-button:focus-visible) {
  position: relative;
}
.group {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding-top: 0.5rem;
}
.group-head .sec-title {
  white-space: nowrap;
}
.manage {
  margin-left: 0.5rem;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}
.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.catalog-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.catalog-group h4 {
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
  font-weight: 600;
}
.catalog-group h4 .meta {
  display: inline;
  margin-left: 0.25rem;
  font-size: 0.8125rem;
}
.form {
  padding-top: 0.5rem;
}
.form fieldset {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
.form fieldset:disabled {
  opacity: 0.45;
}
.error {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 500;
  border: 2px solid var(--ink);
  padding: 0.5rem 0.6rem;
}
.empty {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--ink-soft);
  max-width: 36ch;
}
.rooms {
  list-style: none;
  margin: 0;
  padding: 0;
}
.row {
  display: grid;
  grid-template-columns: 4.5rem minmax(0, 1fr) auto;
  gap: 0.6rem;
  align-items: center;
  width: 100%;
  padding: 0.5rem 0;
  font: inherit;
  font-size: 0.9375rem;
  text-align: left;
  overflow-wrap: anywhere;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--rule);
  cursor: pointer;
}
.thumb-cell {
  display: flex;
  align-items: center;
  min-height: 1.25rem;
}
.row[aria-pressed="true"] span:not(.num) {
  font-weight: 600;
}
.chip {
  display: block;
  width: 0.75rem;
  height: 0.75rem;
  border: 1px solid var(--ink);
  background: var(--paper);
}
.chip.ink {
  background: var(--ink);
}
.num {
  font-variant-numeric: tabular-nums;
}
.pieces {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
.pieces td {
  padding: 0.45rem 0;
  border-bottom: 1px solid var(--rule);
  vertical-align: middle;
}
.pieces td.c {
  width: 1.25rem;
}
.pieces td.num {
  width: 1%;
  white-space: nowrap;
  text-align: right;
  padding-right: 0.75rem;
}
.pieces td.status {
  width: 1%;
  white-space: nowrap;
  text-align: right;
  font-weight: 600;
}
.pieces tr.bad td.status {
  text-decoration: underline double;
}
.pieces tr.active .link {
  font-weight: 600;
}
.new {
  margin-left: 0.35rem;
  padding: 0 0.3rem;
  background: var(--yellow);
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: none;
  display: inline-block;
}
.link {
  display: block;
  max-width: 13rem;
  font: inherit;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  cursor: pointer;
  color: inherit;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 760px) {
  /* On a phone the answer comes first: name, verdict, actions, then the numbers. */
  .inspector .axo {
    display: none;
  }
  .inspector .verdict,
  .inspector .strip {
    order: -1;
  }
  .inspector h2,
  .inspector h2 + .meta {
    order: -2;
  }
  .strip :deep(.akaza-button) {
    min-height: 2.75rem;
  }
  /* A room is there to be measured: its sizes come first, removing it last. Its button above the
     plan already fits it. */
  .inspector.room .strip {
    order: 0;
  }
  .inspector.room .fit {
    display: none;
  }
}
</style>
