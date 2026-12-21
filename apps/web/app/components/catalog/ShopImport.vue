<script setup lang="ts">
import type { ImportedProduct } from "@zuhause/core";
import type { ConfirmedImport } from "./ImportPreview.vue";

/**
 * Import from a shop link: fetch the product page through the API, then confirm and correct
 * the result in a preview before it is used.
 */
withDefaults(defineProps<{ disabled?: boolean; actionLabel?: string; askRemember?: boolean }>(), {
  actionLabel: "Ins Zimmer stellen",
  askRemember: true,
});
const emit = defineEmits<{ confirm: [piece: ConfirmedImport] }>();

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

async function fetchProduct() {
  error.value = undefined;
  const link = url.value.trim();
  if (!/^https?:\/\/\S+\.\S+/i.test(link))
    return (error.value = "Das ist kein gültiger Link. Er beginnt mit https://");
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
}

function confirm(piece: ConfirmedImport) {
  emit("confirm", piece);
  product.value = undefined;
  url.value = "";
}
</script>

<template>
  <div class="shop-import">
    <form class="fetch" novalidate @submit.prevent="fetchProduct">
      <Field label="Link zur Produktseite" class="grow">
        <Input
          v-model="url"
          type="url"
          inputmode="url"
          placeholder="https://…"
          :disabled="disabled"
        />
      </Field>
      <Button type="submit" :disabled="disabled || loading">{{
        loading ? "Holt …" : "Daten holen"
      }}</Button>
    </form>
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
  font-size: 0.875rem;
  font-weight: 500;
  border: 2px solid var(--ink);
  padding: 0.5rem 0.6rem;
}
</style>
