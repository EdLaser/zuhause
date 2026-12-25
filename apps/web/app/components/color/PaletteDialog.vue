<script setup lang="ts">
import { MAX_PALETTE_COLORS, type Palette } from "@zuhause/core";

/** The person's own palettes: put them together, change and remove them. */
const open = defineModel<boolean>({ required: true });
/** `color` is what a new palette starts with, usually the one just picked. */
const props = defineProps<{ color?: string }>();
const { palettes, load, add, update, remove } = usePalettes();

const NEW = "new";
/** The palette being changed, or `NEW`. */
const editing = ref<string>();
/** Colours have a key of their own, as two can be the same while editing. */
const draft = reactive({ name: "", colors: [] as { key: number; value: string }[] });
const confirming = ref<string>();
const busy = ref(false);
const note = ref<string>();
let nextKey = 0;
const entry = (value: string) => ({ key: nextKey++, value });

watch(open, async (o) => {
  if (!o) return;
  editing.value = confirming.value = note.value = undefined;
  if (!(await load())) note.value = "Deine Paletten konnten nicht geladen werden.";
});

function edit(palette?: Palette) {
  confirming.value = note.value = undefined;
  editing.value = palette?.id ?? NEW;
  draft.name = palette?.name ?? "";
  draft.colors = (palette?.colors ?? [props.color ?? SUGGESTED_COLORS[0]!]).map(entry);
}

function addColor() {
  // The next suggestion that is not in the palette yet, as a start to change from.
  const used = new Set(draft.colors.map((c) => c.value));
  const start = [props.color, ...SUGGESTED_COLORS].find((c) => c && !used.has(c));
  draft.colors.push(entry(start ?? "#ffffff"));
}

async function save() {
  note.value = undefined;
  const name = draft.name.trim();
  if (!name) return (note.value = "Gib der Palette einen Namen, zum Beispiel „Wohnzimmer“.");
  const colors = [...new Set(draft.colors.map((c) => c.value))];
  busy.value = true;
  try {
    if (editing.value === NEW) await add({ name, colors });
    else await update(editing.value!, { name, colors });
    editing.value = undefined;
  } catch {
    note.value = "Speichern hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    busy.value = false;
  }
}

async function removePalette(id: string) {
  note.value = undefined;
  busy.value = true;
  try {
    await remove(id);
  } catch {
    note.value = "Entfernen hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    busy.value = false;
    confirming.value = undefined;
  }
}
</script>

<template>
  <Dialog v-model="open">
    <template #title>Farbpaletten</template>
    <template #body>
      <form v-if="editing" class="edit" novalidate @submit.prevent="save">
        <Field label="Name der Palette">
          <Input v-model="draft.name" :maxlength="60" placeholder="z. B. Wohnzimmer" />
        </Field>
        <ul class="colors" aria-label="Farben der Palette">
          <li v-for="(c, i) in draft.colors" :key="c.key">
            <ColorInput v-model="c.value" :label="`Farbe ${i + 1}`" />
            <Button
              :disabled="draft.colors.length === 1"
              :aria-label="`Farbe ${i + 1} entfernen`"
              @click="draft.colors.splice(i, 1)"
              >Entfernen</Button
            >
          </li>
        </ul>
        <Button :disabled="draft.colors.length >= MAX_PALETTE_COLORS" @click="addColor"
          >Farbe hinzufügen</Button
        >
        <p v-if="note" class="error" role="alert">{{ note }}</p>
        <div class="strip">
          <Button type="submit" class="ink" :disabled="busy">Palette speichern</Button>
          <Button @click="((editing = undefined), (note = undefined))">Abbrechen</Button>
        </div>
      </form>

      <template v-else>
        <p v-if="!palettes.length && !note" class="empty">
          Noch keine eigene Palette. Stell dir Farben zusammen, die du für deine Möbel öfter
          brauchst.
        </p>
        <ul class="palettes" aria-label="Deine Paletten">
          <li v-for="p in palettes" :key="p.id">
            <strong>{{ p.name }}</strong>
            <span class="swatches" aria-hidden="true"
              ><i v-for="c in p.colors" :key="c" :style="{ background: c }"
            /></span>
            <span class="strip">
              <template v-if="confirming === p.id">
                <Button class="ink" :disabled="busy" @click="removePalette(p.id)"
                  >Ja, entfernen</Button
                >
                <Button @click="confirming = undefined">Behalten</Button>
              </template>
              <template v-else>
                <Button :aria-label="`${p.name} bearbeiten`" @click="edit(p)">Bearbeiten</Button>
                <Button :aria-label="`${p.name} entfernen`" @click="confirming = p.id"
                  >Entfernen</Button
                >
              </template>
            </span>
          </li>
        </ul>
        <p v-if="palettes.length" class="empty">
          Möbel behalten ihre Farbe, auch wenn du eine Palette änderst oder entfernst.
        </p>
        <p v-if="note" class="error" role="alert">{{ note }}</p>
        <div class="new"><Button class="primary" @click="edit()">Neue Palette</Button></div>
      </template>
    </template>
    <template #footer="{ close }">
      <Button @click="close()">Schließen</Button>
    </template>
  </Dialog>
</template>

<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.edit {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  padding-bottom: 1rem;
}
.edit :deep(.akaza-field) {
  width: 100%;
}
.colors {
  width: 100%;
}
.colors li {
  display: flex;
  padding: 0.35rem 0;
  border-bottom: 1px solid var(--rule);
}
.colors .color-input {
  flex: 1;
}
.colors :deep(.akaza-button) {
  flex: none;
  border-left: 0;
}
.palettes li {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.75rem 0;
  border-top: var(--rule-thin);
}
.palettes strong {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.swatches {
  display: flex;
  width: 100%;
  height: 2rem;
  border: var(--rule-thin);
}
.swatches i {
  flex: 1;
}
.strip {
  display: flex;
}
.strip :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
.empty {
  margin: 0 0 1rem;
  font-size: 0.9375rem;
  color: var(--ink-soft);
}
.error {
  margin: 0 0 1rem;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
.new {
  padding-bottom: 1rem;
}
</style>
