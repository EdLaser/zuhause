<script setup lang="ts">
import type { CatalogItem } from "@zuhause/core";

/** Corrects or removes a catalog piece in place, below its row. */
const props = defineProps<{ item: CatalogItem }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();

const since = new Date(props.item.createdAt).toLocaleDateString("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const catalog = useCatalog();
const fields = useTemplateRef("fields");
const root = ref<HTMLFormElement>();
const { saving, error, run } = useSaving();
const removal = useSaving("Entfernen hat nicht geklappt. Versuch es noch einmal.");
const failure = computed(() => error.value ?? removal.error.value);

onMounted(() => {
  root.value?.scrollIntoView({ block: "nearest" });
  fields.value?.focus();
});

async function save() {
  if (saving.value) return;
  const piece = fields.value!.read();
  if (!piece) return;
  const saved = await run(() =>
    catalog.update(props.item.id, { ...piece, color: piece.color ?? null }),
  );
  if (saved) emit("saved");
}
const remove = () => removal.run(() => catalog.remove(props.item.id));

/** Escape leaves the form, but asks before it throws changes away. */
const discarding = ref(false);
async function escape(event: KeyboardEvent) {
  if (event.defaultPrevented) return;
  if (!fields.value!.changed) return emit("cancel");
  discarding.value = true;
  await nextTick();
  root.value?.querySelector<HTMLElement>(".discard button")?.focus();
}
function keepEditing() {
  discarding.value = false;
  fields.value!.focus();
}
</script>

<template>
  <form
    ref="root"
    class="edit"
    novalidate
    :aria-label="`${item.name} bearbeiten`"
    @submit.prevent="save"
    @keydown.esc="escape"
  >
    <CatalogPieceFields ref="fields" :initial="item" with-color />
    <p class="since">Im Katalog seit {{ since }}.</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <div v-if="discarding" class="discard">
      <p>Änderungen verwerfen?</p>
      <div class="strip">
        <Button @click="keepEditing">Weiter bearbeiten</Button>
        <Button @click="emit('cancel')">Verwerfen</Button>
      </div>
    </div>
    <div v-else class="strip">
      <Button type="submit" class="ink">{{ saving ? "Speichert …" : "Speichern" }}</Button>
      <Button @click="emit('cancel')">Abbrechen</Button>
      <Button class="remove" @click="remove">Entfernen</Button>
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
.since {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.discard p {
  margin: 0 0 0.5rem;
}
.strip {
  display: flex;
}
.strip :deep(.akaza-button + .akaza-button:not(.remove)) {
  border-left: 0;
}
/* Set apart from saving and cancelling, so that it is not pressed by mistake. */
.strip :deep(.remove) {
  margin-left: auto;
}
@media (max-width: 560px) {
  .edit {
    margin-left: 0;
  }
}
</style>
