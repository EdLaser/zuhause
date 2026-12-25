<script setup lang="ts">
/** Picks a piece's own colour from the person's palettes, the suggestions or freely. */
const color = defineModel<string | undefined>({ required: true });
const { palettes, load } = usePalettes();
const open = ref(false);
const managing = ref(false);
const id = useId();
onMounted(load);

const groups = computed(() => [
  ...palettes.value.map((p) => ({ id: p.id, name: p.name, colors: p.colors })),
  { id: "suggested", name: "Vorschläge", colors: SUGGESTED_COLORS },
]);
</script>

<template>
  <div class="color-field">
    <span :id="`${id}-label`" class="label">Farbe</span>
    <button
      type="button"
      class="trigger"
      :aria-expanded="open"
      :aria-controls="`${id}-choice`"
      :aria-labelledby="`${id}-label ${id}-value`"
      @click="open = !open"
    >
      <i class="swatch" :class="{ none: !color }" :style="{ background: color }" />
      <span :id="`${id}-value`">{{ color ?? "Wie das Material" }}</span>
      <span class="toggle" aria-hidden="true">{{ open ? "Schließen" : "Ändern" }}</span>
    </button>

    <div v-if="open" :id="`${id}-choice`" class="choice">
      <section v-for="group in groups" :key="group.id" :aria-label="group.name">
        <h4>{{ group.name }}</h4>
        <ul>
          <li v-for="c in group.colors" :key="c">
            <button
              type="button"
              class="swatch"
              :style="{ background: c }"
              :title="c"
              :aria-label="`Farbe ${c}`"
              :aria-pressed="c === color"
              @click="color = c"
            />
          </li>
        </ul>
      </section>
      <section aria-label="Andere Farbe">
        <h4>Andere Farbe</h4>
        <ColorInput
          :model-value="color ?? '#ffffff'"
          label="Andere Farbe"
          @update:model-value="color = $event"
        />
      </section>
      <div class="actions">
        <Button v-if="color" @click="color = undefined">Wie das Material</Button>
        <Button @click="managing = true">Eigene Paletten</Button>
      </div>
    </div>
    <ColorPaletteDialog v-model="managing" :color="color" />
  </div>
</template>

<style scoped>
.color-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.label {
  font-size: 0.8125rem;
  font-weight: 500;
}
.trigger {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  min-height: 2.5rem;
  padding: 0.35rem 0.6rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: var(--paper);
  border: var(--rule-thin);
  cursor: pointer;
}
.trigger:hover {
  background: var(--ground);
}
.toggle {
  margin-left: auto;
  font-size: 0.9375rem;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
.swatch {
  display: block;
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  border: var(--rule-thin);
}
/* No colour of its own: an empty field, struck through. */
.swatch.none {
  background: linear-gradient(
    to top right,
    var(--paper) calc(50% - 0.5px),
    var(--ink) calc(50% - 0.5px) calc(50% + 0.5px),
    var(--paper) calc(50% + 0.5px)
  );
}
.choice {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: calc(-0.25rem - 1px);
  padding: 0.75rem;
  background: var(--paper);
  border: var(--rule-thin);
}
section {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
h4 {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, 2.25rem);
  gap: 0;
  margin: 0;
  padding: 0 1px 1px 0;
  list-style: none;
}
.choice .swatch {
  width: calc(100% + 1px);
  height: calc(2.25rem + 1px);
  margin-bottom: -1px;
  padding: 0;
  cursor: pointer;
}
/* Chosen: an ink frame with a paper line inside, readable on every colour. */
.choice .swatch[aria-pressed="true"] {
  position: relative;
  outline: 3px solid var(--ink);
  outline-offset: -3px;
  border-color: var(--ink);
}
.choice .swatch[aria-pressed="true"]::after {
  content: "";
  position: absolute;
  inset: 2px;
  border: 2px solid var(--paper);
}
.choice .swatch:focus-visible {
  position: relative;
  z-index: 1;
}
.actions {
  display: flex;
  flex-wrap: wrap;
}
.actions :deep(.akaza-button) {
  flex: 1 0 auto;
  margin: 0 -1px -1px 0;
}
</style>
