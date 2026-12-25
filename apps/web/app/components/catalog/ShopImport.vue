<script setup lang="ts">
import type { ImportedProduct } from "@zuhause/core";
import type { ConfirmedImport } from "./ImportPreview.vue";

/**
 * Import from a shop link: fetch the product page through the API, then confirm and correct
 * the result in a preview before it is used.
 */
const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    actionLabel?: string;
    askRemember?: boolean;
    /** Fetching is the main action of its surroundings. */
    primary?: boolean;
    /** Uses the confirmed piece. If it fails, the preview stays, with everything typed in it. */
    save: (piece: ConfirmedImport) => unknown;
  }>(),
  { actionLabel: "Ins Zimmer stellen", askRemember: true },
);

const api = useApi();
const catalog = useCatalog();
const url = ref("");
const loading = ref(false);
const error = ref<string>();
const product = ref<ImportedProduct>();

const ERRORS: Record<string, string> = {
  blocked: "Diese Adresse ruft zuhause nicht ab. Nimm den Link der Produktseite im Shop.",
  unreachable:
    "Die Seite ist gerade nicht erreichbar. Prüf den Link oder versuch es gleich noch einmal.",
  "not-html":
    "Der Link führt nicht zu einer Produktseite. Nimm den Link aus der Adresszeile des Shops.",
  "http-error":
    "Der Shop hat die Seite nicht ausgeliefert. Vielleicht gibt es das Produkt nicht mehr.",
};

const root = ref<HTMLElement>();

async function fetchProduct() {
  if (loading.value) return;
  error.value = undefined;
  const typed = url.value.trim();
  const link = /^[a-z]+:/i.test(typed) ? typed : `https://${typed}`;
  if (!/^https?:\/\/\S+\.\S+/i.test(link))
    return (error.value = "Das ist kein gültiger Link. Kopier ihn aus der Adresszeile des Shops.");
  loading.value = true;
  product.value = undefined;
  try {
    product.value = await api.importProduct(link);
  } catch (e) {
    const reason = (e as { data?: { error?: unknown } }).data?.error;
    error.value =
      (typeof reason === "string" && ERRORS[reason]) ||
      "Das Abrufen hat nicht geklappt. Versuch es noch einmal oder trag die Maße selbst ein.";
  } finally {
    loading.value = false;
  }
  await nextTick();
  root.value?.querySelector<HTMLElement>(".preview")?.focus();
}

const { saving, error: saveError, run } = useSaving();
async function confirm(piece: ConfirmedImport) {
  if (!(await run(() => props.save(piece)))) return;
  product.value = undefined;
  url.value = "";
}
</script>

<template>
  <div ref="root" class="shop-import">
    <form class="fetch" novalidate @submit.prevent="fetchProduct">
      <Field label="Link zur Produktseite" class="grow">
        <Input
          v-model="url"
          inputmode="url"
          autocapitalize="off"
          spellcheck="false"
          placeholder="https://…"
          :disabled="disabled"
        />
      </Field>
      <Button type="submit" :class="{ primary }" :disabled="disabled">{{
        loading ? "Holt …" : "Daten holen"
      }}</Button>
    </form>
    <p class="sr-only" role="status">{{ loading ? "Die Produktseite wird gelesen." : "" }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <CatalogImportPreview
      v-if="product"
      :key="product.source.url"
      :product="product"
      :action-label="actionLabel"
      :ask-remember="askRemember"
      :known="
        catalog.items.value.some(
          (i) => i.source.type === 'shop' && i.source.url === product!.source.url,
        )
      "
      :saving="saving"
      :save-error="saveError"
      @place="confirm"
      @discard="product = undefined"
    />
  </div>
</template>

<style scoped>
.shop-import {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.fetch {
  display: flex;
  align-items: flex-end;
}
.grow {
  flex: 1;
  min-width: 0;
}
.fetch :deep(.akaza-button) {
  border-left: 0;
}
.error {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
  padding: 0.5rem 0.6rem;
}
</style>
