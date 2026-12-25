<script setup lang="ts">
const editor = useEditor();
const { openingPreset } = editor;
const cm = (mm: number) => String(mmToCm(mm)).replace(".", ",");
</script>

<template>
  <ul class="presets" aria-label="Tür oder Fenster wählen">
    <li v-for="preset in OPENING_PRESETS" :key="preset.label">
      <button
        type="button"
        :aria-pressed="preset === openingPreset"
        @click="openingPreset = preset"
      >
        <strong>{{ preset.label }}</strong>
        <span>{{ cm(preset.opening.width) }} × {{ cm(preset.opening.height) }} cm</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.presets {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  padding: 0 1px 1px 0;
  list-style: none;
}
.presets button {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  width: calc(100% + 1px);
  min-height: 2.75rem;
  margin-bottom: -1px;
  padding: 0.6rem;
  font: inherit;
  font-size: 0.8125rem;
  text-align: left;
  color: var(--ink);
  background: var(--paper);
  border: var(--rule-thin);
  cursor: pointer;
}
.presets strong {
  font-weight: 600;
}
.presets button:hover {
  background: var(--ground);
}
/* The chosen size turns ink: yellow stays with the tool in the toolbar. */
.presets button[aria-pressed="true"] {
  background: var(--ink);
  color: var(--paper);
}
.presets button:focus-visible {
  position: relative;
}
</style>
