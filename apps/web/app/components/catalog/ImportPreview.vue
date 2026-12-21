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

// Editable copies: what the page said is a starting point, the person has the last word.
const name = ref(props.product.name ?? "");
const dims = reactive<Record<Dim, number | null>>({
  width: props.product.dimensions.width ? mmToCm(props.product.dimensions.width) : null,
  depth: props.product.dimensions.depth ? mmToCm(props.product.dimensions.depth) : null,
  height: props.product.dimensions.height ? mmToCm(props.product.dimensions.height) : null,
});
const category = ref<FurnitureCategory>(props.product.category);
const categoryOptions = CATEGORIES.map((c) => ({ value: c.value, label: c.label }));
const remember = ref(!props.known);
const imageFailed = ref(false);
const error = ref<string>();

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
  error.value = undefined;
  if (!name.value.trim()) return (error.value = "Gib dem Möbel einen Namen.");
  if (DIMS.some(([d]) => !(dims[d]! > 0)))
    return (error.value = "Breite, Tiefe und Höhe müssen größer als 0 cm sein.");
  emit("place", {
    name: name.value.trim(),
    dimensions: {
      width: cmToMm(dims.width!),
      depth: cmToMm(dims.depth!),
      height: cmToMm(dims.height!),
    },
    source: props.product.source,
    category: category.value,
    ...(props.product.image ? { image: props.product.image } : {}),
    remember: remember.value,
  });
}
</script>

<template>
  <section class="preview" aria-label="Gefundenes Produkt">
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

    <Field label="Name">
      <Input v-model="name" :data-akaza-invalid="!name.trim() || undefined" />
    </Field>
    <div class="dims">
      <Field v-for="[dim, label] in DIMS" :key="dim" :label="`${label} (cm)`">
        <NumberField
          v-model="dims[dim]"
          :min="1"
          :step="0.5"
          :aria-label="`${label} in Zentimetern`"
          :data-akaza-invalid="!(dims[dim]! > 0) || undefined"
        />
      </Field>
    </div>
    <Field label="Kategorie">
      <Select
        :model-value="category"
        :options="categoryOptions"
        :teleport="false"
        aria-label="Kategorie"
        @update:model-value="(v: unknown) => (category = v as FurnitureCategory)"
      />
    </Field>
    <Checkbox v-if="askRemember" v-model="remember" label="Im Katalog merken" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="actions">
      <Button class="ink" :disabled="disabled" @click="place">{{ actionLabel }}</Button>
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
  font-size: 0.75rem;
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
  font-size: 0.875rem;
}
.check {
  margin-top: 0.2rem;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.notice {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.875rem;
  border: 2px solid var(--ink);
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 6px,
    rgb(17 17 17 / 0.06) 6px 8px
  );
}
.dims {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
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
  font-size: 0.875rem;
  font-weight: 500;
  border: 2px solid var(--ink);
  padding: 0.5rem 0.6rem;
}
</style>
