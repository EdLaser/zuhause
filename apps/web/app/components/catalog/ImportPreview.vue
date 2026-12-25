<script setup lang="ts">
import type {
  Dimensions,
  FurnitureCategory,
  FurnitureSource,
  ImportedProduct,
} from "@zuhause/core";

export interface ConfirmedImport {
  name: string;
  dimensions: Dimensions;
  source: Extract<FurnitureSource, { type: "shop" }>;
  category: FurnitureCategory;
  image?: string;
  remember: boolean;
}

const props = withDefaults(
  defineProps<{
    product: ImportedProduct;
    disabled?: boolean;
    /** The confirming action, e.g. "Ins Zimmer stellen" or "In den Katalog". */
    actionLabel?: string;
    /** Offer "Im Katalog merken"; off where confirming already saves to the catalog. */
    askRemember?: boolean;
    /** The same product page is already in the catalog. */
    known?: boolean;
    saving?: boolean;
    saveError?: string;
  }>(),
  { actionLabel: "Ins Zimmer stellen", askRemember: true },
);
const emit = defineEmits<{ place: [piece: ConfirmedImport]; discard: [] }>();

type Dim = keyof Dimensions;
const DIMS: Array<[Dim, string]> = [
  ["width", "Breite"],
  ["depth", "Tiefe"],
  ["height", "Höhe"],
];

// What the page said is a starting point; the person has the last word in the fields.
const fields = useTemplateRef("fields");
const remember = ref(!props.known);
const imageFailed = ref(false);

const missing = computed(() =>
  DIMS.filter(([d]) => !props.product.dimensions[d]).map(([, l]) => l),
);
const notice = computed(() => {
  if (props.product.dimensionsFrom === "assumed-order")
    return "Die Seite nennt die Maße ohne Reihenfolge. Gelesen als Breite × Tiefe × Höhe, bitte prüfen.";
  if (missing.value.length === 3)
    return "Auf der Seite stehen keine Maße. Miss nach und trag sie ein.";
  if (missing.value.length)
    return `${missing.value.join(" und ")} ${missing.value.length > 1 ? "fehlen" : "fehlt"} auf der Seite. Miss nach und trag ${missing.value.length > 1 ? "sie" : "den Wert"} ein.`;
  return undefined;
});

function place() {
  const piece = fields.value!.read();
  if (!piece) return;
  emit("place", {
    ...piece,
    source: props.product.source,
    ...(props.product.image ? { image: props.product.image } : {}),
    remember: remember.value,
  });
}
</script>

<template>
  <section class="preview" tabindex="-1" aria-label="Gefundenes Produkt">
    <div class="head">
      <figure class="photo">
        <img
          v-if="product.image && !imageFailed"
          :src="product.image"
          alt=""
          referrerpolicy="no-referrer"
          loading="lazy"
          @error="imageFailed = true"
        />
        <figcaption v-else>Kein Bild</figcaption>
      </figure>
      <div class="facts">
        <strong>{{ product.name ?? "Ohne Namen" }}</strong>
        <a :href="product.source.url" target="_blank" rel="noopener noreferrer">{{
          product.source.shop
        }}</a>
        <span class="check">Ist das das richtige Möbel?</span>
      </div>
    </div>

    <p v-if="known" class="notice">
      Dieses Möbel ist schon in deinem Katalog. Du kannst es trotzdem noch einmal anlegen, zum
      Beispiel in einer anderen Farbe.
    </p>
    <p v-if="notice" class="notice">{{ notice }}</p>

    <CatalogPieceFields ref="fields" :initial="product" eager />
    <Checkbox v-if="askRemember" v-model="remember" label="Im Katalog merken" />
    <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
    <div class="actions">
      <Button class="ink" :disabled="disabled" @click="place">{{
        saving ? "Speichert …" : actionLabel
      }}</Button>
      <Button @click="emit('discard')">Anderer Link</Button>
    </div>
  </section>
</template>

<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem;
  background: var(--paper);
  border: var(--rule-heavy);
}
.head {
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  gap: 0.75rem;
  align-items: start;
}
.photo {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  border: var(--rule-thin);
  background: var(--paper);
  overflow: hidden;
}
.photo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.photo figcaption {
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.facts {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}
.facts strong {
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.facts a {
  font-size: 0.9375rem;
}
.check {
  margin-top: 0.2rem;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.notice {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  border: 2px solid var(--ink);
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 6px,
    rgb(17 17 17 / 0.06) 6px 8px
  );
}
.actions {
  display: flex;
}
.actions :deep(.akaza-button) {
  flex: 1 0 auto;
}
.actions :deep(.akaza-button + .akaza-button) {
  border-left: 0;
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  font-weight: 500;
  border: 2px solid var(--ink);
}
</style>
